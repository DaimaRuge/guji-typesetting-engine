/**
 * OCR node — runs the configured cloud OCR provider on each input image and
 * concatenates the recognized text. For vertical books (the common case) we
 * sort blocks by their right edge descending, then lines top-to-bottom, which
 * mirrors traditional right-to-left column flow. For horizontal text we sort
 * top-to-bottom, left-to-right.
 */

import { OcrNotConfiguredError, runOcr, type OcrResult } from "@guji/providers";
import type { RecognizeState } from "./state";

function base64ToBuf(b64: string): Uint8Array {
  if (typeof Buffer !== "undefined") return new Uint8Array(Buffer.from(b64, "base64"));
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}

function mergeForVertical(r: OcrResult): string {
  const blocks = [...r.blocks].sort((a, b) => {
    const ar = a.bbox?.right ?? 0;
    const br = b.bbox?.right ?? 0;
    return br - ar; // rightmost first
  });
  const lines: string[] = [];
  for (const b of blocks) {
    const sorted = [...b.lines].sort((a, c) => {
      const ay = a.bbox?.top ?? 0;
      const cy = c.bbox?.top ?? 0;
      return ay - cy;
    });
    for (const l of sorted) lines.push(l.text);
  }
  return lines.join("\n");
}
function mergeForHorizontal(r: OcrResult): string {
  return r.fullText;
}

export async function ocrNode(state: RecognizeState): Promise<Partial<RecognizeState>> {
  const at = Date.now();
  const events = [...state.events, { node: "ocr", status: "started" as const, at }];
  if (state.input.options?.skipOcr) {
    events.push({ node: "ocr", status: "fallback", message: "skipped by option", at: Date.now() });
    return { events };
  }
  const imgs = state.input.images ?? [];
  if (imgs.length === 0) {
    events.push({ node: "ocr", status: "fallback", message: "no image", at: Date.now() });
    return { events };
  }
  try {
    const direction =
      state.skill?.direction ??
      (state.formatSpec?.boxAndLine?.leftColumnNum || state.formatSpec?.boxAndLine?.rightColumnNum
        ? "vertical"
        : "vertical");
    const merged: OcrResult = { provider: state.settings.ocr.provider, blocks: [], fullText: "" };
    const merges: string[] = [];
    for (const img of imgs) {
      const r = await runOcr(
        { image: base64ToBuf(img.data), mime: img.mime, direction: direction as any },
        state.settings.ocr
      );
      merged.blocks.push(...r.blocks);
      merges.push(direction === "vertical" ? mergeForVertical(r) : mergeForHorizontal(r));
    }
    merged.fullText = merges.join("\n\n");
    events.push({ node: "ocr", status: "ok", message: `${merged.blocks.length} blocks`, at: Date.now() });
    return { ocr: merged, rawText: merged.fullText, events };
  } catch (e: any) {
    const isCfg = e instanceof OcrNotConfiguredError;
    events.push({
      node: "ocr",
      status: isCfg ? "fallback" : "error",
      message: e?.message ?? String(e),
      at: Date.now(),
    });
    return { events };
  }
}