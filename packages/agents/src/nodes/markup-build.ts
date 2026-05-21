/**
 * MarkupBuild node — assembles a {@link GujiDocument} from the cleaned and
 * normalized text plus restored illustration assets. Uses the rule-based
 * markup helper so it always succeeds even without an LLM; the result is good
 * enough for the engine to render a first pass that the user can then refine
 * via the Web /customize panel.
 */

import { ruleBasedMarkup } from "../markup-agent";
import type { GujiDocument, Block, BlockImage } from "@guji/core";
import type { RecognizeState } from "./state";

export async function markupBuildNode(state: RecognizeState): Promise<Partial<RecognizeState>> {
  const at = Date.now();
  const events = [...state.events, { node: "markup-build", status: "started" as const, at }];
  const text = state.normalizedText ?? state.cleanText ?? state.rawText ?? "";
  const title = state.input.description?.slice(0, 30) || state.skill?.name || "未命名古籍";
  let doc: GujiDocument;
  if (!text) {
    doc = { meta: { title }, body: [] };
  } else {
    doc = ruleBasedMarkup(text, { defaultTitle: title });
  }
  // Splice illustration blocks in front of body so they render on the first page.
  const illustBlocks: BlockImage[] = (state.restoredAssets ?? []).map((a) => ({
    kind: "image" as const,
    src: `asset:${a.id}`,
    flow: "float" as const,
  }));
  if (illustBlocks.length) {
    (doc.body as Block[]).unshift(...illustBlocks);
  }
  events.push({ node: "markup-build", status: "ok", message: `${doc.body.length} blocks`, at: Date.now() });
  return { doc, events };
}