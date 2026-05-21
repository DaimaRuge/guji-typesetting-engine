/**
 * Author subgraph — produces a {@link Skill} from either a description, one or
 * more book-leaf images, or both. Image flow reuses the LayoutVision node so
 * the GB/T → Skill mapping is identical to {@link runRecognizeGraph}.
 */

import { StateGraph, START, END, Annotation } from "@langchain/langgraph";
import { resolveSettings, type GujiSettings } from "@guji/providers";
import type { Skill } from "@guji/core";
import { stringifySkill } from "@guji/core";
import { runSkillAuthorAgent } from "../skill-author-agent";
import { layoutVisionNode } from "../nodes/layout-vision";
import type { RecognizeState } from "../nodes/state";

interface AuthorState {
  description?: string;
  images?: { mime: string; data: string }[];
  formatXml?: string;
  settings: GujiSettings;
  events: { node: string; status: "started" | "ok" | "fallback" | "error"; message?: string; at: number }[];
  skill?: Skill;
  yaml?: string;
}

const A = Annotation.Root({
  description: Annotation<string | undefined>({ reducer: (_a, b) => b ?? _a, default: () => undefined }),
  images: Annotation<AuthorState["images"]>({ reducer: (_a, b) => b ?? _a, default: () => undefined }),
  formatXml: Annotation<string | undefined>({ reducer: (_a, b) => b ?? _a, default: () => undefined }),
  settings: Annotation<GujiSettings>({ reducer: (_a, b) => b, default: () => resolveSettings() }),
  events: Annotation<AuthorState["events"]>({ reducer: (a, b) => [...(a ?? []), ...(b ?? [])], default: () => [] }),
  skill: Annotation<Skill | undefined>({ reducer: (_a, b) => b ?? _a, default: () => undefined }),
  yaml: Annotation<string | undefined>({ reducer: (_a, b) => b ?? _a, default: () => undefined }),
});

function hasImageOrXml(s: AuthorState): "image-flow" | "desc-flow" {
  if ((s.images && s.images.length > 0) || (s.formatXml && s.formatXml.trim().startsWith("<"))) {
    return "image-flow";
  }
  return "desc-flow";
}

async function imageFlow(s: AuthorState): Promise<Partial<AuthorState>> {
  // Reuse the recognize LayoutVision node by faking a state shape.
  const fake: RecognizeState = {
    input: { images: s.images, description: s.description, formatXml: s.formatXml, settings: s.settings },
    settings: s.settings,
    events: [],
  } as any;
  const out = await layoutVisionNode(fake);
  const skill = out.skill!;
  return {
    skill,
    yaml: stringifySkill(skill),
    events: out.events as AuthorState["events"],
  };
}

async function descFlow(s: AuthorState): Promise<Partial<AuthorState>> {
  const at = Date.now();
  const r = await runSkillAuthorAgent({
    description: s.description ?? "",
    recognizeFromImage: false,
  });
  return {
    skill: r.skill,
    yaml: r.yaml,
    events: [{ node: "desc-flow", status: "ok", message: r.skill.id, at }],
  };
}

async function finalize(_s: AuthorState): Promise<Partial<AuthorState>> {
  return { events: [{ node: "finalize", status: "ok", at: Date.now() }] };
}

export function buildAuthorGraph() {
  const g = new StateGraph(A)
    .addNode("image-flow", imageFlow as any)
    .addNode("desc-flow", descFlow as any)
    .addNode("finalize", finalize as any);
  g.addConditionalEdges(START, hasImageOrXml as any, {
    "image-flow": "image-flow",
    "desc-flow": "desc-flow",
  });
  g.addEdge("image-flow", "finalize");
  g.addEdge("desc-flow", "finalize");
  g.addEdge("finalize", END);
  return g.compile();
}

export async function runAuthorGraph(input: {
  description?: string;
  images?: { mime: string; data: string }[];
  formatXml?: string;
  settings?: GujiSettings;
  onEvent?: (e: AuthorState["events"][number]) => void;
}): Promise<{ skill: Skill; yaml: string }> {
  const graph = buildAuthorGraph();
  const init: AuthorState = {
    description: input.description,
    images: input.images,
    formatXml: input.formatXml,
    settings: input.settings ?? resolveSettings(),
    events: [],
  };
  let last: any = init;
  for await (const chunk of await graph.stream(init as any, { streamMode: "values" })) {
    last = chunk;
    if (input.onEvent && Array.isArray(chunk.events)) for (const e of chunk.events) input.onEvent(e);
  }
  return { skill: last.skill, yaml: last.yaml };
}