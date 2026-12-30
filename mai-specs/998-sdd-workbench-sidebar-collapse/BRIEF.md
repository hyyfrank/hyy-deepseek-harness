# 998: SDD 工作台左侧栏可折叠

| 项 | 值 |
|---|---|
| Phase | done |
| Profile | simple |
| 优先级 | P1 |
| 负责人 | hyy |
| 目标日期 | 待填 |
| 涉及子系统 | packages/experimental/client-ui-sdd-workbench |

## 一句话描述

在 SDD Workbench 左侧栏增加折叠/展开按钮，折叠后仅保留需求编号列表且支持点击切换并联动刷新右侧内容，以扩大右侧文档浏览视野

## 背景

当前 SDD Workbench 左侧导航栏固定占宽，在浏览右侧规格文档或较宽内容时可视范围受限，需要支持折叠为仅显示需求编号的紧凑栏并保持右侧联动切换

## 关键决策

- 采用 `simple` 档位，跳过独立 PRD，以 [TECH_DESIGN.md](design/TECH_DESIGN.md) 作为有效需求与 AC 维护源。
- 展开态搜索框与折叠图标按钮同行；折叠态收窄为 56px 紧凑轨，提供右侧弹出状态筛选菜单（与展开态 `groupFilter` 双向同步）及编号 hover `Tooltip`。
- 折叠状态保持组件内 `useState(false)`，暂不持久化到 `localStorage`；整体样式迁移至 DSH `ui-theme` `--dsw-*` 语义 Token。
- 已完成设计评审（[DESIGN_REVIEW.md](design/DESIGN_REVIEW.md)）、代码评审（[CODE_REVIEW.md](review/CODE_REVIEW.md)）及业务验收（[TEST_PLAN.md](test/TEST_PLAN.md)，TC-01 ~ TC-05 全部通过）。

## 上下文索引

- [素材索引](context/_INDEX.md)
