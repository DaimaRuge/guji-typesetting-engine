/**
 * Render a {@link LayoutResult} into a standalone HTML document with inline
 * SVG pages. Each page is an absolutely-positioned <svg> sized in points so
 * what you see in the browser matches the PDF output 1:1.
 */

import type { Glyph, LayoutResult, PageOutput } from "@guji/core";

export interface RenderHtmlOptions {
  /** Title in <title> and on the page header. */
  title?: string;
  /** Background color of the page area. */
  pageBg?: string;
  /** Background color outside pages. */
  outsideBg?: string;
  /** Show debugging baseline / cell rectangles. */
  debug?: boolean;
}

export function renderToHtml(layout: LayoutResult, opts: RenderHtmlOptions = {}): string {
  const title = opts.title ?? layout.doc.meta.title ?? "Guji";
  const pageBg = opts.pageBg ?? "#fdf6e3";
  const outsideBg = opts.outsideBg ?? "#3b3027";
  const pagesHtml = layout.pages.map((p) => renderPageSvg(p, layout, opts)).join("\n");
  return `<!DOCTYPE html>
<html lang="zh">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  :root { color-scheme: light dark; }
  body {
    margin: 0;
    background: ${outsideBg};
    font-family: "STSong", "Noto Serif CJK SC", "Source Han Serif SC", serif;
    color: #222;
  }
  header {
    padding: 16px 24px;
    color: #f6e9c9;
    background: #2b221b;
    border-bottom: 2px solid #4b3a2d;
  }
  header h1 { margin: 0; font-weight: 500; font-size: 18px; letter-spacing: 0.15em; }
  header .meta { margin-top: 4px; font-size: 12px; opacity: 0.7; }
  main {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 24px 0 64px;
    gap: 24px;
  }
  .page {
    background: ${pageBg};
    box-shadow: 0 8px 24px rgba(0,0,0,0.4);
    border-radius: 1px;
  }
  .page text { dominant-baseline: central; text-anchor: middle; }
  .page .border { fill: none; stroke: #1a1a1a; }
  .page .rule { stroke: #555; }
  .page .banner { fill: #444; font-size: 8pt; text-anchor: middle; }
  .page .pageNo { fill: #555; font-size: 7pt; text-anchor: middle; }
  .page .fish-tail { fill: none; stroke: #1a1a1a; stroke-linejoin: round; }
  .page .center-imprint { fill: #333; text-anchor: middle; dominant-baseline: central; }
  .page.edition-cover, .page.edition-title-leaf, .page.edition-spine { background: #faf6eb; }
  .page .edition-bg { stroke: none; }
  .page .edition-label { fill: #333; text-anchor: middle; dominant-baseline: central; }
  .page .edition-hole { fill: #fff; stroke: #666; stroke-width: 0.6; }
  .page .main { fill: #000; }
  .page .title { fill: #000; font-weight: 600; }
  .page .note-right, .page .note-left { fill: #222; }
  .page .mark circle { fill: none; stroke: #000; stroke-width: 0.4; }
  .page .gword { fill: #b03; }
  .blank-page { display:flex; align-items:center; justify-content:center; color:#666; font-size:12px; }
</style>
</head>
<body>
<header>
  <h1>${escapeHtml(title)}</h1>
  <div class="meta">Skill: ${escapeHtml(layout.skill.name)} · ${layout.pages.length} pages · ${escapeHtml(layout.skill.direction)}</div>
</header>
<main>
${pagesHtml}
</main>
</body>
</html>`;
}

function renderPageSvg(page: PageOutput, layout: LayoutResult, opts: RenderHtmlOptions): string {
  const w = page.box.width;
  const h = page.box.height;
  const roleClass = page.role ? ` ${page.role}` : "";
  if (page.blank && !page.role) {
    return `<div class="page blank-page" style="width:${w}pt;height:${h}pt">（空白页）</div>`;
  }
  if (page.blank && page.role === "edition-protective-leaf") {
    return `<svg class="page edition-protective-leaf blank-page" xmlns="http://www.w3.org/2000/svg" width="${w}pt" height="${h}pt" viewBox="0 0 ${w} ${h}">${decorOnly(page)}</svg>`;
  }
  const decor = page.decorations
    .map((d) => {
      if (d.kind === "border") {
        return `<rect class="border" x="${d.x}" y="${d.y}" width="${d.w}" height="${d.h}" stroke-width="${d.strokeWidth ?? 0.6}" />`;
      }
      if (d.kind === "rule") {
        const stroke = d.color ?? "#555";
        return `<line class="rule" x1="${d.x}" y1="${d.y}" x2="${d.x + d.w}" y2="${d.y + d.h}" stroke="${stroke}" stroke-width="${d.strokeWidth ?? 0.4}" />`;
      }
      if (d.kind === "banner-text") {
        return `<text class="banner" x="${d.x + d.w / 2}" y="${d.y + d.h / 2}">${escapeHtml(d.text ?? "")}</text>`;
      }
      if (d.kind === "page-number") {
        return `<text class="pageNo" x="${d.x + d.w / 2}" y="${d.y + d.h / 2}">${escapeHtml(d.text ?? "")}</text>`;
      }
      if (d.kind === "fish-tail") {
        return renderFishTail(d);
      }
      if (d.kind === "center-imprint") {
        return renderCenterImprint(d);
      }
      if (d.kind === "edition-bg") {
        return `<rect class="edition-bg" x="${d.x}" y="${d.y}" width="${d.w}" height="${d.h}" fill="${d.color ?? "#faf6eb"}" />`;
      }
      if (d.kind === "edition-label") {
        return `<text class="edition-label" x="${d.x + d.w / 2}" y="${d.y + d.h / 2}" font-size="${d.strokeWidth ?? 10}" fill="${d.color ?? "#333"}">${escapeHtml(d.text ?? "")}</text>`;
      }
      if (d.kind === "edition-hole") {
        const cx = d.x + d.w / 2;
        const cy = d.y + d.h / 2;
        return `<circle class="edition-hole" cx="${cx}" cy="${cy}" r="${d.w / 2}" fill="${d.color ?? "#fff"}" stroke="#666" stroke-width="${d.strokeWidth ?? 0.6}" />`;
      }
      if (d.kind === "circle-point") {
        return renderCirclePoint(d);
      }
      if (d.kind === "side-emphasis") {
        return renderSideEmphasis(d);
      }
      return "";
    })
    .join("");
  const debug = opts.debug
    ? page.glyphs
        .map(
          (g) =>
            `<rect x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" fill="none" stroke="#f00" stroke-width="0.1" />`
        )
        .join("")
    : "";
  const glyphs = page.glyphs.map((g) => glyphSvg(g, layout.skill.direction === "vertical")).join("");
  return `<svg class="page${roleClass}" xmlns="http://www.w3.org/2000/svg" width="${w}pt" height="${h}pt" viewBox="0 0 ${w} ${h}">
  ${decor}
  ${debug}
  ${glyphs}
</svg>`;
}

function decorOnly(page: PageOutput): string {
  return page.decorations
    .map((d) => {
      if (d.kind === "edition-bg") {
        return `<rect class="edition-bg" x="${d.x}" y="${d.y}" width="${d.w}" height="${d.h}" fill="${d.color ?? "#faf6eb"}" />`;
      }
      if (d.kind === "edition-label") {
        return `<text class="edition-label" x="${d.x + d.w / 2}" y="${d.y + d.h / 2}" font-size="${d.strokeWidth ?? 10}">${escapeHtml(d.text ?? "")}</text>`;
      }
      return "";
    })
    .join("");
}

function glyphSvg(g: Glyph, vertical: boolean): string {
  const cls = g.isMark ? "mark" : g.kind;
  const cx = g.x + g.w / 2;
  const cy = g.y + g.h / 2;
  const fontSize = g.size;
  const fontWeight = g.bold ? "600" : "400";
  if (g.isMark) {
    const r = Math.min(g.w, g.h) * 0.32;
    return `<g class="mark">
      <circle cx="${cx}" cy="${cy}" r="${r}" />
      <text x="${cx}" y="${cy}" font-size="${fontSize * 0.7}">${escapeHtml(g.ch)}</text>
    </g>`;
  }
  if (g.kind === "gword") {
    return `<text class="gword" x="${cx}" y="${cy}" font-size="${fontSize}">${escapeHtml(g.ch)}</text>`;
  }
  // Note halves and main share standard rendering; CSS class drives color/size
  return `<text class="${cls}" x="${cx}" y="${cy}" font-size="${fontSize}" font-weight="${fontWeight}">${escapeHtml(g.ch)}</text>`;
}

function renderFishTail(d: {
  x: number;
  y: number;
  w: number;
  h: number;
  style?: string;
  color?: string;
  strokeWidth?: number;
}): string {
  const cx = d.x + d.w / 2;
  const y = d.y;
  const w = d.w;
  const h = d.h;
  const stroke = d.color ?? "#1a1a1a";
  const sw = d.strokeWidth ?? 0.7;
  const one = (yy: number, hh: number, ww: number) =>
    `<polyline class="fish-tail" points="${cx - ww / 2},${yy} ${cx},${yy + hh} ${cx + ww / 2},${yy}" fill="none" stroke="${stroke}" stroke-width="${sw}" />`;
  if (d.style === "double") {
    return one(y, h * 0.55, w) + one(y + h * 0.42, h * 0.5, w * 0.82);
  }
  let svg = one(y, h, w);
  if (d.style === "decorated") {
    const r = Math.max(1.2, w * 0.08);
    svg += `<circle cx="${cx - w / 2}" cy="${y}" r="${r}" fill="${stroke}" />`;
    svg += `<circle cx="${cx + w / 2}" cy="${y}" r="${r}" fill="${stroke}" />`;
    svg += `<circle cx="${cx}" cy="${y + h}" r="${r}" fill="${stroke}" />`;
  }
  return svg;
}

function renderCenterImprint(d: {
  x: number;
  y: number;
  w: number;
  h: number;
  text?: string;
  color?: string;
  strokeWidth?: number;
}): string {
  const chars = [...(d.text ?? "")];
  if (!chars.length) return "";
  const fs = d.strokeWidth ?? Math.min(d.w * 0.85, d.h / chars.length);
  const lineH = d.h / chars.length;
  const cx = d.x + d.w / 2;
  const fill = d.color ?? "#333";
  return chars
    .map(
      (ch, i) =>
        `<text class="center-imprint" x="${cx}" y="${d.y + (i + 0.5) * lineH}" font-size="${fs}" fill="${fill}">${escapeHtml(ch)}</text>`
    )
    .join("");
}

function renderCirclePoint(d: { x: number; y: number; w: number; h: number; style?: string; color?: string }): string {
  const cx = d.x + d.w / 2;
  const cy = d.y + d.h / 2;
  const r = Math.min(d.w, d.h) / 2;
  const color = d.color ?? "#000";
  switch (d.style) {
    case "dot":
      return `<circle cx="${cx}" cy="${cy}" r="${r * 0.5}" fill="${color}" />`;
    case "dot-large":
      return `<circle cx="${cx}" cy="${cy}" r="${r * 0.8}" fill="${color}" />`;
    case "dot-double":
      return `<circle cx="${cx - r * 0.4}" cy="${cy}" r="${r * 0.35}" fill="${color}" /><circle cx="${cx + r * 0.4}" cy="${cy}" r="${r * 0.35}" fill="${color}" />`;
    case "tick":
      return `<path d="M ${d.x} ${cy} L ${cx} ${d.y + d.h} L ${d.x + d.w} ${d.y}" fill="none" stroke="${color}" stroke-width="${r * 0.25}" />`;
    case "triangle":
      return `<polygon points="${cx},${d.y} ${d.x + d.w},${d.y + d.h} ${d.x},${d.y + d.h}" fill="${color}" />`;
    case "circle":
    default:
      return `<circle cx="${cx}" cy="${cy}" r="${r * 0.85}" fill="none" stroke="${color}" stroke-width="${r * 0.22}" />`;
  }
}

function renderSideEmphasis(d: { x: number; y: number; w: number; h: number; text?: string; side?: string; color?: string }): string {
  const text = d.text ?? "";
  const chars = [...text];
  const cellH = d.h / Math.max(1, chars.length);
  const fs = Math.min(d.w * 0.9, cellH * 0.9);
  let parts: string[] = [];
  for (let i = 0; i < chars.length; i++) {
    const cy = d.y + (i + 0.5) * cellH;
    const cx = d.x + d.w / 2;
    parts.push(`<text x="${cx}" y="${cy}" font-size="${fs}" fill="${d.color ?? "#444"}" text-anchor="middle" dominant-baseline="central">${escapeHtml(chars[i]!)}</text>`);
  }
  return parts.join("");
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
