/**
 * Guji Document IR — a JSON tree that fully captures EasyPage markup semantics
 * (see [易排42版改進.txt](../../../../易排説明文本/易排42版改進.txt)) and supports
 * Daoist canon, Buddhist sutras, and woodblock-print editions.
 */

export type SourceLoc = { line: number; col: number };

export interface FontRef {
  /** Logical font slot: main / note / title / special. Resolved by Skill. */
  slot?: "main" | "note" | "title" | "special";
  /** Optional explicit override (rarely used at IR level). */
  family?: string;
  size?: number;
  color?: string;
  bold?: boolean;
}

// ============ Inline ============

export type Inline =
  | InlineText
  | InlineNote
  | InlineSide
  | InlineMark
  | InlineGword
  | InlinePunc
  | InlineCircled
  | InlineCirclePoint
  | InlineEmphasis
  | InlineLineBreak;

export interface InlineBase {
  source?: SourceLoc;
}

export interface InlineText extends InlineBase {
  t: "text";
  s: string;
  font?: FontRef;
}

/** Double-line interlinear note (双行夹注 / 集解·索隐·正义). */
export interface InlineNote extends InlineBase {
  t: "note";
  kind: "jijie" | "suoyin" | "zhengyi" | "jiao" | "yi" | "custom";
  inner: Inline[];
}

/** Marginalia: 眉批 (top) / 侧批 (right/left) / footer (bottom). */
export interface InlineSide extends InlineBase {
  t: "side";
  pos: "top" | "right" | "bottom" | "left";
  /** Offset in units of one main-char height, may be negative (EasyPage 【CP*+n】). */
  offset?: number;
  inner: Inline[];
}

/** Note anchor / superscripted reference number. */
export interface InlineMark extends InlineBase {
  t: "mark";
  n: number;
  style: "circle" | "square";
}

/** Missing-character placeholder rendered from a glyph image. */
export interface InlineGword extends InlineBase {
  t: "gword";
  id: string;
}

export interface InlinePunc extends InlineBase {
  t: "punc";
  ch: string;
  halfBracket?: boolean;
}

export interface InlineCircled extends InlineBase {
  t: "circled";
  inner: Inline[];
  shape?: "circle" | "square";
}


/** 古籍圈点：在主字旁加点/圈/三角，传统校点符号。 */
export interface InlineCirclePoint extends InlineBase {
  t: "cp";
  /** Which side of the main glyph the mark sits on. */
  side: "right" | "left" | "top" | "bottom";
  /** Visual style. */
  style: "circle" | "dot" | "dot-large" | "tick" | "triangle" | "dot-double";
  /** Optional color. */
  color?: string;
}

/** 强调侧批 (古籍 旁批/旁注): 紧贴主字旁的小字短注。 */
export interface InlineEmphasis extends InlineBase {
  t: "em";
  side: "right" | "left";
  inner: Inline[];
}
export interface InlineLineBreak extends InlineBase {
  t: "br";
}

// ============ Block ============

export type Block =
  | BlockPara
  | BlockHeading
  | BlockImage
  | BlockTable
  | BlockColumns
  | BlockBlank
  | BlockPageBreak
  | BlockCover;

export interface BlockBase {
  source?: SourceLoc;
}

export interface BlockPara extends BlockBase {
  kind: "para";
  /** Each entry is one logical line. Multi-line allows manual line breaks. */
  lines: Inline[][];
  indent?: number;
  centered?: boolean;
}

export interface BlockHeading extends BlockBase {
  kind: "heading";
  level: 1 | 2 | 3;
  text: Inline[];
}

export interface BlockImage extends BlockBase {
  kind: "image";
  src: string;
  flow: "inline" | "float";
  size?: [number, number];
  splitMode?: 0 | 1;
}

export interface BlockTable extends BlockBase {
  kind: "table";
  rows: Inline[][][];
  tableSkill?: string;
}

export interface BlockColumns extends BlockBase {
  kind: "columns";
  cols: Block[][];
}

export interface BlockBlank extends BlockBase {
  kind: "blank";
  /** Number of empty lines, may be fractional. */
  lines: number;
}

export interface BlockPageBreak extends BlockBase {
  kind: "pageBreak";
  pageNo?: number;
  blank?: boolean;
}

export interface BlockCover extends BlockBase {
  kind: "cover";
  bgImage?: string;
  /** Absolutely positioned cover texts (EasyPage 【WZ x*y-dx+dyD/X】). */
  texts: { x: number; y: number; dx: number; dy: number; vertical: boolean; text: string; font?: FontRef }[];
}

// ============ Section / Document ============

export interface Section {
  kind: "juan" | "pian" | "zhang";
  title: Inline[];
  children: Block[];
  /** Subsections (e.g. 卷 contains 篇). */
  sections?: Section[];
}

export interface DocumentMeta {
  title: string;
  volume?: string;
  sourceEdition?: string;
  author?: string;
  annotators?: string[];
  /** Page banner template — EasyPage 【BX】. */
  banner?: string;
}

export interface GujiDocument {
  meta: DocumentMeta;
  cover?: BlockCover;
  /** 装订版式（书衣、书名叶、书脊等）；优先于 skill.edition */
  edition?: import("./edition").Edition;
  body: (Section | Block)[];
}

// ============ Helpers ============

export function plainText(inlines: Inline[]): string {
  let out = "";
  for (const it of inlines) {
    switch (it.t) {
      case "text":
        out += it.s;
        break;
      case "punc":
        out += it.ch;
        break;
      case "gword":
        out += `[字${it.id}]`;
        break;
      case "note":
      case "side":
      case "circled":
        out += plainText(it.inner);
        break;
      case "mark":
        out += `(${it.n})`;
        break;
      case "cp":
      case "em":
        break;
      case "br":
        out += "\n";
        break;
    }
  }
  return out;
}

export function walkInlines(inlines: Inline[], visit: (i: Inline) => void): void {
  for (const it of inlines) {
    visit(it);
    if (it.t === "note" || it.t === "side" || it.t === "circled") {
      walkInlines(it.inner, visit);
    }
  }
}
