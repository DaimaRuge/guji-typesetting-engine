/**
 * CharNormalizer node — applies the 异体字 → 通行字 mapping, then optionally
 * asks the LLM to arbitrate ambiguous cases. Marks unresolvable chars as
 * gword placeholders so the downstream IR can render a □ box.
 */

import { generateObject } from "ai";
import { z } from "zod";
import { getLlm, MissingApiKeyError } from "@guji/providers";
import yitizi from "../data/yitizi.json" with { type: "json" };
import type { RecognizeState, TextEdit } from "./state";

const MAP: Record<string, string> = (yitizi as any).map;

const ZNormResult = z.object({
  normalizedText: z.string(),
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

const SYSTEM_PROMPT = `你是古籍异体字校订专家。任务：
1. 将原文中的异体字、俗字归一为通行繁体（保持文意，不简化）。
2. 不能识别的字保留为 "□" 并加入 edits 中(reason='gword')。
3. 输出 JSON：{ normalizedText, edits[] }。`;

export async function charNormalizerNode(state: RecognizeState): Promise<Partial<RecognizeState>> {
  const at = Date.now();
  const events = [...state.events, { node: "char-normalizer", status: "started" as const, at }];
  const src = state.cleanText ?? state.rawText ?? "";
  if (!src) {
    events.push({ node: "char-normalizer", status: "fallback", message: "no clean text", at: Date.now() });
    return { normalizedText: "", charEdits: [], events };
  }
  if (state.input.options?.skipNormalize) {
    events.push({ node: "char-normalizer", status: "fallback", message: "skipped by option", at: Date.now() });
    return { normalizedText: src, charEdits: [], events };
  }

  // Rule pass against the variant table.
  const edits: TextEdit[] = [];
  let out = "";
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    const replaced = MAP[ch];
    if (replaced && replaced !== ch) {
      edits.push({ offset: i, from: ch, to: replaced, reason: "yitizi" });
      out += replaced;
    } else {
      out += ch;
    }
  }

  try {
    const model = getLlm(state.settings.llm);
    const { object } = await generateObject({
      model,
      schema: ZNormResult,
      system: SYSTEM_PROMPT,
      prompt: `已经过初步异体字归一的文本：\n\n${out.slice(0, 4000)}\n\n请进一步校订并标记缺字。`,
    });
    for (const e of object.edits) {
      edits.push({ offset: e.offset, from: e.from, to: e.to, reason: (e.reason as any) ?? "llm" });
    }
    events.push({ node: "char-normalizer", status: "ok", message: `${edits.length} edits`, at: Date.now() });
    return { normalizedText: object.normalizedText, charEdits: edits, events };
  } catch (e: any) {
    const fb = e instanceof MissingApiKeyError;
    events.push({
      node: "char-normalizer",
      status: fb ? "fallback" : "error",
      message: e?.message ?? String(e),
      at: Date.now(),
    });
    return { normalizedText: out, charEdits: edits, events };
  }
}