/**
 * Markup subgraph — thin LangGraph wrapper around the existing
 * {@link ruleBasedMarkup} + LLM markup agent so callers can stream progress.
 *
 * Stages:
 *   pre-clean → segment → annotate-notes → finalize
 * In the current implementation segment/annotate-notes run inside a single
 * generateObject call when an LLM is configured; the wrapper still emits
 * events so the UI can show a progress bar.
 */

import { StateGraph, START, END, Annotation } from "@langchain/langgraph";
import { resolveSettings, getLlm, MissingApiKeyError, type GujiSettings } from "@guji/providers";
import type { GujiDocument } from "@guji/core";
import { runMarkupAgent, ruleBasedMarkup } from "../markup-agent";

interface MarkupState {
  text: string;
  title?: string;
  settings: GujiSettings;
  events: { node: string; status: "started" | "ok" | "fallback" | "error"; message?: string; at: number }[];
  cleaned?: string;
  doc?: GujiDocument;
}

const A = Annotation.Root({
  text: Annotation<string>({ reducer: (_a, b) => b, default: () => "" }),
  title: Annotation<string | undefined>({ reducer: (_a, b) => b ?? _a, default: () => undefined }),
  settings: Annotation<GujiSettings>({ reducer: (_a, b) => b, default: () => resolveSettings() }),
  events: Annotation<MarkupState["events"]>({ reducer: (a, b) => [...(a ?? []), ...(b ?? [])], default: () => [] }),
  cleaned: Annotation<string | undefined>({ reducer: (_a, b) => b ?? _a, default: () => undefined }),
  doc: Annotation<GujiDocument | undefined>({ reducer: (_a, b) => b ?? _a, default: () => undefined }),
});

async function preClean(s: MarkupState): Promise<Partial<MarkupState>> {
  const at = Date.now();
  const cleaned = s.text.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();
  return { cleaned, events: [{ node: "pre-clean", status: "ok", at }] };
}

async function segmentAndAnnotate(s: MarkupState): Promise<Partial<MarkupState>> {
  const at = Date.now();
  const text = s.cleaned ?? s.text;
  try {
    const model = getLlm(s.settings.llm);
    const doc = await runMarkupAgent(text, { model, defaultTitle: s.title });
    return {
      doc,
      events: [{ node: "segment-annotate", status: "ok", message: `${doc.body.length} blocks (llm)`, at }],
    };
  } catch (e: any) {
    const fb = e instanceof MissingApiKeyError;
    const doc = ruleBasedMarkup(text, { defaultTitle: s.title });
    return {
      doc,
      events: [
        {
          node: "segment-annotate",
          status: fb ? "fallback" : "error",
          message: e?.message ?? String(e),
          at,
        },
        { node: "segment-annotate", status: "ok", message: `${doc.body.length} blocks (rule)`, at: Date.now() },
      ],
    };
  }
}

async function finalize(s: MarkupState): Promise<Partial<MarkupState>> {
  const at = Date.now();
  // Currently a no-op pass-through; left as a hook for future trim / validate.
  return { events: [{ node: "finalize", status: "ok", at }] };
}

export function buildMarkupGraph() {
  const g = new StateGraph(A)
    .addNode("pre-clean", preClean as any)
    .addNode("segment-annotate", segmentAndAnnotate as any)
    .addNode("finalize", finalize as any);
  g.addEdge(START, "pre-clean");
  g.addEdge("pre-clean", "segment-annotate");
  g.addEdge("segment-annotate", "finalize");
  g.addEdge("finalize", END);
  return g.compile();
}

export async function runMarkupGraph(input: {
  text: string;
  title?: string;
  settings?: GujiSettings;
  onEvent?: (e: MarkupState["events"][number]) => void;
}): Promise<GujiDocument> {
  const graph = buildMarkupGraph();
  const init: MarkupState = {
    text: input.text,
    title: input.title,
    settings: input.settings ?? resolveSettings(),
    events: [],
  };
  let last: any = init;
  for await (const chunk of await graph.stream(init as any, { streamMode: "values" })) {
    last = chunk;
    if (input.onEvent && Array.isArray(chunk.events)) {
      for (const e of chunk.events) input.onEvent(e);
    }
  }
  return (last.doc as GujiDocument) ?? ruleBasedMarkup(input.text, { defaultTitle: input.title });
}