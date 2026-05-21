/**
 * Shared state object passed between recognize-graph nodes. Each field starts
 * as `undefined` and is populated by its producing node; the LangGraph
 * channels merge them with last-write-wins reducers.
 */

import type { Skill } from "@guji/core";
import type { GujiSettings, OcrResult } from "@guji/providers";
import type { FormatSpec } from "../format-spec";
import type { GujiDocument } from "@guji/core";

export interface IllustrationDetection {
  bbox: { left: number; top: number; right: number; bottom: number };
  caption: string;
  /** True if vision model judged the region as damaged/incomplete. */
  damaged?: boolean;
}

export interface RestoredAsset {
  id: string;
  /** PNG bytes. */
  bytes: Uint8Array;
  description: string;
  originalBBox?: IllustrationDetection["bbox"];
  /** Restored = ran through image-gen. Otherwise the original crop. */
  restored: boolean;
  /** Provider used when restored = true. */
  provider?: string;
}

export interface TextEdit {
  offset: number;
  from: string;
  to: string;
  reason: "ocr-confusable" | "yitizi" | "punct-clean" | "broken-line" | "llm";
}

export interface RecognizeInput {
  /** Original page-leaf images (base64). The graph processes them sequentially. */
  images?: { mime: string; data: string }[];
  /** Free-form user description (era / format / extra hints). */
  description?: string;
  /** Pre-supplied GB/T Format.xml, skips LayoutVision when present. */
  formatXml?: string;
  /** Caller-controlled settings override; otherwise resolved from disk + env. */
  settings?: GujiSettings;
  /** Toggle individual subgraphs off. */
  options?: {
    skipOcr?: boolean;
    skipIllustration?: boolean;
    skipNormalize?: boolean;
  };
}

export interface RecognizeState {
  input: RecognizeInput;
  settings: GujiSettings;
  /** Logs streamed as graph progresses; used by the Web NDJSON endpoint. */
  events: { node: string; status: "started" | "ok" | "fallback" | "error"; message?: string; at: number }[];

  // produced by LayoutVision (or formatXml shortcut)
  formatSpec?: FormatSpec;
  skill?: Skill;

  // produced by OCR
  ocr?: OcrResult;
  rawText?: string;

  // produced by TextCleaner / CharNormalizer
  cleanText?: string;
  textEdits?: TextEdit[];
  normalizedText?: string;
  charEdits?: TextEdit[];

  // produced by IllustDetector / IllustRestorer
  illustrations?: IllustrationDetection[];
  restoredAssets?: RestoredAsset[];

  // final
  doc?: GujiDocument;
}