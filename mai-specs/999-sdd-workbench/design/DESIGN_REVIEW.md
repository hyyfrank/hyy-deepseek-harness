# 设计评审记录：999-sdd-workbench

> Feature：999-sdd-workbench | 评审对象：[PRD](../spec/PRD.md)、[技术方案](./TECH_DESIGN.md) | 评审日期：2026-12-29 | 结论：**通过（附 2 项实施约束）**

[返回需求简报](../BRIEF.md)

## 1. 评审概述

- **MVP 收敛度**：方案采用纯客户端包 + 复用现有 `workspaceFiles` Remote 服务，未引入新的 Host 权限面、未修改 `agent-loop` / `session`、未引入后台编排或重型 Markdown 依赖，符合 MVP 原则。
- **关键决策核对**：
  - `D1（复用 workspaceFiles）`：合理。天然继承 `workspaceFileScope` 鉴权与远程 ExecHost 支持。
  - `D2（纯 React Markdown 子集）`：合理。零 XSS 风险，包体积小。
  - `D3（只读 + 复制 Prompt）`：符合用户确认（方案 A）。
  - `D4（experimental 包 + web-app 最小挂载）`：合理，改动面收敛。

## 2. 发现与处理意见

| 编号 | 级别 | 问题描述 | 处理建议 | 状态 |
| --- | --- | --- | --- | --- |
| R1 | P1 | `workspaceFiles.listDirectory` / `read` 在不同工作区或无 Session 时的精确入参需严格对齐现有 TypeScript 接口，避免运行时参数不匹配。 | 实现前先核对 `packages/api/workspace-files/src/types.ts` 与现有调用方（如 `ui-sidebar-files`、`ui-sidebar-documentpreview`），确保签名与错误码完全一致。 | 实施约束 |
| R2 | P1 | `SddWorkbenchPanel` 的样式需全部使用 DSH 现有 CSS 变量（如 `--dsh-*` 或现有主题变量），并在未定义时给出安全回退，保证亮/暗色主题均清晰可读。 | 参考 `packages/client/ui-sidebar/src/client/` 的变量命名与配色体系。 | 实施约束 |
| R3 | P2 | `TEST_PLAN.md` 的「执行结果」表格列名与状态词可能有变体（如「通过 / 失败 / 未执行 / 受阻 / 待核验」）。 | `parser.ts` 兼容常见状态词并保留单测用例；解析不出时返回 `null` 而非假 0。 | 已纳入设计 |
| R4 | P2 | `my-render-design-html` 未在本次流程强制阻塞，Markdown 版方案已满足评审；后续如需要可按需生成审阅版 HTML。 | 记录为可选增强，不阻塞开发。 | 已确认 |

## 3. 评审结论

- **结论**：**通过，可进入编码实现与验收**。
- 实施时须落实 `R1`、`R2`，完成后在 `review/CODE_REVIEW.md` 与 `test/TEST_PLAN.md` 补齐验证证据。
