# M3 Plan — Provenance Note Save-Back, E2E Regression & G2 Closeout

**Date:** 2026-12-23
**Parent:** [INDEX.md](INDEX.md)
**Governing docs:** [MVP-BOUNDARY-SPEC.md](../MVP-BOUNDARY-SPEC.md) · [MVP-DESIGN.md](../MVP-DESIGN.md)
**Prerequisite:** **G1 passed** in [M2-4](M2-4-ablation-and-g1-plan.md) (directly from M2 or via conditional M2.5).
**Goal:** Close the durable knowledge loop by saving Thread outputs as provenance-bearing local Notes (GSC `context_entry` candidate contract), verify the full end-to-end journey across themes and reloads, update stale specification documents, and pass **G2**.

---

## 1. Scope & Non-Goals

### In Scope
- Extend `Note` (`src/data/types.ts` + `src/state/notes.ts`) with optional `gscCandidate?: NoteGscCandidateMeta` persisted cleanly in IndexedDB + `localStorage` mirror.
- Wire `Save as note` in `src/pages/chat/ChatCore.tsx` (full assistant message or highlighted selection) and `src/pages/chat/CodeBlock.tsx` (fenced snippet).
- Render a quiet, clickable provenance bar on saved Notes (`src/pages/notes/*`) linking back to `/chat?thread=<threadId>&message=<messageId>` (and showing `snapshotId` + captured timestamp).
- End-to-end automated regression test in `scripts/ui-checks.mjs` covering the complete MVP journey.
- Rewrite [SPEC.md](../SPEC.md) §6 & §7 to remove obsolete `"context is declared, not read"` disclaimers while honestly documenting remaining limits, and log final G1/G2 findings in `THINKING.md`.

### Explicit Non-Goals
- No real remote GSC write endpoint or `Light Up` / meta-tagging ingestion pipeline (GSC write entry stays hidden; copy reads `"Saved to Notes (source snapshot recorded)"`, never `"Saved to GSC"`).
- No `Extract artifacts` automatic pipeline or Canvas auto-generation.
- No Thread DSL / composable multi-widget container.
- No Overview input ↔ `/chat` landing merge (`Q-C4`).
- No cloud deployment or multi-tenant sync.

---

## 2. Executable Units

### M3-1 · Provenance Note Save-Back (GSC Candidate Seam)

| File | Action | Concrete Changes |
| --- | --- | --- |
| `src/lib/note-provenance.ts` | Create | Export `NoteGscCandidateMeta` (`candidateKind: 'context_entry'`, `scope: { workspaceId, projectId }`, `provenance: { threadId, messageId, snapshotId, capturedAt, sourceRefs }`), type guard `isNoteGscCandidateMeta`, and formatter helpers. |
| `src/data/types.ts` | Modify | Add optional `gscCandidate?: NoteGscCandidateMeta` to `Note`. |
| `src/state/notes.ts` | Modify | Preserve `gscCandidate` in `readNote` / `writeNote` (both `localStorage` mirror and `notesDb` IndexedDB); add `createNoteWithProvenance(...)` helper. |
| `src/pages/chat/ChatCore.tsx` & `CodeBlock.tsx` | Modify | Wire `Save as note` button on assistant messages (using active selection if inside message, else full reply) and code blocks; attach live `threadId`, `messageId`, `snapshotId`, `scope`, and `sourceRefs`; show honest inline confirmation `"Saved to Notes (source snapshot recorded)"` with direct link to `/notes/:id`. |
| `src/pages/notes/*` (note reader/header) | Modify | When `note.gscCandidate` is present, display a quiet provenance line (`From Thread · Snapshot <shortId> · <date>`) linking back to `/chat?thread=<threadId>&message=<messageId>`. |

**Acceptance (M3-1):**
- Saving an assistant reply or code block creates a durable Note visible in `/notes/:id` across reloads.
- Note carries intact `threadId`, `messageId`, `snapshotId`, `scope`, and `sourceRefs`.
- Clicking the provenance link navigates back to the exact Thread and scrolls/highlights the originating message.
- Zero UI claims of `"Saved to GSC"`.

---

### M3-2 · Full End-to-End Regression & Spec Closeout

1. **Automated E2E Journey (`scripts/ui-checks.mjs`):**
   - `Create Project Thread → Bind Note + Local .md File + Project Purpose + sibling @thread → Trigger & resolve inline BudgetGate → Send (assert 1 `/api/ai/stream` call) → Inspect byte-exact ContextSnapshot → Edit source Note & verify "Source updated" drift badge → L1 Write to Purpose & Undo → Save as Note with provenance → Cold reload & verify Thread + bindings + SpaceOverview + Note provenance all intact`.
   - Confirm no `dev endpoint` debug strings, no restored `Extract artifacts` dead control, and zero console/network `5xx` errors.
2. **Quality & Theme Sweep:**
   - Run `npm run check`, `npm run lint`, `npm test`, `npm run e2e`.
   - Visually verify `/chat`, `ChatDock`, `ProjectDetail` (**Project Threads**), and `/notes/:id` (provenance bar) at `1440×900` in `dark`, `warm`, and `light`.
3. **Documentation Closeout:**
   - Update [SPEC.md](../SPEC.md) §6 & §7 to accurately describe shipped explicit binding, deterministic `ContextSnapshot`, `SpaceOverview` L1 persistence, Project-shared Threads (`@thread`), and Provenance Notes — while clearly keeping honest boundaries on `integration` retrieval, RAG, tools, WAM, Compute frameworks, and remote GSC writes.
   - Record final G1 ablation summary, G2 verification output, and deferred roadmap items in `THINKING.md`.
   - Mark all completed boxes in [MVP-DESIGN.md §9](../MVP-DESIGN.md#9-实施-todo-list可勾选进度跟踪) and [INDEX.md](INDEX.md).

---

## 3. G2 · Delivery Gate

MVP is formally closed **only when all four conditions hold simultaneously**:

1. **Ablation evidence (G1):** `B >= 7/10` vs A and `C >= 6/10` vs B (`>= 5/7` Type A, `<= 1/3` worse Type B) recorded with blind packets and qualitative ChatGPT / Claude Projects comparison.
2. **Traceability & honesty:** `ContextSnapshot` matches upstream payload byte-for-byte; `Drift` reflects real version changes; `Save as note` preserves verifiable provenance; **zero** fake controls or fabricated citations.
3. **Persistence & Project sharing:** Cold restart / cross-browser reopen preserves Threads (`projectId`, `archivedAt`, `stages`, `contextSnapshot`), `space-overview.json`, and provenance Notes; B1 auth rejects cross-workspace access (`403`).
4. **Engineering & craft bar:** `npm run check`, `npm run lint`, `npm test`, and `npm run e2e` pass, and all three themes (`dark`, `warm`, `light`) pass visual inspection.

---

## 4. Todo List

- [ ] Create `src/lib/note-provenance.ts` (`NoteGscCandidateMeta` + validator) + unit tests.
- [ ] Extend `Note` in `src/data/types.ts` and preserve `gscCandidate` in `src/state/notes.ts` (IndexedDB + localStorage).
- [ ] Wire `Save as note` in `src/pages/chat/ChatCore.tsx` and `src/pages/chat/CodeBlock.tsx` with honest confirmation copy.
- [ ] Render clickable Thread/Snapshot provenance link in `src/pages/notes/*` and support `?thread=<id>&message=<id>` jump in `ChatPage.tsx`.
- [ ] Add full MVP e2e journey test to `scripts/ui-checks.mjs` and pass `npm run check`, `npm run lint`, `npm test`, `npm run e2e`.
- [ ] Perform visual verification at `1440×900` across `dark`, `warm`, and `light` themes.
- [ ] Update `docs/development/chat/SPEC.md` §6–7 and record G1/G2 findings in `THINKING.md`.
- [ ] Complete **G2** delivery sign-off and update status in `MVP-DESIGN.md` & `plans/INDEX.md`.
