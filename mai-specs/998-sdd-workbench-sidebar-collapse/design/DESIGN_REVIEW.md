# 设计评审报告：SDD 工作台左侧栏可折叠

> Feature：998-sdd-workbench-sidebar-collapse | Profile：simple | 被评审文档：[TECH_DESIGN.md](TECH_DESIGN.md) | 代码基线：`77f744709a`

## 总体结论：**有条件通过（可进入实现，实施时一并落实 2 项 P1 与 2 项 P2 修正）**

### 评审依据

- 方案紧扣 MVP 范围：仅改动 `packages/experimental/client-ui-sdd-workbench` 单包 5 个文件，零新 Host 契约、零新远程接口、零新依赖库，复用现有 `selectedDir → activeFeature → selectedDoc → readFeatureDocument` 状态流与竞态保护。
- 复用方向正确：使用 `@deepseek-ai/dsh-client-ui-primitives/client` 的 `IconPanelLeftOutlineRegular` 与 `Tooltip`（`side="right"`、`portal`），以及 `ui-theme` 的 `--dsw-specific-sidebar-fill`（与 `packages/client/ui-sidebar/src/client/SidebarRoot.module.css` 同源），满足“现代干净简洁 + 沿用 DSH 左侧栏配色”的目标。
- 两项待决取舍已获用户明确确认：
  1. 折叠态数据源采用 `allFeatures`（已确认）
  2. 折叠状态暂不持久化到 `localStorage`，使用组件内 `useState(false)`（已确认）

## 关键发现与改进要求

### P1-1：样式迁移需同步清掉残留字面量色值与 `999px` 圆角配对，避免触发 `ui-theme` 静态门禁

- **证据**：现有 `packages/experimental/client-ui-sdd-workbench/src/client/SddWorkbenchPanel.module.css` 第 169–177、223–227 行含 `#16a34a`、`#dc2626` 及 `rgba(22, 163, 74, ...)` 硬编码色值；第 96、215 行使用 `border-radius: 999px` 未配对 `corner-shape: round`。`docs/web-styling.md` 规定 feature 样式表禁止字面量色值，且全圆/胶囊圆角须配对 `corner-shape: round`。
- **触发条件与影响**：在实施任务 T3 修改 `SddWorkbenchPanel.module.css` 后，运行仓库 `ui-theme` 样式门禁或暗色主题点验时，残留字面量色值与胶囊圆角可能触发静态检查失败或暗色对比度不佳。
- **可执行动作**：实施 T3 时，将 `.badgePass` / `.stageChipDone` 迁移至 `--dsw-alias-state-success-primary` / `--dsw-alias-code-diff-added`，将 `.badgeFail` 迁移至 `--dsw-alias-state-error-primary` / `--dsw-alias-code-diff-deleted`；所有 `border-radius: 999px` 补充 `corner-shape: round`；清理多余回退字面量并运行样式门禁确认通过。

### P1-2：引入 `Tooltip` 后须在 `panel.client.spec.tsx` 验证 jsdom 环境的 `ResizeObserver` 兼容性

- **证据**：`packages/client/ui-primitives/src/client/Tooltip.tsx` 依赖 `ResizeObserver` 计算气泡位置与视口边界，而 `packages/experimental/client-ui-sdd-workbench/tests/panel.client.spec.tsx` 运行在 `// @vitest-environment jsdom` 下，当前测试文件未声明 `ResizeObserver` mock/polyfill。
- **触发条件与影响**：若 jsdom 缺少 `ResizeObserver`，在单测中触发 hover/focus 打开 `Tooltip` 时可能抛出 `ReferenceError` 或无法断言气泡内容。
- **可执行动作**：实施 T4 时，确认 `panel.client.spec.tsx` 触发 hover/focus 的 `Tooltip` 用例在 vitest 下正常通过；如 jsdom 未提供 `ResizeObserver`，在测试文件内补充最小 stub，同时在 `pnpm dsh web` 真机浏览器中验证 `Tooltip` 的实际定位与无裁剪表现。

### P2-1：折叠态编号列表的 ARIA 语义修正

- **证据**：`TECH_DESIGN.md` 代码示意中使用 `<div className={css.compactList} role="list">` 直接包裹 `<Tooltip><button ...>`，缺少 `role="listitem"` 子节点。
- **可执行动作**：实施 T2 时改用 `<nav className={css.compactList} aria-label={t('panel.title')}>`（或补齐 `role="listitem"` 容器），语义更简洁且符合 WAI-ARIA 规范。

### P2-2：展开态列表头部去掉无标签的裸数字 `listHeaderCount`

- **证据**：`TECH_DESIGN.md` 代码示意在展开态顶部左侧放了一个裸数字 `{filteredFeatures.length}`（无文案说明），需求本身只要求“加一个干净简洁的隐藏按钮”。
- **可执行动作**：实施 T2 时可删去 `listHeaderCount`，展开态头部仅保留右对齐的简洁折叠图标按钮（与搜索框同行或紧凑置顶），减少视觉噪音。

## 范围边界与减法核对

- **本次必须落实**：P1-1（`--dsw-*` 全量替换含状态色与 `corner-shape: round`）、P1-2（jsdom 单测验证 `Tooltip` + `pnpm dsh web` 浅/深色真机点验）、`allFeatures` 折叠态数据源、`useState(false)` 非持久化折叠状态。
- **保持延后**：`localStorage` 持久化、拖拽调宽、快捷键绑定（均无当前触发证据）。
- **测试缺口说明**：无需单独新增 `test/TEST_PLAN.md`，在 `tests/panel.client.spec.tsx` 补齐折叠/展开、编号渲染、点击联动右侧与 hover 标题验证，再配合 `pnpm dsh web` 浅/深色主题人工点验即可覆盖全部 AC。
