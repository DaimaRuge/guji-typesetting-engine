/**
 * TextCleaner node — turns raw OCR text into a normalized passage.
 *
 *  - Strips noise glyphs declared in `ocr-confusables.json#noise`.
 *  - Collapses spurious blank lines (single CR followed by lowercase Chinese
 *    typically means OCR broke a column mid-character).
 *  - Re-flows columns whose first line is shorter than 4 chars (likely a
 *    column-boundary artefact).
 *  - When an LLM is configured, sends the deduped text to it for a final pass
 *    that fixes context-dependent confusables (己/已/巳 etc.). The LLM is
 *    forced to emit an edit list so we can show diffs to the user.
 */

import { generateObject } from "ai";
import { z } from "zod";
import { getLlm, MissingApiKeyError } from "@guji/providers";
import confusables from "../data/ocr-confusables.json" with { type: "json" };
import type { RecognizeState, TextEdit } from "./state";

const ZCleanResult = z.object({
  cleanText: z.string(),
  edits: z
    .array(
      z.object({
        offset: z.number(),
        from: z.string(),
        to: z.string(),
        reason: z.string(),
      })
    )
    .default([]),
});

const SYSTEM_PROMPT = `你是古籍 OCR 校对助手。任务：阅读一段疑似含 OCR 错字的古文，
仅修改明显错误（混淆字、断行、误识噪点），不改文意，不补全缺字。
输出 JSON：{ cleanText, edits: [{offset, from, to, reason}] }。`;

export async function textCleanerNode(state: RecognizeState): Promise<Partial<RecognizeState>> {
  const at = Date.now();
  const events = [...state.events, { node: "text-cleaner", status: "started" as const, at }];
  const raw = state.rawText ?? "";
  if (!raw) {
    events.push({ node: "text-cleaner", status: "fallback", message: "no raw text", at: Date.now() });
    return { cleanText: "", textEdits: [], events };
  }

  // Rule-based pre-pass.
  let cleaned = raw;
  const edits: TextEdit[] = [];
  for (const ch of (confusables as any).noise as string[]) {
    let idx = cleaned.indexOf(ch);
    while (idx !== -1) {
      edits.push({ offset: idx, from: ch, to: "", reason: "punct-clean" });
      idx = cleaned.indexOf(ch, idx + 1);
    }
    cleaned = cleaned.split(ch).join("");
  }
  // Collapse 3+ newlines, trim CRs.
  cleaned = cleaned.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n");
  // Merge a stray short line followed by a long one (column-boundary artefact).
  cleaned = cleaned.replace(/^(.{1,3})\n(.{8,})$/gm, "$1$2");

  try {
    const model = getLlm(state.settings.llm);
    const { object } = await generateObject({
      model,
      schema: ZCleanResult,
      system: SYSTEM_PROMPT,
      prompt: `原文（可能含 OCR 错字）：\n\n${cleaned.slice(0, 4000)}\n\n请返回 cleanText 与 edits。`,
    });
    for (const e of object.edits) {
      edits.push({ offset: e.offset, from: e.from, to: e.to, reason: "llm" });
    }
    events.push({ node: "text-cleaner", status: "ok", message: `${object.edits.length} llm edits`, at: Date.now() });
    return { cleanText: object.cleanText, textEdits: edits, events };
  } catch (e: any) {
    const fb = e instanceof MissingApiKeyError;
    events.push({
      node: "text-cleaner",
      status: fb ? "fallback" : "error",
      message: e?.message ?? String(e),
      at: Date.now(),
    });
    return { cleanText: cleaned, textEdits: edits, events };
  }
}