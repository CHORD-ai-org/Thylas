# Component – Bus – Aggregate Architecture — Thylas 基础构成架构设计（Line 1 · Phase 1）

**Date:** 2026-12-27  
**Author / Origin:** ceaserzhao (CHORD AI) · New Era Line 1 Architecture Specification  
**Status:** `[P]` Phase 1 Canonical Architecture Draft *(路线 1 独立设计；与路线 2「Coworker Memory & Cognitive Architecture」保持松耦合接口边界；第一阶段不含元认知调控)*  
**Companion Docs:** [New Era Hub](../README.md) · [Work Agent System & Move UP](../00-work-agent-system-and-move-up.md) · [Coworker System Blueprint](../coworkers/SYSTEM-DESIGN.md) · [Live Connector Foundation](../connectors/CONNECTOR-FOUNDATION.md)

---

## 1. 设计动机与第一性原理

### 1.1 为什么从“独立上层子系统”转向 `Component – Bus – Aggregate`

在早期探索中，Thylas 曾将 `Purpose Space`、`Artifact`、外部连接器、流程系统等设计为彼此独立、地位不等的子系统；某些系统甚至天然凌驾于 Coworker 之上，成为硬编码的特权层。这种组织方式很快暴露出三个结构性瓶颈：

1. **特权固化与组合僵化**：每新增一种高阶机制（如新的研究工作台、项目拆分进程、文献维护空间），都要改写顶层架构并硬编码新的子系统胶水代码。
2. **能力暴露割裂**：本地文件、外部 OAuth 连接器（如 Google Calendar）、白板、Thread、Purpose Space 各自拥有不同的调用方式与权限语义，Coworker 无法用统一方式发现、理解和组合它们。
3. **难以支撑高 `Work Openness` 与 `Move UP`**：当任务开始前并不确定需要哪些能力时，系统必须允许工作环境按需装配，而不是把用户提前锁死在预设的静态子系统里。

因此，New Era 架构做出一次根本收敛：

> **Thylas 不再预设拥有特殊架构地位的上层子系统。系统的一切能力统一由 `Component`（组件）承载，经由唯一的 `Bus`（总线）进行发现、调用、治理与事件通信，并按工作目的动态组合为 `Aggregate`（集合体）。**

原有的 `Purpose Space`、`Project 工作台`、`Move UP 进程` 不再是“凌驾于 Coworker 之上的特权引擎”，而是**由标准组件与总线装配出的集合体实例**，交由一个或多个专职 Coworker（第三者模式）通过标准协议去操作和维护。

### 1.2 六条第一性原理（Architectural Invariants）

1. **去特权化（No Privileged Subsystems）**：除了宿主不可自改内核（Kernel Ring 0），所有业务能力、知识空间与外部连接都以平权的 `Component` 或 `Aggregate` 形态存在。
2. **统一协议 + 专属能力（Uniform Protocol, Specialized Command Library）**：所有 Component 遵守同一套基础描述、调用、权限与事件协议；各自的领域差异完全封装在其专属的 `Function / Command Library` 与内部状态中。
3. **总线为唯一脊柱（Bus as the Single Spine）**：任何 Component 之间的联动、任何 Coworker 对 Component 的读写，都必须穿过 `Bus`——严禁旁路直连存储、严禁通过前端 DOM 模拟操作。
4. **渐进式能力暴露（Progressive Disclosure for Discovery）**：系统绝不把所有组件的全部命令 Schema 一次性灌入模型上下文；Coworker 通过 `Bus` 按需分层发现（目录摘要 → 组件命令索引 → 单命令完整契约）。
5. **引用不复制（Reference, Not Copy）**：External Connector Component（如 Google Calendar / GitHub / 本地目录）与内部组件均通过可寻址标识按需读取与操作，避免隐式全量拷贝导致状态漂移。
6. **双线解耦（Line 1 ↔ Line 2 Clean Seam）**：本文档只定义“**系统如何组织、暴露、路由和治理能力**”（路线 1）；Coworker 内部如何记忆、思考、选型（路线 2）完全通过 §3 的标准总线契约与本层对接，互不侵入内部实现。

---

## 2. 核心本体：三元架构模型

```mermaid
flowchart TB
  subgraph Actors["Callers (Humans & Coworkers — Line 2 Seam)"]
    H["Human Surface\n(Thylas UI / Approval Gate)"]
    CW1["Domain Coworker\n(Research / Engineering)"]
    CW2["Steward Coworker\n(Third-Party Pattern · e.g. Purpose Steward)"]
  end

  subgraph Kernel["Thylas Bus & Kernel Ring 0 (Immutable Host Spine)"]
    DISC["Discovery Channel\n(bus.discover / component.describe)"]
    CMD["Command Channel\n(Schema · Idempotency · 3-Way Grant · Risk Gate · Undo)"]
    EVT["Event Channel\n(Typed Pub/Sub · Filter · Coalesce · Wake-up Budget)"]
    LOG["Append-Only Provenance & Audit Log\n(Phase 2 Meta-Cognition Tap Seam)"]
  end

  subgraph Aggs["Aggregates (Purpose-Driven Compositions)"]
    AGG1["Aggregate: Purpose Space\n(Purpose Doc + Proposal Queue + Thread Sub)"]
    AGG2["Aggregate: Project Workspace\n(Files + GCal Connector + Shared Threads + Boards)"]
    AGG3["Aggregate: Move UP Process\n(Thread + Stages/Checkpoints + Task Ledger)"]
  end

  subgraph Comps["Atomic Components (Uniform Protocol + Own Command Library)"]
    C1["Thread Component"]
    C2["Artifact / Note Component"]
    C3["Files / Library Component"]
    C4["GSC Knowledge Component"]
    C5["Connector Components\n(Google Calendar · GitHub · Local Dir)"]
    C6["State / Ledger / Stage Components"]
  end

  H <--> Kernel
  CW1 <--> Kernel
  CW2 <--> Kernel

  Kernel <--> AGG1
  Kernel <--> AGG2
  Kernel <--> AGG3

  AGG1 -.composes.-> C4
  AGG1 -.composes.-> C6
  AGG2 -.composes.-> C1
  AGG2 -.composes.-> C3
  AGG2 -.composes.-> C5
  AGG3 -.composes.-> C1
  AGG3 -.composes.-> C6

  Kernel <--> C1
  Kernel <--> C2
  Kernel <--> C3
  Kernel <--> C4
  Kernel <--> C5
  Kernel <--> C6

  CMD --> LOG
  EVT --> LOG
```

---

### 2.1 Component（组件）：最小能力与状态单元

> **权威规范指针**：本节为三元架构视角下的高层概览；关于 Component 的完整协议（蓝图/实例分离、5 基础原语、`snapshot` 确定性与 `ifNoneMatch` 新鲜度探测、**客观 `EffectProfile` 取代静态 `riskTier` 审批耦合**、`InverseHandle` 并发冲突保护、`Event Declarations`、`ProjectionSpec`、首批 5 个默认组件与 MCP 桥接），均以 **[`02-component-spec.md`](02-component-spec.md)（v1.0 统一设计规范）** 为唯一权威口径。

`Component` 是 Thylas 中具备清晰边界、独立状态（或无状态纯能力）与统一协议接口的最小构成单元。

#### 2.1.1 Component 的六要素结构

| 要素 | 含义 | 说明 |
| --- | --- | --- |
| **1. Identity & Address** | 全局唯一 `componentId` + 类型 `kind` + 实例归属 `scope`（`global / workspace / project / thread`） | 寻址永远基于 `componentId`，不依赖名称或 UI 路由 |
| **2. Descriptor（自描述清单）** | 面向人机可读的能力简介、适用边界（`for` / `notFor`）、标签与版本号 | 支撑 Coworker 在不读全部命令细节前判断相关性 |
| **3. State & Persistence** | 组件自有状态（或指向外部源的只读引用）与乐观并发版本 `revision` | 外部组件不强制复制到本地，遵循引用不复制 |
| **4. Command Library** | 组件暴露的一组强类型语义操作（Function / Command） | 每个命令自带输入/输出 Schema、风险等级、幂等性与可撤销语义 |
| **5. Event Declarations** | 该组件会向 Bus 发布的领域事件类型清单 | 例如 `files.uploaded`、`gcal.events_read`、`purpose.proposal_created` |
| **6. Lifecycle & Health** | 组件生命周期状态（`registered / active / degraded / paused / disposed`）与健康探测 | 例如 OAuth 过期时外部组件自动降级为 `degraded`，不拖垮所属 Aggregate |

#### 2.1.2 Component 的三类来源（共享同一协议）
1. **Native Core Components（原生核心组件）**：Thylas 内建的状态对象，如 `Thread`、`Artifact/Note`、`Files/Library`、`Board`、`Task Ledger`、`Stage/Checkpoint`、`GSC View`。
2. **External Connector Components（外部连接器组件）**：基于 [`CONNECTOR-FOUNDATION.md`](../connectors/CONNECTOR-FOUNDATION.md) 接入的外部世界接口（如已落地的 **Google Calendar 只读连接器**、未来的 GitHub / Drive / Notion / Obsidian / 本地目录），以及外部 MCP Server 适配器。
3. **Domain / Custom Components（领域扩展组件）**：特定工作场景或未来插件注册的专用能力（例如实验数据集评测器、财务表格校验器）。

#### 2.1.3 Command Library 的设计规范
每个 Component 内部维护自己的 `Command Library`，其中每条 Command 必须声明：
- **`commandId`**：规范化命名 `<componentKind>.<verb>`（如 `gcal.list_events`、`thread.bind_context`、`purpose.propose_patch`）。
- **`mode`**：`read`（只读查询）/ `propose`（生成待确认提案）/ `mutate`（状态变更）。
- **`riskTier`**：沿用四级风险分级：
  - `L0 · Read-Only`：无副作用查询，三层权限通过即放行；
  - `L1 · Reversible Local`：局部可逆写操作，必返回 `undoHandle`；
  - `L2 · Shared / Structural Mutation`：修改共享状态或装配 Aggregate（治理策略 `[Q · 待单列讨论]`：可按策略采用 Optimistic + Undo、规则放行或人工确认，**不在 Component 内写死人工审批**）；
  - `L3 · Destructive / External Side-Effect`：删除核心对象或不可逆外部写入（治理策略 `[Q · 待单列讨论]`，详见 [`02-component-spec.md`](02-component-spec.md) §4.2）。
- **`idempotency`**：写命令必须声明幂等策略（消费 `idempotencyKey`），确保重试绝不重复创建或重复修改。
- **`preconditions` & `failureModes`**：显式声明前置条件（如 OAuth Token 有效、目标处于 `active` 态）与结构化错误码，便于调用方恢复。

---

### 2.2 Bus（总线）：统一通信、路由与治理脊柱

> **权威规范指针**：本节为三元架构视角下的高层概览；关于 Bus 的完整协议（三通道 + 双账本、统一 `Actor` 与三层权限交集、**四态策略治理引擎 `AUTO_PASS / OPTIMISTIC_UNDO / DEFERRED_REVIEW / HARD_GATE` + `ScopedLease`（正式替代静态审批弹窗）**、`bus.undo` 并发保护、事件防失控五护栏与完整 TS 契约），均以 **[`03-bus-spec.md`](03-bus-spec.md)（v1.0 统一设计规范）** 为唯一权威口径。

`Bus` 是整个 Thylas 系统的单一通信与治理中枢。它不是简单的内存事件发射器，而是由**三条逻辑通道 + 一套不可绕过的确定性治理管线**组成。

#### 2.2.1 三条逻辑通道

| 通道 | 核心原语 | 职责 | 典型流量 |
| --- | --- | --- | --- |
| **1. Discovery Channel** | `bus.discover(filter)`<br>`bus.describe(componentId, depth)` | 按权限与 Scope 发现可见的 Component / Aggregate，并渐进式读取其 Command Library | Coworker 启动任务时查找当前工作区可用能力 |
| **2. Command Channel** | `bus.invoke(envelope)`<br>`bus.undo(undoHandle)` | 同步/异步路由语义命令调用，执行鉴权、风险门禁、幂等校验与结果回执 | `gcal.list_events`、`artifact.propose_edit`、`thread.create` |
| **3. Event Channel** | `bus.emit(event)`<br>`bus.subscribe(rule)` | 结构化领域事件广播、组件间松耦合联动、UI 实时增量刷新与受控唤醒 | `purpose.updated`、`stage.completed`、`connector.revoked` |

#### 2.2.2 Command Channel 确定性执行管线（Kernel Ring 0）

每一笔经由 `bus.invoke` 发出的调用——无论发起者是人类、业务 Coworker 还是专职 Steward Coworker——都必须顺序穿过以下七道关卡，**不可跳过任何一层**：

```mermaid
sequenceDiagram
  participant Caller as Caller (Coworker / Human / Aggregate)
  participant Bus as Thylas Bus (Kernel Ring 0)
  participant Auth as 3-Way Grant & Scope Gate
  participant Gate as Risk & Human Approval Gate
  participant Comp as Target Component
  participant Log as Append-Only Audit Log

  Caller->>Bus: CommandEnvelope (target, command, args, idempotencyKey, actor, contextSnapshotId)
  Bus->>Bus: 1. Validate Target Exists & Command Schema
  Bus->>Bus: 2. Check Idempotency Cache (return cached receipt if replayed)
  Bus->>Auth: 3. Enforce Self ∩ Workspace ∩ Project & Budget Quota
  alt Policy Denied
    Auth-->>Caller: ExecutionReceipt { ok: false, error: policy_denied }
  else Authorized
    Auth->>Gate: 4. Evaluate riskTier (L0 / L1 / L2 / L3)
    alt Requires Human Approval (L2/L3)
      Gate->>Log: Record ApprovalRequested (status: awaiting_human)
      Gate-->>Caller: ExecutionReceipt { status: pending_approval, approvalId }
    else Cleared
      Gate->>Comp: 5. Execute Command Handler (atomic)
      Comp-->>Bus: Result + New Revision + Optional UndoHandle + Emitted Events
      Bus->>Log: 6. Append Immutable Provenance Record
      Bus->>Bus: 7. Publish Emitted Events to Event Channel (Filtered + Budgeted)
      Bus-->>Caller: ExecutionReceipt { ok: true, data, revision, undoHandle, traceId }
    end
  end
```

#### 2.2.3 Event Channel 防失控护栏（沿用并下沉至 Bus 层）
因为组件与 Coworker 都可订阅 Bus 事件，Event Channel 必须在总线层内置五道防护：
1. **确定性谓词过滤**：事件路由先做零模型成本的字段匹配（`componentId`、`eventType`、`scope`），过滤无关噪音。
2. **时间窗合并（Coalescing）**：短时间内同一对象的连续变更合并为单条增量摘要。
3. **优先级调度**：审批回执、阻塞解除、错误告警优先于后台同步/观察类事件。
4. **唤醒与调用配额（Budget Enforcement）**：每个订阅者拥有单位时间唤醒上限，超限自动降级为静默待办记录。
5. **环路熔断（Cycle Breaker）**：通过 `causationId` / `correlationId` 链追踪事件因果深度；一旦检测到 `Comp A → Event → Comp B → Event → Comp A` 无限共振或超过最大因果深度，总线立即强制熔断并告警。

---

### 2.3 Aggregate（集合体）：围绕工作目的的可组合工作单元

> **权威规范指针**：本节为三元架构视角下的高层概览；关于 Aggregate 的完整协议（模板/实例分离、六要素、DAG 嵌套、原地 `attachMember/detachMember` 承接 Move UP/Down、Required/Optional 组合健康降级、Facade 保守效应聚合与 Saga 回滚、**以及 12.28《Thylas Work Model》完整映射**），均以 **[`04-aggregate-spec.md`](04-aggregate-spec.md)（v1.0 统一设计规范）** 为唯一权威口径。

单个 Component 往往只具备原子能力（如“读写一个 JSON”、“列出日历”、“管理一条对话”）。真正承载复杂工作形态的，是多个 Component 通过 Bus 连接关系组织而成的 **`Aggregate`（集合体）**。

#### 2.3.1 Aggregate 的定义与五个要素
`Aggregate` 不是一个把所有代码重新揉在一起的“大单体组件”，而是一份**声明式的组合契约（Composition Manifest）+ 共享边界**：

| 要素 | 含义 | 示例（以 `Purpose Space Aggregate` 为例） |
| --- | --- | --- |
| **1. Member Components** | 参与组合的 Component 实例引用列表（含角色名与健康要求：必需 / 可选） | `purposeDoc`（State Component，必需）+ `proposalQueue`（Candidate Component，必需）+ `projectThreads`（Thread Component，可选只读） |
| **2. Bus Wiring（总线连线）** | 成员之间通过 Event Channel 形成的内部响应与路由规则 | `thread.round_finished` → 通知 `Purpose Steward` 检查是否生成新提案；`proposal.accepted` → 触发 `purposeDoc.apply_patch` |
| **3. Shared Scope & Policy** | 集合体统一的作用域（Workspace / Project / Thread）、权限上限与配额池 | 归属单个 Project；默认只读暴露给项目内所有 Thread，仅允许 `Purpose Steward` 发提案、人类确认写入 |
| **4. Facade Commands（门面命令，可选）** | 将多个成员的联动操作封装成高阶复合命令，对外隐藏繁琐细节 | `purpose_space.read_overview`、`purpose_space.propose_update`、`purpose_space.rollback_version` |
| **5. Steward Assignment（专职职责挂载，可选）** | 显式声明由哪个/哪组 Coworker 负责日常维护该集合体（第三者设计模式） | 挂载 `Purpose Steward` Coworker；若未挂载则退化为纯手工维护（完美兼容对话 MVP 的 L1 模式！） |

#### 2.3.2 Aggregate 的关键特性
- **不破坏成员独立性**：组成 Aggregate 的成员 Component 依然保持自身清晰的接口与版本；某个可选外部组件（如 Google Calendar 连接过期）降级时，整个 Aggregate 保持可用并诚实标出降级项。
- **可嵌套与按需装配（支撑 `Move UP`）**：一个任务在 `L1` 时可能只绑定单个 `Thread Component`；当用户确认 **Move UP 到 L4** 时，系统在当前 Thread 内动态装配 `Stage/Checkpoint Component` + `Task Ledger Component`，原地升级为一个 `Move UP Process Aggregate`——**无需切换产品、无需迁移上下文**。
- **声明式模板复用**：高频验证有效的 Aggregate 组合可沉淀为可复用模板（`AggregateTemplate`），供不同 Workspace / Project 实例化。

---

## 3. 发现与交互协议：Line 1 与 Line 2 的唯一接口缝

路线 1（本文档）与路线 2（Coworker Memory & Cognitive Architecture）保持彻底解耦，双方**仅通过以下三段式渐进交互协议对话**：

```text
Step 1 · Discover (低 Token 目录扫描)
  Coworker ──▶ bus.discover({ scope, tags?, mode? })
  Bus      ──▶ 返回权限过滤后的 Component / Aggregate 摘要卡片（id, kind, blurb, health, commandCount）

Step 2 · Inspect (按需读取目标能力契约)
  Coworker ──▶ bus.describe(targetId, { depth: 'commands' | 'schema', commandIds? })
  Bus      ──▶ 返回该组件的 Command Library 摘要，或指定 1–3 个命令的完整 JSON Schema + riskTier + preconditions

Step 3 · Invoke & Observe (受控执行与回执)
  Coworker ──▶ bus.invoke({ targetId, commandId, args, idempotencyKey, contextSnapshotId, reasoningRef })
  Bus      ──▶ 返回确定性 ExecutionReceipt（结果 / revision / undoHandle / pending_approval / 结构化错误）
```

**这条接口缝的价值**：
- **对 Line 1 而言**：Bus 不关心调用方是人类、Claude/DeepSeek、WAM 还是带复杂记忆系统的 Coworker；只要发出合法 `CommandEnvelope`，总线就给出完全一致的鉴权、门禁、幂等与审计保障。
- **对 Line 2 而言**：Coworker 不必硬编码任何 Thylas 内部表结构或 UI 逻辑；它可以把“在什么任务下发现了哪个 Component、调用哪个 Command 成功/失败”作为经验写入自己的 Memory，从而越用越准。

---

## 4. 原有独立子系统与核心机制的拆解重装

下表展示了 Thylas 既有和规划中的核心能力，如何全部收编到 `Component – Bus – Aggregate` 体系中，实现真正的“去特权化”：

| 原有独立概念 / 子系统 | 重构后的架构形态 | 内部成员 / 关键 Command | 操作主体（谁来用/维护） |
| --- | --- | --- | --- |
| **Purpose Space** | **Aggregate** | `StateDoc Component`（四字段版本化文档）+ `ProposalQueue Component` + Bus 订阅规则 | L1：用户手工维护；<br>L2+：专职 `Purpose Steward` Coworker 提案 + 人类确认 |
| **Google Calendar 等外部连接器** | **External Connector Component** | 复用 `IntegrationStore`（AES-256-GCM）；暴露 `gcal.list_calendars`、`gcal.list_events`、`gcal.probe`（均为 `L0 Read-Only`） | 人类在 Connect 预览；Coworker 在显式绑定后按需只读调用 |
| **Thread 对话空间** | **Component**（可随 Move UP 升格为 **Aggregate**） | `thread.read`、`thread.bind_context`、`thread.capture_snapshot`、`thread.write_back` | 用户直接交互 + 参与该 Thread 的 Coworker |
| **Move UP 进程（L4）** | **Aggregate** | `Thread Component` + `Stage/Checkpoint Component` + `Handoff/TaskLedger Component` | Coworker 发起 Move UP Proposal → 人类 Gate 批准后动态装配 |
| **GSC（全局共享上下文）** | **Knowledge Component / Aggregate** | `gsc.query_view`、`gsc.append_buffer`、`gsc.propose_commit`、`gsc.rollback`（MemTX 语义内聚于组件内） | 跨 Workspace / Project 共享，遵循 `Binding ≠ Injection` |
| **Workspace Files & Boards** | **Native Components** | `files.list`、`files.read_slice`、`board.read_graph`、`board.propose_nodes` | Workspace 内成员与获授权 Coworker |
| **对话系统（Conversation System）** | **Aggregate** | `Composer/Input Component` + `Context Assembly Component` + `Thread Component` | MVP 阶段极简直连模型；后续按需扩展成员 |

### 4.1 自我指涉组件的先期硬边界（Kernel Ring 0 护栏）

当 `Coworker Registry`、权限配置乃至未来的元认知调控也逐步组件化时，必然触及**自我指涉（Self-Referential Components）**：*操作“管理类组件”的 Coworker 能否修改自己的权限或审计规则？*

在第一阶段暂不展开高阶元认知研究，但必须在 `Component – Bus – Aggregate` 架构中**写死三条不可动摇的 Ring 0 硬边界**：
1. **Kernel 不可组件化**：Bus 的七道执行管线（Schema 校验、三层权限交集检查、Risk Gate、预算上限、因果环路熔断、Append-Only 审计落盘）属于宿主内核代码（Ring 0），**绝不暴露为任何可被修改的 Component Command**。
2. **禁止自批自授（No Self-Mutation of Authority）**：即使未来存在 `CoworkerRegistry Component`，任何修改 `actorId === targetCoworkerId` 的权限、风险上限或职责边界的命令，Bus 必须强制抬升至 `L3 Hard Approval Gate`（必须人类或独立第三者审批）。
3. **只读自省与受控变更分离**：允许 Coworker 读取自身的运行轨迹与历史回执（`L0`），但一切针对系统配置/组件装配的写操作必须版本化且附带可回滚快照。

---

## 5. 核心协议契约草案（TypeScript 语义接口）

以下契约可直接落入 `src/lib/cba.ts`（或 `server/cba/types.ts`），与 Thylas 现有的 `src/lib/*` 零依赖共享契约风格完全一致：

```ts
export type ComponentScope =
  | { kind: 'global' }
  | { kind: 'workspace'; workspaceId: string }
  | { kind: 'project'; workspaceId: string; projectId: string }
  | { kind: 'thread'; workspaceId: string; threadId: string };

export type ComponentHealth = 'active' | 'degraded' | 'paused' | 'disposed';
export type RiskTier = 'L0_READ' | 'L1_LOCAL' | 'L2_SHARED' | 'L3_CRITICAL';

export type CommandSpec = {
  id: string;                      // e.g. 'gcal.list_events'
  summary: string;                 // 1-line description for progressive discovery
  mode: 'read' | 'propose' | 'mutate';
  riskTier: RiskTier;
  idempotent: boolean;
  reversible: boolean;
  inputSchema: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
  preconditions?: string[];
};

export type ComponentManifest = {
  id: string;                      // unique instance id, e.g. 'cmp-gcal-live-gcal-1'
  kind: string;                    // e.g. 'connector.google-calendar' | 'core.thread'
  origin: 'native' | 'external-connector' | 'custom';
  version: string;
  scope: ComponentScope;
  health: ComponentHealth;
  healthDetail?: string;
  summary: string;
  forWork: string;
  notFor: string;
  tags: string[];
  commands: CommandSpec[];
  emits: string[];                 // declared event types
};

export type BusActor =
  | { kind: 'human'; userId: string }
  | { kind: 'coworker'; coworkerId: string; runId: string }
  | { kind: 'system'; componentId: string };

export type CommandEnvelope<TArgs = Record<string, unknown>> = {
  envelopeId: string;
  idempotencyKey: string;
  actor: BusActor;
  targetId: string;                // componentId or aggregateId
  commandId: string;
  args: TArgs;
  scope: ComponentScope;
  contextSnapshotId?: string;
  correlationId?: string;
  causationId?: string;
  issuedAt: string;
};

export type ExecutionReceipt<TData = unknown> =
  | {
      ok: true;
      status: 'executed';
      traceId: string;
      targetId: string;
      commandId: string;
      revision?: string;
      data: TData;
      undoHandle?: string;
      durationMs: number;
    }
  | {
      ok: true;
      status: 'pending_approval';
      traceId: string;
      approvalId: string;
      riskTier: 'L2_SHARED' | 'L3_CRITICAL';
      summary: string;
    }
  | {
      ok: false;
      traceId: string;
      error: {
        kind:
          | 'not_found'
          | 'contract'
          | 'policy_denied'
          | 'budget_exceeded'
          | 'degraded'
          | 'conflict'
          | 'upstream';
        message: string;
        retryable: boolean;
      };
    };

export type BusEvent<TPayload = unknown> = {
  eventId: string;
  type: string;                    // e.g. 'purpose.proposal_created'
  sourceId: string;                // componentId or aggregateId
  scope: ComponentScope;
  actor: BusActor;
  correlationId: string;
  causationId?: string;
  causationDepth: number;          // checked by Cycle Breaker
  occurredAt: string;
  payload: TPayload;
};

export type AggregateSpec = {
  id: string;
  templateId?: string;
  name: string;
  purpose: string;
  scope: ComponentScope;
  members: Array<{
    role: string;                  // e.g. 'state_doc', 'proposal_queue'
    componentId: string;
    required: boolean;
    allowedCommands?: string[];    // narrow member permissions inside aggregate
  }>;
  wiring: Array<{
    id: string;
    onEvent: string;               // sourceRole:eventType
    filter?: Record<string, string>;
    targetRole: string;
    invokeCommand?: string;        // deterministic component wiring
    notifySteward?: boolean;       // or wake assigned steward coworker
  }>;
  facadeCommands: CommandSpec[];
  stewardCoworkerId?: string;      // optional third-party pattern steward
};
```

---

## 6. 与 Thylas 现有代码库的无痛映射与演进路径

这套架构**不需要推倒现有代码重写**，可以直接在当前 `server/` 基础上渐进式包装出来：

### Phase 1-A · 建立最小进程内 Bus 与 Component Registry（零外部依赖）
- 新增 `server/cba/`：`registry.ts`（组件实例注册与 `discover/describe`）、`bus.ts`（七道管线 + 幂等表 + 因果深度熔断 + Append-Only JSONL/DB 审计日志）、`aggregate.ts`（集合体声明与门面转发）。
- **首批包装 3 个真实存在的 Component**（全部复用现有后端逻辑，零重复造轮子）：
  1. `connector.google-calendar`：直接包装已上线的 `server/integrations/googleCalendar.ts` + `store.ts`，暴露 `gcal.list_calendars` / `gcal.list_events` / `gcal.probe`（全部 `L0_READ`）。
  2. `core.workspace-files`：包装 `server/connectors.ts` 与本地文件读取，暴露 `files.list` / `files.read_slice`。
  3. `core.purpose-doc`：包装对话 MVP 规划中的本地 `space-overview.json`，暴露 `purpose.read`（`L0`）与 `purpose.propose_patch`（`L2`）。

### Phase 1-B · 跑通第一个真实 Aggregate
- 用 `core.purpose-doc` + `core.thread` 装配出第一个 **`Purpose Space Aggregate`**（支持无 Steward 时的 L1 手工模式，以及挂载 `Purpose Steward` 后的 L2 提案模式），验证 Bus 连线、人工 Gate 审批与审计回放。

### Phase 1-C · 对接 Line 2（Coworker 调用组件）与外部 MCP
- 暴露 `GET /api/cba/discover`、`POST /api/cba/invoke`（及面向内部 Agent Runtime 的直接函数调用接口），让单个 Coworker 首次通过统一三步协议（`discover → describe → invoke`）真正调用 Google Calendar、读取项目文件并提出 Purpose 更新。
- 为外部 MCP Server 增加一层轻量桥接适配器，将任意 MCP Server 自动注册为 `origin: 'external-connector'` 的 Component。

### Phase 2 预留缝（不阻塞第一阶段）
- `Bus` 的 Append-Only Event Log 完整记录每次发现、调用、审批、失败与耗时；未来接入 **Meta Cognition** 或 **AMOD** 时，只需新增一个只读事件订阅器消费该日志流。

---

## 7. 刻意暂不锁死的开放问题（交由难样本逆向推导收敛）

遵循 [00-work-agent-system-and-move-up.md](../00-work-agent-system-and-move-up.md) 的研究路径，以下 5 个高维问题在 Phase 1 故意不提前拍板，等待用实际样本（如“从零设计智能体框架”“排查营收下降并联动更新分析”）检验后再定稿：

1. **动态 Aggregate 装配权**：Coworker 能否在任务中途通过 Bus 提议动态创建新的 Aggregate（例如 Move UP 到 L4 时现场组合出一套新进程），其创建模板与销毁回收规则如何定？
2. **跨 Component 一致性与补偿事务**：在 L5 Workspace Level 需要联动更新 3 个 Component 时，Bus 是提供轻量补偿脚本（基于各成员的 `undoHandle`），还是交由上层 Task Ledger 管理两阶段提交？
3. **Command Library 的语义压缩粒度**：当工作区挂载几十个 Component（含多个外部 MCP）时，`bus.discover` 的分层摘要与检索如何做到既不漏能力、又省 Token？
4. **Bus Wiring 的表达上限**：Aggregate 内部连线应该严格限制为简单的声明式触发器（防变成图灵完备的低代码流程引擎），还是允许挂载小型确定性转换函数？
5. **高阶自我指涉治理（留至 Phase 2）**：当未来元认知框架本身也以 Component/Aggregate 形态接入 Bus 时，跨体审批链与版本冻结机制如何防止死锁或策略退化？
