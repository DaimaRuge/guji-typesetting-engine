/**
 * Streaming book-leaf recognition endpoint.
 *
 * The classic single-shot mode is preserved for callers that POST
 * `{ pipeline: "skill-only" }` (default) — it still returns one JSON blob with
 * `skill`, `formatSpec`, `previewHtml`. When `{ pipeline: "full" }` is sent,
 * the response is an NDJSON stream that the client consumes line by line: each
 * line is `{ kind:"event"|"final", ... }` so the RecognizePanel can render a
 * progress bar and three result tabs.
 */

import { formatXmlToSkill, runSkillAuthorAgent, runRecognizeGraph } from "@guji/agents";
import { layout, parseEasyPageMarkup, type Skill } from "@guji/core";
import { renderToHtml } from "@guji/render-html";
import { resolveSettings } from "@guji/providers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function buildPreviewHtml(skill: Skill): string {
  const sample = `【BT】示例书影\n\n春之得风，万物以荣；秋之肃霜，群草以瘁。【ZJ1】此言时令之变。【-ZJ】\n圣人观象立制，仰观俯察，无所不通。`;
  const parsed = parseEasyPageMarkup(sample);
  const result = layout(parsed.doc, skill);
  const fullHtml = renderToHtml(result);
  const m = /<main[^>]*>([\s\S]*?)<\/main>/.exec(fullHtml);
  const styleMatch = /<style>([\s\S]*?)<\/style>/.exec(fullHtml);
  return `${styleMatch ? `<style>${styleMatch[1]}</style>` : ""}<div class="guji-pages">${m ? m[1] : ""}</div>`;
}

export async function POST(req: Request) {
  const body = await req.json();
  const { images, description, formatXml, pipeline = "skill-only" } = body;

  // -------- Classic single-shot mode (back-compat) --------
  if (pipeline === "skill-only") {
    try {
      let skill: Skill;
      let formatSpec: any = null;
      let via = "heuristic";
      if (formatXml && formatXml.trim().startsWith("<")) {
        skill = formatXmlToSkill(formatXml);
        via = "GB/T Format.xml";
      } else {
        const out = await runSkillAuthorAgent({
          description: description ?? "",
          images: images ?? [],
          recognizeFromImage: (images?.length ?? 0) > 0,
        });
        skill = out.skill;
        formatSpec = out.formatSpec ?? null;
        via =
          (images?.length ?? 0) > 0
            ? formatSpec
              ? "vision LLM (GB/T)"
              : "rule-based"
            : "rule-based";
      }
      const previewHtml = buildPreviewHtml(skill);
      return Response.json({ skill, formatSpec, via, previewHtml });
    } catch (e: any) {
      return Response.json({ error: e?.message ?? String(e) }, { status: 500 });
    }
  }

  // -------- Streaming full-pipeline mode --------
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: any) => controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
      try {
        send({ kind: "event", node: "graph", status: "started", at: Date.now() });
        const settings = resolveSettings();
        const finalState = await runRecognizeGraph(
          {
            images: images ?? [],
            description,
            formatXml,
            settings,
          },
          {
            onEvent: (e) => send({ kind: "event", ...e }),
          }
        );
        const skill = finalState.skill!;
        // Build final preview against the doc the graph produced if any text;
        // otherwise fall back to the sample preview.
        let previewHtml = "";
        try {
          if (finalState.doc && finalState.doc.body.length > 0) {
            const r = layout(finalState.doc, skill);
            const fullHtml = renderToHtml(r);
            const m = /<main[^>]*>([\s\S]*?)<\/main>/.exec(fullHtml);
            const styleMatch = /<style>([\s\S]*?)<\/style>/.exec(fullHtml);
            previewHtml = `${styleMatch ? `<style>${styleMatch[1]}</style>` : ""}<div class="guji-pages">${m ? m[1] : ""}</div>`;
          } else {
            previewHtml = buildPreviewHtml(skill);
          }
        } catch (e) {
          previewHtml = buildPreviewHtml(skill);
        }

        // Strip binary asset bytes before returning — clients fetch images
        // separately if needed (M9). For now, send only metadata.
        const assets = (finalState.restoredAssets ?? []).map((a) => ({
          id: a.id,
          description: a.description,
          restored: a.restored,
          provider: a.provider,
          originalBBox: a.originalBBox,
          bytesBase64: typeof Buffer !== "undefined" ? Buffer.from(a.bytes).toString("base64") : undefined,
        }));

        send({
          kind: "final",
          skill,
          formatSpec: finalState.formatSpec ?? null,
          doc: finalState.doc ?? null,
          textEdits: finalState.textEdits ?? [],
          charEdits: finalState.charEdits ?? [],
          rawText: finalState.rawText ?? null,
          cleanText: finalState.cleanText ?? null,
          normalizedText: finalState.normalizedText ?? null,
          assets,
          previewHtml,
        });
      } catch (e: any) {
        send({ kind: "event", node: "graph", status: "error", message: e?.message ?? String(e), at: Date.now() });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
