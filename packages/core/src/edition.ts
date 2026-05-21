/**
 * Edition — 装订版式 / 外部结构（书衣、书签、书名叶、书脑、书脊、书脚、书根）。
 *
 * 与 Skill 分离：Skill 管单叶排版，Edition 管整册装帧外观。
 * 解析顺序：doc.edition → skill.edition → 无则不生成分册页。
 */

import type { GujiDocument } from "./ir";
import type { Skill } from "./skill";

export type BindingKind =
  | "xianzhuang"
  | "baobeizhuang"
  | "hudiezhuang"
  | "jingzhezhuang"
  | "modern"
  | "none";

export interface EditionTitleSlip {
  show?: boolean;
  position?: "upper-left" | "upper-right";
  text?: string;
  calligrapher?: string;
}

export interface EditionCover {
  material?: string;
  color?: string;
  title?: string;
  titleSlip?: EditionTitleSlip;
}

export interface EditionTitleLeaf {
  layout?: "centered-vertical" | "centered-horizontal";
  title?: string;
  subtitle?: string;
  protectiveLeaf?: boolean;
}

export interface EditionSpine {
  titleOnFoot?: string;
  volumeOnRoot?: string;
  showSewingHoles?: boolean;
}

export interface Edition {
  enabled?: boolean;
  binding?: BindingKind;
  cover?: EditionCover;
  titleLeaf?: EditionTitleLeaf;
  spine?: EditionSpine;
}

export function resolveEdition(doc: GujiDocument, skill: Skill): Edition | null {
  const e = doc.edition ?? skill.edition;
  if (!e) return null;
  if (e.enabled === false) return null;
  return e;
}

export function applyEditionTemplates(edition: Edition, doc: GujiDocument): Edition {
  const sub = (s?: string) =>
    (s ?? "")
      .replace(/\{\{book\}\}/g, doc.meta.title ?? "")
      .replace(/\{\{volume\}\}/g, doc.meta.volume ?? "")
      .replace(/\{\{author\}\}/g, doc.meta.author ?? "");
  return {
    ...edition,
    cover: edition.cover
      ? {
          ...edition.cover,
          title: sub(edition.cover.title || doc.meta.title),
          titleSlip: edition.cover.titleSlip
            ? { ...edition.cover.titleSlip, text: sub(edition.cover.titleSlip.text ?? doc.meta.title) }
            : undefined,
        }
      : undefined,
    titleLeaf: edition.titleLeaf
      ? {
          ...edition.titleLeaf,
          title: sub(edition.titleLeaf.title ?? doc.meta.title),
          subtitle: sub(edition.titleLeaf.subtitle),
        }
      : undefined,
    spine: edition.spine
      ? {
          ...edition.spine,
          titleOnFoot: sub(edition.spine.titleOnFoot ?? doc.meta.title),
          volumeOnRoot: sub(edition.spine.volumeOnRoot ?? doc.meta.volume),
        }
      : undefined,
  };
}

export function defaultXianzhuangEdition(): Edition {
  return {
    enabled: true,
    binding: "xianzhuang",
    cover: {
      color: "#d4c4a8",
      material: "纸面书衣",
      title: "{{book}}",
      titleSlip: { show: true, position: "upper-left", text: "{{book}}" },
    },
    titleLeaf: {
      layout: "centered-vertical",
      title: "{{book}}",
      subtitle: "{{volume}}",
      protectiveLeaf: true,
    },
    spine: {
      titleOnFoot: "{{book}}",
      volumeOnRoot: "{{volume}}",
      showSewingHoles: true,
    },
  };
}