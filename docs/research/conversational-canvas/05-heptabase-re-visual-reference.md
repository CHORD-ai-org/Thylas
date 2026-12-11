# Heptabase RE 视觉分析参考

**Date:** 2026-11-27 · **来源**：`D:/github projects/HeptaBase RE/app`（learn-space-prototype，Vite+React19，本机 :5173 dev 运行中）。
**取材面**：S02-Whiteboard（画布）、S01-Today（仪表盘）、`/lab` 零件墙（27 件五态指纹矩阵）+ `styles/tokens.css` 精确值。
**用途**：Conversational Canvas 的画布组件与视觉参考（聊天是核心，画布是组件）。

## 1. Token 事实（tokens.css = 唯一数值源）

| 类 | 值 |
|---|---|
| 基底 | canvas `#f7f7f4` / surface `#fbfbf9` / panel `#fff` / sunken `#f2f2ee`（四级明度台阶） |
| 线 | `#e7e6e0` / strong `#d8d7d0`（两档发丝线） |
| 文字 | `#1f1e1b` / `#6a6862` / `#9c9a92`（三级灰） |
| 强调 | accent `#3b82f6`（蓝）+ weak `#edf3fe` + line `#bbd4fb`；danger `#dc2626`；ok `#16a34a`；highlight `#f5e6a8` |
| 7 色卡板 | fill/solid 成对：绿 `#e9f0e4/#6f9a6a`、蓝 `#e4edf6/#5c86b8`、黄 `#f8f1d8/#c0a04a`、（橙/紫/红/灰同制） |
| 圆角 | `--r-1: 8px`、`--r-2: 10px`、`--r-full: 999`（三档，小而克制） |
| 动效 | 120/160/200ms 三档；`--ease-snap: cubic-bezier(.2,.9,.1,1)` |
| 缩放 | 0.05–8 倍；工具条 48px |

## 2. 画布组件谱系（C10–C22，零件墙逐态列出）

C10 CanvasViewport · C11 CardNode · C12 SectionBox · C13 TextNode · C14 MediaNode · C15 Edge · C16 Marquee · C17 SnapGuide · C18 Minimap · C19 CanvasToolbar · C20 ZoomDock · C21 ContextMenu · C22 SelectionHUD。

- **C11 卡**：淡色 fill 底（7 色）+ 标题粗体 + 正文 2–3 行；五态（默认/悬停/选中加边/禁用变灰/空"无标题"）。
- **C12 分区**：胶囊标签（蓝底/选中橙/禁用灰）罩住一组卡，分区块是**大圆角淡色面**（绿/蓝 22% 感），不是描边框。
- **C15 连线**：细灰**曲线**（贝塞尔），跨分区连接，随节点移动平滑重算。
- **C18 Minimap + C20 ZoomDock**：左下浮层缩略图 + 底部"100% · 未选中 · 编辑"状态条。
- **C22 SelectionHUD**：右侧"信息|AI"面板：对象计数、缩放、操作/快捷键清单、选中卡内容。

## 3. 三个面的场面拆解

**S02 白板**：左 rail（Inbox/今日/白板/卡片库/标签/划线/AI 对话 + 标签树带计数）→ 顶 TabStrip（对象即 tab：白板/卡/PDF/摘要）→ 画布（分区淡色面 + 卡阵 + 曲线连线）→ 右 HUD。信息密度高但**留白足**、色彩只出现在卡板与分区。

**S01 今日**：步骤条（5 步 stepper）+ 继续上次（缩略画布卡）+ 今日新增（**黄色便签卡** #f5e6a8 系）+ 每周回顾（灰/蓝柱状图）+ 本周进度（圆环）+ 右栏复习队列（#标签 + 问句卡 + 蓝色主按钮"开始复习·7 张"）。

**零件墙**：五态指纹矩阵（行=零件，列=默认/悬停/选中/禁用/空）——按钮 hover 只换底色、输入框聚焦蓝环、错误红环+一行原因、提示 300ms 悬停延迟。

## 4. 借鉴与不搬（对 Thylas）

| 借 | 说明 |
|---|---|
| **分区=淡色面**（非描边） | 正中 visual-refresh V4/V6（6-hue 22% fill）——分区与卡都用 fill 分层，线只做连线 |
| **7 色 fill/solid 成对** | 可并入 `--fill-1..6` + cover-hue 体系；solid 作描边/标签文字 |
| **两级线 + 三级文字 + 四级底** | 与 Thylas 暖纸 token 同构，映射即可 |
| **五态指纹矩阵** | 零件墙本身就是验收工具——Thylas 视觉走查可仿此建"五态表" |
| **曲线连线 + 缩略图 + SelectionHUD** | 画布三件套；HUD 的"对象计数/快捷键清单"是诚实说明的范例 |
| **便签黄/柱状/圆环** | 今日页组件可借给 Overview/项目详情 Brief |

| 不搬 | 为什么 |
|---|---|
| 7 色全开的卡板彩虹 | Thylas 静谧基线只取淡 fill 轮换，饱和 solid 仅点睛（visual-refresh §4） |
| 8px/10px 小圆角 | Thylas 已定 18/24（T1）；保持自家圆角档 |
| 全套 AI 对话 rail 项 | 核心是 AI chat（用户已裁）——canvas 是 chat 的组件，不是并列系统 |

## 5. 与 00–04 的对应

- 00 §4 动画四型（Emergence/Expansion/Connection/Transformation）：RE 的 `ease-snap`+120–200ms 三档可作连续性基线。
- 00 §5 空间交互（Heptabase 式组织）：RE 的 Marquee/SnapGuide/Minimap/局部布局就是可执行清单。
- 04 CanvasChangeSet 的 op 词汇：与 C11–C15 的对象族一一对应（create/move/edge/…），审批 UI 可仿 HUD 面板。

*截图存 `HeptaBase RE/app/.chrome-shot/`（main/s01/s02/lab 四张 1440×900）。*
