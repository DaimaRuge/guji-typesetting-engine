/**
 * MarkupAgent — converts a plain classical-Chinese passage into a structured
 * Guji {@link GujiDocument}. It performs:
 *
 *   - Sentence segmentation (断句) and basic punctuation
 *   - Note-region detection (集解 / 索隐 / 正义 ...) and double-line wrapping
 *   - Volume / chapter splitting
 *   - Missing-character detection (□ → gword placeholder)
 *
 * The agent is **schema-constrained** — the LLM must emit JSON matching
 * {@link ZDocument}. When no LLM provider is configured, falls back to a
 * deterministic rules-only path so the rest of the system stays demoable.
 */

import { generateObject, type LanguageModel } from "ai";
import type { GujiDocument, Block, Inline } from "@guji/core";
import { ZDocument } from "./schemas";

export interface MarkupAgentOptions {
  /** AI SDK model. If omitted, deterministic fallback is used. */
  model?: LanguageModel;
  /** Default title if the model doesn't supply one. */
  defaultTitle?: string;
  /** Provide a known-good note-marker list to help the model. */
  noteMarkers?: string[];
}

const DEFAULT_NOTE_MARKERS = ["集解", "索隱", "索隐", "正義", "正义", "校", "義疏", "义疏"];

const SYSTEM_PROMPT = `你是古籍数字化助手。任务：把读入的纯古文（可能无标点）转换为结构化 JSON 文档。规则：

1. 输出 JSON 必须严格符合 schema：{ meta:{title}, body:[...] }。
2. body 中节点 kind 仅可为 "para" 或 "heading"。
3. 章节大标题（如"卷一·夏本紀第二"）使用 { kind:"heading", level:1 }。
4. 段落中如包含集解/索隐/正义等注疏，将其包装为 {t:"note", kind:"jijie"|"suoyin"|"zhengyi"|...}。
5. 缺字（"□"或"〇"或位图占位）转为 {t:"gword", id:"unknown-<n>"}。
6. 注号（如《史记》中圆圈编号①②）转为 {t:"mark", n: 数字, style:"circle"}。
7. 保守地添加新式标点（句号、逗号、顿号、问号、引号）。不要增删原文字符。`;

export async function runMarkupAgent(rawText: string, opts: MarkupAgentOptions = {}): Promise<GujiDocument> {
  if (!opts.model) return ruleBasedMarkup(rawText, opts);
  const { object } = await generateObject({
    model: opts.model,
    schema: ZDocument,
    system: SYSTEM_PROMPT,
    prompt: `已知注疏标记词：${(opts.noteMarkers ?? DEFAULT_NOTE_MARKERS).join("、")}
请处理以下古文：

${rawText}`,
  });
  return object as GujiDocument;
}

// ============ Deterministic fallback ============

export function ruleBasedMarkup(text: string, opts: MarkupAgentOptions = {}): GujiDocument {
  const body: Block[] = [];
  const lines = text.split(/\r?\n/);
  // Pattern: a heading line is short and contains 卷/篇/章/品 and digits
  const headingRe = /^[\u3000\s]*(卷|篇|章|品|序)[一二三四五六七八九十百千万零〇0-9]+/;
  let para: Inline[][] = [];
  const flush = () => {
    if (para.length) {
      body.push({ kind: "para", lines: para.slice() });
      para = [];
    }
  };
  for (const raw of lines) {
    const t = raw.trim();
    if (!t) {
      flush();
      continue;
    }
    if (headingRe.test(t) && t.length <= 20) {
      flush();
      body.push({ kind: "heading", level: 1, text: [{ t: "text", s: t.replace(/^[\u3000\s]+/, "") }] });
      continue;
    }
    // Inline pass — wrap note markers like "（集解）...（正義）..." or
    // square-bracketed【集解】 ... when delimited by punctuation.
    const inlines = splitNotes(t, opts.noteMarkers ?? DEFAULT_NOTE_MARKERS);
    para.push(inlines);
  }
  flush();
  return {
    meta: { title: opts.defaultTitle ?? guessTitle(text) ?? "未命名古籍" },
    body,
  };
}

function guessTitle(text: string): string | undefined {
  const first = text.split(/\r?\n/).find((l) => l.trim().length);
  if (!first) return;
  return first.trim().slice(0, 20);
}

function splitNotes(line: string, markers: string[]): Inline[] {
  // Detect substrings like 【集解】... (until next 【...】 marker or end)
  // For plain text without markup, we just emit one text inline.
  if (!line.includes("【")) {
    return [{ t: "text", s: line }];
  }
  const out: Inline[] = [];
  const re = /【([^】]+)】/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let pendingNoteKind: any = null;
  while ((m = re.exec(line))) {
    if (m.index > last) {
      const text = line.slice(last, m.index);
      if (pendingNoteKind) {
        out.push({ t: "note", kind: pendingNoteKind, inner: [{ t: "text", s: text }] });
        pendingNoteKind = null;
      } else {
        out.push({ t: "text", s: text });
      }
    }
    const tag = m[1]!;
    if (markers.some((k) => tag.includes(k))) {
      pendingNoteKind = noteKindFor(tag);
    } else {
      out.push({ t: "text", s: `【${tag}】` });
    }
    last = re.lastIndex;
  }
  if (last < line.length) {
    const text = line.slice(last);
    if (pendingNoteKind) {
      out.push({ t: "note", kind: pendingNoteKind, inner: [{ t: "text", s: text }] });
    } else {
      out.push({ t: "text", s: text });
    }
  }
  return out;
}

function noteKindFor(tag: string): "jijie" | "suoyin" | "zhengyi" | "jiao" | "custom" {
  if (tag.includes("集解")) return "jijie";
  if (tag.includes("索隱") || tag.includes("索隐")) return "suoyin";
  if (tag.includes("正義") || tag.includes("正义")) return "zhengyi";
  if (tag.includes("校")) return "jiao";
  return "custom";
}
