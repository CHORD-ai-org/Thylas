# M3 Plan — Provenance Note Save-Back, Closeout & G2

**Date:** 2026-12-22
**Parent:** [INDEX.md](INDEX.md) · [MVP-BOUNDARY-SPEC.md](../MVP-BOUNDARY-SPEC.md)
**Prerequisite:** **G1 passed** (either directly from M2 or via M2.5).

---

## 1. Executable units

### M3-1 · Provenance Note Save-Back (GSC Candidate Seam)

**Files:**
- `src/lib/note-provenance.ts` (or extend existing notes metadata type in `src/state/notes.ts`) — attach `NoteGscCandidateMeta`:
  - `candidateKind: 'context_entry'`
  - `scope: { workspaceId, projectId }`
  - `provenance: { threadId, messageId, snapshotId, capturedAt }`
- `src/pages/chat/ChatCore.tsx` — wire the `Save as note` action on any assistant message (full message or current text selection) to create a real local Note carrying `NoteGscCandidateMeta`.
- `src/pages/chat/CodeBlock.tsx` — reuse the same provenance metadata when saving fenced code snippets.
- **Honest UI copy:** explicitly reads `"Saved to Notes (source snapshot recorded)"`. **Never** claims `"Saved to GSC"`. GSC direct write control stays hidden until a real GSC endpoint exists.

**Acceptance:**
- Saved note opens cleanly in `/notes/:id` and carries intact `threadId`, `messageId`, `snapshotId`, `scope`.
- Clicking the provenance reference inside the note (or verifying metadata) resolves back to the originating Thread message.

---

### M3-2 · End-to-End Regression & Spec Closeout

1. **Automated test suite:**
   - Full end-to-end journey test covering: `Create Thread → Bind note + local file + Purpose → Hit budget gate & resolve → Send (1 model call) → Inspect byte-exact snapshot → Edit source & verify "Source updated" drift badge → L1 Write to Purpose & undo → Save as Note with provenance → Reload & cold reopen`.
   - Run `npm run check`, `npm run lint`, `npm test`, `npm run e2e` — all green.
2. **Documentation sync:**
   - Update [SPEC.md](../SPEC.md) §6 and §7 to reflect the shipped MVP capabilities (remove `"context is declared, not read"` where replaced; keep honest limits for `integration` retrieval, RAG, tools, WAM, and GSC remote write).
   - Record final G1/G2 findings and any deferred items in `THINKING.md`.
   - Confirm no stray dead controls, debug strings (`dev endpoint`), or out-of-scope pipeline stubs remain.

---

## 2. G2 · Delivery Gate

MVP is closed and ready only when **all three** hold simultaneously:

1. **Ablation evidence:** `B >= A` and `C > B` verified against the pre-registered thresholds in [M2-runtime-ablation-plan.md](M2-runtime-ablation-plan.md) §1.4 (with qualitative note comparing vs manual ChatGPT / Claude Projects).
2. **Traceability integrity:** every bound context excerpt matches the upstream payload byte-for-byte; every drift badge reflects real version delta; every saved Note preserves real provenance; **zero** fabricated citations or fake controls.
3. **Quality bar:** `npm run check`, `npm run lint`, `npm test`, and `npm run e2e` pass, and all three themes (`dark`, `warm`, `light`) pass visual inspection.

---

## 3. Explicitly deferred past G2 (do not creep into M3)

- `Sectory Agent`, `Evaluater`, path exploration, planning/orchestration pipelines
- `Purpose Space` full Steward / Intent Capture / Validator / Auditor / Next Focus planner
- GSC remote write endpoint, `Light Up`, meta-tagging, user profile automation
- `Extract artifacts` pipeline & Canvas auto-generation
- Thread DSL / composable multi-widget container
- Overview input ↔ `/chat` landing merge (`Q-C4`)
- Cloud deployment, multi-tenant sync, server-side file upload syncing
