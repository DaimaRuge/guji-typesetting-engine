/**
 * ReadingAgent — answer reader questions about the current passage.
 * Uses simple RAG over the loaded document's notes and any external corpus
 * passed in via `context`.
 *
 * For the MVP this is a thin streaming wrapper; full vector-RAG can be wired
 * in later when a corpus is configured.
 */

import { generateText, type LanguageModel } from "ai";
import type { GujiDocument, Inline } from "@guji/core";
import { plainText } from "@guji/core";

export interface ReadingAgentInput {
  model?: LanguageModel;
  doc: GujiDocument;
  /** Optional cursor into the doc — e.g. block index. */
  focusBlock?: number;
  /** User question. */
  question: string;
  /** Optional outside context (e.g. dictionaries, parallel editions). */
  context?: string[];
}

export async function runReadingAgent(input: ReadingAgentInput): Promise<string> {
  const passage = focusPassage(input.doc, input.focusBlock);
  const notes = collectNotes(input.doc, input.focusBlock);
  if (!input.model) {
    return [
      "（无 LLM 模型，启用静态回退）",
      `当前段落：${passage.slice(0, 80)}…`,
      notes.length ? `共有 ${notes.length} 条注疏：` : "（无注疏）",
      ...notes.slice(0, 3).map((n, i) => `${i + 1}. ${n}`),
    ].join("\n");
  }
  const { text } = await generateText({
    model: input.model,
    system: `你是古籍研读助手。基于给定的段落与注疏，回答读者问题。如有外部参考，使用之。回答简明准确，必要时引用注疏。`,
    prompt: `段落：
${passage}

注疏：
${notes.map((n, i) => `[${i + 1}] ${n}`).join("\n")}

${input.context?.length ? `参考资料：\n${input.context.join("\n")}\n` : ""}

读者问题：${input.question}`,
  });
  return text;
}

function focusPassage(doc: GujiDocument, idx?: number): string {
  const blocks = doc.body;
  if (idx === undefined) return blocks.slice(0, 3).map(blockText).join("\n");
  return blockText(blocks[idx] as any);
}

function blockText(b: any): string {
  if (!b) return "";
  if (b.kind === "para") return b.lines.map((line: Inline[]) => plainText(line)).join("");
  if (b.kind === "heading") return plainText(b.text);
  return "";
}

function collectNotes(doc: GujiDocument, idx?: number): string[] {
  const out: string[] = [];
  const blocks = idx !== undefined ? [doc.body[idx]] : doc.body;
  for (const b of blocks) {
    if (!b || (b as any).kind !== "para") continue;
    for (const line of (b as any).lines as Inline[][]) {
      for (const it of line) {
        if (it.t === "note") out.push(plainText(it.inner));
      }
    }
  }
  return out;
}
