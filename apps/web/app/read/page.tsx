import { layout, parseEasyPageMarkup } from "@guji/core";
import { getSkill } from "@guji/skills";
import { renderToHtml } from "@guji/render-html";
import { ruleBasedMarkup } from "@guji/agents";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import Link from "next/link";
import { ReaderShell } from "./ReaderShell";

const SAMPLES: Record<string, { label: string; file: string }> = {
  "shiji-sp": {
    label: "史記第二册（竖排示例）",
    file: "../../EasyPageSP42/排版實例SP/史記/史記第02冊.txt",
  },
  "shiji-hp": {
    label: "史記第二册（横排示例）",
    file: "../../EasyPageHP42/排版實例HP/史記/史記第02冊.txt",
  },
};

export const dynamic = "force-dynamic";

export default async function Read({
  searchParams,
}: {
  searchParams: Promise<{ sample?: string; skill?: string; engine?: string; custom?: string; text?: string }>;
}) {
  const params = await searchParams;
  const skillId = params.skill ?? "paiyin-shupai";
  const engine = params.engine ?? "legacy";
  let src = "";
  let label = "自定义文本";

  if (params.sample && SAMPLES[params.sample]) {
    const sample = SAMPLES[params.sample]!;
    label = sample.label;
    try {
      src = readFileSync(resolve(process.cwd(), sample.file), "utf-8");
    } catch {
      src = "（示例文件未找到）";
    }
  } else if (params.text) {
    src = params.text;
  }

  return (
    <ReaderShell
      label={label}
      skillId={skillId}
      engine={engine as any}
      initialSrc={src}
    />
  );
}