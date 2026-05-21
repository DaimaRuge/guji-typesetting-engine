# Pipeline — 视觉识别管线节点说明

`runRecognizeGraph(input, options)` 把书影 → 版式 + 文献 + 插画的完整流程拆成
7 个节点，由 LangGraph StateGraph 调度。每个节点都遵循"先规则、再 LLM、最后
回退"的模式：缺 API Key、网络失败、Schema 验证失败时，都会发 `fallback` 事件，
管线继续往下走，最终一定能产出一个 `{ skill, doc, assets }` Bundle。

```text
                                ┌──→ layout-vision ──┐
START ──┐                       │                    │
        ├─→ ocr ─────────────── ┼─→ text-cleaner ─→ char-normalizer ─┐
        │                       │                                    ├─→ markup-build ─→ END
        └─→ illust-detector ────┴─→ illust-restorer ─────────────────┘
```

## 共享状态

所有节点都读写同一个 `RecognizeState`（`packages/agents/src/nodes/state.ts`）：

- `input`：原始输入（图片 base64、描述、可选 Format.xml、settings）
- `settings`：由 `resolveSettings()` 合并得到的全套 Provider 凭证
- `events`：按 `at` 时间戳合并去重的节点事件流，前端用来画进度条
- 各节点的产物字段（`formatSpec` / `skill` / `ocr` / `rawText` / `cleanText`
  / `normalizedText` / `illustrations` / `restoredAssets` / `doc`）

## 节点一览

| 节点 | 入参 | 出参 | 失败回退 |
| --- | --- | --- | --- |
| `layout-vision` | images / formatXml / description | `formatSpec`, `skill` | 无 vision Key → 启发式 Skill；含 Format.xml 走 GB/T 路径 |
| `ocr` | images, `skill.direction` | `ocr` (blocks), `rawText` | OCR 未配置 / 失败 → 空文本 |
| `text-cleaner` | `rawText`, ocr-confusables 表 | `cleanText`, `textEdits[]` | 无 LLM → 仅规则去噪 |
| `char-normalizer` | `cleanText`, yitizi 表 | `normalizedText`, `charEdits[]` | 无 LLM → 仅查表 |
| `illust-detector` | images, vision LLM | `illustrations[]` | 无 vision / 关闭 → 空数组 |
| `illust-restorer` | `illustrations[]`, imageGen | `restoredAssets[]` (含 PNG bytes) | 无 imageGen / 失败 → 原图直出 |
| `markup-build` | normalizedText, restoredAssets | `doc` (GujiDocument) | 始终成功；无文本时 doc.body=[] |

## 失败回退矩阵

- 没有任何 API Key：管线仍可跑完，产出 `skill = formatSpecToSkill(描述启发式)`，
  `doc.body = []`，`assets = []`，便于前端立即给出一份可阅读的版式预览。
- 只配置了 vision、没配 OCR：`ocr` 节点回退 → `text-cleaner` 与
  `char-normalizer` 也回退（无原文可清），但 `layout-vision` +
  `illust-detector` 仍正常工作。
- 配置了 OCR + LLM、没配 imageGen：插画检测正常，破损插画原样输出，
  `restored=false`。

## 事件流契约

每条事件：

```ts
{ node: string; status: "started" | "ok" | "fallback" | "error"; message?: string; at: number }
```

- 一个节点一定先发 `started`，再发 `ok` / `fallback` / `error` 之一。
- 节点内部多次 LLM 调用时可以多发 `ok`，但状态机以最后一次为准。
- 前端 / CLI 监听规则：按 `at` 排序，去重 `(at, node, status)` 三元组。

## 扩展

新增一个节点 = 在 `packages/agents/src/nodes/` 下加一个 `.ts`，输出
`Partial<RecognizeState>`，然后在 `graphs/recognize-graph.ts` 注册并连边。
StateGraph 的 channel reducer 已经被设置成"后写覆盖（除 events 走合并）"，所以
节点之间没有副作用耦合。

## 范围外（M9）

- 多页书叶批处理（自动拼合卷次、目录）
- 用户自有微调模型注册
- 离线 OCR / 视觉 fallback（用户已明确不要）