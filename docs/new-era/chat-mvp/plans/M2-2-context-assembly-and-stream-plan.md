# M2-2 Plan — Real Context Assembly, Streaming Payload & Evaluation Hook Seam

**Date:** 2026-12-23
**Parent:** [INDEX.md](INDEX.md) · [M2-runtime-ablation-plan.md](M2-runtime-ablation-plan.md)
**Governing docs:** [MVP-BOUNDARY-SPEC.md](../MVP-BOUNDARY-SPEC.md) · [MVP-DESIGN.md](../MVP-DESIGN.md)
**Prerequisite:** [M2-1](M2-1-contracts-and-persistence-plan.md) complete.
**Goal:** Replace every remaining context-reading stub with deterministic real text assembly (`note`, `file`, `board`, `purpose`, non-recursive `@thread`), decouple bound context (`32_000` chars) from user prompt (`8_000` chars) in `POST /api/ai/stream` while keeping strictly **1** upstream LLM call per turn, guarantee byte-exact parity with `ContextSnapshot`, and wire the read-only `TurnAuditEvent` seam.

---

## 1. Scope & Non-Goals

### In Scope
- New `GET /api/files/:id/text` endpoint in `server/routes/files.ts` for B1-authorized reading of server-stored UTF-8 text files (`md / txt / csv / json`).
- New `src/services/chat/contextResolver.ts` implementing deterministic resolution for all 8 `SourceKind`s, including IndexedDB-first local file reading and **non-recursive `@thread`** extraction.
- Wiring `src/services/chat/snapshot.ts` to `contextResolver.ts` (replacing the M1 `file` stub and adding `@thread` drift checks).
- Decoupling `contextEntries` from `prompt` across `src/lib/ai.ts`, `src/services/ai/stream.ts`, `server/http.ts`, `server/ai-handler.ts`, and provider adapters (`server/ai/providers/*`).
- New `src/services/chat/evaluationHooks.ts` publishing read-only `TurnAuditEvent` records.

### Explicit Non-Goals
- **Zero** extra LLM calls (no summarization of bound files, no prompt rewriting, no evaluator LLM).
- **Zero** automatic RAG / vector search / relevance ranking.
- **Zero** recursive expansion of a bound `@thread`'s historical `contextSnapshot`.
- No `space-overview.json` server persistence yet (M2-3).

---

## 2. Deterministic Resolution Matrix (`contextResolver.ts`)

| `SourceKind` | Data Source | `sourceVersion` | Extracted `excerpt` | Failure / Unreadable Handling |
| --- | --- | --- | --- | --- |
| `purpose` | `spaceOverview` store (`project:<id>` fallback `workspace:<id>`) | `v<overview.version>` | Deterministic 4-section Markdown (`Purpose` / `Current Focus` / `Open Work` / `Next Focus`) | Empty overview → `unreadReason: 'Purpose Space is empty'` |
| `note` | `src/state/notes.ts` | `v<note.version>` | `# <title>\n\n<body>` | Deleted note → `unreadReason: 'Note not found'` |
| `file` | (1) Browser IndexedDB `uploads.ts` if present; (2) fallback `GET /api/files/:id/text` | Local: `local:<uploadedAt>:<size>` / Server: `srv:<updatedAt>` | UTF-8 text (`md / txt / csv / json`) | Binary (`pdf / png / parquet`) or error → `unreadReason: 'Binary or unreadable file format'` (never fabricated) |
| `board` | Boards store / API DTO | `v<updatedAt>` | Deterministic plain-text outline of nodes & edges | Missing board → `unreadReason: 'Board not found'` |
| `thread` | `src/state/chat.ts` (strictly same `projectId`, `target.id !== currentThread.id`) | `t:<lastMessageId>:<count>` | `# Thread: <title>` + latest **3** completed `assistant` replies (bounded, **non-recursive** — never reads target's `contextSnapshot`) | Cross-project, self-reference, or 0 assistant replies → explicit `unreadReason` |
| `workspace` | Workspaces store | `ws:<id>` | Workspace name + scope + counts summary | Missing workspace → `unreadReason` |
| `gsc` | Contract stub only | `gsc:unavailable` | `""` | Always `unreadReason: 'GSC remote endpoint not connected in MVP'` |
| `integration` | External reference only | `ext:ref` | `""` | Always `unreadReason: 'External reference only — not read'` |

### Range Slicing & Budget Gate Rules
- When the user specifies a manual `range` (`start..end` chars or line slice) in `BudgetGate`, `contextResolver` slices the full deterministic text before packaging `SnapshotEntry`, setting `truncated: true` and `truncationReason: 'Manual range <a>..<b> of <total>'`.
- If aggregate `excerpt` length exceeds `CONTEXT_MAX_CHARS = 32_000`, sending stays blocked until the user explicitly removes sources, narrows ranges, or confirms `Truncate to fit`. Silent truncation is forbidden.

---

## 3. Streaming Payload & Byte-Exact Guarantee

### 3.1 Wire Contract (`src/lib/ai.ts` & `server/ai-handler.ts`)
- Keep `AI_MAX_PROMPT = 8_000` exclusively for `body.prompt`.
- Add `AI_MAX_CONTEXT_CHARS = 32_000` (aligned with `CONTEXT_MAX_CHARS`).
- Add `AI_STREAM_MAX_BODY_BYTES = 256 * 1024` (use `readJsonBody(req, AI_STREAM_MAX_BODY_BYTES)` in `server/ai-handler.ts` instead of `readBody`'s 64 KB cap).
- Request body:
  ```ts
  type AiContextEntry = {
    sourceId: string;
    kind: string;
    name: string;
    sourceVersion: string;
    excerpt: string;
    truncated?: boolean;
    truncationReason?: string;
  };
  ```
- Export a single shared pure function `formatBoundContextBlock(entries: AiContextEntry[]): string` used by both `server/ai-handler.ts` and the byte-exact parity test:
  ```text
  [Bound Context — Read-Only Snapshot]
  --- [<kind>] <name> (<sourceVersion>) ---
  <exact excerpt>
  [End of Bound Context]
  ```
- Provider adapters (`anthropic.ts`, `openai-compatible.ts`) inject this exact block once as the deterministic leading system/context block before `history` + `prompt`. **Upstream fetch count per request MUST equal 1.**

### 3.2 Read-Only Evaluation Hook Seam (`src/services/chat/evaluationHooks.ts`)
- Export `TurnAuditEvent`, `subscribeTurnAudit(listener)`, and `emitTurnAudit(event)`.
- Emit once per completed or failed turn with: `threadId`, `projectId`, `turnIndex`, `messageId`, `snapshotId`, `boundSources` (ids, kinds, versions, char counts, drift flags), `promptChars`, `responseChars`, `latencyMs`, `status`.
- **Hard constraint:** Synchronous in-memory pub/sub only; zero `fetch` calls, zero extra LLM calls, errors in listeners caught and isolated so chat turns never fail.

---

## 4. File-by-File Change Plan

| File | Action | Concrete Changes |
| --- | --- | --- |
| `server/routes/files.ts` | Modify | Add `GET /api/files/:id/text` handler with B1 auth (`session → membership → file lookup`), allowlist `md / txt / csv / json`, UTF-8 read bounded to `128 KB` (with truncation notice if file exceeds read cap), return `{ ok: true, id, text, sourceVersion, readable: true }` or `{ ok: true, id, readable: false, reason }` for binary files. |
| `src/services/chat/contextResolver.ts` | Create | Implement deterministic async resolver for all 8 `SourceKind`s, `@thread` non-recursive extraction & self/cross-project guards, and `resolveBoundContext()` returning `SnapshotEntry[]`. |
| `src/services/chat/snapshot.ts` | Modify | Consume `contextResolver.ts` output; remove `M2-2` file stub; extend `computeSnapshotDrift` to detect `@thread` new replies (`t:<lastMessageId>:<count>` mismatch) and server file `updatedAt` delta. |
| `src/services/chat/evaluationHooks.ts` | Create | Typed read-only `TurnAuditEvent` pub/sub seam. |
| `src/lib/ai.ts` | Modify | Add `AiContextEntry`, `AI_MAX_CONTEXT_CHARS = 32_000`, `formatBoundContextBlock()`, and request validator enforcing `prompt <= 8_000` and sum(`excerpt`) `<= 32_000`. |
| `server/ai-handler.ts` | Modify | Switch `/api/ai/stream` body parsing to `readJsonBody(req, 256 * 1024)`; validate `contextEntries`; pass deterministic context block into provider stream call (strictly 1 upstream call). |
| `src/services/ai/stream.ts` | Modify | Pass `contextEntries` (derived directly from the frozen `ContextSnapshot`) in `POST /api/ai/stream` payload. |
| `src/pages/chat/ChatCore.tsx` | Modify | Before send: resolve via `contextResolver`, run `BudgetGate`, freeze `ContextSnapshot`, pass exact `contextEntries` to `stream.ts`, attach `contextSnapshot` to message `meta`, and call `emitTurnAudit()` on turn completion. |

---

## 5. Verification & Test Plan

| Test File | Assertions Required |
| --- | --- |
| `server/routes/files.test.ts` | `GET /api/files/:id/text` enforces `401` / `403`, reads UTF-8 text for `.md/.txt/.csv/.json`, returns `readable: false` for `.png/.pdf`, returns `404` for deleted files. |
| `src/services/chat/contextResolver.test.ts` *(new)* | Tests every `SourceKind`; verifies local IndexedDB priority over server fallback; verifies `@thread` returns only title + latest 3 completed assistant replies, excludes historical snapshots (non-recursive), blocks self-reference and cross-project reference. |
| `server/ai-handler.test.ts` *(new or extended)* | (1) **Byte-exact parity:** intercepted upstream request body contains `formatBoundContextBlock(snapshot.entries)` byte-for-byte; (2) **Single-call invariant:** upstream mock `fetch` called exactly `1` time; (3) rejects total `contextEntries` > 32,000 chars (`400`) and body > 256 KB (`413`). |
| `src/services/chat/evaluationHooks.test.ts` *(new)* | Listener receives complete `TurnAuditEvent`; throwing listener does not break emitter. |
| `src/services/chat/snapshot.test.ts` | Drift detection catches note version bump, file `updatedAt` bump, `SpaceOverview` version bump, and `@thread` new assistant message. |

---

## 6. Todo List

- [ ] Implement `GET /api/files/:id/text` in `server/routes/files.ts` + tests in `server/routes/files.test.ts`.
- [ ] Create `src/services/chat/contextResolver.ts` (all 8 `SourceKind`s + non-recursive `@thread` guard) + unit tests.
- [ ] Update `src/services/chat/snapshot.ts` to use real resolved entries and support `@thread` + file drift checks.
- [ ] Create `src/services/chat/evaluationHooks.ts` (`TurnAuditEvent` read-only seam) + unit tests.
- [ ] Extend `src/lib/ai.ts`, `server/ai-handler.ts`, and `src/services/ai/stream.ts` with `contextEntries`, `256 KB` body cap, and `formatBoundContextBlock()`.
- [ ] Wire `ChatCore.tsx` end-to-end send path (resolve → budget gate → freeze snapshot → 1x stream → emit audit event).
- [ ] Add byte-exact parity + 1-call-only automated test suite and run `npm run check`, targeted `eslint`, and `npm test`.

---

## 7. Exit Criteria

1. Sending a turn with bound `note` + local `.md` `file` + `purpose` + `@thread` produces a stored `ContextSnapshot` whose excerpts match the upstream LLM payload **byte-for-byte**.
2. Upstream LLM mock/spy confirms strictly **1** request per turn.
3. Binding a large file (`> 32k` chars) triggers inline `BudgetGate`; zero silent truncation occurs.
4. Editing a bound note or adding a new assistant turn in a bound `@thread` triggers the `Source updated` drift indicator deterministically.
