/**
 * GB/T 汉文古籍版式描述规范 → Skill converter.
 *
 * Implements the subset of `Format.xml` defined in 《汉文古籍版式描述规范》
 * (2023-12-09 实施) that maps cleanly onto our Skill model.
 *
 * Supports two input shapes:
 *  1. A `<format>` XML string (or whole document with `<root><formats><format/>…`).
 *  2. A pre-parsed `FormatSpec` object (produced by humans/agents from an image).
 *
 * Conversion rules:
 *  - DPI is read from `<format dpi="...">`; pixel values are converted to mm
 *    via `mm = px / dpi * 25.4`, falling back to 200 dpi when unspecified.
 *  - `page_width × page_height` → `page.size` (mm strings).
 *  - `page_frame` (left,top,right,bottom px) → `page.margin` (pt).
 *  - `box_and_line.left_column_num + right_column_num` → `layout.columnsPerHalfLeaf`.
 *  - `box_and_line.show_column_line` (any "1") → `layout.columnRules: true`.
 *  - `box_space` non-zero → `page.border.style = "double"` else `"frame+rules"`.
 *  - First `<font>` (largest size with style 0 or no `@` prefix) → main font.
 *  - Smallest `<font>` → note font (and infers double-line notes).
 */

import { defaultXianzhuangEdition, type Skill } from "@guji/core";

/** Appended to vision LLM prompts (layout-vision / skill-author image flow). */
export const GUJI_PAGE_LAYOUT_VISION_PROMPT = `
另请按古籍书页版式术语识别（书影可见则填写，不可见则省略）：
1. 版框：around-single（四周单边）/ around-double（四周双边）/ left-right-double（左右双边）
2. 行款：已由 leftColumnNum、rightColumnNum、estCharsPerColumn 体现；若有小字双行夹注请注明 noteDoubleLine: true
3. 版心/书口：mouthStyle = white | small-black | large-black（白口/小黑口/大黑口）
4. 鱼尾：fishtailCount = 0 | 1 | 2；fishtailDecorated = true 表示花鱼尾
5. 版心刻字：imprintTitle / imprintVolume / imprintLeaf（是否镌书名、卷次、叶码）
6. 书耳：bookEar = true/false；bookEarText = 耳题文字
7. 栏线颜色：ruleColor = black | red（乌丝栏/朱丝栏）
`;

export interface FormatFontSpec {
  id?: number;
  name?: string;
  face?: string;
  size?: number;        // pixels (height)
  widthRatio?: number;
  charSpace?: number;   // pixels
  style?: number;       // bitfield: 1 bold | 2 italic | 4 underline | 8 阳文 | 16 阴文
}

export interface FormatParaStyleSpec {
  id?: number;
  name?: string;
  lineSpace?: number;  // px
  headSpace?: number;  // px
  tailSpace?: number;  // px
}

export interface FormatBoxAndLine {
  middleAreaWidth?: number;        // px
  boxSpace?: [number, number, number, number];
  leftColumnNum?: number;
  rightColumnNum?: number;
  showColumnLine?: string;         // CSV "1,1,0,1" — empty = all visible
  columnLineWeight?: number;
  outBoxWeight?: number;
  innerBoxWeight?: number;
}

export interface FormatSpec {
  name?: string;
  dpi?: number;
  pageWidth?: number;   // px
  pageHeight?: number;  // px
  pageFrame?: [number, number, number, number];
  fonts?: FormatFontSpec[];
  paraStyles?: FormatParaStyleSpec[];
  boxAndLine?: FormatBoxAndLine;
  /** Estimated number of characters per column (not in GB spec; derived from para style + frame). */
  estCharsPerColumn?: number;
  /** Vision-inferred page-layout terms (see GUJI_PAGE_LAYOUT_VISION_PROMPT). */
  frameSides?: "around-single" | "around-double" | "left-right-double";
  ruleColor?: "black" | "red" | "blue" | "green";
  mouthStyle?: "white" | "small-black" | "large-black";
  fishtailCount?: 0 | 1 | 2;
  fishtailDecorated?: boolean;
  bookEar?: boolean;
  bookEarText?: string;
  imprintTitle?: boolean;
  imprintVolume?: boolean;
  imprintLeaf?: boolean;
  noteDoubleLine?: boolean;
}

const DEFAULT_DPI = 200;

export function pxToMm(px: number, dpi: number = DEFAULT_DPI): number {
  return (px / dpi) * 25.4;
}
export function pxToPt(px: number, dpi: number = DEFAULT_DPI): number {
  return (px / dpi) * 72;
}

/** Parse a Format.xml string into a FormatSpec (very permissive, regex-based). */
export function parseFormatXml(xml: string): FormatSpec {
  const attr = (tag: string, body: string, name: string): string | undefined => {
    const re = new RegExp(`${name}\\s*=\\s*"([^"]*)"`, "i");
    const m = re.exec(body);
    return m?.[1];
  };
  const num = (s?: string): number | undefined => (s != null && s !== "" ? Number(s) : undefined);
  const csv4 = (s?: string): [number, number, number, number] | undefined => {
    if (!s) return undefined;
    const xs = s.split(",").map((v) => Number(v.trim()));
    if (xs.length !== 4 || xs.some((v) => Number.isNaN(v))) return undefined;
    return [xs[0]!, xs[1]!, xs[2]!, xs[3]!];
  };

  const formatMatch = /<format\b([^>]*)>([\s\S]*?)<\/format>/i.exec(xml);
  const head = formatMatch?.[1] ?? "";
  const body = formatMatch?.[2] ?? xml;

  const spec: FormatSpec = {
    name: attr("format", head, "name"),
    dpi: num(attr("format", head, "dpi")) ?? DEFAULT_DPI,
    pageWidth: num(attr("format", head, "page_width")),
    pageHeight: num(attr("format", head, "page_height")),
    pageFrame: csv4(attr("format", head, "page_frame")),
  };

  // box_and_line — self-closing or with body
  const balMatch = /<box_and_line\b([^/>]*)\/?>/i.exec(body);
  if (balMatch) {
    const h = balMatch[1]!;
    spec.boxAndLine = {
      middleAreaWidth: num(attr("", h, "middle_area_width")),
      boxSpace: csv4(attr("", h, "box_space")),
      leftColumnNum: num(attr("", h, "left_column_num")),
      rightColumnNum: num(attr("", h, "right_column_num")),
      showColumnLine: attr("", h, "show_column_line"),
      columnLineWeight: num(attr("", h, "column_line_weight")),
      outBoxWeight: num(attr("", h, "out_box_weight")),
      innerBoxWeight: num(attr("", h, "inner_box_weight")),
    };
  }

  // fonts
  const fonts: FormatFontSpec[] = [];
  const fontRe = /<font\b([^/>]*)\/?>/gi;
  let fm: RegExpExecArray | null;
  while ((fm = fontRe.exec(body))) {
    const h = fm[1]!;
    fonts.push({
      id: num(attr("", h, "id")),
      name: attr("", h, "name"),
      face: attr("", h, "face"),
      size: num(attr("", h, "size")),
      widthRatio: num(attr("", h, "width_stretch_ratio")),
      charSpace: num(attr("", h, "char_space")),
      style: num(attr("", h, "style")),
    });
  }
  if (fonts.length) spec.fonts = fonts;

  // para_styles
  const paraStyles: FormatParaStyleSpec[] = [];
  const psRe = /<para_style\b([^/>]*)\/?>/gi;
  while ((fm = psRe.exec(body))) {
    const h = fm[1]!;
    paraStyles.push({
      id: num(attr("", h, "id")),
      name: attr("", h, "name"),
      lineSpace: num(attr("", h, "line_space")),
      headSpace: num(attr("", h, "head_space")),
      tailSpace: num(attr("", h, "tail_space")),
    });
  }
  if (paraStyles.length) spec.paraStyles = paraStyles;

  return spec;
}

/** Map a FormatSpec to a Skill. */
export function formatSpecToSkill(
  spec: FormatSpec,
  opts: { id?: string; name?: string; description?: string; includeEdition?: boolean } = {}
): Skill {
  const dpi = spec.dpi ?? DEFAULT_DPI;
  const pageW = spec.pageWidth ?? 0;
  const pageH = spec.pageHeight ?? 0;
  const pageMmW = pageW ? pxToMm(pageW, dpi) : 180;
  const pageMmH = pageH ? pxToMm(pageH, dpi) : 260;

  // Compute margins (pt) from page_frame (px from page edge).
  let mTop = 80, mBot = 80, mIn = 60, mOut = 60;
  if (spec.pageFrame && pageW && pageH) {
    const [l, t, r, b] = spec.pageFrame;
    mIn  = Math.round(pxToPt(l, dpi));
    mTop = Math.round(pxToPt(t, dpi));
    mOut = Math.round(pxToPt(pageW - r, dpi));
    mBot = Math.round(pxToPt(pageH - b, dpi));
  }

  const bal = spec.boxAndLine ?? {};
  const leftCols = bal.leftColumnNum ?? 0;
  const rightCols = bal.rightColumnNum ?? 0;
  // GB spec describes both halves of one leaf around 版心; for our half-leaf model
  // we use the larger of the two (or their sum / 2 when nearly equal).
  let columnsPerHalfLeaf = Math.max(leftCols, rightCols);
  if (!columnsPerHalfLeaf) columnsPerHalfLeaf = leftCols + rightCols || 10;

  const hasInnerBox = (bal.boxSpace ?? [0, 0, 0, 0]).some((v) => v > 0);
  const showRules =
    bal.showColumnLine == null || bal.showColumnLine === "" || /1/.test(bal.showColumnLine);
  const borderStyle = hasInnerBox ? "double" : showRules ? "frame+rules" : "single";

  // Font selection: largest size is main, smallest (≥ ~50% of main) is note.
  const fonts = (spec.fonts ?? []).slice().sort((a, b) => (b.size ?? 0) - (a.size ?? 0));
  const mainPx = fonts[0]?.size ?? 28;
  const notePx = fonts.length > 1 ? fonts[fonts.length - 1]!.size ?? mainPx * 0.55 : mainPx * 0.55;
  const mainPt = Math.max(8, Math.round(pxToPt(mainPx, dpi)));
  const notePt = Math.max(6, Math.round(pxToPt(notePx, dpi)));

  // Estimate chars per column from inner box height / (font size + line space).
  let charsPerColumn = spec.estCharsPerColumn ?? 0;
  if (!charsPerColumn && spec.pageFrame && pageH) {
    const [, t, , b] = spec.pageFrame;
    const innerHPx = b - t;
    const ls = spec.paraStyles?.[0]?.lineSpace ?? 4;
    charsPerColumn = Math.max(8, Math.min(28, Math.round(innerHPx / (mainPx + ls))));
  }
  if (!charsPerColumn) charsPerColumn = 20;

  const frameSides = spec.frameSides;
  let borderStyleFinal: string = borderStyle;
  if (frameSides === "around-single") borderStyleFinal = "single";
  else if (frameSides === "around-double") borderStyleFinal = "double";
  else if (frameSides === "left-right-double") borderStyleFinal = "frame+rules";

  const borderColor =
    spec.ruleColor === "red"
      ? "#8b2513"
      : spec.ruleColor === "blue"
        ? "#1a3a6e"
        : spec.ruleColor === "green"
          ? "#2d5a27"
          : "#1a1a1a";

  const mouthStyle = spec.mouthStyle ?? "white";
  const fishtailCount = spec.fishtailCount ?? 1;

  const id = opts.id ?? `gb-${(opts.name ?? spec.name ?? "imported").replace(/[^a-zA-Z0-9_-]+/g, "-").toLowerCase()}`;
  return {
    id,
    name: opts.name ?? spec.name ?? "导入版式",
    description:
      opts.description ??
      `据 GB/T 汉文古籍版式描述规范 自动生成：半叶 ${columnsPerHalfLeaf} 行，每行约 ${charsPerColumn} 字，${hasInnerBox ? "四周双边" : "左右单边"}。`,
    direction: "vertical",
    page: {
      size: [`${pageMmW.toFixed(0)}mm`, `${pageMmH.toFixed(0)}mm`],
      margin: { top: mTop, bottom: mBot, inner: mIn, outer: mOut },
      border: {
        style: borderStyleFinal as any,
        color: borderColor,
        strokeWidth: (bal.outBoxWeight ?? 2) > 2 ? 1.0 : 0.7,
      },
      banner: { kind: "yuwei", text: "{{book}}", showPageNo: true },
      centerFold: {
        width: Math.max(10, Math.round(pxToPt(bal.middleAreaWidth ?? 28, dpi) * 0.5)),
        mouthStyle,
        fishtail: {
          count: fishtailCount,
          decorated: spec.fishtailDecorated,
          positionRatio: 0.25,
        },
        imprint: {
          showTitle: spec.imprintTitle !== false,
          showVolume: spec.imprintVolume !== false,
          showLeaf: spec.imprintLeaf !== false,
          showCutter: false,
        },
      },
    },
    edition: opts?.includeEdition === false ? undefined : defaultXianzhuangEdition(),
    layout: {
      columnsPerHalfLeaf,
      charsPerColumn,
      columnRules: showRules,
      noteStyle: "double-line-small",
      notePuncStyle: "none",
    },
    fonts: {
      main: { family: "STSong, 宋体, serif", size: mainPt, color: "#000" },
      note: { family: "STSong, 宋体, serif", size: notePt, color: "#000" },
      title: { family: "STSong, 宋体, serif", size: Math.round(mainPt * 1.4), color: "#000", bold: true },
      special: { family: "STKaiti, 楷体, serif", size: mainPt, color: "#000" },
    },
    punctuation: { enable: false, style: "none" },
    missingGlyphs: { strategy: "placeholder" },
    toggles: {
      removePunctuation: false,
      hideNotes: false,
      enableCircling: true,
      showColumnRules: showRules,
    },
    circling: {
      enabled: true,
      defaultStyle: "circle",
      defaultSide: "right",
      size: 0.3,
    },
    gbSpec: {
      dpi,
      pagePixelSize: pageW && pageH ? [pageW, pageH] : undefined,
      pageFrame: spec.pageFrame,
      halfLeafColumns: { right: rightCols, left: leftCols },
      middleAreaWidth: bal.middleAreaWidth,
      boxSpace: bal.boxSpace,
    },
    authored: true,
  };
}

/** One-shot: parse XML text and return a Skill. */
export function formatXmlToSkill(xml: string, opts?: { id?: string; name?: string; description?: string }): Skill {
  return formatSpecToSkill(parseFormatXml(xml), opts);
}