import { NextResponse } from "next/server";
import { layout, parseEasyPageMarkup, parseSkillYaml, type Skill, type SkillToggles } from "@guji/core";
import { getSkill } from "@guji/skills";
import { renderToHtml } from "@guji/render-html";
import { ruleBasedMarkup } from "@guji/agents";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const { text, skillId, engine, toggles, customSkillYaml, customSkill } = await req.json();
  if (!text) return NextResponse.json({ error: "Missing text" }, { status: 400 });
  let doc;
  let warnings = 0;
  if (engine === "markup") {
    doc = ruleBasedMarkup(text);
  } else {
    const parsed = parseEasyPageMarkup(text);
    doc = parsed.doc;
    warnings = parsed.warnings.length;
  }
  let skill: Skill;
  if (customSkill) {
    skill = customSkill as Skill;
  } else if (customSkillYaml) {
    skill = parseSkillYaml(customSkillYaml);
  } else {
    skill = getSkill(skillId ?? "paiyin-shupai");
  }
  if (toggles && typeof toggles === "object") {
    skill = { ...skill, toggles: { ...(skill.toggles ?? {}), ...(toggles as SkillToggles) } };
  }
  const result = layout(doc, skill);
  // Extract only the <main> body to inject inline
  const fullHtml = renderToHtml(result);
  const m = /<main[^>]*>([\s\S]*?)<\/main>/.exec(fullHtml);
  const inner = m ? m[1] : fullHtml;
  // Also extract the <style> so the pages look right when injected
  const styleMatch = /<style>([\s\S]*?)<\/style>/.exec(fullHtml);
  const style = styleMatch ? `<style>${styleMatch[1]}</style>` : "";
  return NextResponse.json({
    pages: result.pages.length,
    warnings,
    html: `${style}<div class="guji-pages">${inner}</div>`,
  });
}