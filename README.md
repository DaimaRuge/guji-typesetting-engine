# Guji — 古籍排版渲染引擎

基于 **LLM + Agents + Skill** 架构的开源古籍排版渲染引擎。把原仓库 EasyPage（HP/SP/KB 三个 Windows 闭源 exe）的版式经验抽象成"古籍版式 Skill 库"，重写为开放的跨平台引擎。

## 现状（与计划对照）

| 里程碑 | 内容 | 状态 |
| --- | --- | --- |
| M1 | monorepo、IR Schema、`legacy-easypage` 解析器、史记示例端到端竖排 | ✅ |
| M2 | Skill SDK + 7 个内置 Skill（含双行夹注、缺字 gword、章节标题） | ✅ |
| M3 | Next.js Web 阅读器 MVP（目录、Canvas/SVG、Skill 切换、源↔渲染联动） | ✅ |
| M4 | MarkupAgent + LayoutAgent + ReadingAgent（AI SDK + Zod 约束 + 规则回退） | ✅ |
| M5 | render-pdf（pdf-lib + 缺字占位）+ 史记 PDF 渲染 | ✅ |
| M6 | SkillAuthorAgent（书影/描述 → YAML）+ Tauri 桌面壳脚手架 | ✅ |
| M7 | 版式自定义 + 4 个版本模板 + GB/T 书影识别 + 无标点 + 古籍圈点 | ✅ |
| M8 | Provider/Settings 统一层 + LangGraph 视觉识别管线（OCR + 文字清洁/归一 + 插画补全） | ✅ |

## 仓库结构

```
guji/
├── packages/
│   ├── core/          # IR + Skill SDK + 排版内核 + EasyPage 兼容解析器
│   ├── skills/        # 11 个 YAML 版式 Skill（道藏白文/夹注、宋本经注疏、明刻本、大正藏、排印横竖排、武英殿本、四部丛刊、嘉业堂、永乐大典）
│   ├── render-html/   # 浏览器/服务端 SVG 渲染
│   ├── render-pdf/    # pdf-lib PDF 渲染
│   ├── providers/     # M8：LLM / Vision / OCR / ImageGen 统一适配器 + ~/.guji/settings.json
│   └── agents/        # M4 旧 Agents（保留向后兼容）+ M8 LangGraph 子图（nodes/ + graphs/）
├── apps/
│   ├── cli/           # 命令行：guji skills | render | annotate | author | ask | recognize | import-format-xml | config
│   ├── web/           # Next.js 15 阅读器
│   └── desktop/       # Tauri 2 桌面壳
└── (../EasyPage*42/   # 原 EasyPage .exe + .pra + 史记示例 — 用作回归测试)
```

## 快速开始

```bash
pnpm install
pnpm --filter @guji/cli start skills

# 用宋本经注疏版式渲染史记第二册（兼容旧 EasyPage .txt 标记）
pnpm --filter @guji/cli start render "../../../EasyPageSP42/排版實例SP/史記/史記第02冊.txt" \
  --skill song-jingzhushu --out ../../out/shiji-song.html

# 同样的源，输出 PDF（标准字体；若需要 CJK 字形请加 --font path/to/NotoSerifCJK.ttf）
pnpm --filter @guji/cli start render "../../../EasyPageSP42/排版實例SP/史記/史記第02冊.txt" \
  --skill paiyin-shupai --out ../../out/shiji.pdf

# 从一段描述自动起一个新版式
pnpm --filter @guji/cli start author --desc "明万历刻本，半叶九行二十字，单边框"

# 把符合 GB/T《汉文古籍版式描述规范》的 Format.xml 转成 Skill
pnpm --filter @guji/cli start import-format-xml ./Format.xml --out ../../out/imported.yaml

# 从一张/多张书影图片识别版式（需 LLM 视觉，未配置时退化为启发式+描述）
pnpm --filter @guji/cli start recognize --image ./leaf1.jpg --image ./leaf2.jpg --desc "宋本经注疏" --out ./out/from-image.yaml

# 启动 Web 阅读器（含 版式自定义 / 书影识别 页面）
pnpm --filter @guji/web dev
# http://localhost:3000           — 首页
# http://localhost:3000/customize — 版式自定义（实时预览 + 保存为我的 Skill）
# http://localhost:3000/recognize — 书影识别 / Format.xml 导入
# http://localhost:3000/read      — 阅读器（含 无标点 / 圈点 切换）
```

## 架构原则

```
[纯文本/书影]        [Agents 层]         [确定性核心]        [输出]
   raw      ─▶  MarkupAgent          ─▶   Document IR ─┐
   image    ─▶  SkillAuthorAgent     ─▶   Skill YAML  ─┼─▶ 排版内核 ─▶ HTML / SVG / PDF
   intent   ─▶  LayoutAgent          ─▶   Skill 选择  ─┘                  ▲
                                                                          │
   reader ─▶ ReadingAgent ───────────────────────────────────────────── 阅读时注释
```

- **IR (`packages/core/src/ir.ts`)** — JSON 文档树，覆盖 EasyPage 全部标记语义；每个节点带 `source: {line, col}` 便于双向高亮
- **Skill (`packages/core/src/skill.ts` + `packages/skills/src/catalog/*.yaml`)** — 一个 Skill = 一种古籍版式（页面尺寸、行格、字体、边框、句读、缺字策略），支持 `extends:` 继承
- **Engine (`packages/core/src/engine.ts`)** — 纯函数 `layout(doc, skill) → Page[]`；输出抽象图元（Glyph + Decoration），Web/PDF 渲染器共享
- **Agents (`packages/agents/`)** — 全部基于 Vercel AI SDK，使用 Zod schema 约束 LLM 输出；每个 Agent 都有规则回退路径，没有 LLM 也能跑

## 已内置的古籍版式 Skill

| ID | 用途 | 行/字 | 方向 |
| --- | --- | --- | --- |
| `daozang-baiwen` | 道藏白文（明本正统道藏） | 5×17 | 竖 |
| `daozang-jiazhu` | 道藏夹注（双行小注） | 6×15 | 竖 |
| `dazhengzang` | 大正新脩大藏经 | 1×29 | 横 |
| `song-jingzhushu` | 宋本经注疏 | 8×16 | 竖 |
| `ming-keben` | 明刻本（九行廿字） | 9×20 | 竖 |
| `paiyin-shupai` | 现代排印竖排（兼容 EasyPage SP） | 12×21 | 竖 |
| `paiyin-hengpai` | 现代排印横排（兼容 EasyPage HP） | 1×32 | 横 |
| `wuyingdian` | 武英殿本（清廷殿本） | 10×21 | 竖 |
| `sibu-congkan` | 四部丛刊本（影印宋元旧本） | 10×20 | 竖 |
| `jiaye-tang` | 嘉业堂本（民国精钞） | 9×21 | 竖 |
| `yongle-dadian` | 永乐大典本（明内府大字本，朱丝栏） | 8×14 | 竖 |

新增 Skill：
- 在 `packages/skills/src/catalog/` 增一份 YAML
- 或用 `guji author --desc "…"` 让 SkillAuthorAgent 自动起草
- 或用 `guji recognize --image …` 上传书影，让视觉 LLM 按 GB/T 规范填表生成
- 或用 `guji import-format-xml ./Format.xml` 直接导入符合规范的 XML
- Web 上也提供 `/customize`（实时调参）与 `/recognize`（书影上传）页面

## 排版选项（运行时切换）

Skill 现在带一个 `toggles` 字段，阅读器侧栏与 `/customize` 面板都暴露成开关，可不重新生成 Skill 就切换：

- **无标点排版**（`removePunctuation`）— 直接吃掉所有标点字，呈现古籍原貌
- **隐藏双行夹注**（`hideNotes`）— 暂时屏蔽 `note` / `side` 内容，便于先览正文
- **古籍圈点**（`enableCircling` + `circling.defaultStyle`）— 启用 IR 中 `t: "cp"` 节点，支持 `circle / dot / dot-large / dot-double / tick / triangle` 多种传统校点符号，渲染在主字右/左/上/下

## 书影 → 版式（GB/T 2023）

`packages/agents/src/format-spec.ts` 完整实现了 GB/T《汉文古籍版式描述规范》(2023-12-09) 中 `Format.xml` 与本系统 Skill 的对应关系：

| GB/T 字段 | Skill 字段 |
| --- | --- |
| `format@dpi`、`page_width`、`page_height` | `page.size`（自动 px→mm 换算） |
| `format@page_frame` (left,top,right,bottom px) | `page.margin`（自动 px→pt 换算） |
| `box_and_line.left_column_num + right_column_num` | `layout.columnsPerHalfLeaf` |
| `box_and_line.box_space` 非零 | `page.border.style = "double"` |
| `box_and_line.show_column_line` 含 1 | `layout.columnRules = true` |
| `fonts` 列表（最大→main、最小→note） | `fonts.main` / `fonts.note`（px→pt） |
| `para_styles.line_space + 最高 inner box` | 估算 `layout.charsPerColumn` |

原始信息无损保留在 `Skill.gbSpec` 字段中，便于回写校核。

## 验证

```bash
# 7 个 Skill 全部可解析
pnpm --filter @guji/cli start skills

# 三种 EasyPage 示例都能解析渲染
pnpm --filter @guji/cli start render "../../../EasyPageHP42/排版實例HP/史記/史記第02冊.txt" --skill paiyin-hengpai --out ../../out/hp.html
pnpm --filter @guji/cli start render "../../../EasyPageSP42/排版實例SP/史記/史記第02冊.txt" --skill paiyin-shupai --out ../../out/sp.html
```

当前已知未实现：表格、分栏 columns、图文绕排（FG0/FG1）、`.pra` 的完整字段映射、Playwright 视觉回归（占坑在 `tests/` 待补）。

## M8：系统设置 & 视觉识别管线

从 M8 起，所有 LLM / 视觉 / OCR / 图像生成的密钥与端点都集中在
`packages/providers` 维护，加载顺序为：环境变量 → `~/.guji/settings.json` →
显式入参。可通过下列任一方式配置：

```bash
# Web UI（推荐）
http://localhost:3000/settings        # 含「测试连接」按钮

# CLI
pnpm --filter @guji/cli start config show
pnpm --filter @guji/cli start config set llm.apiKey=sk-xxx
pnpm --filter @guji/cli start config set vision.provider=dashscope
pnpm --filter @guji/cli start config set vision.baseUrl=https://dashscope.aliyuncs.com/compatible-mode/v1
pnpm --filter @guji/cli start config set vision.model=qwen2.5-vl-72b-instruct
pnpm --filter @guji/cli start config test --section vision

# 环境变量（CI / 临时覆盖）
GUJI_LLM_API_KEY=...  GUJI_VISION_API_KEY=...  pnpm ...
```

支持的 Provider：

| 类型 | Provider | 说明 |
| --- | --- | --- |
| LLM | `openai-compat` | OpenAI/DeepSeek/Moonshot/Gemini-Compat/通义/智谱 等 |
| LLM | `anthropic` | Claude |
| Vision | `openai-compat` / `anthropic` / `dashscope` / `glm` / `gemini` | 同上，对应视觉模型 |
| OCR | `baidu` / `aliyun` / `azure-di` | 通用 / 古籍 OCR；`none` 关闭 |
| Image Gen | `openai-image` / `qwen-image-edit` / `flux` | 用于插画补全；`none` 关闭 |

### LangGraph 视觉识别管线（`runRecognizeGraph`）

```text
                                ┌──→ layout-vision ──┐
START ──┐                       │                    │
        ├─→ ocr ─────────────── ┼─→ text-cleaner ─→ char-normalizer ─┐
        │                       │                                    ├─→ markup-build ─→ END
        └─→ illust-detector ────┴─→ illust-restorer ─────────────────┘
```

- 任一节点失败/无 API Key 时，会发出 `fallback` 事件并继续后续节点，保证管线
  始终可以产出一个完整的 `{ skill, doc, assets, reports }` Bundle。
- 前端：`http://localhost:3000/recognize` 选择「完整管线」模式后，会以 NDJSON
  流式接收事件并在三个 Tab（版式 / 文献 / 插画）中渲染中间产物。
- 命令行：

  ```bash
  pnpm --filter @guji/cli start recognize \
       --image ./leaf.jpg --pipeline full --out-dir ./out/leaf1
  # 产物：skill.yaml / doc.json / assets/illust-*.png / report.md
  ```

更详细的节点 IO 与失败回退说明见 [`docs/pipeline.md`](./docs/pipeline.md)。