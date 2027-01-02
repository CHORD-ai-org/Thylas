# Thylas · New Era 规划总目录（2026-12-22 ~ 12-26+）

> **定位**：统一收纳 Thylas 进入 **Agent Work System（新一代工作系统）** 阶段以来制定的全部新架构蓝图、设计收敛稿、执行计划与底座完成报告，作为当前唯一权威入口（Single Source of Truth）。

---

## 1. 当前总进度看板（截至 2026-12-26）

| 轨道 | 核心文档 | 当前状态 | 关键产出 / 下一步 |
| --- | --- | --- | --- |
| **0 · 总纲、全局设计与 Move UP** | [`00-work-agent-system-and-move-up.md`](00-work-agent-system-and-move-up.md)<br>[`global-design/01-boundaries-and-case-bank.md`](global-design/01-boundaries-and-case-bank.md) | 🟡 **全局设计步骤一待审（CP-1A/B/C）** | 六元素 Work Agent System + Move UP；**步骤一已完成**：四域功能边界清单 + 8 个正/反/对抗设计样本库（`S1–S8`，对齐 12.28 Work Model 与 1.1 四人默认 Coworker 组合），待创始人 Checkpoint 审定后进入步骤二逆向推导 |
| **0.5 · Line 1：Component–Bus–Aggregate** | [`architecture/01-component-bus-aggregate.md`](architecture/01-component-bus-aggregate.md)<br>[`architecture/02-component-spec.md`](architecture/02-component-spec.md)<br>[`architecture/03-bus-spec.md`](architecture/03-bus-spec.md)<br>[`architecture/04-aggregate-spec.md`](architecture/04-aggregate-spec.md)<br>[`architecture/05-line1-kernel-plan.md`](architecture/05-line1-kernel-plan.md) | ✅ **Line 1 设计封板 + 最小内核 W1–W4 已交付** | 3 份零依赖共享契约（`src/lib/{component,bus,aggregate}.ts`）+ 5 个内置组件 + Bus Ring 0 + 3 个核心集合体模板，**82/82 内核测试全绿**；下一步可接 W5（HTTP API / 真实 MCP / 前端 Projection UI）或切回 Line 2 |
| **0.6 · Line 2：Coworker Memory** | [`coworkers/01-memory-survey-mining.md`](coworkers/01-memory-survey-mining.md) | 🟢 **Checkpoint 1 已锁定存档** | 已锁定 4 项核心决策（双轨 Procedural、Constraint/Feedback 双区、Component 版本锚定、一期本地混合检索），暂存待切回启动 Stage 2 |
| **0.7 · Artifact 系统与提取管线** | [`architecture/06-artifact-taxonomy.md`](architecture/06-artifact-taxonomy.md)<br>[`architecture/07-artifact-system-spec.md`](architecture/07-artifact-system-spec.md)<br>[`architecture/08-artifact-mvp-execution-plan.md`](architecture/08-artifact-mvp-execution-plan.md) | 🟢 **Taxonomy + 设计规范 + 独立执行手册已齐** | 四维正交 Taxonomy v2.0 + 3 组件/1 集合体系统设计规范 + 独立 Wave A1→A5 文件级执行与验收手册 |
| **1 · 对话系统 MVP** | [`chat-mvp/MVP-BOUNDARY-SPEC.md`](chat-mvp/MVP-BOUNDARY-SPEC.md)<br>[`chat-mvp/MVP-DESIGN.md`](chat-mvp/MVP-DESIGN.md)<br>[`chat-mvp/plans/INDEX.md`](chat-mvp/plans/INDEX.md) | 🟠 **M1 界面完成，M2 待编码** | M1 视觉已达标；M2-1 ~ M2-4（契约/字节级上下文组装/SpaceOverview/三组消融与 G1 检查点）与 M3 已拆成可执行子计划 |
| **2 · Coworker 系统 v2.0** | [`coworkers/SYSTEM-DESIGN.md`](coworkers/SYSTEM-DESIGN.md)<br>[`coworkers/DETAIL-UI-DESIGN.md`](coworkers/DETAIL-UI-DESIGN.md)<br>[`coworkers/AVATAR-VISUAL-SYSTEM.md`](coworkers/AVATAR-VISUAL-SYSTEM.md) | 🟢 **设计 100% · UI/头像已落地 · 运行时待建** | Living Desk + 3 镜头 UI、双层头像生成管线（v3.0）已上线验收；v2.0 后台运行时 / 记忆 / 真实组件操作层待排期 |
| **3 · 真实连接器底座** | [`connectors/CONNECTOR-FOUNDATION.md`](connectors/CONNECTOR-FOUNDATION.md) | ✅ **M0–M2 已交付** | 通用 AES-256-GCM 加密存储 + OAuth 2.0 PKCE 底座 + Google Calendar 只读连接器已上线并通过 19 个单测与实机验收；可直接泛化接入 GitHub / Drive / Notion / Linear |
| **4 · UI/UX 质感跃升** | [`ui-ux/claude-craft-generalization-plan.md`](ui-ux/claude-craft-generalization-plan.md)<br>[`ui-ux/ui-ux-elevation-plan.md`](ui-ux/ui-ux-elevation-plan.md)<br>[`ui-ux/overview-v2-redesign.md`](ui-ux/overview-v2-redesign.md) | 🟢 **主线已完成 · Overview v2 待实施** | 已交付全局材质/原语、Coworker Living Desk、Recently/⌘K、Inbox、Connect 展廊、自动收缩侧栏、级联模型选择器；Overview v2.0 布局原型与材质规范已存档 |

---

## 2. 目录结构与推荐阅读顺序

```text
docs/new-era/
├── README.md                                 ← 本文件：总索引与进度看板
├── 00-work-agent-system-and-move-up.md       ← 新一代总纲（六元素 + Move UP + 研究收敛路径）
├── global-design/                            ← 全局设计四步研究路径（基于 12.24 头脑风暴文档）
│   └── 01-boundaries-and-case-bank.md        ← 步骤一：功能边界清单 + 8 个正/反/对抗设计样本库（待审）
├── architecture/                             ← Line 1：Thylas 基础构成与能力组织架构
│   ├── 01-component-bus-aggregate.md         ← Component – Bus – Aggregate 架构总纲（Phase 1）
│   ├── 02-component-spec.md                  ← Component 统一设计规范 v1.0（单单元权威实现蓝图）
│   ├── 03-bus-spec.md                        ← Bus 统一设计规范 v1.0（三通道 · 四态治理引擎 · Undo · 防失控护栏）
│   ├── 04-aggregate-spec.md                  ← Aggregate 统一设计规范 v1.0（动态装配 · Work Model 映射 · 优雅降级）
│   ├── 05-line1-kernel-plan.md               ← Line 1 最小可运行内核（W1 → W4）执行计划与验收看板
│   ├── 06-artifact-taxonomy.md               ← Artifact 四维正交 Taxonomy 规范 v2.0（8 语义类 · 6 分面 · 8 关系边）
│   ├── 07-artifact-system-spec.md            ← Artifact 系统架构设计方案与 MVP 技术路径
│   └── 08-artifact-mvp-execution-plan.md     ← Artifact MVP 独立执行计划与验收手册（Wave A1 → A5）
├── chat-mvp/                                 ← 对话系统 MVP 边界、架构与 M1–M3 执行计划
│   ├── MVP-BOUNDARY-SPEC.md
│   ├── MVP-DESIGN.md
│   └── plans/
│       ├── INDEX.md
│       ├── M1-ui-ux-plan.md
│       ├── M2-runtime-ablation-plan.md
│       ├── M2-1-contracts-and-persistence-plan.md
│       ├── M2-2-context-assembly-and-stream-plan.md
│       ├── M2-3-space-overview-and-project-threads-plan.md
│       ├── M2-4-ablation-and-g1-plan.md
│       └── M3-persistence-closeout-plan.md
├── coworkers/                                ← Coworker v2.0 长期蓝图、Memory 研究与 Living Desk UI
│   ├── 01-memory-survey-mining.md            ← Line 2 Checkpoint 1：90 页综述挖掘 + 9 张 Figure 独立头脑风暴 + 筛选矩阵
│   ├── SYSTEM-DESIGN.md
│   ├── DETAIL-UI-DESIGN.md
│   └── AVATAR-VISUAL-SYSTEM.md
├── connectors/                               ← 通用 OAuth 2.0 连接器底座与泛化指南
│   └── CONNECTOR-FOUNDATION.md
└── ui-ux/                                    ← 跨应用视觉质感与交互升级计划
    ├── claude-craft-generalization-plan.md
    ├── ui-ux-elevation-plan.md
    └── overview-v2-redesign.md               ← Overview v2.0 布局原型与抛光磨砂/渐变色盘设计规范
```

---

## 3. 与旧目录的关系

- `docs/product/`（`definition.md`、`artifacts/`、`coworkers/`、`gsc/MANIFESTO.md`）仍是**产品基石宪章**，不动。
- `docs/development/` 保留历史阶段（Phase 1/2 后端、早期 UI MVP、Compute、Profile、Connect 审计等）记录；本轮新规划统一收口到 `docs/new-era/`，并在旧目录索引中指向此处，避免双份漂移。
