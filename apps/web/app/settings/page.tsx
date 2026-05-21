import SettingsForm from "./SettingsForm";

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  return (
    <main className="settings-shell">
      <h1>系统设置</h1>
      <p className="muted">
        在此配置 LLM、视觉模型、OCR 与图像生成 Provider。所有密钥保存在
        <code> ~/.guji/settings.json </code>，并自动写入 <code>.gitignore</code>。
        亦可通过 <code>GUJI_*</code> 环境变量覆盖。
      </p>
      <SettingsForm />
    </main>
  );
}