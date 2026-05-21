/**
 * Image generation / editing adapters used by the illustration restorer node.
 *
 * `editImage` is the only public entry: it takes the original cropped image
 * (the damaged 插图), an optional binary mask of the damaged region, and a
 * natural-language prompt describing what should fill the masked area.
 *
 * When `mask` is omitted, the provider's text-to-image endpoint is used and
 * the original image becomes a style reference.
 */

import type { ImageGenSettings } from "./settings";

export interface EditImageInput {
  image: Uint8Array;
  mask?: Uint8Array;
  prompt: string;
  /** Aspect-ratio-preserving max size; defaults to provider default. */
  size?: "1024x1024" | "1024x1536" | "1536x1024";
}

export interface EditImageOutput {
  /** PNG bytes. */
  image: Uint8Array;
  provider: string;
}

export class ImageGenNotConfiguredError extends Error {
  constructor() {
    super("Image-gen provider is not configured.");
  }
}

export async function editImage(
  input: EditImageInput,
  s: ImageGenSettings
): Promise<EditImageOutput> {
  switch (s.provider) {
    case "openai-image":
      return openAiEditImage(input, s);
    case "qwen-image-edit":
      return qwenImageEdit(input, s);
    case "flux":
      return fluxEditImage(input, s);
    case "none":
    default:
      throw new ImageGenNotConfiguredError();
  }
}

// ---- OpenAI gpt-image-1 ----
async function openAiEditImage(input: EditImageInput, s: ImageGenSettings): Promise<EditImageOutput> {
  if (!s.apiKey) throw new Error("OpenAI image-gen needs apiKey");
  const base = s.baseUrl?.length ? s.baseUrl.replace(/\/$/, "") : "https://api.openai.com/v1";
  const url = input.mask ? `${base}/images/edits` : `${base}/images/generations`;
  const form = new FormData();
  form.append("model", s.model || "gpt-image-1");
  form.append("prompt", input.prompt);
  if (input.size) form.append("size", input.size);
  if (input.mask) {
    form.append("image", new Blob([new Uint8Array(input.image)], { type: "image/png" }), "image.png");
    form.append("mask", new Blob([new Uint8Array(input.mask)], { type: "image/png" }), "mask.png");
  }
  const r = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${s.apiKey}` },
    body: form,
  });
  const j = await r.json();
  const b64 = j?.data?.[0]?.b64_json;
  if (!b64) throw new Error(`OpenAI image-gen failed: ${JSON.stringify(j).slice(0, 400)}`);
  return { image: b64ToBuf(b64), provider: "openai-image" };
}

// ---- Qwen (dashscope-compat) image-edit ----
async function qwenImageEdit(input: EditImageInput, s: ImageGenSettings): Promise<EditImageOutput> {
  if (!s.apiKey) throw new Error("Qwen image-edit needs apiKey");
  const base = s.baseUrl?.length ? s.baseUrl.replace(/\/$/, "") : "https://dashscope.aliyuncs.com/api/v1";
  const body = {
    model: s.model || "qwen-image-edit",
    input: {
      prompt: input.prompt,
      image_url: `data:image/png;base64,${bufToB64(input.image)}`,
      ...(input.mask ? { mask_url: `data:image/png;base64,${bufToB64(input.mask)}` } : {}),
    },
    parameters: { n: 1 },
  };
  const r = await fetch(`${base}/services/aigc/image2image/generation`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${s.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const j = await r.json();
  const url = j?.output?.results?.[0]?.url;
  if (!url) throw new Error(`Qwen image-edit failed: ${JSON.stringify(j).slice(0, 400)}`);
  const img = await fetch(url).then((r) => r.arrayBuffer());
  return { image: new Uint8Array(img), provider: "qwen-image-edit" };
}

// ---- FLUX (BFL or Replicate) ----
async function fluxEditImage(input: EditImageInput, s: ImageGenSettings): Promise<EditImageOutput> {
  if (!s.apiKey) throw new Error("FLUX needs apiKey");
  const base = s.baseUrl?.length ? s.baseUrl.replace(/\/$/, "") : "https://api.bfl.ai/v1";
  const body = {
    prompt: input.prompt,
    image: bufToB64(input.image),
    ...(input.mask ? { mask: bufToB64(input.mask) } : {}),
    width: 1024,
    height: 1024,
  };
  const submit = await fetch(`${base}/flux-pro-1.1-inpaint`, {
    method: "POST",
    headers: { "x-key": s.apiKey, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await submit.json();
  const pollId = j?.id;
  if (!pollId) throw new Error(`FLUX submit failed: ${JSON.stringify(j).slice(0, 400)}`);
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const r = await fetch(`${base}/get_result?id=${pollId}`, {
      headers: { "x-key": s.apiKey },
    });
    const p = await r.json();
    if (p.status === "Ready") {
      const url = p.result?.sample;
      const img = await fetch(url).then((r) => r.arrayBuffer());
      return { image: new Uint8Array(img), provider: "flux" };
    }
    if (p.status?.toLowerCase().includes("error")) throw new Error(JSON.stringify(p));
  }
  throw new Error("FLUX timed out");
}

function bufToB64(buf: Uint8Array): string {
  if (typeof Buffer !== "undefined") return Buffer.from(buf).toString("base64");
  let s = "";
  for (let i = 0; i < buf.length; i++) s += String.fromCharCode(buf[i]!);
  return btoa(s);
}
function b64ToBuf(b64: string): Uint8Array {
  if (typeof Buffer !== "undefined") return new Uint8Array(Buffer.from(b64, "base64"));
  const bin = atob(b64);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return buf;
}

export async function testImageGenConnection(s: ImageGenSettings): Promise<{ ok: boolean; message: string }> {
  if (s.provider === "none") return { ok: true, message: "Image gen disabled" };
  // We don't actually generate (costly) — just sanity check creds shape.
  if (!s.apiKey) return { ok: false, message: "Missing apiKey" };
  return { ok: true, message: `Provider ${s.provider} configured (no live call)` };
}