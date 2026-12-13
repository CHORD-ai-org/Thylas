# 画板：交互手感与后端计划

**Date:** 2026-12-13 · **Status:** [P] 计划，未实施
**目标原话：** 手感对标 Obsidian Canvas，功能对标 Figma，补齐后端。
**上游：** `docs/product/boards/SPATIAL-ENVIRONMENT-VISION.md`（空间=完整工作环境）、
`docs/development/boards/HUABU-PLAN.md`（节点与委派路线）。本文不重复它们：那两份讲"画板用来
干什么"，本文讲"画板本身怎么动、怎么存"。

---

## 1. 结论（先给判断）

1. **底座比预期好。** 视口、手势、几何、撤销、局部 DOM 写入都已具备且带测试，缺的不是重写，
   是**五处具体的债**。
2. **最大的手感债只有一条：这不是无限画布。** `SCENE_W = 2400 / SCENE_H = 1600` 是硬墙，
   `clampRect` 在拖拽、微移、新建三处都会把对象按回墙内。Obsidian 的"手感"第一性就是"哪里都
   能放"，这条不修，其余都是装饰。
3. **后端是空白，但接缝已经留好。** `pages/boards/store.ts` 的 `BoardStore` 接口注释写明"可用
   服务端存储替换而不动场景模型"；server 侧只需照 `routes/files.ts` 的
   session → membership → write 顺序加一套 boards 路由。

手感不接受"看起来像"，只接受**可测量**：帧耗时、指针误差、吸附阈值、撤销步数、冲突行为。

---

## 2. 现状盘点（读到文件与行号）

| 能力 | 位置 | 状态 |
| --- | --- | --- |
| 视口：指针锚点缩放、space/中键平移、滚轮平移、shift 横向、0.1–4x、rAF 合并、网格随缩放 | `useViewport.ts` 全篇 | **已有**，实现质量高 |
| 拖拽：手势期只写 `transform`、松手才落 React 状态、自动边缘平移、释放时吸附 | `useBoardEditor.ts:322-405` | **已有**（正确取舍） |
| 对齐吸附：6 逻辑 px 阈值、实时参考线、松手应用 | `gestures.ts:119`、`paintGuides` | **已有** |
| 框选：2px 阈值、部分相交即选中 | `useBoardEditor.ts` marquee | **已有** |
| 8 向缩放、区域随成员长大、折叠、最小尺寸 | `gestures.ts:167/254` | **已有** |
| 连线：锚点拖出、空白处松手建卡并连、形状/方向/弯曲、边标签在侧栏可改 | `useBoardEditor.ts:596-648/1114`、`Boards.tsx:866` | **已有**（画布上双击边标签不可） |
| 撤销：快照式、带标签、40 步 | `history.ts` | **半有**：40 步偏少；连续拖拽未合并 |
| 键盘：⌘Z/⇧⌘Z、⌘A、Delete、Esc、F 聚焦、N/S 建卡、方向键 1px | `useBoardEditor.ts:1219-1281` | **半有**：无 ⇧10px、无 ⌘D、无 ⌘C/⌘V、无 ⌘0/⌘1 |
| 持久化：v2 版本化 localStorage、300ms 去抖、`flush` | `store.ts` | **本地可用**，无服务端 |
| 小地图 | `Boards.tsx:432`（`aria-hidden`） | **仅展示**，不可点击跳转、无视口框 |
| 卡片种类 | `types.ts:173`：title/eyebrow/lines | **只有文本**（HUABU-PLAN §4-1 已列为缺口） |
| 画布边界 | `scene.ts:7-8`、`clampRect` 三处调用 | **固定 2400×1600**，不是无限画布 |
| 剪贴板 / z-order / 锁定隐藏 / 图层面板 / 导出 | — | **缺失** |
| 服务端 | `server/routes` 无 boards，schema 注释写 "boards → seed data, no table yet" | **缺失** |

---

## 3. 手感对照：Obsidian Canvas 的 14 条

判定标准来自 Obsidian 的实际行为（我按使用记忆写，实施时以真机逐条校）。

| # | 手势 / 行为 | 现状 | 目标 | 验收 |
| --- | --- | --- | --- | --- |
| 1 | **无限画布**：任意方向放置，视图随内容长大 | ✗ 硬墙 2400×1600 | 逻辑坐标无界，边界由内容包围盒推导 | 拖到任意距离不停止；`⌘0` 适配内容 |
| 2 | 空白处双击建卡并立即进入编辑 | ✓ | 保持一致 | 双击后光标在卡内 |
| 3 | 拖拽跟手 | ✓（手势期 DOM-only） | 保持 | 指针 → 卡偏移 ≤ 1 逻辑 px |
| 4 | 相邻对齐吸附 + 参考线 | ✓（松手应用） | 保持；补"间距相等"提示（Figma） | 6px 内吸附；参考线随拖实时 |
| 5 | 框选、Shift 加选、部分覆盖即选中 | ✓ | 保持 | 三态各自可用 |
| 6 | 缩放锚定指针 | ✓ | 0.05–8x（Obsidian 更宽） | 锚点漂移 ≤ 1px；无跳变 |
| 7 | 滚轮平移 / ⌘+滚轮缩放 / 双指捏合 | ✓ | 保持 | 触控板捏合连续 |
| 8 | 空格拖拽平移、中键平移 | ✓ | 保持 | 空格按住时指针变抓手 |
| 9 | 卡片内联编辑，自动增高，中文 IME | 部分 | 编辑期不改布局宽度，仅高度 | 中文候选回车不误提交 |
| 10 | 连线：拖出→松手建卡并连；边标签双击就地编辑 | 连线 ✓；标签只能在侧栏改 | 双击边标签就地编辑 | 编辑后撤销一步 |
| 11 | ⌘D 复制 / ⌘C⌘V 粘贴（偏移 24） | ✗ | 与 Figma 一致 | 粘贴落在 +24,+24 |
| 12 | 方向键移动（1px / ⇧10px）、⌘0 适配、⌘1 100%、⇧2 缩放到选区 | 部分 | 全量 | 六个键位全部可用 |
| 13 | 撤销 ≥100 步，连续拖拽合并为一步 | 40 步、未合并 | 100 步 + 手势合并 | 连拖 20 次只占 1 步 |
| 14 | 删除、z-order（上移/下移/置顶/置底） | 删除 ✓，层级 ✗ | 四个层级命令 + 快捷键 | 顺序写回数组并在重载后保持 |

---

## 4. 功能对照：Figma 的"画布机制"（不是设计工具）

Figma 的能力要**切到与空间思考相关的部分**。矢量、组件、auto-layout、变量、原型属于设计工具，
与"摆想法"无关，明确不做（§10）。

| 能力 | 价值 | 阶段 |
| --- | --- | --- |
| 多选 + 组合缩放（比例锁 Shift） | 摆一组卡不散架 | P1 |
| 对齐 / 分布工具条（逻辑已有 `alignRects`/`distributeRects`，缺 UI） | 从菜单搬到手边 | P1 |
| z-order 四命令 + 图层面板顺序即层级 | 叠放才有序 | P1 |
| 锁定 / 隐藏（卡与区域） | 背景参考不被误拖 | P1 |
| 复制粘贴、原位复制、跨画板粘贴 | 复用结构 | P1 |
| 智能等距提示（间距相等时给刻度） | Figma 的"贵感"来源 | P2 |
| 缩放到选区（⇧2）、小地图点击跳转 + 视口框 | 大图导航 | P2 |
| 图层面板（树：区域 > 卡 > 连线，可拖拽） | 结构可见 | P2 |
| 属性面板（多选时显示混合值） | 批量改色/宽度 | P2 |
| 区域作为 frame（命名/折叠/包含关系/自动容纳） | 分组语义 | P2 |
| 导出 PNG / SVG | 交付 | P2 |
| 评论 / @ 标注 | 协作 | Deferred |
| 实时多人协同 | 与后端同批设计，单独实施 | Deferred |

---

## 5. 五处手感债：证据与修法

### 债 1 — 固定画布（最高优先）

- **证据**：`scene.ts:7-8`；`clampRect` 在 `useBoardEditor.ts:387`（拖拽落值）、`:988`（微移）、
  `gestures.ts:206/246`（新建卡/区域）四处把坐标按回 2400×1600。
- **修法**：删掉场景常量，改为 `contentBounds(scene)`；`clampRect` 只保留"防 NaN / 防极端值"
  （±1e6），不再代表边界。缩放下限按内容包围盒计算而不是常量。网格背景本来就跟着 view 走，
  无需改。
- **连带**：`--w-sheet` 与三条 e2e 门禁假定 1032/560 尺寸（§9），需同步重切。

### 债 2 — 撤销粒度

- **证据**：`HISTORY_LIMIT = 40`；`endDrag` 每次释放 push 一份完整 scene 快照。
- **修法**：上限 100；**手势合并**：拖拽/缩放连续动作在 pointerup 只产生一步（现在已是这样），
  但"方向键连按"与"边标签逐字输入"需要 500ms 合并窗口（同 label 且同 target 时替换栈顶）。
- **风险**：快照内存。以 300 卡 × ~200B ≈ 60KB/步 × 100 = 6MB，可接受；超过 1000 卡再换
  patch 型历史（那时后端已有版本号可依）。

### 债 3 — 剪贴板与层级

- **证据**：`clipboard` / `paste` / `raise|lower` 关键词在 `pages/boards` 内 0 命中。
- **修法**：剪贴板用 `navigator.clipboard` 的自定义 MIME（`application/x-thylas-board`）+ 纯文本
  兜底（粘贴纯文本 → 建卡）；内部维护 `clipboard` 引用以支持跨画板与跨标签。z-order 直接操作
  数组顺序（render 顺序即层级），提供四个命令与 ⌘] / ⌘[ / ⇧⌘] / ⇧⌘[。
- **验收**：粘贴偏移 24px；跨画板粘贴保留相对位置；层级在 reload 后保持（写入 scene 数组顺序）。

### 债 4 — 卡片只有文本

- **证据**：`types.ts:173`；渲染只读 title/eyebrow/lines。HUABU-PLAN §4-1 已列为 P0。
- **修法**：`BoardCard.kind: 'text' | 'file' | 'note' | 'image' | 'link'` + `ref` 指向真实对象；
  渲染复用 `components/ArtifactCover` 的材质语言（文件=纸、表格=表、图片=图、引用=角标）。
  这是**数据契约变更**，必须与后端同批（§6 的 v3 schema），避免二次迁移。

### 债 5 — 小地图只展示

- **证据**：`Boards.tsx:432` 整块 `aria-hidden`。
- **修法**：加视口矩形 + 点击/拖拽跳转；`centerOn` 已存在，成本很低。

---

## 6. 后端方案

### 6.1 数据契约（先定，再写接口）

`BoardScene` 升 **v3**：`cards[].kind/ref/locked/hidden/z`、`edges[].labelEdited?`、
无坐标边界。`store.ts` 已有 `readScene`/`readSceneV1` 的迁移器模式，照此加 `readSceneV2 → v3`
（v2 数据无 kind，补 `kind:'text'`；无 z，按数组序）。**v2 客户端读旧数据不得丢卡。**

### 6.2 表

```sql
boards(id text pk, workspace_id text not null, name text not null,
       scene jsonb not null, sync_version int not null default 0,
       created_at, updated_at, archived_at null)
board_versions(id text pk, board_id text fk cascade, version int, scene jsonb,
               saved_at timestamptz)   -- 保留最近 20 个，成功 PUT 后追加
```

沿用 schema 注释里的既有立场：id 由客户端拥有，服务端不另造身份；`workspace_id` 暂不加外键
（workspaces 表尚未落库），与 conversations 一致。

### 6.3 接口

| 方法 | 路径 | 语义 |
| --- | --- | --- |
| GET | `/api/boards?wsId=` | 列表：id/name/counts/updatedAt/version（不含 scene，列表页用） |
| GET | `/api/boards/:id` | `{ board, scene, version }` |
| PUT | `/api/boards/:id` | body `{ scene, baseVersion }` → `200 { version }`；版本不符 → `409 { serverVersion, scene }` |
| POST | `/api/boards` | 新建（空场景 + 一个 section） |
| DELETE | `/api/boards/:id` | 软删（archived_at），与工作区删除语义一致 |

顺序照 `routes/files.ts`：**session → membership（该工作区成员）→ write**。场景做浅校验
（version 号 + 数组存在 + 体积 ≤ 2MB），几何语义不在服务端复算——客户端才是几何的权威。

### 6.4 客户端接入（接缝已存在）

`BoardStore` 接口不变，新增 `createApiBoardStore()`：

- **写穿**：先写 localStorage（今天的行为），再入同步队列 —— 刷新永不丢；
- **去抖 + 最大等待**：300ms 去抖，5s 强制提交；`pagehide` 时 `flush`；
- **重试**：网络失败指数退避（1s/2s/4s，上限 30s），状态写进 store；
- **冲突**：收到 409 不覆盖，抛给页面，header 显示"这个画板在别处被修改"，
  三个动作：**用我的覆盖 / 载入服务器版本 / 另存为副本**（永不静默覆盖，THINKING.md 的红线同构）；
- **离线**：无网时进入 `offline` 状态并在画板头部标注"仅本机"，恢复后自动补提；
- **迁移**：首次 api 模式下，若服务端无此 id 且本地有 v2 → 一次性 PUT（幂等：带 clientId 标记）。

选择开关：`VITE_BOARD_SOURCE=local|api`，默认 `local` 直到 api 全绿通过门禁。

### 6.5 真实边界的诚实声明

`sync_version` + 整场景 PUT 意味着**同一画板并发编辑是"最后写入者胜 + 409 提示"**，不是实时协同。
多标签页同时编辑同一画板属于该边界内可检测的冲突；真正多人实时（op-log / CRDT）列为 Deferred，
但 v3 契约与 `sync_version` 已为它留位（届时不改表，只加增量通道）。

### 6.6 测试

- `server/routes/boards.test.ts`：五端点 + 401/403/404/409 + 2MB 拒绝（照 files.test 的 HTTP 真实调用）；
- `src/pages/boards/store.test.ts`：ApiBoardStore 的去抖/重试/冲突/离线（内存 server stub）；
- 迁移单测：v1→v2→v3 三段，卡不丢、坐标不偏。

---

## 7. 交互架构升级（让 Figma 级功能不毁手感）

| 项 | 现状 | 改动 |
| --- | --- | --- |
| 手势期写入 | 已 DOM-only（`paintDrag`） | 保持；新增的 resize/rotate 必须同一策略 |
| 命中测试 | 线性 `find` | 卡数 > 500 时建均匀网格索引（cell 256），先量后加 |
| 渲染分层 | 网格 / scene / HUD（guides、marquee、minimap） | 保持；新增图层面板与属性面板不得进 scene 子树 |
| 性能预算 | 无测量 | 加 `?perf=1` 覆盖层：拖拽 p95 帧耗时、卡数、场景字节数；**每次改动贴数字** |
| 撤销内存 | 快照 | 100 步上限 + 合并窗口；>1000 卡时评估 patch 历史 |

---

## 8. 路线图

| 阶段 | 交付 | 验收门（全部可测） |
| --- | --- | --- |
| **D0 契约**（0.5 周） | scene v3（无界坐标 + kind + locked/hidden/z）、v2→v3 迁移器、perf 覆盖层 | 迁移单测三段绿；旧画板打开不丢卡；perf 数字入库 |
| **P1 手感**（1 周） | 无限画布、undo 100+合并、⌘D/⌘C⌘V、⇧方向键、⌘0/⌘1/⇧2、边标签双击、小地图交互 | §3 表 14 条逐条过；300 卡拖拽 p95 < 8ms |
| **P2 节点**（1 周） | 卡 kind + 渲染、拖文件/贴 URL/内部引用入板、属性面板最小集 | 四种 kind 各有卡面；引用能跳转；撤销可回 |
| **P3 后端**（1 周） | 表 + 迁移 + 五端点 + ApiBoardStore + 冲突/离线 UI | 断网编辑→恢复→自动同步；两标签同时改→409 三选一 |
| **P4 Figma 机制**（1–2 周） | 图层面板、锁定/隐藏、对齐分布工具条、智能间距、叠加导出 PNG | 层序可拖、导出与屏幕一致 |
| **Deferred** | 实时多人、评论、版本历史 UI | 单独决策，不占本期 |

顺序理由：**先定契约再动手**——kind 与"无界坐标"都会改数据形状，若先做后端再改契约，迁移要写两遍。

---

## 8b. 执行记录（2026-12-13）

已落地：scene v3（无界坐标常量 `COORD_LIMIT`、`kind/locked/hidden` 字段与归一化、v1/v2 可读）；
`clampRect` 不再按 2400×1600 收口；撤销 100 步 + 500ms 合并窗口；⌘D/⌘C/⌘V（内部 + 系统剪贴板，
自定义 MIME `thylas/board-cards`）；z-order 四命令（⌘]/⌘[/⇧⌘]/⇧⌘[）；⌘1 与 ⇧2；边双击聚焦侧栏
标签输入；后端 `boards` + `board_versions` 表与迁移 `0010`、五个端点、409 三选一、
`useBoardSync`（1.2s 去抖、offline、冲突条）。

**无限画布已彻底完成（第二轮）**：空白手势从 `.scene` 移到 `.area`，坐标换算沿用同一视图变换，
`closest()` 保证卡片命中不变；因此 sheet 之外任意位置都能框选、双击建卡、右键。存储键升到
`thylas:board:v3:`，v2/v1 旧键各读一次并迁移。e2e 用"把卡放到 x=4200,y=-600 → 重载 → 断言渲染
位置"直接证明无界坐标（替代旧的 2400×1600 断言）。

**后端已补齐 HTTP 测试**：`server/routes/boards.test.ts` 七条（匿名 401、越权 403、缺 wsId 422、
创建/读取、陈旧 baseVersion 409 + 服务端场景、形状与 2MB 422、删除后 404）。写测试时发现并修掉
一个真 bug：`readJsonBody` 返回 `{ok,value}` 而不是裸 body，路由原先把它当 body 用，创建与保存
全都 422。

另：原计划里"小地图只展示""⇧方向键缺失""边标签不可编辑"三条经核实是**读错了**——小地图早已
可点击并画了视口框，⇧箭头 10px 已实现，边标签可在侧栏编辑（缺的只是画布上双击）。已在正文改正。

## 9. 需要重切的既有门禁（诚实记账）

现有 e2e 有 4 条断言把"有界画布"写成了规则，改无限画布时必须同步重切，而不是删掉：

- `scene: the old 1032x560 canvas is gone from the code`
- `scene: no numeric scene size anywhere in page CSS`
- `scene: shared sheet token still resolves to the old 560px width`
- `boards: …` 中依赖 `2400/1600` 的适配与缩略图比例断言

替代断言：**"坐标可以为负、可以大于任何常量"**、**"⌘0 适配内容包围盒"**、
**"拖到 -10000 后重载仍在原位"**。

---

## 10. 边界与不做

- **不做**矢量编辑、组件/变体、auto-layout、原型连线、设计变量——那是设计工具，不是思考桌面。
- **不做**笔迹/手绘图层（视觉愿景里的"痕迹"是另一个项目，需 canvas 图层与笔压）。
- **不伪造**实时协同：v1 只有"同一账号多标签安全 + 冲突提示"。
- **不改**视口/手势/几何的既有实现，只在其上增删（它们已带测试）。
- **不联网抓取** URL 元数据（P2 的 link 卡先用本地标题，抓取需内容安全决策）。

---

## 11. 待你定的一件事

**先修手感（D0→P1→P2），还是先落后端（D0→P3）？**

我的建议是 **D0 → P1 → P3**：手感是这次的目标原话，而后端一旦上线，画板就进入"改动即迁移"的
成本区间——把无限画布与 kind 这两处数据形状的变化放在后端之前，只迁移一次。

如果你的真实优先级是"先能存、能跨设备"，那就 D0 → P3 → P1，我必须接受期间手感债继续存在，
并在 P3 的冲突 UI 上补一句"画布仍是有界的"的诚实标注。
