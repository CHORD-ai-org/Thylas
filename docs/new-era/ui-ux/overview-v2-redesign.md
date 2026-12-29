# Overview v2.0 重构设计规范

> **状态**：设计布局已定稿（待实施）
> **日期**：2026-12-29
> **定位**：Thylas 首页（`/overview`）从早期 5 段纵向列表全面升级为**一屏高质感工作起点**：顶部居中 Mode Composer + 左栏「Continue Working 四卡 + What's Next 渐变动效色盘」+ 右栏「Linear 抛光磨砂 Recent Activity」。

---

## 1. 布局原型参考

![Overview v2 布局原型](../../../design/reference/overview/overview-v2-wireframe.jpg)

> **核心原则**：上图为**空间结构与信息层级原型**；真实落地时需将色块全面转化为 Thylas 标志性的 **Linear / Apple 级抛光暗色与多主题材质体系**（兼容 Dark / Warm / Light 三套主题，零廉价高饱和色块）。

---

## 2. 整体空间骨架

主画布建议居中最大宽度 **`1120px`**（左右留白随视口自适应），整体由 **上层单栏启动区 + 下层非对称双栏（约 `72% : 28%`）** 构成，确保 `1360×860` 标准桌面首屏完整呈现、无需大段下滚：

```text
┌────────────────────────────────────────────────────────────────────────────┐
│  欢迎回来，Ceaser                                                          │
│                                                                            │
│              [Chat]  (• Code/Work)  [Set up local agents]  ···             │
│         ┌────────────────────────────────────────────────────────┐         │
│         │  What would you like to work on?                       │         │
│         │                                                        │         │
│         │  [Workspace/Env ⌄]  [Model Logo · Model · Effort ⌄]  + 🎙 ↑ │    │
│         └────────────────────────────────────────────────────────┘         │
├─────────────────────────────────────────────────────┬──────────────────────┤
│  Continue Working                                   │  Recent Activity     │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐   │  ┌────────────────┐  │
│  │         │ │ (Avatar)│ │         │ │         │   │  │                │  │
│  │ Thread  │ │Coworker │ │  Note/  │ │Workspace│   │  │   Linear 抛光  │  │
│  │         │ │         │ │  Board  │ │ / Run   │   │  │    磨砂质感    │  │
│  └─────────┘ └─────────┘ └─────────┘ └─────────┘   │  │                │  │
│                                                     │  │   实时活动流   │  │
│  What's Next?                                       │  │  （内部可滚）  │  │
│  ┌───────────────────────────────────────────────┐  │  │                │  │
│  │  柔和渐变色盘 · 条目间无明显视觉边界          │  │  │                │  │
│  │  • 一次展示 2–3 条，支持平滑向下滑动          │  │  │                │  │
│  │  • 顶部/底部自然渐隐遮罩                      │  │  │                │  │
│  └───────────────────────────────────────────────┘  │  └────────────────┘  │
│  ⏱ 定时生成设置（每 4h / 每日 / 手动刷新）          │                      │
└─────────────────────────────────────────────────────┴──────────────────────┘
```

---

## 3. 分区详细设计与 UI/UX 质感要求

### 3.1 顶部问候（Greeting Header）
- 左对齐于主画布左上角：`欢迎回来，Ceaser` / `Welcome back, Ceaser`（读取当前用户 `displayNameOf(user)`）。
- 字体克制、有力，不堆叠冗长副标题，把视觉重心迅速交还给下方 Composer。

### 3.2 中央 Mode Pills + 统一 Composer
- **上方模式胶囊条**（左对齐于输入框左缘，复用 `/preview/moveup` 已验证的 `CraftComposer` 语法）：
  - 适配 Thylas 自身工作模式（例如：`Chat`、`Work` / `Coworker`、`Local Agents`、`···` 更多模式），选中态采用极细抛光高光边与轻表面抬升。
- **输入框本体**（居中 `max-width: 740px`、`border-radius: 18px`）：
  - 表面采用 `--bg-surface` + `inset 0 1px 0 var(--rim-top)` + 柔和环境投影，聚焦时微亮边框，无生硬粗描边。
  - **左下工具区**：
    1. **环境 / Workspace 选择器**（默认 `No environment ⌄` 或当前默认 Workspace，可快速绑定上下文或 Compute 环境）。
    2. **统一级联模型选择器**（直接复用已落地的 `ModelSwitcher`：官方第三方矢量 Logo + 模型名 + 5 档推理强度滑条）。
  - **右下动作区**：`+` 添加上下文/文件、语音入口（占位或按能力开关）、圆形高对比发送按钮 `↑`。

### 3.3 左上区 · `Continue Working`（4 张横向续接卡片）
- **布局**：等宽 4 列网格（`grid-template-columns: repeat(4, minmax(0, 1fr))`，`gap: 12px`），单卡高度约 `112px–124px`，大圆角（`16px`）。
- **内容编排**（优先覆盖多样化工作载体，按真实最近活跃自动填充）：
  1. **Card 1 · Thread**：最近活跃对话线程（左下类型标签 `Thread` + 标题 + 极简消息/时间元信息）。
  2. **Card 2 · Coworker**：最近互动的 Coworker（左上嵌真实圆形 `CoworkerAvatar`、左下 `Coworker` 标签与名称/活跃态微点）。
  3. **Card 3 & 4 · Note / Board / Run / Workspace**：自动补齐最近编辑的 Note、Whiteboard、运行中 Process 或 Workspace，统一使用 `RecentGlyph` 图标语言。
- **UI/UX 质感升级（替代原型纯色块）**：
  - 采用深色抛光卡片底面（`--bg-surface`）+ 极克制的左上角局部环境光晕（按对象类型微调低饱和色调，Dark 下透明度仅 `6%–10%`），配合顶部 `1px` 玻璃折射高光边（`--rim-top`）。
  - 悬停时轻微上浮 `1px`、边框提亮并浮现右上角轻柔 `↗` 跳转提示；点击直接进入对应 Thread / Coworker / 对象页。

### 3.4 左下区 · `What's Next?`（渐变色盘 · 无边界滚动流 · 定时生成）
严格落实原型的三大核心特性：
1. **柔光渐变色盘（Ambient Gradient Palette）**：
   - 容器本身是一块完整的大圆角渐变画布（`border-radius: 18px`）：
     - **Dark 主题**：深邃极光磨砂渐变（如极低饱和的冷青蓝 `#13262B` → 深靛灰 `#161B26` → 极微暖岩 `#1D1B22`，叠加极细内高光与微弱玻璃通透感），柔和高级、绝不刺眼。
     - **Warm / Light 主题**：通透云青 → 柔雾白的多点径向柔和渐变。
   - **内部条目无明显视觉边界**：条目之间**不画任何分割线、不加独立卡片外框**；仅通过舒展的行距、轻柔字阶对比、以及悬停时的极淡半透明漫反射底色（`rgba(255,255,255,0.05)`）自然呈现呼吸感。
2. **一次展示 2–3 条 + 平滑向下滑动**：
   - 固定可视高度（约 `176px–192px`，恰好舒适展示 **2–3 条** 建议）。
   - 内部可平滑纵向滚动（隐藏生硬系统滚动条，改用极细悬停滚条或纯粹触控/滚轮流畅滑动），并在容器顶部/底部加 CSS `mask-image` 自然渐隐羽化，让多出的条目像融入渐变色盘一样消失，提示可继续下滑。
   - 每条建议包含：安静的引导圆点/微图标 + 行动建议主句 + 极轻来源提示（如来自未读 Inbox、待审批 Run、到期日程或 Coworker 提案）+ 悬停显现的一键执行动作。
3. **定时生成机制（Scheduled Generation）**：
   - 容器左下角保留克制的定时生成控制条（对应原型“这个地方设置定时生成”）：
     - 显示上次生成时间与当前周期（如 `Auto-generated · Every 4h · Updated 18m ago`）。
     - 点击周期标签可弹出轻量菜单切换策略：**每 1 小时 / 每 4 小时 / 每日早间 / 仅手动**（持久化至本地设置），右侧附一个极轻的立即重新生成（Refresh）微按钮。
     - 未来接入后台 Agent/GSC 调度器时可直接复用同一份配置契约与数据接口。

### 3.5 右栏通高 · `Recent Activity`（Linear 抛光磨砂质感）
- **布局与高度对齐**：位于下层右侧（约 `28%–30%` 宽度，最小 `280px`），高度与左侧 `Continue Working` + `What's Next?` 整体自然等高对齐，作为整个页面右侧的沉稳视觉锚点。
- **材质：Linear 抛光磨砂质感（Polished Frosted Surface）**：
  - 复合层次：`backdrop-filter: blur(20px) saturate(140%)` + 半透明暗色底面（`color-mix(in srgb, var(--bg-surface) 78%, transparent)`）+ 顶缘 `1px` 镜面微光（`inset 0 1px 0 rgba(255,255,255,0.09)`）+ 细腻外框（`inset 0 0 0 1px var(--rim-strong)`）+ 柔和漫反射底影，呈现 Linear 标志性的“抛光阳极氧化/磨砂玻璃”质感。
- **信息流内容**：
  - 聚合展示近期跨模块事件流：Live Run 进展、Coworker 委派与回复、Inbox 新动态、最近编辑的 Note / Artifact / File 等。
  - 图标统一复用已完成的 `RecentGlyph` 与 `CoworkerAvatar`，无生硬行间分割线，按时间倒序排列并支持容器内平滑滚动；单条点击即刻跳转对应详情。

---

## 4. 响应式与三主题适配要点

- **宽屏（`> 1080px`）**：保持原型的标准左右非对称布局（左 4 卡 + 渐变盘，右通高磨砂 `Recent Activity`）。
- **中等宽度（`760px – 1080px`）**：`Continue Working` 转为 `2×2` 网格，右栏保持紧凑或自然折行到下方。
- **侧边栏联动**：配合已落地的 Sidebar 自动收缩（`56px` ↔ `240px` 浮层展开），Overview 主画布始终稳态居中、零横向跳动。
- **三套主题（Dark / Warm / Light）**：所有色值通过语义 Token 与 `color-mix` 表达，保证 Dark 下的极光渐变与抛光磨砂、Warm 下的温润纸感、Light 下的通透瓷白同样精致。

---

## 5. 待后续实施清单（Checklist）

- [ ] 新建 `What's Next` 本地定时生成调度状态与持久化（`src/state/whatsNext.ts` + 纯生成/排序辅助函数 `src/lib/whats-next.ts`）
- [ ] 重构 `src/pages/Overview.tsx` 与 `src/pages/overview.module.css`（Greeting + Mode Pills Composer + 4 卡 `Continue Working` + 渐变无边界可滚 `What's Next?` + 抛光磨砂 `Recent Activity`）
- [ ] 接入真实数据：Threads、Coworkers、Runs、Inbox、Recent 对象与 `ModelSwitcher`
- [ ] Dark / Warm / Light 三主题实机浏览器 QA 与交互验收（含滚动羽化、定时策略切换、与现有 E2E 兼容检查）
