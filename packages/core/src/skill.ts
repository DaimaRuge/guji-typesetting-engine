/**
 * Skill = an ancient-book layout definition (古籍版式).
 *
 * Each Skill is authored as a YAML file. This module defines the schema,
 * provides loader, validation, inheritance/merge, and lookup helpers.
 */

import { parse as parseYaml, stringify as stringifyYaml } from "yaml";

export type Length = number | string; // 100 | "180mm" | "12pt"

export interface SkillPage {
  /** Page outer size. */
  size: [Length, Length];
  /** Inner margins (top/bottom/inner/outer). For horizontal layouts inner=left, outer=right. */
  margin: { top: number; bottom: number; inner: number; outer: number };
  /** Border around the printing area (版心). */
  border?: {
    style: "none" | "single" | "double" | "frame+rules" | "frame";
    color?: string;
    strokeWidth?: number;
  };
  /** Banner / page-mouth (书口·鱼尾) — header strip text. */
  banner?: {
    kind: "none" | "yuwei" | "modern-running-head";
    text?: string;
    showPageNo?: boolean;
  };
  /**
   * 版心 / 书口（叶心）：鱼尾、象鼻、版心刻字。
   * 竖排古籍在 inner 区域水平中线处绘制；横排忽略。
   */
  centerFold?: SkillCenterFold;
  /** Background image (底纹), e.g. xuan-paper texture. */
  ground?: string;
}

/** 鱼尾标记 */
export interface SkillCenterFoldFishtail {
  /** 0 = 无；1 = 单鱼尾；2 = 双鱼尾 */
  count?: 0 | 1 | 2;
  /** 花鱼尾（装饰性） */
  decorated?: boolean;
  /** 距版框顶边的比例，默认 0.25（传统「上四分」） */
  positionRatio?: number;
}

/** 版心镌刻：书名、卷次、叶码、刻工 */
export interface SkillCenterFoldImprint {
  showTitle?: boolean;
  showVolume?: boolean;
  showLeaf?: boolean;
  showCutter?: boolean;
  titleTemplate?: string;
  volumeTemplate?: string;
  leafTemplate?: string;
  cutterTemplate?: string;
}

export interface SkillCenterFold {
  enabled?: boolean;
  /** 版心条宽度 (pt)，用于镌刻与鱼尾定位 */
  width?: number;
  /** 白口 / 小黑口(细黑) / 大黑口(粗黑) — 象鼻 */
  mouthStyle?: "white" | "small-black" | "large-black";
  fishtail?: SkillCenterFoldFishtail;
  imprint?: SkillCenterFoldImprint;
  color?: string;
}

export interface SkillLayout {
  /** Number of columns per half-leaf (半叶行数). For modern horizontal layouts, use 1. */
  columnsPerHalfLeaf: number;
  /** Characters per column (每行字数). */
  charsPerColumn: number;
  /** Whether to draw inter-column rules. */
  columnRules?: boolean;
  /** Double-line interlinear small notes. */
  noteStyle: "double-line-small" | "single-line-small" | "modern-footnote";
  /** Punctuation rendering used inside notes. */
  notePuncStyle?: "judou" | "judian" | "half-bracket" | "none";
  /** EasyPage figure-split mode (FG0 / FG1). */
  imageSplitMode?: 0 | 1;
}

export interface SkillFontEntry {
  family: string;
  size: number;
  color?: string;
  bold?: boolean;
  /** Line-height multiplier relative to size. */
  lineHeight?: number;
}

export interface SkillFonts {
  main: SkillFontEntry;
  note: SkillFontEntry;
  title: SkillFontEntry;
  special?: SkillFontEntry;
}

export interface SkillPunctuation {
  enable: boolean;
  style: "judou" | "judian" | "judou-half-bracket" | "judian-half-bracket" | "modern" | "none";
  showQuotes?: boolean;
}

export interface SkillMissingGlyphs {
  strategy: "gword" | "fallback-font" | "placeholder";
  /** Directory (relative to skill dir) holding gword images keyed by id. */
  gwordDir?: string;
}


/** 古籍圈点配置：在字符旁加传统校点符号。 */
export interface SkillCircling {
  enabled: boolean;
  /** Default mark style when an InlineCirclePoint omits its `style`. */
  defaultStyle?: "circle" | "dot" | "dot-large" | "tick" | "triangle";
  /** Default side. */
  defaultSide?: "right" | "left";
  /** Mark size relative to main font size (e.g. 0.35 = 35% of cell). */
  size?: number;
  color?: string;
}

/** 排版调整 — 可在阅读器/编辑器中实时切换。 */
export interface SkillToggles {
  /** Drop all punctuation glyphs (古籍原貌 mode). */
  removePunctuation?: boolean;
  /** Render only main text; suppress 双行夹注. */
  hideNotes?: boolean;
  /** Render 圈点 marks attached to text. */
  enableCircling?: boolean;
  /** Show inter-column rules in vertical layouts. */
  showColumnRules?: boolean;
}

/** GB/T 汉文古籍版式描述规范 (Format.xml) 中可被本系统直接映射的字段子集，供机器生成 Skill 时填写。 */
export interface SkillGbSpec {
  /** Source DPI used in the original Format.xml (for px → pt conversion). */
  dpi?: number;
  /** Pixel width × height of one leaf in original image. */
  pagePixelSize?: [number, number];
  /** Pixel coords of the 版框 (left, top, right, bottom). */
  pageFrame?: [number, number, number, number];
  /** Half-leaf column counts (right of 版心, left of 版心). */
  halfLeafColumns?: { right: number; left: number };
  /** Middle 版心 width in pixels. */
  middleAreaWidth?: number;
  /** 内外边框距离 (left, top, right, bottom)；0 表示没有内框线. */
  boxSpace?: [number, number, number, number];
}
export interface Skill {
  id: string;
  name: string;
  description?: string;
  /** Skill it inherits from (optional). */
  extends?: string;
  direction: "vertical" | "horizontal";
  page: SkillPage;
  layout: SkillLayout;
  fonts: SkillFonts;
  punctuation: SkillPunctuation;
  missingGlyphs?: SkillMissingGlyphs;
  /** Live-toggleable rendering options. */
  toggles?: SkillToggles;
  /** 古籍圈点支持. */
  circling?: SkillCircling;
  /** Source data when Skill was authored from a GB/T 汉文古籍版式描述规范 (Format.xml). */
  gbSpec?: SkillGbSpec;
  /** Whether this Skill was authored by a user (vs. built-in catalog). */
  authored?: boolean;
  /** 默认装订外观（可被 doc.edition 覆盖） */
  edition?: import("./edition").Edition;
}

// ============ Loader ============

export function parseSkillYaml(src: string): Skill {
  const obj = parseYaml(src);
  return validateSkill(obj);
}

export function stringifySkill(skill: Skill): string {
  return stringifyYaml(skill);
}

export function validateSkill(obj: any): Skill {
  if (!obj || typeof obj !== "object") throw new Error("Skill: not an object");
  const required = ["id", "name", "direction", "page", "layout", "fonts", "punctuation"];
  for (const k of required) {
    if (!(k in obj)) throw new Error(`Skill: missing required field "${k}"`);
  }
  if (obj.direction !== "vertical" && obj.direction !== "horizontal") {
    throw new Error("Skill: direction must be vertical or horizontal");
  }
  if (typeof obj.layout.columnsPerHalfLeaf !== "number") {
    throw new Error("Skill: layout.columnsPerHalfLeaf must be a number");
  }
  return obj as Skill;
}

/** Deep-merge a base skill with an override partial. Used for inheritance and runtime tweaks. */
export function mergeSkill(base: Skill, override: Partial<Skill>): Skill {
  return deepMerge(base, override) as Skill;
}

function deepMerge<T>(a: T, b: any): T {
  if (b === undefined || b === null) return a;
  if (Array.isArray(a) || Array.isArray(b)) return (b ?? a) as T;
  if (typeof a !== "object" || typeof b !== "object") return b as T;
  const out: any = { ...a };
  for (const k of Object.keys(b)) {
    out[k] = deepMerge((a as any)[k], b[k]);
  }
  return out;
}

// ============ Length helpers ============

const MM_TO_PT = 2.83465;
const IN_TO_PT = 72;

/** Convert a length (number, "12pt", "180mm", "1in") to points. */
/** Resolve effective 版心 settings (explicit centerFold or legacy yuwei banner). */
export function resolveCenterFold(skill: Skill): SkillCenterFold | null {
  const cf = skill.page.centerFold;
  if (cf?.enabled === false) return null;
  if (cf) return cf;
  if (skill.direction !== "vertical") return null;
  if (skill.page.banner?.kind === "yuwei") {
    return {
      width: 14,
      mouthStyle: "white",
      fishtail: { count: 1, positionRatio: 0.25 },
      imprint: {
        showTitle: true,
        showVolume: !!skill.page.banner.text,
        showLeaf: skill.page.banner.showPageNo !== false,
      },
    };
  }
  return null;
}

export function toPt(v: Length): number {
  if (typeof v === "number") return v;
  const m = /^(-?\d*\.?\d+)\s*(pt|mm|cm|in|px)?$/.exec(v.trim());
  if (!m) throw new Error(`Invalid length: ${v}`);
  const n = parseFloat(m[1]!);
  const unit = m[2] ?? "pt";
  switch (unit) {
    case "pt":
      return n;
    case "mm":
      return n * MM_TO_PT;
    case "cm":
      return n * 10 * MM_TO_PT;
    case "in":
      return n * IN_TO_PT;
    case "px":
      return n * 0.75;
    default:
      throw new Error(`Unknown unit: ${unit}`);
  }
}
