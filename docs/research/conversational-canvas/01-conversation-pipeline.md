# Conversational Canvas — Conversation Pipeline 设计处理稿

> Date: 2026-11-27 · Source: 创始人长文本（当日口述整理）。
> 处理范围：清理格式、按研究纪律标注结论性质、按决策点登记状态；未改变任何主张。
> 关联：`00-initial-design.md`（Canvas 初步设计，原文存档）。本文只处理 Pipeline。
> 文献对照：`03-literature-foundations.md`（2026-11-27 追加；§8 只登记文献带来的修正，不改写 §1–§7）。
> Schema 草案：`04-schema-drafts.md`（ExplorationBrief / CanvasChangeSet，未实现）。
> **已被修正**：Pipeline 结构调整——新增 Input Understanding、Planning & Orchestration；Canvas Update 降为输出支线而非终点。以 `06-boundary-correction.md` 为准。§1、§4 相关表述过期。
> 标注：【事实】已验证 /【直觉】未验证判断 /【假设】待验证前提 /【提案】建议方案 /【开放】未裁定。

## 0. 设计起点

不先设计固定 Pipeline。先确定两件事：一次对话如何产生；Canvas 在其中扮演什么角色。

**核心原则【提案】**：Pipeline 不只是把用户输入转成 Agent 回答，而是把用户输入逐步转化为一个可观察、探索、修改、持续积累的工作状态。

三个并行过程：
1. Agent 如何理解和探索问题。
2. Agent 如何决定下一步做什么。
3. Agent 如何把有效成果转成 Canvas 结构。

## 1. Pipeline 总体结构【提案】

| # | 阶段 | 职责 |
| --- | --- | --- |
| 01 | Input Reception | 接收用户消息、Canvas 操作、工作上下文 |
| 02 | Context Assembly | 组装历史、Artifacts、Methodologies、项目上下文 |
| 03 | Exploration | 探索问题空间、可能路径、未知因素、启发式问题 |
| 04 | Planning & Selection | 选择方向，制定执行策略 |
| 05 | Execution | 研究、推理、工具调用、内容生成 |
| 06 | Synthesis & Evaluation | 整合结果、检查一致性、评估是否继续探索 |
| 07 | State & Canvas Update | 生成结构化工作状态，更新节点和关系 |
| 08 | Response Delivery | 交付回答、Canvas 变化、下一步入口 |

**不是每次都完整执行【提案】**：简单问题可从 Context Assembly 直接进入回答；复杂问题在 Exploration / Planning / Execution 之间多轮循环。

## 2. 逐层设计

### 2.1 Input Reception：输入接收

三种入口【提案】：

| 输入类型 | 示例 |
| --- | --- |
| Conversational Input | 用户发送一条消息 |
| Canvas Interaction | 展开节点、修改内容、建立关系 |
| External Event | 工具执行完成、研究结果返回、外部数据更新 |

三者统一为 Input Event。Canvas Interaction 不只是前端事件：点击「展开」可触发 Agent 对该节点进一步探索。

需区分【开放】：纯视觉操作（拖动节点）不唤醒 Agent；语义操作（修改架构节点）可能需要唤醒。判定规则未定。

### 2.2 Context Assembly：上下文组装

回答一个问题：Agent 处理当前问题时应知道什么？

上下文来源【提案】：当前 Conversation、Canvas 节点与关系、用户 GSC、已有 Artifacts、用户方法论、相关项目与外部资源、当前任务历史执行状态。

**原则【提案】**：不全量塞进 LLM Context。先做相关性筛选，再按类型组织。
例：展开 Architecture Node 时，优先给该节点内容、父子关系、关联 Artifacts、相关历史，不重新加载整个 Workspace。

### 2.3 Exploration：搜索空间探索【提案·最值得投入研究】

定义：正式执行前，识别问题的可能解释、潜在路径、关键未知因素、可利用资源。不是 Brainstorming Prompt，是独立处理阶段。

四步骤【提案】：
- **A. Problem Framing**：识别目标、意图、问题边界。
- **B. Possibility Generation**：生成解决路径、假设、研究方向。
- **C. Heuristic Examination**：用启发式问题查盲点、未知、约束、机会。
- **D. Exploration Synthesis**：整理为候选方向与待验证假设。

Heuristic Examination 的定位【提案】：启发式问题文档不是 Prompt 集合，是可复用的 Exploration Methodology。创始人提到将制作该文档（背景，待核）。

| 探索维度 | 启发式问题 |
| --- | --- |
| Decomposition | 能否拆成更小的独立问题？ |
| Reframing | 用户是否在解决错误的问题？ |
| Analogy | 是否存在其他领域的相似结构？ |
| Contradiction | 当前假设之间是否矛盾？ |
| Missing Information | 哪些关键事实尚未获得？ |
| Alternatives | 是否存在完全不同的解决路径？ |
| Consequences | 采用该方案会产生什么二阶影响？ |

不每次全跑【提案】：按问题特征选择启发式方法。

**输出：`Exploration Brief`【提案】** — 临时结构化对象，字段：Problem Definition、Candidate Directions、Key Hypotheses、Unknowns、Constraints、Relevant Resources、Recommended Next Steps。
不等于最终回答；不要求全部永久保存。可选择性反映到 Canvas。

### 2.4 Planning & Selection：规划与选择【提案】

Exploration 扩大可能性空间，Planning 负责收敛。
需决定：当前最值得做什么、哪些并行、哪些有依赖、哪些未知必须先解、是否需用户参与。

**用户决策权【提案】**：路径存在重大取舍或用户偏好不明时，交给用户。Canvas 直接呈现多个候选方向供选择，不让用户通过聊天重新描述决定。

### 2.5 Execution：执行【提案】

可执行：内部推理、搜索、读文档论文、调用用户方法论、操作外部工具、生成结构化内容、创建工作对象。

**架构克制【提案】**：现阶段不引入复杂 Multi-Agent。采用 Orchestrator + Tool Registry，统一 Agent 决定执行顺序；未来再把特定能力独立为 Specialist。

### 2.6 Synthesis & Evaluation：整合与评估【提案】

不直接结束 Pipeline。多执行结果可能矛盾，或没解决原始问题。

动作：合并来源信息、检查结论一致性、识别未解决问题、检查是否偏离原始目标、判断是否需要再探索。

循环：Execution → Evaluation → 结果充分？→ 是：整理结果；否：重新探索或调整计划。
必须设预算、停止条件、用户介入机制，避免无限循环【提案】。

### 2.7 State & Canvas Update：状态更新【提案·Thylas 关键差异】

执行结果不能只是一段 Markdown。要识别哪些成为新节点、哪些更新现有节点、哪些建立新关系。

映射示例：

| 成果 | Canvas 对象 |
| --- | --- |
| 新观点 | Semantic Content Node |
| 找到相关论文 | Evidence Node |
| 发现已有方法论 | Methodology Reference |
| 可执行任务 | Action Node |
| 用户确认的正式方案 | Artifact |

**Change Set【提案】**：本轮工作对共享状态提出哪些修改，由系统验证、应用，维护节点身份、版本、关系一致性。不让 LLM 任意改库。
Canvas 因此不每轮重生成，而是增量生长。

## 3. 两个循环【提案】

八个阶段是逻辑组织，运行时至少需要两个循环：

- **Loop A — Exploration Loop**：寻找方向、缩小不确定性。Exploration → Evaluation of Possibilities → Refined Exploration，直到方向明确或需用户介入。
- **Loop B — Execution Loop**：把选定方向转成成果。Planning → Execution → Evaluation，必要时重规划、重执行或返回 Exploration。

两循环可交替。执行中发现根本性理论问题，应允许返回 Exploration，不沿错误计划继续。

## 4. Canvas 何时介入【提案】

不把 Canvas Update 全放最后——否则用户在工作期间只能等待。引入 **Progressive Canvas Generation**：

| Pipeline 阶段 | Canvas 表现 |
| --- | --- |
| Input Reception | 显示当前任务 |
| Context Assembly | 显示相关上下文（按需） |
| Exploration | 逐步出现探索方向与未知因素 |
| Planning | 形成候选路径和任务关系 |
| Execution | 更新任务状态、生成内容节点 |
| Evaluation | 标记已验证 / 待验证 / 存在冲突 |
| State Update | 将确认的变化写入工作状态 |
| Response | 显示最终成果及下一步入口 |

三状态【提案】：**Provisional** 临时探索结果 / **Committed** 已确认并进入工作状态 / **Persisted** 已存为长期资产。
用途：避免把 Agent 随口提出的想法误认为用户已确认的事实。

## 5. Orchestration Policy【提案】

Pipeline 不只靠固定顺序。需要一个机制决定是否 Exploration、探索到什么程度、是否搜外部信息、是否调 Methodology、是否需用户确认、是否生成 Canvas Node、何时停止。

不一定是独立 Agent；初期可为 Orchestrator 内部一组决策逻辑。

| 模式 | 适用 | 流程 |
| --- | --- | --- |
| Direct | 简单任务（解释技术概念） | 轻量 Context Assembly → Execution → Response |
| Exploratory | 开放问题（讨论新产品设计方向） | Context Assembly → Exploration → Planning → Execution |
| Deep Work | 复杂工作（设计完整 Agent Framework） | 多轮 Exploration / Planning / Execution / Evaluation，关键决策点允许介入 |

## 6. 待定问题（均未裁定）

| # | 问题 | 创始人倾向【直觉】 | 状态 |
| --- | --- | --- | --- |
| Q1 | Exploration 是什么性质？ | 通用认知处理阶段，非专门发散创意模块；可发现新方向、识别问题、寻找已有知识、发现矛盾 | 开放 |
| Q2 | Agent 是否持续向 Canvas 输出中间结果？ | 应该，但区分临时结果与正式状态；不让用户被低价值节点淹没 | 开放 |
| Q3 | Exploration 由谁控制？ | Adaptive Orchestration：系统判断探索深度，用户可主动扩大 / 缩小 / 跳过 | 开放 |

**下一步建议【提案】**：先集中讨论 Q1。定义 Exploration 的目标、输入、输出、内部机制，再决定是否需要独立 Agent、模块或专门算法。

## 7. 决策状态登记

| 决策 | 状态 | 依据 / 备注 |
| --- | --- | --- |
| Pipeline 目标 = 把输入转成可积累的工作状态 | 提案 | §0；创始人主张，未与产品定义对齐 |
| 八阶段非固定、按复杂度动态编排 | 提案 | §1 |
| 三种入口统一为 Input Event | 提案 | §2.1 |
| 语义操作 vs 视觉操作的判定规则 | 开放 | §2.1；影响 Canvas → Agent 唤醒 |
| Context 先筛选再组装，不全量注入 | 提案 | §2.2 |
| Exploration 为独立阶段（非 Prompt） | 提案 | §2.3；创始人标为最值得研究 |
| 启发式问题文档 = 可复用 Methodology | 提案 | §2.3；文档存在性待核 |
| Exploration Brief 作为临时结构化输出 | 提案 | §2.3；字段未定稿 |
| 重大取舍时把选择权交用户 | 提案 | §2.4 |
| Orchestrator + Tool Registry，不做 Multi-Agent | 提案 | §2.5；阶段性克制，非永久否定 |
| Evaluation 循环需预算 / 停止 / 介入 | 提案 | §2.6 |
| Change Set 由系统验证应用，LLM 不直改库 | 提案 | §2.7 |
| 两个循环（Exploration / Execution） | 提案 | §3 |
| Progressive Canvas Generation + 三状态 | 提案 | §4 |
| Orchestration Policy 初期为内部逻辑 | 提案 | §5 |
| 三种运行模式 Direct / Exploratory / Deep Work | 提案 | §5 |
| Q1 / Q2 / Q3 | 开放 | §6；先议 Q1 |
| 后续 Specialist 化、启发式文档工程化 | 延后 | §2.3 / §2.5 |

## 8. 文献对照与修正（2026-11-27 追加）

本节不改写 §1–§7 的原始提案，只登记文献带来的“保留 / 修正 / 补充”。完整论证、论文结论与项目推断的区分见 `03-literature-foundations.md`。

| 阶段 | 原提案 | 文献信号 | 修正建议 | 类型 |
| --- | --- | --- | --- | --- |
| Exploration | 独立阶段；四步 + 五维；输出 Exploration Brief | HEP；Beyond Accuracy | Brief 升级为状态机：Hypothesis / Test / Evidence / Belief / Unknown；每步可审计 | 修正 |
| Exploration 深度 | Adaptive Orchestration，系统判断 | Sampling Is Not Curiosity；Exploration Errors | 深度不等于 token / 采样数；记录“无效遍历”；用结构化 memory，而非全 transcript | 修正 |
| 提问 | 重大取舍交用户 | Is That Clear?；Ask Less, Ask Better；Ask2Decide | 加“提问预算 + 决策相关性”门；CQ 后同屏验证；动作空间为答 / 问 / 弃权 | 补充 |
| Context Assembly | 先筛选再组装，不全量注入 | Lost in the Middle；StitchRAG；Cache Engineering；Verifier Transport | 加 ContextSnapshot：排序、预算、omitted、provenance；稳定前缀 | 补充 |
| Planning & Selection | 收敛方向，定执行策略 | OutfitterBench；Agentic Dashboards；Horvitz | 加 commitment check（与活跃 WorkItem / Artifact / 权限冲突）；Policy 写成“允许的决策空间” | 补充 |
| Synthesis & Evaluation | 合并、查一致性、查偏离、判断再探索 | Beyond Self-Critique；Selective Critique；AGPV；Verifier Transport | claim-level 验证 + Belief-Delta 停止 + critique 门控 + 保留 provenance | 修正 |
| Change Set | 系统验证、应用，LLM 不直改库 | SAGE；Loopjacking；ArguShield；MutationIntent | typed graph operations + baseVersion + intentHash + 三态审批（release / defer / withhold） | 修正 |
| Progressive Canvas | 三状态 + 按阶段更新 | Animation vs Small Multiples；Infinite Canvas；Spatial VA | 动画任务化；比较用静态 / small multiples；布局任务导向；用户空间优先 | 补充 |
| Orchestration Policy | 初期为 Orchestrator 内部逻辑 | Horvitz；Ask Less；Agentic Dashboards | 显式策略：何时探索 / 提问 / 执行 / 停止；预算、日志、可覆盖 | 修正 |

**新增开放问题（详见 `03` §6）**：

| # | 问题 | 建议先做什么 |
| --- | --- | --- |
| Q4 | Change Set 的单位是什么？ | 先定 graph operation schema（add / update / relink / archive）+ baseVersion + intentHash；草案见 `04` §2 |
| Q5 | Evidence / Provenance 在 Canvas 上怎么呈现？ | Evidence 节点 + typed link；保留可回溯 provenance，不只留摘要 |
| Q6 | Pipeline 的评估怎么做？ | 过程级 rubric（`03` §5）；先用 `02` §5 的具体场面做 replay fixture |

---

**事实锚声明**：§1–§7 无新增代码事实，所有条目来自创始人长文本；§8 为文献追加，论文结论与项目推断分开标注。未核查与现有 `server/`、Canvas 实现的一致性。
