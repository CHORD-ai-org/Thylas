# Conversational Canvas — 系统边界修正与 Pipeline 调整

**Date:** 2026-11-27 · **Status:** 创始人修正，优先于 `01` / `02` 中的相关表述。
标注：**[C]** 创始人已定 / **[P]** 提案 / **[O]** 开放。

## 1. 修正内容

**[C]** Canvas 定位下调：前一轮把 Canvas 拔高为「主要认知界面」，现予修正。
Conversation System 是主体，Canvas 是其中一个模块。

## 2. 系统边界

| 系统 | 角色 | 负责 |
| --- | --- | --- |
| **Conversation System** | 主体 | 理解意图、组织上下文、探索问题、制定计划、调用工具、生成回答、维护工作状态 |
| **Canvas** | 组成模块 | 把对话中值得结构化呈现的信息可视化，提供交互入口 |
| **Conversation UI** | 交互层 | 消息呈现、输入、流式输出等常规交互 |
| **Context System** | 支撑层 | 提供用户、项目、历史对话及相关资产的信息 |

**[C]** Canvas 不负责 Agent 思考，不决定对话方向。
它消费 Conversation System 产生的结构化事件和状态，转成可视化表达。

## 3. 调整后的 Pipeline

| # | 阶段 | 说明 |
| --- | --- | --- |
| 1 | User Input | 用户输入 |
| 2 | Input Understanding | 理解输入 |
| 3 | Context Assembly | 上下文组装 |
| 4 | Exploration | 问题空间探索与启发式分析 |
| 5 | Planning & Orchestration | 规划与编排 |
| 6 | Execution | 执行 |
| 7 | Synthesis & Evaluation | 整合与评估 |
| 8 | Response | 文字回答 |
| 9 | Canvas Update | 结构化展示（支线） |

**[C]** Canvas Update 只是结果输出的一条支线。不是 Pipeline 终点，不是每次对话都触发。

**变化点**（相对 `01`/`02`）：
- 新增 Input Understanding 作为独立阶段。
- Planning 扩展为 Planning & Orchestration。
- State & Canvas Update 拆分：工作状态由 Conversation System 维护；Canvas Update 降级为输出支线。
- Response 明确为文字回答。

## 4. 三条修正原则

1. **[C] Canvas 是选择性呈现的。** 不是每段回答都生成节点；只有具结构价值的信息才进入 Canvas。
2. **[C] Canvas 不拥有语义权威。** 节点只是信息的可视化表示；真实状态由 Conversation System 及其数据层维护。
3. **[C] Canvas 不绑架 Pipeline.** 即使 Canvas 不存在，Conversation System 也应能完整运行。

## 5. 下一步焦点

**[C]** 注意力回到真正的核心：Input Understanding、Context Assembly、Exploration、Planning、Execution 之间如何协作。

**[C]** Canvas 暂时视为 Output / Interaction Module。接口与内部机制后续单独设计。

## 6. 受影响的既有表述

以下条目以本文为准：

| 文件 | 位置 | 过期内容 |
| --- | --- | --- |
| `02-vision.md` | §1 | 「Canvas 是主要认知界面」 |
| `02-vision.md` | §2 原则 1 | 「不再是 Chat + Whiteboard，Canvas 是主要认知界面」 |
| `02-vision.md` | §4 首段 | 「同一过程的第二视角、两者由 Shared Work State 连接」的平等表述 |
| `02-vision.md` | §6 表 | 「Canvas Rendering & Interaction System」与 Orchestration 系统平级 |
| `02-vision.md` | §8 Q2 | 「Agent 是否持续输出中间结果到 Canvas」——已由本文原则 1 部分回答 |
| `01-conversation-pipeline.md` | §1 | 八阶段中 07 State & Canvas Update 作为 Pipeline 终点 |
| `01-conversation-pipeline.md` | §4 | Progressive Canvas Generation 表格隐含 Canvas 必触发 |
| `00-initial-design.md` | 全文 | 原文存档，不修改；其「Canvas 为主要认知界面」表述已被本文修正 |
