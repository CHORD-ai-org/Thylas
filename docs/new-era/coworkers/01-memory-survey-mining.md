# Thylas Coworker Memory — 前沿综述挖掘、逐图头脑风暴与机制筛选矩阵（Checkpoint 1）

**Date:** 2026-12-27  
**Track:** Line 2 · Coworker Memory & Cognitive Architecture（Unit 1 · Research Mining）  
**Stage:** Stage 0（约束与压测样本）+ Stage 1A（机制深挖）+ Stage 1B（9 张核心 Figure 独立视觉头脑风暴）→ **Checkpoint 1 评审稿**  
**Primary Reference:** *A Survey of Agent Memory in the Second Half: Towards Self-Evolving and Long-Horizon Agents* (TMLR 07/2026, arXiv:2602.06052v4, 90 pp., 218 papers)  
**Aligned Specs:** [01-component-bus-aggregate.md](../architecture/01-component-bus-aggregate.md) · [02-component-spec.md](../architecture/02-component-spec.md) · [SYSTEM-DESIGN.md](SYSTEM-DESIGN.md)

> **本篇定位**：这是进入正式设计方案（Stage 2 权衡决策 & Stage 3 正式规范 `02-coworker-memory-spec.md`）之前的**研究收敛底稿**。本篇不急于拍板最终 Schema，而是先把：**（1）Thylas 一期硬约束与 4 个真实压测样本**、**（2）论文全部 9 张 Figure 的逐图视觉拆解与独立头脑风暴**、**（3）全量候选机制的四象限筛选矩阵**彻底摊开，供 Checkpoint 1 审定。

---

## Part A · Stage 0：Thylas 一期硬约束与真实压测样本（过滤透镜）

为了防止被 90 页、218 篇学术综述“带偏”（陷入具身机器人、纯陪聊记忆或 RL 模型微调），所有进入讨论的机制都必须先过下面 **6 条一期硬约束** 与 **4 个真实压测样本**。

### A.1 一期硬约束（Non-Negotiable Guardrails）

| # | 硬约束 | 具体边界 | 排除的论文分支 |
| --- | --- | --- | --- |
| **C1** | **真实开放知识工作域** | 面向跨天/跨周、多文档、多工具/连接器（文件库、日历、Thread、Purpose 等）的复杂知识工作 | 具身机器人空间记忆、游戏社交仿真、高频视频流帧记忆 |
| **C2** | **一期不含 Meta Cognition** | 不做元认知调控层、不做运行时动态拓扑重构、不做 AMOD 自动组织修订；仅在记忆写/检/折操作处留 **append-only 事件探针（Event Tap）** | 顶层元认知调度器、组织级自改写闭环 |
| **C3** | **一期零模型训练 / 零权重微调** | 100% 运行在通用外部 LLM API + 外部持久存储（本地优先 SQLite/Postgres + 结构化文档）之上 | Parametric/Weights Memory、Latent/KV-Cache 内部记忆、SFT/RL 权重训练（仅借用 RL 的动作空间抽象） |
| **C4** | **Line 1 / Line 2 严格解耦** | Memory 层不直接操作外部组件内部实现；与 Line 1 `Component` 只通过 `inspect(L0/L1/L2)`、`snapshot(selector)`（含 `revision` + `truncated`）和 `execute` 接缝交互 | 把外部软件全量数据镜像复制到记忆库里做重型同步 |
| **C5** | **解耦 Human Approval** | 绝不在记忆底层原语里写死“每次写入必须人工弹窗审批”；改用 **客观来源分级 + 影响面/可逆性（`EffectProfile` / `InverseHandle`）+ 分区隔离**，把审批策略留给外层治理 | 任何“写一条记忆弹一次确认窗”的交互设计 |
| **C6** | **可审计、可追溯、可诚实弃权** | 每条长期记忆必须带 `provenance`（人说 / 组件观测 / Agent 推断）与版本锚点；无依据或源头过期时必须敢于 `Abstain`（诚实弃权） | 不可解释的黑盒向量混合、无溯源自动覆写 |

### A.2 四个真实 Thylas 压测样本（Stage 3 Dry-Run 验收锚点）

后续设计的任何 Coworker Memory 架构，都必须在 Stage 3 逐一跑通这 4 个“必炸现场”：

1. **SC-1 · 长程多组件上下文爆炸（Horizon × Schema Explosion）**
   - *现场*：Research Coworker 连续 3 周围绕一个课题推进，跨 6 个 Thread，涉及 40 份本地文件、Google Calendar 会议记录和 1 份持续演进的 Purpose 文档。单次工具读取常返回数万 token 原始内容。
   - *考察点*：Working Memory 能否做到“正文落盘、上下文留轻引用（Reference-instead-of-Raw）”与阶段性折叠（Folding）？3 周后开新 Thread 能否在不爆 token 的前提下接续工作？
2. **SC-2 · 中途目标转向与用户工作习惯推翻（Goal & Preference Drift）**
   - *现场*：第 1 周用户说“分析报告全部用英文，先列完整数据表再写结论”；第 3 周用户改口“对内草稿一律中文、结论先行，仅对外发布稿用英文”，同时项目的一个核心前提被证伪。
   - *考察点*：旧习惯与旧前提能否被明确失效（Supersede / Time-Validity），而不是在向量检索里因为高相似度作为“僵尸记忆”反复复活？
3. **SC-3 · 多 Coworker 协作写冲突与“幻觉记忆投毒”（Multi-Agent Conflict & HaluMem）**
   - *现场*：Research Coworker 与 Writer Coworker 协作同一项目；Research 在探索中途产生了一个尚未验证的中间猜测（事后证明是错的），如果直接写入共享语义记忆，Writer 会把它当成既定事实写进交付物并再次固化回记忆（回声室污染）。
   - *考察点*：能否实现 **Private Working/Episodic 与 Shared Memory 隔离**、**Episode 边界提交**、**硬约束区（Constraint）与试错反馈区（Feedback）分离**，阻断未验证中间态污染共享真相？
4. **SC-4 · 外部 Component 降级或版本漂移（Staleness & Honest Abstention）**
   - *现场*：Coworker 语义记忆中保存了一条结论：“依据 `q3-metrics.csv (rev: v4)`，毛利率为 62%”。两天后源文件被用户更新为 `rev: v7`，同时 Google Calendar 连接器 OAuth 过期进入 `health() = degraded`。
   - *考察点*：检索到该记忆时，系统能否察觉锚定 `revision` 已漂移（或依赖组件 `degraded`），主动提示重读或诚实弃权（`Abstain`），绝不拿着过时缓存硬答？

---

## Part B · Stage 1B：9 张核心 Figure 逐一独立头脑风暴

> 说明：以下 9 节均基于对原论文 PDF 对应页码的**高分辨率视觉审读**完成，逐图提炼其结构信息、Thylas 的真实站位、差异化空白与具体机制启发。

---

### Figure 1（p. 1）· Roadmap of Foundation Agent Memory

* **图面结构与视觉信号**：全篇总览路标图，将 Foundation Agent Memory 拆成五大主干板块——左半区为**内核架构**（Context Management、Foundation Memory Layer [Short/Long-Term, Explicit/Implicit]、Memory Control Plane、Memory System Architecture、Memory Lifecycle），右上为**环境适配分流**（`Context-Limited` vs `Context-Exploded`），右下为**评估、应用与未来方向**。
* **Thylas 坐标与判断**：
  * 图面最关键的架构声明是：**Memory Layer（存什么）** 与 **Memory Control Plane（何时读、何时写、何时折叠、何时遗忘）** 是两个独立模块；
  * 而在右上方的环境二分里，Thylas 100% 落在 **`Context-Exploded`（上下文爆炸型环境）**——工作区里天然有海量文件、多连接器、长历史，绝非把模型窗口拉到 1M token 就能解决。
* **独立头脑风暴（启发与避坑）**：
  1. **避坑**：不要把 Coworker Memory 设计成一个“带 CRUD 的数据库表 + 顶部塞进 System Prompt”。没有独立 `MemoryControlPlane`（哪怕一期是轻量动态策略），记忆库只会在两周内变成垃圾堆。
  2. **启发**：把 **Context Management（运行时窗口组装）** 与 **Long-Term Memory Store（跨周期资产）** 彻底解耦——这与我们既有的第一性原理 `Memory Binding ≠ Context Injection` 完全同构，并且直接对应对话 MVP 的 `ContextSnapshot` 预算与截断审计机制。

---

### Figure 2（p. 4）· Evolution from the First Half to the Second Half

* **图面结构与视觉信号**：一条清晰的时间演进轴：
  * **Pre-2023（Heuristic Era）**：固定启发式规则（Generative Agents 衰减打分、MemGPT 手动分页、Voyager 技能代码库）；
  * **2024（Static Workflow Era）**：预设静态抽写流水线（Reflexion、Mem0、Zep、AWM、MetaGPT）；
  * **2025（Adaptive & Learned Era）**：主动式、可演化、多形态协同记忆（A-Mem、MIRIX、AgentFold、Memory-R1、Mem-α、ReasoningBank、Dynamic Cheatsheet、ToolMem、Memp、Collaborative Memory、G-Memory）；
  * **2026+（The Second Half）**：面向长周期与自我演化的基础记忆层。
* **Thylas 坐标与判断**：
  * 行业绝大多数商业“Agent Memory 插件”其实还停留在 **2024 范式（每轮对话结束无脑抽 facts 灌进向量库/知识图谱）**；
  * Thylas 一期不做 2025 末的 RL 端到端权重训练，但设计范式必须站在 **2025 主动控制 + 显式技能沉淀 + 阶段折叠** 这一代，而不是倒退回 2024 静态抽取管道。
* **独立头脑风暴（启发与避坑）**：
  1. **启发**：重点吸收 2025 代的四个“低成本高收益”突破：**AgentFold（主动轨迹折叠）**、**ReasoningBank（从成败双轨提炼可迁移策略）**、**ToolMem（工具/组件使用经验记忆）**、**Collaborative Memory（多主体私有+共享混合隔离）**。
  2. **避坑**：坚决拒绝“每轮回复后无脑自动调用一次 LLM 抽取所有事实写入全局记忆”的 2024 范式——那是虚假记忆与噪声雪崩的最大源头（直接击穿 SC-2 和 SC-3）。

---

### Figure 3（p. 6）· Conceptual Illustration of Foundation Agent Memory

* **图面结构与视觉信号**：三层闭环概念图——上方是 **Agent 推理与执行体**，中间是一道双向门控的 **Active Memory Control Plane**（包含 Read / Write / Update / Consolidate / Forget 五类控制动作），下方是 **多形态记忆底质（Working / Episodic / Semantic / Procedural）**，右侧连接持续变化的 **真实动态环境与人类**。
* **Thylas 坐标与判断**：
  * 这张图把 Line 1 和 Line 2 的关系照得最透亮：**图中的“Dynamic Environment”在 Thylas 里就是 `Line 1: Components + Bus + Aggregate`**！
  * 因此，记忆系统不是封闭在对话框里的“内循环”，而是夹在 **Coworker 推理体** 与 **外部真实 Component 状态** 之间的认知缓冲层。
* **独立头脑风暴（启发与避坑）**：
  1. **核心创意 · `Reference-Anchored Memory`（版本锚定记忆）**：凡是源于外部 `Component`（文件、日历、GitHub Issue、PurposeDoc）的观测记忆，在存储结构上强制携带 `{ componentId, selector, observedRevision }`。记忆库只存**蒸馏后的理解/摘要/结论 + 版本指针**，不囤积原始文件副本。读取时可廉价比对 `observedRevision` 与当前组件 `revision`，直接一举解决 **SC-4 过期缓存问题**！
  2. **启发**：把 Control Plane 的 5 个动词明确落成代码级契约接口，一期由规则 + 动态 Prompt 驱动，二期开放给 Meta Cognition 监控和策略优化。

---

### Figure 4（p. 9）· Full Taxonomy of Agent Memory

* **图面结构与视觉信号**：整篇论文最完整的分类全景树，把 218 篇文献沿 4 条大干展开：
  1. **Mechanisms**：Storage Substrate（External: Vector / Text / Structural / Hierarchical vs Internal: Weights / Latent / KV）× Cognitive Type（Sensory / Working / Episodic / Semantic / Procedural）× Subject（User-Centric vs Agent-Centric）；
  2. **Operations & Architecture**：Single-Agent（Acquisition / Encoding / Storage / Retrieval / Maintenance）× Multi-Agent（4 架构 × 3 路由 × 2 冲突控制）；
  3. **Learning Policies**：Prompt-Driven（Static vs Dynamic）vs SFT vs RL；
  4. **Environments, Evaluation, Applications, Future**。
* **Thylas 坐标与判断**：
  * 这张图最大的价值不是“全都要”，而是作为 **架构剪枝清单（Pruning Checklist）**——让每一项“不做”都有学术级依据，而不是拍脑袋遗漏。
* **独立头脑风暴（启发与避坑）**：
  1. **剪枝红线**：
     * Storage Substrate：只取 **External（Text Record + Structural Relational/Graph-Lite + Hierarchical Multi-Store）**，可选轻量语义检索索引；彻底砍掉 Internal（Weights / Latent / KV）。
     * Cognitive Type：只取 **Working + Episodic + Semantic + Procedural 四层**；彻底砍掉 Sensory（一期无实时视听流）。
     * Subject：**双主体并重（User-Centric + Agent-Centric）**——见 Figure 5 的重大发现。
  2. **分层存储直觉**：不要强迫所有四类记忆塞进同一种物理结构！论文 §3.1 Table 1 清楚表明不同底质优劣互补：Working 用**有界内存/快照结构**，Episodic 用**时间线不可变事件日志**，Semantic 用**版本化结构化卡片/主题文档 + 轻关联边**，Procedural 用**可读可版本化的 Markdown/JSON Skill & Playbook**。

---

### Figure 5（p. 20）· Cognitive Mechanism × Memory Subject（2×5 文献分布与时间演化矩阵）

> **★ 全论文最具战略含金量的一张图！**

* **图面结构与视觉信号**：一个 `2 行（User-Centric / Agent-Centric）× 5 列（Sensory / Working / Episodic / Semantic / Procedural）` 的气泡+时间点阵图（点越靠右越接近 2025 末），精确标出了每格的论文数量：
  * **Agent-Centric 行**：`Working (55)`、`Episodic (46)`、`Semantic (41)`、`Procedural (28，2025 年急剧爆发)`、`Sensory (11)`；
  * **User-Centric 行**：`Semantic (47)`、`Episodic (40)`、`Working (18)`、**`Procedural (仅 7 篇！)`**、`Sensory (3)`；
  * 更致命的是原文图下结论：**现有 benchmark 与系统几乎从不同时要求两行共存**，导致学术界与产品界被硬生生撕成两派——“懂用户但不干活的聊伴记忆” vs “能干活但不懂老板习惯的刷题工具人记忆”。
* **Thylas 坐标与差异化楔子**：
  * **一个真正的“Coworker（同事）”恰恰定义在两行的交集上！**
  * 更惊人的是那个几乎空白的格子——**`User × Procedural`（全领域仅 7 篇）**！在真实职场里，一位靠谱同事最值钱的记忆是什么？
    * 不是记住你“喜欢猫”（`User × Semantic`），
    * 而是记住 **“这位用户/团队习惯怎样工作”**：比如“写给客户的方案必须先出 3 条反驳假设”、“凡是改日历以外的本地草稿直接改完附 diff，不要每次来问我”、“做竞品分析固定用这个三段结构、优先查某两个组件”。
* **独立头脑风暴（启发与避坑）**：
  1. **杀手级设计提案 · 把 `Procedural Memory` 一分为二（双轨程序性记忆）**：
     * **`Agent Procedural（Domain & Component Skills）`**：关于“怎么高效操作某个 Thylas Component、某类任务的通用方法论与踩坑教训”（类似 *ToolMem* + *ReasoningBank* + *Claude Agent Skills*），**可跨用户/跨 Coworker 复用**；
     * **`User Procedural（Collaboration SOP / Working Preferences）`**：关于“与当前用户/团队协作的个人工作流习惯、交付格式偏好、沟通节奏与自主度偏好”，**强绑定 Owner/Workspace，且直接支持 SC-2 的漂移覆写**！
  2. **避坑**：绝不要把 `User Procedural` 混写进 `User Semantic`（画像大杂烩），因为画像是描述“人是谁”（缓慢变化），而协作 SOP 是指导“事怎么做”（高频触发、直接进执行指令、常随项目阶段切换）。

---

### Figure 6（p. 25）· Single-Agent 5 Operations & Multi-Agent Memory Architecture

* **图面结构与视觉信号**：上下两层精密架构图：
  * **上半部（Single-Agent Lifecycle）**：`Acquisition（获取）→ Encoding（编码）→ Storage（存储）→ Retrieval（检索）→ Maintenance（巩固/衰减/遗忘）` 形成完整闭环；
  * **下半部（Multi-Agent Space）**：明确拆成三个设计维度——
    1. **4 种拓扑架构**：`Private-only`、`Shared-workspace`、`Hybrid（Private + Shared）`、`Orchestrated（如 MIRIX 专职记忆管理者）`；
    2. **3 种读写路由**：`Orchestrator-based`、`Agent-Initiated`、`Memory-driven（如 G-Memory 记忆驱动路由）`；
    3. **2 类冲突与防污染控制**：`Write Control（Memory-R1 式 ADD/UPDATE/DELETE/NOOP + WebCoach 式 Episode 边界隔离）` 与 `Feedback Loop（EvoMem 式 Stable Constraint Memory + Growing Feedback Memory 分离）`。
* **Thylas 坐标与判断**：
  * 多 Coworker 拓扑必然是 **`Hybrid Architecture`**（每个 Coworker 独享 `Private` 的 Working/Episodic/个人工作笔记 + 项目/工作区级 `Shared` 的 Semantic/Constraint/Skills），完美对齐 `SYSTEM-DESIGN.md` 的 `Personalized Memory View`；
  * 一期路由采用 **`Agent-Initiated`（Coworker 主动按需检索与提交提案）**，把 `Orchestrator-based` 和 `Memory-driven` 留给二期 Meta Cognition；
  * **最关键的一期宝藏是右下角的 `Conflict Control`**：直接给出了 **SC-3（多 Coworker 冲突与投毒）** 和 **“无需事事人工弹窗审批”** 的结构性解法！
* **独立头脑风暴（启发与避坑）**：
  1. **核心创意 · 借 EvoMem 思想把 Shared Memory 拆成“稳态约束区 + 演化经验区”**：
     * **Constraint Zone（硬约束/真相区）**：如 Purpose、已确认项目决策、用户明确下达的红线规范。**只允许低频、强校验、带版本和 `InverseHandle` 的显式提交**（可配策略决定是否需要人类确认或复核）；
     * **Feedback / Experience Zone（经验/线索区）**：Coworker 从运行中提炼的试错教训、草稿洞察、工具避坑技巧。**允许 Coworker 在 Episode 结束后自主写入（Optimistic Write + 带置信度 + 标注 `agent-inferred` + 可一键回滚/衰减）**，无需每次打断人类！
  2. **核心创意 · WebCoach 铁律（Episode Boundary Commit）**：任何 Coworker 在单次 Run/Task 进行到一半时的中间推理与未验证猜测，**严禁写入 Shared Memory**，只允许待在自身 `Working Memory`；只有当一个 Episode（Task / Thread 阶段）收敛或显式产出结果后，才触发一次 **Consolidation Pass** 决定哪些值得晋升为长期记忆。
  3. **避坑**：不要忽略第 5 步 **Maintenance（遗忘与合并）**！必须设计最小化的定期/触发式合并与衰减规则（比如长期未被引用且低置信度的 `agent-inferred` 条目自动降权归档，绝不物理删除审计记录，但退出默认检索池）。

---

### Figure 7（p. 30）· Memory Optimization & Learning Policies

* **图面结构与视觉信号**：三轨演进图——左侧是 **Prompt-Driven Control**（Static 规则 vs Dynamic 自适应提示控制），中间是 **SFT（轨迹模仿微调）**，右侧是 **RL（端到端策略优化，把记忆管理形式化为一组显式离散动作：`ADD / UPDATE / DELETE / NOOP / TRIM / FOLD`）**，通过下游任务奖励反向更新记忆控制策略。
* **Thylas 坐标与判断**：
  * 按约束 C3，一期坚决只做 **Dynamic Prompt-Driven Control**（零微调、零 RL 训练）；
  * **但真正高明的架构师会“偷走 RL 派最值钱的副产品”——它的离散记忆动作原语（Memory Action Space）！**
* **独立头脑风暴（启发与避坑）**：
  1. **核心创意 · `MemoryAction` 统一离散协议（一期 Prompt 驱动，二期无缝接 RL / Meta Cognition）**：
     把一切记忆变更收敛为 **7 个标准结构化动作**：
     * Working 侧：`LOAD_REF`（加载组件引用）、`FOLD`（折叠已完成轨迹）、`EVICT`（逐出低价值上下文）；
     * Long-Term 侧：`ADD`（新增）、`UPDATE`（修订/使旧版失效）、`ARCHIVE`（逻辑遗忘/降权，不硬删）、`NOOP`（明确判断无需记录）。
  2. **为什么这招一箭三雕**：
     * **可审计 & 可逆**：每一笔 `MemoryAction` 本身就是一个带 `InverseHandle` 的事务记录，可回滚、可复盘；
     * **天然兼容 `NOOP` 抑制噪声**：显式把 `NOOP` 放进动作空间，配合提示词鼓励“无新信息则选 `NOOP`”，大幅压低 2024 范式的冗余写入；
     * **二期零返工**：每个动作天然附带 `(state_summary, action, downstream_outcome)` 日志，二期要做自动评估、策略提示调优甚至轻量策略模型，数据管道零改造直接就绪。

---

### Figure 8（p. 46）· Applications of Foundation Agent Memory（12 领域辐射图）

* **图面结构与视觉信号**：一张 12 瓣辐射星图，中心为 `Foundation Agent Memory`，向外辐射 12 个垂直领域：`Education`、`Scientific Research`、`Gaming & Simulation`、`Robotics`、`Dialogue System`、`Healthcare`、`Workflow Automation`、`Software Engineering`、`Online Streaming & Recommendation`、`Information Search`、`Finance & Accounting`、`Legal & Consulting`，每瓣列出代表系统。
* **Thylas 坐标与判断**：
  * 视觉上一眼就能看出学术界最大的碎片化现象：**几乎每篇代表系统都只活在 1 个花瓣里**（比如 `AgentFold` 只在 Information Search，`ToolMem/AWM` 只在 Workflow Automation，`MetaGPT/SWE-Effi` 只在 Software Engineering，`Mem0/A-Mem` 只在 Dialogue System）。
  * **Thylas 不是单一花瓣产品，而是“5 个知识工作花瓣的跨界底座”**：同时覆盖 **Information Search + Workflow Automation + Scientific Research/SWE + Legal & Consulting（严格溯源）+ Dialogue（长期人机默契）**。
* **独立头脑风暴（跨花瓣“借壳”清单）**：
  1. **从 `Healthcare`（TheraMind / H²Memory）借走最被低估的一招**：H²Memory 把 **Objective Logs（客观生理/系统日志）** 与 **Subjective Dialogue（主观对话叙述）** 物理分离。迁移到 Thylas：**把 `Component Execution Evidence`（客观发生过什么命令调用、改了什么 revision、报了什么错）与 `Conversational Claims`（用户在聊什么、Agent 猜了什么）彻底分开存**！这是杜绝 Agent 把自己说过的话当客观事实的治本之策。
  2. **从 `Legal & Consulting` 借走**：每条核心语义记忆强制挂接 **Claim-Level Provenance**（来源 Thread / Message / Component Snapshot Revision），直接满足 Thylas 的专业信任感。
  3. **从 `Information Search (AgentFold)` + `Workflow Automation (ToolMem / AWM)` 借走**：长程探索时做“分支折叠保留结论指针” + 积累“针对具体 Component 的操作技巧卡片（Component Playbook）”。
  4. **坚决不借的花瓣**：`Robotics`（空间地标图）、`Gaming`（情绪人格衰减仿真）、`Online Streaming`（高吞吐视频窗口过滤）——与知识工作无关，全部剔除。

---

### Figure 9（p. 49）· Future Directions and Challenges（6 大前沿支柱）

* **图面结构与视觉信号**：总结全领域的 6 根未解支柱：
  1. `Trustworthy, Privacy-Preserving & Hallucination-Resistant Memory`（可信、防幻觉记忆 *HaluMem*）；
  2. `Multi-Human-Agent Collaborative Memory`（多人多 Agent 协作记忆与权限隔离）；
  3. `Unified Continual & Multimodal Memory`（持续多模态记忆）；
  4. `Standardized Dynamic Evaluation`（动态评估：更新、遗忘、弃权、在线测试时学习 TTL）；
  5. `Efficiency & Scalability`（延迟、Token 成本、存储膨胀治理）；
  6. `Safe Self-Evolution & Governance`（安全的自我演化与技能漏洞防范）。
* **Thylas 坐标与判断**：
  * 这张图提醒我们：**“记住更多”已经不是门槛，“记对、忘掉过时的、不中毒、不编造、算得起账”才是下半场的真正壁垒。**
  * 论文在 §3.2.5 和 §9 特别点出的两项 2026 实证警告必须刻进 Thylas 设计纪律：
    * *Li et al. (2026)*：纯靠 Agent 自发生成的 Procedural Skills 目前仍普遍弱于人类整理/校验过的技能；
    * *Liu et al. (2026) & Song et al. (2026)*：共享 Procedural Skills 存在安全漏洞传播与“技能技术债”（过时/冲突技能越堆越烂，必须支持 merge / repair / retire）。
* **独立头脑风暴（启发与避坑）**：
  1. **Skill 治理分级（回应 Li / Liu / Song 2026 警告）**：Thylas 的 Procedural Skill 必须有明确成熟度状态机：`draft (agent-observed) → candidate (tested ≥ N times) → verified (human-endorsed or high-pass-rate) → deprecated/retired`。一期绝不允许 Agent 自动写一条 Skill 就立刻全工作区广播生效！
  2. **把“动态四维指标”直接搬进 Stage 4 验收集**：不只测“有没有回忆起来（Recall）”，必须强制测四件事：
     * **Memory Integrity / False Memory Rate**（SC-3：有没有编造或误把推测当事实）；
     * **Update & Drift Refresh Rate**（SC-2：新偏好/新结论覆盖旧记忆的成功率）；
     * **Honest Abstention Rate**（SC-4：组件降级或源头漂移时能否诚实拒答）；
     * **Token & Latency Overhead**（SC-1：引入记忆层后长程任务的总成本是否真的下降，而不是反而暴涨）。

---

## Part C · Stage 1A：全量机制筛选与取舍矩阵（Mechanism Selection Matrix）

基于 §3–§7 全文（含 Tables 1–5）与上述 9 张 Figure 的视觉拆解，将所有候选记忆机制划入四类决策：

| 机制 / 代表方法 | 所属维度 | 决策标签 | Thylas 落地 / 降维方式 | 对应压测样本 | 成本与副作用风险 |
| --- | --- | --- | --- | --- | --- |
| **External Hierarchical Multi-Store** (*MIRIX* 思想，去重型多 Agent 管家) | Storage (§3.1) | `[直接采用]` | 物理上采用 4 类职责分离存储：Working（有界会话态）、Episodic（不可变事件流）、Semantic（版本化卡片/主题文档）、Procedural（可读 Skill/SOP 文档），全部落在本地 SQLite/Postgres + 结构化文件 | SC-1, SC-2, SC-3 | 需维护统一对象 ID 与检索路由，避免四库割裂 |
| **Reference-instead-of-Raw Working Memory** (*Labate et al.* + Line 1 `snapshot`) | Working (§3.2.2) | `[直接采用]` | 大型 Component 输出落盘/留引用指针 `{componentId, selector, revision}`，上下文只放摘要与按需拉取句柄 | SC-1, SC-4 | 多一次按需展开往返，需控制指针颗粒度 |
| **Episode-Boundary Commit** (*WebCoach*) | Episodic (§3.2.3) | `[直接采用]` | 运行中禁止写共享长时记忆；仅在 Episode（Task/阶段）结束时做一次统一归档与提炼 | SC-3 | 长任务若中途崩溃需靠 Working checkpoint 恢复 |
| **Dual-Subject Procedural Split（`Agent Procedural` + `User Procedural`）** (Figure 5 空白 + *ToolMem / ReasoningBank*) | Procedural (§3.2.5 & §3.3) | `[直接采用]` | 显式拆分“组件/领域技能库”与“用户协作 SOP/偏好库”，均采用人类可读、可编辑、带版本与状态机（`draft/verified/retired`）的文档格式 | SC-1, SC-2 | Agent 自生成技能质量不稳（Li 2026），需默认先入 `draft` 且带使用反馈计数 |
| **Hybrid Multi-Agent Isolation + Constraint/Feedback 双区** (*Collaborative Memory* + *EvoMem*) | Multi-Agent (§4.2) | `[直接采用]` | Private（Coworker 私有工作/情景记忆）+ Shared（项目共享区）；共享区内物理隔离 **Constraint Zone（稳态硬约束）** 与 **Feedback Zone（试错经验流）** | SC-3 | 需清晰界定何时允许从 Feedback 晋升到 Constraint |
| **Bi-Temporal / Validity Window & Supersede 链** (*Zep* 思想) | Semantic (§3.2.4) | `[直接采用]` | 每条 Semantic / User Procedural 记忆带 `validFrom / validTo / supersededBy` 与 `observedRevision`，更新时**不静默覆写**而是拉起新版本并把旧版标为失效 | SC-2, SC-4 | 查询时必须默认过滤已失效版本，防止旧版召回 |
| **Provenance 三元归属 + 客观/主观分离** (*Legal* + *H²Memory*) | Trustworthy (§8–§9) | `[直接采用]` | 强制区分 `human-stated` / `component-observed` / `agent-inferred`；客观执行日志与对话推理结论分表存储 | SC-3, SC-4 | 略增 schema 字段，但对防 HaluMem 收益极大 |
| **离散 `MemoryAction` 动作契约** (*Memory-R1 / MemAct* 动作空间) | Policy (§5.3) | `[借思想降维]` | 一期不用 RL 训练，改用 Dynamic Prompt 输出 7 类标准动作（`LOAD_REF / FOLD / EVICT / ADD / UPDATE / ARCHIVE / NOOP`）+ 附带 `InverseHandle` | SC-1, SC-2, SC-3 | Prompt 遵循结构化输出偶发漂移，需做严格 schema 校验 + 失败降级 `NOOP` |
| **Proactive Trajectory Folding** (*AgentFold / ACON*) | Working (§3.2.2) | `[借思想降维]` | 不训练专用折叠模型；一期按 token 水位线（如 65%）或子步骤完成触发结构化折叠：保留“目标 + 关键结论 + Component Revision 引用 + 未决问题”，原文归入 Episode 日志 | SC-1 | 折叠过猛会丢细节，必须支持通过引用回溯原 Episode |
| **轻量语义关联（Zettelkasten / Topic Doc）** (*A-Mem / Infini Memory*) | Semantic (§3.2.4) | `[借思想降维]` | 不建重型 Neo4j 本体图谱；一期用“主题文档（Topic Doc）+ 显式引用边（`linksTo / contradicts / derivedFrom`）”+ 混合检索（BM25/关键词 + 轻量向量/元数据过滤） | SC-1, SC-2 | 超大规模（>10万条）后需二期引入层级索引或专用向量库 |
| **Memory Maintenance（合并 + 衰减归档）** (§4.1 Step 5 + *Song et al. 2026*) | Maintenance (§4.1) | `[借思想降维]` | 一期不做复杂认知遗忘曲线仿真；改用简单可解释的“置信度 + 命中计数 + 过期检测”定期整理（合并重复项、将过期/长期未用 `agent-inferred` 项移入 `archived`） | SC-1, SC-2 | 归档阈值设太紧可能误伤低频重要规范（故 `human-stated` / `Constraint` 永不自动衰减！） |
| **Eval-First 动态评估指标集** (*HaluMem / Evo-Memory* §7) | Evaluation (§7) | `[借思想降维]` | 直接在本地建 12–16 条围绕 SC-1~SC-4 的回归用例，自动/半自动测 4 项指标：检索召回、False Memory Rate、漂移刷新率、诚实弃权率 + Token 账单 | 全部 SC | 需先写死判定口径再编码 |
| **Meta Cognition 事件探针 & 策略覆写槽** (Line 2 Phase 2) | Upper Plane | `[仅留二期接口缝]` | 每次 `MemoryAction` 与检索打分写入 append-only `MemoryEventLog`；`MemoryController` 抽象为可插拔接口，二期可接入 Meta Cognition 监控、跨任务策略调优或轻量策略模型 | — | 几乎零成本，唯一纪律是禁止一期提前写元认知控制逻辑 |
| **Memory-Driven Multi-Agent Routing** (*G-Memory / CRMWeaver*) | Multi-Agent (§4.2) | `[仅留二期接口缝]` | 一期只做 `Agent-Initiated` 检索；记忆条目保留 `ownerCoworkerId / domainTags / taskOutcome` 元数据，为二期 Transactive Memory（谁擅长什么）和记忆驱动路由留接口 | — | — |
| **跨多端 / 多模态 Sensory Memory** | Cognitive (§3.2.1) | `[仅留二期接口缝]` | Episodic 条目保留 `attachments / modality` 扩展字段，一期仅处理文本与结构化 Component 快照 | — | — |
| **Internal Memory（Weights / LoRA / Latent / KV-Cache 注入）** | Storage (§3.1) | `[明确舍弃]` | 违背 C3/C6：不可审计、不可精确撤销、无法支持多 Coworker 实时隔离与外部 LLM API | — | 灾难性遗忘、黑盒幻觉 |
| **SFT / RL 端到端记忆策略训练** (*Mem-α / Memory-R1 训练管线*) | Policy (§5.2–5.3) | `[明确舍弃]` | 一期无海量真实工作轨迹数据，且底座模型迭代极快，绑死微调模型得不偿失（只借其动作空间） | — | 训练维护成本极高、锁死基座模型 |
| **每轮自动全量抽取写入全局知识图谱** (2024 静态流如无约束 Mem0) | Operation (§4.1) | `[明确舍弃]` | 高噪声、高成本、极易引发 HaluMem 自我污染与 SC-2 僵尸偏好复活 | — | 3 周内检索信噪比崩溃 |
| **底层强制 Human Approval 写门禁** | Governance | `[明确舍弃]` | 违背 C5：把策略耦合进存储层，造成无止境弹窗确认；改由分区（Constraint vs Feedback）+ `EffectProfile` + `InverseHandle` 承接 | — | 严重破坏长程自主工作体验 |

---

## Part D · Checkpoint 1 评审清单（进入 Stage 2 前的 4 个核心拍板点）

在进入 **Stage 2（关键机制 A/B/C 深度权衡）** 之前，需要你确认以下 4 个方向性判断：

1. **核心差异化赌注（Figure 5 空白）**：是否认同把 **`Procedural Memory` 显式拆成 `Agent Procedural（组件与领域技能）` + `User Procedural（用户个人协作 SOP / 习惯）`** 作为 Thylas Coworker Memory 的标志性一等结构？
2. **共享记忆防污染与“免弹窗”解法（Figure 6 + C5）**：是否认同用 **“Episode 边界提交 + Shared 内部物理拆分 `Constraint Zone`（强校验硬约束）与 `Feedback Zone`（Coworker 可乐观写入、带 `InverseHandle` 可随时回滚的经验区）”** 来同时解决 SC-3 防投毒和“不必事事 Human Approval”？
3. **与 Line 1 `Component` 的版本锚定契约（Figure 3 + SC-4）**：是否认同 **Memory 绝不复制外部 Component 原文，而是强制存 `{ componentId, selector, observedRevision }` 版本指针**，读取时自动做版本新鲜度校验并在过期/降级时触发重读或 `Abstain`？
4. **检索基础设施一期降维度**：一期 Semantic / Episodic 检索是走 **“A · 零外部依赖的本地混合检索（Postgres/SQLite FTS 全文 + 结构化元数据/时间/版本过滤 + 可选轻量本地/API Embedding）”**，还是你希望一期就引入专门的图数据库 / 独立向量库？

> **下一步**：你确认（或修正）上述 Checkpoint 1 内容后，我立刻进入 **Stage 2**，针对 4–5 个最硬的工程权衡（如 Working Memory 折叠策略、Constraint 晋升机制、检索排序与新鲜度衰减公式、Coworker Memory 与对话 MVP `SpaceOverview`/GSC 的衔接边界）给出 A/B/C 方案对比与信心评级。
