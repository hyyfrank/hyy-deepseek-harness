# 代码审查记录：999-sdd-workbench

> Feature：999-sdd-workbench | 审查范围：`packages/experimental/client-ui-sdd-workbench`、`packages/bundle/web-app/{package.json,cordis.patch.yml}`、`tsconfig.client.json` | 审查日期：2026-12-29 | 结论：**通过（自动化检查全绿）**

[返回需求简报](../BRIEF.md)

## 1. 契约与实现核对

| 检查项 | 结果 | 说明 |
| --- | --- | --- |
| 复刻/遵循 `sidebar.panellist` + `main` 注册规范 | 通过 | 使用 `ctx.slots.inject()`、`ctx.effect()` 注册与回收 |
| 严格复用 `workspaceFiles` Remote 与 `RemoteResult<T>` 解包 | 通过 | 已在 `src/client/index.ts` 中解包 `result.ok`，`workspace-file/not-found` 转为 `null`，其余错误抛出 |
| 路径安全校验（防目录穿越） | 通过 | `normalizeRelativeDocPath` 拒绝绝对路径、反斜杠、NUL、`.` / `..` 与非白名单路径 |
| 防 XSS 安全 Markdown 渲染 | 通过 | `MarkdownView.tsx` 纯 React 元素树渲染，零 `dangerouslySetInnerHTML`，单测验证 `<script>` 仅输出为文本 |
| 异步竞态保护 | 通过 | `scanSeqRef` / `docSeqRef` + `AbortController` 丢弃过期请求 |
| 国际化与主题兼容 | 通过 | `sddWorkbench` 命名空间含 `en` / `zh` 字典；CSS 全部使用 DSH 主题变量及安全回退 |
| 设计评审约束落实（R1/R2/R3） | 通过 | 全部已落实并经 `tsc -b` 校验 |

## 2. 自动化验证证据

- **类型检查**：`./node_modules/.bin/tsc -b packages/experimental/client-ui-sdd-workbench` → **通过（exit 0）**
- **单元与组件测试**：`./node_modules/.bin/vitest run packages/experimental/client-ui-sdd-workbench` → **2 files / 14 tests passed**
- **客户端与 Host 打包**：`tsdown`（`DSH_BUILD_FACE=client`）→ 生成 `lib/index.js`、`lib/client.js`、`lib/client.js.map`（**exit 0**）

## 3. 已知局限与后续项

1. **沙盒内依赖链接**：新增包后在无外网沙盒下跑 `pnpm install --offline` 会触发 purge 提示，已在本地为 `node_modules` 补齐精确软链以完成编译和测试；提交前建议在宿主机执行一次 `pnpm install` 以同步 `pnpm-lock.yaml`。
2. **人工浏览器点验**：需用户在终端重启 `pnpm dsh web` 后，人工验证左侧栏「SDD Workbench / SDD 工作台」入口切换、双栏视图与主题配色。
