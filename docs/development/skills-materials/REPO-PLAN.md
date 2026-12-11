# 技能目录接仓库（chord-ai-skills）— 方案

**Date:** 2026-11-24 · **Status:** [P] 方案（未实施）。目标：技能页官方目录**直接链接** `https://github.com/CHORD-ai-org/chord-ai-skills`，从仓库提取数据；用户可上传自己的。
**仓库事实**（已核）：`skills/<NN-category>/<skill-id>/SKILL.md` × 189；frontmatter 9 字段（`name/description/category/status/inputs/outputs/fails_when/verify/source`）+ 正文 4 段（`## Trigger/Steps/Hard rules/Verify`）；8 个分类目录（01-metacognition…08-specific）；status ∈ referenced/draft/ready/reused/blocked；官方构建脚本 `scripts/build_release_index.py` 产出 `releases/index.json`（{name, description, category, status, source}，跳过 blocked、name 唯一）。

## 1. 映射（仓库 → 技能页）

| 仓库 | 页面 | 说明 |
|---|---|---|
| 8 个 `NN-category` | 分类 chips | 现有示例分类（工程/研究…）**退役**，换真实 8 类 |
| `SKILL.md` frontmatter | 卡片 + 详情 | name/description/status/category；详情含 9 字段 |
| 正文 4 段 | 详情面板 | markdown 渲染（Trigger/Steps/Hard rules/Verify） |
| `source` 字段 | 卡片来源链接 | 指回仓库路径 / 上游出处（署名） |
| `status` | 徽章 | referenced/draft/ready/reused 彩色点+文字；**blocked = disabled+理由**（无假控件） |
| `releases/index.json` | 快照格式参照 | 提取口径与官方脚本一致（去引号、name 唯一、跳过 blocked） |

## 2. 数据通道（Q1，推荐 A+B）

| | 通道 | + | − |
|---|---|---|---|
| **A** | **构建期 vendored 快照**：`scripts/sync-skills-catalog.mjs` 拉仓库解析全部 SKILL.md → `src/data/skills-catalog.json`（入库） | 离线可用、e2e 确定、零运行时依赖 | 非实时 |
| **B** | **运行时同步**（P1）：页内"同步"按钮 → GitHub API 实时拉，ETag/缓存 | 真"直接链接" | 限流 60/h 无 token；离线需诚实降级 |
| C | 服务端代理+缓存 | 可控 | 加后端面，暂不必 |

**推荐 A 先行 + B 补充**：快照为基线（卡片区显示"目录快照 · YYYY-MM-DD"），同步后显示"已更新 · 显示远端"；离线→快照+一句原因。e2e 永远跑快照（不打网络）。

## 3. 用户上传（Q2）

| 动作 | 语义 | 实现 |
|---|---|---|
| 自创技能 | 现有"添加技能"（mine，本地 store） | 已落（P0-5） |
| **导入 SKILL.md** | 上传文件 → 解析 9 字段 → 进"我的技能" | 文件读取 + 同口径 frontmatter 解析 |
| **贡献到仓库** | 生成规范 SKILL.md 下载 + 跳 `CONTRIBUTING.md` | **诚实外链**，不做假提交/PR 自动化 |

## 4. 前置决策（推荐默认）

| # | 决策 | 推荐 |
|---|---|---|
| Q1 | 数据通道 | A+B（快照基线 + 运行时同步按钮） |
| Q2 | "上传"含义 | 导入 SKILL.md 为 mine + 贡献外链（不做站内提交） |
| Q3 | 官方技能可否关闭 | 可（现有开关），仅存本地 enabled 态，**不动仓库** |
| Q4 | blocked 技能 | 显示但 disabled + 理由（status 已含因），不隐藏 |
| Q5 | 示例目录（12 项 sample） | 退役，SEED 改为空 mine + 真目录 |

## 5. 执行单元

### P0 真目录上页
- **P0-1 同步脚本**：`scripts/sync-skills-catalog.mjs`——GitHub API（git/trees + contents raw）扫描 `skills/*/*/SKILL.md`，按官方口径解析 frontmatter，产 `src/data/skills-catalog.json`（含 fetchedAt、repo、commit sha）+ 8 分类表；失败显式报错不产半截数据。单测：frontmatter 解析（含去引号/缺字段/重复 name）。
- **P0-2 页面接目录**：分类 chips 换 8 类；卡片渲染真实 name/description/status 徽章/source 链接；搜索与分类过滤（现有）作用于官方目录 + mine；卡片数据加 `data-skill-card` 保留 e2e 钩子。**视觉按 §9 处方**（柔面/pill/计数行真实），过 §9 走查清单。
- **P0-3 详情面板**：点卡展开（inline，无 modal）：9 字段表 + 4 段正文 + source 外链；mine 技能走编辑/删除（现有）。

### P1 同步与上传
- **P1-1 运行时同步**：同步按钮 → fetch 目录（无 token，带 ETag）；状态三态（快照/已同步/离线-回退快照）；限流 403 → 一句原因。
- **P1-2 导入 SKILL.md**：上传 → 解析 → 进 mine；格式错 → 指出缺哪个字段（复用 P0-1 解析器）。
- **P1-3 贡献出口**："导出 SKILL.md"（按 9 字段+4 段生成下载）+ CONTRIBUTING 外链按钮。

### K
- `state/skills.ts` SEED 退役（示例目录删除或移注"sample，已被真目录取代"）；文字预算走查；lint 顺手清。

## 6. 硬关卡
tsc ✓ / vitest 全绿（含解析器单测）/ build ✓ / e2e 全绿（走 vendored 快照，零网络）/ lint 无新增 / 无假控件（同步/导入失败均有原话）/ 快照标注 fetchedAt + 来源署名。

## 7. 排序
P0-1（解析器+快照）→ P0-2（页面）→ P0-3（详情）→ K → P1-1 同步 → P1-2/3 上传与贡献。
最快路径：P0-1..3 后页面已是真目录真详情；P1 按需。

## 8. 风险与备注
- **解析口径**与 `build_release_index.py` 对齐（`---` 块、`k: v`、strip 引号；name 唯一性按脚本同规处理：重复→报错）。
- **目录结构漂移**：脚本按 `skills/*/*/SKILL.md` 扫描，不硬编码分类名；分类标签取目录 README 或目录名。
- **License**：仓库 MIT（站点页脚 GPL-3.0 有已知不一致，仓库声明"改前先开 issue"）——页面署名"来源 chord-ai-skills (MIT)"。
- e2e 不打网络（vendored）；运行时同步用 stub/断言三态。

## 9. 视觉优化（按创始人设计截图 + T1/T2 处方）

设计原稿（技能页截图）与视觉减负处方（`docs/design/visual-refresh.md`，T1+T2 已落 token/柔面）合并为本页视觉规格：

### 页面结构（按截图布局）
| 区 | 截图原样 | 落地要点 |
|---|---|---|
| 顶栏 | 左搜索胶囊「搜索技能」+ 右「添加技能」主按钮 | 搜索 pill（`--r-pill`），按钮唯一 primary，无其他常驻按钮 |
| 我的技能 | 空态："尚无我的技能 / 创建你自己的技能来自动化重复工作" + 添加技能 | 空态一行 + 一个动作（文字预算）；有技能时走柔面卡 |
| 官方技能 | 分类 chips 一行 + 计数行「189 个技能 · N 个已启用」+「全部禁用」 | chips pill 选中态；计数**真实**（仓库快照数）；**不出现"套餐锁定"**（Thylas 无计费，Q3/Q4 已定） |
| 卡片网格 | 名称 / 描述 / 右上开关 / 预览与更多 | 柔面卡（T2 处方）+ status 徽章 + source 署名角标 |

### 视觉处方（T1/T2 已落，本页直接用）
- **柔面代线**：卡片 `border transparent + --shadow-card`，hover/选中显边；禁满页描边。
- **圆角 18px**（`--r-md`）+ 输入/搜索 pill。
- **字阶**：名称 `--t-ui-strong`（14.5/23），描述 `--t-ui`，meta 用 `--t-meta`（12.5/18 sans）；mono 只给 name/id。
- **开关 = 全页唯一强调色**（截图即此设计）；status 徽章为语义 4 色系、必配文字。
- **淡色轮换就绪**：卡片可接 `--fill-1..6`（T6，6-hue 22%）——首版可不用，走查后定。
- **文字预算**：空态一行、解释进 tooltip、卡片零散文描述（详情面板承载）。

### 走查清单（P0-2 收口用）
1. 首屏常驻描边框 ≤ 2（视觉指标 1）。
2. 正文 ≥14px（指标 2）；mono 仅 name/数字。
3. 一页解释句 ≤1 行/区块（指标 4）。
4. 计数行数字与快照一致、无假"锁定"文案。
5. 三主题（warm/black/white）截图归档。
