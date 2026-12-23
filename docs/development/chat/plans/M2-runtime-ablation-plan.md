# M2 Plan — Real Context Assembly, Persistence Fixes & Ablation (G1)

**Date:** 2026-12-22
**Parent:** [INDEX.md](INDEX.md) · [MVP-BOUNDARY-SPEC.md](../MVP-BOUNDARY-SPEC.md)
**Prerequisite:** M1 complete and visually approved.
**Goal:** Replace any remaining local-only stubs with real, byte-verified context assembly and durable persistence; then execute the **10-question × 3-arm ablation** directly inside the refactored Thread UI to decide **G1**.

---

## 1. Executable units

### M2-1 · Contracts, DB Migration & `PUT /api/chat/state` Fixes

**Fixes known gaps G-1, G-2, G-3, G-5 from [MVP-BOUNDARY-SPEC.md §7](../MVP-BOUNDARY-SPEC.md):**

- **Schema & migration** (`server/persistence/schema.ts` + Drizzle migration):
  - `conversations`: add nullable `project_id text`. Do **not** create a `threads` table.
  - `messages.meta`: widen type to `{ model: string; ms: number; contextSnapshot?: ContextSnapshot }`.
- **Shared wire contracts:**
  - `src/lib/chat.ts`: add `'purpose' | 'gsc'` to `SourceKind`; add `projectId?: string | null` and `archivedAt?: string | null` to `Conversation`; add validator for `contextSnapshot` inside `isMessage`.
  - `src/lib/conversations.ts`: add `projectId?: string | null` to `ConversationDto` and `CreateConversationBody` / `PatchConversationBody`.
  - `src/lib/invoke.ts`: update `toContextSource` so `gsc` (and `purpose`) items map cleanly instead of returning `null`.
- **Fix `PUT /api/chat/state` (`server/routes/chat.ts`):**
  - Stop hardcoding `session.workspaceIds[0]` — accept explicit `workspaceId` verified against `session.workspaceIds` (`403` otherwise, rule B1).
  - Preserve `projectId`, `archivedAt`, and `meta.contextSnapshot` on write & read (never drop them during transaction replace).
  - Enforce bounded `excerpt` sizing so snapshots never exceed the 8 MB request body cap.
- **Tests:** extend `migrate.test.ts`, `chat.test.ts`, `conversations.test.ts` covering round-trip of `projectId`, `archivedAt`, `contextSnapshot`, and cross-workspace `403`.

---

### M2-2 · Real Context Assembly & Byte-Exact Snapshot

**Fixes gap G-4 (IndexedDB local uploads vs server files) and decouples `AI_MAX_PROMPT`:**

- **Contract (`src/lib/ai.ts` + `server/ai-handler.ts`):**
  - Keep `AI_MAX_PROMPT = 8000` strictly for the **user prompt text**.
  - Add optional `context?: { entries: { sourceId: string; kind: string; name: string; sourceVersion: string; excerpt: string; truncated: boolean; truncationReason?: string }[] }` (server checks total chars `<= CONTEXT_MAX_CHARS` and prepends a deterministic context block before the prompt — **still 1 single model call**).
- **Client resolver (`src/services/chat/contextResolver.ts`, new):**
  - Resolves text from: `note` (Notes store + version), `file` (IndexedDB local upload for `.md/.txt/.csv/.json`, or authed `/api/files` text endpoint for server-only files), `board` (serialized text summary of nodes/edges), `purpose` (`SpaceOverview` vN), `workspace` (name + metadata).
  - Honest `unreadReason` for `integration` or unreadable binary files — never fakes content.
  - Feeds the exact `SnapshotEntry[]` used by both **BudgetGate** and **upstream payload** and **stored `messages.meta.contextSnapshot`**.
- **Drift comparison (`src/services/chat/drift.ts`, new):**
  - Pure deterministic comparison between `entry.sourceVersion` and the store's current version/timestamp.
- **Exit assertion:** automated test verifies that the string sent in the upstream request body equals the concatenation of `message.meta.contextSnapshot.entries[].excerpt` **byte-for-byte**.

---

### M2-3 · `SpaceOverview` File Persistence & API Seam

- Add narrow authenticated endpoint (order: `session → membership → read/write`, rule B1) reading/writing `space-overview.json` (+ bounded revision history, last 20 versions) in the local workspace/project directory.
- Connect `src/state/spaceOverview.ts` using the same dual-backing pattern (`local | api`) as `src/state/chat.ts`.
- Keep the write contract identical so a future Purpose Steward / M2.5 L2 writes through the exact same interface without changing read paths.

---

### M2-4 · 10-Question Ablation Protocol (Executed in the Real UI)

**Pre-registered before running (do not alter thresholds after seeing outputs):**

1. **Single project theme:** all 10 questions target **one real project** inside one local workspace so `SpaceOverview` carries real shared semantics.
2. **Two question types:**
   - **Type A — Project evolution & constraints (7 questions):** cross-file decisions, explicit non-goals, contradictions, next steps. At least **2–3 multi-turn chains** (3–5 turns deep) to test continuity and drift.
   - **Type B — Open conceptual expansion (3 questions, `Thylas Benchmark` style):** checks whether `SpaceOverview` hurts open-ended thinking.
3. **Three arms (blinded labels X / Y / Z during scoring):**
   - **A:** Bare prompt (no bindings, no Purpose)
   - **B:** Explicit bindings only (no Purpose)
   - **C:** Explicit bindings + `SpaceOverview` (maintained naturally via L1 write-back during work)
   - **Qualitative reference check:** after scoring, note specifically what differs vs manually pasting the same text into ChatGPT / Claude Projects at turns 3–5.
4. **Four scoring dimensions (avoid style-only scoring):**
   1. **Constraint adherence** — respected declared boundaries / non-goals?
   2. **Unknown honesty** — flagged missing info instead of inventing?
   3. **Continuity** — advanced active `Open Work` instead of restarting from scratch?
   4. **Traceability** — key claims map back to `ContextSnapshot` excerpts?
5. **Pre-fixed pass thresholds:**
   - `B` vs `A`: **B >= 7/10** not worse than A.
   - `C` vs `B`: **C >= 6/10** clearly better than B overall, **>= 5/7** on Type A, and **at most 1/3** worse on Type B (no systemic regression).

---

## 2. G1 Decision Gate & Conditional Branch M2.5

| G1 outcome | Action |
| --- | --- |
| **Pass** (`C > B` threshold met) | Proceed directly to [M3](M3-persistence-closeout-plan.md). |
| **Fail** (`C` does not beat `B`) | Enter **M2.5 (conditional branch)** below. |

### M2.5 · Conditional L2 Minimal Maintenance Loop *(only if G1 fails)*

- Add **1** post-turn proposal call (now 2 LLM calls/turn — explicitly recorded as exiting the 1-call baseline) that proposes a diff to `SpaceOverview` (`currentFocus`, `openWork`, `nextFocus`).
- **Human-approved commit only** — reuses the same versioned `space-overview.json` write path and inline diff/approve UI (`WriteBackMenu` / `PurposePanel`).
- No independent `Intent Capture`, no evidence Validator, no periodic Auditor.
- Re-run Arm C with L2-maintained `SpaceOverview` against the same 10 questions.
  - **Pass:** proceed to M3.
  - **Still fails:** **stop** and re-evaluate the core differentiation thesis before spending further effort.
