/**
 * Render a {@link LayoutResult} to a PDF file using pdf-lib.
 *
 * Notes:
 *  - pdf-lib's default 14 standard fonts cannot render CJK characters. To
 *    actually display CJK glyphs you must register a CJK TTF/OTF (e.g. Noto
 *    Serif CJK SC) via {@link RenderPdfOptions.fontPath}. When no font is
 *    provided, glyphs whose codepoint isn't in WinAnsi are drawn as small
 *    placeholder rectangles so the layout is still visible and the PDF valid.
 *  - PDF Y axis is bottom-up; our IR uses top-down. We flip in this module.
 */

import { readFileSync, existsSync } from "node:fs";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import type { Glyph, LayoutResult, PageOutput } from "@guji/core";

export interface RenderPdfOptions {
  /** Absolute path to a CJK TTF/OTF. Strongly recommended for real output. */
  fontPath?: string;
  /** Optional separate font for bold/title runs. */
  boldFontPath?: string;
  /** Optional small/note font; defaults to fontPath. */
  noteFontPath?: string;
}

export async function renderToPdf(layout: LayoutResult, opts: RenderPdfOptions = {}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  let mainFont: PDFFont;
  let boldFont: PDFFont;
  let noteFont: PDFFont;
  if (opts.fontPath && existsSync(opts.fontPath)) {
    mainFont = await pdf.embedFont(readFileSync(opts.fontPath), { subset: true });
  } else {
    mainFont = await pdf.embedFont(StandardFonts.TimesRoman);
  }
  if (opts.boldFontPath && existsSync(opts.boldFontPath)) {
    boldFont = await pdf.embedFont(readFileSync(opts.boldFontPath), { subset: true });
  } else {
    boldFont = mainFont;
  }
  if (opts.noteFontPath && existsSync(opts.noteFontPath)) {
    noteFont = await pdf.embedFont(readFileSync(opts.noteFontPath), { subset: true });
  } else {
    noteFont = mainFont;
  }
  for (const page of layout.pages) {
    drawPage(pdf, page, { mainFont, boldFont, noteFont });
  }
  return await pdf.save();
}

function drawPage(
  pdf: PDFDocument,
  page: PageOutput,
  fonts: { mainFont: PDFFont; boldFont: PDFFont; noteFont: PDFFont }
) {
  const pdfPage = pdf.addPage([page.box.width, page.box.height]);
  const H = page.box.height;
  if (page.blank) return;
  for (const d of page.decorations) {
    if (d.kind === "border") {
      pdfPage.drawRectangle({
        x: d.x, y: H - d.y - d.h, width: d.w, height: d.h,
        borderColor: parseColor(d.color ?? "#000"),
        borderWidth: d.strokeWidth ?? 0.6,
      });
    } else if (d.kind === "rule") {
      pdfPage.drawLine({
        start: { x: d.x, y: H - d.y },
        end: { x: d.x + d.w, y: H - (d.y + d.h) },
        thickness: d.strokeWidth ?? 0.4,
        color: parseColor(d.color ?? "#666"),
      });
    } else if (d.kind === "banner-text" || d.kind === "page-number") {
      safeDrawText(pdfPage, d.text ?? "", {
        x: d.x + d.w / 2, y: H - d.y - 6, size: d.kind === "banner-text" ? 8 : 7,
        font: fonts.mainFont, color: rgb(0.3, 0.3, 0.3), centered: true,
      });
    } else if (d.kind === "fish-tail") {
      drawFishTail(pdfPage, d, H);
    } else if (d.kind === "center-imprint") {
      drawCenterImprint(pdfPage, d, H, fonts.mainFont);
    } else if (d.kind === "edition-bg") {
      pdfPage.drawRectangle({
        x: d.x,
        y: H - d.y - d.h,
        width: d.w,
        height: d.h,
        color: parseColor(d.color ?? "#faf6eb"),
      });
    } else if (d.kind === "edition-label") {
      safeDrawText(pdfPage, d.text ?? "", {
        x: d.x + d.w / 2,
        y: H - d.y - d.h / 2 - (d.strokeWidth ?? 10) * 0.3,
        size: d.strokeWidth ?? 10,
        font: fonts.mainFont,
        color: parseColor(d.color ?? "#333"),
        centered: true,
      });
    } else if (d.kind === "edition-hole") {
      pdfPage.drawCircle({
        x: d.x + d.w / 2,
        y: H - (d.y + d.h / 2),
        size: d.w / 2,
        color: parseColor(d.color ?? "#ffffff"),
        borderColor: rgb(0.4, 0.4, 0.4),
        borderWidth: d.strokeWidth ?? 0.6,
      });
    } else if (d.kind === "circle-point") {
      drawCirclePoint(pdfPage, d, H);
    } else if (d.kind === "side-emphasis") {
      drawSideEmphasis(pdfPage, d, H, fonts.noteFont);
    }
  }
  for (const g of page.glyphs) drawGlyph(pdfPage, g, H, fonts);
}

function drawGlyph(
  pdfPage: any, g: Glyph, H: number,
  fonts: { mainFont: PDFFont; boldFont: PDFFont; noteFont: PDFFont }
) {
  const font = g.kind === "title" || g.bold ? fonts.boldFont
    : g.kind === "note-left" || g.kind === "note-right" ? fonts.noteFont
    : fonts.mainFont;
  const size = g.size;
  const text = g.ch === "\u3000" ? "" : g.ch;
  if (g.isMark) {
    const cx = g.x + g.w / 2, cy = g.y + g.h / 2;
    pdfPage.drawCircle({
      x: cx, y: H - cy, size: Math.min(g.w, g.h) * 0.32,
      borderColor: rgb(0, 0, 0), borderWidth: 0.4,
    });
    if (text) safeDrawText(pdfPage, text, {
      x: cx, y: H - cy - size * 0.7 * 0.32, size: size * 0.7,
      font, centered: true,
    });
    return;
  }
  if (!text) return;
  const cx = g.x + g.w / 2, cy = g.y + g.h / 2;
  safeDrawText(pdfPage, text, {
    x: cx, y: H - cy - size * 0.32, size,
    font, color: g.color ? parseColor(g.color) : rgb(0, 0, 0),
    centered: true,
    placeholderBox: { w: g.w * 0.7, h: g.h * 0.6 },
  });
}

interface DrawOpts {
  x: number; y: number; size: number; font: PDFFont; color?: any; centered?: boolean;
  placeholderBox?: { w: number; h: number };
}

function safeDrawText(pdfPage: any, text: string, opts: DrawOpts) {
  if (!text) return;
  try {
    const w = opts.font.widthOfTextAtSize(text, opts.size);
    pdfPage.drawText(text, {
      x: opts.centered ? opts.x - w / 2 : opts.x,
      y: opts.y, size: opts.size, font: opts.font,
      color: opts.color ?? rgb(0, 0, 0),
    });
  } catch {
    // Glyph cannot be encoded by current font — draw a placeholder rectangle.
    if (opts.placeholderBox) {
      const w = opts.placeholderBox.w, h = opts.placeholderBox.h;
      pdfPage.drawRectangle({
        x: opts.x - w / 2, y: opts.y - h / 4,
        width: w, height: h,
        borderColor: rgb(0.7, 0.7, 0.7), borderWidth: 0.2,
      });
    }
  }
}

function drawFishTail(pdfPage: any, d: any, H: number) {
  const cx = d.x + d.w / 2;
  const yTop = d.y;
  const w = d.w;
  const h = d.h;
  const color = parseColor(d.color ?? "#1a1a1a");
  const th = d.strokeWidth ?? 0.7;
  const drawV = (yy: number, hh: number, ww: number) => {
    const yPdf = H - yy;
    pdfPage.drawLine({
      start: { x: cx - ww / 2, y: yPdf },
      end: { x: cx, y: H - (yy + hh) },
      thickness: th,
      color,
    });
    pdfPage.drawLine({
      start: { x: cx, y: H - (yy + hh) },
      end: { x: cx + ww / 2, y: yPdf },
      thickness: th,
      color,
    });
  };
  if (d.style === "double") {
    drawV(yTop, h * 0.55, w);
    drawV(yTop + h * 0.42, h * 0.5, w * 0.82);
    return;
  }
  drawV(yTop, h, w);
  if (d.style === "decorated") {
    const r = Math.max(1, w * 0.08);
    pdfPage.drawCircle({ x: cx - w / 2, y: H - yTop, size: r, color });
    pdfPage.drawCircle({ x: cx + w / 2, y: H - yTop, size: r, color });
    pdfPage.drawCircle({ x: cx, y: H - (yTop + h), size: r, color });
  }
}

function drawCenterImprint(pdfPage: any, d: any, H: number, font: PDFFont) {
  const text: string = d.text ?? "";
  if (!text) return;
  const chars = [...text];
  const fs = d.strokeWidth ?? Math.min(d.w * 0.85, d.h / Math.max(1, chars.length));
  const lineH = d.h / chars.length;
  const cx = d.x + d.w / 2;
  const color = parseColor(d.color ?? "#333");
  for (let i = 0; i < chars.length; i++) {
    const cy = d.y + (i + 0.5) * lineH;
    safeDrawText(pdfPage, chars[i]!, {
      x: cx,
      y: H - cy - fs * 0.32,
      size: fs,
      font,
      color,
      centered: true,
    });
  }
}

function drawCirclePoint(pdfPage: any, d: any, H: number) {
  const cx = d.x + d.w / 2;
  const cy = d.y + d.h / 2;
  const r = Math.min(d.w, d.h) / 2;
  const color = parseColor(d.color ?? "#000");
  switch (d.style) {
    case "dot":
      pdfPage.drawCircle({ x: cx, y: H - cy, size: r * 0.5, color });
      break;
    case "dot-large":
      pdfPage.drawCircle({ x: cx, y: H - cy, size: r * 0.8, color });
      break;
    case "dot-double":
      pdfPage.drawCircle({ x: cx - r * 0.4, y: H - cy, size: r * 0.35, color });
      pdfPage.drawCircle({ x: cx + r * 0.4, y: H - cy, size: r * 0.35, color });
      break;
    case "tick":
      pdfPage.drawLine({ start: { x: d.x, y: H - cy }, end: { x: cx, y: H - (d.y + d.h) }, thickness: r * 0.25, color });
      pdfPage.drawLine({ start: { x: cx, y: H - (d.y + d.h) }, end: { x: d.x + d.w, y: H - d.y }, thickness: r * 0.25, color });
      break;
    case "triangle":
      pdfPage.drawLine({ start: { x: cx, y: H - d.y }, end: { x: d.x + d.w, y: H - (d.y + d.h) }, thickness: r * 0.2, color });
      pdfPage.drawLine({ start: { x: d.x + d.w, y: H - (d.y + d.h) }, end: { x: d.x, y: H - (d.y + d.h) }, thickness: r * 0.2, color });
      pdfPage.drawLine({ start: { x: d.x, y: H - (d.y + d.h) }, end: { x: cx, y: H - d.y }, thickness: r * 0.2, color });
      break;
    case "circle":
    default:
      pdfPage.drawCircle({ x: cx, y: H - cy, size: r * 0.85, borderColor: color, borderWidth: r * 0.22 });
      break;
  }
}

function drawSideEmphasis(pdfPage: any, d: any, H: number, font: PDFFont) {
  const text: string = d.text ?? "";
  if (!text) return;
  const chars = [...text];
  const cellH = d.h / Math.max(1, chars.length);
  const fs = Math.min(d.w * 0.9, cellH * 0.9);
  for (let i = 0; i < chars.length; i++) {
    const cy = d.y + (i + 0.5) * cellH;
    const cx = d.x + d.w / 2;
    safeDrawText(pdfPage, chars[i]!, { x: cx, y: H - cy - fs * 0.32, size: fs, font, color: parseColor(d.color ?? "#444"), centered: true });
  }
}

function parseColor(c: string) {
  if (!c.startsWith("#")) return rgb(0, 0, 0);
  const hex = c.slice(1);
  if (hex.length === 3) {
    const r = parseInt(hex[0]! + hex[0]!, 16) / 255;
    const g = parseInt(hex[1]! + hex[1]!, 16) / 255;
    const b = parseInt(hex[2]! + hex[2]!, 16) / 255;
    return rgb(r, g, b);
  }
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  return rgb(r, g, b);
}