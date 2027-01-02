# Thylas Artifact System MVP — 独立执行计划与验收手册（Wave A1 → A5）

**Date:** 2027-01-02  
**Status:** ⬜ Ready to Execute（按波次逐关验收，每波可独立提交）  
**Architecture Spec:** [07-artifact-system-spec.md](07-artifact-system-spec.md) · [06-artifact-taxonomy.md](06-artifact-taxonomy.md)  
**Foundation Dependencies:** Line 1 最小内核（✅ W1–W4 已交付，82/82 全绿）· [New Era Hub](../README.md)

---

## 0. 总进度看板与执行红线

### 执行看板

| 波次 | 范围 | 预计工时 | 自动化过关门禁 | 状态 |
| --- | --- | --- | --- | --- |
| **Wave A1** | 共享契约、四维 Taxonomy、引文校验与查重纯函数 | ~35 min | `artifacts.test.ts` + `tsc` + `eslint` 全绿 | ⬜ 待启动 |
| **Wave A2** | 3 个 Line 1 Artifact 组件 + `agg.artifact-pipeline` | ~1.5 h | **3×8 条 Conformance** + 假引文拦截 + Saga 回滚全绿 | ⬜ 待启动 |
| **Wave A3** | `/api/artifacts` 服务端路由 + 本地原子持久化 | ~1 h | 真实 HTTP 路由（`401/403/400/409`）+ 冷重启不丢数据 | ⬜ 待启动 |
| **Wave A4** | 前端双模状态 + 升级 `ExtractPanel` 与 Artifacts 治理面 | ~1.5 h | `check / lint / test / build` + 3 主题实机视觉验收 | ⬜ 待启动 |
| **Wave A5** | Purpose 权重 + Chat `@artifact` 复用 + `stale` 新鲜度巡检 | ~1 h | 端到端闭环集成测试 + 全仓 `build` 通过 | ⬜ 待启动 |

### MVP 严格不做红线（防止范围膨胀）
- ❌ 不做 USOS 可视化表单构建器（仅在契约里保留 `specRef` 字段）；
- ❌ 不做 `Executable` 真实沙盒/Compute 代码执行；
- ❌ 不做每轮对话结束后台静默自动跑 LLM 提取（MVP 必须显式触发）；
- ❌ 不做 Postgres Drizzle 迁移（沿用 Line 1 `createFileStateStore` 本地原子 JSON 落盘 `<dataDir>/artifacts/`）；
- ❌ 不做 Quemira WebGL 3D 星空渲染（MVP 先落标准 `relations[]` 有向边数据与详情页可点击跳转）。

---

## Wave A1 · 共享契约、Taxonomy 与核心纯函数（~35 min）

**目标**：建立零外部依赖的前后端唯一共享契约（遵循 `D-006` 规则：`src/lib/` 仅允许导入同级纯模块如 `./hash.ts`、`./component.ts`），先把分类、引文校验与查重算法做成确定性纯函数。

### 文件变更清单
| 动作 | 文件路径 | 具体实现内容 |
| --- | --- | --- |
| 新建 | `src/lib/artifacts.ts` | 1. 导出四维 Taxonomy 常量与类型（`ARTIFACT_CATEGORIES` 8 类、`ARTIFACT_FACETS` 6 分面、`ArtifactOrigin`、`EpistemicPosture`、`ArtifactLifecycleStatus`、`ARTIFACT_RELATION_TYPES` 8 边）；<br>2. 导出 `EvidenceSpan`、`OverlapAssessment`、`ArtifactCandidate`、`GovernanceMetadata`、`ArtifactVersionRecord`、`ArtifactRelationEdge`、`CanonicalArtifact`；<br>3. `legacyKindToClassification(kind, source)`：把旧原型单选 `kind`（含 `external`）无损映射到四维 `ArtifactClassification`；<br>4. `verifyEvidenceSpan(sourceBody, verbatimSpan)`：支持空白/换行归一化的确定性逐字节存在性校验；<br>5. `computeCandidateFingerprint(name, primaryCategory, body)`：幂等去重指纹（基于 `hashOf`）；<br>6. `assessCandidateOverlap(candidate, existingArtifacts)`：规范化标题 + 类别 + Trigram/Token Jaccard 判定 `new / enhance / duplicate`；<br>7. HTTP Wire Contract：`ARTIFACTS_API_PATH = '/api/artifacts'` 及请求/响应体类型与校验函数 |
| 新建 | `src/lib/artifacts.test.ts` | 单元测试覆盖：旧 `external` 迁移映射、合法/伪造 `verbatimSpan` 核验、指纹稳定性、完全重合→`duplicate`、同主题增量→`enhance`、全新→`new`、Wire 校验器正反例 |

### 执行清单
- [ ] 实现 `src/lib/artifacts.ts`（确保零 DOM / Node / `../` 导入，严守 ESLint `lib/` 分层规则）。
- [ ] 实现 `src/lib/artifacts.test.ts`（覆盖上述全部纯函数边界）。
- [ ] 运行门禁命令验证全绿。

### 过关门禁命令
```powershell
npx tsc --noEmit; if ($LASTEXITCODE -eq 0) { npx eslint src/lib/artifacts.ts src/lib/artifacts.test.ts }; if ($LASTEXITCODE -eq 0) { npx vitest run src/lib/artifacts.test.ts }
```

---

## Wave A2 · 3 个 Line 1 Artifact 组件 + `agg.artifact-pipeline`（~1.5 h）

**目标**：把 Artifact 的“提取、暂存审定、权威存储、原子提交”四个职责彻底落进 Line 1（`Component` + `Bus` + `Aggregate`），全部通过 `runComponentConformanceSuite` 的 8 条不变量红线。

### 文件变更清单
| 动作 | 文件路径 | 具体实现内容 |
| --- | --- | --- |
| 新建 | `server/components/core/artifactStore.ts` | `core.artifact-store`（Stateful · `strong` revision · Projectable）：<br>• 命令：`artifact.get`、`artifact.query`、`artifact.check_staleness`、`artifact.commit_new`、`artifact.apply_version`、`artifact.transition_status`、`artifact.link_relation`、`artifact.unlink_relation`、`artifact.rollback`；<br>• 铁律：状态变更不涨 `currentVersion`；内容变更必追加不可变 `versions[vN+1]`；`rollback` 生成前向 `vN+1`；`snapshot.data` 仅放纯净业务集合确保回滚 `contentHash` 一致；全部写命令返回 `InverseHandle` + `expectedRevision` 乐观锁 |
| 新建 | `server/components/core/artifactInbox.ts` | `core.artifact-inbox`（Stateful · `strong` revision · Projectable）：<br>• 命令：`inbox.list_candidates`、`inbox.stage_candidates`（按 `contentFingerprint` 幂等去重）、`inbox.check_overlap`（对接 store 快照产出 `new/enhance/duplicate/contradicts`）、`inbox.review_candidate`、`inbox.mark_committed`、`inbox.reopen_candidate`、`inbox.dismiss_candidate`；<br>• 发射事件：`artifact_inbox.candidates_staged`、`artifact_inbox.candidate_reviewed`、`artifact_inbox.contradiction_flagged` |
| 新建 | `server/components/core/artifactExtractor.ts` | `core.artifact-extractor`（Stateless · 物理零写权）：<br>• 命令：`extractor.extract_candidates`（接收 `sources[]` 含 `componentId/revision/contentHash/body` + 可选 `purposeSummary` + 可选现有 `acceptedSummaries[]`）、`extractor.verify_evidence`；<br>• 双轨实现：注入 `llmExtractor?` 时走模型语义提取（支持标出 `contradicts`）；未配置或失败时诚实降级为增强确定性规则轨（抽取定义句/结构块/代码块/指标表/决策句），结果强标注 `extractorMode: 'llm' | 'deterministic'`；<br>• 所有输出强制经 `verifyEvidenceSpan` 逐字节过筛，假引文标 `verified: false` 且降级为 `inferred_claim` |
| 新建 | `server/aggregates/templates/artifactPipeline.ts` | `agg.artifact-pipeline` 模板：<br>• 槽位：`extractor`（required · owned）、`inbox`（required · owned）、`store`（required · owned）、`purposeRef`（optional · referenced）；<br>• 门面：`artifact_pipeline.commit_candidate`（`shared · compensatable · keyed · free`，`rollbackOnFailure: true`）：写入 `store` → 建 `derived_from / contradicts / supersedes` 边 → 标记 `inbox` 已提交；任一步失败按逆序 `bus.undo` 补偿 |
| 新建 | `server/components/core/artifacts.test.ts` | 1. 3 个组件全部接入 `runComponentConformanceSuite`（**3×8 = 24 条 Conformance 测试**）；<br>2. 专项测试：状态跃迁不涨内容版本、前向回滚恢复精确内容、假引文 `verbatimSpan` 被拦截、`CONTRADICTS` 冲突被高亮、Facade 原子提交成功及第 2 步失败触发 Saga 逆序回滚 |

### 执行清单
- [ ] 实现 `artifactStore.ts`（含全部 9 条命令、版本/状态分离、前向回滚与 `check_staleness`）。
- [ ] 实现 `artifactInbox.ts`（指纹去重、审核与 `InverseHandle`）。
- [ ] 实现 `artifactExtractor.ts`（确定性增强轨 + 可注入 LLM 轨 + 强制引文核验）。
- [ ] 实现 `artifactPipeline.ts`（注册期保守效应校验通过 + 原子提交门面）。
- [ ] 编写并跑绿 `server/components/core/artifacts.test.ts`。

### 过关门禁命令
```powershell
npx tsc --noEmit; if ($LASTEXITCODE -eq 0) { npx eslint server/components/core/artifactStore.ts server/components/core/artifactInbox.ts server/components/core/artifactExtractor.ts server/aggregates/templates/artifactPipeline.ts server/components/core/artifacts.test.ts }; if ($LASTEXITCODE -eq 0) { npx vitest run server/components/core/artifacts.test.ts }
```

---

## Wave A3 · 服务端 HTTP API 与本地原子磁盘持久化（~1 h）

**目标**：把 Wave A2 的 Line 1 组件与集合体挂接到真实 HTTP 路由与 `createFileStateStore` 原子磁盘存储上，彻底结束 `localStorage` 假持久化时代。

### 文件变更清单
| 动作 | 文件路径 | 具体实现内容 |
| --- | --- | --- |
| 新建 | `server/routes/artifacts.ts` | 1. 严格执行 B1 鉴权顺序：`session` 校验（401）→ `session.workspaceIds.includes(workspaceId)`（403）→ `isSafeSegment(workspaceId / id)`（400 防路径穿越）；<br>2. 内部按 `workspaceId` 懒实例化 `ComponentRegistry + ThylasBus + AggregateManager`（底层用 `createFileStateStore(join(config.dataDir, 'artifacts'))`）；<br>3. 接通 `server/ai/` 运行时配置：若已配置可用 AI Provider，自动为 `artifactExtractor` 注入 LLM 结构化提取回调（严格 JSON 输出 + 超时降级）；未配置则诚实走确定性轨；<br>4. REST 端点清单：<br>   • `GET /api/artifacts?workspaceId=&status=&category=`<br>   • `POST /api/artifacts`（人工直接创建）<br>   • `GET /api/artifacts/:id?workspaceId=`<br>   • `POST /api/artifacts/:id/versions`（带 `expectedRevision`，过期返 `409`）<br>   • `POST /api/artifacts/:id/status`（状态跃迁）<br>   • `POST /api/artifacts/:id/rollback`（前向回滚）<br>   • `POST /api/artifacts/:id/relations` & `DELETE /api/artifacts/:id/relations/:relationId`<br>   • `POST /api/artifacts/extract`（接收显式源列表 + 可选 `purposeSummary` → 提取 → 逐字节核验 → 查重/冲突 → 暂存入 `inbox`）<br>   • `GET /api/artifacts/inbox?workspaceId=`<br>   • `PATCH /api/artifacts/inbox/:candidateId`（编辑名称/分类/正文/审核状态）<br>   • `POST /api/artifacts/inbox/commit`（批量通过 `agg.artifact-pipeline` 原子化提交已接受候选） |
| 修改 | `server/router.ts` | 导入 `ARTIFACTS_API_PATH` 与 `createArtifactsRouter`，挂载路由 |
| 新建 | `server/routes/artifacts.test.ts` | 真实 HTTP 模拟测试（临时目录）：<br>1. `401` 未登录、`403` 跨工作区、`400` 路径穿越拦截、`409` 乐观并发冲突；<br>2. 提取（含离线确定性轨与 Mock LLM 轨）→ 审核编辑 → 原子提交 → 新版本 → 前向回滚；<br>3. **冷重启验证**：销毁内存 router 实例，指向同一 `tempDir` 重建 router，`GET /api/artifacts` 与版本历史 100% 完整读回 |

### 执行清单
- [ ] 实现 `server/routes/artifacts.ts` 并挂载到 `server/router.ts`。
- [ ] 编写并跑绿 `server/routes/artifacts.test.ts`（含冷重启持久化验证）。

### 过关门禁命令
```powershell
npx tsc --noEmit; if ($LASTEXITCODE -eq 0) { npx eslint server/routes/artifacts.ts server/routes/artifacts.test.ts server/router.ts }; if ($LASTEXITCODE -eq 0) { npx vitest run server/routes/artifacts.test.ts }
```

---

## Wave A4 · 前端双模状态 + 升级 `ExtractPanel` 与 Artifacts 治理面（~1.5 h）

**目标**：打通真实浏览器体验——从对话或文档页显式提取、可视化核对证据与冲突、提交落盘，并在 Artifacts 页面看到完整的四维分类、七维度治理头、关系边与版本回滚。

### 文件变更清单
| 动作 | 文件路径 | 具体实现内容 |
| --- | --- | --- |
| 新建 | `src/services/artifacts/client.ts` | 类型安全的 `/api/artifacts` HTTP 客户端（带错误归一化与 `409` 冲突透传） |
| 修改 | `src/state/artifacts.ts` | 升级为 `local \| api` 双模存储（对齐 `user.ts` / `chat.ts` 模式）；保持现有外部导入签名兼容；为每条资产透出 `classification`、`governance`、`relations` 与 `rollbackArtifact()` |
| 修改 | `src/state/artifactCandidates.ts` | 升级为 `local \| api` 双模；接入 `/api/artifacts/extract`、`/api/artifacts/inbox` 与 `/api/artifacts/inbox/commit` |
| 修改 | `src/pages/chat/ExtractPanel.tsx`（及对应 CSS） | 1. **多源显式选择**：支持同时勾选 **当前 Thread 对话消息** + **Workspace Notes** + **Workspace Files**（标出各源版本/来源，绝不自动读取未勾选项）；<br>2. **诚实标注模式**：显示 `LLM semantic extraction` 或 `Deterministic fallback (no model key)`；<br>3. **高信噪比候选卡片**：展示主/辅语义类别徽标、`NEW / ENHANCE / DUPLICATE / CONTRADICTS` 关系徽章（`CONTRADICTS` 用醒目警告色标出目标冲突资产）、原文证据片段与 `✓ Verified` / `⚠ Unverified span` 状态、`explicit` vs `inferred` 标签；<br>4. 支持批量“接受全部已核验项”、内联修改名称/主类别/正文、驳回留原因后一键原子提交 |
| 修改 | Artifacts 列表与详情页面（`src/pages/Artifacts*`） | 1. 列表支持按 **8 个语义主类别** + **生命态** 筛选；<br>2. 详情页顶部增加克制的 **七维度治理摘要卡**（`status · vN · authored by / applied by / authority · provenance · scope · currency/stale`）；<br>3. 详情页补齐 **有向关系边导航区**（按 `derived_from / validates / contradicts / supersedes` 分组可点击跳转）与 **版本历史一键前向回滚** |

### 执行清单
- [ ] 实现 `src/services/artifacts/client.ts` 与双模 `src/state/{artifacts,artifactCandidates}.ts`。
- [ ] 升级 `ExtractPanel.tsx`（保持现有 Claude Craft 视觉质感，英文 UI 文案）。
- [ ] 升级 Artifacts 列表与详情页治理面。
- [ ] 跑通单测、类型检查、生产构建，并委托浏览器子代理在 `1440×900` 下对 `dark / warm / light` 三主题做实机视觉 QA（检查溢出、对齐、对比度、零控制台报错）。

### 过关门禁命令
```powershell
npm run check; if ($LASTEXITCODE -eq 0) { npx eslint src/services/artifacts/client.ts src/state/artifacts.ts src/state/artifactCandidates.ts src/pages/chat/ExtractPanel.tsx }; if ($LASTEXITCODE -eq 0) { npx vitest run src/state/artifacts.test.ts src/state/artifactCandidates.test.ts }; if ($LASTEXITCODE -eq 0) { npm run build }
```

---

## Wave A5 · 生态闭环：Purpose 权重 + Chat `@artifact` 复用 + 新鲜度巡检（~1 h）

**目标**：让沉淀下来的 Artifact 真正回到工作流里产生复利，而不是变成只进不出的死档案柜。

### 文件变更清单
| 动作 | 文件路径 | 具体实现内容 |
| --- | --- | --- |
| 修改 | `server/routes/artifacts.ts` & `src/pages/chat/ExtractPanel.tsx` | 触发提取时，自动带上当前 Workspace/Project 的 `SpaceOverview`（`purpose + currentFocus + openWork`）作为 `purposeSummary` 喂给 `core.artifact-extractor` 做权重过滤 |
| 修改 | `src/pages/chat/Composer.tsx` / `InvokePalette.tsx`（及上下文解析器） | `@` 菜单的 Artifact 分组接入真实持久化资产列表，默认过滤 `deprecated` 与 `archived`（仅显式历史链接可达）；选中后以带 `version + revision` 的显式引用进入上下文快照 |
| 修改 | `server/routes/artifacts.ts` & Artifacts 详情页 | 新增 `POST /api/artifacts/:id/check-staleness`：比对 `derived_from` 锚定的 `sourceRevision` 与源组件当前版本（`ifNoneMatch`）；一旦源头已更新，在治理头展示 `Stale · source moved to vX` 提示 |
| 新建 | `server/artifacts.e2e.test.ts` | 完整闭环集成测试：创建 Thread/Note + Purpose → 提取候选（验证 Purpose 透传 + 假引文拦截 + `ENHANCE/CONTRADICTS` 检出）→ 审定并原子提交 → 更新为 `ACCEPTED` → 源 Note 修改推进 `revision` → `check_staleness` 精准检出过期并给出原因 → 执行前向回滚恢复版本 |

### 执行清单
- [ ] 打通 Purpose 权重透传到提取请求。
- [ ] 打通 Chat `@artifact` 真实持久化复用（排除 `deprecated`）。
- [ ] 打通 `check_staleness` 与详情页过期提示。
- [ ] 编写并跑绿 `server/artifacts.e2e.test.ts` + 全仓 `npm run check && npm run build`。

### 过关门禁命令
```powershell
npx vitest run src/lib/artifacts.test.ts server/components/core/artifacts.test.ts server/routes/artifacts.test.ts server/artifacts.e2e.test.ts; if ($LASTEXITCODE -eq 0) { npm run build }
```

---

## 最终交付验收标准（Done Definition）

全部 5 个波次打勾后，必须同时满足以下 6 条硬标准方可视为 Artifact MVP 完成：
1. **契约与不变量**：`core.artifact-extractor`、`core.artifact-inbox`、`core.artifact-store` 全部 100% 通过 Line 1 的 8 条 Conformance 套件，`agg.artifact-pipeline` 门面失败可 Saga 逆序回滚；
2. **防幻觉硬底线**：任意编造不存在的 `verbatimSpan` 在服务端 100% 被标为 `verified: false`，绝不伪装成已核验证据；
3. **查重与冲突有效**：重复提取不生成重复垃圾，与既有 `ACCEPTED` 资产冲突明确标出 `CONTRADICTS`；
4. **真持久化与并发安全**：本地原子 JSON 落盘经得起服务冷重启，过时 `expectedRevision` 稳定返回 `409`，回滚恒为前向 `vN+1`；
5. **真实闭环复用**：刚提交的 `ACCEPTED` 资产可立即在 Chat 通过 `@` 显式绑定，源头更新后能精准检出 `stale`；
6. **质量与视觉零回归**：`npm run check`、`eslint`（全部改动文件）、新增全部测试、`npm run build` 及 `dark / warm / light` 三主题浏览器实机 QA 全部通过。
