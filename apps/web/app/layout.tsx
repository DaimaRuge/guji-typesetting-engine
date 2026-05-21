import type { ReactNode } from "react";

export const metadata = {
  title: "古籍排版引擎 · Guji",
  description: "基于 LLM + Agents + Skill 的古籍排版渲染引擎",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh">
      <body
        style={{
          margin: 0,
          background: "#2b221b",
          color: "#f5ecd9",
          fontFamily: '"STSong","Noto Serif CJK SC","Source Han Serif SC",serif',
        }}
      >
        {children}
      </body>
    </html>
  );
}