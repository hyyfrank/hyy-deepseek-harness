# 技术方案：SDD 工作台左侧栏可折叠

> Feature：998-sdd-workbench-sidebar-collapse | Profile：simple | 状态：已同步最新实现（待验收） | 代码基线：`77f744709a`（含当前工作区实现）
> 需求来源：[BRIEF.md](../BRIEF.md) 与用户需求及交互优化说明（无独立 PRD） | 模板来源：`.agents/skills/my-create-design/assets/templates/TECH_DESIGN.simple.tmpl.md`

[返回需求简报](../BRIEF.md)

> 路径说明：`BRIEF.md` 中“涉及子系统”登记为 `packages/experimental/sdd-workbench`，实际仓库中的包路径为 `packages/experimental/client-ui-sdd-workbench`。本方案以真实代码路径为准。

## 需求依据与验收

本 Feature 采用 `simple` 档位且无独立 PRD，需求依据来自 [BRIEF.md](../BRIEF.md) 与用户在本会话中确认的最终交互要求，验收条件（AC）以此处为唯一维护位置：

- **目标**：在 SDD Workbench 左侧 Feature 列表栏提供现代、干净、简洁的折叠/展开切换能力，折叠后释放主内容区阅读视野，同时保留按状态筛选与按编号快速切换 Feature 的能力，并使配色完全对齐 DSH 主侧边栏的主题体系。
- **范围**：仅修改 `packages/experimental/client-ui-sdd-workbench` 客户端组件、样式、国际化文案、包依赖声明与组件单元测试；不修改 Host 逻辑、`ui-sidebar`、`ui-theme` 或其他插件。
- **不做范围**：不增加拖拽调宽、不修改外层 DSH 主导航侧边栏行为、不引入跨会话持久化存储（保持组件内状态，见“关键决定”）。

### 验收条件（AC）

| 编号 | 验收条件 |
|---|---|
| AC-01 | **同行折叠/展开切换**：展开态下搜索框与折叠图标按钮（复用 `IconPanelLeftOutlineRegular`）位于同一行，按钮在搜索框右侧；点击可在“展开态（280px）”与“折叠态（56px 紧凑编号轨）”间切换；按钮具备 `aria-expanded`、`aria-label` 与本地化 `Tooltip` 提示。 |
| AC-02 | **折叠态编号轨与状态筛选**：折叠后隐藏搜索框、筛选芯片行与卡片详情，顶部居中保留展开图标按钮，其正下方提供第二个状态筛选图标按钮（复用 `IconSlidersTwoOutlineRegular`），点击在右侧滑出 `Menu`（`全部 / 规划中 / 进行中 / 已完成`），选择后实时过滤下方等宽数字编号列表（如 `999`、`998`），并与展开态筛选双向同步；非 `all` 筛选时按钮保持激活态，展开时自动关闭弹出菜单。 |
| AC-03 | **Hover / Focus 显示完整标题**：鼠标悬停或键盘聚焦在折叠态的任意编号项上时，通过 DSH 共享 `Tooltip`（右侧弹出、Portal 渲染不被滚动容器裁剪）显示该 Feature 的完整 `title`。 |
| AC-04 | **点击编号联动右侧**：折叠态点击任意编号项时，立即更新选中状态并驱动右侧详情区（标题、元信息、阶段进度、文档 Tab 与 Markdown 内容）同步切换。 |
| AC-05 | **沿用 DSH 左侧栏主题配色**：左侧栏背景（展开态与折叠态）使用 `var(--dsw-specific-sidebar-fill)`，整体配色迁移至 `ui-theme` 的 `--dsw-*` 语义 token（文本、悬停、选中、状态色、0.5px 分隔线、圆角与滚动条），在浅色/深色主题下与 DSH 左侧栏视觉一致，不再残留未定义的 `--dsh-color-*` 变量或硬编码色值。 |
| AC-06 | **无障碍与触屏安全**：`:hover` 规则包裹在 `@media (hover: hover)` 中，全圆胶囊配对 `corner-shape: round`，新增/调整字重 `≤ 500`，键盘可完成折叠切换、筛选菜单与编号切换，且不破坏现有搜索、筛选、文档切换与复制 Prompt 功能。 |

## 最小实现方案

### 1. 现有复用点与变更位置

- **复用 `SddWorkbenchPanel.tsx` 既有状态流**：继续由 `groupFilter` 统一驱动展开态筛选芯片与折叠态状态菜单，由 `selectedDir` → `activeFeature` → `selectedDoc` → `readFeatureDocument` 驱动右侧内容刷新，完整复用现有的 `AbortController` + `docSeqRef` 竞态保护，不新增任何远程调用或数据模型字段。
- **复用 `@deepseek-ai/dsh-client-ui-primitives/client`**：
  - `IconPanelLeftOutlineRegular`：与 `packages/client/ui-sidebar/src/client/HeaderLeadingControls.tsx` 使用同一侧栏切换图标。
  - `IconSlidersTwoOutlineRegular`：折叠态第二个状态筛选图标，极简线性风格与全站图标体系一致。
  - `Menu`：使用 `side="right"`、`portal`、`compact` 渲染右侧滑出的状态筛选菜单，自动满足 `ui-theme` 的 `menu-surfaces` 材质规范、键盘导航及点击外部/Escape 关闭行为。
  - `Tooltip`：替代原生 `title` 属性，提供右侧定位（`side="right"`）、`portal` 防裁剪与触屏防误触发；筛选菜单打开时自动禁用其锚点 `Tooltip` 防止重叠。
- **对齐 `packages/client/ui-sidebar/src/client/SidebarRoot.module.css` 主题与轨宽**：
  - 折叠轨宽采用 `56px`（内边距 `10px`，居中 `36px` 控件），与 DSH 主侧边栏折叠态的轨宽规格一致。
  - 左侧栏背景使用 `var(--dsw-specific-sidebar-fill)`，右侧详情区与顶栏使用 `var(--dsw-alias-bg-base)`。

### 2. 布局与交互结构

```mermaid
flowchart LR
  Toggle["折叠/展开按钮 (IconPanelLeftOutlineRegular)"] -->|"isListCollapsed = !prev"| Layout["css.body (grid-template-columns)"]
  Layout -->|"false: 280px 1fr"| Expanded["展开态: 搜索+折叠同行 + 分组筛选 + Feature 卡片列表"]
  Layout -->|"true: 56px 1fr"| Collapsed["折叠态: 展开按钮 + 状态筛选图标 + 编号按钮轨 (999, 998...)"]
  Collapsed -->|"点击筛选图标"| FilterMenu["Menu (side='right', portal) 选择 all/planned/inProgress/done"]
  FilterMenu -->|"setGroupFilter"| CompactList["compactFeatures 实时过滤编号轨（与展开态双向同步）"]
  CompactList -->|"hover / focus"| Tip["Tooltip (side='right', portal) 显示完整 title"]
  CompactList -->|"click"| Select["setSelectedDir(item.dirName)"]
  Expanded -->|"click"| Select
  Select --> Detail["右侧 detailPane 同步切换元信息与 Markdown 文档"]
```

### 3. 主题 Token 映射（替代原有非标准 `--dsh-color-*`）

| 视觉角色 | 旧写法（`SddWorkbenchPanel.module.css`） | 新写法（`ui-theme` 正式语义 Token） |
|---|---|---|
| 左侧栏背景（展开/折叠） | 未单独设置（跟随 `#ffffff`） | `var(--dsw-specific-sidebar-fill)` |
| 面板主背景 / 顶栏 / 右侧内容 | `var(--dsh-color-bg-primary, #ffffff)` | `var(--dsw-alias-bg-base)` |
| 主文字 / 次文字 / 弱文字 | `var(--dsh-color-text-primary/secondary)` | `var(--dsw-alias-label-primary)` / `var(--dsw-alias-label-secondary)` / `var(--dsw-alias-label-tertiary)` |
| 悬停背景 / 选中背景 | `var(--dsh-color-bg-secondary/hover)` | `var(--dsw-alias-interactive-bg-hover)` / `var(--dsw-alias-interactive-bg-active)` |
| 状态徽章（通过 / 失败） | `#16a34a` / `#dc2626` + `rgba(...)` | `var(--dsw-alias-state-success-primary)` + `var(--dsw-alias-code-diff-added)` / `var(--dsw-alias-state-error-primary)` + `var(--dsw-alias-code-diff-deleted)` |
| 分隔线与中性边框 | `1px solid var(--dsh-color-border-subtle, rgba(...))` | `0.5px solid var(--dsw-alias-border-l2)`（引用块左竖条用 `box-shadow: inset 3px 0 0 var(--dsw-alias-border-l3)`） |
| 圆角与强调色 | `6px` / `8px` / `#2563eb` | `var(--dsw-radius-sm)`、`999px + corner-shape: round` / `var(--dsw-alias-brand-primary)` |
| 左侧栏滚动条 | 浏览器默认 | `--dsh-scrollbar-thumb: var(--dsw-alias-scrollbar-bg-l2)` / `--dsh-scrollbar-thumb-hover: var(--dsw-alias-scrollbar-hover-l2)` |

## 供评审的代码设计（for review check）

> 以下骨架与实际落在 `packages/experimental/client-ui-sdd-workbench/` 的实现一致，聚焦核心状态、组件组合与样式规则。

### 1. 状态与左侧栏渲染（`src/client/SddWorkbenchPanel.tsx`）

```tsx
import {
  IconPanelLeftOutlineRegular,
  IconSlidersTwoOutlineRegular,
  Menu,
  Tooltip,
  type MenuItem,
} from '@deepseek-ai/dsh-client-ui-primitives/client'

const [isListCollapsed, setIsListCollapsed] = useState(false)
const [filterMenuOpen, setFilterMenuOpen] = useState(false)

// 折叠态仅按显式可见的 groupFilter 过滤，不受隐藏的搜索词影响
const compactFeatures = useMemo(
  () => (groupFilter === 'all' ? allFeatures : allFeatures.filter(item => item.group === groupFilter)),
  [allFeatures, groupFilter],
)

const filterMenuItems = useMemo<readonly MenuItem[]>(
  () => (['all', 'planned', 'inProgress', 'done'] as const).map(filter => ({
    id: filter,
    label: t(`filter.${filter}`),
  })),
  [t],
)

<div className={clsx(css.body, isListCollapsed && css.bodyCollapsed)}>
  <aside
    className={clsx(css.listPane, isListCollapsed && css.listPaneCollapsed)}
    aria-label={t('panel.title')}
    data-collapsed={isListCollapsed ? 'true' : 'false'}
  >
    <div className={css.listHeader}>
      {!isListCollapsed && (
        <input type="search" className={css.searchInput} value={query} onChange={...} />
      )}
      <Tooltip label={toggleLabel} side="right" portal delayMs={400}>
        <button
          type="button"
          className={css.collapseButton}
          aria-label={toggleLabel}
          aria-expanded={!isListCollapsed}
          onClick={() => {
            setIsListCollapsed((prev) => {
              if (prev) setFilterMenuOpen(false)
              return !prev
            })
          }}
        >
          <IconPanelLeftOutlineRegular size={16} />
        </button>
      </Tooltip>
    </div>

    {isListCollapsed ? (
      <>
        <div className={css.compactFilterRow}>
          <Menu
            open={filterMenuOpen}
            side="right"
            portal
            compact
            selectedId={groupFilter}
            items={filterMenuItems}
            onSelect={(id) => {
              if (id === 'all' || id === 'planned' || id === 'inProgress' || id === 'done') {
                setGroupFilter(id)
              }
              setFilterMenuOpen(false)
            }}
            onClose={() => setFilterMenuOpen(false)}
            anchor={(
              <Tooltip label={t('filter.label')} side="right" portal delayMs={400} disabled={filterMenuOpen}>
                <button
                  type="button"
                  className={clsx(css.collapseButton, groupFilter !== 'all' && css.filterIconButtonActive)}
                  aria-label={t('filter.label')}
                  aria-haspopup="menu"
                  aria-expanded={filterMenuOpen}
                  onClick={() => setFilterMenuOpen(prev => !prev)}
                >
                  <IconSlidersTwoOutlineRegular size={16} />
                </button>
              </Tooltip>
            )}
          />
        </div>

        <nav className={css.compactList} aria-label={t('panel.title')}>
          {compactFeatures.map((item) => {
            const isActive = activeFeature?.dirName === item.dirName
            return (
              <Tooltip key={item.dirName} label={item.title} side="right" portal delayMs={150}>
                <button
                  type="button"
                  className={clsx(css.compactIdButton, isActive && css.compactIdButtonActive)}
                  aria-label={`${item.id} ${item.title}`}
                  aria-pressed={isActive}
                  onClick={() => setSelectedDir(item.dirName)}
                >
                  {item.id}
                </button>
              </Tooltip>
            )
          })}
        </nav>
      </>
    ) : (
      <>{/* 既有分组筛选芯片与 Feature 卡片列表 */}</>
    )}
  </aside>
</div>
```

### 2. 本地化文案与包依赖（`src/client/locales.ts`、`package.json`）

- `locales.ts` 新增：`action.collapseSidebar`、`action.expandSidebar`、`filter.label`（中英文齐全）。
- `package.json` 的 `devDependencies` 新增 `"@deepseek-ai/dsh-client-ui-primitives": "workspace:*"`。

## 实施任务与验证

| 任务 | 变更文件（新增/修改/删除） | 关联 AC | 依赖 | 完成条件与验证 |
|---|---|---|---|---|
| T1：补充依赖与文案 | 修改 `packages/experimental/client-ui-sdd-workbench/package.json`、`src/client/locales.ts` | AC-01, AC-02, AC-06 | 无 | 依赖声明与中英文键完整；`tsc --noEmit` 通过 |
| T2：实现折叠切换、状态筛选菜单与编号轨 | 修改 `packages/experimental/client-ui-sdd-workbench/src/client/SddWorkbenchPanel.tsx` | AC-01 ~ AC-04 | T1 | 搜索与折叠同行、折叠态状态筛选 `Menu`、编号 `Tooltip` 与点击联动右侧正常 |
| T3：迁移 DSH 主题配色与折叠样式 | 修改 `packages/experimental/client-ui-sdd-workbench/src/client/SddWorkbenchPanel.module.css` | AC-05, AC-06 | T2 | 左侧栏采用 `--dsw-specific-sidebar-fill`，通过 `ui-theme` `elevation-styles` / `color-tokens` / `menu-surfaces` 门禁 |
| T4：补充单元测试与业务测试计划 | 修改 `packages/experimental/client-ui-sdd-workbench/tests/panel.client.spec.tsx`，新增 `test/TEST_PLAN.md` | AC-01 ~ AC-06 | T2, T3 | 单元测试与 `tsdown` 打包全绿；按 `TEST_PLAN.md` 完成 `pnpm dsh web` 浅/深色实机点验 |

## 关键决定与未决问题

1. **折叠态列表按显式可见的 `groupFilter` 过滤，不受隐藏搜索词影响**
   - **理由**：折叠态隐藏了搜索框，但提供了显式的状态筛选图标与右侧菜单，因此用 `compactFeatures`（`allFeatures` 按 `groupFilter` 过滤）既支持按状态快速筛选且与展开态双向同步，又避免展开态残留的隐藏搜索词造成编号莫名消失；当某个状态筛选结果为空时，筛选图标仍在原位可一键切回 `All`。
2. **折叠状态暂不持久化到 `localStorage`**
   - **理由**：MVP 保持纯组件内状态（默认展开），零存储耦合；若后续高频使用反馈需要跨刷新记忆，再轻量接入 `localStorage`。
