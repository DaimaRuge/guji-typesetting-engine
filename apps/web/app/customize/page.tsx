import { getAllSkills } from "@guji/skills";
import { CustomizePanel } from "./CustomizePanel";

export default function CustomizePage() {
  const skills = Object.values(getAllSkills()).map((s) => ({
    id: s.id,
    name: s.name,
    description: s.description,
    direction: s.direction,
    page: s.page,
    layout: s.layout,
    fonts: s.fonts,
    toggles: s.toggles,
    circling: s.circling,
    punctuation: s.punctuation,
    missingGlyphs: s.missingGlyphs,
  }));
  return (
    <main style={{ minHeight: "100vh", background: "#1a130d", color: "#f6e9c9", padding: 24 }}>
      <a href="/" style={{ color: "#f6cf73", fontSize: 12, textDecoration: "none" }}>← 返回首页</a>
      <h1 style={{ margin: "8px 0 0 0", fontWeight: 500 }}>版式自定义</h1>
      <p style={{ opacity: 0.7, marginTop: 4 }}>选择一个版式模板作为基底，实时微调参数并保存为自定义版式。保存后可直接在阅读器中使用。</p>
      <CustomizePanel skills={skills} />
    </main>
  );
}