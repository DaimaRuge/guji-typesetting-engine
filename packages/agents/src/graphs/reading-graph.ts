/**
 * Reading subgraph — RAG-style chain over a {@link GujiDocument}.
 *
 *   retrieve(top-K blocks by keyword overlap)
 *     → rerank(LLM, optional)
 *     → answer(LLM with cited blocks)
 *
 * Without an LLM, rerank is skipped and answer becomes the existing rule-based
 * ReadingAgent (which already handles "禹的父亲是谁" style lookups).
 */

import { StateGraph, START, END, Annotation } from "@langchain/langgraph";
import { generateObject, generateText } from "ai";
import { z } from "zod";
import {
  resolveSettings,
  getLlm,
  MissingApiKeyError,
  type GujiSettings,
} from "@guji/providers";
import { plainText, type GujiDocument, type Block } from "@guji/core";
import { runReadingAgent } from "../reading-agent";

interface ReadingState {
  doc: GujiDocument;
  question: string;
  focusBlock?: number;
  settings: GujiSettings;
  events: { node: string; status: "started" | "ok" | "fallback" | "error"; message?: string; at: number }[];
  candidates?: { idx: number; text: string; score: number }[];
  reranked?: { idx: number; text: string; score: number }[];
  answer?: string;
}

const A = Annotation.Root({
  doc: Annotation<GujiDocument>({ reducer: (_a, b) => b, default: () => ({ meta: { title: "" }, body: [] }) }),
  question: Annotation<string>({ reducer: (_a, b) => b, default: () => "" }),
  focusBlock: Annotation<number | undefined>({ reducer: (_a, b) => b ?? _a, default: () => undefined }),
  settings: Annotation<GujiSettings>({ reducer: (_a, b) => b, default: () => resolveSettings() }),
  events: Annotation<ReadingState["events"]>({ reducer: (a, b) => [...(a ?? []), ...(b ?? [])], default: () => [] }),
  candidates: Annotation<ReadingState["candidates"]>({ reducer: (_a, b) => b ?? _a, default: () => [] }),
  reranked: Annotation<ReadingState["reranked"]>({ reducer: (_a, b) => b ?? _a, default: () => [] }),
  answer: Annotation<string | undefined>({ reducer: (_a, b) => b ?? _a, default: () => undefined }),
});

function flatBlocks(doc: GujiDocument): { idx: number; text: string }[] {
  const out: { idx: number; text: string }[] = [];
  let i = 0;
  function walk(blocks: any[]) {
    for (const b of blocks) {
      if ((b as any).children) walk((b as any).children);
      else if ((b as Block).kind === "para") out.push({ idx: i++, text: plainText((b as any).lines.flat()) });
      else if ((b as Block).kind === "heading") out.push({ idx: i++, text: plainText((b as any).text) });
      else i++;
    }
  }
  walk(doc.body as any);
  return out;
}

async function retrieve(s: ReadingState): Promise<Partial<ReadingState>> {
  const at = Date.now();
  const all = flatBlocks(s.doc);
  const q = s.question;
  const qChars = new Set([...q].filter((c) => /\p{Script=Han}/u.test(c)));
  const scored = all
    .map((b) => {
      let score = 0;
      for (const c of qChars) if (b.text.includes(c)) score++;
      return { ...b, score };
    })
    .filter((b) => b.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);
  return { candidates: scored, events: [{ node: "retrieve", status: "ok", message: `${scored.length} hits`, at }] };
}

async function rerank(s: ReadingState): Promise<Partial<ReadingState>> {
  const at = Date.now();
  const cands = s.candidates ?? [];
  if (cands.length <= 1) return { reranked: cands, events: [{ node: "rerank", status: "fallback", at }] };
  try {
    const model = getLlm(s.settings.llm);
    const { object } = await generateObject({
      model,
      schema: z.object({ order: z.array(z.number()) }),
      system: "你是检索助理。给定问题与候选段落，按与问题相关度从高到低返回原编号顺序。",
      prompt: `问题：${s.question}\n候选：\n${cands.map((c, i) => `[${i}] ${c.text.slice(0, 80)}`).join("\n")}`,
    });
    const reranked = object.order
      .map((i: number) => cands[i])
      .filter((x): x is { idx: number; text: string; score: number } => !!x);
    return { reranked, events: [{ node: "rerank", status: "ok", at }] };
  } catch (e: any) {
    const fb = e instanceof MissingApiKeyError;
    return {
      reranked: cands,
      events: [{ node: "rerank", status: fb ? "fallback" : "error", message: e?.message, at }],
    };
  }
}

async function answer(s: ReadingState): Promise<Partial<ReadingState>> {
  const at = Date.now();
  try {
    const model = getLlm(s.settings.llm);
    const cited = (s.reranked ?? s.candidates ?? [])
      .slice(0, 4)
      .map((c) => `[${c.idx}] ${c.text.slice(0, 300)}`)
      .join("\n\n");
    const { text } = await generateText({
      model,
      system: "你是古籍阅读助手。根据提供的段落回答问题，引用编号写在括号中；找不到答案时直说不知。",
      prompt: `问题：${s.question}\n\n相关段落：\n${cited}`,
      maxTokens: 600,
    });
    return { answer: text, events: [{ node: "answer", status: "ok", at }] };
  } catch (e: any) {
    const fb = e instanceof MissingApiKeyError;
    const fallback = await runReadingAgent({ doc: s.doc, question: s.question, focusBlock: s.focusBlock });
    return {
      answer: fallback,
      events: [{ node: "answer", status: fb ? "fallback" : "error", message: e?.message, at }],
    };
  }
}

export function buildReadingGraph() {
  const g = new StateGraph(A)
    .addNode("retrieve", retrieve as any)
    .addNode("rerank", rerank as any)
    .addNode("answer", answer as any);
  g.addEdge(START, "retrieve");
  g.addEdge("retrieve", "rerank");
  g.addEdge("rerank", "answer");
  g.addEdge("answer", END);
  return g.compile();
}

export async function runReadingGraph(input: {
  doc: GujiDocument;
  question: string;
  focusBlock?: number;
  settings?: GujiSettings;
  onEvent?: (e: ReadingState["events"][number]) => void;
}): Promise<string> {
  const graph = buildReadingGraph();
  const init: ReadingState = {
    doc: input.doc,
    question: input.question,
    focusBlock: input.focusBlock,
    settings: input.settings ?? resolveSettings(),
    events: [],
  };
  let last: any = init;
  for await (const chunk of await graph.stream(init as any, { streamMode: "values" })) {
    last = chunk;
    if (input.onEvent && Array.isArray(chunk.events)) for (const e of chunk.events) input.onEvent(e);
  }
  return (last.answer as string) ?? "(无答案)";
}