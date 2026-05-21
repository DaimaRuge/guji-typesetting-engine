"use client";
import { useState } from "react";

type Mode = "skill-only" | "full";

interface ProgressEvent {
  node: string;
  status: "started" | "ok" | "fallback" | "error";
  message?: string;
  at: number;
}

const NODE_ORDER = [
  "layout-vision",
  "ocr",
  "illust-detector",
  "text-cleaner",
  "char-normalizer",
  "illust-restorer",
  "markup-build",
];

export function RecognizePanel() {
  const [images, setImages] = useState<{ mime: string; data: string; preview: string }[]>([]);
  const [description, setDescription] = useState("");
  const [formatXml, setFormatXml] = useState("");
  const [mode, setMode] = useState<Mode>("skill-only");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<any | null>(null);
  const [progress, setProgress] = useState<ProgressEvent[]>([]);
  const [tab, setTab] = useState<"skill" | "doc" | "assets">("skill");
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File) {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
    const data = btoa(binary);
    setImages((arr) => [...arr, { mime: file.type || "image/png", data, preview: URL.createObjectURL(file) }]);
  }

  async function run() {
    setBusy(true);
    setError(null);
    setResult(null);
    setProgress([]);
    try {
      const r = await fetch("/api/recognize", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ images, description, formatXml, pipeline: mode }),
      });
      if (mode === "skill-only") {
        const d = await r.json();
        if (d.error) throw new Error(d.error);
        setResult(d);
      } else {
        // NDJSON stream
        if (!r.body) throw new Error("no stream body");
        const reader = r.body.getReader();
        const decoder = new TextDecoder();
        let buf = "";
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.trim()) continue;
            try {
              const obj = JSON.parse(line);
              if (obj.kind === "event") {
                setProgress((p) => [...p, obj as ProgressEvent]);
              } else if (obj.kind === "final") {
                setResult(obj);
              }
            } catch {}
          }
        }
      }
    } catch (e: any) {
      setError(e.message ?? String(e));
    } finally {
      setBusy(false);
    }
  }

  function useThis() {
    if (!result?.skill) return;
    sessionStorage.setItem("guji-custom-skill", JSON.stringify(result.skill));
    location.href = "/read?skill=__custom";
  }

  // Current node = last started but not ok/fallback/error among NODE_ORDER
  const currentNode = (() => {
    const byNode: Record<string, ProgressEvent[]> = {};
    for (const e of progress) (byNode[e.node] ??= []).push(e);
    for (const n of NODE_ORDER) {
      const list = byNode[n] ?? [];
      if (!list.length) continue;
      const last = list[list.length - 1]!;
      if (last.status === "started") return n;
    }
    return undefined;
  })();

  return (
    <div style={{ display: "grid", gridTemplateColumns: "420px 1fr", gap: 16, marginTop: 16 }}>
      <div style={{ background: "#241a13", border: "1px solid #5e4a3a", padding: 14, borderRadius: 4 }}>
        <label style={lbl}>书影图片（1-3 张）
          <input type="file" multiple accept="image/*" onChange={(e) => {
            const fs = Array.from(e.target.files ?? []);
            fs.forEach(handleFile);
          }} style={{ display: "block", marginTop: 6 }} />
        </label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
          {images.map((img, i) => (
            <div key={i} style={{ position: "relative" }}>
              <img src={img.preview} alt="" style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 2 }} />
              <button onClick={() => setImages((a) => a.filter((_, j) => j !== i))}
                style={{ position: "absolute", top: 2, right: 2, fontSize: 10, padding: "1px 4px", background: "#000a", color: "#fff", border: "none" }}>×</button>
            </div>
          ))}
        </div>

        <label style={lbl}>附加描述（可选）
          <textarea value={description} onChange={(e) => setDescription(e.target.value)}
            placeholder="例如：明万历刻本，半叶九行二十字" rows={3} style={ip} />
        </label>

        <details style={{ marginTop: 12 }}>
          <summary style={{ fontSize: 12, cursor: "pointer", opacity: 0.8 }}>或粘贴 GB/T Format.xml</summary>
          <textarea value={formatXml} onChange={(e) => setFormatXml(e.target.value)}
            placeholder='<?xml version="1.0"?>\n<root><formats><format ...>...</format></formats></root>'
            rows={6} style={{ ...ip, fontFamily: "monospace", fontSize: 11 }} />
        </details>

        <fieldset style={{ marginTop: 14, border: "1px solid #5e4a3a", borderRadius: 4, padding: 8 }}>
          <legend style={{ padding: "0 6px", fontSize: 12, opacity: 0.85 }}>管线模式</legend>
          <label style={{ display: "block", fontSize: 12, cursor: "pointer" }}>
            <input type="radio" checked={mode === "skill-only"} onChange={() => setMode("skill-only")} /> 仅版式识别（快速）
          </label>
          <label style={{ display: "block", fontSize: 12, cursor: "pointer", marginTop: 4 }}>
            <input type="radio" checked={mode === "full"} onChange={() => setMode("full")} /> 完整管线（OCR + 清洁 + 归一 + 插画）
          </label>
          <p style={{ fontSize: 11, opacity: 0.6, marginTop: 6, marginBottom: 0 }}>
            完整管线需要在 <a href="/settings" style={{ color: "#e8c590" }}>系统设置</a> 中配置对应 Provider；未配置的子任务会自动回退。
          </p>
        </fieldset>

        <button onClick={run} disabled={busy || (!images.length && !formatXml)} style={btn}>
          {busy ? "识别中……" : "开始识别 →"}
        </button>
        {error && <div style={{ color: "#ff7a7a", fontSize: 12, marginTop: 8 }}>错误：{error}</div>}
      </div>

      <div style={{ background: "#3b3027", border: "1px solid #5e4a3a", padding: 12, borderRadius: 4, overflow: "auto", maxHeight: "calc(100vh - 120px)" }}>
        {mode === "full" && (busy || progress.length > 0) && (
          <div style={{ marginBottom: 12, padding: 8, background: "#241a13", borderRadius: 4 }}>
            <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
              {NODE_ORDER.map((n) => {
                const evs = progress.filter((e) => e.node === n);
                const last = evs[evs.length - 1];
                const color = !last ? "#555"
                  : last.status === "ok" ? "#5a8"
                  : last.status === "started" ? "#e8c590"
                  : last.status === "fallback" ? "#b88"
                  : "#c66";
                return (
                  <span key={n} style={{
                    fontSize: 11, padding: "2px 6px", border: `1px solid ${color}`, color,
                    background: n === currentNode ? "#5e4a3a" : "transparent", borderRadius: 2,
                  }}>{n}{last?.status === "ok" ? " ✓" : last?.status === "fallback" ? " ⊘" : ""}</span>
                );
              })}
            </div>
            <details style={{ marginTop: 8 }}>
              <summary style={{ fontSize: 11, opacity: 0.7, cursor: "pointer" }}>事件日志（{progress.length}）</summary>
              <pre style={{ fontSize: 10, background: "#0f0a07", padding: 6, overflow: "auto", maxHeight: 160 }}>
{progress.map((e) => `[${e.node}] ${e.status} ${e.message ?? ""}`).join("\n")}
              </pre>
            </details>
          </div>
        )}

        {result ? (
          <>
            <div style={{ fontSize: 13, marginBottom: 8 }}>
              <strong>{result.skill?.name ?? "识别结果"}</strong>
              {result.via && <span style={{ opacity: 0.6, marginLeft: 8 }}>via {result.via}</span>}
            </div>
            <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
              <button onClick={useThis} style={btn}>用此版式阅读 →</button>
              <a href="/customize" style={{ ...btn, background: "#3a2a1d", textDecoration: "none", textAlign: "center", lineHeight: "32px" }}
                 onClick={() => sessionStorage.setItem("guji-custom-skill", JSON.stringify(result.skill))}
              >转去微调</a>
            </div>

            {mode === "full" && (
              <div style={{ display: "flex", gap: 4, marginBottom: 8 }}>
                {(["skill", "doc", "assets"] as const).map((t) => (
                  <button key={t} onClick={() => setTab(t)} style={{
                    ...btn, marginTop: 0, padding: "4px 10px",
                    background: tab === t ? "#6b3a1a" : "#3a2a1d",
                  }}>{t === "skill" ? "版式" : t === "doc" ? "文献" : "插画"}</button>
                ))}
              </div>
            )}

            {(mode === "skill-only" || tab === "skill") && (
              <>
                <details open>
                  <summary style={{ fontSize: 12, cursor: "pointer", opacity: 0.8 }}>Skill JSON</summary>
                  <pre style={{ fontSize: 11, background: "#0f0a07", padding: 8, overflow: "auto", maxHeight: 240 }}>{JSON.stringify(result.skill, null, 2)}</pre>
                </details>
                {result.formatSpec && (
                  <details style={{ marginTop: 8 }}>
                    <summary style={{ fontSize: 12, cursor: "pointer", opacity: 0.8 }}>FormatSpec（GB/T 字段）</summary>
                    <pre style={{ fontSize: 11, background: "#0f0a07", padding: 8, overflow: "auto", maxHeight: 200 }}>{JSON.stringify(result.formatSpec, null, 2)}</pre>
                  </details>
                )}
                <details style={{ marginTop: 8 }} open>
                  <summary style={{ fontSize: 12, cursor: "pointer", opacity: 0.8 }}>预览 HTML</summary>
                  <div dangerouslySetInnerHTML={{ __html: result.previewHtml ?? "" }} />
                </details>
              </>
            )}

            {mode === "full" && tab === "doc" && (
              <>
                {result.rawText && (
                  <details>
                    <summary style={{ fontSize: 12, cursor: "pointer", opacity: 0.8 }}>原始 OCR 文本</summary>
                    <pre style={preTxt}>{result.rawText}</pre>
                  </details>
                )}
                {result.cleanText && (
                  <details>
                    <summary style={{ fontSize: 12, cursor: "pointer", opacity: 0.8 }}>清洁后文本（{(result.textEdits ?? []).length} 处编辑）</summary>
                    <pre style={preTxt}>{result.cleanText}</pre>
                  </details>
                )}
                {result.normalizedText && (
                  <details open>
                    <summary style={{ fontSize: 12, cursor: "pointer", opacity: 0.8 }}>归一化文本（{(result.charEdits ?? []).length} 处编辑）</summary>
                    <pre style={preTxt}>{result.normalizedText}</pre>
                  </details>
                )}
                {result.doc && (
                  <details>
                    <summary style={{ fontSize: 12, cursor: "pointer", opacity: 0.8 }}>GujiDocument JSON</summary>
                    <pre style={preTxt}>{JSON.stringify(result.doc, null, 2)}</pre>
                  </details>
                )}
              </>
            )}

            {mode === "full" && tab === "assets" && (
              <>
                {(result.assets ?? []).length === 0
                  ? <div style={{ opacity: 0.6, fontSize: 12 }}>未检测到插画。</div>
                  : (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(120px,1fr))", gap: 8 }}>
                      {result.assets.map((a: any) => (
                        <figure key={a.id} style={{ margin: 0, background: "#241a13", padding: 6, borderRadius: 4 }}>
                          {a.bytesBase64 && (
                            <img src={`data:image/png;base64,${a.bytesBase64}`} alt={a.description}
                                 style={{ width: "100%", borderRadius: 2 }} />
                          )}
                          <figcaption style={{ fontSize: 10, marginTop: 4 }}>
                            {a.description}
                            {a.restored && <span style={{ color: "#5a8", marginLeft: 4 }}>[已重绘]</span>}
                          </figcaption>
                        </figure>
                      ))}
                    </div>
                  )
                }
              </>
            )}
          </>
        ) : (
          !busy && <div style={{ opacity: 0.5, fontSize: 13 }}>识别结果将显示在此处。</div>
        )}
      </div>
    </div>
  );
}

const lbl: React.CSSProperties = { display: "block", fontSize: 12, marginTop: 12, opacity: 0.85 };
const ip: React.CSSProperties = {
  width: "100%", background: "#0f0a07", color: "#f5ecd9",
  border: "1px solid #5e4a3a", padding: "4px 6px", marginTop: 4,
};
const btn: React.CSSProperties = {
  background: "#6b3a1a", color: "#fff", border: "none",
  padding: "8px 14px", cursor: "pointer", borderRadius: 2, fontSize: 12, marginTop: 12,
};
const preTxt: React.CSSProperties = {
  fontSize: 11, background: "#0f0a07", padding: 8, overflow: "auto",
  maxHeight: 240, whiteSpace: "pre-wrap", wordBreak: "break-all",
};
