/**
 * LayoutAgent — picks the best Skill for a given document and optional user
 * intent (e.g. "排成宋本经注疏的样子" or attached 书影). Returns a
 * {@link SkillSelection} that downstream code passes to `mergeSkill`.
 */

import { generateObject, type LanguageModel } from "ai";
import { getAllSkills, listSkills } from "@guji/skills";
import type { Skill } from "@guji/core";
import { mergeSkill } from "@guji/core";
import { ZSkillSelection } from "./schemas";

export interface LayoutAgentInput {
  model?: LanguageModel;
  /** User-stated preference, free form. */
  userIntent?: string;
  /** Document attributes inferred from MarkupAgent (helps choose direction). */
  docHints?: { hasNotes?: boolean; isBuddhist?: boolean; isDaoist?: boolean; era?: string };
}

export interface SkillSelection {
  skill: Skill;
  rationale: string;
}

const SYSTEM_PROMPT = `你是古籍排版顾问。任务：从给定的"古籍版式 Skill 目录"中挑选最合适的一个，
并可选地给出小的覆盖参数（行数/字号等）。请严格输出 JSON。`;

export async function runLayoutAgent(input: LayoutAgentInput = {}): Promise<SkillSelection> {
  if (!input.model) return ruleBasedSelect(input);
  const skills = listSkills();
  const { object } = await generateObject({
    model: input.model,
    schema: ZSkillSelection,
    system: SYSTEM_PROMPT,
    prompt: `可选 Skill：
${skills.map((s) => `- ${s.id}: ${s.name} — ${s.description ?? ""}`).join("\n")}

用户意图：${input.userIntent ?? "（无）"}
文档线索：${JSON.stringify(input.docHints ?? {})}

请挑选最合适的 Skill id。`,
  });
  const all = getAllSkills();
  const base = all[object.skillId];
  if (!base) return ruleBasedSelect(input);
  const skill = object.overrides ? mergeSkill(base, object.overrides as any) : base;
  return { skill, rationale: object.rationale };
}

function ruleBasedSelect(input: LayoutAgentInput): SkillSelection {
  const all = getAllSkills();
  const intent = (input.userIntent ?? "").toLowerCase();
  const docHints = input.docHints ?? {};
  let id = "paiyin-shupai";
  let rationale = "默认竖排排印本";
  if (intent.includes("宋") || intent.includes("song")) {
    id = "song-jingzhushu";
    rationale = "用户偏好宋本风格";
  } else if (intent.includes("道藏") || docHints.isDaoist) {
    id = docHints.hasNotes ? "daozang-jiazhu" : "daozang-baiwen";
    rationale = "道藏类典籍";
  } else if (intent.includes("大正") || intent.includes("佛经") || docHints.isBuddhist) {
    id = "dazhengzang";
    rationale = "佛经/大正藏风格";
  } else if (intent.includes("明") || (docHints.era && /明/.test(docHints.era))) {
    id = "ming-keben";
    rationale = "明刻本风格";
  } else if (intent.includes("横") || intent.includes("horizontal")) {
    id = "paiyin-hengpai";
    rationale = "横排排印";
  }
  return { skill: all[id]!, rationale };
}
