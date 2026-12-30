# 代码评审报告：SDD 工作台左侧栏可折叠

> Feature：998-sdd-workbench-sidebar-collapse | Profile：simple | 比较基线：`HEAD 77f744709a`（未暂存工作区变更 + 规格文档；第 2 轮复评，含折叠态状态筛选菜单）
> 需求与设计依据：[TECH_DESIGN.md](../design/TECH_DESIGN.md)、[DESIGN_REVIEW.md](../design/DESIGN_REVIEW.md) 与用户追加的折叠态筛选菜单需求

## 1. 总体结论：**有条件合并（无 P0/P1 代码缺陷，完成 2 项提交前环境/视觉确认即可合并）**

第 2 轮复评覆盖新增的折叠态状态筛选图标与右侧弹出菜单（`Menu` + `IconSlidersTwoOutlineRegular`）。实现严格复用 DSH `ui-primitives` 共享组件与 `ui-theme` 语义 Token，通过 `menu-surfaces`、`elevation-styles`、`color-tokens` 全部样式门禁及 40 项单元测试，`tsc --noEmit` 与 `tsdown` 打包均通过。

成立条件（合并/推送前）：
1. 在正常开发环境中执行一次 `pnpm install` 同步 `pnpm-lock.yaml`。
2. 在 `pnpm dsh web` 中完成浅色/深色主题实机视觉点验（确认左侧底色、搜索框与折叠按钮同行对齐、折叠态第二个筛选图标右侧弹出菜单与编号过滤联动、以及编号 hover `Tooltip` 定位）。

## 2. 审查范围与证据

### 2.1 受审代码文件与最新内容指纹（SHA-256 前 12 位）

| 文件 | 变更类型 | 内容指纹 |
|---|---|---|
| `packages/experimental/client-ui-sdd-workbench/package.json` | 修改 | `55bca48bb5d7` |
| `packages/experimental/client-ui-sdd-workbench/src/client/locales.ts` | 修改 | `6a769fda90b7` |
| `packages/experimental/client-ui-sdd-workbench/src/client/SddWorkbenchPanel.tsx` | 修改 | `6edddcde9856` |
| `packages/experimental/client-ui-sdd-workbench/src/client/SddWorkbenchPanel.module.css` | 修改 | `8feb51320834` |
| `packages/experimental/client-ui-sdd-workbench/tests/panel.client.spec.tsx` | 修改 | `b287933013fd` |

### 2.2 验收条件与新增交互覆盖核对

| 验收项 | 实现位置 | 验证证据 | 状态 |
|---|---|---|---|
| AC-01 折叠/展开切换（展开态与搜索框同行右对齐） | `SddWorkbenchPanel.tsx:298-323` | `panel.client.spec.tsx:274-288`（`aria-expanded`、`data-collapsed`、展开关闭筛选菜单并恢复搜索框） | 已通过单测 |
| AC-02 折叠态仅显示编号 | `SddWorkbenchPanel.tsx:359-381`、`SddWorkbenchPanel.module.css:146-175` | `panel.client.spec.tsx:290-296`（展示编号 `999`/`998` 与 `aria-pressed`） | 已通过单测 |
| AC-03 Hover / Focus 显示完整标题 | `SddWorkbenchPanel.tsx:363-369`（`Tooltip side="right" portal delayMs={150}`） | `panel.client.spec.tsx:299-302`（focus 断言完整标题）；鼠标悬停与视口位置待实机点验 | 单测已过，实机待验 |
| AC-04 点击编号联动右侧 | `SddWorkbenchPanel.tsx:375`（复用 `setSelectedDir(item.dirName)` 与 `AbortController`） | `panel.client.spec.tsx:305-310`（点击 `998` 后右侧渲染 `Brief 998 content`） | 已通过单测 |
| AC-05 沿用 DSH 左侧栏主题配色 | `SddWorkbenchPanel.module.css:89-99`（`--dsw-specific-sidebar-fill` 及全套 `--dsw-*`） | `elevation-styles.client.spec.ts`（14/14）、`color-tokens.client.spec.ts`（4/4） | 静态门禁已过，浅/深色实机待验 |
| AC-06 无障碍与触屏安全 | `@media (hover: hover)`、字重 `≤ 500`、`<nav>` 语义、`corner-shape: round`、菜单打开时禁用锚点 `Tooltip` | `panel.client.spec.tsx`（8/8）、`menu-surfaces.client.spec.ts`（5/5） | 已通过 |
| 追加交互：折叠态状态筛选图标与右侧菜单 | `SddWorkbenchPanel.tsx:327-357`（`Menu side="right" portal compact` + `IconSlidersTwoOutlineRegular` + 共享 `groupFilter`） | `panel.client.spec.tsx:312-325`（切换 `In progress` 过滤仅留 `998`，切回 `All` 恢复全部） | 已通过单测，实机待验 |

### 2.3 已执行检查记录（第 2 轮最新）

- `./node_modules/.bin/tsc -p packages/experimental/client-ui-sdd-workbench/tsconfig.json --noEmit`：退出码 `0`
- `./node_modules/.bin/vitest run packages/experimental/client-ui-sdd-workbench/tests/ packages/client/ui-theme/tests/elevation-styles.client.spec.ts packages/client/ui-theme/tests/color-tokens.client.spec.ts packages/client/ui-theme/tests/menu-surfaces.client.spec.ts`：退出码 `0`（5 文件 / 40 用例全通过）
- `(cd packages/experimental/client-ui-sdd-workbench && ../../../node_modules/.bin/tsdown)`：退出码 `0`（产物构建成功，`ui-primitives` 正确外置）
- `git diff --check`：退出码 `0`

## 3. 关键发现

本次未发现 **P0（阻断）** 或 **P1（重要）** 代码缺陷。以下为非阻断 **P2** 提醒：

### P2-1：新增 `devDependencies` 需在推送前同步 `pnpm-lock.yaml`

- **位置**：`packages/experimental/client-ui-sdd-workbench/package.json:61`
- **影响**：CI `--frozen-lockfile` 需要 `pnpm-lock.yaml` 包含 `@deepseek-ai/dsh-client-ui-primitives`。
- **最小修复**：推送前在本地运行一次 `pnpm install`。

### P2-2：`mai-specs/_design/review-base.css` 触发全仓 `verify-css-selectors`

- **位置**：`mai-specs/_design/review-base.css:39` 与 `:405`
- **影响**：如将 `mai-specs/_design/` 一并提交，全仓 CSS 选择器门禁会报 2 条通用 `*` 选择器告警。
- **最小修复**：不提交 `mai-specs/_design/`，或按门禁说明在两处上方补充 `/* css-selector-gate: ... */`。

### P2-3：规格文档与最新实现存在小幅偏差（折叠态新增状态筛选菜单）

- **位置**：[TECH_DESIGN.md](../design/TECH_DESIGN.md)（原方案记录折叠态无筛选控件、始终展示 `allFeatures`）
- **影响**：非代码缺陷，但若后续继续迭代该 Feature，文档与实现不一致可能误导后续阅读者。
- **最小修复**：如需保持规格与代码完全同步，可运行 `/my-create-design 998-sdd-workbench-sidebar-collapse` 增量刷新 `TECH_DESIGN.md` 与 `TECH_DESIGN.html`。

## 4. 待验证事项

1. **实机浅色/深色主题点验（未执行）**：在 `pnpm dsh web` 中验证左侧栏底色、同行搜索与折叠按钮对齐、折叠态状态筛选菜单右侧滑出及过滤联动、编号 hover `Tooltip` 定位。
2. **Lockfile 同步（未执行）**：推送前执行 `pnpm install` 同步 `pnpm-lock.yaml`。
