# M2-1 Plan — Data Contracts, DB Migration & Chat Persistence Fixes

**Date:** 2026-12-23
**Parent:** [INDEX.md](INDEX.md) · [M2-runtime-ablation-plan.md](M2-runtime-ablation-plan.md)
**Governing docs:** [MVP-BOUNDARY-SPEC.md](../MVP-BOUNDARY-SPEC.md) · [MVP-DESIGN.md](../MVP-DESIGN.md)
**Prerequisite:** M1 complete (`e1c67580`).
**Goal:** Establish durable server + client schemas for Project-shared Threads, immutable `ContextSnapshot`, explicit `@thread` bindings, and reserved `stages` — while fixing the real persistence and multi-workspace auth bugs in `server/routes/chat.ts` and `server/routes/conversations.ts`.

---

## 1. Scope & Non-Goals

### In Scope
- Drizzle Postgres migration adding `conversations.project_id` and reserved `conversations.stages` (`jsonb`, nullable).
- Widening `messages.meta` to persist `contextSnapshot?: ContextSnapshot`.
- Extending shared TypeScript wire contracts (`src/lib/chat.ts`, `src/lib/conversations.ts`, `src/lib/invoke.ts`) with `'thread'` in `SourceKind`, `ThreadStage`, and complete `toContextSource` mappings.
- Fixing `GET / PUT /api/chat/state` (`server/routes/chat.ts`) to obey B1 workspace membership authorization and preserve `projectId`, `archivedAt`, `stages`, and `meta.contextSnapshot`.
- Adding `projectId` filter and write support to `/api/conversations` (`server/routes/conversations.ts`).
- Updating `src/state/chat.ts` client API serialization to pass explicit `workspaceId` and round-trip all new fields.

### Explicit Non-Goals
- No real file/board/thread text extraction yet (M2-2).
- No `/api/ai/stream` payload changes yet (M2-2).
- No `space-overview.json` server route yet (M2-3).
- No Stage UI rendering or stage engine (reserved schema seam only, per `D-D3`).

---

## 2. File-by-File Change Plan

| File | Action | Concrete Changes |
| --- | --- | --- |
| `server/persistence/schema.ts` | Modify | Add `projectId: text('project_id').references(() => projects.id, { onDelete: 'set null' })` and `stages: jsonb('stages').$type<ThreadStage[] \| null>()` to `conversations`; widen `messages.meta` to `MessageMeta` including optional `contextSnapshot`; add index `conversations_workspace_project_idx` on `(workspace_id, project_id)`. |
| `server/persistence/migrations/0011_*.sql` (+ `meta/`) | Create | Drizzle migration SQL for `ALTER TABLE conversations ADD COLUMN project_id text REFERENCES projects(id) ON DELETE SET NULL`, `ADD COLUMN stages jsonb`, and composite index `(workspace_id, project_id)`. |
| `src/lib/chat.ts` | Modify | Add `'thread'` to `SourceKind`; export `ThreadStage` type; add `projectId?: string \| null`, `archivedAt?: string \| null`, and `stages?: ThreadStage[]` to `Conversation`; extend `isMessage` / `isConversation` / `isChatState` validators to accept and validate `contextSnapshot` and `stages`. |
| `src/lib/conversations.ts` | Modify | Add `projectId?: string \| null` and `stages?: ThreadStage[] \| null` to `ConversationDto`, `CreateConversationBody`, `PatchConversationBody`, and wire validators. |
| `src/lib/invoke.ts` | Modify | Extend `InvokeGroup` / `InvokeItem` if needed for `'thread'`; update `toContextSource` (`:132-141`) so `thread`, `purpose`, and `gsc` map cleanly to `ContextSource` instead of returning `null`. |
| `server/routes/chat.ts` | Modify | Accept explicit `workspaceId` (query param on `GET`, body or query on `PUT`, fallback to `session.workspaceIds[0]` only when omitted); enforce `session.workspaceIds.includes(workspaceId)` else `403`; validate `projectId` belongs to `workspaceId` when present; preserve `projectId`, `archivedAt`, `stages`, and `meta.contextSnapshot` during transaction upsert/replace; enforce per-snapshot cumulative `excerpt` length `<= 32_000` (`400 contract` if exceeded). |
| `server/routes/conversations.ts` | Modify | Support `?workspaceId=<id>&projectId=<id>` filtering on `GET /api/conversations`; persist `projectId` (validated against `projects` in same workspace) on `POST` and `PATCH`. |
| `src/state/chat.ts` | Modify | Pass explicit `workspaceId` on `/api/chat/state` calls; preserve `projectId`, `archivedAt`, `stages`, and `meta.contextSnapshot` in both `local` and `api` store modes; add `setConversationProject(id, projectId)` helper if needed. |

---

## 3. Wire & Schema Invariants

1. **No separate `threads` table:** Thread = `conversations` row with optional `project_id`.
2. **B1 Authorization Order (non-negotiable):** Every handler in `server/routes/chat.ts` and `server/routes/conversations.ts` must execute in strict order:
   `session (401)` → `workspace membership check (403)` → `project belongs to workspace check (404/403)` → `DB read/write`.
3. **Snapshot Payload Guard:** `PUT /api/chat/state` must reject any message whose `meta.contextSnapshot.entries` aggregate `excerpt.length > 32_000` (defense-in-depth alongside the `8 MB` `readJsonBody` cap in `server/http.ts`).
4. **Backward Compatibility:** Existing conversations with `projectId: null`, `archivedAt: null`, `stages: null`, and `meta: { model, ms }` without `contextSnapshot` must read and validate cleanly without data loss.

---

## 4. Verification & Test Plan

| Test File | Assertions Required |
| --- | --- |
| `server/persistence/migrate.test.ts` | Cleanly applies migration `0011`; verifies `conversations.project_id` FK (`ON DELETE SET NULL`), `conversations.stages` jsonb round-trip, and composite index existence. |
| `server/routes/chat.test.ts` | (1) `PUT` + `GET /api/chat/state` preserves `projectId`, `archivedAt`, `stages`, and `meta.contextSnapshot` across fresh load; (2) explicit non-member `workspaceId` returns `403`; (3) multi-workspace user writes to `workspaceIds[1]` without polluting `workspaceIds[0]`; (4) oversized `contextSnapshot` (> 32k chars) returns `400`. |
| `server/routes/conversations.test.ts` | (1) `GET /api/conversations?workspaceId=w1&projectId=p1` returns only Threads belonging to `p1`; (2) `POST`/`PATCH` rejects cross-workspace `projectId`; (3) deleting a project sets `conversations.project_id` to `NULL` without deleting the Thread. |
| `src/lib/invoke.test.ts` (or existing invoke tests) | `toContextSource` returns valid `ContextSource` for `workspace`, `file`, `note`, `board`, `thread`, `purpose`, `gsc`. |
| Typecheck & Lint | `npm run check` (`tsc --noEmit`), `npx eslint` on all touched files, `npm test` (Vitest) green. |

---

## 5. Todo List

- [ ] Add `project_id`, `stages`, and composite index to `server/persistence/schema.ts`; widen `messages.meta` type.
- [ ] Generate/author Drizzle migration `0011` and verify `server/persistence/migrate.test.ts`.
- [ ] Update `src/lib/chat.ts` (`'thread'` in `SourceKind`, `ThreadStage`, `isConversation`/`isMessage` validators) and `src/lib/conversations.ts`.
- [ ] Update `src/lib/invoke.ts` (`toContextSource` mapping for `thread`, `purpose`, `gsc`) and unit tests.
- [ ] Fix `server/routes/chat.ts` (explicit `workspaceId` B1 auth, preserve `projectId` / `archivedAt` / `stages` / `meta.contextSnapshot`, snapshot size cap).
- [ ] Update `server/routes/conversations.ts` (`projectId` filter on `GET`, write/update on `POST`/`PATCH`).
- [ ] Sync `src/state/chat.ts` API adapter to pass `workspaceId` and round-trip all new fields.
- [ ] Run `npm run check`, targeted `eslint`, and full Vitest suite (`server/routes/chat.test.ts`, `conversations.test.ts`, `migrate.test.ts`, `src/lib/*`).

---

## 6. Exit Criteria

1. A Thread created with `projectId`, `archivedAt`, `stages`, and a message containing `meta.contextSnapshot` survives a full server restart and `GET /api/chat/state` reload with zero dropped fields.
2. Cross-workspace `GET`/`PUT` requests return `403` and never leak or overwrite `workspaceIds[0]`.
3. `GET /api/conversations?workspaceId=...&projectId=...` accurately returns all Threads shared by that Project.
4. Zero regressions in existing `npm test` suites (excluding pre-existing known flake in `src/state/chat.dual.test.ts` if untouched — verify and note honestly).
