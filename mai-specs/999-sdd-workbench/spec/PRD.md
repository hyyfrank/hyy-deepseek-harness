# PRD：SDD 工作台插件

> 状态：评审就绪 | 负责人：hyy | Feature：999-sdd-workbench | Profile：standard

[返回需求简报](../BRIEF.md)

## 1. 背景与目标（Why）

- **背景/痛点**：DeepSeek Harness (DSH) 仓库已集成 `my-ai-infra` 与 `mai-specs/` 规格驱动开发（SDD）工作区，包含 `ROADMAP.md` 与 `NNN-<slug>/` 目录树。当前开发者需要在文件树中逐层翻找 `BRIEF.md`、`PRD.md`、`TECH_DESIGN.md`、评审记录和测试计划，缺乏统一视图来快速回答三个问题：
  1. 项目当前有哪些 Feature，各自处于哪个阶段？
  2. 某个 Feature 的最新规格文档和验收结果是什么？
  3. 当前 Feature 下一步该执行哪个 SDD 阶段？
- **目标**：在 DSH 左侧主菜单栏提供 **SDD 工作台** 一级入口，支持按工作区自动扫描 `mai-specs/`，提供 Feature 导航、规格文档查看、阶段进度与验收摘要展示，并提供零副作用的「复制下一阶段 Prompt」动作。
- **成功指标**：
  - 开发者可在 2 次点击内（侧栏入口 → 目标 Feature）打开任意 Feature 的任意规格文档。
  - 在 `mai-specs/` 结构缺失、为空或存在异常格式时，界面不崩溃，给出明确状态与恢复指引。
  - 插件本身作为第一个 Feature（`999-sdd-workbench`）完成完整 SDD 闭环并可直接在工作台内自检展示。

## 2. 用户与场景（Who / When）

| 用户故事 ID | 目标用户 | 触发场景 | 用户故事 | 关联需求 |
|---|---|---|---|---|
| US-01 | DSH 开发者 | 进入项目查看需求全貌 | 作为开发者，我希望在左侧主菜单栏打开 SDD 工作台，按「规划中 / 进行中 / 已完成」分组浏览所有 Feature，以便快速掌握项目进度。 | FR-01, FR-02 |
| US-02 | DSH 开发者 / 评审人 | 查阅规格或评审文档 | 作为评审人，我希望选中 Feature 后能直接切换查看 `BRIEF.md`、`PRD.md`、`TECH_DESIGN.md`、评审记录和测试/验收文档，以便高效评审。 | FR-03, FR-04 |
| US-03 | DSH 开发者 | 推进 SDD 流程 | 作为开发者，我希望看到当前 Feature 的阶段进度与验收摘要，并能一键复制下一阶段的建议 Prompt（如 `my-create-design`），以便无缝回到对话继续推进。 | FR-05, FR-06 |
| US-04 | 团队负责人 / 维护者 | 切换工作区或排查异常 | 作为维护者，我希望在工作区缺少 `mai-specs/`、目录为空、文档读取失败或存在未授权路径时看到清晰提示，并能手动刷新。 | FR-07 |

## 3. 总体业务流程

### BF-01：打开工作台并查阅 Feature 与推进下一步

**参与者与起止**：开发者从 DSH 左侧主菜单栏点击「SDD 工作台」开始，到完成文档查看或复制下一阶段 Prompt 结束。

```mermaid
flowchart LR
    A[点击左侧栏 SDD 工作台] --> B[解析当前工作区与关联 Session]
    B --> C{存在可读 Session?}
    C -->|否| D[显示无活跃会话空态]
    C -->|是| E[扫描 mai-specs/ROADMAP.md 与 NNN-slug 目录]
    E --> F{存在 mai-specs/?}
    F -->|否| G[显示未初始化 SDD 空态]
    F -->|是| H[渲染 Feature 导航列表]
    H --> I[选中 Feature 并计算阶段进度与验收摘要]
    I --> J[切换查看规格文档 Markdown]
    I --> K[复制下一阶段建议 Prompt]
```

**流程说明**：工作台完全复用 DSH 现有 `workspaceFiles` Remote 服务进行只读访问，不新增 Host 文件写入或后台编排；所有状态切换在浏览器内存完成。

## 4. 功能需求（What）

### 4.1 新增需求（MVP 范围）

| 需求编号 | 触发条件 | 输入 | 预期行为 | 输出/结果 | 关联 |
|---|---|---|---|---|---|
| FR-01 | 用户点击左侧主菜单栏「SDD 工作台」图标 | 无 | 切换主区域面板到 `sdd-workbench`，自动定位当前工作区对应的 Session 并触发一次只读扫描。 | 展示双栏工作台（左侧 Feature 导航 + 右侧详情）或对应空态。 | US-01 |
| FR-02 | 工作台加载或用户点击刷新 | `ROADMAP.md` 与 `mai-specs/` 一级目录 | 解析 `ROADMAP.md` 的「规划中 / 进行中 / 已完成」分组（兼容 5 列与 4 列格式），并与实际 `NNN-<slug>/` 目录合并去重。支持按 ID/标题/slug 搜索与按分组筛选。 | 左侧列表展示分组、编号、标题、规格档位（`standard`/`simple`）、优先级（`P0`/`P1`/`P2`）。 | US-01 |
| FR-03 | 用户选中某个 Feature | Feature 目录路径 | 枚举该 Feature 下已知规格产物（`BRIEF.md`、`context/_INDEX.md`、`spec/PRD.md`、`design/TECH_DESIGN.md`、`design/DESIGN_REVIEW.md`、`test/TEST_PLAN.md`、`review/CODE_REVIEW.md` 等），按 SDD 阶段顺序展示文档 Tab。 | 顶部/子导航展示可用文档清单与缺失态。 | US-02 |
| FR-04 | 用户点击某个文档 Tab | 目标文档相对路径 | 通过 `workspaceFiles.read` 按页读取 Markdown 文本并安全渲染为易读排版（标题、表格、列表、代码块、引用、链接、徽章）；```` ```mermaid ```` 代码块按需异步渲染为流程图，语法错误或加载失败时优雅降级为原始代码块。 | 右侧正文展示文档与流程图内容，支持重新加载。 | US-02 |
| FR-05 | 选中 Feature | 产物清单与文档内容摘要 | 根据文件存在性及文档内关键状态行（如 `状态：` / `执行结果` 表格）计算 6 阶段进度指示（Brief → PRD → 设计 → 评审 → 测试计划 → 验收）及验收统计卡片（通过/失败/待执行）。 | 右侧头部展示阶段进度条与验收摘要徽章。 | US-03 |
| FR-06 | 用户点击「复制下一阶段 Prompt」 | 当前 Feature ID 与推断的下一阶段 | 生成结构化、可直接粘贴到 DSH 对话框的建议 Prompt（例如引用实际路径 `mai-specs/999-sdd-workbench/`），写入剪贴板并给出简短成功/失败反馈。 | 按钮短暂显示「已复制」，不自动向会话发送消息。 | US-03 |
| FR-07 | 缺少会话、缺少 `mai-specs/`、格式异常或读取失败 | 错误码 / 空目录 | 显示区分原因的友好空态或错误态，提供「重试」按钮；局部文件读取失败不影响其他 Feature 与文档切换。 | 无白屏、无未捕获异常。 | US-04 |

### 4.2 变更需求

无（全新实验性插件）。

### 4.3 企业级插件常见需求评估（质量底座 vs 后续演进）

按用户要求，整理企业级 DSH 插件在真实团队落地时的常见需求，并明确哪些纳入本次 MVP、哪些留到 Backlog：

| 企业级维度 | 常见需求 | 本次 MVP 策略 | 原因/后续触发条件 |
|---|---|---|---|
| **权限与安全** | 严格复用工作区授权边界、防路径穿越、禁 XSS 的安全 Markdown 渲染 | **纳入 MVP** | 强制复用 `workspaceFiles` 的 `workspaceFileScope` 鉴权；路径限定在 `<workspace>/mai-specs/`；不使用 `dangerouslySetInnerHTML`。 |
| **国际化（i18n）** | 界面文案走 DSH `locale` 命名空间，中英文同步、不硬编码 | **纳入 MVP** | 仓库 `verify-client-ui-i18n` 与客户端规范要求。 |
| **可观测性与容错** | 加载态/空态/错误态/重试隔离、单文件失败不拖垮整页 | **纳入 MVP** | 提升可用性与排查效率。 |
| **生命周期与清理** | 卸载时释放 Slot、取消过期异步请求（防竞态覆盖） | **纳入 MVP** | 遵循 Cordis `ctx.effect()` 与 `AbortController` 规范。 |
| **多工作区 / 远程主机** | 支持切换不同工作区以及 SSH / ExecHost 远程目录 | **部分纳入** | 复用 `workspaceFiles` 天然支持远程 `hostId`；工作区下拉选择器留作 V2。 |
| **实时监听与自动刷新** | 文件变更监听（Watcher）实时更新规格与验收状态 | **Backlog** | MVP 先用手动刷新 + 切换面板刷新，避免长期订阅开销。 |
| **审计与变更记录** | 记录谁在何时发起阶段推进、审批或修改了规格 | **Backlog** | MVP 为纯只读 + 本地剪贴板复制，无写操作。 |
| **门禁与 CI 联动** | 在工作台展示 PR/CI 状态、阻塞项与签核审批流 | **Backlog** | 需要对接 Forge / GitLab / GitHub，超出本地规格工作台范围。 |
| **批量操作与导出** | 导出 HTML/PDF 汇报包、跨 Feature 统计看板 | **Backlog** | 待有团队汇报需求时按独立 Feature 演进。 |
| **配置与策略中心** | 自定义目录布局（`FEATURE_LAYOUT.json`）、自定义阶段规则 | **Backlog** | MVP 遵循 `mai-specs` 默认布局，后续按 `FEATURE_LAYOUT.json` 扩展。 |

## 5. UI 视觉与交互

### UI-01：SDD 工作台主面板

- **入口**：左侧主菜单栏（`sidebar.panellist`），文案中文「SDD 工作台」、英文「SDD Workbench」，图标采用文档/清单类简洁线条 SVG。
- **布局**：双栏自适应布局（复用 DSH 设计 token / CSS 变量，支持亮色与暗色主题）：
  - **顶部栏**：标题、当前工作区名称、刷新按钮。
  - **左栏（约 260px~300px）**：搜索框 + 分组筛选（全部 / 规划中 / 进行中 / 已完成）+ Feature 列表卡片（编号、标题、规格档位与优先级标签）。
  - **右栏（自适应）**：
    - Feature 头部：编号与标题、当前分组、阶段进度条（6 个节点）、验收摘要徽章、「复制下一阶段 Prompt」按钮。
    - 文档 Tab 条：按阶段排列实际存在的 Markdown 产物。
    - 正文区：安全渲染的 Markdown 内容（支持等宽代码块、表格、标题层级、列表、引用块）。
- **状态与反馈**：
  - 加载中：居中/局部轻量加载提示。
  - 无活跃会话：引导用户先打开或创建一个工作区会话。
  - 未初始化 `mai-specs/`：说明如何通过 `my-create-feature` 初始化并给出命令提示。
  - 空搜索结果：提示无匹配 Feature 并支持清空筛选。
  - 读取失败：显示可读错误消息与「重试」按钮。

## 6. 业务规则与约束（Rules）

| 规则 ID | 业务规则或约束 | 关联需求 |
|---|---|---|
| BR-01 | `ROADMAP.md` 解析同时支持 5 列（`需求 / 标题 / 规格 / 优先级 / 说明`）与 4 列历史表格；解析失败的行忽略而不阻塞其余行。 | FR-02 |
| BR-02 | 目录扫描仅识别符合 `/^\d{3}-[a-z0-9-]+$/` 的一级子目录，忽略 `_templates`、`_design` 等下划线辅助目录。 | FR-02 |
| BR-03 | 所有文件读取路径必须由工作区根路径拼装并拒绝包含 `..`、`\` 或越出 `mai-specs/` 的相对路径。 | FR-04 |
| BR-04 | 阶段进度只依据**实际可读到的文件存在性**与文档内可识别状态标记计算，不臆测未读取的内容。 | FR-05 |
| BR-05 | 复制 Prompt 按钮不得修改任何文件或自动发送会话消息，仅写入系统剪贴板。 | FR-06 |

| 非功能 ID | 要求 | 验证口径 |
|---|---|---|
| NFR-01 | 安全性：不执行 HTML/脚本注入，所有 Markdown 渲染通过纯 React 元素树生成。 | 代码审查 + 单测验证含 `<script>` 的 Markdown 不渲染为可执行标签。 |
| NFR-02 | 可靠性：面板卸载或快速切换 Feature 时，旧请求通过 `AbortController` / 请求序号丢弃，不覆盖新视图。 | 单元测试验证竞态丢弃。 |
| NFR-03 | 可访问性：所有可交互按钮、Tab、搜索框具备语义标签和键盘可达性。 | 组件测试检查 `aria-*` 与 role。 |
| NFR-04 | 主题与语言：跟随 DSH 亮/暗主题 CSS 变量与中/英文 locale 实时切换。 | 单测与手工切换验证。 |

## 7. 范围与边界（Scope）

- **包含**：FR-01 ~ FR-07、中英文国际化、单元与组件测试、最小 Web 挂载配置、自身 SDD 全套产物。
- **不包含**：写入/编辑规格文件、自动向对话发送消息、后台启动 Agent 编排、自定义 `FEATURE_LAYOUT.json` 解析、Git/CI 状态联动、文件实时监听。
- **依赖**：`@deepseek-ai/dsh-client-ui-slots`、`@deepseek-ai/dsh-client-ui-layout`、`@deepseek-ai/dsh-client-ui-sidebar`、`@deepseek-ai/dsh-client-locale`、`@deepseek-ai/dsh-api-workspace-files`（复用 `workspaceFiles` Remote）。

## 8. 验收标准（Acceptance Criteria）

### AC-01：侧栏入口与主面板切换
- **Given**：DSH Web 正常启动且挂载了 `sdd-workbench` 插件。
- **When**：用户点击左侧主菜单栏的「SDD Workbench / SDD 工作台」。
- **Then**：主区域切换到 SDD 工作台面板，对应侧栏入口呈选中态。
- **验证方式**：组件测试 + `pnpm dsh web` 手工点击验证。

### AC-02：ROADMAP 解析与 Feature 导航
- **Given**：工作区存在 `mai-specs/ROADMAP.md` 与 `mai-specs/999-sdd-workbench/`。
- **When**：打开工作台并输入搜索词或切换分组筛选。
- **Then**：列表准确展示编号 `999`、标题、规格档位 `standard`、优先级 `P1` 及分组；搜索和筛选能正确过滤。
- **验证方式**：单元测试（5 列/4 列/异常行）+ 手工验证。

### AC-03：规格文档切换与安全渲染
- **Given**：已选中 `999-sdd-workbench`。
- **When**：依次点击 `BRIEF.md`、`PRD.md`、`TECH_DESIGN.md`、`DESIGN_REVIEW.md`、`TEST_PLAN.md`。
- **Then**：正文区正确渲染对应 Markdown 内容；```` ```mermaid ```` 流程图图形化渲染（语法错误或加载失败时降级显示源码）；含 `<script>` 文本的用例仅作为纯文本显示。
- **验证方式**：单元测试 + 手工验证。

### AC-04：阶段进度与验收摘要
- **Given**：Feature 目录下存在部分或全部阶段文档，`TEST_PLAN.md` 中包含「通过 / 失败 / 待执行」结果表。
- **When**：工作台完成该 Feature 的扫描。
- **Then**：6 阶段进度条准确反映已存在/缺失阶段，验收摘要正确汇总通过/失败/未执行数量。
- **验证方式**：单元测试 + 手工验证。

### AC-05：复制下一阶段 Prompt
- **Given**：已选中某 Feature。
- **When**：点击「复制下一阶段 Prompt」。
- **Then**：剪贴板写入包含 Feature 编号、目录路径与推荐 Skill 的文本，按钮显示「已复制」，未触发任何写文件或发消息操作。
- **验证方式**：单元测试（mock clipboard）+ 手工验证。

### AC-06：空态与异常容错
- **Given**：无活跃会话、或工作区无 `mai-specs/`、或读取某文档报错。
- **When**：打开工作台或切换文档。
- **Then**：展示对应空态或错误态及重试按钮，应用不崩溃、其他 Feature 仍可正常切换。
- **验证方式**：单元测试 + 手工验证。

### AC-07：竞态与安全路径防护
- **Given**：尝试构造包含 `../` 的文档路径，或连续快速切换两个 Feature。
- **When**：调用路径校验与异步加载逻辑。
- **Then**：非法路径被拒绝且不发起读取；旧请求的响应不会覆盖最新选中的 Feature。
- **验证方式**：单元测试。

## 待确认事项

无（范围、入口、启动方式和 SDD 档位均已由用户拍板确认）。
