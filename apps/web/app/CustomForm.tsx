"use client";
import { useState } from "react";

export default function CustomForm() {
  const [text, setText] = useState(
    "卷一·夏本紀第二\n\n夏禹，名曰文命。禹之父曰鯀，鯀之父曰帝顓頊，顓頊之父曰昌意，昌意之父曰黃帝。"
  );
  const [skill, setSkill] = useState("song-jingzhushu");
  const [engine, setEngine] = useState<"legacy" | "markup">("markup");
  const [pending, setPending] = useState(false);
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={10}
        style={{
          width: "100%",
          background: "#1f1812",
          color: "#f5ecd9",
          border: "1px solid #5e4a3a",
          padding: 12,
          fontFamily: "inherit",
          fontSize: 14,
          lineHeight: 1.8,
        }}
      />
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <label>
          Skill：
          <select value={skill} onChange={(e) => setSkill(e.target.value)} style={selStyle}>
            <option value="song-jingzhushu">宋本经注疏（八行十六字）</option>
            <option value="paiyin-shupai">现代排印竖排</option>
            <option value="paiyin-hengpai">现代排印横排</option>
            <option value="daozang-baiwen">道藏白文</option>
            <option value="daozang-jiazhu">道藏夹注</option>
            <option value="ming-keben">明刻本（九行二十字）</option>
            <option value="dazhengzang">大正藏</option>
          </select>
        </label>
        <label>
          引擎：
          <select value={engine} onChange={(e) => setEngine(e.target.value as any)} style={selStyle}>
            <option value="markup">MarkupAgent（纯文本→IR）</option>
            <option value="legacy">EasyPage 标记解析</option>
          </select>
        </label>
        <button
          onClick={() => {
            setPending(true);
            const params = new URLSearchParams({ skill, engine });
            sessionStorage.setItem("guji-input", text);
            location.href = `/read?${params.toString()}&custom=1`;
          }}
          disabled={pending}
          style={btnStyle}
        >
          排版预览
        </button>
      </div>
    </div>
  );
}

const selStyle: React.CSSProperties = {
  marginLeft: 6,
  background: "#1f1812",
  color: "#f5ecd9",
  border: "1px solid #5e4a3a",
  padding: "4px 8px",
};

const btnStyle: React.CSSProperties = {
  background: "#f6cf73",
  color: "#2b221b",
  border: "none",
  padding: "8px 20px",
  cursor: "pointer",
  borderRadius: 2,
  fontWeight: 500,
};