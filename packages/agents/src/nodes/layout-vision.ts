/**
 * LayoutVision node — calls the vision LLM to fill GB/T FormatSpec from one or
 * more book-leaf images. Falls back to a description-only inference when no
 * images are provided, and to a pure-heuristic when no vision API key is
 * configured.
 */

import { generateObject } from "ai";
import { z } from "zod";
import { getVisionModel, MissingApiKeyError } from "@guji/providers";
import { stringifySkill } from "@guji/core";
import {
  formatSpecToSkill,
  GUJI_PAGE_LAYOUT_VISION_PROMPT,
  parseFormatXml,
  type FormatSpec,
} from "../format-spec";
import type { RecognizeState } from "./state";

const IMAGE_SYSTEM_PROMPT = `你是古籍版式识别专家。请按 GB/T《汉文古籍版式描述规范》填写所观察到的书影版式参数。
单位为像素：
- dpi: 默认估测 200
- pageWidth / pageHeight: 整张书叶像素宽高
- pageFrame: 版框四边像素坐标(左,上,右,下)
- boxAndLine.leftColumnNum / rightColumnNum: 版心两侧行数
- boxAndLine.boxSpace: 内外框间距(左,上,右,下)，无内框线则全 0
- boxAndLine.showColumnLine: 是否显示栏线，"1" 显示
- fonts: 至少给出 main 与 note 两种字号(像素)
- estCharsPerColumn: 每行字数(数最长一行)
不确定的字段省略或填 0。${GUJI_PAGE_LAYOUT_VISION_PROMPT}`;

const ZFormatSpec = z.object({
  name: z.string().optional(),
  dpi: z.number().optional(),
  pageWidth: z.number().optional(),
  pageHeight: z.number().optional(),
  pageFrame: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
  estCharsPerColumn: z.number().optional(),
  fonts: z.array(z.object({ size: z.number().optional(), style: z.number().optional() })).optional(),
  paraStyles: z.array(z.object({ lineSpace: z.number().optional() })).optional(),
  boxAndLine: z
    .object({
      middleAreaWidth: z.number().optional(),
      boxSpace: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
      leftColumnNum: z.number().optional(),
      rightColumnNum: z.number().optional(),
      showColumnLine: z.string().optional(),
    })
    .optional(),
  frameSides: z.enum(["around-single", "around-double", "left-right-double"]).optional(),
  ruleColor: z.enum(["black", "red", "blue", "green"]).optional(),
  mouthStyle: z.enum(["white", "small-black", "large-black"]).optional(),
  fishtailCount: z.union([z.literal(0), z.literal(1), z.literal(2)]).optional(),
  fishtailDecorated: z.boolean().optional(),
  bookEar: z.boolean().optional(),
  bookEarText: z.string().optional(),
  imprintTitle: z.boolean().optional(),
  imprintVolume: z.boolean().optional(),
  imprintLeaf: z.boolean().optional(),
  noteDoubleLine: z.boolean().optional(),
});

export async function layoutVisionNode(state: RecognizeState): Promise<Partial<RecognizeState>> {
  const at = Date.now();
  const events = [...state.events, { node: "layout-vision", status: "started" as const, at }];

  // Shortcut: user supplied a Format.xml — convert directly.
  if (state.input.formatXml && state.input.formatXml.trim().startsWith("<")) {
    const spec = parseFormatXml(state.input.formatXml);
    const skill = formatSpecToSkill(spec, { name: state.input.description });
    events.push({ node: "layout-vision", status: "ok", message: "from Format.xml", at: Date.now() });
    return { formatSpec: spec, skill, events };
  }

  const images = state.input.images ?? [];
  if (images.length === 0) {
    // No image, no XML → fall through with heuristic Skill so downstream code
    // still has *something* to anchor to.
    const fallback: FormatSpec = { name: state.input.description ?? "未命名版式" };
    const skill = formatSpecToSkill(fallback, { name: state.input.description });
    events.push({ node: "layout-vision", status: "fallback", message: "no image/xml", at: Date.now() });
    return { formatSpec: fallback, skill, events };
  }

  try {
    const model = getVisionModel(state.settings.vision);
    const userParts: any[] = [
      { type: "text", text: `请识别下列书影并按规范输出 FormatSpec。${state.input.description ? `用户附加描述：${state.input.description}` : ""}` },
    ];
    for (const img of images) {
      userParts.push({ type: "image", image: `data:${img.mime};base64,${img.data}` });
    }
    const { object } = await generateObject({
      model,
      schema: ZFormatSpec,
      system: IMAGE_SYSTEM_PROMPT,
      messages: [{ role: "user", content: userParts }],
    });
    const spec = object as FormatSpec;
    const skill = formatSpecToSkill(spec, { name: state.input.description });
    events.push({ node: "layout-vision", status: "ok", message: `vision LLM (${state.settings.vision.provider})`, at: Date.now() });
    // Ensure YAML form is parseable for downstream save-to-disk flows.
    stringifySkill(skill);
    return { formatSpec: spec, skill, events };
  } catch (e: any) {
    if (e instanceof MissingApiKeyError) {
      const fallback: FormatSpec = { name: state.input.description ?? "未命名版式" };
      const skill = formatSpecToSkill(fallback, { name: state.input.description });
      events.push({ node: "layout-vision", status: "fallback", message: "no vision apiKey", at: Date.now() });
      return { formatSpec: fallback, skill, events };
    }
    events.push({ node: "layout-vision", status: "error", message: String(e?.message ?? e), at: Date.now() });
    const fallback: FormatSpec = { name: state.input.description ?? "未命名版式" };
    const skill = formatSpecToSkill(fallback, { name: state.input.description });
    return { formatSpec: fallback, skill, events };
  }
}