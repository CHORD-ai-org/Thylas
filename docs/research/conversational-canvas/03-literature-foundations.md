# Conversational Canvas — 文献基础与设计修正

> Date: 2026-11-27 · Status: 研究综述。本文不改写 `00` 的原文存档，也不覆盖 `01/02` 的创始人提案；它把文献结论、项目已有研究、以及“对提案的修正建议”集中在这里。
> 关联：`00-initial-design.md`（原文存档）、`01-conversation-pipeline.md`（八阶段处理稿）、`02-vision.md`（愿景汇编）。
> 标注：**[paper]** 论文在已读层级明确陈述（本轮为 abstract-level）；**[ours]** 本项目推断；**[open]** 仍需裁定。

## 0. 阅读方式

`01` 的八阶段与 `02` 的愿景是“提案”，不是已验证架构。本文只回答三个问题：

1. 这个规划里哪些主张有文献支持、哪些需要修正？
2. 文献能不能把最模糊的 **Exploration** 变成可操作、可评估的对象？
3. Canvas 的 **Change Set / 增量生长 / 动画** 有没有认知与系统层面的依据？

证据纪律沿用 `docs/research/malleable-context-space/README.md`：abstract-level 的结论不当作全文结论引用；论文结论与产品决策分开写。本文的“修正建议”全部是 **[ours]**，不是论文替 Thylas 做的决定。

本文引用的 arXiv 编号与 DOI 已于 2026-11-27 逐条核验（arXiv API / Crossref / OpenAlex）；核验只确认“文献存在且主题匹配”，不代表已读全文。

## 1. 结论摘要

1. **[ours] Exploration 不应该是“更长的思考”，而应该是一个可审计的信念更新循环。** 最直接的支持来自 HEP 与 Beyond Accuracy：把假设、检验、证据、信念更新做成显式操作，才能诊断“哪一步坏了”。`Exploration Brief` 应从“散文式摘要”升级为带状态机的记录。
2. **[ours] 探索行为可以测量，而且不能只看最终答案。** Beyond Accuracy 把推理拆成 belief update、hypothesis discrimination、discriminative experiment design、predictive reasoning；Exploration/Exploitation Errors 给出 policy-agnostic 的“无效遍历”指标。两者都可以直接借来做 Q1 的评估。
3. **[ours] “高温 / best-of-N / tree search”不等于探索。** Sampling Is Not Curiosity 明确指出：这些只改变采样或条件，不更新 agent 对环境的预测结构。Orchestrator 需要显式的探索策略与记忆，而不是把 temperature 调高。
4. **[ours] 澄清问题有代价，而且会降低审查。** Is That Clear? 发现 CQ 提高满意度，但减少用户审查时间、提高对错误回答的接受率；Ask Less, Ask Better 给出 interruption budget；Knowing but Not Showing 说明模型“知道歧义却很少问”。所以“何时问”必须是策略，不是默认行为。
5. **[ours] Change Set 的方向是对的，但必须是 typed、versioned、hash-bound 的。** SAGE 对图表编辑做了几乎同构的事：图表示 → 结构化 edit intent → 图操作 → 验证/修复 → 版本化产物。再把 `MutationIntent` 的“执行权 ≠ 提交权”与 Loopjacking 的“审批绑定”接上，才是可审计的 Canvas 写入。
6. **[ours] Canvas 的动画与自动布局要任务化，不能默认“全动”。** 动态图研究显示 small multiples 整体更快、animation 只在“节点/边新增”这类任务上错误更少；mental map preservation 的影响并没有直觉中那么大。空间布局则应任务导向（summary-guided layout 在验证任务上最好）。
7. **[ours] 对 Agent 计划的 evaluation，答案不是“再找一个模型打分”，而是过程级 rubric：** 探索质量、证据 grounding、承诺一致性、变更安全、审阅质量、harness 披露。这六项在 §5 给出。

## 2. 已有研究（项目内已消化）

这一批不是本轮新检索，而是 `docs/research/malleable-context-space/` 已经做过的五项研究。它们回答的是“人机如何共同工作”，正好补上 Canvas 的协作层。

| 方向 | 论文 | [paper] 结论（已读层级） | [ours] 对 Conversational Canvas 的含义 |
| --- | --- | --- | --- |
| A. Mutual awareness | [Ream](https://www.alphaxiv.org/abs/2610.09497) | 共享人机工作区存在“相互感知”问题；用结构化产物、双向 engagement tracking、局部可视化让双方看到彼此在文档内的活动；18 人研究显示 traces 被用于查证据、引导 agent、注解、反思。 | Canvas 节点需要“谁在何时动了什么”的活动痕迹；这不是聊天日志，而是节点级 provenance。 |
| B. Concurrent editing | [CLEO](https://www.alphaxiv.org/abs/2603.02050) | 透明但无归属的并发编辑会产生冲突；需要区分 feedback / independent work / co-editing，并做 User Change Detection + Attribution。 | Canvas 的每次结构操作都要记录 `actor + intent-class`；Agent 的改动默认是 proposal，不是直接改用户布局。 |
| C. Process / infrastructure | [A Unified Framework](https://www.alphaxiv.org/abs/2506.11718) | Interaction / Process / Infrastructure 三层；Process 应显式、可检查、可修改；chatbot/copilot/task-agent 都缺共享过程表示。 | Pipeline 本身要可观察：Exploration Brief、Plan、Change Set 都是 process artifacts，不只是内部状态。 |
| D. Work representation | [Malleable Workspaces](https://www.alphaxiv.org/abs/2610.30893) | 人与 agent 形成和修改 Work Representation；系统擅长局部吸收 agent 输出，不擅长重组；表征角色在使用中发展。 | Canvas 的“组织方式”就是工作成果；Agent 的重组是最难、最该走 proposal 的操作。 |
| E. Situated assistance | [Inkitiate](https://www.alphaxiv.org/abs/2610.39905) | 空间工作区里，selection/ink 划定 agent 可用范围与结果落点；三类协助：带入材料、与材料思考、塑造空间；局部 targeting 很难。 | Canvas 上的选择/框选就是上下文边界语言；空间语义只能做软提示，显式关系仍要 typed edge。 |

**这一批已经给出的结论 [ours]**：Canvas 不是“渲染层”，而是 Work Representation；Conversation Pipeline 的产物必须是**结构化变更**，否则 Canvas 只能被动显示文本。`01` 的 Change Set 提案与 D 的“重组最难”是一致的，方向不需要改，缺的是验证与审批机制。

## 3. 新文献（按 Pipeline 阶段）

### 3.1 Exploration

#### A. 把探索做成可审计的信念循环

- **[Beyond Accuracy](https://www.alphaxiv.org/abs/2611.29467)** **[paper]** 提出 hypothesis-driven experiment planning 的诊断 benchmark：除了最终准确率，还量化探索行为（space-filling / corner-seeking），并把推理拆成四步——belief update、hypothesis discrimination、discriminative experiment design、predictive reasoning under interventions。较强 agent 四步都稳定得分；较弱 agent 往往能做 belief update 和 hypothesis discrimination，但在把它们转成可执行设计、尤其是尖锐的对比预测时明显更不可靠（实验设计瓶颈的证据则较弱）。
  - **[ours]** 这直接支持把 `Exploration Brief` 做成四段式：当前信念 → 候选假设 → 判别性检验 → 预测/反证条件。也说明 Q1 的评估不能只看“答案对不对”，要看“哪一步坏了”。注意：该 benchmark 是 closed-world 化学机制识别，迁移到开放产品问题是推断，不是论文结论。

- **[HEP: Hypothesis Evolution Protocol](https://www.alphaxiv.org/abs/2607.09195)** **[paper]** 把 hypothesis generation / evaluation / evolution 做成显式、可审计的操作；agent 走 hypothesis–test–evidence–belief 循环，而不是把假设、测试、信念更新埋在不结构化日志里；在材料科学任务上可泛化，且 base model 越强，协议利用越充分。
  - **[ours]** 这是 `Exploration Brief` 最值得借的结构：每个假设有身份、状态、证据、反证、当前信念；每次更新可追溯。Canvas 上对应的不是“一段探索文字”，而是 Hypothesis / Evidence / Belief 节点与它们的状态转换。

#### B. 探索不是采样

- **[Sampling Is Not Curiosity](https://www.alphaxiv.org/abs/2611.10501)** **[paper]** 论证当前 LLM agent 不是“好奇地探索”，而是“随机地探索”：temperature、best-of-N、tree search、RAG 只改变采样或条件，不更新 agent 对环境的预测结构；真正的 curiosity 需要可在线改进的预测结构、由预测改进驱动行动、并跨 context window 持久。
  - **[ours]** Orchestrator 不能把“多跑几次/提高温度”当作 Exploration。它需要一个显式的“我不知道什么 / 下一步查什么 / 查到了如何改信念”的记录；这也意味着 Exploration 的产物必须持久化，不能只活在当前 turn。

- **[Can LLM Agents Discover?](https://www.alphaxiv.org/abs/2608.30047)** **[paper]** 用 P-Creativity（相对 agent 自己先前解的 novelty）、H-Creativity（相对人类语料的 novelty）、Usefulness 三个维度评估 ML 工程任务；发现 agent 从 exploration 转向 exploitation 时 P-Creativity 下降；H-Creativity 可以高于人类奖牌选手，但任务表现更低。
  - **[ours]** 探索阶段和收敛阶段要分开度量：探索期看多样性与覆盖，收敛期看可用性。不要把“新奇”误当“有用”，也不要在进入 Execution 后继续无节制发散。

- **[Exploration and Exploitation Errors Are Measurable](https://www.alphaxiv.org/abs/2604.13151)** **[paper]** 在部分可观测 2D grid + 未知符号 task DAG 上提出 policy-agnostic 指标，检测“无产出的遍历”，同时允许必要回溯；探索/利用错误与任务成功强相关（R² = 0.885 / 0.875）；紧凑 memory harness 的成功率高于保留完整 reasoning trace 的 baseline。
  - **[ours]** 可以在 pipeline 里记录“无效探索”事件（重复路径、无证据支持的假设、没有判别力的检验），作为 Q1 的过程指标；同时提示：记忆要压缩成结构化状态，而不是无限堆 transcript。

#### C. 澄清问题的代价与策略

- **[Is That Clear?](https://www.alphaxiv.org/abs/2611.01087)** **[paper]** N=180、六个日常决策场景：CQ 提高感知理解与满意度，但参与者花更少时间审查回答、更多直接接受未修改的回答（包括错误回答）；在 CQ 条件下，参与者更容易接受“与 CQ 相邻”的违规。
  - **[ours]** 这是对“多问=更安全”的直接反证。CQ 会制造“我已经参与过”的信任错觉；因此 CQ 之后必须把**验证**放在同一屏，而不是让用户点完就过。

- **[Ask Less, Ask Better](https://www.alphaxiv.org/abs/2610.24411)** **[paper]** 提出 interruption budget：限制提问次数，并对“难读/不值得问”的问题加收 user-attention cost；1–3 个问题可把注意力成本降 36–73%，同时保留 86–94% 的任务奖励；对照用户 earlier answers 复查问题还能再降 13%。
  - **[ours]** Orchestration Policy 应该有“提问预算”和“决策相关性”两道门：只有答案会改变计划时才问；能自己查/自己推断的，不要问。

- **[Ask2Decide](https://www.alphaxiv.org/abs/2611.13015)** **[paper]** 43 个规划任务：信息缺失时，初始计划在 58–98% 任务上不可行（信息齐全时只有 5–28%）；agent 找到“会改变最优计划”的事实只比“不改变计划”的事实略多（39–52% vs 32–41%）；人类回复漏掉纠正事实的比例（43%）远高于未校准模拟用户（7%）。
  - **[ours]** Planning & Selection 需要一个显式的“这个未知是否改变计划”检查；否则 agent 会问很多无关问题，却仍然给出不可行计划。

- **[Knowing but Not Showing](https://www.alphaxiv.org/abs/2605.25284)** **[paper]** 模型在显式判断歧义时经常能识别，但在 QA 行为中压倒性地直接回答；检索上下文会进一步扩大“识别但不问”的 gap。
  - **[ours]** 不能依赖模型“自觉”提问；Policy 要强制在特定条件下进入 clarify 分支。

- **[What Is a Clarification?](https://www.alphaxiv.org/abs/2610.20052)** **[paper]** 区分 world ambiguity 与 model ambiguity；用 answer–clarification–answer cycle 估计模型可回答的答案集合，从而在 answering / clarifying / abstaining 之间选择。
  - **[ours]** Orchestrator 的动作空间至少是三元：直接答、问、弃权/标注未知。不是二元的“问/不问”。

### 3.2 Context Assembly

- **[Lost in the Middle](https://www.alphaxiv.org/abs/2307.03172)** **[paper]** 相关信息在输入开头/结尾时表现最好，放中间显著下降，长上下文模型也一样。
  - **[ours]** 绑定的 Artifact/Evidence 不要平铺；最关键的证据放首/尾，并在 ContextSnapshot 里记录排序理由。

- **[StitchRAG](https://www.alphaxiv.org/abs/2611.22766)** **[paper]** 长检索上下文有噪声，甚至伤害表现；用锚点句 + 尺寸预算构造紧凑、保真的上下文，并按 passage 调整压缩率。
  - **[ours]** Context Assembly = 选择 + 压缩 + 预算；每个源有配额，超限要显式记录 `omitted`，不能静默截断。

- **[Agentic Memory Management](https://www.alphaxiv.org/abs/2610.32464)** **[paper]** 把 agent 记忆管理视为 IR 的延伸，提出系统级框架与记忆对象分类，覆盖结构、分析、组织、存储、搜索、检索与使用。
  - **[ours]** 区分 raw source / working context / long-term memory；Canvas 节点、Conversation、Artifact 不应都塞进同一个“context 大礼包”。

- **[Cache Engineering for Agents](https://www.alphaxiv.org/abs/2610.28577)** **[paper]** 修改轨迹前缀会让 KV cache 失效并触发重预填；agent 可以通过 drop / reposition 控制 active cache，而不重写轨迹。
  - **[ours]** system + pinned workspace/project 保持稳定前缀；按轮追加；不要每轮重排整个 context。

- **[CORAL](https://www.alphaxiv.org/abs/2610.40350)** **[paper]** 让 agent 用工具集 checkpoint 已验证事实、重置杂乱上下文，再从干净状态继续；GAIA 上比 ReAct 少 6–7× input token。
  - **[ours]** 长对话/长任务要有 checkpoint/reset 记录；不要无限回放 transcript。

- **[Do Verifier Judgments Survive Abstraction?](https://www.alphaxiv.org/abs/2611.18471)** **[paper]** 同一执行在 native / abstracted / restored 视图下，verifier 判断会出现显著 transport failure（macro abstraction/delegation 下约 31%）；恢复执行 provenance 可挽回 85.5% 的失败；native-view accuracy 不足以代表 verifier 可靠性。
  - **[ours]** 如果 Context Assembly 把过程压缩成摘要，后面的验证会失效。ContextSnapshot 必须保留可回溯的 provenance，而不是只留“总结”。

### 3.3 Planning & Selection

- **[Horvitz, Principles of Mixed-Initiative User Interfaces](https://doi.org/10.1145/302979.303030)** **[paper]** 混合主动式的核心是把自动化服务与直接操作耦合起来；要考虑不确定性、成本、用户注意力，在不确定时推迟/询问，而不是默认自动执行。
  - **[ours]** `01` 的“重大取舍交用户”方向正确，但需要更细的触发条件：不确定性、决策成本、用户注意力预算。

- **[OutfitterBench](https://www.alphaxiv.org/abs/2611.17933)** **[paper]** 200 天资源分配 + 承诺协调；多个前沿 agent 不如简单规则基线；轨迹分析显示 agent 会不一致地应用已知约束、做出与既有承诺冲突的新决策。
  - **[ours]** Planning & Selection 不能只看“这一步是否合理”，还要检查“是否与活跃 WorkItem / Artifact / 权限承诺冲突”。这直接对应 Coworker System 的 WorkItem/Delegation 记录。

- **[Agentic Dashboards](https://www.alphaxiv.org/abs/2611.16245)** **[paper]** 提出 persistent visual analytics workspace：agent 在 designer-defined decision space 内决定分析方法、视图与协调；设计师的角色从“做固定界面”转为“定义 agent 运行时可以做的决策”；并给出行为/失败评估标准。
  - **[ours]** Orchestration Policy 应该是一个“允许的决策空间”，而不是自由发挥的 agent。Canvas 的节点类型、可执行动作、可改范围，应该由设计者/用户预先定义。

### 3.4 Execution

- **[ReAct](https://www.alphaxiv.org/abs/2210.03629)** **[paper]** 交错产生 reasoning traces 与 task-specific actions；actions 让模型从外部源取信息，reasoning 帮助跟踪和调整计划。
  - **[ours]** 纯文本回答无法落地操作；Execution 需要 typed action + observation。

- **[The Bitter Lesson of Tool Calling](https://www.alphaxiv.org/abs/2608.06370)** **[paper]** 程序化工具调用（typed Python stubs）在 14 个模型中 11 个不劣于 native JSON tool calling；在 parallel fan-out 与 context rot 下更稳。
  - **[ours]** 如果未来要接真实工具，typed stub 比自由文本 JSON 更稳。

### 3.5 Synthesis & Evaluation

- **[Beyond Self-Critique](https://www.alphaxiv.org/abs/2611.27839)** **[paper]** 同源多 agent debate 会共享 latent representation，自 critique 偏差是结构性的；用 Advocate / Skeptic / Arbitrator 的非对称角色、Belief-Delta 收敛停止规则、逐 claim 的 verbatim evidence anchor；相比 fixed-3，过迭代从 62.5% 降到 0%，LLM 调用减少 2.4×，hallucination 21.7%。
  - **[ours]** 不要把“让模型自己再检查一遍”当作 Evaluation。需要角色分工、收敛判据、证据锚点。

- **[Selective Critique](https://www.alphaxiv.org/abs/2610.07335)** **[paper]** 用 action-level ambiguity（global entropy、top-2 margin）估计 critique 的 Value of Information，只在值得时调用 critic；ALFWorld 成功率 24.6% → 78.4%，token 效率 3.1×；7B actor + 3B critic 接近 14B actor。
  - **[ours]** critique 也要有预算和门控；不是每一步都反思。

- **[Agent-Guided Process Verification](https://www.alphaxiv.org/abs/2611.19122)** **[paper]** 把解答拆成有序 key claims，逐条验证，遇到第一个错误就停止，把失败证据转成诊断，再从该点重推；同时验证完整性；平均准确率 63.8% vs 最强 baseline 50.3%。
  - **[ours]** Evaluation 应该 claim-level、可定位、可修复；不是给整段回答一个总分。

- **[Agent Trajectories as Evidence for Software QA](https://www.alphaxiv.org/abs/2611.22323)** **[paper]** 轨迹能暴露最终代码/测试看不到的隐含假设，可作为 targeted QA 的证据；但轨迹本身不能证明决策合理或结果可接受。
  - **[ours]** 持久化 plan/proposal 轨迹，作为审阅证据；但不要把“有轨迹”当成“已验证”。

- **[WildClawBench](https://www.alphaxiv.org/abs/2605.10912)** **[paper]** 60 个真实 CLI 任务；仅换 harness 就能让同一模型差最多 18 分；最好模型 62.2%。
  - **[ours]** 评估必须报告 harness（模型 + prompt + context policy + tool set），不能只报模型名。

### 3.6 State & Canvas Update

- **[SAGE: Structured Agentic Graph Editing](https://www.alphaxiv.org/abs/2607.01102)** **[paper]** 把图表映射为可编辑图表示；自然语言请求 → 结构化 edit intent → 图操作步骤；验证/修复 XML；成功结果存为可恢复的版本化 artifact；明确分离 structured state 与 model interpretation。
  - **[ours]** 这是 `Change Set` 最接近的工程模板：LLM 只产出 intent/operations，系统负责验证、应用、版本化；LLM 不直接改库。

- **[Loopjacking](https://www.alphaxiv.org/abs/2609.21081)** **[paper]** 人类批准 A，实现却把决定用于 B；两类失败：representation mismatch 与 post-approval state substitution；修复需要 canonical approval rendering + exact use-time comparison。
  - **[ours]** Change Set 必须不可变、内容寻址；审批绑定 `intentHash`；commit 时重新校验 hash + baseVersion。

- **[ArguShield](https://www.alphaxiv.org/abs/2611.30360)** **[paper]** 在工具调用执行前做 mediation：按 value provenance、task relevance、disclosure boundary 评估，release / defer / withhold。
  - **[ours]** Change Set 的审批门也应有三态：直接应用（低风险可逆）、推迟询问、拒绝/越权。不是二值 approve/reject。

- **项目内 `MutationIntent`**（`src/lib/mutation.ts`）**[ours]** 已经编码“执行权 ≠ 提交权”、风险分级、幂等提交门；缺的是把它接到 Chat/Canvas 的 proposal 与 Change Set 上，并在服务端强制执行。

### 3.7 Progressive Canvas / Layout / Animation

- **[Animation, Small Multiples, and Mental Map Preservation](https://doi.org/10.1109/TVCG.2010.78)** **[paper]** 动态图实验中，small multiples 整体比 animation 更快；animation 只在“判断某时间片新增了哪些节点/边”这类任务上错误更少；mental map preservation 对错误率和反应时影响很小。
  - **[ours]** “动画是独立交互语言”可以作为品牌方向，但不能作为默认交互。比较/审查用静态或 small multiples；动画用于“变化发生”的感知。

- **[Perception of Animated Node-Link Diagrams](https://doi.org/10.1111/j.1467-8659.2012.03113.x)** **[paper]** 节点速度与目标分离度是预测事件排序任务表现的主要视觉指标。
  - **[ours]** 动画参数（速度、间距、错峰）会直接影响理解；不能只做“好看”。

- **[Node, Node-Link, and Node-Link-Group Diagrams](https://doi.org/10.1109/TVCG.2014.2346422)** **[paper]** 加边/加组不会损害节点任务；组表示对 group-based 任务最好；三类图各有适用任务。
  - **[ours]** Canvas 的六种节点与 typed edge 不是装饰；只有它们编码了任务需要的分组/关系时才加，否则会增加 clutter。

- **[Edge Opacity in Node-Link Diagrams](https://doi.org/10.1109/TVCG.2026.3716603)** **[paper]** 提高 focus edge 与 non-interfering edge 的 opacity 缩短反应时；提高 interfering edge 的 opacity 延长反应时。
  - **[ours]** Evidence/关系边需要“聚焦”机制；不要让所有边同等显眼。

- **[Spatial Visual Analytics for Multi-Document Summary Verification](https://doi.org/10.48550/arXiv.2607.28853)** **[paper]** 两种 2D canvas 布局（summary-guided / source-guided）都比线性 baseline 提高准确率、降低 workload；summary-guided 在准确率、效率、信心、workload 上最均衡。
  - **[ours]** Canvas 布局应该任务导向：验证任务按“主张—证据”组织，而不是纯 force-directed。

- **[Modeling Sequential Design Actions as Designer Externalization on an Infinite Canvas](https://doi.org/10.1145/3772363.3799044)** **[paper]** 8 名设计师、5,838 个设计动作的 field study：AI organizing agent 把认知努力从空间管理转移到内容 curation 与关系结构化；出现 generate-and-curate 循环；AI 角色从早期的发散催化剂变为后期的收敛 curator。
  - **[ours]** Progressive Canvas Generation 有行为依据，但 AI 自动组织会改变用户自己的外化过程；`00` 的“用户手动空间优先”是对的，Agent 的组织应可撤销、可忽略。

- **[ProGram](https://www.alphaxiv.org/abs/2611.06188)** **[paper]** 提出 progressive computation pipeline 的 grammar，支持 time-bounded/incremental 计算，以及 lockstepping、forking、temporary prioritization 等机制，减少 ad hoc 实现。
  - **[ours]** Provisional / Committed / Persisted 三状态需要一个明确的更新语法（何时增量、何时合并、何时分叉），而不是每个块自己决定。

## 4. 对 `01/02` 的修正建议

| 阶段 | 原提案（`01/02`） | 文献信号 | 修正建议 | 类型 |
| --- | --- | --- | --- | --- |
| Exploration | 独立阶段；四步 + 五维；输出 Exploration Brief | HEP；Beyond Accuracy | Brief 升级为状态机：Hypothesis / Test / Evidence / Belief / Unknown；每步可审计 | 修正 |
| Exploration 深度 | Adaptive Orchestration，系统判断 | Sampling Is Not Curiosity；Exploration Errors | 深度不等于 token/采样数；记录“无效遍历”，用结构化 memory 而非全 transcript | 修正 |
| 提问 | 重大取舍交用户 | Is That Clear?；Ask Less, Ask Better；Ask2Decide | 加“提问预算 + 决策相关性”门；CQ 后必须同屏验证；三元动作（答/问/弃权） | 补充 |
| Context Assembly | 先筛选再组装，不全量注入 | Lost in the Middle；StitchRAG；Cache Engineering；Verifier Transport | 加 ContextSnapshot：排序、预算、omitted、provenance；稳定前缀 | 补充 |
| Planning & Selection | 收敛方向，定执行策略 | OutfitterBench；Agentic Dashboards；Horvitz | 加 commitment check（与活跃 WorkItem/Artifact/权限冲突）；把 Policy 写成允许的决策空间 | 补充 |
| Synthesis & Evaluation | 合并、查一致性、查偏离、判断再探索 | Beyond Self-Critique；Selective Critique；AGPV；Verifier Transport | claim-level 验证 + Belief-Delta 停止 + critique 门控 + 保留 provenance | 修正 |
| Change Set | 系统验证、应用，LLM 不直改库 | SAGE；Loopjacking；ArguShield；MutationIntent | typed graph operations + baseVersion + intentHash + 三态审批（release/defer/withhold）；草案见 `04` §2 | 修正 |
| Progressive Canvas | 三状态 + 按阶段更新 | Animation vs Small Multiples；Infinite Canvas；Spatial VA | 动画任务化；比较用静态/small multiples；布局任务导向；用户空间优先 | 补充 |
| Orchestration Policy | 初期为 Orchestrator 内部逻辑 | Horvitz；Ask Less；Agentic Dashboards | 显式策略：何时探索/提问/执行/停止；预算、日志、可覆盖 | 修正 |

## 5. 计划评估 rubric

这是对“Agent 所制定计划的 evaluation”的直接回答。先做 6 项，不建平台；每项都能从 TurnRecord / PlanRecord / ContextSnapshot 里取数。

| # | 维度 | 问题 | 证据来源 |
| --- | --- | --- | --- |
| E1 | Exploration quality | 是否覆盖了关键可能性？是否做了判别性检验？信念是否随证据更新？ | Exploration Brief 状态机；无效遍历计数；假设/证据覆盖 |
| E2 | Grounding | 每个 claim / proposal 是否能追溯到 snapshot 中的来源？ | ContextSnapshot；claim–evidence 链接；verifier |
| E3 | Commitment consistency | 计划是否与活跃 WorkItem / Artifact / 权限承诺冲突？ | PlanRecord.commitmentRefs；OutfitterBench 式检查 |
| E4 | Change safety | 变更是否 typed、可回滚、审批绑定到同一 hash/version？ | ChangeSet；intentHash；baseVersion；approval |
| E5 | Review quality | 用户是否真的审查了？accept/reject/edit/rollback 比例？能否复述批准了什么？ | ReviewDecision；time-to-decision；comprehension check |
| E6 | Harness disclosure | 模型、prompt、context policy、tool set 是否记录？ | TurnRecord；run metadata |

**评分方式 [ours]**：先做“通过/不通过 + 失败类型”，不要急着做 0–100 分。失败类型比分数更能指导下一轮设计：是没探索到、没找到证据、计划与承诺冲突、变更不可回滚，还是用户没看懂。

## 6. 更新后的开放问题

| # | 问题 | 文献倾向 | 状态 |
| --- | --- | --- | --- |
| Q1 | Exploration 是什么性质？ | 不是“更长的思考”，而是可审计的 hypothesis–test–evidence–belief 循环；可用四步诊断 | 开放，建议按 HEP/Beyond Accuracy 做原型 |
| Q2 | Agent 是否持续向 Canvas 输出中间结果？ | 应该，但要分 Provisional/Committed/Persisted；动画任务化，避免低价值节点淹没 | 开放 |
| Q3 | Exploration 由谁控制？ | Adaptive policy + 用户可扩大/缩小/跳过；加提问预算与停止条件 | 开放 |
| Q4 | Change Set 的单位是什么？ | 图操作（add/update/relink/archive）而非整段文本；需 baseVersion + intentHash；草案见 `04` §2 | 新增，建议先定 schema |
| Q5 | Evidence/Provenance 在 Canvas 上怎么呈现？ | Evidence 节点 + typed link；保留可回溯 provenance；不要只留摘要 | 新增 |
| Q6 | Pipeline 的评估怎么做？ | 过程级 rubric（§5），不是最终答案单指标；先 replay fixture | 新增 |

## 7. 来源清单

| 文献 | 链接 | 本轮用途 |
| --- | --- | --- |
| Ream | https://www.alphaxiv.org/abs/2610.09497 | 相互感知 / engagement traces（已有研究） |
| CLEO | https://www.alphaxiv.org/abs/2603.02050 | 并发编辑 / attribution（已有研究） |
| A Unified Framework | https://www.alphaxiv.org/abs/2506.11718 | Interaction / Process / Infrastructure（已有研究） |
| Malleable Workspaces | https://www.alphaxiv.org/abs/2610.30893 | Work Representation（已有研究） |
| Inkitiate | https://www.alphaxiv.org/abs/2610.39905 | selection/ink 作为上下文边界（已有研究） |
| Beyond Accuracy | https://www.alphaxiv.org/abs/2611.29467 | Exploration 诊断 / 四步推理 |
| HEP | https://www.alphaxiv.org/abs/2607.09195 | 假设演化 / 可审计循环 |
| Sampling Is Not Curiosity | https://www.alphaxiv.org/abs/2611.10501 | 探索 ≠ 采样 |
| Can LLM Agents Discover? | https://www.alphaxiv.org/abs/2608.30047 | 探索/利用与创造力 |
| Exploration/Exploitation Errors | https://www.alphaxiv.org/abs/2604.13151 | 无效遍历指标 |
| Is That Clear? | https://www.alphaxiv.org/abs/2611.01087 | CQ 降低审查 |
| Ask Less, Ask Better | https://www.alphaxiv.org/abs/2610.24411 | interruption budget |
| Ask2Decide | https://www.alphaxiv.org/abs/2611.13015 | 决策相关性提问 |
| Knowing but Not Showing | https://www.alphaxiv.org/abs/2605.25284 | 识别歧义但不问 |
| What Is a Clarification? | https://www.alphaxiv.org/abs/2610.20052 | 答/问/弃权 |
| Lost in the Middle | https://www.alphaxiv.org/abs/2307.03172 | 位置偏差 |
| StitchRAG | https://www.alphaxiv.org/abs/2611.22766 | 紧凑证据上下文 |
| Agentic Memory Management | https://www.alphaxiv.org/abs/2610.32464 | 记忆生命周期 |
| Cache Engineering | https://www.alphaxiv.org/abs/2610.28577 | 稳定前缀 / cache |
| CORAL | https://www.alphaxiv.org/abs/2610.40350 | checkpoint/reset |
| Verifier Transport | https://www.alphaxiv.org/abs/2611.18471 | 抽象会破坏验证；保留 provenance |
| Horvitz 1999 | https://doi.org/10.1145/302979.303030 | mixed-initiative |
| OutfitterBench | https://www.alphaxiv.org/abs/2611.17933 | 承诺协调 |
| Agentic Dashboards | https://www.alphaxiv.org/abs/2611.16245 | designer-defined decision space |
| ReAct | https://www.alphaxiv.org/abs/2210.03629 | reasoning + acting |
| Bitter Lesson of Tool Calling | https://www.alphaxiv.org/abs/2608.06370 | typed tool calls |
| Beyond Self-Critique | https://www.alphaxiv.org/abs/2611.27839 | 非对称角色 + Belief-Delta |
| Selective Critique | https://www.alphaxiv.org/abs/2610.07335 | critique 门控 |
| Agent-Guided Process Verification | https://www.alphaxiv.org/abs/2611.19122 | claim-level 验证 |
| Agent Trajectories as Evidence | https://www.alphaxiv.org/abs/2611.22323 | 轨迹作为 QA 证据 |
| WildClawBench | https://www.alphaxiv.org/abs/2605.10912 | harness 方差 |
| SAGE | https://www.alphaxiv.org/abs/2607.01102 | 结构化图编辑 / Change Set |
| Loopjacking | https://www.alphaxiv.org/abs/2609.21081 | 审批绑定 |
| ArguShield | https://www.alphaxiv.org/abs/2611.30360 | release/defer/withhold |
| Animation vs Small Multiples | https://doi.org/10.1109/TVCG.2010.78 | 动画 vs 静态 |
| Perception of Animated Node-Link | https://doi.org/10.1111/j.1467-8659.2012.03113.x | 动画参数 |
| Node-Link-Group | https://doi.org/10.1109/TVCG.2014.2346422 | 节点/边/组的任务匹配 |
| Edge Opacity | https://doi.org/10.1109/TVCG.2026.3716603 | 视觉 clutter |
| Spatial VA for Summary Verification | https://doi.org/10.48550/arXiv.2607.28853 | 任务导向布局 |
| Infinite Canvas Study | https://doi.org/10.1145/3772363.3799044 | AI 组织者的行为影响 |
| ProGram | https://www.alphaxiv.org/abs/2611.06188 | progressive pipeline grammar |

---

**事实声明**：本文为文献综述与设计修正建议，不新增代码事实；引用标识符已核验，但未读全文、未运行实验，也未验证任何论文结论在 Thylas 场景下的迁移效果。所有 `[ours]` 均为待裁定的提案。
