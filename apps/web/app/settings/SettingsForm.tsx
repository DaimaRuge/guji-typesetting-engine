"use client";

import { useEffect, useState } from "react";

type Section = "llm" | "vision" | "ocr" | "imageGen";
type Settings = Record<Section, Record<string, string>>;

const LLM_PROVIDERS = ["openai-compat", "anthropic"] as const;
const VISION_PROVIDERS = ["openai-compat", "anthropic", "dashscope", "glm", "gemini"] as const;
const OCR_PROVIDERS = ["none", "baidu", "aliyun", "azure-di"] as const;
const IMG_PROVIDERS = ["none", "openai-image", "qwen-image-edit", "flux"] as const;

export default function SettingsForm() {
  const [s, setS] = useState<Settings | null>(null);
  const [test, setTest] = useState<Partial<Record<Section, string>>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((j) => setS(j.settings));
  }, []);

  function update(section: Section, key: string, value: string) {
    if (!s) return;
    setS({ ...s, [section]: { ...s[section], [key]: value } });
  }

  async function save() {
    if (!s) return;
    setSaving(true);
    const r = await fetch("/api/settings", { method: "POST", body: JSON.stringify(s) });
    const j = await r.json();
    setSaving(false);
    if (j.ok) alert("已保存到 ~/.guji/settings.json");
    else alert("保存失败：" + j.error);
  }

  async function doTest(section: Section) {
    setTest({ ...test, [section]: "测试中…" });
    const r = await fetch(`/api/settings/test?section=${section}`, {
      method: "POST",
      body: JSON.stringify(s?.[section] ?? {}),
    });
    const j = await r.json();
    setTest({ ...test, [section]: (j.ok ? "✓ " : "✗ ") + j.message });
  }

  if (!s) return <p>加载中…</p>;

  function Section({ title, name, providers, fields }: {
    title: string;
    name: Section;
    providers: readonly string[];
    fields: { key: string; label: string; type?: string }[];
  }) {
    return (
      <fieldset className="sec">
        <legend>{title}</legend>
        <label>
          <span>Provider</span>
          <select value={s![name].provider ?? providers[0]} onChange={(e) => update(name, "provider", e.target.value)}>
            {providers.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        {fields.map((f) => (
          <label key={f.key}>
            <span>{f.label}</span>
            <input
              type={f.type ?? "text"}
              value={s![name][f.key] ?? ""}
              onChange={(e) => update(name, f.key, e.target.value)}
              placeholder={f.key}
            />
          </label>
        ))}
        <div className="row">
          <button type="button" onClick={() => doTest(name)}>测试连接</button>
          <span className="test-result">{test[name] ?? ""}</span>
        </div>
      </fieldset>
    );
  }

  return (
    <form className="settings-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <Section title="LLM（文本大模型）" name="llm" providers={LLM_PROVIDERS} fields={[
        { key: "baseUrl", label: "Base URL" },
        { key: "apiKey", label: "API Key", type: "password" },
        { key: "model", label: "Model" },
      ]}/>
      <Section title="视觉模型（书影理解）" name="vision" providers={VISION_PROVIDERS} fields={[
        { key: "baseUrl", label: "Base URL" },
        { key: "apiKey", label: "API Key", type: "password" },
        { key: "model", label: "Model" },
      ]}/>
      <Section title="OCR（古籍识别）" name="ocr" providers={OCR_PROVIDERS} fields={[
        { key: "baseUrl", label: "Base URL (可选)" },
        { key: "endpoint", label: "Endpoint (Azure/百度可选)" },
        { key: "apiKey", label: "API Key", type: "password" },
        { key: "secretKey", label: "Secret Key (百度)", type: "password" },
        { key: "region", label: "Region" },
      ]}/>
      <Section title="图像生成（插画补全）" name="imageGen" providers={IMG_PROVIDERS} fields={[
        { key: "baseUrl", label: "Base URL" },
        { key: "apiKey", label: "API Key", type: "password" },
        { key: "model", label: "Model" },
      ]}/>

      <div className="actions">
        <button type="submit" disabled={saving}>{saving ? "保存中…" : "保存"}</button>
        <a href="/" className="muted">← 返回首页</a>
      </div>

      <style jsx>{`
        .settings-form { display: grid; gap: 1.5rem; max-width: 720px; }
        .sec { border: 1px solid #ddd; border-radius: 6px; padding: 1rem; display: grid; gap: 0.5rem; }
        legend { padding: 0 0.4rem; font-weight: bold; }
        label { display: grid; grid-template-columns: 8rem 1fr; align-items: center; gap: 0.5rem; }
        input, select { padding: 0.3rem 0.5rem; border: 1px solid #ccc; border-radius: 4px; font: inherit; }
        .row { display: flex; gap: 0.6rem; align-items: center; margin-top: 0.4rem; }
        button { background: #444; color: white; border: 0; padding: 0.4rem 1rem; border-radius: 4px; cursor: pointer; }
        button:hover { background: #222; }
        .test-result { color: #555; font-size: 0.9rem; }
        .actions { display: flex; gap: 1rem; align-items: center; }
      `}</style>
    </form>
  );
}