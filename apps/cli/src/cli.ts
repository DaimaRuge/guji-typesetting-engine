#!/usr/bin/env node
/**
 * guji CLI
 *
 *   guji skills                              List available 古籍版式 Skills
 *   guji render <input>  --skill <id>        Render input to HTML/PDF
 *                        --out <file>
 *                        [--font <ttf>] [--bold-font <ttf>] [--note-font <ttf>]
 *                        [--engine markup|legacy]
 *                        [--debug]
 *   guji annotate <input> --out <file.json>  Run MarkupAgent (rule-based fallback)
 *   guji author --desc "..."  --out <file.yaml>
 *                                            Run SkillAuthorAgent (rule-based)
 *   guji ask <input>      --q "问题"
 *                                            Run ReadingAgent (rule-based)
 */

import { writeFileSync, mkdirSync } from "node:fs";
import { readTextAuto } from "./read-text";
import { dirname, extname, basename, resolve } from "node:path";
import { layout, parseEasyPageMarkup, type GujiDocument, stringifySkill } from "@guji/core";
import { getSkill, listSkills } from "@guji/skills";
import { renderToHtml } from "@guji/render-html";
import { renderToPdf } from "@guji/render-pdf";
import {
  ruleBasedMarkup,
  runSkillAuthorAgent,
  runReadingAgent,
  formatXmlToSkill,
  runRecognizeGraph,
} from "@guji/agents";
import {
  defaultSettingsPath,
  loadSettingsFromDisk,
  saveSettingsToDisk,
  redactSettings,
  testLlmConnection,
  testVisionConnection,
  testOcrConnection,
  testImageGenConnection,
  ZGujiSettings,
} from "@guji/providers";
import { readFileSync, existsSync } from "node:fs";

type Args = { _: string[]; flags: Record<string, string | boolean> };

function parseArgs(argv: string[]): Args {
  const _: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i++;
      }
    } else {
      _.push(a);
    }
  }
  return { _, flags };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._[0];
  switch (cmd) {
    case undefined:
    case "help":
    case "-h":
    case "--help":
      return printHelp();
    case "skills":
      return cmdSkills();
    case "render":
      return cmdRender(args);
    case "annotate":
      return cmdAnnotate(args);
    case "author":
      return cmdAuthor(args);
    case "ask":
      return cmdAsk(args);
    case "recognize":
      return cmdRecognize(args);
    case "import-format-xml":
      return cmdImportFormatXml(args);
    case "config":
      return cmdConfig(args);
    default:
      console.error(`Unknown command: ${cmd}`);
      printHelp();
      process.exit(1);
  }
}

function printHelp() {
  console.log(`guji — Ancient-book typesetting engine

Commands:
  skills                                       List available 版式 Skills
  render <input> --skill <id> --out <file>     Render to HTML/PDF
       [--font <ttf>] [--bold-font <ttf>] [--note-font <ttf>]
       [--engine markup|legacy] [--title <t>] [--debug]
  annotate <input> --out <file.json> [--title <t>]
                                              Run MarkupAgent (rule-based)
  author --desc "<描述>" [--out <file.yaml>] Run SkillAuthorAgent (rule-based)
  ask <input> --q "<问题>" [--block <n>]   Run ReadingAgent (rule-based)
  recognize --image <png|jpg> [--image ...] [--desc "..."] [--out file.yaml]
       [--pipeline skill-only|full] [--out-dir <dir>]
                                              识别书影 → 生成 Skill；--pipeline full 走完整 LangGraph
                                              （视觉+OCR+清洁+归一+插画补全）
  import-format-xml <Format.xml> [--out file.yaml]
                                              GB/T 汉文古籍版式描述规范 XML → Skill
  config show
  config set <section.field>=<value>          写入 ~/.guji/settings.json
  config test [--section llm|vision|ocr|imageGen]
                                              测试配置的 Provider 是否可达

Examples:
  guji skills
  guji render ../EasyPageSP42/排版實例SP/史記/史記第02冊.txt --skill paiyin-shupai --out ./out/shiji.html
  guji author --desc "明万历刻本，半叶九行二十字，横排" --out ./out/my-skill.yaml
  guji ask ./shiji.txt --q "禹的父亲是谁？"
`);
}

function cmdSkills() {
  console.log("Available Skills:");
  for (const s of listSkills()) {
    console.log(`  - ${s.id.padEnd(20)} ${s.name}`);
    if (s.description) console.log(`    ${s.description}`);
  }
}

async function cmdRender(args: Args) {
  const input = args._[1];
  if (!input) throw new Error("render: missing <input>");
  const skillId = (args.flags.skill as string) || "paiyin-shupai";
  const out = (args.flags.out as string) || `./out/${basename(input)}.html`;
  const engine = ((args.flags.engine as string) || "legacy").toLowerCase();
  const debug = !!args.flags.debug;
  const title = args.flags.title as string | undefined;

  const src = readTextAuto(resolve(input));
  let doc: GujiDocument;
  if (engine === "markup") {
    doc = ruleBasedMarkup(src, { defaultTitle: title });
  } else {
    const { doc: parsed, warnings } = parseEasyPageMarkup(src);
    if (warnings.length) {
      console.warn(`(${warnings.length} unknown tags — first 5: ${warnings.slice(0, 5).join(" / ")})`);
    }
    doc = parsed;
    if (title) doc.meta.title = title;
  }

  const skill = getSkill(skillId);
  const result = layout(doc, skill);
  console.log(
    `Rendered ${result.pages.length} pages with skill "${skill.id}" (${skill.direction}, ${skill.layout.columnsPerHalfLeaf}行 × ${skill.layout.charsPerColumn}字).`
  );

  mkdirSync(dirname(resolve(out)), { recursive: true });
  const ext = extname(out).toLowerCase();
  if (ext === ".pdf") {
    const bytes = await renderToPdf(result, {
      fontPath: args.flags.font as string | undefined,
      boldFontPath: args.flags["bold-font"] as string | undefined,
      noteFontPath: args.flags["note-font"] as string | undefined,
    });
    writeFileSync(resolve(out), bytes);
  } else {
    const html = renderToHtml(result, { debug });
    writeFileSync(resolve(out), html, "utf-8");
  }
  console.log(`Wrote ${out}`);
}

function cmdAnnotate(args: Args) {
  const input = args._[1];
  if (!input) throw new Error("annotate: missing <input>");
  const out = (args.flags.out as string) || `./out/${basename(input)}.ir.json`;
  const title = args.flags.title as string | undefined;
  const src = readTextAuto(resolve(input));
  const doc = ruleBasedMarkup(src, { defaultTitle: title });
  mkdirSync(dirname(resolve(out)), { recursive: true });
  writeFileSync(resolve(out), JSON.stringify(doc, null, 2), "utf-8");
  console.log(`Wrote ${out} (${doc.body.length} blocks)`);
}

async function cmdAuthor(args: Args) {
  const desc = args.flags.desc as string | undefined;
  if (!desc) throw new Error("author: missing --desc");
  const result = await runSkillAuthorAgent({ description: desc });
  console.log(`Authored skill: ${result.skill.id} — ${result.skill.name}`);
  const out = args.flags.out as string | undefined;
  if (out) {
    mkdirSync(dirname(resolve(out)), { recursive: true });
    writeFileSync(resolve(out), result.yaml, "utf-8");
    console.log(`Wrote ${out}`);
  } else {
    console.log("---");
    console.log(result.yaml);
  }
}

async function cmdAsk(args: Args) {
  const input = args._[1];
  if (!input) throw new Error("ask: missing <input>");
  const q = args.flags.q as string | undefined;
  if (!q) throw new Error("ask: missing --q \"<question>\"");
  const block = args.flags.block ? parseInt(String(args.flags.block), 10) : undefined;
  const src = readTextAuto(resolve(input));
  const { doc } = parseEasyPageMarkup(src);
  const answer = await runReadingAgent({ doc, question: q, focusBlock: block });
  console.log(answer);
}

async function cmdRecognize(args: Args) {
  const imageFlag = args.flags.image as string | string[] | undefined;
  const imagePaths = Array.isArray(imageFlag) ? imageFlag : imageFlag ? [imageFlag] : [];
  const images = imagePaths.map((p) => {
    const buf = readFileSync(resolve(p));
    const mime = p.toLowerCase().endsWith(".jpg") || p.toLowerCase().endsWith(".jpeg") ? "image/jpeg" : "image/png";
    return { mime, data: buf.toString("base64") };
  });
  const desc = (args.flags.desc as string) ?? "";
  const pipeline = ((args.flags.pipeline as string) ?? "skill-only").toLowerCase();

  if (pipeline === "full") {
    const outDir = (args.flags["out-dir"] as string) ?? "./out/recognize";
    mkdirSync(resolve(outDir), { recursive: true });
    mkdirSync(resolve(outDir, "assets"), { recursive: true });
    console.log(`Running full recognize pipeline → ${outDir}`);
    const state = await runRecognizeGraph(
      { images, description: desc },
      { onEvent: (e) => console.log(`  [${e.node}] ${e.status} ${e.message ?? ""}`) }
    );
    if (!state.skill) {
      console.error("Pipeline produced no skill");
      process.exit(1);
    }
    writeFileSync(resolve(outDir, "skill.yaml"), stringifySkill(state.skill), "utf-8");
    writeFileSync(resolve(outDir, "doc.json"), JSON.stringify(state.doc ?? {}, null, 2), "utf-8");
    let i = 0;
    for (const a of state.restoredAssets ?? []) {
      i++;
      writeFileSync(resolve(outDir, "assets", `${a.id}.png`), a.bytes);
    }
    const report = [
      `# Recognize Report`,
      ``,
      `- Skill: ${state.skill.id} — ${state.skill.name}`,
      `- Direction: ${state.skill.direction}`,
      `- Layout: ${state.skill.layout.columnsPerHalfLeaf}行 × ${state.skill.layout.charsPerColumn}字`,
      `- Doc blocks: ${state.doc?.body.length ?? 0}`,
      `- Text edits: ${state.textEdits?.length ?? 0}`,
      `- Char edits (异体字归一): ${state.charEdits?.length ?? 0}`,
      `- Restored assets: ${i}`,
      ``,
      `## Events`,
      ``,
      ...state.events.map((e) => `- [${e.node}] ${e.status}${e.message ? ` — ${e.message}` : ""}`),
    ].join("\n");
    writeFileSync(resolve(outDir, "report.md"), report, "utf-8");
    console.log(`Done. Wrote skill.yaml / doc.json / assets/ / report.md to ${outDir}`);
    return;
  }

  // skill-only (legacy)
  const result = await runSkillAuthorAgent({
    description: desc,
    images,
    recognizeFromImage: images.length > 0,
  });
  console.log(`Authored skill: ${result.skill.id} — ${result.skill.name}`);
  if (result.formatSpec) {
    console.log("FormatSpec:");
    console.log(JSON.stringify(result.formatSpec, null, 2));
  }
  const out = args.flags.out as string | undefined;
  if (out) {
    mkdirSync(dirname(resolve(out)), { recursive: true });
    writeFileSync(resolve(out), result.yaml, "utf-8");
    console.log(`Wrote ${out}`);
  } else {
    console.log("---");
    console.log(result.yaml);
  }
}

async function cmdConfig(args: Args) {
  const sub = args._[1];
  const path = defaultSettingsPath();
  if (sub === "show") {
    const s = loadSettingsFromDisk();
    console.log(`Settings file: ${path}${existsSync(path) ? "" : " (not yet written)"}`);
    console.log(JSON.stringify(redactSettings(s), null, 2));
    return;
  }
  if (sub === "set") {
    const expr = args._[2];
    if (!expr || !expr.includes("=")) throw new Error("config set <section.field>=<value>");
    const eq = expr.indexOf("=");
    const lhs = expr.slice(0, eq);
    const rhs = expr.slice(eq + 1);
    const [section, field] = lhs.split(".");
    if (!section || !field) throw new Error("expected <section.field>=<value>");
    const s: any = loadSettingsFromDisk();
    if (!s[section]) throw new Error(`Unknown section: ${section}`);
    s[section][field] = rhs;
    const parsed = ZGujiSettings.parse(s);
    saveSettingsToDisk(parsed);
    console.log(`Set ${lhs} (saved to ${path})`);
    return;
  }
  if (sub === "test") {
    const section = (args.flags.section as string) ?? "all";
    const s = loadSettingsFromDisk();
    const tests: Record<string, () => Promise<{ ok: boolean; message: string }>> = {
      llm: () => testLlmConnection(s.llm),
      vision: () => testVisionConnection(s.vision),
      ocr: () => testOcrConnection(s.ocr),
      imageGen: () => testImageGenConnection(s.imageGen),
    };
    const sections = section === "all" ? Object.keys(tests) : [section];
    for (const sec of sections) {
      const fn = tests[sec];
      if (!fn) {
        console.log(`  ${sec}: unknown section`);
        continue;
      }
      const r = await fn();
      console.log(`  ${sec.padEnd(10)} ${r.ok ? "✓" : "✗"} ${r.message}`);
    }
    return;
  }
  throw new Error(`config: unknown subcommand "${sub}" (expected: show | set | test)`);
}

function cmdImportFormatXml(args: Args) {
  const input = args._[1];
  if (!input) throw new Error("import-format-xml: missing <Format.xml>");
  const xml = readTextAuto(resolve(input));
  const skill = formatXmlToSkill(xml);
  console.log(`Imported skill: ${skill.id} — ${skill.name}`);
  const out = args.flags.out as string | undefined;
  const yaml = stringifySkill(skill);
  if (out) {
    mkdirSync(dirname(resolve(out)), { recursive: true });
    writeFileSync(resolve(out), yaml, "utf-8");
    console.log(`Wrote ${out}`);
  } else {
    console.log("---");
    console.log(yaml);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});