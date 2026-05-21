"use client";
import { useEffect, useState, useTransition } from "react";

const SKILL_OPTIONS: { id: string; label: string }[] = [
  { id: "song-jingzhushu", label: "宋本经注疏（八行十六字）" },
  { id: "paiyin-shupai", label: "现代排印竖排（中华书局风）" },
  { id: "paiyin-hengpai", label: "现代排印横排（HP）" },
  { id: "daozang-baiwen", label: "道藏白文" },
  { id: "daozang-jiazhu", label: "道藏夹注" },
  { id: "ming-keben", label: "明刻本（九行二十字）" },
  { id: "dazhengzang", label: "大正藏（横排校勘）" },
  { id: "wuyingdian", label: "武英殿本（清廷殿本）" },
  { id: "sibu-congkan", label: "四部丛刊本（影印宋元）" },
  { id: "jiaye-tang", label: "嘉业堂本（民国精钞）" },
  { id: "yongle-dadian", label: "永乐大典本（明内府大字）" },
];

export function ReaderShell(props: {
  label: string;
  skillId: string;
  engine: "legacy" | "markup";
  initialSrc: string;
}) {
  const [src, setSrc] = useState(props.initialSrc);
  const [skillId, setSkillId] = useState(props.skillId);
  const [engine, setEngine] = useState(props.engine);
  const [customSkill, setCustomSkill] = useState<any | null>(null);
  const [removePunctuation, setRemovePunctuation] = useState(false);
  const [hideNotes, setHideNotes] = useState(false);
  const [enableCircling, setEnableCircling] = useState(true);
  const [html, setHtml] = useState<string>("");
  const [meta, setMeta] = useState<{ pages: number; warnings: number } | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("custom") === "1") {
      const t = sessionStorage.getItem("guji-input") ?? "";
      if (t) setSrc(t);
    }
    // Pick up a user-authored skill if the customize/recognize pages stashed one
    const cs = sessionStorage.getItem("guji-custom-skill");
    if (cs) {
      try { setCustomSkill(JSON.parse(cs)); } catch {}
    }
  }, []);

  useEffect(() => {
    if (!src) return;
    start(async () => {
      const r = await fetch("/api/render", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          text: src,
          skillId,
          engine,
          customSkill,
          toggles: { removePunctuation, hideNotes, enableCircling },
        }),
      });
      const data = await r.json();
      setHtml(data.html ?? "");
      setMeta({ pages: data.pages ?? 0, warnings: data.warnings ?? 0 });
    });
  }, [src, skillId, engine, customSkill, removePunctuation, hideNotes, enableCircling]);

  return (
    <div style={{ display: "grid", gridTemplateColumns: "300px 1fr", minHeight: "100vh" }}>
      <aside style={{ background: "#1f1812", borderRight: "1px solid #5e4a3a", padding: 16, overflow: "auto" }}>
        <a href="/" style={{ color: "#f6cf73", fontSize: 12, textDecoration: "none" }}>
          ← 返回首页
        </a>
        <h2 style={{ fontSize: 14, marginTop: 16, opacity: 0.7 }}>当前文档</h2>
        <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 16 }}>{props.label}</div>

        <label style={{ display: "block", fontSize: 12, opacity: 0.7, marginTop: 12 }}>
          版式 Skill
          <select
            value={customSkill ? "__custom" : skillId}
            onChange={(e) => {
              const v = e.target.value;
              if (v === "__custom") return;
              setCustomSkill(null);
              sessionStorage.removeItem("guji-custom-skill");
              setSkillId(v);
            }}
            style={selStyle}
          >
            {customSkill && <option value="__custom">— 自定义版式 ({customSkill.name}) —</option>}
            <optgroup label="经典刻本">
              {SKILL_OPTIONS.filter((s) => /song|wuyingdian|sibu|jiaye|yongle|ming|daozang/.test(s.id)).map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </optgroup>
            <optgroup label="现代排印 / 校勘">
              {SKILL_OPTIONS.filter((s) => /paiyin|dazhengzang/.test(s.id)).map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </optgroup>
          </select>
        </label>

        <div style={{ marginTop: 12, display: "flex", gap: 8 }}>
          <a href="/customize" style={btnLink}>自定义版式 →</a>
          <a href="/recognize" style={btnLink}>书影识别 →</a>
        </div>

        <h2 style={{ fontSize: 13, marginTop: 20, opacity: 0.7 }}>排版选项</h2>
        <label style={chkLabel}>
          <input type="checkbox" checked={removePunctuation} onChange={(e) => setRemovePunctuation(e.target.checked)} />
          <span>无标点排版（古籍原貌）</span>
        </label>
        <label style={chkLabel}>
          <input type="checkbox" checked={hideNotes} onChange={(e) => setHideNotes(e.target.checked)} />
          <span>隐藏双行夹注</span>
        </label>
        <label style={chkLabel}>
          <input type="checkbox" checked={enableCircling} onChange={(e) => setEnableCircling(e.target.checked)} />
          <span>启用古籍圈点</span>
        </label>

        <label style={{ display: "block", fontSize: 12, opacity: 0.7, marginTop: 16 }}>
          解析引擎
          <select value={engine} onChange={(e) => setEngine(e.target.value as any)} style={selStyle}>
            <option value="legacy">EasyPage 标记</option>
            <option value="markup">MarkupAgent 自动标注</option>
          </select>
        </label>

        {meta && (
          <div style={{ marginTop: 16, fontSize: 12, opacity: 0.6 }}>
            <div>共 {meta.pages} 页</div>
            {meta.warnings > 0 && <div>{meta.warnings} 个未识别标记</div>}
            {pending && <div>正在排版……</div>}
          </div>
        )}

        <h2 style={{ fontSize: 13, marginTop: 24, opacity: 0.7 }}>源文本</h2>
        <textarea
          value={src}
          onChange={(e) => setSrc(e.target.value)}
          rows={12}
          style={{
            width: "100%",
            background: "#0f0a07",
            color: "#f5ecd9",
            border: "1px solid #5e4a3a",
            padding: 8,
            fontSize: 11,
            fontFamily: "inherit",
            marginTop: 6,
          }}
        />
      </aside>
      <section style={{ background: "#3b3027", padding: "24px 0", overflow: "auto" }}>
        {pending && <div style={{ textAlign: "center", opacity: 0.6 }}>正在排版……</div>}
        <div dangerouslySetInnerHTML={{ __html: html }} />
      </section>
    </div>
  );
}

const selStyle: React.CSSProperties = {
  display: "block", width: "100%", background: "#0f0a07", color: "#f5ecd9",
  border: "1px solid #5e4a3a", padding: "4px 6px", marginTop: 4,
};
const chkLabel: React.CSSProperties = {
  display: "flex", alignItems: "center", gap: 6, fontSize: 12, opacity: 0.85, marginTop: 8, cursor: "pointer",
};
const btnLink: React.CSSProperties = {
  flex: 1, textAlign: "center", color: "#f6cf73", background: "#2a1f17",
  border: "1px solid #5e4a3a", padding: "6px 4px", fontSize: 11, textDecoration: "none", borderRadius: 2,
};