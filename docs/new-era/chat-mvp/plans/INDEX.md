# Chat / Thread MVP — Execution Plan Series

**Date:** 2026-12-23
**Governing docs:** [MVP-BOUNDARY-SPEC.md](../MVP-BOUNDARY-SPEC.md) · [MVP-DESIGN.md](../MVP-DESIGN.md)
**Current build baseline:** [SPEC.md](../SPEC.md) · [AUDIT.md](../AUDIT.md)
**Language ruling `[C]`:** **English UI copy** across all Chat / Thread surfaces (matches existing `src/pages/chat/*`).
**Order ruling `[C]`:** **UI/UX first** (`M1` → `M2-1` → `M2-2` → `M2-3` → `M2-4` → `G1` [`M2.5` if failed] → `M3` → `G2`).

---

## 1. Plan Series Directory

| Plan | Milestone | Focus | Status |
| --- | --- | --- | --- |
| [M1-ui-ux-plan.md](M1-ui-ux-plan.md) | **M1** | Claude-style single-canvas `/chat` & `ChatDock` UI/UX refactor, floating Composer + BudgetGate, Snapshot/Drift UI, `PurposePanel` + L1 write-back | **Done** (`e1c67580`) |
| [M2-runtime-ablation-plan.md](M2-runtime-ablation-plan.md) | **M2 (Umbrella)** | Rollup & cross-cutting guardrails coordinating `M2-1` through `M2-4` + `G1` | **Ready** |
| [M2-1-contracts-and-persistence-plan.md](M2-1-contracts-and-persistence-plan.md) | **M2-1** | Drizzle `0011` (`conversations.project_id` + reserved `stages`), `SourceKind` + `'thread'`, `toContextSource` fix, `PUT /api/chat/state` B1 auth & field preservation, `/api/conversations?projectId=` | **Next** |
| [M2-2-context-assembly-and-stream-plan.md](M2-2-context-assembly-and-stream-plan.md) | **M2-2** | `GET /api/files/:id/text`, `contextResolver.ts` (all 8 `SourceKind`s + non-recursive `@thread`), `evaluationHooks.ts` (`TurnAuditEvent`), decoupled `contextEntries` (`32k`, `256 KB` cap) in `/api/ai/stream` | Pending M2-1 |
| [M2-3-space-overview-and-project-threads-plan.md](M2-3-space-overview-and-project-threads-plan.md) | **M2-3** | `GET/PUT /api/space-overview` (`space-overview.json` + 20 revisions + `409`), `spaceOverview.ts` `local \| api`, `ProjectDetail` shared **Project Threads**, `ChatDock` `projectId`, `Composer` `@thread` picker | Pending M2-2 |
| [M2-4-ablation-and-g1-plan.md](M2-4-ablation-and-g1-plan.md) | **M2-4 + G1 (+ M2.5)** | Pre-registered 10-question × 3-arm blind ablation in real UI, 4-dimension scoring, ChatGPT/Claude qualitative diff, **G1** decision & conditional **M2.5** (L2 proposal loop) | Pending M2-3 |
| [M3-persistence-closeout-plan.md](M3-persistence-closeout-plan.md) | **M3 + G2** | Provenance Note save-back (`NoteGscCandidateMeta`), full e2e regression, `SPEC.md` §6–7 closeout, **G2** delivery sign-off | Blocked on G1 |

---

## 2. Dependency Map

```mermaid
flowchart LR
  M0["M0 · Boundary Spec\n& Design Doc (Done)"] --> M1["M1 · Single-Canvas\nUI/UX (Done)"]
  M1 --> M21["M2-1 · Contracts, DB\n& PUT Fixes"]
  M21 --> M22["M2-2 · Context Assembly,\n@thread & 1x Stream"]
  M22 --> M23["M2-3 · space-overview.json\n& Project Threads"]
  M23 --> M24["M2-4 · 10Q Blind\nAblation"]
  M24 --> G1{"G1 · C > B?"}
  G1 -- "Pass" --> M31["M3-1 · Provenance\nNote Save-Back"]
  G1 -- "Fail" --> M25["M2.5 · L2 Proposal\nLoop & Rerun C"]
  M25 --> G1B{"Rerun C > B?"}
  G1B -- "Pass" --> M31
  G1B -- "Fail" --> STOP["Stop & Re-evaluate"]
  M31 --> M32["M3-2 · E2E + Tests\n& SPEC Closeout"]
  M32 --> G2["G2 · Delivery Gate"]
```

---

## 3. Hard Guardrails Across Every Plan

1. **Zero extra pipelines** in M1–M3: strictly **1** streaming model call per turn (`/api/ai/stream`). No Sectory, no Evaluater, no exploration loop, no RAG, no tools, no Coworker A2A, no Canvas auto-generation. (Only conditional **M2.5** explicitly exits to 2 calls if G1 fails.)
2. **Project-shared Threads without cross-injection**: all Threads in a `projectId` are visible on `ProjectDetail` and share one `SpaceOverview`, but never auto-inject each other; explicit `@thread` extracts only bounded, non-recursive text (title + latest 3 completed assistant replies).
3. **Reserved seams stay quiet**: `conversations.stages` (`jsonb`) has zero UI in MVP; `evaluationHooks.ts` (`TurnAuditEvent`) is strictly read-only in-memory pub/sub with zero network/LLM side effects.
4. **No fake controls**: every visible button works, is `disabled` with a reason, or is removed. GSC direct write stays hidden; `Save as note` copy reads `"Saved to Notes (source snapshot recorded)"`.
5. **B1 server auth order**: every server route enforces `session (401) → workspace membership (403) → project ownership (404/403) → read/write`.
6. **Reuse `themes.css` & English UI copy**: single `--bg-paper` surface ladder (`dark` / `warm` / `light`), no modals except `⌘K` (D-047).

---

## 4. Defaults Locked Across M2 / M3

- **`CONTEXT_MAX_CHARS` (`Q-C1`):** `32_000` characters, decoupled from `AI_MAX_PROMPT = 8_000`; `/api/ai/stream` body cap `256 KB`.
- **`space-overview.json` scope (`Q-C2`):** `project:<projectId>` when a Thread belongs to a Project, otherwise `workspace:<workspaceId>`.
- **Revision cap:** last `20` versions retained in `space-overview.json`, with `expectedVersion` `409` conflict detection.

---

## 5. Verification Commands

```bash
npm run check     # tsc --noEmit
npm run lint      # eslint src server
npm test          # vitest run
npm run e2e       # node scripts/ui-checks.mjs
```
