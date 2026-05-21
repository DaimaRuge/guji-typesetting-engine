/**
 * SkillAuthorAgent — given 1-3 book-leaf images (书影) plus a free-form
 * description, drafts a new Skill. Supports two flows:
 *
 *  1. Description-only (legacy): rule-based or LLM text-only inference.
 *  2. Image-based recognition: ask a vision-capable LLM to estimate the GB/T
 *     `Format.xml` fields (DPI, page size in pixels, page_frame, half-leaf
 *     column counts, font sizes, etc.) by inspecting one or more book leaves,
 *     then convert that FormatSpec to a Skill via `formatSpecToSkill`.
 *
 * The image flow follows 《汉文古籍版式描述规范》(GB/T 2023): the prompt
 * instructs the model to fill the exact fields the spec defines, so the
 * output is canonical and reproducible.
 */

import { generateObject, type LanguageModel } from "ai";
import { z } from "zod";
import { defaultXianzhuangEdition, stringifySkill, type Skill } from "@guji/core";
import { ZSkillAuthored } from "./schemas";
import { formatSpecToSkill, GUJI_PAGE_LAYOUT_VISION_PROMPT, type FormatSpec } from "./format-spec";

export interface SkillAuthorInput {
  model?: LanguageModel;
  /** Free-form description of the book/edition. */
  description?: string;
  /** Optional book-leaf images. `data` is base64 (no data: prefix). */
  images?: { mime: string; data: string }[];
  /** Force image-based GB/T recognition even when no description is provided. */
  recognizeFromImage?: boolean;
  /** Optional name override for the produced Skill. */
  name?: string;
  /** Optional id override. */
  id?: string;
}

export interface SkillAuthorOutput {
  skill: Skill;
  yaml: string;
  /** When image recognition runs, the inferred FormatSpec is preserved here. */
  formatSpec?: FormatSpec;
}

const DESC_SYSTEM_PROMPT = `你是古籍版式专家。根据用户描述（与可选书影）推断版式参数：
- 整体方向（vertical / horizontal）
- 页面尺寸（mm）与版心边距
- 半叶行数（columnsPerHalfLeaf）与每行字数（charsPerColumn）
- 字体大小（pt）：main / note
- 注疏样式
请输出 JSON。`;

const IMAGE_SYSTEM_PROMPT = `你是古籍版式识别专家。请按 GB/T《汉文古籍版式描述规范》填写所观察到的书影版式参数。
请尽量基于像素估计，并保持单位一致（像素）：
- dpi: 可估测为 200，除非用户另行说明
- pageWidth / pageHeight: 整张书叶（书面）的像素宽高
- pageFrame: 版框四边（左,上,右,下）的像素坐标
- boxAndLine.leftColumnNum / rightColumnNum: 版心两侧的行数（半叶整体的行数 = 左 + 右；若版心居中则一般相等）
- boxAndLine.boxSpace: 内外框间距（左,上,右,下），无内框线则为 0,0,0,0
- boxAndLine.showColumnLine: 是否显示栏线，"1" 表示显示
- fonts: 至少给出 main 与 note 两种字号（像素高度）
- estCharsPerColumn: 每行字数（仔细数最长一行）
若不能确定某字段，可置 0 或省略。仅输出 JSON。${GUJI_PAGE_LAYOUT_VISION_PROMPT}`;

const ZFormatSpec = z.object({
  name: z.string().optional(),
  dpi: z.number().optional(),
  pageWidth: z.number().optional(),
  pageHeight: z.number().optional(),
  pageFrame: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
  estCharsPerColumn: z.number().optional(),
  fonts: z
    .array(
      z.object({
        id: z.number().optional(),
        name: z.string().optional(),
        size: z.number().optional(),
        style: z.number().optional(),
      })
    )
    .optional(),
  paraStyles: z
    .array(
      z.object({
        id: z.number().optional(),
        lineSpace: z.number().optional(),
        headSpace: z.number().optional(),
        tailSpace: z.number().optional(),
      })
    )
    .optional(),
  boxAndLine: z
    .object({
      middleAreaWidth: z.number().optional(),
      boxSpace: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
      leftColumnNum: z.number().optional(),
      rightColumnNum: z.number().optional(),
      showColumnLine: z.string().optional(),
      columnLineWeight: z.number().optional(),
      outBoxWeight: z.number().optional(),
      innerBoxWeight: z.number().optional(),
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

export async function runSkillAuthorAgent(input: SkillAuthorInput): Promise<SkillAuthorOutput> {
  const useImage = (input.recognizeFromImage ?? !!input.images?.length) && (input.images?.length ?? 0) > 0;

  if (!input.model) {
    const skill = heuristicAuthor(input);
    return { skill, yaml: stringifySkill(skill) };
  }

  if (useImage) {
    return await runImageRecognition(input);
  }

  const { object } = await generateObject({
    model: input.model,
    schema: ZSkillAuthored,
    system: DESC_SYSTEM_PROMPT,
    prompt: `描述：${input.description ?? ""}`,
  });
  const skill: Skill = objectToSkill(object, input);
  return { skill, yaml: stringifySkill(skill) };
}

async function runImageRecognition(input: SkillAuthorInput): Promise<SkillAuthorOutput> {
  const userParts: any[] = [
    { type: "text", text: `请识别下列书影并按规范输出 FormatSpec。${input.description ? `用户附加描述：${input.description}` : ""}` },
  ];
  for (const img of input.images ?? []) {
    userParts.push({ type: "image", image: `data:${img.mime};base64,${img.data}` });
  }
  const { object } = await generateObject({
    model: input.model!,
    schema: ZFormatSpec,
    system: IMAGE_SYSTEM_PROMPT,
    messages: [{ role: "user", content: userParts }],
  });
  const spec: FormatSpec = object as any;
  const skill = formatSpecToSkill(spec, { id: input.id, name: input.name ?? spec.name, description: input.description });
  return { skill, yaml: stringifySkill(skill), formatSpec: spec };
}

function objectToSkill(object: any, input: SkillAuthorInput): Skill {
  return {
    id: input.id ?? object.id,
    name: input.name ?? object.name,
    description: object.description,
    direction: object.direction,
    page: {
      size: object.page.size,
      margin: object.page.margin,
      border: { style: "frame", color: "#222", strokeWidth: 0.6 },
      banner: { kind: object.direction === "vertical" ? "yuwei" : "modern-running-head", showPageNo: true },
      centerFold:
        object.direction === "vertical"
          ? {
              width: 14,
              mouthStyle: "white",
              fishtail: { count: 1, positionRatio: 0.25 },
              imprint: { showTitle: true, showLeaf: true },
            }
          : undefined,
    },
    layout: {
      columnsPerHalfLeaf: object.layout.columnsPerHalfLeaf,
      charsPerColumn: object.layout.charsPerColumn,
      columnRules: object.direction === "vertical",
      noteStyle: object.layout.noteStyle,
    },
    fonts: {
      main: { family: "STSong, 宋体, serif", size: object.fonts.mainSize, color: "#000" },
      note: { family: "STSong, 宋体, serif", size: object.fonts.noteSize, color: "#000" },
      title: { family: "STSong, 宋体, serif", size: object.fonts.mainSize * 1.5, color: "#000", bold: true },
    },
    punctuation: { enable: false, style: "none" },
    toggles: { removePunctuation: false, hideNotes: false, enableCircling: true },
    circling: { enabled: true, defaultStyle: "circle", defaultSide: "right", size: 0.3 },
    edition: object.direction === "vertical" ? defaultXianzhuangEdition() : undefined,
    authored: true,
  } as Skill;
}

function heuristicAuthor(input: SkillAuthorInput): Skill {
  const desc = input.description ?? "";
  const m1 = /半叶?\s*([一二三四五六七八九十]+|\d+)\s*行/.exec(desc);
  const m2 = /每行\s*([一二三四五六七八九十百]+|\d+)\s*字/.exec(desc);
  const cols = m1 ? cnNum(m1[1]!) : 9;
  const chars = m2 ? cnNum(m2[1]!) : 20;
  const id = input.id ?? `authored-${cols}x${chars}`;
  return {
    id,
    name: input.name ?? `自动版式 ${cols}行${chars}字`,
    description: desc || `${cols}行${chars}字 用户自定义版式`,
    direction: /横排|横向|横/.test(desc) ? "horizontal" : "vertical",
    page: {
      size: ["180mm", "270mm"],
      margin: { top: 70, bottom: 70, inner: 55, outer: 55 },
      border: { style: "frame", color: "#222", strokeWidth: 0.6 },
      banner: { kind: "yuwei", showPageNo: true },
      centerFold: {
        width: 14,
        mouthStyle: /黑口|大黑/.test(desc) ? "large-black" : /小黑|细黑/.test(desc) ? "small-black" : "white",
        fishtail: {
          count: /双鱼尾|双尾/.test(desc) ? 2 : /鱼尾|鱼/.test(desc) ? 1 : 1,
          decorated: /花鱼尾/.test(desc),
        },
        imprint: { showTitle: true, showVolume: /卷/.test(desc), showLeaf: true },
      },
    },
    layout: {
      columnsPerHalfLeaf: cols,
      charsPerColumn: chars,
      columnRules: true,
      noteStyle: "double-line-small",
    },
    fonts: {
      main: { family: "STSong, 宋体, serif", size: 14, color: "#000" },
      note: { family: "STSong, 宋体, serif", size: 9, color: "#000" },
      title: { family: "STSong, 宋体, serif", size: 22, color: "#000", bold: true },
    },
    punctuation: { enable: false, style: "none" },
    toggles: { removePunctuation: false, hideNotes: false, enableCircling: true },
    circling: { enabled: true, defaultStyle: "circle", defaultSide: "right", size: 0.3 },
    edition: /横排|横向|横/.test(desc) ? undefined : defaultXianzhuangEdition(),
    authored: true,
  } as Skill;
}

function cnNum(s: string): number {
  if (/^\d+$/.test(s)) return parseInt(s, 10);
  const map: Record<string, number> = {
    一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10,
    十一: 11, 十二: 12, 十三: 13, 十四: 14, 十五: 15, 十六: 16, 十七: 17,
    十八: 18, 十九: 19, 二十: 20, 二十一: 21, 二十二: 22, 二十三: 23, 二十四: 24,
    二十五: 25, 二十六: 26, 二十七: 27, 二十八: 28, 二十九: 29, 三十: 30,
  };
  return map[s] ?? 12;
}