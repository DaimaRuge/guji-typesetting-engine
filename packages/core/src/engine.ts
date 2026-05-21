/**
 * Layout engine — turns (Document IR + Skill) into a list of laid-out Pages
 * containing positioned Glyphs and decorations. The output is renderer-agnostic
 * so the same algorithm drives Canvas, SVG and PDF outputs.
 *
 * MVP scope:
 *  - Vertical right-to-left layout (竖排) with fixed columns-per-half-leaf grid
 *  - Horizontal top-to-bottom layout (横排)
 *  - Double-line interlinear notes (双行夹注) — note characters pack into two
 *    sub-columns within one main column slot
 *  - Page border + page-mouth (鱼尾) banner
 *  - Headings, blank lines, manual page breaks
 *  - Marks (circle anchor numbers)
 *
 * Out of scope for this iteration (left for follow-up):
 *  - Tables, multi-column flowing layouts, figure-wrap (FG0/FG1)
 *  - Hanging punctuation (避头尾) — placeholder rule only
 */

import type {
  Block,
  GujiDocument,
  Inline,
  InlineMark,
  InlineNote,
  InlineText,
  Section,
} from "./ir";
import { buildEditionPages } from "./edition-layout";
import { resolveEdition } from "./edition";
import type { Skill, SkillFontEntry } from "./skill";
import { resolveCenterFold, toPt } from "./skill";

// ============ Output types ============

export interface PageBox {
  width: number;
  height: number;
  /** Print area (版心). */
  inner: { x: number; y: number; w: number; h: number };
}

export type GlyphKind = "main" | "note-left" | "note-right" | "title" | "special" | "gword" | "mark";

export interface Glyph {
  kind: GlyphKind;
  ch: string;
  /** Top-left of the glyph cell, in points. */
  x: number;
  y: number;
  size: number;
  /** Cell width and height; for vertical mode the advance is along Y. */
  w: number;
  h: number;
  color?: string;
  bold?: boolean;
  /** For gword: image id. */
  gwordId?: string;
  /** Whether this glyph is a note anchor mark (circled). */
  isMark?: boolean;
  markStyle?: "circle" | "square";
}

export interface Decoration {
  kind:
    | "border"
    | "rule"
    | "banner-text"
    | "page-number"
    | "fish-tail"
    | "center-imprint"
    | "circle-point"
    | "side-emphasis"
    | "edition-bg"
    | "edition-label"
    | "edition-hole";
  x: number;
  y: number;
  w: number;
  h: number;
  text?: string;
  strokeWidth?: number;
  color?: string;
  /** fish-tail: single | double | decorated */
  style?: string;
  /** For side-emphasis: side (right / left). */
  side?: "right" | "left" | "top" | "bottom";
}

export type PageRole =
  | "content"
  | "edition-cover"
  | "edition-title-leaf"
  | "edition-protective-leaf"
  | "edition-spine";

export interface PageOutput {
  pageNo: number;
  box: PageBox;
  glyphs: Glyph[];
  decorations: Decoration[];
  /** True if this page was explicitly marked as blank. */
  blank?: boolean;
  /** Non-body pages from Edition binding layout. */
  role?: PageRole;
}

export interface LayoutResult {
  pages: PageOutput[];
  skill: Skill;
  doc: GujiDocument;
}

// ============ Internal flat token ============

type FlowToken =
  | { kind: "char"; ch: string; font: "main" | "title" | "special"; mark?: never }
  | { kind: "gword"; id: string }
  | { kind: "mark"; n: number; style: "circle" | "square" }
  | { kind: "note-pair"; left: NoteChar[]; right: NoteChar[] } // ready paired
  | { kind: "cp-attach"; side: "right" | "left" | "top" | "bottom"; style: string; color?: string }
  | { kind: "em-attach"; side: "right" | "left"; text: string }
  | { kind: "heading"; text: string; level: 1 | 2 | 3 }
  | { kind: "para-break"; indent?: number; centered?: boolean }
  | { kind: "blank-lines"; count: number }
  | { kind: "page-break"; pageNo?: number; blank?: boolean }
  | { kind: "newline" };

interface NoteChar {
  ch: string;
  kind?: InlineNote["kind"];
}

// ============ Flatten inlines/blocks → FlowTokens ============

function flattenNote(inner: Inline[], kind?: InlineNote["kind"]): NoteChar[] {
  const out: NoteChar[] = [];
  for (const it of inner) {
    if (it.t === "text") {
      for (const ch of it.s) {
        if (ch === "\n") continue;
        out.push({ ch, kind });
      }
    } else if (it.t === "punc") {
      out.push({ ch: it.ch, kind });
    } else if (it.t === "mark") {
      // Note-internal marks remain as circled digits inline (rare)
      const s = `(${it.n})`;
      for (const ch of s) out.push({ ch, kind });
    } else if (it.t === "note" || it.t === "side" || it.t === "circled") {
      out.push(...flattenNote(it.inner, kind));
    }
  }
  return out;
}

function pairNoteChars(chars: NoteChar[]): { left: NoteChar[]; right: NoteChar[] } {
  // Double-line layout: characters alternate into right/left columns (right-first
  // for vertical reading, mimicking 双行小注 convention).
  const right: NoteChar[] = [];
  const left: NoteChar[] = [];
  // Naive even split — first half to right, second half to left, so they read
  // top-to-bottom in each subcolumn (right then left).
  const n = chars.length;
  const half = Math.ceil(n / 2);
  for (let i = 0; i < n; i++) {
    (i < half ? right : left).push(chars[i]!);
  }
  return { left, right };
}

interface FlattenOpts {
  /** Skill toggles flag: drop all punctuation. */
  removePunc?: boolean;
  /** Skill toggles flag: drop notes/sides. */
  hideNotes?: boolean;
}

function flattenInlines(
  inlines: Inline[],
  out: FlowToken[],
  curFont: "main" | "title" | "special" = "main",
  opts: FlattenOpts = {}
) {
  for (const it of inlines) {
    switch (it.t) {
      case "text": {
        const font = (it.font?.slot as any) ?? curFont;
        for (const ch of it.s) {
          if (ch === "\n") {
            out.push({ kind: "newline" });
            continue;
          }
          if (ch === "\u3000" || ch === " ") {
            out.push({ kind: "char", ch: "\u3000", font: "main" });
            continue;
          }
          out.push({ kind: "char", ch, font: font === "note" ? "main" : font });
        }
        break;
      }
      case "punc":
        if (opts.removePunc) break;
        out.push({ kind: "char", ch: it.ch, font: "main" });
        break;
      case "mark":
        out.push({ kind: "mark", n: it.n, style: it.style });
        break;
      case "gword":
        out.push({ kind: "gword", id: it.id });
        break;
      case "circled": {
        flattenInlines(it.inner, out, "special", opts);
        break;
      }
      case "note": {
        if (opts.hideNotes) break;
        const chars = flattenNote(it.inner, it.kind);
        const pair = pairNoteChars(chars);
        out.push({ kind: "note-pair", ...pair });
        break;
      }
      case "side":
        if (opts.hideNotes) break;
        out.push({ kind: "note-pair", ...pairNoteChars(flattenNote(it.inner)) });
        break;
      case "cp":
        out.push({ kind: "cp-attach", side: it.side, style: it.style, color: it.color });
        break;
      case "em": {
        const inner: FlowToken[] = [];
        flattenInlines(it.inner, inner, "special", opts);
        const text = inner.filter((x) => x.kind === "char").map((x: any) => x.ch).join("");
        if (text) out.push({ kind: "em-attach", side: it.side, text });
        break;
      }
      case "br":
        out.push({ kind: "newline" });
        break;
    }
  }
}

function flattenBlocks(blocks: (Block | Section)[], out: FlowToken[], opts: FlattenOpts = {}) {
  for (const b of blocks) {
    if ("kind" in b === false && (b as Section).children) {
      const sec = b as Section;
      out.push({ kind: "heading", text: textOf(sec.title), level: 1 });
      flattenBlocks(sec.children, out, opts);
      if (sec.sections) flattenBlocks(sec.sections, out, opts);
      continue;
    }
    const blk = b as Block;
    switch (blk.kind) {
      case "para": {
        out.push({ kind: "para-break", indent: blk.indent, centered: blk.centered });
        for (let li = 0; li < blk.lines.length; li++) {
          if (li > 0) out.push({ kind: "newline" });
          flattenInlines(blk.lines[li]!, out, "main", opts);
        }
        break;
      }
      case "heading":
        out.push({ kind: "heading", text: textOf(blk.text), level: blk.level });
        break;
      case "blank":
        out.push({ kind: "blank-lines", count: Math.max(1, Math.round(blk.lines)) });
        break;
      case "pageBreak":
        out.push({ kind: "page-break", pageNo: blk.pageNo, blank: blk.blank });
        break;
      case "image":
      case "table":
      case "columns":
      case "cover":
        // Out of MVP scope — represent as a single blank line so paging is sane.
        out.push({ kind: "blank-lines", count: 1 });
        break;
    }
  }
}

function textOf(inlines: Inline[]): string {
  let s = "";
  for (const it of inlines) {
    if (it.t === "text") s += it.s;
    else if (it.t === "punc") s += it.ch;
    else if (it.t === "note" || it.t === "side" || it.t === "circled") s += textOf(it.inner);
  }
  return s;
}

// ============ Layout ============

export function layout(doc: GujiDocument, skill: Skill): LayoutResult {
  const opts: FlattenOpts = {
    removePunc: !!skill.toggles?.removePunctuation,
    hideNotes: !!skill.toggles?.hideNotes,
  };
  const tokens: FlowToken[] = [];
  flattenBlocks(doc.body, tokens, opts);
  const result =
    skill.direction === "vertical"
      ? layoutVertical(doc, skill, tokens)
      : layoutHorizontal(doc, skill, tokens);
  return attachEditionPages(result);
}

function attachEditionPages(result: LayoutResult): LayoutResult {
  const edition = resolveEdition(result.doc, result.skill);
  if (!edition || result.skill.direction !== "vertical") return result;
  const prelude = buildEditionPages(edition, result.skill, result.doc);
  if (!prelude.length) return result;
  const pages = [...prelude, ...result.pages];
  for (let i = 0; i < pages.length; i++) pages[i]!.pageNo = i + 1;
  return { ...result, pages };
}

function pageBox(skill: Skill): PageBox {
  const w = toPt(skill.page.size[0]);
  const h = toPt(skill.page.size[1]);
  const m = skill.page.margin;
  return {
    width: w,
    height: h,
    inner: {
      x: m.inner,
      y: m.top,
      w: w - m.inner - m.outer,
      h: h - m.top - m.bottom,
    },
  };
}

function fontFor(skill: Skill, kind: FlowToken extends { font: infer F } ? F : never): SkillFontEntry {
  if (kind === "title") return skill.fonts.title;
  if (kind === "special") return skill.fonts.special ?? skill.fonts.main;
  return skill.fonts.main;
}

// ============ Vertical layout (right-to-left, top-to-bottom) ============

function layoutVertical(doc: GujiDocument, skill: Skill, tokens: FlowToken[]): LayoutResult {
  const box = pageBox(skill);
  const cols = skill.layout.columnsPerHalfLeaf;
  const charsPerCol = skill.layout.charsPerColumn;
  const colWidth = box.inner.w / cols;
  const cellH = box.inner.h / charsPerCol;
  const mainFont = skill.fonts.main;
  const noteFont = skill.fonts.note;

  const pages: PageOutput[] = [];
  let curPage = newPage(pages.length + 1);
  let colIndex = 0; // 0 = rightmost
  let rowIndex = 0;

  function newPage(pageNo: number): PageOutput {
    const p: PageOutput = { pageNo, box, glyphs: [], decorations: [] };
    drawPageDecor(p, skill, doc);
    return p;
  }

  function flushPage() {
    pages.push(curPage);
  }

  let lastMain: Glyph | null = null;

  function placeMain(ch: string, font: "main" | "title" | "special", isMark = false, markStyle: "circle" | "square" = "circle") {
    if (colIndex >= cols) {
      flushPage();
      curPage = newPage(pages.length + 1);
      colIndex = 0;
      rowIndex = 0;
    }
    if (rowIndex >= charsPerCol) {
      colIndex++;
      rowIndex = 0;
      if (colIndex >= cols) {
        flushPage();
        curPage = newPage(pages.length + 1);
        colIndex = 0;
      }
    }
    const cx = box.inner.x + (cols - 1 - colIndex) * colWidth;
    const cy = box.inner.y + rowIndex * cellH;
    const f = font === "title" ? skill.fonts.title : font === "special" ? skill.fonts.special ?? mainFont : mainFont;
    const g: Glyph = {
      kind: isMark ? "mark" : font === "title" ? "title" : font === "special" ? "special" : "main",
      ch,
      x: cx,
      y: cy,
      size: f.size,
      w: colWidth,
      h: cellH,
      color: f.color,
      bold: f.bold,
      isMark,
      markStyle: isMark ? markStyle : undefined,
    };
    curPage.glyphs.push(g);
    lastMain = g;
    rowIndex++;
  }

  function attachCirclePoint(side: "right" | "left" | "top" | "bottom", style: string, color?: string) {
    if (!lastMain) return;
    if (!(skill.toggles?.enableCircling ?? skill.circling?.enabled ?? true)) return;
    // Vertical layout: "right" of the column means visually the right side of the cell.
    const sizeFactor = skill.circling?.size ?? 0.32;
    const mark = lastMain.h * sizeFactor;
    let mx = lastMain.x + lastMain.w;
    let my = lastMain.y + lastMain.h * 0.05;
    if (side === "left") mx = lastMain.x - mark;
    else if (side === "top") { mx = lastMain.x + lastMain.w * 0.5 - mark / 2; my = lastMain.y - mark; }
    else if (side === "bottom") { mx = lastMain.x + lastMain.w * 0.5 - mark / 2; my = lastMain.y + lastMain.h; }
    curPage.decorations.push({
      kind: "circle-point",
      x: mx,
      y: my,
      w: mark,
      h: mark,
      style,
      color: color ?? skill.circling?.color ?? "#000",
    });
  }

  function attachEmphasis(side: "right" | "left", text: string) {
    if (!lastMain) return;
    // Vertical layout: emphasis flows to the right or left of the column.
    const sub = lastMain.w * 0.45;
    const x = side === "right" ? lastMain.x + lastMain.w - sub * 0.05 : lastMain.x - sub;
    curPage.decorations.push({
      kind: "side-emphasis",
      x,
      y: lastMain.y,
      w: sub,
      h: lastMain.h * Math.min(4, Math.max(1, text.length)),
      text,
      side,
      color: skill.fonts.note.color ?? "#444",
    });
  }

  function placeNotePair(pair: { left: NoteChar[]; right: NoteChar[] }) {
    // Each main cell holds two note chars side-by-side.
    // Right subcolumn comes first when read vertically.
    const halfW = colWidth / 2;
    let r = 0;
    const nRow = Math.max(pair.right.length, pair.left.length);
    while (r < nRow) {
      if (rowIndex >= charsPerCol) {
        colIndex++;
        rowIndex = 0;
        if (colIndex >= cols) {
          flushPage();
          curPage = newPage(pages.length + 1);
          colIndex = 0;
        }
      }
      const cxBase = box.inner.x + (cols - 1 - colIndex) * colWidth;
      const cy = box.inner.y + rowIndex * cellH;
      const right = pair.right[r];
      const left = pair.left[r];
      if (right) {
        curPage.glyphs.push({
          kind: "note-right",
          ch: right.ch,
          x: cxBase + halfW,
          y: cy,
          size: noteFont.size,
          w: halfW,
          h: cellH,
          color: noteFont.color,
        });
      }
      if (left) {
        curPage.glyphs.push({
          kind: "note-left",
          ch: left.ch,
          x: cxBase,
          y: cy,
          size: noteFont.size,
          w: halfW,
          h: cellH,
          color: noteFont.color,
        });
      }
      r++;
      rowIndex++;
    }
  }

  function newLine() {
    if (rowIndex > 0) {
      colIndex++;
      rowIndex = 0;
      if (colIndex >= cols) {
        flushPage();
        curPage = newPage(pages.length + 1);
        colIndex = 0;
      }
    }
  }

  for (const t of tokens) {
    switch (t.kind) {
      case "char":
        placeMain(t.ch, t.font);
        break;
      case "gword":
        // For now render the id as a placeholder; real glyphs would be raster.
        if (colIndex >= cols || rowIndex >= charsPerCol) {
          newLine();
        }
        if (colIndex >= cols) {
          flushPage();
          curPage = newPage(pages.length + 1);
          colIndex = 0;
        }
        {
          const cx = box.inner.x + (cols - 1 - colIndex) * colWidth;
          const cy = box.inner.y + rowIndex * cellH;
          curPage.glyphs.push({
            kind: "gword",
            ch: "□",
            gwordId: t.id,
            x: cx,
            y: cy,
            size: mainFont.size,
            w: colWidth,
            h: cellH,
          });
          rowIndex++;
        }
        break;
      case "mark":
        placeMain(String(t.n), "main", true, t.style);
        break;
      case "note-pair":
        placeNotePair(t);
        break;
      case "cp-attach":
        attachCirclePoint(t.side, t.style, t.color);
        break;
      case "em-attach":
        attachEmphasis(t.side, t.text);
        break;
      case "heading":
        newLine();
        for (const ch of t.text) placeMain(ch, "title");
        newLine();
        break;
      case "para-break":
        newLine();
        // Indent: add `indent` blank cells at top of next line
        if (t.indent) {
          for (let k = 0; k < t.indent; k++) {
            if (colIndex >= cols) {
              flushPage();
              curPage = newPage(pages.length + 1);
              colIndex = 0;
              rowIndex = 0;
            }
            // empty cell — just advance row
            rowIndex++;
            if (rowIndex >= charsPerCol) {
              colIndex++;
              rowIndex = 0;
            }
          }
        }
        break;
      case "blank-lines":
        for (let k = 0; k < t.count; k++) newLine();
        break;
      case "page-break":
        if (t.blank) {
          // Emit current and a blank page
          flushPage();
          const blank = newPage(pages.length + 1);
          blank.blank = true;
          pages.push(blank);
          curPage = newPage(pages.length + 1);
        } else {
          flushPage();
          curPage = newPage(t.pageNo ?? pages.length + 1);
        }
        colIndex = 0;
        rowIndex = 0;
        break;
      case "newline":
        newLine();
        break;
    }
  }

  flushPage();
  return { pages, skill, doc };
}

// ============ Horizontal layout ============

function layoutHorizontal(doc: GujiDocument, skill: Skill, tokens: FlowToken[]): LayoutResult {
  const box = pageBox(skill);
  const charsPerLine = skill.layout.charsPerColumn; // reused as chars-per-row
  const cellW = box.inner.w / charsPerLine;
  const mainFont = skill.fonts.main;
  const noteFont = skill.fonts.note;
  // Compute approx lines per page from main font line-height
  const lineH = mainFont.size * (mainFont.lineHeight ?? 1.6);
  const rowsPerPage = Math.max(1, Math.floor(box.inner.h / lineH));

  const pages: PageOutput[] = [];
  let curPage = newPage(pages.length + 1);
  let col = 0; // char column index in current row
  let row = 0; // row index in current page

  function newPage(pageNo: number): PageOutput {
    const p: PageOutput = { pageNo, box, glyphs: [], decorations: [] };
    drawPageDecor(p, skill, doc);
    return p;
  }
  function flushPage() {
    pages.push(curPage);
  }
  let lastMainH: Glyph | null = null;
  function placeMain(ch: string, font: "main" | "title" | "special", isMark = false, markStyle: "circle" | "square" = "circle") {
    if (col >= charsPerLine) {
      col = 0;
      row++;
    }
    if (row >= rowsPerPage) {
      flushPage();
      curPage = newPage(pages.length + 1);
      col = 0;
      row = 0;
    }
    const f = font === "title" ? skill.fonts.title : font === "special" ? skill.fonts.special ?? mainFont : mainFont;
    const x = box.inner.x + col * cellW;
    const y = box.inner.y + row * lineH;
    const g: Glyph = {
      kind: isMark ? "mark" : font === "title" ? "title" : font === "special" ? "special" : "main",
      ch,
      x,
      y,
      size: f.size,
      w: cellW,
      h: lineH,
      color: f.color,
      bold: f.bold,
      isMark,
      markStyle: isMark ? markStyle : undefined,
    };
    curPage.glyphs.push(g);
    lastMainH = g;
    col++;
  }
  function attachCirclePointH(side: "right" | "left" | "top" | "bottom", style: string, color?: string) {
    if (!lastMainH) return;
    if (!(skill.toggles?.enableCircling ?? skill.circling?.enabled ?? true)) return;
    const sizeFactor = skill.circling?.size ?? 0.32;
    const mark = lastMainH.w * sizeFactor;
    let mx = lastMainH.x + lastMainH.w - mark;
    let my = lastMainH.y - mark;
    if (side === "right") { mx = lastMainH.x + lastMainH.w; my = lastMainH.y + (lastMainH.h - mark) / 2; }
    else if (side === "left") { mx = lastMainH.x - mark; my = lastMainH.y + (lastMainH.h - mark) / 2; }
    else if (side === "bottom") { my = lastMainH.y + lastMainH.h; }
    curPage.decorations.push({
      kind: "circle-point", x: mx, y: my, w: mark, h: mark, style,
      color: color ?? skill.circling?.color ?? "#000",
    });
  }
  function attachEmphasisH(side: "right" | "left", text: string) {
    if (!lastMainH) return;
    const h = lastMainH.h * 0.4;
    const y = side === "right" ? lastMainH.y + lastMainH.h : lastMainH.y - h;
    curPage.decorations.push({
      kind: "side-emphasis", x: lastMainH.x, y, w: lastMainH.w * Math.min(4, text.length), h, text, side,
      color: skill.fonts.note.color ?? "#444",
    });
  }
  function newLine() {
    if (col > 0 || row === 0) {
      col = 0;
      row++;
      if (row >= rowsPerPage) {
        flushPage();
        curPage = newPage(pages.length + 1);
        row = 0;
      }
    }
  }
  function placeNotePair(pair: { left: NoteChar[]; right: NoteChar[] }) {
    // In horizontal mode, double-line notes stack vertically inside one row's
    // height as two half-height lines. For visual simplicity here we render
    // sequentially as small chars on two consecutive sub-rows.
    const halfH = lineH / 2;
    const nCh = Math.max(pair.right.length, pair.left.length);
    let i = 0;
    while (i < nCh) {
      if (col >= charsPerLine) {
        col = 0;
        row++;
      }
      if (row >= rowsPerPage) {
        flushPage();
        curPage = newPage(pages.length + 1);
        col = 0;
        row = 0;
      }
      const x = box.inner.x + col * cellW;
      const y = box.inner.y + row * lineH;
      const r = pair.right[i];
      const l = pair.left[i];
      if (r) {
        curPage.glyphs.push({
          kind: "note-right",
          ch: r.ch,
          x,
          y,
          size: noteFont.size,
          w: cellW,
          h: halfH,
          color: noteFont.color,
        });
      }
      if (l) {
        curPage.glyphs.push({
          kind: "note-left",
          ch: l.ch,
          x,
          y: y + halfH,
          size: noteFont.size,
          w: cellW,
          h: halfH,
          color: noteFont.color,
        });
      }
      col++;
      i++;
    }
  }
  for (const t of tokens) {
    switch (t.kind) {
      case "char":
        placeMain(t.ch, t.font);
        break;
      case "gword":
        if (col >= charsPerLine) {
          col = 0;
          row++;
        }
        if (row >= rowsPerPage) {
          flushPage();
          curPage = newPage(pages.length + 1);
          col = 0;
          row = 0;
        }
        {
          const x = box.inner.x + col * cellW;
          const y = box.inner.y + row * lineH;
          curPage.glyphs.push({
            kind: "gword",
            ch: "□",
            gwordId: t.id,
            x,
            y,
            size: mainFont.size,
            w: cellW,
            h: lineH,
          });
          col++;
        }
        break;
      case "mark":
        placeMain(String(t.n), "main", true, t.style);
        break;
      case "note-pair":
        placeNotePair(t);
        break;
      case "cp-attach":
        attachCirclePointH(t.side, t.style, t.color);
        break;
      case "em-attach":
        attachEmphasisH(t.side, t.text);
        break;
      case "heading":
        newLine();
        for (const ch of t.text) placeMain(ch, "title");
        newLine();
        break;
      case "para-break":
        newLine();
        if (t.indent) {
          for (let k = 0; k < t.indent; k++) {
            col++;
            if (col >= charsPerLine) {
              col = 0;
              row++;
            }
          }
        }
        break;
      case "blank-lines":
        for (let k = 0; k < t.count; k++) newLine();
        break;
      case "page-break":
        if (t.blank) {
          flushPage();
          const blank = newPage(pages.length + 1);
          blank.blank = true;
          pages.push(blank);
          curPage = newPage(pages.length + 1);
        } else {
          flushPage();
          curPage = newPage(t.pageNo ?? pages.length + 1);
        }
        col = 0;
        row = 0;
        break;
      case "newline":
        newLine();
        break;
    }
  }
  flushPage();
  return { pages, skill, doc };
}

// ============ Decorations ============

function drawPageDecor(page: PageOutput, skill: Skill, doc: GujiDocument) {
  const b = skill.page.border;
  if (b && b.style !== "none") {
    const stroke = b.strokeWidth ?? 0.6;
    const color = b.color ?? "#000";
    const inner = page.box.inner;
    page.decorations.push({
      kind: "border",
      x: inner.x,
      y: inner.y,
      w: inner.w,
      h: inner.h,
      strokeWidth: stroke,
      color,
    });
    if (b.style === "double") {
      const pad = 2;
      page.decorations.push({
        kind: "border",
        x: inner.x - pad,
        y: inner.y - pad,
        w: inner.w + pad * 2,
        h: inner.h + pad * 2,
        strokeWidth: stroke,
        color,
      });
    }
    if (b.style === "frame+rules" && skill.direction === "vertical") {
      const cols = skill.layout.columnsPerHalfLeaf;
      const cw = inner.w / cols;
      for (let i = 1; i < cols; i++) {
        const x = inner.x + i * cw;
        page.decorations.push({
          kind: "rule",
          x,
          y: inner.y,
          w: 0,
          h: inner.h,
          strokeWidth: stroke * 0.6,
          color,
        });
      }
    }
  }
  // Banner / running-head
  if (skill.page.banner && skill.page.banner.kind !== "none") {
    const txt = (skill.page.banner.text ?? doc.meta.banner ?? doc.meta.title ?? "").replace(
      /\{\{book\}\}/g,
      doc.meta.title ?? ""
    );
    page.decorations.push({
      kind: "banner-text",
      x: page.box.inner.x,
      y: page.box.inner.y - 8,
      w: page.box.inner.w,
      h: 10,
      text: txt,
    });
    if (skill.page.banner.showPageNo !== false) {
      page.decorations.push({
        kind: "page-number",
        x: page.box.inner.x,
        y: page.box.inner.y + page.box.inner.h + 4,
        w: page.box.inner.w,
        h: 10,
        text: String(page.pageNo),
      });
    }
  }
  drawCenterFoldDecor(page, skill, doc);
}

function tpl(s: string, doc: GujiDocument, pageNo: number): string {
  return s
    .replace(/\{\{book\}\}/g, doc.meta.title ?? "")
    .replace(/\{\{volume\}\}/g, doc.meta.volume ?? "")
    .replace(/\{\{leaf\}\}/g, String(pageNo))
    .replace(/\{\{page\}\}/g, String(pageNo));
}

/** 版心：鱼尾、象鼻、版心刻字（竖排叶心） */
function drawCenterFoldDecor(page: PageOutput, skill: Skill, doc: GujiDocument) {
  const cf = resolveCenterFold(skill);
  if (!cf || skill.direction !== "vertical") return;

  const inner = page.box.inner;
  const cx = inner.x + inner.w / 2;
  const color = cf.color ?? skill.page.border?.color ?? "#1a1a1a";
  const stripW = cf.width ?? 14;
  const ratio = cf.fishtail?.positionRatio ?? 0.25;
  const tailY = inner.y + inner.h * ratio;
  const tailH = Math.max(8, stripW * 0.75);
  const imprintSize = Math.max(6, Math.round((skill.fonts.main.size ?? 12) * 0.45));

  const tailCount = cf.fishtail?.count ?? 1;
  if (tailCount > 0) {
    const style = tailCount >= 2 ? "double" : cf.fishtail?.decorated ? "decorated" : "single";
    page.decorations.push({
      kind: "fish-tail",
      x: cx - stripW / 2,
      y: tailY,
      w: stripW,
      h: tailH,
      style,
      color,
      strokeWidth: 0.7,
    });
  }

  const mouth = cf.mouthStyle ?? "white";
  if (mouth !== "white") {
    const sw = mouth === "large-black" ? 2.2 : 0.75;
    const y0 = tailY + tailH;
    page.decorations.push({
      kind: "rule",
      x: cx,
      y: y0,
      w: 0,
      h: inner.y + inner.h - y0,
      strokeWidth: sw,
      color,
    });
  }

  const imp = cf.imprint ?? {};
  const pushImprint = (text: string, y: number, h: number) => {
    const t = text.trim();
    if (!t || h < imprintSize) return;
    page.decorations.push({
      kind: "center-imprint",
      x: cx - stripW / 2,
      y,
      w: stripW,
      h,
      text: t,
      color,
      strokeWidth: imprintSize,
    });
  };

  if (imp.showTitle !== false) {
    const title = tpl(imp.titleTemplate ?? doc.meta.banner ?? doc.meta.title ?? "", doc, page.pageNo);
    const titleH = Math.min(inner.h * 0.2, title.length * imprintSize * 1.05);
    pushImprint(title, Math.max(inner.y, tailY - titleH - 4), titleH);
  }
  if (imp.showVolume) {
    const vol = tpl(imp.volumeTemplate ?? doc.meta.volume ?? "", doc, page.pageNo);
    pushImprint(vol, tailY + tailH + 2, Math.min(40, vol.length * imprintSize * 1.1));
  }
  if (imp.showLeaf !== false) {
    const leaf = tpl(imp.leafTemplate ?? String(page.pageNo), doc, page.pageNo);
    const leafH = leaf.length * imprintSize * 1.1;
    pushImprint(leaf, inner.y + inner.h - leafH - 6, leafH);
  }
  if (imp.showCutter) {
    const cutter = tpl(imp.cutterTemplate ?? "", doc, page.pageNo);
    pushImprint(cutter, inner.y + inner.h * 0.55, Math.min(30, cutter.length * imprintSize * 1.1));
  }
}
