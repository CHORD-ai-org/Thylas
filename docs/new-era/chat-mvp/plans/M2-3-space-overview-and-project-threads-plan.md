# M2-3 Plan — `SpaceOverview` Disk Persistence & Project-Shared Threads

**Date:** 2026-12-23
**Parent:** [INDEX.md](INDEX.md) · [M2-runtime-ablation-plan.md](M2-runtime-ablation-plan.md)
**Governing docs:** [MVP-BOUNDARY-SPEC.md](../MVP-BOUNDARY-SPEC.md) · [MVP-DESIGN.md](../MVP-DESIGN.md)
**Prerequisite:** [M2-1](M2-1-contracts-and-persistence-plan.md) & [M2-2](M2-2-context-assembly-and-stream-plan.md) complete.
**Goal:** Persist `SpaceOverview` durably to local `space-overview.json` (with 20-version history and optimistic locking) via a narrow B1-authorized API, and ship the Project-shared Threads experience across `ProjectDetail`, `ChatDock`, `ThreadsMenu`, and `Composer`'s `@thread` picker.

---

## 1. Scope & Non-Goals

### In Scope
- New `server/routes/spaceOverview.ts` mounted in `server/router.ts` (`GET / PUT /api/space-overview`).
- Atomic local disk storage `<dataDir>/space-overview/{workspaces/<wsId>|projects/<projectId>}.json` holding `{ current, revisions }` (capped at 20 revisions) with `expectedVersion` `409` conflict handling.
- Dual-mode (`local | api`) persistence in `src/state/spaceOverview.ts` resolving `project:<projectId>` first and falling back to `workspace:<workspaceId>`.
- **Project Threads** shared list section in `src/pages/ProjectDetail.tsx` showing all Threads with matching `projectId` and opening them in `/chat` or `ChatDock`.
- `ChatDock` inheriting active `projectId` when opened from `/w/:wsId/p/:projectId`.
- `ThreadsMenu` displaying Project grouping/badges and `Composer` `@` palette exposing `@thread` candidates from the same Project (excluding current Thread).

### Explicit Non-Goals
- No automatic LLM writes to `SpaceOverview` (L1 human write-back only; L2 stays behind G1 in M2.5).
- No automatic injection of sibling Threads into one another (sharing = shared visibility & shared `SpaceOverview` + optional explicit `@thread` reference).
- No Thread DSL / custom widget panels inside `ProjectDetail` or `/chat`.

---

## 2. `GET / PUT /api/space-overview` Contract

### 2.1 Endpoint & Auth Order (Rule B1)
- Path constant: `SPACE_OVERVIEW_PATH = '/api/space-overview'` in `src/lib/space-overview.ts`.
- Query string: `?workspaceId=<wsId>[&projectId=<projectId>]`.
- Auth order:
  1. Verify `session` → `401` if unauthenticated.
  2. Verify `session.workspaceIds.includes(workspaceId)` → `403` if not a member.
  3. Validate `isSafeSegment(workspaceId)` (and `isSafeSegment(projectId)` when present) → `400` on invalid segment (prevents path traversal).
  4. When `projectId` is provided, verify project exists in Postgres under `workspaceId` → `404` / `403` otherwise.
  5. Read or atomically write JSON file.

### 2.2 Storage Layout & Atomic Write
- File location:
  - Project-scoped: `<config.dataDir>/space-overview/projects/<projectId>.json`
  - Workspace-scoped: `<config.dataDir>/space-overview/workspaces/<wsId>.json`
- File envelope:
  ```ts
  type SpaceOverviewFile = {
    schemaVersion: 1;
    scope: { workspaceId: string; projectId: string | null };
    current: SpaceOverview;
    revisions: SpaceRevision[]; // newest first, max 20 entries
  };
  ```
- Atomic write: write to `<file>.tmp.<uuid>`, `fsync` / close, `rename` into place so partial writes cannot corrupt `space-overview.json`.
- Optimistic concurrency: `PUT` body includes `expectedVersion: number`. If file exists and `current.version !== expectedVersion`, return `409` with `{ ok: false, kind: 'conflict', current }` so the client can surface an inline refresh notice instead of silently clobbering edits.

---

## 3. Project-Shared Threads & `@thread` UI Contract

1. **`src/pages/ProjectDetail.tsx`**:
   - Add a quiet, surface-aligned **Threads** section (matching the existing Claude-style calm rhythm in `projectDetail.module.css` — no heavy borders, English copy).
   - Lists all non-archived Threads where `thread.projectId === project.id` (from `src/state/chat.ts` / `GET /api/conversations?workspaceId=...&projectId=...`), showing title, last updated time, and bound count.
   - Actions: click any row to open that Thread in `/chat?thread=<id>` (or focus it in `ChatDock`); `+ New thread` creates a Thread pre-bound to `project.id` and `Purpose (project:<id>)`.
2. **`ChatDock`**:
   - When invoked via `⌘J` on `/w/:wsId/p/:projectId`, newly created Threads default to `projectId` and bind that Project's `SpaceOverview` by default.
3. **`ThreadsMenu.tsx`**:
   - Displays subtle Project label on Threads belonging to a Project and supports quick filter (`All` / `This project` when active Thread has a `projectId`).
4. **`Composer.tsx` & `InvokePalette.tsx`**:
   - Adds `Threads` group to `@` mention palette when the active Thread belongs to a Project.
   - Lists only sibling Threads in the same `projectId` (`candidate.id !== activeThread.id`, non-archived). Selecting one inserts an explicit `@thread` chip backed by `SourceKind: 'thread'`.

---

## 4. File-by-File Change Plan

| File | Action | Concrete Changes |
| --- | --- | --- |
| `src/lib/space-overview.ts` | Modify | Export `SPACE_OVERVIEW_PATH`, `SpaceOverviewFile`, request/response wire types & validators. |
| `server/routes/spaceOverview.ts` | Create | Implement `GET / PUT /api/space-overview` with B1 auth, safe path segments, project ownership check, atomic `tmp + rename`, 20-revision cap, and `409` optimistic lock. |
| `server/router.ts` | Modify | Wire `createSpaceOverviewRouter(db, config, sessionSource)` on `SPACE_OVERVIEW_PATH`. |
| `src/state/spaceOverview.ts` | Modify | Add `local | api` dual-mode backing matching `src/state/chat.ts`; key state by `project:<projectId>` when present, else `workspace:<wsId>`; handle `409` cleanly. |
| `src/pages/ProjectDetail.tsx` & `src/pages/projectDetail.module.css` | Modify | Render shared **Project Threads** section + `+ New thread` action in this Project. |
| `src/pages/chat/ChatDock.tsx` (or host) & `ChatPage.tsx` | Modify | Read route `projectId` / query `?thread=<id>` so opening a Thread from `ProjectDetail` lands directly in that Thread; inherit `projectId` for new dock Threads. |
| `src/pages/chat/ThreadsMenu.tsx` | Modify | Show Project tag and optional project filter. |
| `src/pages/chat/Composer.tsx` & `InvokePalette.tsx` | Modify | Populate `@thread` candidates for same-Project sibling Threads; allow binding/removing them like any other explicit source. |

---

## 5. Verification & Test Plan

| Verification | Target & Assertions |
| --- | --- |
| `server/routes/spaceOverview.test.ts` *(new)* | (1) `401` unauthenticated, `403` non-member workspace, `404/403` mismatched `projectId`, `400` traversal segment; (2) `GET` returns default empty overview before first write; (3) `PUT` writes real `space-overview.json` on disk, bumps `version`, caps `revisions` at 20; (4) stale `expectedVersion` returns `409`. |
| `src/state/spaceOverview.test.ts` *(new or extended)* | Verifies `project:<id>` vs `workspace:<id>` isolation, L1 write-back + rollback round-trip against mocked `/api/space-overview`. |
| Cold-reopen & cross-browser check | Edit `SpaceOverview` via L1 `WriteBackMenu` in Thread A → reload/open in second browser session → Thread B in the same Project sees exact updated `SpaceOverview` vN and can `@thread` reference Thread A. |
| Visual inspection | Verify `ProjectDetail` **Project Threads** section, `ThreadsMenu` Project badge, and `Composer` `@thread` picker in `dark`, `warm`, and `light` themes at `1440×900`. |

---

## 6. Todo List

- [ ] Add `SPACE_OVERVIEW_PATH` and wire validators to `src/lib/space-overview.ts`.
- [ ] Implement `server/routes/spaceOverview.ts` (B1 auth, atomic JSON write, 20 revisions, `409` conflict) and mount in `server/router.ts`.
- [ ] Add `server/routes/spaceOverview.test.ts` covering auth, traversal guard, atomic persistence, revision cap, and `409`.
- [ ] Upgrade `src/state/spaceOverview.ts` to `local | api` dual-mode with `projectId`-first resolution.
- [ ] Add shared **Project Threads** section to `src/pages/ProjectDetail.tsx` and `src/pages/projectDetail.module.css`.
- [ ] Wire `ChatPage.tsx` (`?thread=<id>`), `ChatDock` (inherit `projectId`), and `ThreadsMenu.tsx` (Project badges/filter).
- [ ] Expose same-Project `@thread` candidates in `Composer.tsx` / `InvokePalette.tsx` and verify end-to-end binding with `contextResolver.ts`.
- [ ] Run `npm run check`, targeted `eslint`, `npm test`, and browser visual review across `dark` / `warm` / `light`.

---

## 7. Exit Criteria

1. `SpaceOverview` edits via L1 write-back or `PurposePanel` persist to `space-overview.json` on disk and survive server restarts and cross-browser reloads.
2. Two Threads inside the same Project share one `SpaceOverview`, appear together under `ProjectDetail`, and can explicitly cross-reference each other via `@thread` without automatic cross-injection.
3. All unit/route tests pass and visual craft matches `themes.css` across `dark`, `warm`, and `light`.
