# Thylas Coworker System — Architecture & System Design Blueprint (v2.0)

**Date:** 2026-12-24
**Author / Origin:** ceaserzhao (CHORD AI) · Consolidated Architecture Specification
**Status:** Canonical Long-Term Architecture & Protocol Blueprint *(纯长期架构蓝图；专注概念本体、分层边界与协议设计，不作开发排期与 MVP 裁剪)*
**Companion Blueprints:** [GSC Manifesto](../../product/gsc/MANIFESTO.md) · [Conversation System Design](../chat/MVP-DESIGN.md) · [Product Definition](../../product/definition.md)

> *"这绝对是 Thylas 中最疯狂的子系统之一。Thylas 的 Coworker System 只是一个 Layer 的设计，其上层还有 Meta Cognition 等框架。"* — ceaserzhao, 2026.12.18

---

## 1. 系统定位与第一性原理

### 1.1 核心命题：Agent 组织基础设施，而非“多 Agent 聊天”

Coworker System 的目标不是“同时跑很多个 Agent”，而是为 Thylas 建立一套**可组织、可治理、可持续演化的 AI 工作成员基础设施（Agent Organization Infrastructure）**。

单 Agent 系统也可以拉起临时 Subagent；有没有 Coworker System 的本质分水岭，不在于是否并发调用了多个模型，而在于系统是否拥有**持久存在、职责明确、具备独立记忆视图与能力边界、并能按需重组协作拓扑的长期工作主体**：

| 维度 | 无 Coworker（单 Agent / 临时 Subagent） | 有 Coworker System（持久 Agent 组织） |
| --- | --- | --- |
| **主体身份** | 单一对话主体，子任务结束后即销毁 | 多个长期存在的持久主体，跨 Thread 延续身份与履历 |
| **记忆组织** | 单一上下文窗口或全局黑盒记忆 | 每个 Coworker 通过注册 GSC Chunks 形成权限化的 **Personalized Memory View** |
| **专业分工** | 靠临时 System Prompt 扮演角色 | 持续的职责边界、Mind Framework、能力权限与方法论积累 |
| **协作方式** | 主 Agent 将子 Agent 当函数调用 | 正式的 **InterCoworker 协议**，支持多种拓扑及运行中**动态切换** |
| **工作空间** | 依附于单次会话 | 可跨多个 Thread 协作，也可通过语义能力主动创建与组织 Thread / Artifact |
| **权限治理** | 全局统一工具集 | 成员级独立权限（`自身 ∩ Workspace ∩ Project` 三层交集）与风险审批门禁 |
| **组织演化** | 静态预设，无法复盘团队结构 | 借助 **Transactive Memory** 与 **AMOD 组织评估闭环** 持续优化成员与拓扑 |

### 1.2 六条第一性原理（Architectural Axioms）

1. **Persistent Identity ≠ Agent Runtime**：Coworker 是长期存在的系统实体，Runtime 是按需拉起的一次性执行环境。持久身份不等于常驻推理上下文。
2. **Memory Binding ≠ Context Injection**：向 GSC 注册 Chunk 决定的是*访问与订阅边界*，而非把全部注册记忆塞入上下文窗口；每次 Run 必须经过显式检索与预算组装。
3. **Memory Write ≠ Memory Commit（MemTX 原则）**：Coworker 写入共享知识不自动等于全局真理生效；共享记忆变更必须经过提案、校验与版本化提交。
4. **Coworker Relationship ≠ Collaboration Topology**：两个成员之间*允许发生什么关系*（长期契约）与一次具体任务中*如何组织协作图*（运行态拓扑）必须彻底解耦。
5. **Capability Interface ≠ UI Automation**：Coworker 操作 Thylas 内部组件必须经由语义化能力层与领域服务，绝不依赖前端组件树或模拟点击。
6. **Organization as a First-Class Object（AMOD 原则）**：协作组织本身（成员配置、职责切分、通信拓扑）是一等可评估、可修订对象，而不是写死的代码图。

### 1.3 系统分层位置

Coworker System 严格定位为 Thylas 架构中的**组织与执行中间层**——向上承接 Meta Cognition 与评价治理框架的策略决策，向下统一调度 GSC 记忆底座、Thylas 领域组件服务与执行计算层：

```mermaid
flowchart TB
  subgraph Upper["Upper Cognitive & Governance Plane"]
    MC["Meta Cognition Layer\n(Strategy · Selection · Topology Synthesis · Monitoring)"]
    AMOD["Organization Evaluation & Revision\n(AMOD Loop · Scientificity & Effectiveness Review)"]
    GOV["Human Governance & Approval Plane\n(Policy · Escalation · Audit)"]
  end

  subgraph CS["Thylas Coworker System (Core Layer — 5 Modules)"]
    REG["1. Coworker Registry\n(Identity · Crew · Transactive Memory)"]
    MEM["2. Memory Binding Engine\n(GSC Chunk Views · Access Policy · MemTX)"]
    ICW["3. InterCoworker Runtime\n(Protocols · Dynamic Topology · Bus · Blackboard · DAG)"]
    CAP["4. Capability Runtime\n(Component Operation Layer · Risk Gate · Idempotency)"]
    OBS["5. State & Observability Plane\n(Task State Machine · Event Log · Wake-up Budget)"]
  end

  subgraph Lower["Substrate & Host Application Services"]
    GSC["GSC — Global Shared Context\n(Versioned Chunks · Topic Docs · Semantic Links)"]
    THY["Thylas Domain Services\n(Thread · Artifact · Workspace · Project · Board)"]
    COMP["Execution & Model Substrate\n(Ephemeral Agent Runtimes · Compute Frameworks · External MCP)"]
  end

  MC <--> |"Selection / Topology Plan\nTelemetry & Blockers"| ICW
  MC <--> |"Competency Query\nRecruitment"| REG
  AMOD <--> |"Run Traces & Metrics\nOrg Revision Directives"| OBS
  AMOD --> |"Reviewed Profile Updates"| REG
  GOV <--> |"High-Risk Approval\nCommit Review"| CAP
  GOV <--> |"Shared Memory Commit"| MEM

  REG <--> MEM
  REG <--> ICW
  ICW <--> CAP
  ICW <--> OBS
  MEM <--> OBS
  CAP <--> OBS

  MEM <--> GSC
  CAP <--> THY
  ICW <--> COMP
```

---

## 2. 核心领域本体：五实体模型

Thylas 内部的一切组织化协作围绕五个正交的一等实体展开，职责互不侵占：

| 实体 | 回答什么 | 生命周期 | 核心职责 | 明确不是什么 |
| --- | --- | --- | --- | --- |
| **Coworker** | **谁**在工作 | 长期持久（跨 Workspace / Project / Thread） | 身份、职责边界、Mind Framework、记忆视图、能力集合、协作契约、履历 | 不是一次模型调用，也不是 Prompt Preset |
| **Crew** | **哪一组人**如何组织在一起 | 可复用的组织模板 / 活跃编组实例 | 声明成员角色槽位、默认拓扑、共享 Chunk 范围、审查与升级规则 | 不是一个“超级聚合 Agent” |
| **Thread** | **在哪里**工作 | 随具体主题、任务或持续进程演进 | 持久化工作空间，承载对话、显式上下文、Artifact 操作与多成员协作现场 | 不是临时聊天记录，也不等于单个 Process |
| **Task** | **要完成什么** | 短期至中长期（一等状态机对象） | 目标、输入引用、约束、验收标准、责任人、预算、依赖关系（DAG）与交付态 | 不是一段自然语言消息 |
| **Run** | **实际如何执行** | 瞬时 / 单次执行 | 拉起具体 Agent Runtime，执行单步或多步推理与工具调用，消费配额并产出快照与轨迹 | 不是 Coworker 的持久本体 |

### 2.1 实体关系模型

```mermaid
erDiagram
  OWNER ||--o{ COWORKER : owns
  WORKSPACE ||--o{ EMPLOYMENT : enrolls
  COWORKER ||--o{ EMPLOYMENT : holds
  PROJECT ||--o{ PARTICIPATION : assigns
  COWORKER ||--o{ PARTICIPATION : joins
  PROJECT ||--o{ CREW : configures
  CREW }o--o{ COWORKER : composes
  PROJECT ||--o{ THREAD : shares
  THREAD ||--o{ TASK : hosts
  CREW ||--o{ TASK : executes
  TASK ||--o{ TASK : depends_on_dag
  TASK ||--o{ RUN : dispatches
  COWORKER ||--o{ RUN : activates
  COWORKER ||--o{ MEMORY_BINDING : registers
  GSC_CHUNK ||--o{ MEMORY_BINDING : exposes_view_to
  RUN ||--o{ OPERATION_EVENT : emits
```

### 2.2 两层雇佣与三层权限交集

Coworker 作为独立主体归属租户（`Owner`），进入工作环境遵循严格的**两层治理模型**：

1. **Workspace 级 = 入职（Employment）**：将 Coworker 纳入工作区名册，授予该工作区允许使用的能力集与 GSC 域边界。
2. **Project 级 = 参工（Participation）**：将已入职的 Coworker 指派进具体项目，赋予项目内角色、受限资源子集与产出署名权。

**权限红线（永不放宽）：**

$$\text{EffectiveGrants}(\text{Coworker}, W, P) = \text{SelfCapabilities} \cap \text{WorkspaceGrants}(W) \cap \text{ProjectGrants}(P)$$

任何运行时操作、记忆读取或组件调用，都不得突破三层交集。

### 2.3 Persistent Coworker 与 Temporary Worker

为支持 Meta Cognition 按需动态扩编（**Coworker Recruitment**），系统在共享同一底层 Runtime 的前提下严格区分两种成员生命周期：

- **Persistent Coworker**：长期保留身份、Personal Memory、Transactive 履历与持续权限，可跨多个 Project 与 Thread 累积专业资本。
- **Temporary Worker**：针对特定子任务动态生成的短周期专家，继承受限的父任务权限与只读 Chunk 视图；任务结束时仅将其经审查的产物与经验归档至 GSC，主体随即封存，绝不污染长期名册。

---

## 3. Coworker 内部结构与 Always-On 状态治理

### 3.1 Coworker 对象的六个组成部分

| 模块 | 定义内容 | 变更特性 |
| --- | --- | --- |
| **1. Identity** | 唯一 `id`、名称、视觉标识、专业领域、定位描述、生命周期态（`active / paused / archived`） | 稳定；寻址永远依赖 `id` 而非名称 |
| **2. Responsibilities & Mind Framework** | 负责什么（`forWork`）、显式边界（`notFor`）、期望交付物（`output`）；推理原则、上下文策略、不确定性处置、决策升级规则、自检标准与方法选择策略 | 版本化声明式契约，变更须留痕与授权 |
| **3. Memory Binding** | 注册的 GSC Chunk 列表、记忆类别（Personal / Shared / Thread / Reference）、细粒度访问策略（Access Policy） | 声明可访问范围，与每次 Run 的实际注入解耦 |
| **4. Capabilities** | 允许调用的 Thylas Component Operations、外部 MCP Tools、计算框架接口及对应风险授权上限 | 受三层交集约束，按能力域名细粒度控制 |
| **5. Collaboration Contract** | 长期关系声明：可向谁 `Ask` / `Delegate` / `Handoff` / `Review`，可接受谁的指派，是否允许加入共享黑板或订阅事件 | 与具体任务的协作拓扑解耦 |
| **6. Runtime Configuration** | 模型偏好/档位、上下文预算、并发上限、单次与累计成本/步数上限、唤醒频率配额 | 运行态执行参数，可按任务覆写但不可越过全局红线 |

### 3.2 Always-On 状态资产治理（超越纯文本记忆）

借鉴 *Always-On Agents*（2606.30306）的状态分类框架，一个长期存活的 Coworker 拥有的不只是“对话记忆”，而是八类一等系统状态资产，每类资产都按六个治理维度显式建模：

| 状态资产 | 含义 | Authority（权属） | Scope（作用域） | Mutability（可变性） | Recoverability（可恢复性） |
| --- | --- | --- | --- | --- | --- |
| **Memories** | Personal / Shared / Transactive 知识单元 | Coworker（私有）/ GSC 治理（共享） | Coworker / Crew / Project | 私有可控写；共享走 Proposal | 版本化快照 + 事务回滚 |
| **Task Ledgers** | 当前承担、阻塞、待审与历史任务账本 | InterCoworker Runtime | Project / Thread | 仅允许合法状态机迁移 | Append-only 事件重放 |
| **Permissions** | 三层交集能力与 Chunk 访问策略 | Workspace / Project 管理员 | Global / WS / Project | 仅授权管理员显式修改 | 策略版本回退 |
| **Credentials** | 外部服务连接句柄与凭据引用 | Host 安全层（Coworker 不可见明文） | Workspace / Capability | 不可由模型读取或篡改 | 吊销与轮换 |
| **Commitments** | 对用户或其他 Coworker 许下的未决交付承诺与截止条件 | Task 协议层 | Task / Crew | 必须显式履约、协商变更或取消 | 账本追踪与超时升级 |
| **Provenance & Audit Records** | 每次 Run 的输入快照、操作日志、署名记录 | State & Observability Plane | System-wide | **严格不可变（Append-only）** | 永久可追溯与重放 |
| **Shared State** | 正在参与的 Blackboard / DAG 共享状态视图 | Collaboration Session | Crew / Task | 乐观锁 + 版本冲突检测 | Checkpoints 回滚 |
| **Trigger Conditions** | 已注册的事件订阅规则、过滤器与唤醒配额 | Event Bus / Observability | Coworker / Thread | 受唤醒预算约束 | 一键熔断/静音 |

### 3.3 Coworker Personal Workspace（逻辑工作台）

每个 Persistent Coworker 拥有一个逻辑层面的 **Personal Workspace**（展示其待办 Task Ledger、参与中的 Threads、已署名产出的 Artifacts、私有记忆视图、待回复的协作请求与近期失败/阻塞项）。该工作台**不复制一套独立 UI**，而是复用 Thylas 现有组件表面，以该 Coworker 的视角与数据切片呈现，使用户随时可审计“这位同事现在正在忙什么、卡在哪里”。

---

## 4. Coworker 记忆架构与 GSC Chunk 协议

### 4.1 从 Memory Ownership 转向 Personalized Memory View

Coworker 不各自拷贝孤立的知识库，而是通过向 **GSC（Global Shared Context）** 注册不同 Chunk 集合，构成各自权限受控的 **Personalized Memory View**：

```mermaid
flowchart LR
  subgraph GSC["GSC — Versioned Shared Chunk Repository"]
    C1["Chunk A · Design Principles\n(Topic Doc · v12)"]
    C2["Chunk B · Literature & Evidence\n(Semantic Graph · v8)"]
    C3["Chunk C · Architecture Audit Criteria\n(Topic Doc · v5)"]
    C4["Chunk P1 · Architect Personal Notes\n(Episodic + Procedural)"]
    C5["Chunk T · Transactive Directory\n(Who Knows What · Empirical Track)"]
  end

  subgraph Views["Personalized Memory Views (Policy-Filtered)"]
    V1["Architect View\nA(Propose) + B(Read) + P1(Write) + T(Read)"]
    V2["Researcher View\nA(Read) + B(Append/Propose) + T(Read)"]
    V3["Critic View\nA(Read) + C(Append/Propose) + T(Read)"]
  end

  C1 --> V1
  C1 --> V2
  C1 --> V3
  C2 --> V1
  C2 --> V2
  C3 --> V3
  C4 --> V1
  C5 --> V1
  C5 --> V2
  C5 --> V3
```

### 4.2 五维记忆分层（整合 LLMA-Mem）

| 记忆层 | 存储内容 | 生命周期 | 写入治理 |
| --- | --- | --- | --- |
| **1. Personal Memory** | **Episodic**（亲历任务经验、失误与教训）+ **Procedural**（沉淀出的可复用工作方法与启发式规则） | 随 Coworker 长期存在 | 允许 Coworker 自主整理，但须带来源 `Provenance` 与版本记录 |
| **2. Shared Memory** | 跨 Coworker 共享的领域原则、项目共识、研究主题文档（*Infini Memory* 风格的 Topic Documents） | 跨 Thread 长期演化 | 默认仅允许 `Append` / `Propose Update`，经校验后事务提交 |
| **3. Thread Memory** | 当前 Thread 的任务进度、阶段结论、活跃假设与对话快照 | 随 Thread 演进，可沉淀归档 | 随 Thread 推进更新，关键结论可提炼为 Shared Chunk 候选 |
| **4. Reference Memory** | 外部文件、论文、代码仓库、数据表、Artifact 等一手证据材料 | 依外部对象版本而定 | 默认只读引用（`Read`），修改须经对应域的能力操作 |
| **5. Transactive Memory** | **“谁知道什么、谁擅长什么、谁与谁协作效果如何”**——记录各成员在真实任务中的专长分布、可靠性、响应成本与配合亲和度 | 随组织运行持续校准 | 仅由 **Organization Evaluation Loop** 根据已验收结果更新，禁止成员自吹自擂 |

> **为什么 Transactive Memory 是关键枢纽**：它打通了 **Coworker Registry** 与 **Dynamic Organization**。Architect 不必记住所有 Researcher 读过的每一篇论文，但通过 Transactive Memory 知道该把文献综述交给谁、把形式化审查交给谁，从而让“多成员协作”随时间推移越用越准（*Scaling Time*，而非盲目 *Scaling Teams*）。

### 4.3 GSC Chunk 访问策略（Memory Access Policy）

每条 `MemoryBinding(coworkerId, chunkId)` 必须携带显式权限集与索引级隔离范围（参照 *AIM* 2609.12320 的隐私与索引边界控制）：

| 权限级别 | 语义 | 典型适用对象 |
| --- | --- | --- |
| `Read` | 在检索与组装阶段读取该 Chunk 内容 | Reference / Shared / Transactive |
| `Subscribe` | 接收该 Chunk 版本更新事件（受唤醒预算门控） | 依赖上游设计变更的下游成员 |
| `Append` | 向缓冲区或日志型 Chunk 追加带署名的新条目 | 研究发现、实验记录、审查意见 |
| `Propose Update` | 对已有权威 Topic Document 提出结构化修改提案（Diff + Evidence） | 共享架构原则、项目共识 |
| `Direct Write` | 直接写入并推进版本号 | 仅限 Coworker 自己的 Personal Memory 或获显式授权的单一所有者 Chunk |
| `Administer` | 管理该 Chunk 的成员注册表与权限策略 | 人类管理员 / Governance 策略层 |

**与 User Memory 的严格隔离**：User Memory 记录用户的个人偏好与隐私背景；Coworker Memory 记录组织工作知识与专业经验。两者可通过显式只读授权关联，绝不允许 Coworker 隐式读写或覆盖 User Memory。

### 4.4 事务性记忆提交与演化（MemTX + Infini Memory + A-MEM）

1. **写入 ≠ 提交（MemTX 事务模型）**：共享 Chunk 更新遵循四段式事务：`Buffer / Draft → Conflict & Provenance Check → Review / Consensus（人类或指定 Critic/Governance 确认）→ Atomic Version Commit`；若发现错误知识污染下游，支持基于版本号与依赖图的**事务回滚与下游失效通知**。
2. **主题文档整合（Infini Memory）**：GSC 中的长期记忆并非无数零碎碎片，而是**可维护的 Topic Documents**——新进入的 Append 条目先落入缓冲层，经周期性或触发式 Consolidation 合并、去重、消解冲突后提升为主干版本。
3. **动态语义演化（A-MEM）**：新 Chunk 提交时可自动建立与历史 Chunk 的语义链接（支持、矛盾、细化、替代），并反向更新关联主题的元数据索引，形成可导航的专业知识网络。

### 4.5 两阶段上下文组装（Binding → Retrieval → Snapshot）

每次拉起 Agent Runtime 时，Memory Binding Engine 执行严格的两阶段组装：
1. **Scope Filtering（授权过滤）**：仅在当前 Coworker 已注册且满足三层权限交集的 Chunk 集合内开放可见性（索引级隔离）。
2. **Task-Aware Retrieval & Budgeted Assembly（任务检索与预算组装）**：结合当前 Task Objective、Thread Context、依赖产出与 Token Budget 精选必要片段，冻结为不可变的 **`ContextSnapshot`**（记录每个 Chunk 的 `id`、`version`、实际摘录与截断标记），供本次 Run 使用并永久留档于审计轨迹。

---

## 5. InterCoworker 协作机制、动态拓扑与通信协议

### 5.1 关系与拓扑的彻底解耦

- **Coworker Relationship（长期静态/准静态契约）**：定义成员间*合法的交互权限图*——例如 Architect 可向 Researcher 委派、可向 Critic 请求审查、Critic 对 Architect 产出拥有否决建议权。
- **Collaboration Topology（任务级动态执行图）**：定义某次具体工作流中*信息如何流动、控制权如何分布、并发与汇聚如何组织*。同一组 Crew 可以在不同任务中使用不同拓扑，甚至在**同一任务执行中途动态切换拓扑**。

### 5.2 六种一等协作拓扑（Full Repertoire）

| 拓扑模式 | 核心结构 | 适用场景 | 必须内建的治理防护 |
| --- | --- | --- | --- |
| **1. Orchestrator–Subagent** | 中心协调者拆分任务、并行/串行派发子任务并综合交付 | 目标清晰、子任务边界明确、可分解汇总 | 最大扇出度与深度限制，禁止无界递归 Spawn |
| **2. Generator–Verifier** | 生成者与独立验证者形成有界对抗/审查环，验证失败携带结构化缺陷退回 | 架构设计、代码实现、论文论证、合规审查 | 最大返工轮次上限（触顶升级人类），验证者与生成者上下文隔离防趋同 |
| **3. Agent Teams** | 多个持久专家并行推进各自长期子线，定期通过里程碑或汇总同步 | 跨周期大型并行研究或模块研发 | 清晰的所有权分区，避免重复劳动与目标漂移 |
| **4. Message Bus** | 基于主题的事件总线，Coworker 发布结构化事件并按订阅异步响应 | 成员数量扩展、跨模块松耦合响应、监控型协作 | 强制事件过滤、去重、优先级队列与**唤醒预算**，防止广播风暴 |
| **5. Shared State / Blackboard** | 多成员围绕同一份版本化共享状态板持续读写、认领空白、修正假设 | 高度耦合、探索性强、中间发现互相依赖的开放研究 | 乐观并发锁（Version CAS）、任务分区锁、冲突合并协议与收敛终止条件 |
| **6. Dynamic Task DAG** | 将任务显式建模为有向无环图，支持并行执行、共享环境依赖，并允许在运行时增删/重排/取消节点 | 复杂多阶段工程与研究工作流（*Multi-Agent Computer Use*） | 环检测、上游失败级联策略、节点级 Checkpoint 恢复 |

### 5.3 动态协作拓扑切换（Dynamic Collaboration Topology）

当执行状态触发切换信号时（例如两路 Subagent 的研究发现高度重叠，或开放式 Blackboard 探索已经收敛需要进入严格审查），Meta Cognition 可向 InterCoworker Runtime 下发 **`TopologyTransitionDirective`**：

```mermaid
flowchart LR
  T1["Phase 1: Orchestrator-Subagent\n(Architect dispatches 2 Researchers)"]
  SIG{"Transition Signal\nHigh Discovery Overlap /\nMutual Dependency"}
  CKP["State Checkpoint\n(Freeze Task Ledger + Publish\nIntermediate Artifacts to Blackboard)"]
  T2["Phase 2: Shared Blackboard\n(Researchers co-edit shared\nhypothesis board with CAS locks)"]
  SIG2{"Convergence Signal\nAll Open Questions Addressed"}
  T3["Phase 3: Generator-Verifier\n(Architect synthesizes spec;\nIndependent Critic verifies)"]

  T1 --> SIG
  SIG --> CKP
  CKP --> T2
  T2 --> SIG2
  SIG2 --> T3
```

每次拓扑切换必须是**事务性检查点切换**：冻结当前在途子任务状态 → 将必要中间发现与环境依赖物化到新拓扑的共享上下文/账本 → 写入不可变 `TopologyChanged` 审计事件 → 激活新拓扑路由规则。

### 5.4 结构化通信协议（InterCoworker Communication Protocol）

Coworker 之间**禁止仅靠非结构化自由聊天协调**。所有跨成员交互必须封装为强类型通信原语（结合 *Beyond Self-Talk* 的系统级/内部级通信分层）：

| 原语（Primitive） | 语义定义 | 控制权变化 | 是否改变任务状态 / 产生持久对象 |
| --- | --- | --- | --- |
| **`Ask`** | 向另一成员咨询专业意见或核实事实 | 控制权**不转移** | 不改变主任务归属，仅记录问答引用 |
| **`Delegate`** | 将明确子任务分配给被委派方 | 原负责人保留**父任务总责**，子任务执行权归受托方 | 创建子 `Task` 并挂载到父任务 DAG |
| **`Handoff`** | 将当前任务的完整控制权正式移交给另一成员 | **控制权完全转移**（附带不可变交接包：当前理解、已做、未决、建议下一步、上下文引用与双方署名） | 更新 `Task.assignee` 并原子落库交接记录 |
| **`Review`** | 请求独立审查者按指定标准检验某项产出 | 产出处于待审锁定态，不转移创作归属 | 产出结构化 `ReviewVerdict`（Pass / Revise / Block） |
| **`Challenge`** | 对另一成员的结论、假设或方案提出有据质疑 | 触发结构化辩论或证据补充环节 | 在任务账本中挂载未决 `Dispute` 项 |
| **`Negotiate`** | 被委派方就任务边界、预算、上下文缺失或分工提出反提案 | 挂起执行直至边界达成一致或升级 | 修改 `Task` 规格或拆出协作者需求 |
| **`Publish`** | 将阶段成果发布为具名持久化 Artifact / GSC Chunk 候选 | 产出脱离私域进入共享治理流程 | 创建带完整 Provenance 的持久对象（`Publish ≠ Message`） |
| **`Subscribe`** | 注册对特定事件源（Thread / Chunk / Task / Artifact）的监听 | 无 | 写入 `Trigger Conditions` 并绑定唤醒配额 |
| **`Join / Leave`** | 动态加入或退出某个 Crew / Thread / Blackboard 协作场次 | 实时更新场次成员视图与权限边界 | 记录成员进出审计事件 |
| **`Request Human`** | 遇到权限越界、不可消解分歧、关键风险或预算耗尽时向人升级 | 控制权交还人类审批门禁 | 任务置为 `Blocked / NeedsHuman`，等待人工裁决 |

**标准委托信封（Structured Delegation Envelope）**必须强制携带以下字段，确保跨模型、跨 Prompt 的成员可按统一协议无缝协同：
- `envelopeId` & `idempotencyKey`
- `primitive` & `topologyContext`（所属 Crew / Session / DAG Node）
- `fromCoworkerId` & `toCoworkerId`
- `objective`（明确目标）
- `contextRefs`（按引用传递的 GSC Chunk / Thread / Artifact ID 与版本，绝不盲目复制全文）
- `constraints` & `nonGoals`
- `expectedOutputSchema`（结构化交付格式与验收标准）
- `budget`（最大步数、最大时长、Token 预算、允许调用的能力子集）
- `parentTaskId` & `deadline`

### 5.5 一等任务状态机与 Coworker 协商（StructAgent 语义）

任务生命周期由确定性状态机严格管理（所有非法状态迁移被协议层拒绝，每次迁移遵循“先落审计日志，再推进状态”的原子原则）：

```mermaid
stateDiagram-v2
  [*] --> Created
  Created --> Offered : Delegate / Assign
  Offered --> Negotiating : Negotiate (scope / context / budget)
  Negotiating --> Offered : Revised Spec
  Negotiating --> Cancelled : Refused / Escalated
  Offered --> Accepted : Accept Commitment
  Accepted --> Running : Dispatch Run
  Running --> Blocked : Missing Dependency / NeedsHuman
  Running --> Waiting : Awaiting Subtask / External Event
  Blocked --> Running : Unblocked / Human Approved
  Waiting --> Running : Dependency Resolved
  Running --> Delivered : Submit Output
  Delivered --> Review : Request Review
  Review --> Running : Challenge / Revise Requested
  Review --> Completed : Approved & Published
  Delivered --> Completed : Auto-Accept Policy
  Running --> Failed : Unrecoverable Error / Budget Exhausted
  Blocked --> Cancelled : Aborted
  Running --> Cancelled : Cancelled
  Completed --> [*]
  Failed --> [*]
  Cancelled --> [*]
```

**Coworker Negotiation 机制**：受托成员在 `Offered` 或 `Running` 阶段发现任务范围不合理、缺少关键 GSC Context 或需要第三方协同时，有权发起 `Negotiate` 提出缩小范围、补充上下文引用、追加协作者或声明无法完成的原因——但**任务分配权、规格修改权与最终裁决权分属不同角色**，防止成员陷入无限扯皮。

---

## 6. Thylas Component Operation Layer（组件语义操作层）

为了让 Coworker 真正成为 Thylas 的工作主体（**Agent-Native Application Environment**），而非被困在对话框里的文本生成器，系统建立独立于前端视图的 **Component Operation Layer**（采用 MCP Host 架构思想：Thylas 是能力宿主与状态真源，Coworker 是受控调用方）。

### 6.1 五大语义能力域

| 能力域 | 语义操作示例 | 架构约束 |
| --- | --- | --- |
| **Thread** | `thread.create`、`thread.read`、`thread.update_meta`、`thread.bind_context`、`thread.archive`、`thread.assign_member` | 禁止无界创建：受 Project 空间配额与任务预算约束 |
| **Artifact & Note** | `artifact.create`、`artifact.propose_edit`、`artifact.link`、`note.create_with_provenance` | 所有写入强制附带 `coworkerId`、`runId` 与 `contextSnapshotId` 署名 |
| **Workspace & Project** | `workspace.inspect`、`project.list_threads`、`project.register_connection`、`board.create_nodes` | 只读查询走索引隔离；结构变更按风险分级审批 |
| **Knowledge / GSC** | `gsc.query_view`、`gsc.append_buffer`、`gsc.propose_chunk_update`、`gsc.link_chunks` | 强制走第 4 章的 Access Policy 与 MemTX 事务通道 |
| **Coworker & Crew** | `crew.invite_member`、`task.delegate`、`task.handoff`、`review.request`、`topology.propose_switch` | 遵守 Collaboration Contract 与 Meta Cognition 权限边界 |

### 6.2 统一操作执行管线

任何组件操作都必须穿过同一条确定性管线，绝不允许旁路直连存储或模拟前端事件：

```mermaid
sequenceDiagram
  participant RT as Coworker Runtime
  participant REG as Capability Registry
  participant AUTH as Policy & 3-Way Grant Gate
  participant RISK as Risk Classifier & Human Gate
  participant SVC as Thylas Domain Service
  participant LOG as Append-Only Event Log & UI Bus

  RT->>REG: OperationRequest (op, params, idempotencyKey, runId)
  REG->>REG: Validate Capability Schema & Idempotency Cache
  REG->>AUTH: Check Self ∩ Workspace ∩ Project & Quota
  alt Permission Denied
    AUTH-->>RT: Structured Refusal (policy_denied)
  else Authorized
    AUTH->>RISK: Evaluate Risk Tier (L0 / L1 / L2 / L3)
    alt L2/L3 Requires Confirmation
      RISK->>LOG: Emit ApprovalRequested (Task -> Blocked/NeedsHuman)
      Note over RISK,LOG: Human approves or rejects via Governance UI
    end
    RISK->>SVC: Execute Atomic Domain Mutation
    SVC->>LOG: Append Provenance Event + Undo Handle + Broadcast UI Delta
    SVC-->>RT: Structured OperationResult (objectId, version, undoToken)
  end
```

### 6.3 风险分级、幂等性与可撤销性

| 风险等级 | 定义 | 执行策略 | 示例 |
| --- | --- | --- | --- |
| **L0 · Read-Only** | 无副作用查询 | 权限通过即直接执行 | `gsc.query_view`、`thread.read`、`project.list_threads` |
| **L1 · Reversible Local** | 可逆、影响面局限于当前任务或草稿区 | 授权与配额内自动执行，必生成 `undoToken` | `thread.create`（受配额限制）、`note.create_with_provenance`、`gsc.append_buffer` |
| **L2 · Shared Mutation** | 修改共享文档、切换团队拓扑或触发高成本动作 | 默认产出 Proposal / 确认卡片，经策略或人工确认后提交 | `gsc.propose_chunk_update`、`topology.propose_switch`、`crew.recruit` |
| **L3 · Destructive / External** | 删除核心对象、对外发布、修改权限或执行外部不可逆动作 | **强制人工显式批准（Hard Approval Gate）** | `thread.delete`、对外发信/提交、权限变更 |

**幂等性保证**：每个写操作必须携带 `idempotencyKey`；Runtime 重试或网络抖动绝不会重复创建两个相同 Thread 或重复提交两次 Handoff。

### 6.4 端到端场景：Coworker 主动开辟并组织研究空间

当用户提出 *"系统研究 Agent Harness Distillation 并给出 Thylas 的落地架构"* 时：
1. **Meta Cognition** 解析目标复杂度，查询 **Transactive Memory**，选定 `Research Crew`（`Architect` + `Researcher A` + `Researcher B` + `Critic`）与初始拓扑 `Orchestrator–Subagent`。
2. **Architect** 通过 Component Operation Layer 调用 `thread.create`（带幂等键、归属当前 Project、初始绑定相关 GSC Chunk 视图），建立专属研究 Thread。
3. **Architect** 使用 `Delegate` 协议向两位 Researcher 分别派发结构化子任务（文献综述 vs 工程模式）；两者在独立隔离上下文中并行执行。
4. 执行中 **Observability** 检测到两位 Researcher 引用的核心证据高度交叉，上报 Meta Cognition；Meta Cognition 触发 **Dynamic Topology Switch**，在 Checkpoint 处切换为 **Shared Blackboard**，两者围绕共享假设板收敛结论。
5. 研究收敛后进入 **Generator–Verifier** 阶段：Architect 整合架构方案并调用 `Review`；独立 **Critic** 依据隔离的审查准则 Chunk 发起 `Challenge`，指出两处边界漏洞；Architect 修订后通过校验。
6. 最终方案经 `Publish` 落为带完整 Provenance 的 Artifact 与 GSC Chunk 更新提案（等待人类确认 Commit），同时 **AMOD 组织评估闭环**归档本次各成员贡献与拓扑效率，更新 Transactive Memory。

---

## 7. Meta Cognition 边界与 AMOD 组织评估闭环

### 7.1 分层职责边界（严格分离决策与执行）

| 维度 | Meta Cognition Layer（上层认知与决策） | Coworker System（下层组织与执行） |
| --- | --- | --- |
| **是否需要多成员** | 判断任务复杂度与拆分收益（权衡 3–10× Token 成本） | 提供历史成本、延迟与成功率的遥测基准 |
| **选谁与建组** | 查询 Transactive Memory，选择 Coworker / Crew 或发起 Recruitment | 维护 Coworker Registry、Crew 模板与成员生命周期 |
| **任务分解与拓扑选择** | 进行 Structure Profiling（Chain / Tree / Star / Blackboard / DAG）并生成拓扑计划 | 忠实执行拓扑路由、状态机迁移与动态 Checkpoint 切换 |
| **运行中重规划** | 消费阻塞、冲突、冗余信号，决定是否切换拓扑或增减成员 | 检测循环、预算逼近、死锁与并发冲突并结构化上报 |
| **事后组织评估** | 运行 **Organization Evaluation & Revision** 决定组织调整 | 完整记录不可变轨迹、通信图与产出归因 |
| **战略边界红线** | 绝不绕过三层权限与 MemTX 直接篡改数据 | 绝不内建第二套隐式战略规划器或私自扩编 |

### 7.2 执行驱动的组织评估与修订闭环（AMOD + OrgAgent + MultiAgentBench）

借鉴 *AMOD*（2610.27531）与 *OrgAgent*（2604.01020）的“治理–执行–合规”分层思想，动态协作不仅由事前规划驱动，更由**事后执行证据驱动**：

```mermaid
flowchart LR
  RUN["Task / Crew Execution\n(Runs · Messages · Operations · Verdicts)"]
  TEL["Telemetry Extractor\n(Contribution Delta · Overlap · Comm Ratio\nToken Cost · Rework Rate · Latency)"]
  EVAL["Organization Evaluator\n(AMOD Diagnostics:\nMissing Role? Redundant Member?\nWrong Topology? Excess Comm Overhead?)"]
  REV["Organizational Revision Directives\n(Swap Member · Refine Responsibilities\nUpdate Crew Default Topology · Prune Hops)"]
  TM["Transactive Memory Update\n(Versioned, Evidence-Backed Competency\n& Pairwise Collaboration Scores)"]

  RUN --> TEL
  TEL --> EVAL
  EVAL --> REV
  EVAL --> TM
  TM --> |"Next Task Selection"| RUN
  REV --> |"Human / Governance Reviewed"| RUN
```

**核心诊断指标**：
1. **边际贡献度（Marginal Contribution Delta）**：某 Coworker 的介入是否真正改变了最终产出质量，抑或只是复述上游内容？
2. **职责重叠率（Role Redundancy）**：两名 Coworker 是否反复读取相同 Chunk、产出高度重复的中间物？
3. **通信开销比（Communication-to-Progress Ratio）**：跨成员消息/辩论消耗的 Token 占比是否失控？
4. **合规与返工率（Compliance & Rework Rate）**：产出在 `Review` / `Challenge` 阶段被打回的频次与根因分布。

所有组织修订建议（如调整 Crew 默认拓扑、拆分或合并角色职责）均以**版本化提案**形式沉淀，重要组织变更须经人类或治理策略确认后生效。

---

## 8. 事件驱动唤醒、防失控治理与受控学习

### 8.1 事件驱动工作环境（Event Subscription）

Coworker 可按权限订阅 Thylas 与 GSC 的结构化领域事件（如 `ThreadUpdated`、`ArtifactModified`、`GscChunkCommitted`、`TaskBlocked`、`ReviewRequested`），使系统从被动“人问 AI 答”演进为有节奏的主动协作者（例如研究监控者在新资料入库时提示某旧结论可能过期）。

### 8.2 五道防失控护栏（Anti-Runaway Guardrails）

事件订阅**绝不等于**每来一条事件就唤醒所有订阅者跑一次完整推理。所有事件触发必须经过五级漏斗：
1. **确定性规则过滤（Deterministic Filter）**：先用零模型成本的谓词匹配（对象 ID、标签、变更类型、最小差异阈值）拦截无关噪声。
2. **聚合与去重（Coalescing & Deduplication）**：时间窗口内同一对象的连续编辑合并为单次摘要事件。
3. **优先级队列（Priority Scheduling）**：阻塞恢复、人工审批回执、高优 Review 高于后台监控类事件。
4. **唤醒预算（Wake-up Budget）**：每个 Coworker、每个 Crew 与每个 Project 设有硬性的单位时间唤醒次数与 Token 配额，超限自动降级为静默待办摘要。
5. **环路与共振熔断（Oscillation & Cycle Breaker）**：在 Message Bus 与 Shared Blackboard 模式下，系统实时检测 `A → B → A` 乒乓响应链与无进展状态循环；达到最大交互深度或收敛停滞阈值时强制熔断并触发 `Request Human`。

### 8.3 受控成长与学习（Controlled Coworker Learning）

Coworker 不依赖在线权重微调，而是在**经审查的工作经验（Reviewed Experience）**上沿三条受控轨道持续变强：
1. **经验沉淀（Episodic → Personal Memory）**：仅将已完成并经检验的任务决策、反例与有效检索路径写入 Personal Memory。
2. **方法精炼（Procedural Calibration）**：根据返工记录迭代自身的工具选择顺序、上下文组织策略与检查清单（版本化可回退）。
3. **协作适应（Transactive Adaptation）**：通过客观执行遥测更新成员间的专长地图与协作亲和度，指导未来更精准的委派与审查配对。

**红线**：绝不允许无约束的自我修改——所有 Mind Framework、职责边界与权限配置的变更均须版本化与显式授权。

---

## 9. 五模块参考架构与系统十条红线

### 9.1 五大核心模块职责收敛

| 核心模块 | 内部子组件 | 对外暴露的核心契约 |
| --- | --- | --- |
| **1. Coworker Registry** | Identity Store · Employment & Participation Roster · Crew Templates · Transactive Memory Index · Recruitment Manager | `coworker.*`、`crew.*`、`transactive.query` |
| **2. Memory Binding Engine** | Chunk Registration Table · Access Policy Enforcer · Index-Level Isolator · Retrieval & Snapshot Assembler · MemTX Commit Coordinator | `memory.bind`、`memory.assemble_snapshot`、`memory.propose_commit`、`memory.rollback` |
| **3. InterCoworker Runtime** | Structured Envelope Router · 6-Topology Execution Drivers · Dynamic Switch Checkpointer · Message Bus · Shared Blackboard · Dynamic Task DAG Engine | `comm.send(primitive)`、`topology.switch`、`dag.mutate`、`blackboard.cas_write` |
| **4. Capability Runtime** | Semantic Operation Registry · 3-Way Grant Intersector · Risk Classifier · Approval Gate Bridge · Idempotency & Undo Manager | `capability.invoke`、`capability.undo`、`approval.resolve` |
| **5. State & Observability Plane** | First-Class Task State Machine · Append-Only Provenance Event Log · Budget & Wake-up Enforcer · Cycle Breaker · AMOD Telemetry Exporter | `task.transition`、`trace.query`、`telemetry.export`、`breaker.trip` |

五个模块彼此通过显式接口解耦：新增一种协作拓扑不触动 Registry，新增一个 Thylas 组件能力不触动 Memory Binding，替换上层 Meta Cognition 策略不破坏下层权限与事务不变量。

### 9.2 架构十条红线（Anti-Patterns to Never Violate）

1. **禁止退化为 Prompt Preset**：没有持久身份、独立 Memory View、明确能力边界与审计履历的“角色模板”不是 Coworker。
2. **禁止 Register = Inject**：严禁把 Coworker 注册的全部 GSC Chunks 机械拼入上下文窗口。
3. **禁止无治理共享写入**：严禁多个 Coworker 对同一共享 Chunk 或黑板无锁直写；共享变更必须版本化、可冲突检测、可回滚。
4. **禁止常驻推理进程**：Coworker 身份常在，但 Runtime 按需拉起、用完释放，严禁维持空转的长驻模型上下文。
5. **禁止前端 UI 耦合**：Coworker 只能通过语义 Component Operation Layer 驱动领域服务，绝不依赖 DOM 或模拟点击。
6. **禁止无界递归与无限互聊**：严禁开放式 Agent 自由聊天、无深度上限的递归 Spawn 或无预算的事件唤醒。
7. **禁止权限穿透**：三层交集（`Self ∩ Workspace ∩ Project`）在执行入口硬校验，绝不靠“在界面隐藏按钮”或“让模型自觉遵守”实现安全。
8. **禁止不可追溯的匿名产出**：任何 Artifact、Note、Chunk 提案与状态变更必须附带 `coworkerId`、`runId` 与 `contextSnapshotId`。
9. **禁止失控自我修改**：经验学习只能基于已审查结果以版本化提案推进，严禁 Coworker 私自改写自身权限或突破 `notFor` 边界。
10. **禁止以数量冒充能力**：Coworker 数量与拓扑复杂度永远不是指标；若单成员在隔离上下文中能以更低成本达到同等质量，Meta Cognition 应主动抑制无谓的多成员拆分。

---

## 10. 系统评估框架与研究基石

### 10.1 Coworker System 评估体系

为验证组织设计是否真正优于单 Agent 与静态多 Agent，评估框架沿四个正交维度度量（对同一高难任务横向对比不同 Crew 与拓扑配置）：

| 评估维度 | 核心指标 | 方法论锚点 |
| --- | --- | --- |
| **任务与里程碑质量** | 端到端达成率、关键里程碑 KPI、约束遵循度、不确定性诚实度 | *MultiAgentBench*（2503.01935） |
| **组织与协作效率** | 总 Token 成本、通信开销比、重复工作率、交接信息保真度、拓扑切换净收益 | *AMOD*（2610.27531）、*Anthropic Multi-Agent Research* |
| **长期记忆与治理** | 跨 Thread 检索精度、跨时间性能增益（*Scaling Time*）、隐私/权限越界拦截率、错误记忆回滚完整性 | *LLMA-Mem*（2604.03295）、*AIM / MUMBench*（2609.12320）、*MemTX*（2607.23929） |
| **组件操作可靠性** | 语义能力选型准确率、参数合规率、幂等重试正确率、高风险审批拦截率与错误恢复率 | *OSWorld-MCP*（2510.24563）、*MCP-Atlas*（2602.00933）、*MCPAgentBench*（2512.24565） |

### 10.2 核心研究参考映射

| 论文 / 工程文献 | 核心思想 | 在本设计中的落点 |
| --- | --- | --- |
| **Always-On Agents** (2606.30306) | 长期状态八类资产与六维治理（Authority / Scope / Mutability / Provenance / Recoverability / Actionability） | §3.2 Always-On 状态资产治理 |
| **Scaling Teams or Scaling Time? (LLMA-Mem)** (2604.03295) | Episodic / Procedural / **Transactive Memory**；Local / Shared / Hybrid 记忆对比 | §4.2 五维记忆与 Transactive Memory 枢纽 |
| **Automated Multi-Agent Organization Design (AMOD)** (2610.27531) | 将 Agent 组织作为一等对象，执行驱动的 Organization Evaluation & Revision | §7.2 AMOD 组织评估与修订闭环 |
| **OrgAgent** (2604.01020) | Governance / Execution / Compliance 三层分离与信息流控制 | §7 治理–执行–合规分层 |
| **Beyond Self-Talk** (2502.14321) & **Multi-Agent Collaboration Survey** (2501.06322) | 系统级/内部级通信分层、协作类型/拓扑/协议正交拆解 | §5.1 & §5.4 关系/拓扑解耦与结构化通信原语 |
| **AgentNet** (2504.00587) & **Topological Structure Learning** (2505.22467) & **ACTS** (2610.25851) | 动态通信图拓扑、成本感知的结构选择与角色感知通信调度 | §5.3 动态协作拓扑切换与 Meta Cognition 拓扑合成 |
| **Multi-Agent Computer Use** (2606.01533) & **StructAgent** (2607.11388) | 运行时可变任务 DAG、共享环境依赖、可验证状态机与 Checkpoint | §5.2 Dynamic Task DAG & §5.5 一等任务状态机 |
| **A-MEM** (2502.12110) · **Infini Memory** (2606.10677) · **AIM** (2609.12320) · **MemTX** (2607.23929) | 动态记忆链接演化、可维护 Topic Documents、索引级隐私隔离、事务性提交与回滚 | §4.3–§4.4 GSC Chunk 协议与 MemTX 事务治理 |
| **Anthropic Multi-Agent Coordination Patterns** (2026.04) · **OpenAI Agents SDK** · **Letta Memory Blocks** · **MCP Architecture** | 五种工程协作模式、Tools vs Handoff 区分、可组合记忆块、Host–Capability 安全边界 | §1、§4.1、§5.2、§6 组件操作层 |
| **MultiAgentBench** (2503.01935) · **OSWorld-MCP** · **MCP-Atlas** · **MCPAgentBench** | 多拓扑协作 KPI 基准与真实多步骤 MCP 工具操作评估 | §10.1 系统评估框架 |
