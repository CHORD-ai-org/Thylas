# Workspace home — proposal

**Status:** implemented (v1) — `src/pages/WorkspaceHome.tsx`, `workspaceHome.module.css`,
selectors in `src/data/selectors.ts`, tests in `src/data/workspaceHome.test.ts`.
**Date:** 2026-12-12
**Context:** `/w/:wsId` currently redirects straight to `/files`. A workspace has no surface of
its own; it is entered through a folder tree.

---

## 1. The question this has to answer

Today, opening a workspace drops you into a file browser. That answers "what files are in here",
which is a question people ask *third*. Before it come two others:

1. **Where am I?** — which workspace, whose is it, what does it hold.
2. **What is happening here?** — what ran, what changed while I was away, what is waiting on me
   *in this place*.

A workspace is a place, not a directory. The home is the room you walk into; Files is the filing
cabinet inside it. Landing in the cabinet makes every workspace feel like the same disk with a
different name — which is exactly the impression the current build gives when you switch between
Research and Onda Lab.

## 2. Boundary (what this screen is not)

| Surface | Owns | Does not own |
| --- | --- | --- |
| **Overview** (global) | Cross-workspace triage: what needs a person, anywhere; the live run summary | Workspace-specific material or history |
| **Workspace home** (this) | One workspace's state: what is live *here*, what changed *here*, what is on the desk *here* | Anything across workspaces; any editing; any statistics |
| **Files / Boards / Notes / Processes** | Browsing and operating one kind of material | Orientation |

Three consequences, stated as rules:

- **R1 — No cross-workspace content.** Counts, runs, events and materials are all scoped by
  `wsId`. If a row here could belong to another workspace, it does not belong on this screen.
- **R2 — Read-only.** The home opens things. It does not create, rename, run or delete. The one
  exception is the composer (ask), because that is a read of the workspace, not a change to it.
- **R3 — No metric tiles.** Three count tiles ("8 files · 2 boards · 9 processes") are allowed as
  a single line of prose; a row of stat cards is not. The previous interface review rejected a
  dashboard for the same reason: numbers without a decision attached are decoration.

## 3. The model: four bands, one object

```
┌────────────────────────────────────────────────────────────────────────────┐
│  RESEARCH · ORG · 4 MEMBERS                                    [Ask] [⋯]   │  threshold
│  Research                                                                   │
│  8 files · 2 boards · 9 processes · last touched 2h ago                     │
├──────────────────────────────────────────────┬─────────────────────────────┤
│  LIVE                                        │  CHANGED                    │
│  ┌────────────────────────────────────────┐  │  14:02  artifact · eval-log │
│  │ ● live  baseline-sweep   experiment 12m│  │  13:58  run · plan rev 2    │
│  │ 00:06 tool: eval.replay(3, 12)   4m12s │  │  11:20  file · protocol-v3  │
│  │ 00:10 artifact · eval-log.csv    88 MB │  │  09:41  note · Method rev 2 │
│  │ 00:12 estimating CI            running │  │  08:15  board · lit-review  │
│  │ [eval-log.csv] [delta.parquet] [note] │  │  …                          │
│  └────────────────────────────────────────┘  │                             │
├──────────────────────────────────────────────┴─────────────────────────────┤
│  ON THE DESK                                            6 of 12 materials  │
│  ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐         │
│  │ board  │ │  pdf   │ │  csv   │ │  note  │ │ board  │ │  md    │         │
│  └────────┘ └────────┘ └────────┘ └────────┘ └────────┘ └────────┘         │
├────────────────────────────────────────────────────────────────────────────┤
│  WAITING ON YOU · 1                                                         │
│  which section should hold the counter-evidence?   baseline-sweep · answer  │
└────────────────────────────────────────────────────────────────────────────┘
```

### Band 1 — Threshold (head)

`PageHead` + one line of prose.

- **Eyebrow:** scope and membership — `RESEARCH · ORG · 4 MEMBERS` or `ONDA LAB · ONLY YOU`.
  Derived from `Workspace.scope` / `members`. This is the one place the difference between a
  personal and an organisational workspace is legible before you act.
- **Title:** the workspace name, 30px serif (`--t-page`). No "Welcome to" prefix.
- **Sub-line:** counts + last-touched, as a sentence: `8 files · 2 boards · 9 processes · last
  touched 2h ago`. Counts come from `ws.counts`; last-touched is the newest timestamp across the
  workspace's material.
- **Actions:** `Ask` (opens the composer focus, same contract as Overview) and `More` (menu:
  rename / delete — the operations that already exist in `state/workspaces`). Nothing that is not
  wired appears here.

### Band 2 — Live, and Changed (the object + the ledger)

Two columns, 1fr / 340px — the same split Overview uses, so the two screens read as one product.

**Live (left).** The most alive thing in this workspace, in this order of preference:

1. a run currently `running` → a **slim console**: state, name, type, elapsed; the last three
   events with mono times; the run's first three outputs as small covers; `Open run`.
2. else a run `needs_input` → the same console, state in accent, the question as the last row,
   `Answer`.
3. else the most recent `succeeded`/`failed` run → state, finished time, outputs, `Open run`.
4. else (no runs at all) → **an honest blank**: `Nothing has run in this workspace.` + the reason
   runs are created elsewhere (WAM), not a fake button.

This is deliberately *not* Overview's full console: three events, not seven; no stack sheet, no
glow. Overview is the front page of the whole product; this is a room.

**Changed (right).** A ledger, not a feed: the last 8 events in this workspace, one per line.

- Grid: `time (mono, tabular)` · `kind mark (4px, tinted)` · `what` · `where (mono, ink-3)`.
- Kinds: `file`, `note`, `board`, `run`, `artifact` — five marks, the same tint language the covers
  use, so a CSV event and a CSV cover are the same colour.
- Times are relative (`2h ago`) in the ledger's left column? **No** — absolute `HH:MM` for today,
  `Mon 14:02` before that, mono and tabular. Relative time in a 8-row list turns into "2h ago, 2h
  ago, 2h ago" and stops being a ledger.
- Rows are links to the object. No grouping headers; the kind mark is the grouping.
- **Empty:** `Nothing has changed here yet.`

### Band 3 — On the desk

The workspace's material, as objects rather than rows: the **6 most recently touched items across
kinds**, rendered with `ArtifactCover` at `md`, name under it, kind + age in mono.

- Ordering: last touched, descending. No pinning in v1 (pinning needs persisted per-user state;
  see §8).
- Mixed kinds are the point: a workspace is boards *and* files *and* notes. Showing only files
  here would make this a second Files page.
- `6 of 12 materials` in the section label's aside; the `6` links to Files in grid view.
- **Empty:** one sentence + the truth about creation (`Adding files is available from Files; boards
  are samples in this build.`).

### Band 4 — Waiting on you (conditional)

Only rendered when this workspace has runs in `needs_input`. One row per decision: the question,
`run name · capability`, and the state chip. This is the one band that can be absent, and absence
is the good state — no "all clear" banner.

## 4. Navigation and state changes

| # | Change | Detail |
| --- | --- | --- |
| N1 | **`/w/:wsId` renders the home** instead of redirecting to Files | `WorkspaceRedirect` is replaced by `WorkspaceHomePage`; `/w/:wsId/files` and the other rooms keep their routes |
| N2 | `workspaceRoom()` learns a `home` room | pathname exactly `/w/:wsId` → `home`; switching workspace from home lands on the other workspace's home; from an object detail it keeps today's behaviour (falls back to `files`) |
| N3 | The room is a tab | opening a workspace from the rail opens/reuses a `workspace` tab labelled with its name; the home is the tab's root, so `Home` is the breadcrumb root on every room |
| N4 | Rail behaviour unchanged | the workspace row still opens `routes.workspace(id)` — which now lands on the home, not Files |
| N5 | Palette gains `Go to <workspace>` semantics | existing entry keeps working; its target becomes the home |

Deep links are unaffected: `/w/x/files`, `/w/x/boards/:id` and every object route still resolve.

## 5. Data

All read-only, all from existing selectors; two additions, both pure functions in
`src/data/selectors.ts`:

```ts
/** Newest material timestamp in a workspace, for "last touched". */
export function lastTouched(wsId: Id): string | null

/** The workspace's material, newest first, across files, boards, notes. */
export function deskItems(wsId: Id): Array<{ kind: 'file' | 'board' | 'note'; id: Id; label: string; when: string; cover: CoverKind }>

/** The run this workspace should show: running → needs_input → newest finished → null. */
export function primaryRun(wsId: Id): Process | null
```

The ledger needs an event stream that does not exist yet. Two options, and this document picks the
second:

- **A.** Derive from `RECENT` (cross-workspace, 8 items) — too thin, and it is already global.
- **B.** Build `workspaceEvents(wsId)` from the objects' own timestamps (`FILES.updated`,
  `BOARDS.updated`, `NOTES.updated`, `PROCESSES[].started`) plus run artifacts, sorted descending.
  Pure derivation, no new storage, honest: every row names a real object.

## 6. States

| State | What the person sees |
| --- | --- |
| Workspace has runs and material | the four bands above |
| No live run, finished ones exist | console shows the newest finished run, state `succeeded` / `failed` |
| Nothing has run | left column is one sentence; right column still shows material changes |
| Empty workspace (new) | threshold + one paragraph: what a workspace is for, what to do first, and the honest limit that boards are samples |
| Workspace deleted while open | the route's existing tombstone behaviour: one sentence, tab stays |
| Narrow (<1160) | bands stack: threshold, live, changed, desk, waiting |
| Reduced motion | no entrance animation; the live dot stops pulsing (already global) |

## 7. Implementation plan

| Step | Work | Gate |
| --- | --- | --- |
| 1 | Routes + room model (`home` room, tab label, breadcrumb root) | existing `journeys.mjs` stays green; deep links unchanged |
| 2 | Selectors (`primaryRun`, `deskItems`, `lastTouched`, `workspaceEvents`) + unit tests on the derivations | `vitest` for the six ordering/scope cases |
| 3 | Threshold + Live + Changed | new e2e: home renders at `/w/:id`; ledger rows all belong to `wsId`; a workspace with no runs shows the honest blank |
| 4 | Desk + Waiting + empty states | e2e: desk shows 6 covers, mixed kinds; waiting band absent when nothing waits |
| 5 | Craft pass with the same rubric (hierarchy, surface, rhythm, accent budget) | screenshots in three themes; `ui-checks` extended, not loosened |

Estimated surface: one new page component + one module CSS (~450 lines), four selectors, a route
swap, two e2e blocks. No backend, no new dependency.

## 8. Alternatives considered

| Option | Why not |
| --- | --- |
| **Stat dashboard** (files / runs / credits tiles) | The number of files is not a decision. Reads as a generic SaaS console and contradicts §2 R3. |
| **Chat-first landing** (composer as the whole page) | Thylas is not a chat product; WAM owns intent. A chat box on a room's front door promises more than the room can do. |
| **Project board as the landing** | Projects are server-backed and may be absent; making the landing depend on them means the product's front door is empty when the database is. Projects stay one room deeper. |
| **Pinned desk in v1** | Pinning is per-user state that must persist and sync; it doubles the storage decision for a screen nobody has used yet. Ship last-touched, measure, then decide. |
| **Reuse Overview's full console** | Two screens with the same object and the same size makes the product feel like one screen repeated. Slim console here, full console there. |

## 8b. What shipped, and where it differs from the plan

| Planned | Shipped |
| --- | --- |
| Absolute clock times in the ledger | **Ages** (`4m ago`, `yesterday`). The seed data has no timestamps for files, boards or runs — only age strings — and inventing a clock time from `yesterday` would be a lie about precision. `ageMinutes()` is the single function to replace when the backend returns real times. |
| Ledger includes `artifact` rows | **No artifact events.** An artifact has no time of its own; stamping it with its run's start would claim it was produced when the run began. |
| `Ask` + `More` in the threshold | **No actions.** The page is read-only, and a `More` menu needs a rename form that does not exist. `All files` at the foot is the one way onward. |
| Waiting band always when runs wait | **Deduped**: the waiting run is excluded when the console already shows it, so one decision never appears twice on one page. |
| — | **A waiting run leads the console with its question** in serif, instead of one log row among three. If a page has one urgent line, that line is not a row. |
| Breadcrumb root links home on every room | **Files only** (`Research` → `/w/x`). Boards, Processes and Notes have the `Home` tab in the strip; their own breadcrumbs are a follow-up. |

Decisions taken while implementing:

- **Everyone lands on the home** (§9 question 1). `switchWorkspace` from outside a workspace now
  returns `/w/:id`; inside a workspace it keeps the room. The unit test and the e2e check were
  re-cut to this contract.
- **`last touched` includes runs**, because a run is the loudest thing that can happen to a place.
- **The room root is a room**: `workspaceRoom('/w/x') === 'home'`, and the strip gained a `Home`
  tab, otherwise the workspace's own front page would be unreachable from inside its tabs.
- **`Board.updated` is a string**, not a timestamp — the desk sorts on the parsed age and puts
  anything unrecognised last rather than pretending it is recent.

Gates at hand-off: `vitest` 734 passed (15 new), `ui-checks` 388/388 (4 new home checks + 2
re-cut), `journeys` 18/18, `tsc` clean, build clean. Screenshots: `.workbuddy/shots/home/`.

## 9. Open questions

1. **Is landing on the home the right default for everyone, or only for workspaces with something
   live?** A person who opens a workspace to grab a file pays one extra click; a person who opens
   it to resume work saves several. The proposal says always land on the home, because a place
   needs a front door — but this is a preference, not a fact.
2. **Does "last touched" include runs?** A workspace where nothing was edited but a run produced
   artifacts should look alive. Proposal: yes — artifacts count, and the desk shows their files.
3. **What is the home's empty state allowed to offer?** Creating files is wired (browser upload);
   creating boards is not. The empty state must not offer a board button it cannot honour.
