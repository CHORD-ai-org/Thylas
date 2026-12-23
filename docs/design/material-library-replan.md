# Material 页面重规划 — 资料库

**Date:** 2026-12-15
**Status:** [P] 规划。未改源码。
**视觉依据：** `C:/Users/chkev/.workbuddy/clipboard-images/clipboard-2026-12-15T12-38-22-113Z-7210d951.jpg`
**落地页面：** `/w/:wsId/files`，仍由 `src/pages/Files.tsx` 承载。

---

## 1. 截图里的事实

| 区域 | 截图原样 | 落地要求 |
| --- | --- | --- |
| 标题 | 左上「资料库」 | 页面标题改为「资料库」，不再用面包屑当标题 |
| 工具栏 | 筛选 · 网格 · 列表 · 搜索资料库 · 新建⌄ · 参数 | 一行放完；所有控件真生效，未接线则 disabled + 理由 |
| 筛选行 | 推荐 / 收藏 / 文件夹 / 图像 / 全部 | 五个 chip；推荐默认选中 |
| 网格 | 1080 宽约 5 列；卡片近正方形；间距约 12px；圆角约 12px | 全宽网格；卡片 `aspect-ratio: 1`；不加卡下文字 |
| 文档卡 | 文件名在左上；中间大号类型图标 | 名字内置；类型图标居中 |
| 图片卡 | 图像铺满卡片 | PNG 显示真实缩略图；无图时显示类型面 |

截图没有左侧文件夹树，没有右侧详情面板，也没有常驻提示句。当前页面三样都有。

---

## 2. 当前代码事实

| 事实 | 证据 |
| --- | --- |
| 页面走 `WorkspaceLayout`，带右侧 panel | `src/pages/Files.tsx:219` |
| 顶部是工作区面包屑 + 操作区 + 本地上传提示 | `src/pages/Files.tsx:225,298` |
| 左侧文件夹树常驻 208px | `src/pages/files.module.css:42` |
| 网格最小列宽 208px、间距 16px | `src/pages/files.module.css:509-512` |
| 文件名和 meta 在卡片下方 | `src/pages/Files.tsx:390-398` |
| 上传已本地优先，字节在 IndexedDB | `src/state/uploads.ts`、`src/services/files/localDb.ts` |
| 收藏只服务笔记 | `src/state/bookmarks.ts` |
| 文件夹只有 mock，无写入 | `src/data/mock.ts` `FOLDERS` |
| 类型预览只有 pdf/csv/md | `src/data/types.ts` `FilePreview` |

截图水准的差距不在数据层，在页面结构和卡片语言。

---

## 3. 决策状态

| 状态 | 决策 |
| --- | --- |
| **Confirmed direction** | 按创始人截图：深色资料库、顶部工具栏、五个 chip、方形卡片网格 |
| **Proposed design** | 保留 `/w/:wsId/files` 路由；资料库按工作区隔离；详情页保留独立路由 |
| **Proposed design** | 索引页删掉文件夹树和详情 panel；卡片单击进入详情 |
| **Proposed design** | 推荐排序 = 本地上传按时间倒序在前，其余保持种子顺序 |
| **Open question** | 推荐是否要接真实使用频率？当前没有使用事件，先不接 |
| **Deferred capability** | 新建文件夹、拖拽上传、多选、重命名、删除、服务端同步、WAM |

---

## 4. 页面规格

### 4.1 结构

```text
资料库                         筛  ▦  ☰  搜索资料库  新建⌄  参数
推荐  收藏  文件夹  图像  全部

[方形卡] [方形卡] [方形卡] [方形卡] [方形卡]
[方形卡] [方形卡] [方形卡] [方形卡] [方形卡]
```

- 1080 内容宽：5 列。
- 卡片间距：12px。
- 页面左右留白：16px。
- 顶部工具栏高：48px。
- 筛选行高：40px。
- 网格用 `repeat(auto-fill, minmax(180px, 1fr))`；不写死列数。
- 卡片圆角：12px。深底用 `--bg-surface`，不用常驻描边。
- 选中：2px accent 内环。hover：表面升一级，不位移。

### 4.2 卡片

- 正方形，`aspect-ratio: 1`。
- 文件名放卡片内左上，12px，超出省略。
- 中间类型图标 32px：PDF 红、TXT/MD 蓝、PNG 用真实图像。
- 卡片下方不加 size / updated / source。
- 图像卡铺满；无预览的 parquet/json 显示类型面。
- 上传卡来源写 `uploaded · this browser`；该信息放详情页，不占卡片。

### 4.3 工具栏

| 控件 | 行为 |
| --- | --- |
| 筛选 | 打开 kind + source 过滤面板；不常驻占位 |
| 网格 / 列表 | 真切换；状态写 `thylas:library-view:v1` |
| 搜索资料库 | 即时过滤 name + folder name |
| 新建 | 主区点开文件选择；⌄ 打开菜单 |
| 菜单：上传文件 | 真上传，走现有本地 store |
| 菜单：新建文件夹 | disabled，title「文件夹写入未接线」 |
| 参数 | 卡片大小 3 档 + 是否显示文件名；写本地 view envelope |

### 4.4 五个 chip

| chip | 行为 |
| --- | --- |
| 推荐 | 本地上传在前，按时间倒序；其余保持种子顺序 |
| 收藏 | 只显示已加星文件；空时写「还没有收藏的文件」 |
| 文件夹 | 打开文件夹过滤菜单，按 `FOLDERS` 和文件的 `folderId` 过滤 |
| 图像 | 只显示 `kind === 'png'` |
| 全部 | 当前工作区全部文件，含本地上传 |

chip 状态写 URL query：`?filter=recommended&folder=<id>&view=grid`。刷新后保持。

### 4.5 交互

- 单击卡片：进 `/w/:wsId/files/:fileId`。
- 方向键：在卡片间移动焦点；Enter 打开。
- 详情页加「收藏 / 取消收藏」按钮；星标状态进 `thylas:file-favorites:v1`。
- 列表视图保留表格键盘操作；列改为 name / kind / size / updated / folder / source。
- 搜索无结果：写「没有匹配的文件」，提示换词或切「全部」。
- 图像筛选为空：写「还没有图片」，动作只有「上传文件」。

---

## 5. 实现单元

| 单元 | 文件 | 内容 |
| --- | --- | --- |
| P0-1 | `src/pages/Files.tsx`、`files.module.css` | 去树、去 panel、去提示句；改标题和工具栏；全宽布局 |
| P0-2 | `src/pages/files/FileCover.tsx`（新增） | 方形封面、类型面、真实图像、选中态 |
| P0-3 | `src/data/types.ts`、`PreviewPane.tsx` | `FilePreview` 加 png；图片预览渲染 `<img>` |
| P0-4 | `src/state/fileFavorites.ts`（新增） | 文件收藏 envelope；收藏列表供 chip 使用 |
| P0-5 | `Files.tsx` | 五个 chip、搜索、筛选面板、新建菜单、参数菜单 |
| P0-6 | `scripts/ui-checks.mjs` | 替换旧按钮断言；补截图水准布局断言 |
| K | `docs/README.md`、`THINKING.md` | 索引与本轮记录同步 |

P0 不动后端、不动 schema、不动 `/api/files`。

---

## 6. 验收

- 1080 宽、深色主题下截图对比：5 列、方形卡、12px 间距、无树、无右 panel、无卡下文字。
- warm / white 主题各截一张：结构和文字不塌。
- 点「上传文件」选 PNG：卡面显示该图；刷新后仍在。
- 点「收藏」chip：只有加星文件；空态有原话。
- 点「图像」chip：只有 png；空态有上传动作。
- 搜索「eval」：只剩匹配项；清空恢复。
- 网格 / 列表切换可刷新保持。
- `npm run check`、`npm test`、`npm run e2e` 全绿。
- 所有可见按钮真生效，或 disabled + 理由。

---

## 7. 不做

- 服务端上传与跨浏览器同步。
- 文件夹写入、拖拽上传。
- 多选、批量删除、重命名。
- Agent 读写资料库。
- 新增设计系统或全局 token 改写。
