# Thylas Aggregate — 集合体装配、Work 模型映射与动态演化规范（Line 1 · Unit 3 · v1.0）

**Date:** 2026-12-29  
**Author / Origin:** ceaserzhao (CHORD AI) · Unified Architecture & Implementation Specification  
**Status:** `[P]` Unified Canonical Spec v1.0 *(本篇为 Line 1「Component – Bus – Aggregate」的第三根也是最后一根柱子；消费 [`02-component-spec.md`](02-component-spec.md) 与 [`03-bus-spec.md`](03-bus-spec.md)，完整定义声明式集合体、原地动态装配以承接 Move UP、复合门面命令的效应聚合与回滚语义、**以及将 12.28《Thylas Work Model》与原独立子系统彻底收编落位的全景映射**)*  
**Line 1 Full Suite:** [01-component-bus-aggregate.md](01-component-bus-aggregate.md) · [02-component-spec.md](02-component-spec.md) · [03-bus-spec.md](03-bus-spec.md) · **04-aggregate-spec.md** · [New Era Hub](../README.md)

---

## 1. 核心定位与硬边界

### 1.1 一句话定义

> **Aggregate 是围绕明确工作目的，通过声明式 `CompositionManifest` 将若干独立的 `ComponentInstance`（及子 Aggregate）按共享作用域边界、Bus 事件连线、可选复合门面命令与专职 Steward 职责装配而成的可组合工作体。**

如果说 **Component** 是“拥有专属能力与独立版本的原子器官”，**Bus** 是“不可绕过的神经与免疫脊柱”，那么 **Aggregate** 就是“按工作形态动态拼装出来的完整工作现场”——无论是项目环境（`Workspace`）、聚焦工作空间（`Work Thread`）、目的空间（`Purpose Space`），还是升维后的正式流程（`Move UP Process`），在系统底层全都是 **Aggregate**，没有任何特权例外。

### 1.2 严格的“Aggregate 管什么 / 坚决不管什么”切分

| Aggregate 负责（组合层职责） | Aggregate 坚决不管（成员 / 总线 / 智能体职责） |
| --- | --- |
| **成员槽位装配与生命周期绑定**：声明必需/可选成员、自有/外部引用归属、原地动态挂载与卸载（支撑 Move UP / Move Down） | **绝不吞并成员内部状态**：成员 Component 依然保持各自独立的 `id`、`revision`、`inspect`、`snapshot` 与 `execute` |
| **声明式 Bus 连线管理**：在创建/挂载时自动向 `ThylasBus` 注册并维护成员间的确定性事件连线，销毁时统一卸载 | **绝不绕过 Bus Ring 0**：连线动作与复合门面内部每一步子调用都必须穿过 `bus.invoke`，接受三层鉴权、四态治理、审计与环路熔断 |
| **组合健康聚合（Health Rollup）**：按成员 `required / optional` 关键度合成整体健康态，实现优雅降级 | **不做智能推理与开放式多步规划**：Aggregate 只表达确定性结构与固定连线；开放式探索、分支决策、失败改道归 **Coworker / WAM** |
| **可选复合门面命令（Facade）**：把少量固定、结构性的多组件协同封装为高阶命令，自动聚合保守 `EffectProfile` | **不可提权**：`aggregate_wiring` 连线永不突破 `AggregateGrants ∩ TriggeringActorGrants`（见 `03-bus-spec.md` §3.1） |
| **可选 Steward 挂载与组合投影**：支持“第三者模式”挂接专职 Coworker；把成员投影槽位拼成可组合工作台布局 | **不硬编码前端 React 树**：只声明槽位布局骨架，仍由前端按成员 `rendererKind` 渲染（带 Zero-UI Fallback） |

---

## 2. 六要素本体与“模板 / 实例”分离

与 `ComponentDefinition` vs `ComponentInstance` 严格对称，Aggregate 同样切分为 **静态模板（`AggregateTemplate`）** 与 **运行态实例（`AggregateInstance`）**：

```mermaid
flowchart LR
  TPL["AggregateTemplate (Blueprint)\nkind · version · memberSlots\nwiringRules · facadeCommands\nstewardSlot · compositeProjection"]
  MGR["AggregateManager (Host)"]
  A1["AggregateInstance: agg-work-01\n(L1 Lightweight: core.thread)"]
  A2["AggregateInstance: agg-work-01\n(After Move UP L4/L5: +Contract +Record +Process +Verification)"]

  TPL -->|"instantiate(scope, bindings)"| MGR
  MGR --> A1
  A1 -->|"attachMember() in-place\n(Zero context migration!)"| A2
```

一个完整 `AggregateInstance` 由六个正交要素构成：

| # | 要素 | 核心语义 | 关键设计约束 |
| --- | --- | --- | --- |
| **1** | **Member Slots（成员槽位）** | 声明每个具名槽位（如 `dialogue`、`contract`、`calendar`）允许绑定的 `kind`、基数（`1 / 0..1 / 0..n`）、关键度（`required / optional`）与所有权（`owned / referenced`） | `owned` 成员随 Aggregate 创建/归档/销毁；`referenced` 成员（如共享的文件库、Google Calendar）仅挂载引用，Aggregate 销毁时**绝不销毁引用目标** |
| **2** | **Bus Wiring（声明式总线连线）** | 声明成员之间的事件响应：`当槽位 A 发射事件 E → 经确定性模板映射参数 → 以 aggregate_wiring 身份调用槽位 B 的命令 C`（或唤醒指定 Steward） | 零图灵完备脚本；纯声明式 JSON 映射；自动走 `bus.subscribe`（享受合并、配额与 Cycle Breaker 护栏） |
| **3** | **Shared Scope & Policy Envelope** | 绑定共享作用域（`workspace / project / thread`），可配置权限包络上限与局部 `PolicyProfile` 覆写（如某高敏项目将默认策略收紧为 `conservative`） | **只允许收窄，不允许扩张**：Aggregate 的权限上限永远是宿主 Workspace/Project 授权的子集 |
| **4** | **Facade Commands（可选门面命令）** | 将跨成员的固定结构操作暴露为单个语义命令（如 `purpose_space.read_overview`、`work_thread.move_up`），让 Aggregate 本身也能作为标准节点被 `bus.discover / describe / invoke` 发现和调用 | 见 §4：严禁旁路直调成员；效应自动取最保守上界；支持 Saga 逆序补偿 |
| **5** | **Steward Assignment（可选第三者挂载）** | 声明负责日常照看该集合体的专职 Coworker 槽位（如 `Purpose Steward`），约定其触发事件与职责边界 | **无 Steward 必须可降级运行**：未挂载时集合体自动退化为纯人类操作模式（无缝兼容对话 MVP L1！） |
| **6** | **Composite Projection（可选组合投影）** | 声明如何把各成员的 `chip / card / panel` 槽位编排为页面分区（Header / Main / Side / Drawer） | 成员缺失或未挂载时自动隐藏对应区，支持按 Move UP 实时生长新面板，零 React 耦合 |

---

## 3. 嵌套规则、原地动态演化与优雅降级语义

### 3.1 安全嵌套（严格 DAG，禁止循环包含）
- Aggregate 的成员槽位不仅能绑定原子 `ComponentInstance`，也允许绑定子 `AggregateInstance`（例如 `agg.workspace` 包含多个 `agg.work-thread` 与 `agg.purpose-space`）；
- `AggregateManager` 在实例化与每次 `attachMember` 时执行确定性 **DAG 环路检测**：任何会导致 `Agg A ⊇ Agg B ⊇ Agg A` 的挂载一律拒绝并返回 `precondition_failed (cycle_detected)`。

### 3.2 原地动态演化（`attachMember` / `detachMember`）—— 直接承接 Move UP / Move Down
这是 `Aggregate` 为 Thylas 解决的最核心产品难题：**一个任务在 L1 对话起步时不必背负沉重流程，需要升维时也不必新建产品页面或迁移上下文**。
- **`attachMember(slotName, targetId, options)`**：
  1. 校验槽位兼容性（`kind`、基数、DAG 无环）与调用者权限；
  2. 绑定成员并推进 Aggregate 自身 `revision`；
  3. 自动向 Bus 激活依赖该槽位的 `WiringRules`（之前因槽位为空而休眠的连线瞬间生效）；
  4. 发射 `aggregate.member_attached` 事件，前端组合投影即时生长出对应面板（例如 Thread 页原地长出 `Work Contract` 与 `Process` 区块）。
- **`detachMember(slotName, targetId)`**：
  1. 校验该槽位不是 `required`（必需槽位不可在 `active` 态卸载，防止把集合体拆散架）；
  2. 先向 Bus 卸载关联的 `WiringRules`，再解绑引用（`owned` 成员默认转 `archived` 保留审计溯源，绝不静默硬删）；
  3. 发射 `aggregate.member_detached` 事件，支撑任务收尾后的 **Move Down**。

### 3.3 组合健康聚合（Composite Health Rollup）与优雅降级
Aggregate 自身实现与 Component 对齐的健康查询，采用**清晰的分级聚合规则**，绝不因一个非关键外部连接过期而拖垮整个工作台：

| 成员健康状况 | Aggregate 聚合状态 | 行为语义 |
| --- | --- | --- |
| 所有 `required` 与已挂载 `optional` 成员均为 `active` | **`active`** | 全能力可用 |
| 所有 `required` 成员为 `active`，但 1+ 个 `optional` 成员为 `degraded / unavailable`（例如 `connector.google-calendar` OAuth 过期） | **`active_degraded_optional`** | 集合体核心工作照常运行；健康报告精确列出受损的可选槽位与 `reasonCode`；触发到该槽位的连线静默记入降级日志而非崩溃 |
| 任一 `required` 成员处于 `degraded / unavailable / paused` | **`degraded`** | 集合体进入受限模式；涉及该必需成员的 Facade Command 诚实返回 `degraded`（配合 Line 2 `SC-4` 触发诚实弃权 `Abstain`） |
| Aggregate 被显式暂停或销毁 | **`paused` / `disposed`** | 全部 `WiringRules` 暂停或注销；`owned` 成员同步流转，`referenced` 成员不受影响 |

---

## 4. 复合门面命令（Facade Command）：效应聚合与 Saga 补偿红线

当一个 Aggregate 对外暴露复合门面命令（如 `work_thread.initialize_contract` 或 `purpose_space.accept_proposal`）时，必须遵守四条铁律：

1. **绝不旁路 Bus**：Facade 执行器内部调用成员组件时，**每一子步都必须走 `bus.invoke()`**（携带同一 `correlationId`、`causationId` 指向父调用），完整继承权限交集、审计记录与治理检查。
2. **效应最保守上界聚合（Worst-Case Composition）**：Facade 声明的 `EffectProfile` 必须不低于其所有子步命令的保守上界（宿主注册时静态校验，防止包装出“披着羊皮的破坏命令”）：
   - `mutation = max(none < local < shared < external)`
   - `reversibility`：若任一子步为 `irreversible` 则为 `irreversible`；若全部子步为 `reversible` 且配置了逆序回滚，则最高可为 `compensatable`（跨多组件无分布式二阶段提交时，诚实标为 `compensatable` 而非谎称原子 `reversible`！）
   - `idempotency = worst(inherent > keyed > non_idempotent)`
   - `cost = max(free < low < medium < high)`
3. **部分失败与 Best-Effort Saga 逆序补偿**：
   - Facade 顺序执行子步 $S_1 \dots S_n$，收集每一步成功返回的 `undoId`；
   - 若第 $k$ 步失败（或被 `HARD_GATE` 挂起）且策略为 `rollbackOnFailure: true`，则按 $S_{k-1} \to S_1$ 逆序调用 `bus.undo(undoId)` 尝试恢复；
   - 若逆序回滚全部成功，返回干净失败；若某步撤销遇 `stale_conflict`，诚实返回 `{ ok: false, error: { kind: 'conflict', details: { compensationStatus: 'partial_rollback', remainingUndoIds } } }`，绝不吞掉半成品状态。
4. **编排边界红线**：Facade **只用于固定、确定、短步骤（≤ 5 步）的结构性操作**；凡需要思考、检索、迭代改道的任务执行，一律交给 Coworker / WAM，禁止把 Aggregate 写成臃肿的静态工作流引擎。

---

## 5. 全景收敛：12.28《Thylas Work Model》与原独立子系统的完整映射

2026-12-28 晚间的架构思考确立了 Thylas 的核心抽象：**`Work`（工作），而不是 `Conversation`（对话）**。下方的映射表与架构图，将《Thylas Work Model》的四个层级与原先所有独立子系统，**零缝隙、去特权化地全部落位进 `Component – Bus – Aggregate`（Line 1）与外部智能体层（Line 2 + WAM）**：

```mermaid
flowchart TB
  subgraph Upper["智能决策与执行层（通过 ThylasBus 唯一接缝操作下方工作世界）"]
    CW["Coworker System (Line 2)\n能力分配 · 职责执行 · 双轨记忆 · 协作交接"]
    WAM["WAM / Runtime Harness\n模型调度 · 工具循环 · 上下文管理 · 恢复与验证"]
  end

  BUS["Thylas Bus · Kernel Ring 0 (03-bus-spec)\ndiscover · describe · snapshot(ifNoneMatch) · invoke · undo · events"]

  subgraph WS["Aggregate: agg.workspace（对应 Work Model: Workspace）"]
    direction TB
    ENV["共享环境成员 Components\ncore.files · core.note · connector.google-calendar · mcp.*"]
    PS["子 Aggregate: agg.purpose-space（原 Purpose Space）\ncore.purpose-doc + proposalQueue + 可选 Purpose Steward"]

    subgraph WT["核心聚焦子 Aggregate: agg.work-thread（对应 Work Model: Thread / Work）"]
      direction LR
      S0["[L1 必需] Dialogue\ncore.thread"]
      S1["[L2+ 可选] Work Contract\ncore.work-contract\n目标·约束·权限·交付物·完成条件"]
      S2["[L2+ 可选] Work Record\ncore.work-record\nEvidence·Decisions·Progress·Observed State"]
      S3["[L3/L4 按需] Process\ncore.process-plan\n工作计划·DAG依赖·Stages与交接"]
      S4["[L2+ 可选] Artifacts & Verification\ncore.note/files + core.verification\n成果引用与验收证据锚点"]
    end
  end

  CW <--> WAM
  CW & WAM <--> BUS
  BUS <--> WS
  BUS <--> PS
  BUS <--> WT
  BUS <--> ENV
```

### 5.1 逐项功能映射对照表（100% 覆盖无遗漏）

| 来源抽象 / 原有独立子系统 | 收敛后的 Line 1 准确落位 | 底层组成 | 备注与关键收益 |
| --- | --- | --- | --- |
| **Work Model · `Workspace`** | **`agg.workspace`（顶层环境 Aggregate）** | 持有共享 `core.files`、`core.note`、`connector.*`、`mcp.*` 及下属 `agg.purpose-space` / `agg.work-thread` | 统一承载 `WorkspaceGrants`、默认 `PolicyProfile` 与 `ScopedLease` 池 |
| **Work Model · `Thread`（聚焦工作空间）** | **`agg.work-thread`（核心演化型 Work Aggregate）** | L1 起步仅含 `core.thread`；随工作复杂度通过 `attachMember` 原地挂载以下 4 个一等槽位 ↓ | 彻底消解“对话不是主记录 vs 线程是核心设计”的历史张力：Thread 的本体是承载 Work 的 Aggregate，对话只是它的入口槽位！ |
| ↳ **`Work Contract`**（目标/约束/权限/交付物/完成条件） | **`agg.work-thread` 槽位 `contract`**（`core.work-contract` Component） | Phase 1 轻量落地为版本化结构化卡片（可初始继承项目 `core.purpose-doc`）；L1 纯聊天时可为空 | 让任务验收条件显式化、可版本化、可被 Verification 核对 |
| ↳ **`Work Record`**（Evidence / Decisions / Progress / Observed State） | **`agg.work-thread` 槽位 `record`**（`core.work-record` Component） | Append-only 决策与进展日志 + 消费 `Bus AuditLog` 生成的客观 `Observed State`（带 `componentId + revision`） | 与 Line 2 锁定的 **`H²Memory` 客观执行证据与主观对话分离** 100% 同构！ |
| ↳ **`Process`**（工作计划/依赖关系/执行路径/Stages） | **`agg.work-thread` 槽位 `process`**（`core.process-plan` Component） | DAG 任务节点、阶段 Stages、交接 Handoff 与人类 Checkpoint 规则 | **仅在 Move UP 到 L3/L4 时按需挂载！** 取消孤立的“Move UP 独立子系统”，实现原地升维与降维 |
| ↳ **`Artifacts & Verification`**（成果及其验收证据） | **`agg.work-thread` 槽位 `artifacts[]` + `verification`**（`core.note`/`core.files` 引用 + `core.verification`） | 成果组件引用 + 验收检查清单（每条核验结果锚定 `{ componentId, revision, contentHash }`） | 任何产物声称“已完成”都必须能回溯到精确版本与验证证据 |
| **原 `Purpose Space`** | **`agg.purpose-space`（目的空间 Aggregate）** | `core.purpose-doc`（必需）+ 提案队列（内聚于 `purpose.propose_patch`）+ 可选 `Purpose Steward`（第三者模式） | 无 Steward 时自动退化为对话 MVP 的手工 JSON 维护模式，一条代码路径覆盖 L1 到 L5 |
| **原 `对话系统 MVP`** | **`agg.work-thread` 的 L1 最小特化配置** | 仅挂 `dialogue: core.thread`（必需）+ `purpose: agg.purpose-space`（可选只读引用）+ 绑定对象引用 | 对话 MVP 完工后零重构直接演进为完整 Work Thread！ |
| **Work Model · `Coworker System` & `WAM / Harness`** | **Line 1 之外的智能调用方（Line 2 + Runtime 层）** | 通过 `ThylasBus` 的 `discover / describe / snapshot / invoke / undo` 操作上述所有 Aggregate | 严守双线解耦，Bus 不含推理，Aggregate 不含黑盒智能 |

---

## 6. 三个核心标准 Aggregate Template 蓝图（Phase 1 落位基线）

### 模板 1：`agg.workspace`（工作空间环境集合体）
- **Scope**：`workspace`
- **Member Slots**：
  | Slot | Target Kind | Cardinality | Criticality | Ownership |
  | --- | --- | --- | --- | --- |
  | `files` | `core.files` | `1` | `required` | `owned` |
  | `notes` | `core.note` | `0..n` | `optional` | `owned` |
  | `connectors` | `connector.*` / `mcp.*` | `0..n` | `optional` | `referenced` |
  | `purposeSpaces` | `agg.purpose-space` | `0..n` | `optional` | `owned` |
  | `workThreads` | `agg.work-thread` | `0..n` | `optional` | `owned` |
- **Health**：外部 `connectors` 降级仅触发 `active_degraded_optional`，绝不阻断本地文件与工作线程。
- **Facade Commands**：`workspace.mount_connector`、`workspace.create_work_thread`、`workspace.health_overview`。

### 模板 2：`agg.purpose-space`（目的空间集合体）
- **Scope**：`workspace` / `project`
- **Member Slots**：
  | Slot | Target Kind | Cardinality | Criticality | Ownership |
  | --- | --- | --- | --- | --- |
  | `doc` | `core.purpose-doc` | `1` | `required` | `owned` |
  | `watchedThreads` | `core.thread` / `agg.work-thread` | `0..n` | `optional` | `referenced` |
- **Steward Slot（可选）**：`purposeSteward`（第三者 Coworker）；一期对话 MVP 不挂载 Steward，由人类通过 `purpose.apply_patch` 直接维护；进入 M1.5/二期后挂载 Steward，激活以下连线。
- **Bus Wiring（挂载 Steward 时激活）**：
  - `watchedThreads:thread.snapshot_captured`（`coalesceWindowMs: 5000`）→ 通知 `purposeSteward` 评估是否调用 `doc:purpose.propose_patch`；
  - `doc:purpose.patch_applied` → 广播项目级 Purpose 更新事件供订阅 Thread 与 Coworker Memory 刷新锚定版本。
- **Facade Commands**：`purpose_space.read_overview`（`read`）、`purpose_space.propose_update`（`propose`）、`purpose_space.apply_and_log`（`mutate`，`compensatable`）。

### 模板 3：`agg.work-thread`（核心聚焦工作集合体 — L1 到 L5 原地升维载体）
- **Scope**：`workspace` / `project`
- **Member Slots**：
  | Slot | Target Kind | 对应 Work Model 区块 | 启用层级 | Criticality | Ownership |
  | --- | --- | --- | --- | --- | --- |
  | `dialogue` | `core.thread` | 对话入口与上下文绑定 | **L1 起步即挂** | `required` | `owned` |
  | `purposeRef` | `agg.purpose-space` / `core.purpose-doc` | 项目目的上下文 | L1+ | `optional` | `referenced` |
  | `boundContext` | 任意 Component（`files / note / gcal / mcp`） | 显式绑定工作对象 | L1+ | `optional` | `referenced` |
  | `contract` | `core.work-contract` *(Phase 1b 扩充组件)* | **Work Contract** | **L2+ 按需挂载** | `optional` | `owned` |
  | `record` | `core.work-record` *(Phase 1b 扩充组件)* | **Work Record** | **L2+ 按需挂载** | `optional` | `owned` |
  | `process` | `core.process-plan` *(Phase 1b 扩充组件)* | **Process（Plan/DAG/Stages）** | **L3/L4 Move UP 挂载** | `optional` | `owned` |
  | `artifacts` | `core.note` / `core.files` | **Artifacts** | L1+ 显式回存 | `optional` | `referenced` |
  | `verification` | `core.verification` *(Phase 1b 扩充组件)* | **Verification** | **L2+ 按需挂载** | `optional` | `owned` |
- **Bus Wiring（按已挂载槽位自动生效）**：
  - 当 `record` 已挂载：`dialogue:thread.snapshot_captured` / `artifacts:note.updated` → 自动向 `record` 追加客观进展锚点（带 `componentId + revision`）；
  - 当 `process` + `verification` 已挂载：`verification:verification.passed` → 触发 `process` 推进对应 Stage 状态。
- **Facade Commands**：
  - `work_thread.move_up`（`mutate`，`compensatable`）：根据目标形态（`L2 / L3 / L4 / L5`）原地创建并 `attachMember` 所需槽位（如 `contract` / `record` / `process` / `verification`），若中途失败自动 Saga 卸载已挂槽位；
  - `work_thread.move_down`（`mutate`，`compensatable`）：工作完结后归档 `process` 槽位，保留 `artifacts` 与 `record` 的不可变审计引用；
  - `work_thread.summary_snapshot`（`read`）：聚合所有已挂载槽位的 `L0/snapshot` 摘要，一眼回答“委托了什么工作、当前状态、做了什么、产出什么、缺什么、有什么证据”。
- **Composite Projection**：
  - **L1 态**：呈现 `dialogue (panel)` + 顶部 `boundContext (chip)` + 侧边 `purposeRef (card)`；
  - **Move UP 后**：自动在同页无迁移生长出 `contract (card)`、`process (panel)`、`record & verification (inspector/side)` 区块。

*(注：`core.work-contract`、`core.work-record`、`core.process-plan`、`core.verification` 四个 Work 领域组件均完全遵循 `02-component-spec.md` 的五原语标准，可在 Phase 1b 作为第二批原生组件按需接入，不阻塞 Phase 1a 的 5 个基础组件落地。)*

---

## 7. 完整 TypeScript 共享契约（`src/lib/aggregate.ts` 零依赖蓝图）

严格依赖 `./component.ts` 与 `./bus.ts`，前后端共享零外部依赖：

```ts
/**
 * Unified canonical contract for Thylas Aggregates (Line 1 · Unit 3 · v1.0).
 * Pure shared contract depending ONLY on `./component.ts` and `./bus.ts`.
 */
import type {
  CommandDefinition,
  CommandMode,
  ComponentHealthState,
  ComponentScope,
  EffectProfile,
  ProjectionSlot,
} from './component.ts';
import type {
  Actor,
  ExecutionReceipt,
  GrantRule,
  PolicyProfile,
  SubscriptionPredicate,
} from './bus.ts';

export type SlotCardinality = 'one' | 'optional_one' | 'many';
export type SlotCriticality = 'required' | 'optional';
export type SlotOwnership = 'owned' | 'referenced';

export type MemberSlotSpec = {
  slot: string;
  summary: string;
  /** Allowed Component kinds or Aggregate template kinds (supports prefix wildcard like 'connector.*') */
  acceptedKinds: string[];
  cardinality: SlotCardinality;
  criticality: SlotCriticality;
  ownership: SlotOwnership;
};

export type BoundMember = {
  slot: string;
  targetId: string;
  targetType: 'component' | 'aggregate';
  targetKind: string;
  ownership: SlotOwnership;
  attachedAt: string;
};

/** Declarative deterministic Bus wiring rule between member slots (zero arbitrary code). */
export type WiringRuleSpec = {
  id: string;
  summary: string;
  sourceSlot: string;
  predicate: Omit<SubscriptionPredicate, 'sourceComponentIds'>;
  coalesceWindowMs?: number;
  maxWakeupsPerMinute?: number;
  action:
    | {
        kind: 'invoke_member';
        targetSlot: string;
        commandId: string;
        /** Deterministic JSON-path mapping from BusEventEnvelope payload to command args */
        argTemplate: Record<string, string>;
      }
    | {
        kind: 'notify_steward';
        stewardSlot: string;
        intentSummary: string;
      };
};

export type FacadeStepSpec = {
  stepId: string;
  targetSlot: string;
  commandId: string;
  /** Maps facade args & prior step outputs into this step's command args */
  argTemplate: Record<string, unknown>;
};

export type FacadeCommandSpec = {
  definition: CommandDefinition;
  steps: FacadeStepSpec[];
  rollbackOnFailure: boolean;
};

export type StewardSlotSpec = {
  slot: string;
  roleSummary: string;
  optional: true; // Phase 1 invariant: every Aggregate MUST work cleanly without a Steward
};

export type StewardBinding = {
  slot: string;
  coworkerId: string;
  boundAt: string;
};

export type CompositeProjectionRegion = {
  region: 'header' | 'main' | 'side' | 'drawer';
  slot: string;
  renderAs: ProjectionSlot;
  hideWhenEmpty: boolean;
};

export type CompositeProjectionSpec = {
  layoutKind: string;
  regions: CompositeProjectionRegion[];
};

export type AggregateHealthState =
  | 'active'
  | 'active_degraded_optional'
  | 'degraded'
  | 'paused'
  | 'disposed';

export type AggregateHealthReport = {
  aggregateId: string;
  state: AggregateHealthState;
  checkedAt: string;
  memberHealth: Array<{
    slot: string;
    targetId: string;
    criticality: SlotCriticality;
    state: ComponentHealthState | AggregateHealthState;
    reasonCode?: string;
  }>;
};

/** Static blueprint registered into the Host AggregateManager. */
export type AggregateTemplate = {
  readonly kind: string;
  readonly version: string;
  readonly summary: string;
  readonly allowedScopes: Array<ComponentScope['kind']>;
  readonly memberSlots: MemberSlotSpec[];
  readonly wiringRules: WiringRuleSpec[];
  readonly facadeCommands: FacadeCommandSpec[];
  readonly stewardSlots?: StewardSlotSpec[];
  readonly defaultPolicyOverride?: PolicyProfile;
  readonly projection?: CompositeProjectionSpec;
};

/** Live persisted state of an instantiated Aggregate. */
export type AggregateManifest = {
  id: string;
  templateKind: string;
  templateVersion: string;
  revision: string;
  scope: ComponentScope;
  lifecycleState: 'active' | 'paused' | 'archived' | 'disposed';
  members: BoundMember[];
  stewards: StewardBinding[];
  /** Upper-bound grants for aggregate_wiring (always intersected with triggering actor grants). */
  wiringGrantEnvelope: GrantRule[];
  policyOverride?: PolicyProfile;
  createdAt: string;
  updatedAt: string;
};

export type AggregateMutationResult =
  | { ok: true; revision: string; manifest: AggregateManifest }
  | {
      ok: false;
      kind:
        | 'not_found'
        | 'invalid_slot'
        | 'kind_mismatch'
        | 'cardinality_exceeded'
        | 'cycle_detected'
        | 'required_slot_protected'
        | 'policy_denied'
        | 'conflict';
      message: string;
    };

export interface AggregateManager {
  registerTemplate(template: AggregateTemplate): void;
  instantiate(params: {
    id: string;
    templateKind: string;
    scope: ComponentScope;
    initialMembers: Array<{ slot: string; targetId: string; targetType: 'component' | 'aggregate' }>;
    stewards?: Array<{ slot: string; coworkerId: string }>;
    policyOverride?: PolicyProfile;
    actor: Actor;
  }): Promise<AggregateMutationResult>;

  getManifest(aggregateId: string): Promise<AggregateManifest | null>;
  health(aggregateId: string): Promise<AggregateHealthReport>;

  /** In-place dynamic composition supporting Move UP / Move Down without migrating context. */
  attachMember(
    aggregateId: string,
    binding: { slot: string; targetId: string; targetType: 'component' | 'aggregate' },
    actor: Actor,
    expectedRevision?: string,
  ): Promise<AggregateMutationResult>;

  detachMember(
    aggregateId: string,
    target: { slot: string; targetId: string },
    actor: Actor,
    expectedRevision?: string,
  ): Promise<AggregateMutationResult>;

  /** Executes a declarative Facade Command strictly via ThylasBus (never bypassing Ring 0). */
  invokeFacade<T = unknown>(
    aggregateId: string,
    commandId: string,
    args: Record<string, unknown>,
    actor: Actor,
    meta: { idempotencyKey: string; traceId: string; correlationId: string },
  ): Promise<ExecutionReceipt<T>>;

  lifecycle(
    aggregateId: string,
    action: 'pause' | 'resume' | 'archive' | 'dispose',
    actor: Actor,
  ): Promise<AggregateMutationResult>;
}

/** Static helper signature enforced at template registration time (worst-case effect rollup). */
export type AggregateEffectRollupFn = (stepEffects: Array<{ mode: CommandMode; effect: EffectProfile }>) => EffectProfile;
```

---

## 8. 工程落地结构、8 条不变量测试与 Line 1 全线收官

### 8.1 推荐代码落位
```text
src/lib/aggregate.ts                      ← §7 纯共享契约 + 最保守 EffectProfile 聚合纯函数
server/aggregates/
├── manager.ts                            ← AggregateTemplate 注册、实例化、DAG 环检测、原地 attach/detach
├── health.ts                             ← Required vs Optional 组合健康聚合
├── wiring.ts                             ← 声明式连线编译为 bus.subscribe（严格走 aggregate_wiring 权限交集）
├── facade.ts                             ← 经由 bus.invoke 的复合执行器 + Best-Effort Saga 逆序回滚
├── templates/
│   ├── workspace.ts                      ← agg.workspace 模板
│   ├── purposeSpace.ts                   ← agg.purpose-space 模板
│   └── workThread.ts                     ← agg.work-thread 模板（L1 → L5 Move UP 原地演化）
└── aggregate.test.ts                     ← 8 条强制不变量单测套件
```

### 8.2 Aggregate 强制单测红线（8 条必过不变量）
1. **DAG 嵌套防环**：尝试把 `Agg A` 挂进其子孙 `Agg B` 时必返 `cycle_detected`；
2. **Required vs Optional 健康降级**：`optional` 成员（如 `connector.google-calendar`）变为 `degraded` 时，Aggregate 聚合为 `active_degraded_optional` 且核心操作不受阻；`required` 成员降级时聚合为 `degraded`；
3. **Owned vs Referenced 生命周期安全**：销毁 Aggregate 时，`owned` 成员随动归档/释放，`referenced` 成员（共享文件库/连接器）完好无损且继续被其他 Aggregate 正常使用；
4. **原地 Move UP / Move Down 无损性**：对运行中的 `agg.work-thread` 调用 `attachMember` 挂入 `contract / record / process`，原有 `core.thread` 的消息、`revision` 与绑定集合 0 丢失，关联连线自动激活；卸载时连线干净注销；
5. **无 Steward 优雅退化**：`agg.purpose-space` 不挂 `purposeSteward` 时，人类读写与版本回滚全链路 100% 正常工作；
6. **Facade 严禁旁路 Bus**：Mock Bus 拒绝某子步权限时，Facade 必随之被拦截并留完整审计记录，证实绝无旁路直调；
7. **Facade 保守效应静态校验**：注册一条包含 `external + irreversible` 子步、却谎称 `local + reversible` 的 Facade 模板时，`registerTemplate` 直接报错拒绝注册；
8. **Facade 部分失败逆序 Saga 回滚与冲突诚实上报**：第 2 步失败时自动调用 `bus.undo` 撤销第 1 步；若第 1 步撤销时遇到更新版本冲突，诚实返回 `partial_rollback` + `remainingUndoIds`，不静默吞错。

---

## 9. Line 1 全线设计收官总览（`01` + `02` + `03` + `04` 完整闭环）

至此，**Line 1（Component – Bus – Aggregate Architecture）** 的一期全部架构设计正式封板，四份文档严丝合缝、共用零漂移 TypeScript 共享契约链（`component.ts → bus.ts → aggregate.ts`）：

| 文档 | 解决的问题 | 验收红线 | 状态 |
| --- | --- | --- | --- |
| [01-component-bus-aggregate.md](01-component-bus-aggregate.md) | 架构总纲、去特权化第一性原理与双线解耦边界 | 六条不变量 + Ring 0 自我指涉红线 | ✅ 已定稿 |
| [02-component-spec.md](02-component-spec.md) | 最小能力单元协议、蓝图/实例、五原语、`ifNoneMatch` 新鲜度、客观 `EffectProfile`+`InverseHandle`、首批 5 组件 + MCP 桥接 | 8 条 Conformance 单测 | ✅ 已定稿 v1.0 |
| [03-bus-spec.md](03-bus-spec.md) | 三通道、三层权限交集、**四态治理引擎（正式解决 Human Approval 存疑）**、`ScopedLease`、Undo Ledger、事件五护栏与环路熔断 | 10 条 Ring 0 单测 | ✅ 已定稿 v1.0 |
| **04-aggregate-spec.md（本篇）** | 声明式集合体、原地动态演化（Move UP/Down）、优雅降级、Facade 效应聚合与 Saga 补偿、**12.28《Thylas Work Model》完整收编映射** | 8 条 Aggregate 单测 | ✅ 已定稿 v1.0 |

> **总计**：3 份零依赖共享契约（`src/lib/{component,bus,aggregate}.ts`）+ 26 条确定性自动化不变量单测红线。Line 1 已完全具备进入工程实现或与 Line 2（Coworker Memory）对接收敛的全部条件。
