# Thylas Bus — 统一总线、权限路由与治理引擎设计规范（Line 1 · Unit 2 · v1.0）

**Date:** 2026-12-29  
**Author / Origin:** ceaserzhao (CHORD AI) · Unified Architecture & Implementation Specification  
**Status:** `[P]` Unified Canonical Spec v1.0 *(本篇为 **`Bus`** 单一单元的唯一权威设计文档；消费 [`02-component-spec.md`](02-component-spec.md) 的五原语与客观 `EffectProfile`，完整定义三通道、三层权限交集、**解耦式四态治理引擎（正式解决 Human Approval 存疑）**、Undo Ledger、事件防失控五护栏、Append-Only 审计底座与可直接编译的 TypeScript 契约)*  
**Dependencies & Siblings:** [01-component-bus-aggregate.md](01-component-bus-aggregate.md) · [02-component-spec.md](02-component-spec.md) · [01-memory-survey-mining.md](../coworkers/01-memory-survey-mining.md) · [New Era Hub](../README.md)

---

## 1. 核心定位与 Ring 0 硬边界

### 1.1 一句话定义

> **Bus 是 Thylas 宿主内核（Kernel Ring 0）中唯一、不可绕过的确定性通信与治理脊柱：一切能力发现、状态快照读取、语义命令执行、逆操作撤销与领域事件流转，都必须经由 Bus 完成鉴权、策略判定、预算控制、防失控熔断与不可变审计落盘。**

### 1.2 严格的“Bus 管什么 / 坚决不管什么”切分

| Bus 负责（Ring 0 确定性内核职责） | Bus 坚决不管（外部职责） |
| --- | --- |
| **三通道统一路由**：Discovery/Snapshot、Command/Undo、Typed Event | **零模型推理、零规划编排**（Bus 内部永不调用 LLM；选什么组件/怎么拆任务归调用方、WAM 或二期 Meta Cognition） |
| **强制权限求值**：执行 `Self ∩ Workspace ∩ Project` 三层交集并在发现阶段前置过滤 | **不管组件业务状态存储**（领域状态与版本由各 `Component` 自持） |
| **策略驱动的执行治理**：读取 Component 客观 `EffectProfile`，判定 `AUTO_PASS / OPTIMISTIC_UNDO / DEFERRED_REVIEW / HARD_GATE` | **不管前端弹窗/UI 呈现样式**（Bus 只产出结构化回执与待办记录；UI 用 Toast、抽屉还是审批列表渲染与 Bus 无关） |
| **Undo Ledger & 幂等边界**：登记可逆操作的 `InverseHandle`，执行受并发保护的撤销 | **不管多步工作流与集合体语义**（多步编排与复合门面属于 `04-aggregate-spec.md`） |
| **事件防失控五护栏**：谓词过滤、时间窗合并、优先级、唤醒配额、因果环路熔断 | **不可被组件自修改**（Ring 0 代码与核心硬红线永不暴露为 Component Command） |
| **Append-Only 审计日志**：全链路 `traceId / correlationId / causationId` 落盘，为二期 Meta Cognition 与合规审计留唯读探针 | — |

### 1.3 与相邻架构的接口接缝
- **向下（`02-component-spec.md`）**：Bus 仅依赖 `ComponentInstance` 的 5 个标准原语（`inspect / health / snapshot / execute / lifecycle`）与 `EffectProfile / InverseHandle / EventDefinition`，不假设任何组件内部实现；
- **向上（Line 2 `Coworker` & `Human UI`）**：对外暴露唯一渐进交互面：`discover` → `describe` → `snapshot` / `invoke` / `undo` / `resolveGate`；
- **向二期（Meta Cognition）**：仅通过只读 `AuditLog` 与事件流向外输出客观观测数据（Phase 1 严禁在 Bus 内写任何元认知调控逻辑）。

---

## 2. 总体拓扑：三条逻辑通道 + 两个内核账本

```mermaid
flowchart TB
  subgraph Callers["Callers (Uniform Actor Identity)"]
    H["Human UI / Projection"]
    CW["Coworker Runtime (Line 2)"]
    AW["Aggregate Wiring (Event-Driven)"]
  end

  subgraph Bus["Thylas Bus · Kernel Ring 0 (100% Deterministic)"]
    direction TB
    CH1["Channel 1 · Discovery & Snapshot\nbus.discover · bus.describe · bus.snapshot(ifNoneMatch)"]
    CH2["Channel 2 · Command, Governance & Undo\nbus.invoke · bus.undo · bus.resolveGate"]
    CH3["Channel 3 · Typed Event Router\nFilter · Coalesce · Priority · Wakeup Budget · Cycle Breaker"]

    AUTH["AuthZ Engine\nSelf ∩ Workspace ∩ Project"]
    GOV["Governance Policy Engine\nAUTO_PASS · OPTIMISTIC_UNDO · DEFERRED_REVIEW · HARD_GATE"]
    UNDO["Undo Ledger\n(InverseHandle + Revision Guard)"]
    AUDIT["Append-Only Provenance & Audit Log\n(Phase 2 Meta-Cognition Read-Only Tap)"]
  end

  subgraph Comps["Registered ComponentInstances (02-component-spec)"]
    C1["core.thread"]
    C2["core.purpose-doc"]
    C3["core.files / core.note"]
    C4["connector.google-calendar"]
    C5["mcp-bridged / custom"]
  end

  H & CW & AW <--> CH1 & CH2
  CH1 --> AUTH
  CH2 --> AUTH --> GOV
  GOV --> UNDO
  CH1 & CH2 & CH3 --> AUDIT
  CH2 -->|"Emitted Events"| CH3
  CH3 -->|"Budgeted Delivery"| CW & AW & H
  CH1 & CH2 <--> C1 & C2 & C3 & C4 & C5
```

| 通道 / 账本 | 对外原语 | 核心职责 |
| --- | --- | --- |
| **Channel 1 · Discovery & Snapshot** | `bus.discover(filter, actor)`<br>`bus.describe(id, depth, filter, actor)`<br>`bus.snapshot(id, options, actor)` | 按权限过滤的渐进能力发现，以及受鉴权保护的确定性快照与 `ifNoneMatch` 零载荷新鲜度探测（直接服务 Line 2 `Reference-Anchored Memory` 与 Chat MVP `ContextSnapshot`） |
| **Channel 2 · Command & Undo** | `bus.invoke(envelope)`<br>`bus.undo(undoId, actor)`<br>`bus.resolveGate(gateId, decision, actor)` | 穿过 7 步确定性内核管线执行原子命令；管理 `OPTIMISTIC_UNDO` 撤销回滚与 `HARD_GATE` 显式授权续跑 |
| **Channel 3 · Typed Event Router** | `bus.subscribe(rule, actor)`<br>`bus.unsubscribe(subId, actor)` | 仅接受来自 Component 执行回执、健康跃迁与 Bus 内核的合法事件；经由 5 道防失控护栏分发给订阅者 |
| **Ledger A · Undo Ledger** | 内核管理，经 `bus.undo` 消费 | 记录所有 `OPTIMISTIC_UNDO`（及可选其他可逆写）产生的 `InverseHandle`、有效态与冲突态 |
| **Ledger B · Append-Only Audit Log** | 只追加、只读查询 | 不可变因果审计账本，记录每一次调用、拒绝、门禁、撤销、事件丢弃与环路熔断 |

---

## 3. 统一调用者身份（`Actor`）与三层权限交集

### 3.1 四类标准化 `Actor`

每一笔进入 Bus 的请求都必须携带经宿主认证层签发的强类型 `Actor`（绝不由模型在 Prompt 里自填伪造）：

| `actor.kind` | 代表主体 | 权限求值原则 |
| --- | --- | --- |
| **`human`** | 已登录的 Thylas 人类用户 | 依据其在目标 `Workspace / Project` 中的成员角色（Owner / Editor / Viewer）放行 |
| **`coworker`** | 持久 Coworker 或临时 Worker 的某次 Run | 严格执行 **三层权限交集**（见 §3.2），且叠加该 Run 的调用预算 |
| **`aggregate_wiring`** | 由 Bus Event 触发的 Aggregate 声明式连线动作 | **严禁权限提权**：取 `AggregateManifestGrants ∩ TriggeringActorGrants`（绝不允许低权用户发一个事件，借 Aggregate 身份跑出高权命令） |
| **`system`** | 宿主后台例行任务（如健康探针、过期清理） | 仅允许在宿主白名单内执行固定系统维护命令 |

### 3.2 三层权限交集与“发现即过滤”

对所有 `coworker` 调用，Bus 在每次请求实时计算有效权限（绝不信任过时缓存）：

$$\text{EffectiveGrants}(\text{Coworker}, W, P) = \text{SelfCapabilities}(\text{Coworker}) \cap \text{WorkspaceGrants}(W) \cap \text{ProjectGrants}(P)$$

权限粒度支持三级匹配（优先级由细到粗）：
1. **实例 + 命令级**：`cmp-gcal-1:gcal.list_events`
2. **类型 + 模式级**：`core.purpose-doc:read`、`core.note:propose`、`core.note:mutate`
3. **作用域级**：限制只能触达当前 `workspaceId` / `projectId` / `threadId` 或 `coworker-private(self)` 内的组件实例。

**发现即过滤（Zero-Leak Discovery）**：
- `bus.discover()` 返回的 `L0` 卡片列表**只包含该 `Actor` 至少拥有 `read` 或 `snapshot` 权限的组件**；
- `bus.describe('L1' | 'L2')` 返回的 `commands[]` **仅保留当前 `Actor` 有权调用（含 `HARD_GATE` 条件下可申请）的命令**；
- 无权访问的组件对 Coworker 表现为“不存在”，既省上下文 Token，又杜绝盲扫越权探测。

---

## 4. 治理与放行引擎（正式拆解 Human Approval 存疑）

> **设计出发点（回应创始人对 Human Approval 的存疑）**：  
> 早期架构习惯把“凡写操作必弹人工审批”当作安全万能药，结果造成两大灾难：**（1）审批疲劳**（人类被迫对 95% 低风险改动点确定，最终盲点放行反而更不安全）；**（2）自主性坍塌**（长程 Coworker 动辄卡死等待弹窗，退化为带按钮的命令行）。  
>   
> 在 `02-component-spec.md` 把审批从 Component 彻底剥离、只保留客观 **`EffectProfile` + `InverseHandle`** 之后，Bus 的核心治理哲学正式确立为：  
> **“默认靠可逆性（Optimistic + Undo）释放自主推进力，靠分区与提案吸收不确定性，把真正打断人类的 `HARD_GATE` 严格压缩到极少数不可逆/越界物理动作。”**

### 4.1 四种确定性执行姿态（`GovernanceMode`）

Bus 的 `GovernancePolicyEngine` 是纯确定性策略函数：输入 `(Actor, ComponentCard, CommandDefinition, BudgetState, ActiveLeases, PolicyProfile)`，输出以下四种执行姿态之一：

| 姿态 | 运行行为 | 典型适用场景 | 人类被打断？ |
| --- | --- | --- | --- |
| **`1. AUTO_PASS`**<br>直接静默放行 | 立即执行，记审计日志，无额外动作 | 所有 `mutation: 'none'` 只读查询（`gcal.list_events`、`files.read_slice`、`purpose.read`）；人类本人发起的常规 UI 操作；命中有效 `ScopedLease` 的命令 | **否（零摩擦）** |
| **`2. OPTIMISTIC_UNDO`**<br>先执行 + 留撤销句柄<br>*(写操作默认主力！)* | 立即放行执行；强制校验 Component 返回有效 `InverseHandle`；登记入 **Undo Ledger** 并发出轻量可撤销通知事件。用户可随时一键 `bus.undo(undoId)` | `reversibility: 'reversible'` 且 `mutation: 'local' | 'shared'` 且 `cost: 'free' | 'low'`（如：`note.create/update`、`files.rename`、`thread.bind_context`、Coworker 写 `Feedback Zone`、受信任工作区内更新 `core.purpose-doc`） | **否（事后可一键反悔）** |
| **`3. DEFERRED_REVIEW`**<br>非阻塞提案 / 队列复核 | 不弹窗打断人类，不立即落盘主干：将调用转为结构化待复核条目进入异步 Review Queue（或交由已配置的第三者校验规则/Steward 复核） | `mode: 'propose'`；或 `mutation: 'shared'` 且 `reversibility: 'compensatable'`；或项目明确把某类共享硬约束（如 `Constraint Zone` / `core.purpose-doc`）设为“提案制” | **否（异步批量看，不卡流）** |
| **`4. HARD_GATE`**<br>硬门禁（挂起等待显式授权） | 暂停本次执行，将 `CommandEnvelope` 冻结为 `pending_gate`，返回 `{ status: 'pending_gate', gateId }`；必须等待人类（或显式授权策略）调用 `bus.resolveGate` 批准后才续跑 | **仅限四类高危边界**：<br>① `mutation: 'external'` 且 `reversibility: 'irreversible'`（对外发邮件/删外部数据/未知 MCP 写工具）；<br>② `cost: 'high'` 或突破预算硬红线；<br>③ 任何 `irreversible` 的核心资产删除；<br>④ **Ring 0 自我指涉红线**（见 §4.4） | **是（真正稀缺且有意义的确认）** |

### 4.2 默认策略矩阵（`Balanced` 推荐档位，针对 `coworker` 调用）

用户可在 Settings 中按 Workspace / Project 自由切换三套预设信任档位（`Conservative` / `Balanced [默认]` / `Autonomous`），或按组件覆盖规则，**无需改动任何 Component 代码**：

| `mutation` \ `reversibility` | `reversible`（带 `InverseHandle`） | `compensatable`（仅可补偿） | `irreversible`（不可逆） |
| --- | --- | --- | --- |
| **`none`（只读）** | `AUTO_PASS` | `AUTO_PASS` | `AUTO_PASS` |
| **`local`（局部/草稿/提案）** | `OPTIMISTIC_UNDO` | `OPTIMISTIC_UNDO` | `DEFERRED_REVIEW` *(注：仅 append-only 审计快照如 `thread.capture_snapshot` 豁免为 `AUTO_PASS`)* |
| **`shared`（共享工作区真相）** | `OPTIMISTIC_UNDO` *(若 `Conservative` 档则升为 `DEFERRED_REVIEW`)* | `DEFERRED_REVIEW` | `HARD_GATE` |
| **`external`（越出 Thylas 外部系统）** | `DEFERRED_REVIEW` *(若有 `ScopedLease` 则 `OPTIMISTIC_UNDO`)* | `HARD_GATE` | **`HARD_GATE`** |

> **成本覆写规则**：任意单元格若 `cost === 'high'` 或当前 Run 剩余预算不足以覆盖预估成本，自动抬升一级（最高至 `HARD_GATE`）；若超过 Workspace 硬预算上限则直接 `DENY (budget_exceeded)`。

### 4.3 `ScopedLease`（作用域临时授权）—— 根治“同类动作重复弹窗”
当某次调用命中 `HARD_GATE` 时，人类调用 `bus.resolveGate(gateId, ...)` 批准时不仅有“批准这一次（`once`）”，还可以顺手签发一张有边界的 **`ScopedLease`**：
- 精确限定：`{ actorId, targetComponentId | componentKind, commandIds[], scope, maxUses?, maxCost?, expiresAt }`；
- 例：用户在当前 Thread 批准外部 GitHub MCP 写草稿 PR 一次，顺手选“本 Thread 内允许最多 5 次、2 小时有效” → 后续 4 次同类调用自动转为 `AUTO_PASS`（仍记全量审计日志），到期或用尽自动回收，人类随时可一键吊销。

### 4.4 三条 Ring 0 不可覆盖安全红线（任何策略档位与 Lease 均不可豁免）
1. **禁止自批自授（No Self-Mutation of Authority）**：无论策略设得多宽松，只要 `actor.kind === 'coworker'` 且目标命令试图修改该 Coworker 自身的 `SelfCapabilities`、风险档位、预算上限或审计配置，Ring 0 强制判为 **`HARD_GATE`**（或直接拒绝）。
2. **`OPTIMISTIC_UNDO` 逆句柄诚实校验**：若策略判定为 `OPTIMISTIC_UNDO`，但 Component 声明了 `reversibility: 'reversible'` 却在执行后未返回有效 `InverseHandle`，Bus 记录合规告警（`missing_inverse_violation`）并自动将该命令在运行时降级标记为 `compensatable`（防止虚假可逆声明蒙混过关）。
3. **跨租户与凭据越界绝对拒绝**：越出 `EffectiveGrants` 的调用永远返回 `policy_denied`，不进入 `HARD_GATE`（绝不允许靠“弹窗诱导用户点通过”绕过工作区权限隔离）。

---

## 5. Channel 2：Command 确定性七步管线与 `bus.undo` 闭环

### 5.1 `bus.invoke(envelope)` 七步确定性管线（不可跳过任一步）

```mermaid
sequenceDiagram
  participant Caller as Caller (Actor)
  participant Bus as Thylas Bus (Ring 0)
  participant Auth as 3-Way AuthZ & Budget
  participant Gov as Governance Engine
  participant Comp as Target ComponentInstance
  participant Undo as Undo Ledger
  participant Audit as Append-Only Audit Log
  participant Evt as Event Router

  Caller->>Bus: CommandEnvelope (actor, targetId, commandId, args, idempotencyKey, correlationId)
  Bus->>Bus: 1. Target Lookup & Health Pre-Check (exists? active?)
  Bus->>Bus: 2. Bus-Level Idempotency & Gate Replay Check
  Bus->>Auth: 3. Evaluate EffectiveGrants (Self ∩ W ∩ P) & Budget Ceiling
  alt Denied / Out of Budget
    Auth->>Audit: Append denied entry
    Auth-->>Caller: ExecutionReceipt { status: 'denied', error }
  else Authorized
    Auth->>Gov: 4. Evaluate EffectProfile + Leases + PolicyProfile + Ring 0 Rules
    alt HARD_GATE
      Gov->>Audit: Append gate_opened entry
      Gov-->>Caller: ExecutionReceipt { status: 'pending_gate', gateId }
    else DEFERRED_REVIEW
      Gov->>Audit: Append deferred_review entry
      Gov-->>Caller: ExecutionReceipt { status: 'deferred_review', reviewId }
    else AUTO_PASS or OPTIMISTIC_UNDO
      Gov->>Comp: 5. component.execute(commandId, args, { idempotencyKey, expectedRevision, timeoutMs, signal })
      Comp-->>Bus: CommandResult { ok, revision, data, inverse?, events? }
      opt ok && inverse present
        Bus->>Undo: 6a. Register UndoRecord (undoId, inverse, expiresAt)
      end
      Bus->>Audit: 6b. Append immutable receipt & provenance record
      opt ok && events present
        Bus->>Evt: 7. Publish ComponentDomainEvents (with correlationId + causationId + depth+1)
      end
      Bus-->>Caller: ExecutionReceipt { status: 'executed', result, undoId?, traceId }
    end
  end
```

### 5.2 Bus 幂等 vs Component 幂等的分工
- **Bus 侧幂等**（按 `(actor.id, targetId, commandId, idempotencyKey)`）：防止网络重发在到达 Component 之前重复创建两条 `pending_gate` 或两次扣减预算；若上次同 Key 调用处于 `pending_gate`，重试直接返回同一个 `gateId`；
- **Component 侧幂等**（按 `02-component-spec.md` §7.1）：保证原子状态写入与外部副作用不重复落盘；两层共用同一个 `idempotencyKey`。

### 5.3 `bus.undo(undoId, actor)` 并发安全回滚闭环
1. **查账与鉴权**：在 Undo Ledger 中定位 `undoId`，核验调用者为原发起者、Workspace Owner，或具备对应组件 `mutate` 权限的主体；确认该条记录当前状态为 `available`（尚未被撤销或过期）；
2. **受控派发 `InverseHandle`**：Bus 构造内部回滚 `CommandEnvelope`，**强制带上 `inverse.expectedRevision`** 与新的 `idempotencyKey: "undo:" + undoId`，调用目标 Component；
3. **两条确定性分支**：
   - **回滚成功（`ok: true`）**：将 UndoRecord 状态更新为 `undone`（并记录若逆操作本身又返回了二次 `inverse`，可作为 `redoId` 挂接！），记审计日志，广播 `bus.command_undone` 事件；
   - **并发冲突（`error.kind === 'conflict'`）**：说明撤销期间已有更新的写入推进了 `revision`；Bus **绝不尝试剥掉 `expectedRevision` 强制覆写**，而是将 UndoRecord 标为 `stale_conflict`，原样返回 `currentRevision` 与冲突明细，由人类或调用方决定补偿方案。

---

## 6. Channel 3：`Event Channel` 与五道防失控护栏

事件通道只接受三类合法事件源：**（1）Component `execute()` 成功返回的 `events[]`；（2）Component `health()` 状态跃迁事件；（3）Bus 内核治理/异常事件（如 `bus.gate_opened`、`bus.gate_resolved`、`bus.command_undone`、`bus.cycle_broken`）**。严禁任意 Coworker 伪造伪系统事件注入通道。

每一条事件在送达任何订阅者之前，必须依次通过五道确定性护栏：

| 护栏 | 机制细节 | 解决的问题 |
| --- | --- | --- |
| **1. 确定性谓词过滤**<br>*(Predicate Filter)* | 订阅规则声明纯字段匹配条件：`eventTypes[]`、`sourceComponentIds?`、`sourceKinds?`、`scope` 及可选轻量字段等值匹配。**零 LLM 成本、零正则回溯风险** | 避免无关事件唤醒昂贵的 Coworker Runtime |
| **2. 时间窗合并**<br>*(Coalescing)* | 订阅规则可配置 `coalesceWindowMs`（如 `2000ms`）；Bus 读取 Component 在 `L2` 声明的 `coalesceKey`（若无则按 `(sourceComponentId, eventType)` 合并），将窗口内连发事件折叠为 1 条带 `mergedCount` 与最新 `payload` 的事件 | 解决批量上传 30 个文件或高频编辑时引发 30 次重复唤醒风暴 |
| **3. 三级优先级调度**<br>*(Priority Queue)* | `P0（Critical）`：门禁回执、环路熔断、组件健康降级；<br>`P1（Interactive）`：人类交互引发的状态变更、撤销完成；<br>`P2（Background）`：后台观察与低优同步事件 | 防止低优后台噪音饿死人类审批回执与告警 |
| **4. 订阅者唤醒配额**<br>*(Wake-up Budget)* | 为每个 `coworker` / `aggregate_wiring` 订阅者维护滑动窗口令牌桶（默认如 `maxWakeupsPerMinute: 12`、`maxWakeupsPerHour: 120`）。**超限时绝不静默丢弃**：事件转入该订阅者的 `deferred_inbox`（静默待办队列），待窗口恢复或下次显式唤醒时批量消化，并写审计记录 `event_throttled` | 防止事件洪峰烧干模型 Token 账单 |
| **5. 因果链与环路熔断**<br>*(Cycle Breaker)* | 每条事件携带 `{ correlationId, causationId, causationDepth, visitedEdges[] }`（边记为 `sourceComponentId:eventType -> subscriberId`）。一旦满足任一条件立即熔断：<br>• `causationDepth > maxDepth`（默认 `8`）；<br>• `visitedEdges` 中同一条因果边在同一次 `correlationId` 内出现重复（检测到 `A → B → A` 闭环）。<br>熔断后停止投递、写入不可变审计日志并向人类/观测面发射 `P0` 告警 `bus.cycle_broken` | 从物理上根除多组件/多 Coworker 联动死循环 |

---

## 7. 三个端到端推演（验证无矛盾、无死角）

### 推演 1：日常知识工作（`AUTO_PASS` + `ifNoneMatch` 零载荷 + `OPTIMISTIC_UNDO` 零弹窗）
1. Research Coworker 准备更新调研笔记，先通过 `bus.snapshot('cmp-purpose-p1', { ifNoneMatch: 'v4' }, actor)` 验证它记忆里锚定的 `v4` 是否过期 → Component 秒回 `{ notModified: true, revision: 'v4' }`，零正文开销；
2. Coworker 调 `bus.invoke` 执行 `gcal.list_events` → `mutation: 'none'` → Bus 判 **`AUTO_PASS`** 静默放行；
3. Coworker 调 `bus.invoke` 执行 `note.update_section`（`shared + reversible + keyed + free`）→ Balanced 策略判 **`OPTIMISTIC_UNDO`** → 立即执行成功，返回 `revision: 'v9'` 与 `inverse`，Bus 登记 `undoId: 'undo-881'` 并给 UI 推一条轻量可撤销动态，**全程零弹窗打断用户**；
4. 10 分钟后用户觉得这段改得不满意，点击“撤销” → 调 `bus.undo('undo-881', humanActor)` → 若笔记仍在 `v9`，精准回退至 `v8`；若期间用户自己又改到了 `v10`，组件返回 `conflict (currentRevision: 'v10')`，Bus 诚实告知“该笔记已有更新改动，未强行覆盖”。

### 推演 2：未知外部 MCP 写工具（保守 `EffectProfile` + `HARD_GATE` + `ScopedLease`）
1. 用户挂载了一个第三方 Linear/GitHub MCP Server；其 `create_issue` 工具未提供 annotations → 按 `02-component-spec.md` §8.2 保守映射为 `mutation: 'external', reversibility: 'irreversible', idempotency: 'non_idempotent'`；
2. Coworker 调 `bus.invoke` 创建 Issue → Bus 鉴权通过，Governance Engine 命中 `external + irreversible` → 判 **`HARD_GATE`**，返回 `{ status: 'pending_gate', gateId: 'gate-42' }`，发出 `P0` 事件 `bus.gate_opened`；
3. 用户查看参数无误后批准 `gate-42`，并勾选“本 Thread 允许该 Coworker 最多再建 3 条 Issue（1 小时有效）” → Bus 签发 `ScopedLease` 并立即续跑 `gate-42`，返回最终执行回执；后续 3 条同类建单不再重复弹窗。

### 推演 3：组件联动共振（`Cycle Breaker` 熔断）
1. 某 Aggregate 误配两条连线：`note.updated` 触发 `purpose.propose_patch`，而 `purpose.proposal_created` 又触发在 `note` 里追加一条日志（引发 `note.updated`）；
2. 第 1 圈：`depth=1`（`note→purpose`）→ `depth=2`（`purpose→note`）→ 准备触发第 2 次 `note→purpose` 时，Bus 检测到 `visitedEdges` 重复出现 `cmp-note:note.updated -> sub-agg-1`；
3. Ring 0 立即触发 **Cycle Breaker**：丢弃循环投递、冻结该异常订阅、写入 `audit_log` 并发出 `P0` 告警 `bus.cycle_broken`，零死循环、零账单爆炸。

---

## 8. 完整 TypeScript 共享契约（`src/lib/bus.ts` 零依赖蓝图）

严格复用 `./component.ts`，前后端共享零外部依赖：

```ts
/**
 * Unified canonical contract for Thylas Bus (Line 1 · Unit 2 · v1.0).
 * Pure shared contract depending ONLY on `./component.ts`.
 */
import type {
  CommandMode,
  CommandResult,
  ComponentCard,
  ComponentContract,
  ComponentDomainEvent,
  ComponentError,
  ComponentIndex,
  ComponentScope,
  ComponentSnapshot,
  EffectProfile,
  InverseHandle,
  SnapshotOptions,
} from './component.ts';

export type Actor =
  | { kind: 'human'; userId: string; role: 'owner' | 'editor' | 'viewer' }
  | { kind: 'coworker'; coworkerId: string; runId: string; temporary?: boolean }
  | { kind: 'aggregate_wiring'; aggregateId: string; subscriptionId: string; triggeredBy: { kind: 'human' | 'coworker' | 'system'; id: string } }
  | { kind: 'system'; service: string };

export type GrantRule = {
  /** Exact instanceId, componentKind, or '*' */
  target: string;
  /** Exact commandId, mode ('read' | 'propose' | 'mutate'), 'snapshot', or '*' */
  allow: string[];
  scope: ComponentScope;
};

export type EffectiveGrants = {
  actorKey: string;
  rules: GrantRule[];
  computedAt: string;
};

export type PolicyProfile = 'conservative' | 'balanced' | 'autonomous';

export type GovernanceMode =
  | 'AUTO_PASS'
  | 'OPTIMISTIC_UNDO'
  | 'DEFERRED_REVIEW'
  | 'HARD_GATE'
  | 'DENY';

export type GovernanceDecision = {
  mode: GovernanceMode;
  reason: string;
  matchedRule: string;
  /** True if decision was forced by a Ring 0 non-overridable invariant. */
  ring0Enforced: boolean;
  leaseIdUsed?: string;
};

export type ScopedLease = {
  id: string;
  grantedByUserId: string;
  actorId: string;
  targetFilter: { componentId?: string; componentKind?: string };
  commandIds: string[];
  scope: ComponentScope;
  maxUses?: number;
  usedCount: number;
  expiresAt: string;
  revokedAt?: string;
};

export type DiscoverFilter = {
  scope?: ComponentScope;
  kinds?: string[];
  tags?: string[];
  projectableOnly?: boolean;
  includeDegraded?: boolean;
};

export type CommandEnvelope = {
  actor: Actor;
  targetId: string;
  commandId: string;
  args: Record<string, unknown>;
  idempotencyKey: string;
  expectedRevision?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Causal tracing for audit & cycle detection */
  traceId: string;
  correlationId: string;
  causationId?: string;
  /** Optional provenance anchor linking back to Chat MVP ContextSnapshot or Memory */
  contextSnapshotId?: string;
};

export type ExecutionReceipt<T = unknown> =
  | {
      status: 'executed';
      traceId: string;
      governance: GovernanceDecision;
      result: Extract<CommandResult<T>, { ok: true }>;
      undoId?: string;
      replayed?: boolean;
    }
  | {
      status: 'failed';
      traceId: string;
      governance: GovernanceDecision;
      error: ComponentError;
    }
  | {
      status: 'denied';
      traceId: string;
      governance: GovernanceDecision;
      error: { kind: 'policy_denied' | 'budget_exceeded'; message: string };
    }
  | {
      status: 'pending_gate';
      traceId: string;
      governance: GovernanceDecision;
      gateId: string;
      summary: string;
      effect: EffectProfile;
    }
  | {
      status: 'deferred_review';
      traceId: string;
      governance: GovernanceDecision;
      reviewId: string;
      summary: string;
    };

export type GateResolution =
  | { decision: 'approve_once'; note?: string }
  | {
      decision: 'approve_with_lease';
      lease: Omit<ScopedLease, 'id' | 'grantedByUserId' | 'usedCount' | 'revokedAt'>;
      note?: string;
    }
  | { decision: 'reject'; reason: string };

export type UndoRecordStatus = 'available' | 'undone' | 'stale_conflict' | 'expired';

export type UndoRecord = {
  id: string;
  traceId: string;
  targetId: string;
  originalCommandId: string;
  actorId: string;
  inverse: InverseHandle;
  status: UndoRecordStatus;
  createdAt: string;
  expiresAt?: string;
  resolvedAt?: string;
  redoId?: string;
};

export type UndoReceipt =
  | { ok: true; undoId: string; newRevision?: string; redoId?: string }
  | {
      ok: false;
      undoId: string;
      kind: 'not_found' | 'already_resolved' | 'policy_denied' | 'stale_conflict' | 'failed';
      message: string;
      currentRevision?: string;
    };

export type EventPriority = 'P0' | 'P1' | 'P2';

export type BusEventEnvelope = {
  id: string;
  type: string;
  priority: EventPriority;
  sourceComponentId: string;
  sourceKind: string;
  scope: ComponentScope;
  occurredAt: string;
  payload: unknown;
  /** Coalescing metadata when multiple bursts were folded */
  mergedCount?: number;
  /** Causal chain & cycle-breaker tracking */
  correlationId: string;
  causationId: string;
  causationDepth: number;
  visitedEdges: string[];
};

export type SubscriptionPredicate = {
  eventTypes: string[];
  sourceComponentIds?: string[];
  sourceKinds?: string[];
  scope?: ComponentScope;
  /** Deterministic exact equality checks on top-level payload keys */
  payloadEquals?: Record<string, string | number | boolean>;
};

export type SubscriptionRule = {
  id: string;
  subscriberId: string;
  subscriberKind: 'coworker' | 'aggregate_wiring' | 'ui_stream' | 'system';
  predicate: SubscriptionPredicate;
  coalesceWindowMs?: number;
  maxWakeupsPerMinute?: number;
  handler: (event: BusEventEnvelope) => Promise<void> | void;
};

export type AuditLogEntry = {
  seq: number;
  at: string;
  kind:
    | 'discover'
    | 'snapshot'
    | 'command_executed'
    | 'command_failed'
    | 'command_denied'
    | 'gate_opened'
    | 'gate_resolved'
    | 'deferred_review'
    | 'undo_executed'
    | 'undo_conflict'
    | 'event_delivered'
    | 'event_throttled'
    | 'cycle_broken'
    | 'missing_inverse_violation';
  traceId: string;
  correlationId: string;
  causationId?: string;
  actor: Actor;
  targetId?: string;
  commandId?: string;
  mode?: CommandMode;
  effect?: EffectProfile;
  governanceMode?: GovernanceMode;
  summary: string;
  meta?: Record<string, unknown>;
};

/** Uniform Ring 0 Bus interface exposed to UI, Coworkers (Line 2), and Aggregates. */
export interface ThylasBus {
  // Channel 1 · Discovery & Snapshot
  discover(filter: DiscoverFilter, actor: Actor): Promise<ComponentCard[]>;
  describe(targetId: string, depth: 'L0', actor: Actor): Promise<ComponentCard | null>;
  describe(targetId: string, depth: 'L1', actor: Actor): Promise<ComponentIndex | null>;
  describe(
    targetId: string,
    depth: 'L2',
    actor: Actor,
    filter?: { commandIds?: string[]; eventTypes?: string[] },
  ): Promise<ComponentContract | null>;
  snapshot<T = unknown>(
    targetId: string,
    options: SnapshotOptions | undefined,
    actor: Actor,
  ): Promise<{ ok: true; snapshot: ComponentSnapshot<T> } | { ok: false; error: ComponentError | { kind: 'policy_denied'; message: string } }>;

  // Channel 2 · Command, Governance & Undo
  invoke<T = unknown>(envelope: CommandEnvelope): Promise<ExecutionReceipt<T>>;
  undo(undoId: string, actor: Actor): Promise<UndoReceipt>;
  resolveGate(gateId: string, resolution: GateResolution, actor: Extract<Actor, { kind: 'human' }>): Promise<ExecutionReceipt>;
  revokeLease(leaseId: string, actor: Extract<Actor, { kind: 'human' }>): Promise<boolean>;

  // Channel 3 · Typed Event Channel
  subscribe(rule: SubscriptionRule, actor: Actor): { subscriptionId: string };
  unsubscribe(subscriptionId: string): void;

  // Read-Only Audit & Undo Inspection (Phase 2 Meta-Cognition Tap Seam)
  queryAuditLog(filter: { correlationId?: string; targetId?: string; sinceSeq?: number; limit?: number }): Promise<AuditLogEntry[]>;
  listUndoRecords(filter: { targetId?: string; status?: UndoRecord['status'] }): Promise<UndoRecord[]>;
}
```

---

## 9. 工程落地结构与 Ring 0 不变量验收红线

### 9.1 推荐代码落位
```text
src/lib/bus.ts                      ← §8 纯共享契约（零外部依赖，仅 import ./component.ts）
server/bus/
├── bus.ts                          ← ThylasBus 主调度实现（7 步确定性管线）
├── authz.ts                        ← 三层权限交集求值 + Zero-Leak 发现过滤 + 防 Aggregate 提权
├── governance.ts                   ← 四态策略矩阵 + 三档预设 + ScopedLease + Ring 0 三条硬红线
├── undoLedger.ts                   ← UndoRecord 账本 + 受 expectedRevision 保护的回滚编排
├── eventRouter.ts                  ← 5 道防失控护栏（过滤/合并/优先级/令牌桶配额/因果环路熔断）
├── auditLog.ts                     ← Append-Only 不可变审计账本（本地 SQLite/Postgres + 内存测试版）
└── bus.test.ts                     ← Ring 0 10 条强制不变量单测套件
```

### 9.2 Ring 0 强制单测红线（10 条必过不变量）
1. **Zero-Leak 发现隔离**：无权访问某组件或某写命令的 Coworker 调用 `discover()` / `describe()` 时，该项绝不出现在返回清单中；
2. **三层交集收窄**：当 `WorkspaceGrants` 撤销某项权限但 `SelfCapabilities` 仍持有时，调用必返 `policy_denied`；
3. **防 Aggregate 提权**：低权 `human/coworker` 触发的 `aggregate_wiring` 动作无法借 Aggregate 身份执行超出触发源与清单交集的命令；
4. **Ring 0 自批红线**：Coworker 试图修改自身权限/配额时，即使在 `Autonomous` 档位也强制进入 `HARD_GATE`（`ring0Enforced: true`）；
5. **`OPTIMISTIC_UNDO` 闭环与假可逆检测**：可逆写操作零弹窗直接执行并签发 `undoId`；若组件漏返 `inverse`，审计记录 `missing_inverse_violation`；
6. **`bus.undo` 并发保护**：撤销遇更新 `revision` 时必返 `stale_conflict` 而不覆盖新状态；
7. **`HARD_GATE` + `ScopedLease` 完整流转**：`external + irreversible` 命中挂起 → `approve_with_lease(maxUses: 2)` 立即续跑 + 后续 2 次免弹窗 + 第 3 次重新挂起；
8. **事件时间窗合并**：窗口内 10 次同 `coalesceKey` 事件准确折叠为 1 条 `mergedCount: 10`；
9. **唤醒配额降级**：超出 `maxWakeupsPerMinute` 的事件转入 `deferred_inbox` 且写 `event_throttled`，不丢数据、不刷爆调用；
10. **因果环路熔断**：构造 `A → B → A` 订阅闭环与深度 > 8 的链式事件，均触发 `Cycle Breaker` 停止投递并发出 `P0` `bus.cycle_broken` 事件。

---

## 10. 与后续单元的衔接

至此，Line 1 三元架构的前两根柱子（**`02-component-spec.md`** + **`03-bus-spec.md`**）已完整闭环。下一步可自然推进：
- **Line 1 · Unit 3（`04-aggregate-spec.md`）**：基于本规范的 `ComponentInstance` + `ThylasBus`，定义 `Purpose Space`、`Project Workspace`、`Move UP Process` 等声明式集合体、连线清单与优雅降级语义；
- **或者先行编码验证最小竖切**：按 `02` + `03` 落地 `src/lib/{component,bus}.ts` + `server/components` + `server/bus` + 18 条合并单测，直接把现有 `core.purpose-doc` 与 `connector.google-calendar` 接上真总线跑通！
