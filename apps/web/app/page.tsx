import { listSkills } from "@guji/skills";
import Link from "next/link";

const SAMPLES = [
  { id: "shiji-sp", label: "史記第二册（竖排）", file: "samples/shiji-sp.txt" },
  { id: "shiji-hp", label: "史記第二册（横排）", file: "samples/shiji-hp.txt" },
];

export default function Home() {
  const skills = listSkills();
  return (
    <main style={{ maxWidth: 960, margin: "0 auto", padding: "32px 24px 64px" }}>
      <h1 style={{ fontSize: 28, letterSpacing: "0.18em", fontWeight: 500 }}>
        古籍排版渲染引擎
      </h1>
      <p style={{ opacity: 0.7, lineHeight: 1.8 }}>
        基于 LLM + Agents + Skill 架构，把古籍文本（道藏、佛经、宋本、殿本、四部丛刊……）按原书版式排版渲染。
        本演示页内置 11 种版式 Skill、古籍圈点排版、无标点选项，并支持自定义版式与书影识别。
      </p>

      <section style={{ display: "flex", gap: 12, marginTop: 16, marginBottom: 8 }}>
        <Link href="/customize" style={btn}>版式自定义 →</Link>
        <Link href="/recognize" style={btn}>书影识别生成版式 →</Link>
        <Link href="/settings" style={btn}>系统设置（API Key / Provider） →</Link>
      </section>

      <section style={{ marginTop: 32 }}>
        <h2 style={{ fontSize: 18, borderBottom: "1px solid #5e4a3a", paddingBottom: 8 }}>
          内置古籍版式 Skill
        </h2>
        <ul style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, listStyle: "none", padding: 0 }}>
          {skills.map((s) => (
            <li
              key={s.id}
              style={{
                border: "1px solid #5e4a3a",
                borderRadius: 4,
                padding: 16,
                background: "#3b3027",
              }}
            >
              <div style={{ fontSize: 16, fontWeight: 500 }}>{s.name}</div>
              <div style={{ opacity: 0.6, fontSize: 12, margin: "4px 0" }}>{s.id}</div>
              <div style={{ opacity: 0.85, fontSize: 13, lineHeight: 1.7 }}>{s.description}</div>
              <div style={{ marginTop: 12 }}>
                {SAMPLES.map((sa) => (
                  <Link
                    key={sa.id}
                    href={{ pathname: "/read", query: { sample: sa.id, skill: s.id } }}
                    style={{
                      display: "inline-block",
                      marginRight: 8,
                      fontSize: 12,
                      color: "#f6cf73",
                      textDecoration: "none",
                      border: "1px solid #6b5742",
                      padding: "4px 10px",
                      borderRadius: 2,
                    }}
                  >
                    {sa.label}
                  </Link>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section style={{ marginTop: 32 }}>
        <h2 style={{ fontSize: 18, borderBottom: "1px solid #5e4a3a", paddingBottom: 8 }}>
          自由排版
        </h2>
        <CustomForm />
      </section>
    </main>
  );
}

import CustomForm from "./CustomForm";

const btn: React.CSSProperties = {
  color: "#f6cf73",
  textDecoration: "none",
  border: "1px solid #6b5742",
  background: "#2a1f17",
  padding: "8px 14px",
  borderRadius: 3,
  fontSize: 13,
};