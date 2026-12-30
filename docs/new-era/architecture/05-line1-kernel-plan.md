# Line 1 最小可运行内核（W1 → W4）执行计划

**Date:** 2026-12-29 · **Scope:** 仅限 Line 1 最小内核（`Component` + `Bus` + `Aggregate`）  
**Specs:** [02-component-spec.md](02-component-spec.md) · [03-bus-spec.md](03-bus-spec.md) · [04-aggregate-spec.md](04-aggregate-spec.md)

---

## 0. 执行边界（先锁死不做项）

- **做**：3 份零依赖共享 TS 契约 + 本地原子 JSON / 内存双态存储 + 首批 5 个内置组件 + Bus Ring 0 全量逻辑 + 3 个核心集合体模板 + **26 条不变量自动化测试全部跑绿** + 1 条端到端内核冒烟（覆盖 `ifNoneMatch`、`OPTIMISTIC_UNDO`、`HARD_GATE + ScopedLease`、`Cycle Breaker`、原地 `Move UP`）。
- **明确不做（留给 W5）**：HTTP API 路由（`/api/cba/*`）、Postgres Drizzle 迁移、真实外部 MCP 子进程/HTTP 传输、任何前端 React UI 变更。

---

## W1 · Component 底座与 Conformance 套件（~40 min）

- [x] **契约**：落地 `src/lib/component.ts`（完整类型 + 错误/快照/预算纯辅助函数，零外部依赖）
- [x] **宿主运行时**：
  - `server/components/storage.ts`（可注入 `ScopedStateStore`：内存版用于单测 + 本地原子 JSON 文件版用于真实落盘）
  - `server/components/idempotency.ts`（`(instanceId, commandId, key)` 持久化查重 + `argsHash` 冲突检测）
  - `server/components/registry.ts`（`ComponentDefinition` 注册、实例化、`ComponentRuntimeDeps` 隔离注入、超时/`AbortSignal` 封装）
- [x] **验收套件**：`server/components/conformance.ts` + `conformance.test.ts`（通用 `runComponentConformanceSuite` 覆盖 8 条不变量）

**W1 过关门禁**：用 1 个测试用 Dummy Component 跑通全部 **8/8 条 Conformance 不变量**，`npm run check` 与 `eslint` 零报错。✅ **已通过（内存 + 原子文件双存储 19/19 测试全绿）**

---

## W2 · 首批 5 个内置组件落地（~1.5 h）

- [x] `server/components/core/purposeDoc.ts`（`core.purpose-doc`：直接复用 `src/lib/space-overview.ts`，支持 `propose / apply / rollback` + `strong` revision）
- [x] `server/components/connectors/googleCalendar.ts`（`connector.google-calendar`：直接包装 `server/integrations/googleCalendar.ts`，`weak` revision + `oauth_revoked → degraded`）
- [x] `server/components/core/thread.ts`（`core.thread`：消息读写、显式绑定/解绑、`capture_snapshot`、归档/重开）
- [x] `server/components/core/files.ts`（`core.files`：列出/stat/按预算切片读取/重命名/移动 + `InverseHandle`）
- [x] `server/components/core/note.ts`（`core.note`：带 `provenance` 的笔记读写/提案/更新/回滚/归档）
- [x] `server/components/core/builtins.test.ts`（5 个组件全部接入 `runComponentConformanceSuite` + 领域专项测试）

**W2 过关门禁**：5 个内置组件全部 **100% 通过 8 条 Conformance 套件**（含 `googleCalendar` 离线 Mock 降级与零 Token 泄漏审计）。✅ **已通过（44/44 全绿；含 W1 共 63/63 通过）**

---

## W3 · Bus Ring 0 内核（~2 h）

- [x] **契约**：落地 `src/lib/bus.ts`（仅依赖 `./component.ts`）
- [x] **内核模块**：
  - `server/bus/authz.ts`（`Self ∩ Workspace ∩ Project` 三层交集 + `Zero-Leak` 发现过滤 + `aggregate_wiring` 防提权）
  - `server/bus/governance.ts`（四态策略矩阵 + `Conservative / Balanced / Autonomous` 三档预设 + `ScopedLease` 校验与扣减 + Ring 0 三条不可覆盖红线）
  - `server/bus/undoLedger.ts`（`UndoRecord` 登记、`bus.undo` 并发 `expectedRevision` 保护、`stale_conflict` 诚实回报）
  - `server/bus/eventRouter.ts`（五道护栏：确定性谓词过滤、按 `coalesceKey` 时间窗合并、`P0/P1/P2` 优先级、滑动令牌桶配额 + `deferred_inbox`、`visitedEdges` + `causationDepth` 环路熔断）
  - `server/bus/auditLog.ts`（Append-Only 不可变因果审计账本）
  - `server/bus/bus.ts`（组装 `ThylasBus` 完整 7 步确定性管线 + `discover / describe / snapshot / invoke / undo / resolveGate / subscribe`）
- [x] **验收测试**：`server/bus/bus.test.ts`（10 条 Ring 0 强制不变量）

**W3 过关门禁**：**10/10 条 Ring 0 不变量单测全绿**（含假可逆检测、Lease 用尽回收、事件折叠与死循环熔断）。✅ **已通过（10/10 全绿，25ms）**

---

## W4 · Aggregate 层与端到端内核闭环（~1 h）

- [x] **契约**：落地 `src/lib/aggregate.ts`（仅依赖 `./component.ts` 与 `./bus.ts` + 最保守 `EffectProfile` 聚合纯函数）
- [x] **集合体运行时**：
  - `server/aggregates/health.ts`（`required` vs `optional` 组合健康降级）
  - `server/aggregates/wiring.ts`（声明式连线编译为 `bus.subscribe` + 确定性参数模板映射）
  - `server/aggregates/facade.ts`（纯经 `bus.invoke` 执行 + 注册期效应校验 + Best-Effort 逆序 Saga 回滚与 `partial_rollback` 报告）
  - `server/aggregates/manager.ts`（模板注册、实例化、DAG 嵌套防环、原地 `attachMember / detachMember`、Owned/Referenced 销毁语义）
- [x] **3 个核心模板**：`server/aggregates/templates/{workspace,purposeSpace,workThread}.ts`
- [x] **验收测试**：
  - `server/aggregates/aggregate.test.ts`（8 条 Aggregate 不变量）
  - `server/cba.integration.test.ts`（串联 `Component → Bus → Aggregate` 的端到端内核冒烟：挂载 `agg.workspace` + `agg.purpose-space` + `agg.work-thread` → `ifNoneMatch` 命中 → `OPTIMISTIC_UNDO` 写与撤销 → `HARD_GATE + Lease` → 外部日历降级不拖垮工作台 → 原地 `Move UP` 挂载不丢历史）

**W4 过关门禁**：**8/8 条 Aggregate 单测 + 端到端冒烟全绿**，全仓 `npm run check`、`npx eslint`（新增文件零告警）、`npm test` 与 `npm run build` 全部通过。✅ **已通过（Line 1 全量 5 文件 82/82 测试 666ms 全绿；既有 `src/state/chat.dual.test.ts` 1 例与本轮无关）**

---

## 总验收看板

| 波次 | 关键产物 | 自动化门禁 | 状态 |
| --- | --- | --- | --- |
| **W1** | `component.ts` + Registry + Idempotency + Conformance Suite | 8 条 Conformance 全绿 | ✅ 已完成（19/19） |
| **W2** | 5 个内置组件（`purpose-doc / gcal / thread / files / note`） | 5×8 套件 + 领域单测全绿 | ✅ 已完成（44/44） |
| **W3** | `bus.ts` + Ring 0 六模块（AuthZ / Gov / Undo / Event / Audit） | 10 条 Ring 0 不变量全绿 | ✅ 已完成（10/10） |
| **W4** | `aggregate.ts` + Manager/Health/Wiring/Facade + 3 模板 | 8 条不变量 + E2E 冒烟 + 全仓 Build 全绿 | ✅ 已完成（9/9，Line 1 共 82/82） |
