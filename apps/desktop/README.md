# @guji/desktop — Tauri 桌面壳

把 `@guji/web` 的 Next.js 应用打包为本机桌面应用，复用同一个排版内核。

## 依赖

- Node.js 22+ 与 pnpm
- Rust 工具链（`rustup` + 默认 stable toolchain）
- Windows 上需要 WebView2 Runtime（Windows 11 内置）

## 构建

```bash
pnpm install
pnpm --filter @guji/web build           # 先构建 Web 静态产物
pnpm --filter @guji/desktop tauri build # 再生成桌面安装包
```

构建产物位于 `src-tauri/target/release/bundle/`。

## 开发模式

```bash
pnpm --filter @guji/web dev   # 第一终端：启动 Next.js dev server
pnpm --filter @guji/desktop dev  # 第二终端：打开桌面窗口
```