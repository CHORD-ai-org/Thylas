# Thylas Artifact Taxonomy — 四维正交分类体系规范（v2.0）

**Date:** 2027-01-02  
**Status:** `[P]` New Era Canonical Taxonomy v2.0 *(在既有产品宪章 [`docs/product/artifacts/TAXONOMY.md`](../../product/artifacts/TAXONOMY.md) 基础上收敛升级：修正代码原型把 `external` 混入语义类别与单选 `kind` 的漂移，补齐 `Decisional` 与 `Synthesis` 两个 Work System 高频资产类，并与 Line 1 `Component–Bus–Aggregate`、`Purpose Space`、Line 2 记忆层及 `core.artifact-extractor` 直接对齐)*  
**Upstream Charter:** [DEFINITION.md](../../product/artifacts/DEFINITION.md) · [TAXONOMY.md](../../product/artifacts/TAXONOMY.md) · [LIFECYCLE.md](../../product/artifacts/LIFECYCLE.md) · [GOVERNANCE.md](../../product/artifacts/GOVERNANCE.md) · [USER-DEFINED-OBJECTS.md](../../product/artifacts/USER-DEFINED-OBJECTS.md)

---

## 1. 为什么旧原型需要升级为“四维正交 Taxonomy”

对照既有宪章（`TAXONOMY.md`）与前端原型代码（`src/data/artifacts.ts`），我们先清除三个必须解决的结构性问题：

1. **纠偏“单选枚举 + 混轴”漂移**：宪章明确要求“类别是可叠加标签，不做单一互斥类继承”，但原型代码写成了单选 `kind` 并且把 **`external`（来源轴）** 硬塞进了语义类别——导致一份外部 GitHub 架构文档无法同时表达“来自外部引用”和“属于结构蓝图”。
2. **补齐 Work Agent System 缺失的两类高频资产**：在真实工作样本（如从零设计框架 `S1`、持续研究报告 `S2`、深度思辨 `S5`）中，**`Decisional`（架构/业务拍板、权衡与被淘汰选项）** 与 **`Synthesis`（整合多方证据写给人类看的研究简报/深度论述）** 出现频率极高，硬塞进 `Conceptual` 或 `Structural` 会让提取器与决策画布失真。
3. **让 Taxonomy 直接驱动机器行动（而不只是给人贴好看的标签）**：分类体系必须同时回答四个正交问题——**“语义上是什么” × “系统能对它做什么” × “凭什么相信它” × “它处在什么生命态、连着谁”**。

```mermaid
flowchart LR
  CORE["Artifact Core\n(immutable id · append-only versions · scope)"]
  A1["Axis 1 · Semantic Categories\n8 语义类（1 主 + 0..N 辅）"]
  A2["Axis 2 · Capability Facets\n6 能力分面（可叠加开关）"]
  A3["Axis 3 · Origin & Epistemic\n来源 × 认识论姿态"]
  A4["Axis 4 · Lifecycle & Relations\n6 生命态 × 8 有向关系边"]
  USOS["Optional Object Spec (USOS)\n用户自定义语义结构"]

  CORE --- A1
  CORE --- A2
  CORE --- A3
  CORE --- A4
  CORE -.opt-in.-> USOS
```

---

## 2. Axis 1 · 语义类别（8 个核心强调维度 · 多标签）

规则：**每条 Artifact 必须有 1 个主类别（`primaryCategory`），并可叠加 `0..N` 个辅助类别（`secondaryCategories`）与用户自定义标签**；严禁重新退化为单继承类树。

| # | 类别 ID | 中文名 | 回答的核心问题 | 典型例子 | 与既有系统的精确锚定 |
| --- | --- | --- | --- | --- | --- |
| **1** | `conceptual` | **概念与原则** | 是什么？什么是对的？ | 术语定义、设计公理、评判标准、产品原则、红线规范 | `TAXONOMY.md` §2.1；跨 Workspace 规范复用最高频 |
| **2** | `structural` | **结构与蓝图** | 长什么样？边界在哪？ | 系统架构、协议 Spec、数据模型、路线图、流程/组织结构 | `TAXONOMY.md` §2.3；如 `02-component-spec.md` |
| **3** | `methodological` | **方法论与 SOP** | 怎么做才能稳定复用？ | 研究协议、实验步骤、Component Playbook（`Agent Procedural`）、个人工作流习惯（`User Procedural`） | `TAXONOMY.md` §2.2 + Line 2 **双轨 Procedural Memory** |
| **4** | `empirical` | **实证与观测** | 真实世界发生了什么？ | 实验/消融数据、Benchmark 结果、调研原始发现、验收测试报告、运行观测证据 | `TAXONOMY.md` §2.5 + `Work Model: Verification`；**倾向不可修改，只由新实证 `supersedes`** |
| **5** | `decisional` | **决策与权衡** *(新增)* | 为什么选 A 不选 B？ | ADR 架构拍板、A/B/C 权衡结论、被拒绝的替代方案及理由、方向推翻记录 | 直接承接 `S1/S5` **决策结构画布** 与 `Purpose Space` 演进历史 |
| **6** | `synthesis` | **综合与交付物** *(新增)* | 把多方信息整合成什么成品？ | 竞品/框架调研报告、深度思辨论述、项目复盘、对外方案书、会议综合纪要 | 直接承接 `S2/S5` 持续可编辑研究文档与人类可读交付物 |
| **7** | `executable` | **可执行体** | 能直接运行什么行为？ | 封装脚本、代码模块、可交互原型、评测套件、可运行 Workflow/Prompt 模板 | `TAXONOMY.md` §2.4 + Compute 算力运行锚定 |
| **8** | `entity` | **实体与组织容器** | 工作围绕哪个长期主体展开？ | 公司（CHORD AI）、产品（Thylas）、项目、团队、品牌、开源仓库 | `TAXONOMY.md` §2.6；几乎总是挂接 USOS 自定义 `Object Spec` |

> **多标签检验样例**：
> - *“10 题消融实验报告（含复现协议与数据）”* → `primary: empirical`，`secondary: ['methodological', 'synthesis']`；
> - *“Human Approval 解耦拍板（附 4 态治理结构）”* → `primary: decisional`，`secondary: ['structural']`；
> - *“Line 1 Component Conformance 套件”* → `primary: executable`，`secondary: ['methodological']`。

---

## 3. Axis 2 · 能力分面（6 个可叠加行为开关）

语义类别只表达“含义”，真正开启系统行为的是正交的 **Capability Facets**（按需组合，不写死在类别上）：

| Facet ID | 开启的系统行为 | 典型搭配类别 |
| --- | --- | --- |
| **`executable`** | 可实例化运行（Run），强制锁定运行时的 `version`，原件永不被运行污染，产出自动连 `produces` 边 | `executable`、`methodological` |
| **`review_gated`** | 晋升 `ACCEPTED` 或修改既有 `ACCEPTED` 内容必须经过显式审定（对应 Bus `DEFERRED_REVIEW`） | `conceptual`、`decisional`、`structural`、`entity` |
| **`canonical_reusable`** | 允许跨 Workspace / Project 规范引用；一旦 `DEPRECATED` 自动退出默认推荐池 | `conceptual`、`methodological`、`entity` |
| **`spec_defining`** | 本身是一份 **Object Spec（USOS 元对象）**，声明字段/关系/轻约束，供其他 Artifact `instantiates` | `structural`、`conceptual` |
| **`extractable_source`** | 允许作为上游快照输入喂给 `core.artifact-extractor` 提炼派生资产 | `synthesis`、`empirical`、`external_referenced` |
| **`renderable`** | 声明 `ProjectionSpec`，可在 Thread 面板、决策画布或 Quemira 中以专属卡片/视图呈现 | 任意类别 |

---

## 4. Axis 3 · 来源与认识论姿态（剥离 `external` 与信任分级）

把旧原型里混进 `kind` 的 `external` 以及 `GOVERNANCE.md` 的五类内容信任姿态，统一收口为两条清晰子轴（零单一“置信度黑盒分数”）：

### 4.1 物理来源（`Origin`）
- `native_human`：人类在 Thylas 内直接撰写或创建；
- `agent_proposed`：由 Coworker / 提取器从对话或源材料中提炼或起草；
- `component_observed`：由软件层从客观组件直接采集（Bus AuditLog、Git Diff、测试/评测运行器）；
- `external_referenced`：指向外部系统真相源（Notion / Obsidian / GitHub / Google Calendar / 论文 PDF），严格遵守 **引用不复制** + `{ componentId, selector, observedRevision }`。

### 4.2 认识论姿态（`EpistemicPosture`）
- `user_asserted`：用户/维护者明确声明的定义、约束或偏好（Agent 推断严禁静默覆盖）；
- `observed_evidence`：具备可复核原始来源或执行轨迹的客观观测；
- `inferred_claim`：模型归纳或推演出的未验证判断（强制显式标出，绝不伪装成事实）；
- `accepted_standard`：经维护者显式接受生效的规范/基线（必附 `authored by X · applied by Y · under authority Z`）。

---

## 5. Axis 4 · 生命周期与有向关系词表（驱动存储与 Quemira 图谱）

### 5.1 生命周期状态（严格区分“候选中”与“已入库”）
```text
[core.artifact-inbox]               [core.artifact-store (Canonical)]
   CANDIDATE ──(accept/commit)──▶ DRAFT ──▶ IN_REVIEW ──▶ ACCEPTED ──▶ DEPRECATED ──▶ ARCHIVED
       │                                                       ▲
       └──(reject / merge-evidence)                            └──(edit creates vN+1, rollback = forward)
```
- **状态跃迁不产生内容版本**；**实质内容修改必产生不可变 `vN+1`**；**`CANDIDATE` 物理停留在 `inbox`，绝不提前进入权威资产库**。

### 5.2 八条核心有向关系边（`RelationType`）
这 8 条边既驱动 `inbox.check_overlap`（提取查重与冲突侦测），也直接构成 **Quemira（网格 / 星空视角）** 与 **决策画布** 的图谱骨架：

| Relation | 方向（From → To） | 业务语义与系统动作 |
| --- | --- | --- |
| `derived_from` | Artifact → 源 Component Snapshot / 上游 Artifact | **逐字节溯源边**（含 `revision + contentHash`）；监控员用 `ifNoneMatch` 巡检源头是否过期 |
| `validates` | `empirical` → `conceptual / structural / decisional / synthesis` | 实证支持某结论或规范 |
| `contradicts` | `empirical / candidate` → 任意 `ACCEPTED` Artifact | **治理告警边**：新证据与既有定论冲突，高亮给人类/监控员，绝不静默覆写 |
| `supersedes` | 新 `decisional / conceptual / empirical` → 旧 Artifact | **演进替代边**：旧前提被推翻或新数据取代旧数据，自动将旧项引向 `DEPRECATED` |
| `governs` | `conceptual / decisional`（标准/约束）→ 任意 Artifact / Work | 约束后续设计与工作必须满足该规范 |
| `part_of` | 任意 Artifact → `entity / structural` | 归属层级（如某 Spec 属于 Thylas Product） |
| `instantiates` | Artifact → `spec_defining` Artifact；或 Run → `methodological` | 遵循某用户自定义 Object Spec，或实例化运行某方法论 |
| `produces` | `executable / methodological` Run → `empirical / synthesis` | 记录运行产物与所执行版本的强绑定 |

---

## 6. Taxonomy 直接驱动提取器与治理（Operational Matrix）

这张表把 Taxonomy 与我们刚讨论的 **`core.artifact-extractor` / `core.artifact-inbox` / Bus 治理 / 监控员巡检** 直接打通：

| 类别 | 提取器重点抓取信号 | 机械校验必带底线（缺则拒入/降级） | 默认入库治理姿态 | 监控员巡检重点 |
| --- | --- | --- | --- | --- |
| `conceptual` | 定义句、边界界定、正反例、原则与红线 | `definition` + `scope` + 原文 `evidenceSpan` | 草稿 `OPTIMISTIC_UNDO`；`ACCEPTED` 必走 `DEFERRED_REVIEW` | 查与既有概念重名或定义冲突（`contradicts`） |
| `structural` | 模块切分、接口契约、阶段/路线图、依赖关系 | 核心组成/边界说明 + `derived_from` | 共享修改走 `OPTIMISTIC_UNDO` 或 `DEFERRED_REVIEW` | 查依赖组件 `revision` 是否漂移 |
| `methodological` | 可复用步骤、前置条件、决策规则、用户协作习惯 | 适用条件 + 明确步骤（`User/Agent Procedural` 标记） | Agent 自生成默认先落 `DRAFT`，经验证才晋升 `ACCEPTED` | 查方法是否过时或触发率归零（防技能债务） |
| `empirical` | 实验指标、日志观测、调研原始事实、复现结果 | **强制挂接真实数据源/运行证据**，无则降为 `inferred_claim` | 新增客观记录可 `OPTIMISTIC_UNDO`；禁止覆盖旧记录 | 查是否存在更新实证触发 `supersedes` |
| `decisional` | “选 A 不选 B”、权衡比较、推翻旧假设、拍板理由 | 决策结论 + **至少 1 条理由或被放弃方案** | 触及项目方向必走 `DEFERRED_REVIEW` | 查是否推翻了旧决策（强制补 `supersedes` 边） |
| `synthesis` | 多源综合摘要、对比分析、深度论述、阶段报告 | 引用至少 1 条上游源或其他 Artifact | 草稿 `OPTIMISTIC_UNDO`；正式定稿走 `DEFERRED_REVIEW` | 查所引用上游是否过期（`stale` 警示） |
| `executable` | 代码片段、脚本、自动化命令、可运行评测模板 | 运行目标 + 输入输出说明 + 版本锁定 | 仅存代码为 `DRAFT`；实际对外执行受 Bus `EffectProfile` 管控 | 查依赖接口/Schema 是否变更 |
| `entity` | 长期主体（产品/公司/项目/团队）及其属性关系 | 名称 + 定位 + 可选挂接 `Object Spec` 版本 | 变更核心权威属性走 `DEFERRED_REVIEW` | 查子资产健康度与关键字段完整度 |

---

## 7. 对应的最小 TypeScript 契约骨架（未来落入 `src/lib/artifact-taxonomy.ts`）

```ts
export const ARTIFACT_CATEGORIES = [
  'conceptual',
  'structural',
  'methodological',
  'empirical',
  'decisional',
  'synthesis',
  'executable',
  'entity',
] as const;
export type ArtifactCategory = (typeof ARTIFACT_CATEGORIES)[number];

export const ARTIFACT_FACETS = [
  'executable',
  'review_gated',
  'canonical_reusable',
  'spec_defining',
  'extractable_source',
  'renderable',
] as const;
export type ArtifactFacet = (typeof ARTIFACT_FACETS)[number];

export type ArtifactOrigin =
  | 'native_human'
  | 'agent_proposed'
  | 'component_observed'
  | 'external_referenced';

export type EpistemicPosture =
  | 'user_asserted'
  | 'observed_evidence'
  | 'inferred_claim'
  | 'accepted_standard';

export type ArtifactLifecycleStatus =
  | 'candidate'
  | 'draft'
  | 'in_review'
  | 'accepted'
  | 'deprecated'
  | 'archived';

export const ARTIFACT_RELATION_TYPES = [
  'derived_from',
  'validates',
  'contradicts',
  'supersedes',
  'governs',
  'part_of',
  'instantiates',
  'produces',
] as const;
export type ArtifactRelationType = (typeof ARTIFACT_RELATION_TYPES)[number];

export type ArtifactClassification = {
  primaryCategory: ArtifactCategory;
  secondaryCategories: ArtifactCategory[];
  userTags?: string[];
  facets: ArtifactFacet[];
  origin: ArtifactOrigin;
  epistemicPosture: EpistemicPosture;
  specRef?: { specArtifactId: string; specVersion: number };
};
```

---

## 8. 审定确认点（拍板后即可冻结为提取器与存储库的统一词表）

1. **8 个语义类别的颗粒度**：在原宪章 6 类基础上拆出 **`decisional`（决策与权衡）** 与 **`synthesis`（综合与交付物）**，并把旧代码里的 **`external` 彻底剥离进 `Origin` 轴**——这 8 类对你来说是否刚好覆盖全部工作产物且互不打架？
2. **`methodological` 与 Coworker Procedural Memory 的合流**：把 `Agent Procedural（组件操作技巧）` 和 `User Procedural（个人协作 SOP）` 都归到 `methodological` 资产下统一版本化治理，你是否认可这个合流？
3. **下一步衔接**：这份 Taxonomy 确认后，我们下一步是直接顺着它落 **`core.artifact-extractor` + `core.artifact-inbox` + `core.artifact-store` 的详细设计与契约**，还是先调一轮这 8 个类别/8 条关系边的命名与边界？
