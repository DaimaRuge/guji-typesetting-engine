/**
 * M8 self-tests. Runs as `npx tsx apps/cli/src/test-m8.ts` from the monorepo
 * root, prints PASS/FAIL counts and exits non-zero if anything failed.
 *
 *   1) Provider settings — env vars + disk merge + redaction
 *   2) OCR adapter — mocked global fetch (Baidu happy path)
 *   3) LangGraph recognize-graph — fallback-only run produces a Skill + events
 *   4) End-to-end — render the produced skill into HTML with @guji/core
 */

import { ZGujiSettings, resolveSettings, redactSettings, runOcr } from "@guji/providers";
import { runRecognizeGraph } from "@guji/agents";
import { layout, parseEasyPageMarkup } from "@guji/core";
import { renderToHtml } from "@guji/render-html";

let passed = 0;
let failed = 0;

function ok(name: string, cond: any, detail?: string) {
  if (cond) {
    console.log(`  ✓ ${name}`);
    passed++;
  } else {
    console.log(`  ✗ ${name}${detail ? " — " + detail : ""}`);
    failed++;
  }
}

async function run() {
  console.log("\n[1] Provider settings");
  // Default load with no env / disk → safe defaults
  const s0 = ZGujiSettings.parse({});
  ok("default llm provider", s0.llm.provider === "openai-compat");
  ok("default ocr provider", s0.ocr.provider === "none");

  // Env override
  process.env.GUJI_LLM_API_KEY = "sk-test-123456";
  process.env.GUJI_VISION_MODEL = "qwen2.5-vl";
  const resolved = resolveSettings();
  ok("env apiKey applied", resolved.llm.apiKey === "sk-test-123456");
  ok("env model applied", resolved.vision.model === "qwen2.5-vl");
  delete process.env.GUJI_LLM_API_KEY;
  delete process.env.GUJI_VISION_MODEL;

  const red = redactSettings(resolveSettings({ llm: { apiKey: "sk-abcd1234efgh", model: "gpt", provider: "openai-compat" } as any }));
  ok("redaction keeps last 4", red.llm.apiKey === "***efgh");

  console.log("\n[2] OCR adapter (mocked fetch)");
  const origFetch = globalThis.fetch;
  (globalThis as any).fetch = async (url: string | URL) => {
    const u = String(url);
    if (u.includes("/oauth/2.0/token")) {
      return new Response(JSON.stringify({ access_token: "mock-tok" }), { status: 200 });
    }
    return new Response(
      JSON.stringify({
        words_result: [
          { words: "春之得風", probability: { average: 0.95 }, location: { left: 10, top: 20, width: 100, height: 40 } },
          { words: "萬物以榮", probability: { average: 0.92 }, location: { left: 10, top: 70, width: 100, height: 40 } },
        ],
      }),
      { status: 200 }
    );
  };
  try {
    const r = await runOcr(
      { image: new Uint8Array([0]), mime: "image/png", direction: "vertical" },
      { provider: "baidu", apiKey: "id", secretKey: "secret", baseUrl: undefined } as any
    );
    ok("ocr provider tag", r.provider === "baidu");
    ok("ocr 2 lines", r.blocks[0]?.lines.length === 2);
    ok("ocr joined text", r.fullText.includes("春之得風") && r.fullText.includes("萬物以榮"));
  } catch (e: any) {
    ok("ocr no throw", false, e?.message);
  } finally {
    (globalThis as any).fetch = origFetch;
  }

  console.log("\n[3] LangGraph recognize-graph — fallback path");
  const fmtXml = `<?xml version="1.0"?>
<root><formats><format name="test" dpi="200" page_width="1400" page_height="2000" page_frame="100,100,1300,1900">
  <box_and_line middle_area_width="60" left_column_num="9" right_column_num="9" show_column_line="1" />
  <fonts><font id="1" size="38"/><font id="2" size="20"/></fonts>
</format></formats></root>`;
  const events: string[] = [];
  const state = await runRecognizeGraph(
    { formatXml: fmtXml, description: "self-test" },
    { onEvent: (e) => events.push(`${e.node}:${e.status}`) }
  );
  ok("skill present", !!state.skill);
  ok("layout columns from XML", state.skill?.layout.columnsPerHalfLeaf === 9);
  ok("layout-vision ok event", events.some((s) => s === "layout-vision:ok"));
  ok("markup-build ok event", events.some((s) => s === "markup-build:ok"));
  ok("doc body exists (empty ok)", Array.isArray(state.doc?.body));

  console.log("\n[4] End-to-end render with produced skill");
  const sample = `【BT】测试\n春之得风，万物以荣；秋之肃霜，群草以瘁。`;
  const parsed = parseEasyPageMarkup(sample);
  const r = layout(parsed.doc, state.skill!);
  const html = renderToHtml(r);
  ok("html contains pages", html.includes("page") && html.length > 200);

  console.log(`\nTotal: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

run().catch((e) => {
  console.error("Test runner crashed:", e);
  process.exit(2);
});