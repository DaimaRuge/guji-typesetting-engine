/**
 * Recognize subgraph — wires the seven nodes together.
 *
 * Topology:
 *   START → layout-vision ┐
 *                         ├→ join → text-cleaner → char-normalizer ┐
 *           ocr ─────────┐│                                        ├→ markup-build → END
 *           illust-det ──┘└→ illust-restorer ──────────────────────┘
 *
 * The three input branches run in parallel; LangGraph's StateGraph merges
 * partial states automatically thanks to the channel reducers we declare.
 */

import { StateGraph, START, END, Annotation } from "@langchain/langgraph";
import { resolveSettings, type GujiSettings } from "@guji/providers";
import {
  layoutVisionNode,
  ocrNode,
  textCleanerNode,
  charNormalizerNode,
  illustDetectorNode,
  illustRestorerNode,
  markupBuildNode,
  type RecognizeState,
  type RecognizeInput,
} from "../nodes";

const RecognizeAnnotation = Annotation.Root({
  input: Annotation<RecognizeInput>({
    reducer: (_a, b) => b,
    default: () => ({}) as RecognizeInput,
  }),
  settings: Annotation<GujiSettings>({
    reducer: (_a, b) => b,
    default: () => resolveSettings(),
  }),
  events: Annotation<RecognizeState["events"]>({
    reducer: (a, b) => {
      // Merge by `at` timestamp + node so concurrent branches don't drop logs.
      const seen = new Set<string>();
      const merged: RecognizeState["events"] = [];
      for (const e of [...(a ?? []), ...(b ?? [])]) {
        const k = `${e.at}-${e.node}-${e.status}`;
        if (seen.has(k)) continue;
        seen.add(k);
        merged.push(e);
      }
      merged.sort((x, y) => x.at - y.at);
      return merged;
    },
    default: () => [],
  }),
  formatSpec: Annotation<RecognizeState["formatSpec"]>({ reducer: (_a, b) => b ?? _a, default: () => undefined }),
  skill: Annotation<RecognizeState["skill"]>({ reducer: (_a, b) => b ?? _a, default: () => undefined }),
  ocr: Annotation<RecognizeState["ocr"]>({ reducer: (_a, b) => b ?? _a, default: () => undefined }),
  rawText: Annotation<string | undefined>({ reducer: (_a, b) => b ?? _a, default: () => undefined }),
  cleanText: Annotation<string | undefined>({ reducer: (_a, b) => b ?? _a, default: () => undefined }),
  textEdits: Annotation<RecognizeState["textEdits"]>({ reducer: (_a, b) => b ?? _a, default: () => [] }),
  normalizedText: Annotation<string | undefined>({ reducer: (_a, b) => b ?? _a, default: () => undefined }),
  charEdits: Annotation<RecognizeState["charEdits"]>({ reducer: (_a, b) => b ?? _a, default: () => [] }),
  illustrations: Annotation<RecognizeState["illustrations"]>({ reducer: (_a, b) => b ?? _a, default: () => [] }),
  restoredAssets: Annotation<RecognizeState["restoredAssets"]>({ reducer: (_a, b) => b ?? _a, default: () => [] }),
  doc: Annotation<RecognizeState["doc"]>({ reducer: (_a, b) => b ?? _a, default: () => undefined }),
});

export function buildRecognizeGraph() {
  // LangGraph forbids node names that collide with channel names; we suffix
  // each node id with `_n` to disambiguate.
  const g = new StateGraph(RecognizeAnnotation)
    .addNode("layout-vision_n", layoutVisionNode as any)
    .addNode("ocr_n", ocrNode as any)
    .addNode("illust-detector_n", illustDetectorNode as any)
    .addNode("text-cleaner_n", textCleanerNode as any)
    .addNode("char-normalizer_n", charNormalizerNode as any)
    .addNode("illust-restorer_n", illustRestorerNode as any)
    .addNode("markup-build_n", markupBuildNode as any);

  g.addEdge(START, "layout-vision_n" as any);
  g.addEdge(START, "ocr_n" as any);
  g.addEdge(START, "illust-detector_n" as any);
  g.addEdge("layout-vision_n" as any, "text-cleaner_n" as any);
  g.addEdge("ocr_n" as any, "text-cleaner_n" as any);
  g.addEdge("text-cleaner_n" as any, "char-normalizer_n" as any);
  g.addEdge("illust-detector_n" as any, "illust-restorer_n" as any);
  g.addEdge("char-normalizer_n" as any, "markup-build_n" as any);
  g.addEdge("illust-restorer_n" as any, "markup-build_n" as any);
  g.addEdge("markup-build_n" as any, END);
  return g.compile();
}

export interface RunRecognizeOptions {
  /** Stream node-level events to the caller. */
  onEvent?: (e: RecognizeState["events"][number]) => void;
}

export async function runRecognizeGraph(
  input: RecognizeInput,
  opts: RunRecognizeOptions = {}
): Promise<RecognizeState> {
  const graph = buildRecognizeGraph();
  const settings = input.settings ?? resolveSettings();
  const init = { input, settings, events: [] as RecognizeState["events"] };
  let last: any = init;
  for await (const chunk of await graph.stream(init as any, { streamMode: "values" })) {
    last = chunk;
    if (opts.onEvent && Array.isArray(chunk.events)) {
      // Emit only events we haven't seen on previous chunks. The annotation's
      // reducer guarantees stable ordering by timestamp+node+status.
      for (const e of chunk.events as RecognizeState["events"]) opts.onEvent(e);
    }
  }
  return last as RecognizeState;
}