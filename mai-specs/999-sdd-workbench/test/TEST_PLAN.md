# 业务测试计划：SDD 工作台插件

[返回需求简报](../BRIEF.md)

## 范围与依据

- **需求来源**：[PRD](../spec/PRD.md)（`AC-01` ~ `AC-07`）
- **技术方案**：[TECH_DESIGN](./TECH_DESIGN.md)
- **被测包**：`packages/experimental/client-ui-sdd-workbench`

## 已有测试覆盖

| 需求 / 业务行为 | 已有测试或入口 | 覆盖范围及结果依据 | 仍需补验的部分 |
| --- | --- | --- | --- |
| 全新插件 | 无 | 需在本次实现中新增单元与组件测试 | TC-01 ~ TC-07 |

## 待验业务用例

### TC-01：侧栏入口与主面板切换
- 关联需求：`AC-01`
- 前提与数据：DSH Web 正常启动并挂载 `client-ui-sdd-workbench`。
- 操作步骤：
  1. 在左侧主菜单栏查找「SDD Workbench / SDD 工作台」。
  2. 点击入口按钮。
- 预期结果：主区域切换为 SDD 工作台双栏视图，侧栏按钮呈现选中态。
- 验证方式与证据：组件测试 + `pnpm dsh web` 人工点击核验。

### TC-02：ROADMAP 解析与 Feature 导航
- 关联需求：`AC-02`
- 前提与数据：工作区包含 5 列 `ROADMAP.md` 与 `999-sdd-workbench/` 目录；另造 4 列格式与异常行单测数据。
- 操作步骤：
  1. 打开工作台查看默认列表。
  2. 在搜索框输入 `999` 或 `工作台`，以及无匹配词。
  3. 切换「全部 / 规划中 / 进行中 / 已完成」分组筛选。
- 预期结果：准确显示编号、标题、规格档位、优先级和分组；筛选和搜索结果准确；异常行不阻塞渲染。
- 验证方式与证据：单元测试 + 人工验证。

### TC-03：规格文档切换与安全渲染
- 关联需求：`AC-03`
- 前提与数据：已选中 `999-sdd-workbench`；单测注入含 `<script>alert(1)</script>`、正常 Mermaid 块、非法 Mermaid 块的 Markdown。
- 操作步骤：
  1. 依次点击 `BRIEF.md`、`PRD.md`、`TECH_DESIGN.md`、`DESIGN_REVIEW.md`、`TEST_PLAN.md`。
  2. 单测渲染恶意 Markdown、正常 Mermaid 块、错误 Mermaid 块及普通代码块。
- 预期结果：文档排版清晰；正常 Mermaid 渲染为 SVG；错误 Mermaid 降级为原始代码块并附提示；普通代码块不变；恶意标签仅作纯文本显示。
- 验证方式与证据：单元测试 + 人工验证。

### TC-04：阶段进度与验收摘要
- 关联需求：`AC-04`
- 前提与数据：Feature 目录包含部分或全部产物，`TEST_PLAN.md` 含执行结果表。
- 操作步骤：
  1. 扫描 Feature 并查看右侧头部阶段进度条与验收统计。
- 预期结果：6 阶段（Brief/PRD/设计/评审/测试计划/验收）状态准确；通过/失败/待执行统计一致。
- 验证方式与证据：单元测试 + 人工验证。

### TC-05：复制下一阶段 Prompt
- 关联需求：`AC-05`
- 前提与数据：已选中某 Feature。
- 操作步骤：
  1. 点击「复制下一阶段 Prompt」。
- 预期结果：剪贴板内容含 Feature 路径和建议下一步动作，按钮短暂切换「已复制」，无任何写文件或发消息调用。
- 验证方式与证据：单元测试（mock `navigator.clipboard.writeText`）。

### TC-06：空态与异常容错
- 关联需求：`AC-06`
- 前提与数据：分别模拟无活跃 Session、无 `mai-specs/` 目录、文档读取失败。
- 操作步骤：
  1. 依次进入以上三种状态。
- 预期结果：显示区分原因的友好空态/错误态与重试按钮，界面不崩溃。
- 验证方式与证据：单元测试。

### TC-07：安全路径校验与竞态丢弃
- 关联需求：`AC-07`
- 前提与数据：构造 `../secret.md`、`/etc/passwd`、`spec\\PRD.md` 等非法路径；构造延迟返回的双次切换请求。
- 操作步骤：
  1. 调用路径校验函数。
  2. 先发起慢请求 A，再发起快请求 B，待 B 完成后再 resolve A。
- 预期结果：所有非法路径返回 `null`；慢请求 A 不覆盖请求 B 的结果。
- 验证方式与证据：单元测试。

## 执行结果

执行时间：2026-12-29 | 范围：`packages/experimental/client-ui-sdd-workbench` 自动化测试 + 类型检查 + 打包

| 用例 / 已有测试引用 | 结果 | 实际观察与证据 | 问题或复验事项 |
| --- | --- | --- | --- |
| TC-01（侧栏入口与主面板） | 通过 | `pnpm dsh web` 人工点验通过：左侧栏入口、双栏视图与 `999-sdd-workbench` 展示正常 | — |
| TC-02（ROADMAP 解析与导航） | 通过 | `parser.spec.ts` + `panel.client.spec.tsx`（5 列/4 列/异常行/搜索筛选全绿） | — |
| TC-03（文档切换与安全渲染） | 通过 | `panel.client.spec.tsx`（16/16 全绿，含 Mermaid 渲染/降级/XSS 过滤）+ `pnpm dsh web` 人工确认流程图显示正常 | — |
| TC-04（阶段进度与验收摘要） | 通过 | `parser.spec.ts`（`computeStageProgress`、`parseAcceptanceSummary` 全绿） | — |
| TC-05（复制下一阶段 Prompt） | 通过 | `parser.spec.ts` + `panel.client.spec.tsx`（剪贴板写入含 `my-create-design`） | — |
| TC-06（空态与异常容错） | 通过 | `panel.client.spec.tsx`（无 Session、无 `mai-specs/`、扫描报错+重试全绿） | — |
| TC-07（安全路径与竞态防护） | 通过 | `parser.spec.ts`（路径穿越全部返回 `null`）；组件已接入 `AbortController` + 序号 | — |
