/**
 * OCR adapters. Each adapter accepts a raw image buffer and returns a uniform
 * {@link OcrResult}: a list of text blocks with bounding boxes (in pixels of
 * the input image) and per-line confidence. The downstream OCR LangGraph node
 * is the only consumer.
 *
 * Implementations are intentionally permissive: any HTTP failure surfaces as
 * an error so the graph can fall back to the rule-based path.
 */

import type { OcrSettings } from "./settings";

export interface OcrBBox {
  /** Pixel coords: left, top, right, bottom. */
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface OcrLine {
  text: string;
  bbox?: OcrBBox;
  /** 0..1, when provider reports it. */
  confidence?: number;
}

export interface OcrBlock {
  bbox?: OcrBBox;
  lines: OcrLine[];
}

export interface OcrResult {
  provider: string;
  blocks: OcrBlock[];
  /** Full transcription joined by newline, for convenience. */
  fullText: string;
}

export interface OcrInput {
  /** Raw bytes of a PNG / JPEG. */
  image: Uint8Array;
  mime?: string;
  /** Optional: hint that the text is vertical CJK (column-major). */
  direction?: "vertical" | "horizontal";
}

export class OcrNotConfiguredError extends Error {
  constructor() {
    super("OCR provider is not configured. Set it in /settings.");
  }
}

export async function runOcr(input: OcrInput, s: OcrSettings): Promise<OcrResult> {
  switch (s.provider) {
    case "baidu":
      return runBaiduOcr(input, s);
    case "aliyun":
      return runAliyunOcr(input, s);
    case "azure-di":
      return runAzureDi(input, s);
    case "none":
    default:
      throw new OcrNotConfiguredError();
  }
}

// ---------------- Baidu OCR ----------------
// Docs: https://ai.baidu.com/ai-doc/OCR/Pk3h7y0vd (通用文字识别高精度版)
// Uses Baidu's OAuth2 client-credential flow to mint an access_token, then POSTs
// base64-encoded image bytes.
async function runBaiduOcr(input: OcrInput, s: OcrSettings): Promise<OcrResult> {
  if (!s.apiKey || !s.secretKey) throw new Error("Baidu OCR needs apiKey + secretKey");
  const tokRes = await fetch(
    `https://aip.baidubce.com/oauth/2.0/token?grant_type=client_credentials&client_id=${encodeURIComponent(
      s.apiKey
    )}&client_secret=${encodeURIComponent(s.secretKey)}`,
    { method: "POST" }
  );
  const tok = await tokRes.json();
  if (!tok.access_token) throw new Error(`Baidu OAuth failed: ${JSON.stringify(tok)}`);
  const endpoint =
    s.endpoint ||
    s.baseUrl ||
    "https://aip.baidubce.com/rest/2.0/ocr/v1/accurate";
  const base64 = bufToB64(input.image);
  const body = new URLSearchParams({ image: base64, recognize_granularity: "small" });
  const r = await fetch(`${endpoint}?access_token=${tok.access_token}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  const j = await r.json();
  if (j.error_code) throw new Error(`Baidu OCR error ${j.error_code}: ${j.error_msg}`);
  const lines: OcrLine[] = (j.words_result ?? []).map((w: any) => ({
    text: w.words ?? "",
    bbox: w.location
      ? {
          left: w.location.left,
          top: w.location.top,
          right: w.location.left + w.location.width,
          bottom: w.location.top + w.location.height,
        }
      : undefined,
    confidence: w.probability?.average,
  }));
  return {
    provider: "baidu",
    blocks: [{ lines }],
    fullText: lines.map((l) => l.text).join("\n"),
  };
}

// ---------------- Aliyun DocMind ----------------
// Endpoint must be a *Document AI* endpoint, eg.
// https://docmind-api.cn-hangzhou.aliyuncs.com
async function runAliyunOcr(input: OcrInput, s: OcrSettings): Promise<OcrResult> {
  if (!s.apiKey) throw new Error("Aliyun OCR needs apiKey (Bearer access token)");
  const endpoint =
    s.endpoint || s.baseUrl || "https://docmind-api.cn-hangzhou.aliyuncs.com";
  const body = {
    image: bufToB64(input.image),
    output_format: "lines",
  };
  const r = await fetch(`${endpoint}/api/v2/ocr_general`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${s.apiKey}`,
    },
    body: JSON.stringify(body),
  });
  const j = await r.json();
  if (j.error) throw new Error(`Aliyun OCR error: ${JSON.stringify(j)}`);
  const lines: OcrLine[] = (j?.data?.lines ?? j?.lines ?? []).map((l: any) => ({
    text: l.text ?? l.content ?? "",
    bbox: l.bbox
      ? { left: l.bbox[0], top: l.bbox[1], right: l.bbox[2], bottom: l.bbox[3] }
      : undefined,
    confidence: l.confidence,
  }));
  return {
    provider: "aliyun",
    blocks: [{ lines }],
    fullText: lines.map((l) => l.text).join("\n"),
  };
}

// ---------------- Azure Document Intelligence (prebuilt-read) ----------------
async function runAzureDi(input: OcrInput, s: OcrSettings): Promise<OcrResult> {
  if (!s.apiKey || !s.endpoint)
    throw new Error("Azure Document Intelligence needs apiKey + endpoint");
  const analyzeUrl = `${s.endpoint.replace(/\/$/, "")}/documentintelligence/documentModels/prebuilt-read:analyze?api-version=2024-11-30`;
  const submit = await fetch(analyzeUrl, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": s.apiKey,
      "Content-Type": input.mime ?? "application/octet-stream",
    },
    body: input.image as any,
  });
  if (submit.status !== 202) {
    throw new Error(`Azure DI submit failed: HTTP ${submit.status}: ${await submit.text()}`);
  }
  const opLoc = submit.headers.get("operation-location");
  if (!opLoc) throw new Error("Azure DI: missing operation-location header");
  // Poll up to 30s.
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const poll = await fetch(opLoc, { headers: { "Ocp-Apim-Subscription-Key": s.apiKey } });
    const j = await poll.json();
    if (j.status === "succeeded") {
      const pages = j.analyzeResult?.pages ?? [];
      const blocks: OcrBlock[] = pages.map((p: any) => ({
        lines: (p.lines ?? []).map((l: any) => ({
          text: l.content,
          bbox: l.polygon
            ? polyToBBox(l.polygon)
            : undefined,
          confidence: undefined,
        })),
      }));
      return {
        provider: "azure-di",
        blocks,
        fullText: blocks.flatMap((b) => b.lines.map((l) => l.text)).join("\n"),
      };
    }
    if (j.status === "failed") throw new Error(`Azure DI failed: ${JSON.stringify(j)}`);
  }
  throw new Error("Azure DI timed out");
}

function polyToBBox(poly: number[]): OcrBBox {
  // poly: [x1,y1, x2,y2, ...]
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (let i = 0; i < poly.length; i += 2) {
    const x = poly[i]!, y = poly[i + 1]!;
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
  }
  return { left, top, right, bottom };
}

function bufToB64(buf: Uint8Array): string {
  if (typeof Buffer !== "undefined") return Buffer.from(buf).toString("base64");
  let s = "";
  for (let i = 0; i < buf.length; i++) s += String.fromCharCode(buf[i]!);
  return btoa(s);
}

export async function testOcrConnection(s: OcrSettings): Promise<{ ok: boolean; message: string }> {
  if (s.provider === "none") return { ok: true, message: "OCR disabled" };
  // 1x1 white PNG
  const tiny = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
    0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0x99, 0x63, 0xf8, 0xff, 0xff, 0x3f,
    0x00, 0x05, 0xfe, 0x02, 0xfe, 0xa3, 0x6e, 0x06, 0x60, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
    0x44, 0xae, 0x42, 0x60, 0x82,
  ]);
  try {
    await runOcr({ image: tiny, mime: "image/png" }, s);
    return { ok: true, message: "OCR endpoint reachable" };
  } catch (e: any) {
    return { ok: false, message: e?.message ?? String(e) };
  }
}