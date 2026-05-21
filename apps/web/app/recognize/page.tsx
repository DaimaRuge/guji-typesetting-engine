import { RecognizePanel } from "./RecognizePanel";

export default function RecognizePage() {
  return (
    <main style={{ minHeight: "100vh", background: "#1a130d", color: "#f6e9c9", padding: 24 }}>
      <a href="/" style={{ color: "#f6cf73", fontSize: 12, textDecoration: "none" }}>← 返回首页</a>
      <h1 style={{ margin: "8px 0 0 0", fontWeight: 500 }}>书影识别生成版式</h1>
      <p style={{ opacity: 0.7, marginTop: 4 }}>
        上传 1-3 张书影图片（古籍真图截图），系统将按 GB/T《汉文古籍版式描述规范》识别版式参数并生成 Skill。
        支持以下方式（按优先级）：
      </p>
      <ol style={{ fontSize: 13, opacity: 0.75, lineHeight: 1.7 }}>
        <li>直接粘贴/导入符合规范的 <code>Format.xml</code> 文件</li>
        <li>启用 LLM 视觉识别（环境变量 <code>OPENAI_API_KEY</code> 或 <code>ANTHROPIC_API_KEY</code> 已配置）</li>
        <li>无 LLM 时使用 启发式 + 手工填表 模式</li>
      </ol>
      <RecognizePanel />
    </main>
  );
}