# Conversational Canvas — 对话管线愿景汇编

**Date:** 2026-11-27 · **Status:** 愿景集中归档。来源见 §8；状态见各条标注。

> **已被修正**：Canvas 定位后续下调为 Output / Interaction Module，Pipeline 增加 Input Understanding、Canvas Update 降为支线。以 `06-boundary-correction.md` 为准。§1、§2 原则 1、§4 首段、§6 表、§8 Q2 过期。

标注：**[C]** 创始人已定 / **[P]** 提案 / **[O]** 开放未裁定。

## 1. 一句话愿景

**[P]** 让 Thylas 从对话工具演化成持续生长的人机协作空间。
用户不只阅读 Agent 的回答，还能观察、探索、干预、共同塑造工作成果。

**[P]** 核心理念：Agent 产生结构，用户探索结构，双方共同构建和演化结构。

## 2. 三条原则

1. **[P]** 不再是 Chat + Whiteboard。Canvas 是主要认知界面，Conversation 是动态生成过程。
2. **[P]** Pipeline 不把输入转成回答，而把输入转成可观察、探索、修改、持续积累的工作状态。
3. **[C]** 对话是入口，不是完整交互界面；Workspace 才是中心对象，conversation 不是主记录（见 `docs/home-interaction/01-vision.md`、`docs/product/definition.md`）。

## 3. 一次对话如何产生

**[P]** 八个逻辑阶段：

| 阶段 | 做什么 |
| --- | --- |
| Input Reception | 收文本、Canvas 语义操作、外部事件 |
| Context Assembly | 筛选历史、Artifacts、Methodologies、项目上下文 |
| Exploration | 找问题解释、可能路径、关键未知、可用资源 |
| Planning & Selection | 收敛方向，定执行策略，重大取舍交用户 |
| Execution | 推理、搜索、读论文、调方法论、操作工具、生成内容 |
| Synthesis & Evaluation | 合并结果、查一致性、查是否偏离目标、判断再探索 |
| State & Canvas Update | 用 Change Set 提出共享状态修改，系统验证后应用 |
| Response Delivery | 交付回答、Canvas 变化、下一步入口 |

**[P]** 非固定顺序：简单问题从 Context Assembly 直接回答；复杂问题在 Exploration / Planning / Execution 间多轮循环。

**[P]** 两个循环：

- **Loop A**：Exploration → 可能性评估 → 再探索，直到方向明确或需用户介入。
- **Loop B**：Planning → Execution → Evaluation，必要时重规划或退回 Exploration。

**[P]** 执行中发现根本性理论问题，应允许退回 Exploration，不沿错误计划继续。

## 4. Canvas 扮演什么角色

**[P]** 同一过程的第二视角：Conversation 承载语言，Canvas 承载结构、关系、状态、可交互对象。两者由 Shared Work State 连接。

**[P]** 六种节点：

| 节点 | 承载 |
| --- | --- |
| Semantic Content | 观点、方案、解释、架构 |
| Artifact Reference | 已有或新建 Artifact |
| Methodology | 方法论、研究框架、思考方式 |
| Project / Entity | 项目、组织、产品、构想 |
| Action | 可执行下一步 |
| Context / Evidence | 来源、研究证据、上下文 |

**[P]** 节点生命周期：Emerging → Expanding → Connecting → Refining → Persisting。演化但保留稳定身份和历史。

**[P]** 节点类型决定交互能力：Semantic 可展开/拆分/重组；Artifact 可打开/编辑/看版本；Action 可执行；Evidence 可追溯来源。

**[P]** 四种动画是独立交互语言，不是 UI Transition：Emergence（从无到有）、Expansion（原地生长）、Connection（建立关系）、Transformation（想法转正式对象）。要连续性、空间稳定、克制。

**[P]** 空间规则：拖拽有重量感和惯性；连线随节点平滑变化；Pan / Zoom / 局部导航自然；Agent 新增节点优先局部布局；用户手动组织的空间优先，Agent 不擅自破坏。默认极简节点，主动展开才显细节。

**[P]** 三种状态：Provisional（临时探索）/ Committed（已确认进工作状态）/ Persisted（长期资产）。防止把 Agent 随口想法当成用户确认的事实。

**[P]** Progressive Canvas Generation：不等 Pipeline 跑完才更新。Input 显示任务 → Exploration 出方向和未知 → Planning 出候选路径 → Execution 出内容节点 → Evaluation 标验证状态 → State Update 写入工作状态 → Response 出成果和下一步。

## 5. 用户看到的具体场面

**[P]** 用户发一句「帮我看看这个架构有没有漏洞」：

1. Canvas 顶部出现当前任务卡。
2. 左侧逐步冒出几个 Provisional 节点：问题边界、未知因素、可用证据。
3. 用户点开一个未知因素节点，补一句约束。Agent 据此调整探索。
4. Planning 给出两条候选路径，作为可直接点击的节点，用户选一条。
5. Execution 期间任务状态实时变化，观点节点增量出现，不整体重排。
6. Evaluation 给节点打上「已验证 / 待验证 / 冲突」标记。
7. 回答交付。Canvas 留下可继续操作的结构，下次对话接着长。

**[C]** 有现成控件时，不把操作变成聊天气泡；需要用户决策时，呈现决策本身，不倾倒数据（`docs/home-interaction/01-vision.md`）。

## 6. 系统边界

**[P]** 两套系统分开研发：

| 系统 | 负责 |
| --- | --- |
| Conversation Orchestration System | Exploration、Planning、Execution、Context Retrieval、Result Evaluation |
| Canvas Rendering & Interaction System | 节点模型、关系模型、布局、动画、用户交互 |

**[P]** 两者通过 Shared Work State 协作。Agent 不直接操纵 UI；Canvas 不承担语义推理。

**[P]** 初期 Orchestrator + Tool Registry，不引入复杂 Multi-Agent。未来再把特定能力独立为 Specialist。

**[P]** Policy（初期为 Orchestrator 内部逻辑）决定：是否探索、探索深度、是否搜外部、是否调方法论、是否需用户确认、是否生成节点、何时停止。

**[P]** 三种运行模式：

| 模式 | 场景 | 路径 |
| --- | --- | --- |
| Direct | 解释技术概念 | 轻量 Context → Execution → Response |
| Exploratory | 讨论新产品方向 | Context → Exploration → Planning → Execution |
| Deep Work | 设计完整 Agent Framework | 多轮四阶段，关键决策点用户介入 |

## 7. 研发路径

1. **[P]** Interaction Prototype：模拟数据，跑通节点生成、展开、连接、拖拽、转换、左右联动。
2. **[P]** Pipeline Prototype：接真实 LLM API，验证 Exploration → Planning → Execution → Canvas Update。
3. **[P]** Independent Research：Agent Orchestration、Search Space Exploration、Human-Agent Collaboration、Graph-based Representation、Incremental Layout。

## 8. 待裁定

| # | 问题 | 创始人倾向（[O]，未定） |
| --- | --- | --- |
| Q1 | Exploration 是什么性质 | 通用认知处理阶段，不是发散创意模块；也识别问题、找已有知识、发现矛盾 |
| Q2 | Agent 是否持续输出中间结果到 Canvas | 应该，但区分临时与正式，用户不被低价值节点淹没 |
| Q3 | Exploration 由谁控制 | Adaptive：系统判断深度，用户可扩大 / 缩小 / 跳过 |

**[P]** 下一步先议 Q1：定义目标、输入、输出、内部机制，再定是否要独立 Agent / 模块 / 算法。

## 9. 来源

| 来源 | 内容 | 状态 |
| --- | --- | --- |
| `00-initial-design.md` | Canvas 范式、节点、动画、空间、系统边界、研发路径 | 创始人原文，未经核查 |
| `01-conversation-pipeline.md` | 八阶段、双循环、Policy、三状态、17 项决策登记 | 创始人原文处理后归档 |
| `03-literature-foundations.md` | 文献基础、修正建议、评估 rubric | 2026-11-27 追加 |
| `docs/home-interaction/01-vision.md` | 对话是入口、任务分流表面、控件优先 | 创始人已定 2026-11-21 |
| `docs/product/definition.md` | Workspace 是中心对象，conversation 非主记录 | 已定 |
| `THINKING.md` | 真实编排、标注纪律 | 已定 |

## 10. 研究依据（2026-11-27 追加）

本节只给“文献把愿景往哪边推”的摘要；完整论文表、证据层级与修正建议见 `03-literature-foundations.md`。

- **Exploration 要可审计，不只是更长。** HEP 把假设、检验、证据、信念更新做成显式操作；Beyond Accuracy 把探索拆成 belief update / hypothesis discrimination / discriminative experiment design / predictive reasoning。对应 Q1：先把 Exploration Brief 做成状态机。
- **探索 ≠ 采样。** Sampling Is Not Curiosity 指出 temperature / best-of-N / tree search 不更新 agent 对环境的预测；Exploration/Exploitation Errors 给出“无效遍历”指标。对应 Q3：深度由策略与证据决定，不由 token 数决定。
- **提问有代价。** Is That Clear? 发现 CQ 提高满意度却降低审查；Ask Less, Ask Better 给出 interruption budget；Ask2Decide 说明“会改变计划的事实”才值得问。对应 §5 的“重大取舍交用户”：先过决策相关性门。
- **Evaluation 要看过程。** Beyond Self-Critique 用非对称角色 + Belief-Delta 停止；Selective Critique 用 ambiguity 门控 critique；AGPV 做 claim-level 验证；OutfitterBench 检查计划与既有承诺的冲突。对应 §3 的 Evaluation 阶段：从“再检查一遍”升级为可定位的验证。
- **Change Set 要 typed + 可绑定。** SAGE 用“图表示 → 结构化 edit intent → 图操作 → 验证/版本化”；Loopjacking 要求审批绑定到同一内容；ArguShield 给出 release / defer / withhold 三态。对应 §4 的三状态与 §6 的 Shared Work State。
- **Canvas 动画要任务化。** 动态图研究显示 small multiples 整体更快、animation 只在“新增节点/边”类任务上错误更少；Infinite Canvas 研究显示 AI 组织者会把用户认知从空间管理转向内容 curation；Spatial VA 显示 summary-guided 布局在验证任务上最好。对应 §4 的动画与空间规则：动画用于变化感知，比较用静态，用户空间优先。

**对 Q1 的文献倾向 [ours]**：Exploration 更像“假设–检验–证据–信念”的通用认知循环，而不是专门的发散创意模块。这支持创始人“通用认知处理阶段”的直觉，但要求把它做成可观察、可停止、可评估的对象；最终仍是 [O]，需创始人裁定。

两个 schema 草案见 `04-schema-drafts.md`：`ExplorationBrief` 与 `CanvasChangeSet`；均未实现。

**事实声明**：本文为新管线的愿景归档，无新增代码事实；§10 为文献追加，论文结论与项目推断分开标注。未核查与现有 `server/`、Canvas 实现的一致性。
