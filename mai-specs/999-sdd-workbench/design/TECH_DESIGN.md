# SDD 工作台插件 技术方案

> Feature：999-sdd-workbench | 有效需求来源：[PRD](../spec/PRD.md) | Profile：standard | 模板：mai-specs/_templates/TECH_DESIGN.tmpl.md | 代码基线：当前工作分支 | 状态：待评审

[返回需求简报](../BRIEF.md)

## 需求依据与验收

本方案完全对应 [PRD](../spec/PRD.md) 中的 `FR-01` ~ `FR-07`、`BR-01` ~ `BR-05`、`NFR-01` ~ `NFR-04` 与 `AC-01` ~ `AC-07`。

## 1. 方案概述

### 1.1 设计目标和设计原则

- **零新 Host 攻击面**：复用 DSH 现有 `ctx.remote.workspaceFiles` Remote 服务完成目录列举和文本读取，天然继承 `workspaceFileScope` 鉴权、路径边界校验与远程主机（SSH / ExecHost）能力。
- **纯客户端包，最小侵入**：新建 `packages/experimental/client-ui-sdd-workbench`，不修改 `agent-loop`、`session` 或任何核心 Host 包，无需 Typert 代码生成。
- **安全渲染**：使用纯 React 元素树解析渲染常用 Markdown 语法，不使用 `dangerouslySetInnerHTML`，杜绝 XSS。
- **可测试、高内聚**：把解析/扫描/状态推导/安全校验抽离为纯函数模块，UI 层只负责组合与状态流转。

### 1.2 整体架构

```mermaid
flowchart LR
  subgraph Sidebar["ui-sidebar"]
    Entry["sidebar.panellist 入口"]
  end

  subgraph Plugin["packages/experimental/client-ui-sdd-workbench"]
    Panel["SddWorkbenchPanel.tsx"]
    State["useSddWorkbench.ts (异步加载 & 竞态保护)"]
    Parser["parser.ts (ROADMAP / 状态 / 验收摘要)"]
    Scanner["scanner.ts (目录扫描 & 路径校验)"]
    Markdown["MarkdownView.tsx (安全 React 渲染)"]
    Prompt["nextStage.ts (推断下一阶段 Prompt)"]
    Locales["locales.ts (zh / en)"]
  end

  subgraph Host["已有 Host Remote"]
    WF["ctx.remote.workspaceFiles"]
  end

  Entry -->|"selectPanel('sdd-workbench')"| Panel
  Panel --> State
  Panel --> Markdown
  Panel --> Prompt
  Panel --> Locales
  State --> Scanner
  Scanner --> Parser
  Scanner -->|"listDirectory / read"| WF
```

### 1.3 关键决策与 Review 索引

| 决策 | 推荐及理由 | 代价与备选 | 确认状态 |
| --- | --- | --- | --- |
| **D1：复用 `workspaceFiles` 而非新建 Host Remote** | 零新权限面、无需 Typert 代码生成、自动支持远程 ExecHost；降低长期维护成本。 | 依赖存在至少一个关联工作区的 Session（无活跃 Session 时展示空态引导）。备选新建 Host Remote 需要新增 Typert 契约与目录鉴权逻辑，属于过度设计。 | 待评审 |
| **D2：纯 React Markdown 渲染子集 + 按需 Mermaid** | 常规 Markdown 继续用纯 React 元素树零 XSS 渲染；```` ```mermaid ```` 代码块通过动态 `import('mermaid')` 复用仓库已安装的 `mermaid@11.17.2`，强制 `securityLevel: 'strict'` 并按主题切换配色；渲染失败或卸载竞态时安全降级为原始代码块。 | 不支持非标准 Markdown 扩展语法。 | 已确认（增量修订） |
| **D3：只读 + 复制 Prompt** | 用户明确选择方案 A，零副作用、不修改任何文件或会话状态。 | 需要用户手动粘贴到输入框发送。 | 已确认 |
| **D4：挂载方式** | 作为 `packages/experimental/client-ui-sdd-workbench` 独立包，仅在 `packages/bundle/web-app` 的客户端配置与依赖中挂载，使 `pnpm dsh web` 可直接使用。 | 需要确保 `pnpm build`、`verify-cordis-config` 与打包路径通过。 | 待评审 |

## 2. 详细设计方案

### 2.1 核心结构设计

#### 2.1.1 数据结构设计（`src/client/types.ts`）

```ts
export type RoadmapGroup = 'planned' | 'inProgress' | 'done'
export type SddProfile = 'standard' | 'simple'
export type StageKey = 'brief' | 'prd' | 'design' | 'review' | 'testPlan' | 'acceptance'

export interface SddDocumentEntry {
  /** 相对于 Feature 目录的规范化 POSIX 路径，如 "spec/PRD.md" */
  readonly relativePath: string
  /** 显示标题，如 "PRD" / "技术方案" */
  readonly label: string
  /** 对应的阶段分类 */
  readonly stage: StageKey
}

export interface AcceptanceSummary {
  readonly passed: number
  readonly failed: number
  readonly pending: number
  readonly total: number
}

export interface StageProgress {
  readonly key: StageKey
  readonly present: boolean
}

export interface SddFeatureItem {
  readonly id: string
  readonly slug: string
  readonly dirName: string
  readonly title: string
  readonly profile: SddProfile
  readonly priority: string
  readonly group: RoadmapGroup
  readonly summary: string
  readonly documents: readonly SddDocumentEntry[]
  readonly stages: readonly StageProgress[]
  readonly acceptance: AcceptanceSummary | null
  readonly nextStage: { readonly skill: string; readonly reasonKey: string } | null
}
```

#### 2.1.2 已知产物探测清单

| 相对路径 | 阶段 | 顺序 |
| --- | --- | --- |
| `BRIEF.md` | `brief` | 1 |
| `context/_INDEX.md` | `brief` | 2 |
| `spec/PRD.md` | `prd` | 3 |
| `design/TECH_DESIGN.md` | `design` | 4 |
| `design/DESIGN_REVIEW.md` | `review` | 5 |
| `test/TEST_PLAN.md` | `testPlan` | 6 |
| `review/CODE_REVIEW.md` | `acceptance` | 7 |

#### 2.1.3 路径安全校验

- `normalizeRelativeDocPath(path: string): string | null`
  - 拒绝空字符串、以 `/` 开头、包含 `\`、包含 NUL `\0`、或任意段为 `..` 或 `.` 的路径。
  - 仅允许以 `.md` 结尾且位于白名单目录/文件内的路径。

#### 2.1.4 竞态与错误处理

- `useSddWorkbench` 使用单调递增 `scanSeq` 与 `docSeq` 计数器配合 `AbortController`：
  - 切换工作区/刷新时中止上一次扫描，忽略过期 `scanSeq` 的返回。
  - 切换 Feature 或文档 Tab 时中止上一次 `read`，忽略过期 `docSeq` 的返回。
  - 单个 Feature 目录探测或单个文档读取失败只记录局部错误态，不影响列表其余项。

### 2.2 分模块详细设计

| 文件 | 职责 |
| --- | --- |
| `src/client/types.ts` | 核心类型定义与常量 |
| `src/client/parser.ts` | 解析 `ROADMAP.md`（5 列/4 列）、解析 `TEST_PLAN.md` 执行结果统计、推断 `nextStage` |
| `src/client/scanner.ts` | 基于 `workspaceFiles` 抽象接口扫描 `mai-specs/`、组装 `SddFeatureItem[]`、路径安全校验 |
| `src/client/nextStage.ts` | 生成可复制到剪贴板的下一阶段建议 Prompt |
| `src/client/MarkdownView.tsx` | 纯 React 安全 Markdown 渲染器（无 `dangerouslySetInnerHTML`） |
| `src/client/SddWorkbenchPanel.tsx` | 主工作台双栏 UI（搜索、筛选、Feature 列表、阶段进度、验收卡片、文档 Tab、复制按钮、空态/错误态） |
| `src/client/SddWorkbenchPanel.module.css` | 样式表（全部使用 DSH 主题变量，兼容亮/暗色） |
| `src/client/locales.ts` | 中英文文案字典（`zh` / `en`） |
| `src/client/index.ts` | Cordis 客户端插件入口，注册 `locale`、`main` 与 `sidebar.panellist` |

### 2.3 供评审的代码设计

#### 关键状态机与扫描流程（设计示意）

```ts
export async function scanMaiSpecs(
  io: WorkspaceFileReader,
  workspaceRoot: string,
  signal: AbortSignal,
): Promise<ScanResult> {
  const specsRoot = joinPosix(workspaceRoot, 'mai-specs')
  const entries = await io.listDirectory(specsRoot, signal)
  if (!entries) return { kind: 'missing-specs', features: [] }

  const roadmapText = entries.some(e => e.name === 'ROADMAP.md')
    ? await io.readText(joinPosix(specsRoot, 'ROADMAP.md'), signal)
    : null
  const roadmapMap = roadmapText ? parseRoadmap(roadmapText) : new Map()

  const featureDirs = entries
    .filter(e => e.kind === 'directory' && FEATURE_DIR_RE.test(e.name))
    .map(e => e.name)
    .sort()

  const features = await Promise.all(
    featureDirs.map(dirName => inspectFeature(io, specsRoot, dirName, roadmapMap.get(dirName.slice(0, 3)), signal)),
  )
  return { kind: 'ready', features }
}
```

> 注：以上为设计示意，实际实现需对齐 `workspaceFiles` 的真实返回字段与分页读取约定。

## 3. 风险评估

| 风险与触发条件 | 影响 | 缓解措施 | 验证方式 |
| --- | --- | --- | --- |
| 工作区没有活跃 Session 时无法调 `workspaceFiles` | 用户打开工作台看到空态 | 优先取当前活跃 Session，其次取最近一个有 `workingDirectory` 的 Session；都无时展示清晰引导文案。 | 单测 + 手工验证 |
| `ROADMAP.md` 格式手工改动导致表格列数不统一 | 部分行无法解析或错位 | 兼容 5 列与 4 列格式；异常行安全跳过，目录里存在的 `NNN-slug` 仍兜底展示。 | 单测 |
| Markdown 内含恶意 HTML / `<script>` | XSS 风险 | 纯 React 渲染，不解析原始 HTML 标签，直接作为文本节点输出。 | 单测 |
| `verify-cordis-config` 或 `tsdown` 构建检查新增包 | 构建失败 | 完整配置 `package.json` 的 `exports`/`dsh.client`/`peerDependencies`，并实跑 `build:lib:client`、`build:web` 和单测。 | 命令行验证 |

## 4. 任务分解

| 任务 | 关联模块 | 变更文件 | 前置依赖 | 验收条件 |
| --- | --- | --- | --- | --- |
| T1 | 包骨架与配置 | `packages/experimental/client-ui-sdd-workbench/{package.json,tsconfig.json,tsdown.config.ts}` | 无 | workspace 识别且构建配置合法 |
| T2 | 解析与扫描核心 | `src/client/{types.ts,parser.ts,scanner.ts,nextStage.ts}` | T1 | 单测覆盖 `AC-02`、`AC-04`、`AC-05`、`AC-07` |
| T3 | UI 组件与文案 | `src/client/{MarkdownView.tsx,SddWorkbenchPanel.tsx,SddWorkbenchPanel.module.css,locales.ts,index.ts}` | T2 | 组件测试覆盖 `AC-01`、`AC-03`、`AC-06` |
| T4 | Web 挂载配置 | `packages/bundle/web-app/{package.json,cordis.patch.yml}`（最小新增） | T3 | `pnpm dsh web` 可看到并打开入口 |
| T5 | 测试与构建验证 | `tests/*.spec.ts(x)` + `build:lib:client` + `build:web` | T4 | 测试全绿，构建退出码 0 |
| T6 | 评审与验收归档 | `design/DESIGN_REVIEW.md`、`test/TEST_PLAN.md`、`review/CODE_REVIEW.md`、`ROADMAP.md` | T5 | 过程产物完整并同步状态 |
