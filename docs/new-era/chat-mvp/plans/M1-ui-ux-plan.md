# M1 Plan — Chat / Thread UI/UX Complete Refactor

**Date:** 2026-12-22
**Parent:** [INDEX.md](INDEX.md) · [MVP-BOUNDARY-SPEC.md](../MVP-BOUNDARY-SPEC.md)
**UI language `[C]`:** English
**Scope rule:** Visual & UX craft refactor **plus** the minimal local state/contracts needed so every visible control is genuinely interactive. No server DB migration or ablation run yet (those belong to [M2](M2-runtime-ablation-plan.md)).

---

## 1. Visual & spatial direction

**Core principle:** Quiet Computationalism using existing [themes.css](../../../../src/styles/themes.css) — replace dense `1px` border boxes with the 5-step surface ladder:

| Layer | Token | Used for |
| --- | --- | --- |
| Thread sidebar | `--bg-rail` | Left thread list, archive fold, search/new |
| Main reading canvas | `--bg-paper` | Header backdrop, reading column, empty landing |
| Right Inspector / quiet cards | `--bg-surface` | Bindings, budget summary, `SpaceOverview`, user turn tint |
| Elevated interactive objects | `--bg-elevated` + `--rim` | Single floating Composer, code blocks, snapshot drawer, popovers |
| Floating menus | `--bg-float` + `--shadow-float` | `@` invoke palette, context picker, model menu, L1 write-back menu |

Check all three themes (`dark`, `warm`, `light`). `dark` gets `.glass` translucency on floating layers only; `warm` stays paper; `light` stays crisp flat white.

### Layout (independent `/chat`)

```text
┌───────────────┬─────────────────────────────────────────┬──────────────────────┐
│ Threads       │ Header: Title · Project tag · Actions   │ Inspector (toggle)   │
│  + New thread │─────────────────────────────────────────│  Context & Budget    │
│  Filter       │                                         │   14.2k / 32k chars  │
│  Active…      │  Reading column (max 720px)             │   • spec.md   v3  ok │
│  ───────────  │   You: subtle left rail / surface tint  │   • api.md    v1  !  │
│  Archived (n) │   Assistant: prose width, clean rhythm  │                      │
│               │     Foot: model · 1.2s · 3 bound · ⚠    │  Purpose Space (v4)  │
│               │     Actions: Copy · Retry · Purpose ·   │   Purpose            │
│               │              Snapshot · Save note       │   Current Focus      │
│               │                                         │   Open Work (2)      │
│               │  ┌───────────────────────────────────┐  │   Next Focus         │
│               │  │ [chips…]          14.2k / 32k     │  │   [Edit] [History]   │
│               │  │ Message…  @ to reference          │  │                      │
│               │  │ [+]  [model ▾]           [↑ / ■]  │  │                      │
│               │  └───────────────────────────────────┘  │                      │
└───────────────┴─────────────────────────────────────────┴──────────────────────┘
```

- **Landing state (0 messages):** same header + centered quiet headline + **same floating Composer** positioned comfortably below center (no torn `border-top` bar); transitions smoothly to bottom-docked once the first turn exists.
- **`ChatDock` mode:** no 3-column squeeze. Keeps the 2-part layout (header + stream + floating Composer) with a single compact header toggle (`Context · Purpose`) that expands an inline overlay drawer inside the dock.

---

## 2. Executable units

### M1-1 · Shell, Tokens, Sidebar & Inspector Frame

**Files:**
- `src/pages/chat/chat.module.css` (refactor surface ladder, remove unnecessary `1px` borders, unify landing/active Composer frame, fix hover rules)
- `src/pages/chat/ChatPage.tsx` (add `+ New thread`, inline rename, archive/restore toggle, optional project label, **fix broken delete button hover** where `.convDelete` was a sibling of `.convRow`)
- `src/pages/chat/ChatCore.tsx` (clean header, **remove out-of-scope `Extract artifacts` button & landing link**, add Inspector toggle button, add `ChatDock` compact drawer toggle)
- `src/pages/chat/ThreadInspector.tsx` (**new**) — right rail container with two clean sections: `Context & Budget` and `Purpose Space` (populated by M1-2 / M1-4)
- `src/state/chat.ts` (add minimal client-side fields/actions if missing: `renameConversation`, `archiveConversation`, `projectId?: string | null`, `archivedAt?: string | null`)

**Acceptance:**
- Hovering any sidebar row reveals Delete (and Rename/Archive) reliably.
- Creating, renaming, archiving, and restoring a Thread works and survives page reload.
- `Extract artifacts` is no longer shown in MVP Chat header or empty state.
- Responsive behavior: Inspector defaults open at `>= 1120px`, collapses to a header toggle below `1120px`, never breaks `ChatDock` (`300–640px`).
- All three themes (`dark` / `warm` / `light`) look cohesive with zero unstyled gaps or harsh double borders.

---

### M1-2 · Single Floating Traditional Composer & Budget Gate

**Files:**
- `src/pages/chat/Composer.tsx` (refactor into single floating `--bg-elevated` card; **restore `+` button in draft mode**; **fix `setWorkspace` dropping `ws.id`**; remove hardcoded `"retrieval is not implemented in this build"` from workspace/note/file/board items — keep honest `"reference only · not read"` strictly on `integration` items)
- `src/pages/chat/BudgetGate.tsx` (**new**) — inline expandable panel above the input (no modal, per D-047) shown only when bound context exceeds `CONTEXT_MAX_CHARS` (`32_000` default)
- `src/lib/context-budget.ts` (**new**, pure) — estimates character counts per bound source, detects over-budget state, formats truncation ranges (`chars 0..N of total`), tested with Vitest
- `src/pages/chat/chat.module.css` (composer card, chip pills, quiet budget meter, inline gate)

**Exact traditional Composer shape `[C]`:**
- **No** `Non-goals`, `Unknowns`, or extra structured form slots.
- Top chip row collapses when empty; `+` add-context control sits cleanly in the bottom toolbar (visible in **both** draft and active states — **exactly one** `[data-context-add]` control).
- Subtle `14.2k / 32k` meter in toolbar (muted normally, `--warn` past 80%, `--error` when over budget).
- When over budget, Send is blocked until the user acts inline: **Remove source**, **Select range** (start/end char or line slice), or **Truncate to fit** (records explicit `truncationReason`).
- Preserve `@` invocation palette (`InvokePalette.tsx`) and keyboard flow (`Enter` send, `Shift+Enter` newline, `↑/↓/Tab/Esc` inside palette).

**Acceptance:**
- Zero double-container bottom bar; smooth visual match between landing and active states.
- Binding in draft mode works via both `+` button and `@` mention, and persists on first send.
- Workspace selection binds by real `ws.id`, never colliding on duplicate names.
- Triggering over-budget expands inline gate; all three resolution actions work and visibly update the meter.

---

### M1-3 · Reading Stream Typography, Snapshot Panel & Drift UI

**Files:**
- `src/pages/chat/ChatCore.tsx` (move Regenerate to assistant turn actions with proper retry icon; replace `dev endpoint` footer string with clean `provider/model · 1.2s · N bound`; add inline expandable `SnapshotDrawer` trigger & `Source updated` amber badge when source version drifts; add `Write to Purpose` and `Save as note` action slots)
- `src/pages/chat/SnapshotView.tsx` (**new**) — inline disclosure showing immutable `ContextSnapshot` entries: name, kind, captured `sourceVersion`, current version (if drifted), truncated badge + `truncationReason`, `unreadReason`, and expandable excerpt preview
- `src/pages/chat/CodeBlock.tsx` (tighten header craft, replace `"A real note in your library"` dev-sounding line with concise `"Saved to Notes"`)
- `src/pages/chat/chat.module.css` (refined prose measure, headings, lists, blockquotes, tables, user turn left-rail/tint, quiet metadata row, hover/focus-revealed actions)

**Note on M1 data:** Before M2 wires full payload assembly, `SnapshotView` renders real `ContextSnapshot` records constructed from the local store on send (or honestly says `"No snapshot captured on this older message"` for legacy messages — never fakes a snapshot).

**Acceptance:**
- Reading stream reads like an editorial research document in `dark`, `warm`, and `light`.
- Assistant actions (`Copy`, `Regenerate`, `Snapshot`, `Write to Purpose`, `Save as note`) are calm at rest, clear on hover/focus.
- Drifted message displays subtle amber `Source updated` pill comparing captured vs current version.
- Legacy messages without snapshots degrade honestly.

---

### M1-4 · Purpose Space Section & L1 One-Click Write-Back UI

**Files:**
- `src/lib/space-overview.ts` (**new**, pure) — TypeScript contract + validation + version bump + revert helpers matching [MVP-BOUNDARY-SPEC.md §4.3](../MVP-BOUNDARY-SPEC.md)
- `src/state/spaceOverview.ts` (**new**) — thin local store (`thylas:space-overview:v1`) storing `SpaceOverview` + revision history (last 20) keyed by `workspaceId` (+ optional `projectId`). Designed with the same seam as `state/chat.ts` so M2 swaps/syncs to local file `space-overview.json` without changing UI components
- `src/pages/chat/PurposePanel.tsx` (**new**) — renders inside `ThreadInspector`:
  - Four fields: `Purpose`, `Current Focus`, `Open Work` (checkbox open/done + remove), `Next Focus`
  - Header shows `vN` + `Bind to thread` toggle button (binds as `kind: 'purpose'`)
  - `Edit` inline form + `History` list with one-click `Restore vX`
  - Provenance link under last updated item (clicking jumps to originating Thread/message)
- `src/pages/chat/WriteBackMenu.tsx` (**new**) — lightweight popover on assistant messages (uses selected text if any, otherwise whole message/first prompt choice) with 3 deterministic L1 actions:
  - `Set as Current Focus`
  - `Add to Open Work`
  - `Update Purpose / Next Focus`
  - Inline 5-second toast/bar inside the message: `Saved to Purpose v5 · Undo` (zero LLM call)

**Acceptance:**
- Full L1 loop works end to end in the browser: `Bind Purpose → Ask → Click Write to Purpose → Inspector updates to vN+1 with provenance link → Undo/Restore works → Reload preserves all state`.
- No modal dialogs anywhere; no extra LLM calls triggered by L1 actions.

---

## 3. M1 exit gate & test updates

1. **Automated:** `npm run check`, `npm run lint`, `npm test` (including new unit tests for `context-budget.ts` and `space-overview.ts`) all green.
2. **E2E (`scripts/ui-checks.mjs`):** update the selectors listed in [INDEX.md §4](INDEX.md) (`dev endpoint` footer, draft `[data-context-add]`, and `Extract artifacts` removal ruling) and add checks for:
   - sidebar hover delete / rename / archive;
   - over-budget inline gate blocking send until resolved;
   - L1 write-back incrementing version + undo + reload persistence.
3. **Visual review:** capture screenshots at `1440px` (3-column), `1024px` (collapsed Inspector), and `ChatDock` (`400px`) across `dark`, `warm`, and `light` themes; verify landing + active + snapshot-expanded + Purpose-history states.
