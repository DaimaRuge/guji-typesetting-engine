"use client";
import { useEffect, useMemo, useState } from "react";

interface S { id: string; name: string; [k: string]: any }

export function CustomizePanel({ skills }: { skills: S[] }) {
  const [baseId, setBaseId] = useState(skills[0]?.id ?? "");
  const base = useMemo(() => skills.find((s) => s.id === baseId), [skills, baseId]);
  const [draft, setDraft] = useState<any>(() => deepClone(base ?? {}));
  const [previewHtml, setPreviewHtml] = useState("");
  const [sample] = useState(SAMPLE_TEXT);

  useEffect(() => {
    if (base) setDraft(deepClone(base));
  }, [baseId, base]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/render", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: sample, engine: "legacy", customSkill: { ...draft, authored: true } }),
    })
      .then((r) => r.json())
      .then((d) => { if (!cancelled) setPreviewHtml(d.html ?? ""); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [draft, sample]);

  function save() {
    sessionStorage.setItem("guji-custom-skill", JSON.stringify({ ...draft, authored: true }));
    location.href = "/read?skill=__custom";
  }

  function exportYaml() {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${draft.id || "custom"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function up(path: string[], v: any) {
    setDraft((d: any) => {
      const next = deepClone(d);
      let cur = next;
      for (let i = 0; i < path.length - 1; i++) cur = (cur[path[i]!] ??= {});
      cur[path[path.length - 1]!] = v;
      return next;
    });
  }

  if (!draft) return null;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "360px 1fr", gap: 16, marginTop: 16 }}>
      <div style={{ background: "#241a13", border: "1px solid #5e4a3a", padding: 14, borderRadius: 4 }}>
        <Field label="基底模板">
          <select value={baseId} onChange={(e) => setBaseId(e.target.value)} style={ip}>
            {skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
        <Field label="版式 ID">
          <input value={draft.id ?? ""} onChange={(e) => up(["id"], e.target.value)} style={ip} />
        </Field>
        <Field label="名称">
          <input value={draft.name ?? ""} onChange={(e) => up(["name"], e.target.value)} style={ip} />
        </Field>
        <Field label="方向">
          <select value={draft.direction} onChange={(e) => up(["direction"], e.target.value)} style={ip}>
            <option value="vertical">竖排（右起）</option>
            <option value="horizontal">横排</option>
          </select>
        </Field>
        <Field label={`半叶行数 ${draft.layout?.columnsPerHalfLeaf ?? 0}`}>
          <input type="range" min={4} max={20} value={draft.layout?.columnsPerHalfLeaf ?? 10}
            onChange={(e) => up(["layout", "columnsPerHalfLeaf"], +e.target.value)} style={ip} />
        </Field>
        <Field label={`每行字数 ${draft.layout?.charsPerColumn ?? 0}`}>
          <input type="range" min={8} max={32} value={draft.layout?.charsPerColumn ?? 20}
            onChange={(e) => up(["layout", "charsPerColumn"], +e.target.value)} style={ip} />
        </Field>
        <Field label={`正文字号 ${draft.fonts?.main?.size ?? 0}pt`}>
          <input type="range" min={8} max={24} step={0.5} value={draft.fonts?.main?.size ?? 14}
            onChange={(e) => up(["fonts", "main", "size"], +e.target.value)} style={ip} />
        </Field>
        <Field label={`小字字号 ${draft.fonts?.note?.size ?? 0}pt`}>
          <input type="range" min={5} max={16} step={0.5} value={draft.fonts?.note?.size ?? 9}
            onChange={(e) => up(["fonts", "note", "size"], +e.target.value)} style={ip} />
        </Field>
        <Field label="边框样式">
          <select value={draft.page?.border?.style ?? "frame"}
            onChange={(e) => up(["page", "border", "style"], e.target.value)} style={ip}>
            <option value="none">无</option>
            <option value="single">单边</option>
            <option value="double">双边（四周双边）</option>
            <option value="frame+rules">框线 + 栏线</option>
          </select>
        </Field>
        <Field label="栏线颜色">
          <input type="color" value={draft.page?.border?.color ?? "#1a1a1a"}
            onChange={(e) => up(["page", "border", "color"], e.target.value)} style={{ ...ip, padding: 0, height: 28 }} />
        </Field>
        <fieldset style={{ border: "1px solid #5e4a3a", padding: 8, marginTop: 12 }}>
          <legend style={{ fontSize: 12, opacity: 0.7 }}>古籍圈点</legend>
          <label style={chk}>
            <input type="checkbox" checked={!!draft.circling?.enabled}
              onChange={(e) => up(["circling", "enabled"], e.target.checked)} />
            启用 圈点 渲染
          </label>
          <Field label="默认圈点样式">
            <select value={draft.circling?.defaultStyle ?? "circle"}
              onChange={(e) => up(["circling", "defaultStyle"], e.target.value)} style={ip}>
              <option value="circle">○ 圈</option>
              <option value="dot">• 点</option>
              <option value="dot-large">● 大点</option>
              <option value="dot-double">• • 双点</option>
              <option value="tick">∨ 钩</option>
              <option value="triangle">▲ 三角</option>
            </select>
          </Field>
          <Field label="圈点颜色">
            <input type="color" value={draft.circling?.color ?? "#a01e1e"}
              onChange={(e) => up(["circling", "color"], e.target.value)} style={{ ...ip, padding: 0, height: 28 }} />
          </Field>
        </fieldset>
        <fieldset style={{ border: "1px solid #5e4a3a", padding: 8, marginTop: 12 }}>
          <legend style={{ fontSize: 12, opacity: 0.7 }}>排版选项</legend>
          <label style={chk}>
            <input type="checkbox" checked={!!draft.toggles?.removePunctuation}
              onChange={(e) => up(["toggles", "removePunctuation"], e.target.checked)} />
            无标点排版（保留古籍原貌）
          </label>
          <label style={chk}>
            <input type="checkbox" checked={!!draft.toggles?.hideNotes}
              onChange={(e) => up(["toggles", "hideNotes"], e.target.checked)} />
            隐藏双行夹注
          </label>
        </fieldset>
        <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
          <button onClick={save} style={btn}>用此版式阅读 →</button>
          <button onClick={exportYaml} style={{ ...btn, background: "#3a2a1d" }}>导出 JSON</button>
        </div>
      </div>
      <div style={{ background: "#3b3027", border: "1px solid #5e4a3a", padding: 12, borderRadius: 4, overflow: "auto", maxHeight: "calc(100vh - 120px)" }}>
        <div style={{ opacity: 0.6, fontSize: 11, marginBottom: 6 }}>实时预览（示例 1 页）</div>
        <div dangerouslySetInnerHTML={{ __html: previewHtml }} />
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: any }) {
  return (
    <label style={{ display: "block", fontSize: 12, opacity: 0.85, marginTop: 10 }}>
      <div style={{ marginBottom: 4 }}>{label}</div>
      {children}
    </label>
  );
}

const ip: React.CSSProperties = {
  width: "100%", background: "#0f0a07", color: "#f5ecd9",
  border: "1px solid #5e4a3a", padding: "4px 6px",
};
const chk: React.CSSProperties = {
  display: "flex", alignItems: "center", gap: 6, fontSize: 12, marginTop: 6,
};
const btn: React.CSSProperties = {
  flex: 1, background: "#6b3a1a", color: "#fff", border: "none",
  padding: "8px 6px", cursor: "pointer", borderRadius: 2, fontSize: 12,
};

function deepClone<T>(x: T): T { return JSON.parse(JSON.stringify(x)); }

const SAMPLE_TEXT = `【BT】道德经

【BT2】第一章

道可道，非常道；名可名，非常名。
无名天地之始；有名万物之母。
故常无欲，以观其妙；常有欲，以观其徼。
此两者同出而异名，同谓之玄。
玄之又玄，众妙之门。

【ZJ1】此章总论道体之微妙。【-ZJ】
`;