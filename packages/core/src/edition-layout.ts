/**
 * Build optional prelude pages for Edition (cover, title leaf, spine).
 */

import { applyEditionTemplates, type Edition } from "./edition";
import type { Decoration, Glyph, PageBox, PageOutput } from "./engine";
import type { GujiDocument } from "./ir";
import type { Skill } from "./skill";
import { toPt } from "./skill";

export type EditionPageRole =
  | "edition-cover"
  | "edition-title-leaf"
  | "edition-protective-leaf"
  | "edition-spine";

function pageBox(skill: Skill): PageBox {
  const w = toPt(skill.page.size[0]);
  const h = toPt(skill.page.size[1]);
  const m = skill.page.margin;
  return {
    width: w,
    height: h,
    inner: { x: m.inner, y: m.top, w: w - m.inner - m.outer, h: h - m.top - m.bottom },
  };
}

function tpl(s: string, doc: GujiDocument): string {
  return s
    .replace(/\{\{book\}\}/g, doc.meta.title ?? "")
    .replace(/\{\{volume\}\}/g, doc.meta.volume ?? "")
    .replace(/\{\{author\}\}/g, doc.meta.author ?? "");
}

function verticalGlyphs(
  text: string,
  cx: number,
  y0: number,
  h: number,
  size: number,
  kind: Glyph["kind"] = "title"
): Glyph[] {
  const chars = [...text].filter((c) => c.trim() || c === "\u5377");
  if (!chars.length) return [];
  const lineH = h / chars.length;
  const cellW = size * 1.35;
  return chars.map((ch, i) => ({
    kind,
    ch,
    x: cx - cellW / 2,
    y: y0 + i * lineH,
    size,
    w: cellW,
    h: lineH,
    bold: kind === "title",
  }));
}

function makePage(
  role: EditionPageRole,
  box: PageBox,
  decorations: Decoration[],
  glyphs: Glyph[],
  blank = false
): PageOutput {
  return { pageNo: 0, box, glyphs, decorations, blank, role };
}

function buildCoverPage(ed: Edition, skill: Skill, doc: GujiDocument): PageOutput {
  const box = pageBox(skill);
  const cover = ed.cover ?? {};
  const bg = cover.color ?? "#d4c4a8";
  const dec: Decoration[] = [
    { kind: "edition-bg", x: 0, y: 0, w: box.width, h: box.height, color: bg },
  ];
  const glyphs: Glyph[] = [];
  const title = tpl(cover.title ?? doc.meta.title ?? "", doc);
  const titleSize = skill.fonts.title.size ?? 22;
  if (title) {
    glyphs.push(
      ...verticalGlyphs(
        title,
        box.width / 2,
        box.inner.y + box.inner.h * 0.12,
        box.inner.h * 0.55,
        titleSize,
        "title"
      )
    );
  }
  const slip = cover.titleSlip;
  if (slip?.show !== false) {
    const slipText = tpl(slip?.text ?? title, doc);
    const sw = 72;
    const sh = 22;
    const sx = slip?.position === "upper-right" ? box.width - sw - 24 : 24;
    const sy = 28;
    dec.push({
      kind: "border",
      x: sx,
      y: sy,
      w: sw,
      h: sh,
      strokeWidth: 0.8,
      color: "#3a2a1d",
    });
    if (slipText) {
      dec.push({
        kind: "edition-label",
        x: sx,
        y: sy,
        w: sw,
        h: sh,
        text: slipText.slice(0, 12),
        strokeWidth: 9,
        color: "#1a1a1a",
      });
    }
  }
  const binding = ed.binding ?? "xianzhuang";
  dec.push({
    kind: "edition-label",
    x: box.inner.x,
    y: box.height - 28,
    w: box.inner.w,
    h: 14,
    text: bindingLabel(binding),
    strokeWidth: 8,
    color: "#555",
  });
  return makePage("edition-cover", box, dec, glyphs);
}

function buildTitleLeafPage(ed: Edition, skill: Skill, doc: GujiDocument): PageOutput {
  const box = pageBox(skill);
  const leaf = ed.titleLeaf ?? {};
  const dec: Decoration[] = [
    { kind: "edition-bg", x: 0, y: 0, w: box.width, h: box.height, color: "#faf6eb" },
    {
      kind: "border",
      x: box.inner.x,
      y: box.inner.y,
      w: box.inner.w,
      h: box.inner.h,
      strokeWidth: 0.5,
      color: "#999",
    },
  ];
  dec.push({
    kind: "edition-label",
    x: box.inner.x,
    y: box.inner.y - 14,
    w: box.inner.w,
    h: 12,
    text: "\u4e66\u540d\u53f6",
    strokeWidth: 7,
    color: "#888",
  });
  const glyphs: Glyph[] = [];
  const title = tpl(leaf.title ?? doc.meta.title ?? "", doc);
  const sub = tpl(leaf.subtitle ?? "", doc);
  const layout = leaf.layout ?? "centered-vertical";
  if (layout === "centered-vertical" && title) {
    glyphs.push(
      ...verticalGlyphs(
        title,
        box.width / 2,
        box.inner.y + box.inner.h * 0.15,
        box.inner.h * 0.5,
        (skill.fonts.title.size ?? 22) * 1.1,
        "title"
      )
    );
    if (sub) {
      glyphs.push(
        ...verticalGlyphs(
          sub,
          box.width / 2 + (skill.fonts.title.size ?? 22) * 1.5,
          box.inner.y + box.inner.h * 0.2,
          box.inner.h * 0.35,
          skill.fonts.main.size ?? 14,
          "main"
        )
      );
    }
  } else if (title) {
    dec.push({
      kind: "edition-label",
      x: box.inner.x,
      y: box.inner.y + box.inner.h / 2 - 20,
      w: box.inner.w,
      h: 40,
      text: title,
      strokeWidth: skill.fonts.title.size ?? 20,
      color: "#000",
    });
  }
  return makePage("edition-title-leaf", box, dec, glyphs);
}

function buildProtectiveLeaf(skill: Skill): PageOutput {
  const box = pageBox(skill);
  return makePage(
    "edition-protective-leaf",
    box,
    [
      { kind: "edition-bg", x: 0, y: 0, w: box.width, h: box.height, color: "#faf6eb" },
      {
        kind: "edition-label",
        x: box.inner.x,
        y: box.inner.y + box.inner.h / 2 - 8,
        w: box.inner.w,
        h: 16,
        text: "\u62a4\u53f6",
        strokeWidth: 10,
        color: "#aaa",
      },
    ],
    [],
    true
  );
}

function buildSpinePage(ed: Edition, skill: Skill, doc: GujiDocument): PageOutput {
  const box = pageBox(skill);
  const spine = ed.spine ?? {};
  const stripW = 36;
  const cx = box.width / 2;
  const dec: Decoration[] = [
    { kind: "edition-bg", x: 0, y: 0, w: box.width, h: box.height, color: "#f0ebe0" },
    {
      kind: "border",
      x: cx - stripW / 2,
      y: box.inner.y,
      w: stripW,
      h: box.inner.h,
      strokeWidth: 1,
      color: "#666",
    },
  ];
  if (spine.showSewingHoles !== false && (ed.binding === "xianzhuang" || !ed.binding)) {
    const holes = 4;
    for (let i = 0; i < holes; i++) {
      const hy = box.inner.y + ((i + 1) / (holes + 1)) * box.inner.h;
      dec.push({
        kind: "edition-hole",
        x: cx - 3,
        y: hy - 3,
        w: 6,
        h: 6,
        color: "#fff",
        strokeWidth: 0.8,
      });
    }
    dec.push({
      kind: "edition-label",
      x: cx - stripW,
      y: box.inner.y + box.inner.h * 0.35,
      w: stripW * 2,
      h: 12,
      text: "\u4e66\u8111\u00b7\u8ba2\u7ebf",
      strokeWidth: 7,
      color: "#777",
    });
  }
  const foot = tpl(spine.titleOnFoot ?? doc.meta.title ?? "", doc);
  const root = tpl(spine.volumeOnRoot ?? doc.meta.volume ?? "", doc);
  if (foot) {
    dec.push({
      kind: "edition-label",
      x: box.inner.x,
      y: box.inner.y + box.inner.h - 22,
      w: box.inner.w,
      h: 18,
      text: `\u4e66\u811a\uff1a${foot}`,
      strokeWidth: 8,
      color: "#333",
    });
  }
  if (root) {
    dec.push({
      kind: "edition-label",
      x: box.inner.x,
      y: box.height - 36,
      w: box.inner.w,
      h: 16,
      text: `\u4e66\u6839\uff1a${root}`,
      strokeWidth: 8,
      color: "#333",
    });
  }
  dec.push({
    kind: "edition-label",
    x: box.inner.x,
    y: box.inner.y - 14,
    w: box.inner.w,
    h: 12,
    text: "\u4e66\u810a\u793a\u610f",
    strokeWidth: 7,
    color: "#888",
  });
  return makePage("edition-spine", box, dec, []);
}

function bindingLabel(b: string): string {
  const map: Record<string, string> = {
    xianzhuang: "\u7ebf\u88c5",
    baobeizhuang: "\u5305\u80cc\u88c5",
    hudiezhuang: "\u8774\u8776\u88c5",
    jingzhezhuang: "\u7ecf\u6298\u88c5",
    modern: "\u73b0\u4ee3\u88c5\u5e27",
    none: "",
  };
  return map[b] ?? b;
}

export function buildEditionPages(edition: Edition, skill: Skill, doc: GujiDocument): PageOutput[] {
  const ed = applyEditionTemplates(edition, doc);
  const pages: PageOutput[] = [];
  if (ed.cover && (ed.cover.title || ed.cover.titleSlip?.show !== false || ed.cover.color)) {
    pages.push(buildCoverPage(ed, skill, doc));
  }
  if (ed.titleLeaf) {
    pages.push(buildTitleLeafPage(ed, skill, doc));
    if (ed.titleLeaf.protectiveLeaf) {
      pages.push(buildProtectiveLeaf(skill));
    }
  }
  if (ed.spine && (ed.spine.titleOnFoot || ed.spine.volumeOnRoot || ed.spine.showSewingHoles)) {
    pages.push(buildSpinePage(ed, skill, doc));
  }
  return pages;
}