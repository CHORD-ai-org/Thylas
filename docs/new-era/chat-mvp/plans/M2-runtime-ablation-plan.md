# M2 Plan — Runtime Assembly, Project-Shared Threads & Ablation (Umbrella)

**Date:** 2026-12-23 *(split into granular execution plans aligned with [MVP-DESIGN.md](../MVP-DESIGN.md))*
**Parent:** [INDEX.md](INDEX.md)
**Governing docs:** [MVP-BOUNDARY-SPEC.md](../MVP-BOUNDARY-SPEC.md) · [MVP-DESIGN.md](../MVP-DESIGN.md)
**Prerequisite:** [M1](M1-ui-ux-plan.md) complete (`e1c67580`).
**Goal:** Wire real, byte-exact context assembly, B1-authorized server persistence, local `space-overview.json`, and Project-shared Threads (`@thread`) — then prove or falsify the core thesis at **G1** inside the real UI.

---

## 1. Sub-Plan Breakdown

Execute strictly in order (`M2-1 → M2-2 → M2-3 → M2-4 → G1`):

| Sub-Plan | Document | Core Deliverables | Key Gate / Assertion |
| --- | --- | --- | --- |
| **M2-1** | [M2-1-contracts-and-persistence-plan.md](M2-1-contracts-and-persistence-plan.md) | Drizzle `0011` migration (`conversations.project_id`, reserved `stages jsonb`), `SourceKind` + `'thread'`, `toContextSource` fix, `PUT /api/chat/state` B1 auth & field preservation, `/api/conversations?projectId=` | Cold reload keeps `projectId`, `archivedAt`, `stages`, `meta.contextSnapshot`; cross-workspace `403` |
| **M2-2** | [M2-2-context-assembly-and-stream-plan.md](M2-2-context-assembly-and-stream-plan.md) | `GET /api/files/:id/text`, `contextResolver.ts` (all 8 `SourceKind`s + non-recursive `@thread`), `evaluationHooks.ts` (`TurnAuditEvent` seam), decoupled `contextEntries` (`32k` chars, `256 KB` cap) in `/api/ai/stream` | Upstream payload matches `ContextSnapshot` **byte-for-byte**; strictly **1** upstream LLM call/turn |
| **M2-3** | [M2-3-space-overview-and-project-threads-plan.md](M2-3-space-overview-and-project-threads-plan.md) | `GET / PUT /api/space-overview` (`space-overview.json` + 20 revisions + `409` lock), `spaceOverview.ts` `local \| api` store, `ProjectDetail` shared **Project Threads**, `ChatDock` `projectId` inheritance, `Composer` `@thread` picker | Cross-browser `space-overview.json` reload + same-Project shared Threads & `@thread` reference |
| **M2-4 & G1** | [M2-4-ablation-and-g1-plan.md](M2-4-ablation-and-g1-plan.md) | Pre-registered 10-question × 3-arm blind ablation in real UI, 4-dimension scoring, ChatGPT/Claude qualitative diff, **G1** verdict + conditional **M2.5** (L2 proposal loop) | `B >= 7/10` vs A, `C >= 6/10` vs B (`>= 5/7` Type A, `<= 1/3` worse Type B) |

---

## 2. M2 Cross-Cutting Guardrails

1. **Strictly 1 upstream LLM call per turn** throughout M2-1 to M2-4 (only conditional M2.5 exits this to 2 calls after an explicit G1 failure).
2. **B1 authorization order** on every new or modified server route: `session (401) → workspace membership (403) → project ownership (404/403) → read/write`.
3. **No silent truncation & no recursive `@thread` expansion**: every over-budget source goes through inline `BudgetGate`; `@thread` reads only title + latest 3 completed assistant replies (never historical snapshots).
4. **Reserved seams stay zero-UI & zero-side-effect**: `conversations.stages` has no UI in MVP; `evaluationHooks.ts` is strictly read-only in-memory pub/sub.

---

## 3. Master Progress Rollup

- [ ] **M2-1** complete & verified ([plan](M2-1-contracts-and-persistence-plan.md))
- [ ] **M2-2** complete & verified ([plan](M2-2-context-assembly-and-stream-plan.md))
- [ ] **M2-3** complete & verified ([plan](M2-3-space-overview-and-project-threads-plan.md))
- [ ] **M2-4** blind ablation complete & **G1** decided ([plan](M2-4-ablation-and-g1-plan.md))
- [ ] *(Conditional — only if G1 fails)* **M2.5** L2 proposal loop + Arm C rerun complete
