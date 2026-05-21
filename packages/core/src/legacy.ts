/**
 * Parser for EasyPage `.txt` markup → Guji IR, and a minimal `.pra` reader.
 *
 * EasyPage markup uses 【…】 fullwidth brackets. Tag forms encountered in the
 * 史記 samples (`EasyPageHP42/排版實例HP/史記/史記第02冊.txt`):
 *
 *   【SM…】              book title
 *   【FM】 … 【-FM】     cover block
 *   【TP#d#name】       image
 *   【WZ x*y-dx+dyD/X】 absolute-positioned cover text (D=down, X=up)
 *   【JM…】              section title (卷题)
 *   【BT…】              chapter heading
 *   【BX】…|…|【ZW】…【-ZW】【|】【-BX】 page banner (书眉)
 *   【ZT0/1/2/3/kong】 … 【-ZT】 font slot switch
 *   【ZTkong】          empty slot (used to leave a blank line)
 *   【ZW】 … 【-ZW】     double-line note (夹注)
 *   【YQD1】n【-YQ】     circled mark (right anchor)  D=down
 *   【YQX1】n【-YQ】     circled mark (note anchor)   X=up
 *   【n-mSJ】            indent n→m points
 *   【KHn】              add a blank line of height n
 *   【KY】               blank page
 *   【YMn】              set page number
 *   【JZ】               center the current line
 *   【FG0】 / 【FG1】    figure-split mode
 *   【CP*】 / 【CP*+n】 marginalia, with optional offset
 *   【TZ002-01】         missing-glyph image (gword)
 *
 * This parser is intentionally tolerant — it preserves unknown tags as
 * `text` chunks so the user can iterate without data loss.
 */

import type {
  Block,
  BlockBlank,
  BlockCover,
  BlockImage,
  BlockPara,
  BlockPageBreak,
  Inline,
  InlineGword,
  InlineMark,
  InlineNote,
  InlineSide,
  InlineText,
  GujiDocument,
} from "./ir";

interface Token {
  kind: "tag" | "text";
  value: string;
  line: number;
  col: number;
}

const FULL_OPEN = "\u3010"; // 【
const FULL_CLOSE = "\u3011"; // 】

function tokenize(src: string): Token[] {
  // Normalize line endings — EasyPage samples are often UTF-16 with CRLF (or pure \r).
  src = src.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  // Collapse the nested 【【ZJ…】<num>【-ZJ】】 mark form (used in 史記 SP for two-digit
  // numbers like 一〇, 一一 …) into a plain 【<num>】.
  src = src.replace(/\u3010\u3010ZJ\d+\u3011([^\u3010\u3011]+)\u3010-ZJ\u3011\u3011/g, "\u3010$1\u3011");
  const out: Token[] = [];
  let buf = "";
  let bufLine = 1;
  let bufCol = 1;
  let line = 1;
  let col = 1;
  let i = 0;
  const pushBuf = () => {
    if (buf.length) {
      out.push({ kind: "text", value: buf, line: bufLine, col: bufCol });
      buf = "";
    }
  };
  while (i < src.length) {
    const ch = src[i]!;
    if (ch === FULL_OPEN) {
      pushBuf();
      const end = src.indexOf(FULL_CLOSE, i + 1);
      if (end === -1) {
        // unterminated — treat as text
        buf += ch;
        bufLine = line;
        bufCol = col;
        i++;
        col++;
        continue;
      }
      const tag = src.slice(i + 1, end);
      out.push({ kind: "tag", value: tag, line, col });
      const consumed = end + 1 - i;
      i = end + 1;
      col += consumed;
      continue;
    }
    if (ch === "\n") {
      pushBuf();
      out.push({ kind: "text", value: "\n", line, col });
      line++;
      col = 1;
      i++;
      continue;
    }
    if (buf.length === 0) {
      bufLine = line;
      bufCol = col;
    }
    buf += ch;
    i++;
    col++;
  }
  pushBuf();
  return out;
}

interface ParseState {
  fontSlot: "main" | "note" | "title" | "special";
  inNote: boolean;
  noteKind: InlineNote["kind"] | null;
  inSide: boolean;
  sideOffset: number;
  inCover: boolean;
  /** Currently building cover. */
  coverTexts: BlockCover["texts"];
  coverBg?: string;
}

function freshState(): ParseState {
  return {
    fontSlot: "main",
    inNote: false,
    noteKind: null,
    inSide: false,
    sideOffset: 0,
    inCover: false,
    coverTexts: [],
  };
}

/** Map ZT digit → font slot. */
function slotFromZT(arg: string): ParseState["fontSlot"] {
  if (arg === "0") return "main";
  if (arg === "1") return "title";
  if (arg === "2" || arg === "3") return "note";
  if (arg === "kong") return "main";
  if (arg === "te" || arg.startsWith("te")) return "special";
  return "main";
}

/** Detect note kind from leading marker text like "【集解】", "【索隱】"... */
function detectNoteKind(text: string): InlineNote["kind"] | null {
  if (text.includes("集解")) return "jijie";
  if (text.includes("索隱") || text.includes("索隐")) return "suoyin";
  if (text.includes("正義") || text.includes("正义")) return "zhengyi";
  if (text.includes("校")) return "jiao";
  if (text.includes("義") || text.includes("义")) return "yi";
  return null;
}

export interface ParseResult {
  doc: GujiDocument;
  warnings: string[];
}

function noteKindFromLabel(label: string): "jijie" | "suoyin" | "zhengyi" | "jiao" | "custom" {
  if (label.includes("集解")) return "jijie";
  if (label.includes("索隱") || label.includes("索隐")) return "suoyin";
  if (label.includes("正義") || label.includes("正义")) return "zhengyi";
  if (label.includes("校")) return "jiao";
  return "custom";
}

function cnNumToInt(s: string): number {
  if (/^\d+$/.test(s)) return parseInt(s, 10);
  const map: Record<string, number> = {
    一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, "〇": 0, "○": 0, 零: 0,
  };
  if (map[s]) return map[s];
  // Compound forms like 十一, 二十一, 三十
  let total = 0;
  let pending = 0;
  for (const ch of s) {
    if (ch === "十") {
      total += (pending || 1) * 10;
      pending = 0;
    } else if (map[ch] !== undefined) {
      pending = map[ch];
    }
  }
  return total + pending;
}
export function parseEasyPageMarkup(src: string): ParseResult {
  const toks = tokenize(src);
  const warnings: string[] = [];

  const meta: GujiDocument["meta"] = { title: "" };
  let cover: BlockCover | undefined;
  const body: Block[] = [];

  // Current paragraph state
  let curLine: Inline[] = [];
  const curLines: Inline[][] = [];
  let paraIndent: number | undefined;
  let paraCentered = false;

  const flushLine = () => {
    if (curLine.length || curLines.length) {
      curLines.push(curLine);
      curLine = [];
    }
  };
  const flushPara = () => {
    flushLine();
    if (curLines.length) {
      const para: BlockPara = { kind: "para", lines: curLines.slice() };
      if (paraIndent !== undefined) para.indent = paraIndent;
      if (paraCentered) para.centered = true;
      body.push(para);
      curLines.length = 0;
      paraIndent = undefined;
      paraCentered = false;
    }
  };

  const state = freshState();
  // Buffer for note / side contents
  let noteInner: Inline[] | null = null;
  let sideInner: Inline[] | null = null;

  const pushInline = (it: Inline) => {
    if (noteInner) noteInner.push(it);
    else if (sideInner) sideInner.push(it);
    else curLine.push(it);
  };

  const pushText = (s: string, line: number, col: number) => {
    if (!s) return;
    const t: InlineText = { t: "text", s, source: { line, col } };
    if (state.fontSlot !== "main") t.font = { slot: state.fontSlot };
    pushInline(t);
  };

  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i]!;
    if (tok.kind === "text") {
      if (tok.value === "\n") {
        // line break in source — terminate current line if we have content
        if (state.inCover) continue;
        flushLine();
        continue;
      }
      // Strip the conventional double-fullwidth-space indent at line start (　　)
      let text = tok.value;
      if (curLine.length === 0 && !noteInner && !sideInner) {
        const m = /^[\u3000 ]+/.exec(text);
        if (m) {
          paraIndent = (paraIndent ?? 0) + m[0].length;
          text = text.slice(m[0].length);
        }
      }
      if (state.inCover) continue;
      pushText(text, tok.line, tok.col);
      continue;
    }

    const tag = tok.value;
    const at = { line: tok.line, col: tok.col };

    // SM book title
    if (tag.startsWith("SM")) {
      meta.title = tag.slice(2).trim();
      continue;
    }
    // Cover
    if (tag === "FM") {
      state.inCover = true;
      cover = { kind: "cover", texts: [] };
      continue;
    }
    if (tag === "-FM") {
      state.inCover = false;
      if (cover) cover.texts = state.coverTexts.slice();
      state.coverTexts = [];
      continue;
    }
    // Picture (cover or inline)
    if (tag.startsWith("TP")) {
      // 【TP#d#name】
      const m = /^TP[#]([dh])[#](.+)$/.exec(tag);
      const src = m ? m[2]! : tag.slice(2);
      if (state.inCover && cover) {
        cover.bgImage = src;
      } else {
        flushPara();
        const blk: BlockImage = { kind: "image", src, flow: "float", source: at };
        body.push(blk);
      }
      continue;
    }
    // WZ x*y-dx+dyD/X
    if (tag.startsWith("WZ")) {
      const m = /^WZ(\d+)\*(\d+)-(\d+)\+(\d+)([DX])$/.exec(tag);
      if (m && state.inCover) {
        const x = +m[1]!;
        const y = +m[2]!;
        const dx = +m[3]!;
        const dy = +m[4]!;
        const vertical = m[5] === "D";
        // Next text token is the inscription
        const next = toks[i + 1];
        const text = next && next.kind === "text" ? next.value.replace(/\n/g, "") : "";
        state.coverTexts.push({ x, y, dx, dy, vertical, text });
        if (next && next.kind === "text") i++;
        continue;
      }
      // Outside cover, ignore (rare)
      continue;
    }
    // JM chapter
    if (tag.startsWith("JM")) {
      flushPara();
      body.push({
        kind: "heading",
        level: 1,
        text: [{ t: "text", s: tag.slice(2).trim() }],
        source: at,
      });
      continue;
    }
    // BT section heading (also 【BT-title】 — strip leading dash).
    if (tag.startsWith("BT")) {
      flushPara();
      let headingText = tag.slice(2).trim();
      if (headingText.startsWith("-")) headingText = headingText.slice(1).trim();
      body.push({
        kind: "heading",
        level: 2,
        text: [{ t: "text", s: headingText }],
        source: at,
      });
      continue;
    }
    // ZJ — character-spacing override range. Ignore at IR level.
    if (/^ZJ\d/.test(tag) || tag === "-ZJ") continue;
    // ZTYQ — special font slot for note mark labels. Treat as title-ish.
    if (tag === "ZTYQ") { state.fontSlot = "title"; continue; }
    // 【YQn】label【-YQ】 — note-kind label inside a ZW block.
    const yqLabel = /^YQ(\d+)$/.exec(tag);
    if (yqLabel) {
      // The note kind comes from the upcoming text (e.g. "索隱"). Read it.
      const next = toks[i + 1];
      if (next && next.kind === "text") {
        const label = next.value.replace(/[\s\n]/g, "");
        if (state.inNote) state.noteKind = noteKindFromLabel(label);
        i++;
        const closer = toks[i + 1];
        if (closer && closer.kind === "tag" && closer.value === "-YQ") i++;
        continue;
      }
      continue;
    }
    // 【FD…】 — back-cover / decoration marker. Ignore at IR level.
    if (tag.startsWith("FD")) continue;
    // Chinese numeric note marks: 【一】【二】…【九】【十】…
    const cnNumMatch = /^[一二三四五六七八九十百千〇○零]+$/.exec(tag);
    if (cnNumMatch) {
      const n = cnNumToInt(tag);
      pushInline({ t: "mark", n, style: "circle", source: at } as InlineMark);
      continue;
    }
    // BX banner — extends until end-of-line (no closing tag in samples).
    // Some authors do use 【-BX】 — we honour both: stop on -BX OR newline.
    if (tag === "BX") {
      let banner = "";
      let j = i + 1;
      while (j < toks.length) {
        const t = toks[j]!;
        if (t.kind === "tag" && t.value === "-BX") {
          break;
        }
        if (t.kind === "text") {
          if (t.value === "\n") break;
          banner += t.value.replace(/\n/g, "");
        }
        j++;
      }
      meta.banner = banner;
      i = j;
      continue;
    }
    if (tag === "-BX") continue;

    // ZT font slot
    if (tag.startsWith("ZT")) {
      state.fontSlot = slotFromZT(tag.slice(2));
      continue;
    }
    if (tag === "-ZT") {
      state.fontSlot = "main";
      continue;
    }

    // ZW note open/close
    if (tag === "ZW") {
      noteInner = [];
      state.inNote = true;
      state.noteKind = null;
      continue;
    }
    if (tag === "-ZW") {
      if (noteInner) {
        // Auto-detect kind from leading text
        const head = noteInner
          .map((x) => (x.t === "text" ? x.s : ""))
          .join("")
          .slice(0, 4);
        const kind = state.noteKind ?? detectNoteKind(head) ?? "custom";
        const note: InlineNote = { t: "note", kind, inner: noteInner };
        noteInner = null;
        state.inNote = false;
        pushInline(note);
      }
      continue;
    }

    // YQD / YQX — circled mark
    const yq = /^YQ([DX])(\d+)$/.exec(tag);
    if (yq) {
      const next = toks[i + 1];
      let n = 0;
      if (next && next.kind === "text") {
        const m = /^\s*(\d+)/.exec(next.value);
        if (m) {
          n = +m[1]!;
          // consume only the digits
          const rest = next.value.slice(m[0].length);
          if (rest) {
            toks[i + 1] = { ...next, value: rest };
          } else {
            i++;
          }
        }
      }
      const mk: InlineMark = { t: "mark", n, style: "circle", source: at };
      pushInline(mk);
      // skip optional 【-YQ】
      const closer = toks[i + 1];
      if (closer && closer.kind === "tag" && closer.value === "-YQ") i++;
      continue;
    }
    if (tag === "-YQ") continue;

    // Indent  【n-mSJ】
    const indentM = /^([\d.]+)-([\d.]+)SJ$/.exec(tag);
    if (indentM) {
      flushLine();
      paraIndent = parseFloat(indentM[1]!);
      continue;
    }
    // KHn — blank line
    const khM = /^KH(-?[\d.]+)$/.exec(tag);
    if (khM) {
      flushPara();
      const lines = parseFloat(khM[1]!) / 20; // EasyPage uses points*~20 — approximate as # of lines
      body.push({ kind: "blank", lines: Math.max(0, lines), source: at } as BlockBlank);
      continue;
    }
    // KY — blank page
    if (tag === "KY") {
      flushPara();
      const pb: BlockPageBreak = { kind: "pageBreak", blank: true, source: at };
      body.push(pb);
      continue;
    }
    // YMn — set page number
    const ymM = /^YM(\d+)$/.exec(tag);
    if (ymM) {
      flushPara();
      const pb: BlockPageBreak = { kind: "pageBreak", pageNo: +ymM[1]!, source: at };
      body.push(pb);
      continue;
    }
    // JZ — center current line
    if (tag === "JZ") {
      paraCentered = true;
      continue;
    }

    // CP — side annotation
    const cpM = /^CP\*(?:([+-]\d+))?$/.exec(tag);
    if (cpM) {
      sideInner = [];
      state.inSide = true;
      state.sideOffset = cpM[1] ? parseInt(cpM[1]!, 10) : 0;
      continue;
    }
    if (tag === "-CP") {
      if (sideInner) {
        const side: InlineSide = {
          t: "side",
          pos: "right",
          offset: state.sideOffset,
          inner: sideInner,
          source: at,
        };
        sideInner = null;
        state.inSide = false;
        pushInline(side);
      }
      continue;
    }

    // TZ — missing-glyph image
    const tzM = /^TZ([\w-]+)$/.exec(tag);
    if (tzM) {
      const gw: InlineGword = { t: "gword", id: tzM[1]!, source: at };
      pushInline(gw);
      continue;
    }

    // FG — figure split mode — ignored at IR level (engine flag)
    if (/^FG[01]?$/.test(tag)) continue;

    // | inside banner / pipes — ignored
    if (tag === "|") continue;

    // Sub-note labels inside ZW: 【集解】【索隱】【正義】… — render as title-styled inline.
    if (/^(集解|索隱|索隐|正義|正义|校|義|义|案)$/.test(tag)) {
      const lbl: InlineText = { t: "text", s: `【${tag}】`, source: at, font: { slot: "title" } };
      pushInline(lbl);
      continue;
    }
    // Unknown — preserve as a comment-like text so the user can spot it
    warnings.push(`Unknown tag at ${tok.line}:${tok.col}: ${tag}`);
    pushText(`【${tag}】`, tok.line, tok.col);
  }

  flushPara();

  return {
    doc: {
      meta,
      cover,
      body,
    },
    warnings,
  };
}

// ============ Minimal .pra reader ============

/**
 * Parses an EasyPage `.pra` (XML-style key=value parameter file) into a
 * plain JS object preserving the structure. We don't yet map every field to
 * our Skill schema — see {@link praToSkillHints} for the most useful slice.
 */
export function parsePra(src: string): any {
  // The .pra format isn't quite XML: it uses <TAG>...</TAG> but bodies are
  // newline-separated KEY=VALUE, lines. We parse a generic tree.
  const root: any = {};
  const stack: { name: string; obj: any }[] = [{ name: "$root", obj: root }];
  const lines = src.split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const open = /^<([A-Z_0-9]+)>$/.exec(line);
    if (open) {
      const cur: any = {};
      const parent = stack[stack.length - 1]!.obj;
      const name = open[1]!;
      if (parent[name] === undefined) parent[name] = cur;
      else if (Array.isArray(parent[name])) parent[name].push(cur);
      else parent[name] = [parent[name], cur];
      stack.push({ name, obj: cur });
      continue;
    }
    const close = /^<\/([A-Z_0-9]+)>$/.exec(line);
    if (close) {
      stack.pop();
      continue;
    }
    const single = /^<([A-Z_0-9]+)>(.+)<\/\1>$/.exec(line);
    if (single) {
      stack[stack.length - 1]!.obj[single[1]!] = single[2]!;
      continue;
    }
    const kv = /^([A-Z_0-9]+)=(.*?),?$/.exec(line);
    if (kv) {
      stack[stack.length - 1]!.obj[kv[1]!] = kv[2]!;
    }
  }
  return root;
}

/** Extract the few hints from a .pra that we can usefully map onto a Skill. */
export function praToSkillHints(pra: any): {
  mainFontSize?: number;
  noteFontSize?: number;
  mainFontFamily?: string;
} {
  const hints: ReturnType<typeof praToSkillHints> = {};
  const text = pra?.PARA_COVER?.STYLE_COVER?.TEXT_FONT?.BASE_DATA;
  if (text?.SIZE) hints.mainFontSize = Number(text.SIZE) / 1000;
  if (text?.NAME) hints.mainFontFamily = String(text.NAME);
  const zhu = pra?.PARA_COVER?.STYLE_COVER?.ZHU_FONT?.BASE_DATA;
  if (zhu?.SIZE) hints.noteFontSize = Number(zhu.SIZE) / 1000;
  return hints;
}
