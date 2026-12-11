# Thylas Conversational Canvas — 初步设计方案

> Date: 2026-11-27 · State: 初步设计，未经裁定，原文存档。
Thylas 的核心交互不应该是传统的 AI Chat + Whiteboard，而应该是一个以 Canvas 为主要认知界面、以 Conversation 为动态生成过程的工作空间。
**核心理念：Agent 产生结构，用户探索结构，双方共同构建和演化结构。**
### **1. 产品交互范式**
传统 AI Chat 的流程是：
User Input → Agent Reasoning → Text Response。
Thylas 则采用：
User Input → Exploration → Planning → Execution → Structured Output。
在这个过程中，Conversation 和 Canvas 是同一个工作过程的两个视角。
- Conversation：承载自然语言交流、解释、讨论和指令。
- Canvas：承载结构化信息、节点关系、工作状态和可交互对象。
两者通过 Shared Work State 连接。用户在 Canvas 上的语义操作能够影响 Agent 后续工作，Agent 产生的新成果也能够实时反映在 Canvas 上。
### **2. Canvas 的节点系统**
Canvas 采用 Graph-based Representation，以不同类型的节点表达不同性质的信息。
初步设计六种节点：
| 类型                      | 功能                    |
| ----------------------- | --------------------- |
| Semantic Content Node   | Agent 生成的观点、方案、解释和架构  |
| Artifact Reference Node | 引用用户已有或新创建的 Articraft |
| Methodology Node        | 用户创建的方法论、研究框架和思考方式    |
| Project / Entity Node   | 现实项目、组织、产品或尚未实现的构想    |
| Action Node             | Agent 或用户可以执行的下一步行动   |
| Context / Evidence Node | 引用来源、研究证据和上下文         |
节点类型不仅决定视觉表现，也决定交互能力。例如 Semantic Node 可以展开、拆分和重组；Artifact Node 可以打开、编辑和查看版本；Action Node 可以执行；Evidence Node 可以追溯来源。
节点还具有生命周期：Emerging → Expanding → Connecting → Refining → Persisting。节点可以持续演化，但应保留稳定身份和必要的历史记录。
### **3. Conversation Pipeline**
Agent 在正式回答之前，增加一个 Exploration 阶段。
其目标不是暴露模型内部推理，而是探索问题的搜索空间，形成值得进一步研究的方向。
重点考虑五个维度：
- Problem Space：用户真正要解决什么？
- Possibility Space：有哪些可能路径？
- Knowledge Space：可以调用哪些已有知识、项目和方法论？
- Constraint Space：有哪些限制和未知因素？
- Opportunity Space：是否存在值得探索的新方向？
随后进入 Planning & Selection、Execution / Reasoning，最终输出文字回答、Canvas 更新和 Actions。
探索深度应该自适应：简单问题轻量处理，开放性问题扩大探索范围，复杂问题进行多轮路径比较。
探索结果可以呈现为临时节点，让用户在正式方案形成之前就能够介入。
### **4. 动态生长与动画系统**
Canvas 的动画应该成为 Thylas 独立的交互语言，而不是普通 UI Transition。
重点设计四种动画：
- **Emergence**：节点从无到有，轮廓、内容和连接线逐渐显现。
- **Expansion**：节点原地扩展，子节点自然生长，周围布局局部调整。
- **Connection**：节点之间建立关系，连接线动态生成，并体现关系类型。
- **Transformation**：Semantic Node 转化为 Methodology、Artifact 或 Action，完成从想法到正式对象的形态变化。
动画强调连续性、空间稳定性和克制感。
### **5. Canvas 的空间交互**
参考 Heptabase 的空间组织方式，但进一步强化 Agent 动态生成能力。
主要设计要求：
- 节点拖拽具有重量感和轻微惯性。
- 连接线随节点移动平滑变化。
- Canvas 支持自然的 Pan、Zoom 和局部导航。
- Agent 新增节点时优先使用局部布局，避免整体重新排列。
- 用户手动组织的空间结构拥有较高优先级，Agent 不应擅自破坏。
默认展示极简节点，用户主动展开后才逐步呈现细节和关联。
### **6. 系统架构边界**
未来需要独立研发两个系统：
**Conversation Orchestration System**：负责 Exploration、Planning、Execution、Context Retrieval 和 Result Evaluation。
**Canvas Rendering & Interaction System**：负责节点模型、关系模型、布局、动画和用户交互。
两者通过 Shared Work State 协作，避免 Agent 直接操纵 UI，也避免 Canvas 直接承担语义推理。
### **7. 研发路径**
1. **Interaction Prototype**：使用模拟数据，完成节点生成、展开、连接、拖拽、转换和左右联动。
2. **Pipeline Prototype**：接入真实 LLM API，验证 Exploration → Planning → Execution → Canvas Update。
3. **Independent Research**：系统研究 Agent Orchestration、Search Space Exploration、Human-Agent Collaboration、Graph-based Representation 和 Incremental Layout。
**最终设计目标：** 让 Thylas 从一个对话工具演化为一个持续生长的人机协作空间。用户不再只是阅读 Agent 的回答，而是能够观察、探索、干预并共同塑造工作成果。
