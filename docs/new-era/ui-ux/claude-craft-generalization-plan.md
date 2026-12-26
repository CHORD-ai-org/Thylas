# Cross-App UI/UX Generalization Plan — Claude.ai Calm & Dark Craft

**Date:** 2026-12-23
**Status:** `[P]` Executable design & engineering plan (no code changed in this planning round).
**Visual anchors:**
- Approved `/chat` single-canvas flagship (`final_step_59.png` — Claude.ai calm, Newsreader serif, single floating Composer, on-demand Threads & Purpose Space)
- Material library dark reference (`clipboard-2026-12-15T12-38-22-113Z-7210d951.jpg` & [material-library-replan.md](material-library-replan.md))
- Measured design discipline ([clawsgo-benchmark.md](clawsgo-benchmark.md) & [dark-texture-analysis.md](../../design/dark-texture-analysis.md))

---

## 0. Goal & Scope Boundary

**Goal:** Generalize the visual craft, spatial serenity, and control restraint achieved on `/chat` across every surface in Thylas — **without rewriting business logic, changing backend contracts, or introducing fake controls**.

**What this plan does:**
- Eliminates multi-column admin clutter, nested box-in-box borders, noisy uppercase headers/prototype banners, and inconsistent button/input styles.
- Consolidates shared primitives first (`Wave 0`), then upgrades every page in prioritized waves (`Wave 1` → `Wave 5`) with per-wave visual verification in `dark`, `warm`, and `light`.

**What this plan explicitly does NOT do:**
- No new CSS framework (keep CSS Modules + existing `src/styles/themes.css` / `tokens.css` / `typography.css`).
- No product boundary changes, no WAM/GSC/pipeline additions, no invented capabilities.
- Keeps English UI copy consistent across existing English routes (unless explicitly overridden per route, e.g. `material-library-replan.md` language decision — flagged in §5).

---

## 1. The 6 Generalizable Craft Laws (Extracted from `/chat` & Screenshots)

Every page refactored under this plan must obey these six laws:

| # | Law | Concrete CSS / UX Rule | Anti-Pattern to Eliminate |
| --- | --- | --- | --- |
| **L1** | **Single Uninterrupted Canvas** | Beside App Rail (`--bg-rail`), default to **one** serene canvas (`--bg-paper`). Secondary lists, filters, and inspectors open **on demand** (opaque floating popover or clean slide-over sheet). | Permanent 3–4 column layouts (`Files` tree + detail panel, `Notes` middle rail, `User` boxed sub-rail). |
| **L2** | **Surface Ladder Over Wireframe Borders** | Build depth with `--bg-paper → --bg-surface → --bg-elevated → --bg-float` + subtle `--rim` / `--shadow-float`. Hairlines (`--line`) only divide major panes or long list rows. | Drawing `1px solid` frames around every card, pill, input, button, and nested box (`User`, `Coworkers`, `Overview` dashed box). |
| **L3** | **Editorial Type Hierarchy** | Page titles in **Newsreader 400** (`--t-page` / `--t-display`); clean Inter 400 (`14–15.5px`) for working UI; sentence-case labels; at most one quiet eyebrow where structurally needed. | Bold sans page headers, all-caps section spam (`LIBRARY`, `CHORD · COMPUTE`, `3 COWORKERS`), and persistent `"prototype data — persists in this browser"` banners. |
| **L4** | **Unified Tactile Controls** | Squircle primary action (`border-radius: 10px` or clean pill, ember `--accent` or refined surface — no blinding full-white slabs in dark); borderless hover-tinted secondary buttons; opaque `--bg-float` popovers; calm `0.42` borderless disabled buttons. | Blinding white buttons (`+ Create Coworker`), raw underlined links (`Run something`, `View history`), native harsh `<select>` boxes, bleed-through translucent dropdowns. |
| **L5** | **Zero Duplicate Chrome & Zero Box-in-Box** | Show each list/state once. Detail panels use flat editorial sections separated by whitespace and hairlines — never a bordered card inside a bordered card. | `UserPage` outer box → inner 2-col box → nested plan box; `Coworkers` black square framed inside bordered card. |
| **L6** | **Three-Theme Parity (`dark` / `warm` / `light`)** | Dark is flagship; Warm Paper (Claude warm tone) and Light (crisp neutral white) inherit identical spacing, radii, and calm restraint solely via `themes.css`. | Hardcoded hex colors or dark-only shadows leaking into warm/light. |

---

## 2. Current-State Audit Across App Surfaces (Verified from Screenshots & Code)

| Surface | Key Visual Defects Observed | Target Transformation |
| --- | --- | --- |
| **Shared Shell & Primitives** (`ui.module.css`, `shell.module.css`) | `.work` ground (`--bg-app`) differs slightly from `/chat` (`--bg-paper`); disabled `.button` keeps a visible hairline box; `.pageEyebrow` forces uppercase noise on every screen; `.rail` has a heavy right hairline + busy workspace indicators. | Unify canvas ground, soften disabled/ghost buttons, make `PageHead` calm Newsreader-first without mandatory uppercase eyebrow, tighten popover/input tokens. |
| **Overview** (`overview-dark.png`) | Centered bold sans greeting (not Newsreader in older shot); dashed wireframe `+ New workspace` box; bordered workspace cards; dense inline `answer` bordered pills. | Calm Newsreader greeting + Claude-tactile intent box; borderless surface-stepped workspace tiles; quiet ember state accents; clean negative space. |
| **Files / Material Library** (`Files.tsx`, `material-library-replan.md`) | Permanent 208px left folder tree + right detail panel + top hint copy + card meta below cards. | Full-width dark library grid matching founder screenshot: clean single toolbar, 5 filter chips, borderless square cover cards (`aspect-ratio: 1`, title inside top-left, crisp icon / real image fill), click card → detail. |
| **Notes** (`Notes.tsx`) | Permanent middle list column squeezes the reading/writing canvas (same multi-column flaw `/chat` had). | Single serene document canvas (Newsreader prose), note list moved into a clean top-left switcher popover / toggleable drawer just like `ThreadsMenu`. |
| **Coworkers** (`coworkers-grid-dark.png`) | Pure-black avatar square framed inside a bordered gray card; blinding white `+ Create Coworker` button & segmented pill; noisy `LIBRARY` + `prototype data` banners. | Clean borderless gallery cards on `--bg-surface` with unified seamless avatar framing; subtle segmented filter; calm ember/elevated create action. |
| **Artifacts & Skills** (`thylas-artifacts-grid.png`, `Skills.tsx`) | Uppercase eyebrow + prototype disclaimer + boxed `<select>` filters + dense bordered pills (`STRUCTURAL`, `CONCEPT`). | Unified filter chips (matching Files/Chat), borderless surface-lifted rows/cards, calm sentence-case metadata badges, slide-over detail inspection. |
| **Projects & WorkspaceHome** (`Projects.tsx`, `ProjectDetail.tsx`, `WorkspaceHome.tsx`) | Mixed card borders and legacy toolbar spacing. | Single-canvas project cards with quiet health dots (ember/ok/warn), slide-over connection drawer, Newsreader page header. |
| **Boards, Processes, Recently** (`Boards.tsx`, `Processes.tsx`, `Recently.tsx`) | Boxed list chrome and rigid split panes. | Calm list rhythm (40px/56px rows on hover tint, no cell borders), slide-over run inspector, clean board toolbar floating over canvas. |
| **User & Profile** (`user-dark.png`, `UserPage.tsx`, `ProfileInit.tsx`) | Heavy outer bordered banner card + second giant bordered container holding left nav + right form + third nested `Free plan` box. | Flat Claude Settings layout: borderless left section nav directly on `--bg-paper`, spacious right settings column with clean horizontal hairlines and zero nested card frames. |
| **Compute & Connect** (`compute-dark.png`, `thylas-connect.png`) | `Connect` has **real text overlap bug** (`Coming soon` collides with `Servers and channels` on Discord / MS Teams); `Compute` uses raw underlined text links (`Run something`, `View history`) and harsh bordered `<select>`. | Fix `Connect` row flex/grid layout bug immediately; replace raw links and bordered selects with unified `Button` / popover controls; clean surface-stepped provider cards. |

---

## 3. Wave-by-Wave Implementation Roadmap

```mermaid
flowchart LR
  W0["Wave 0 · Shared Craft\ntokens · themes · ui · shell"] --> W1["Wave 1 · Core Trio\nOverview · Files · Notes"]
  W1 --> W2["Wave 2 · Workspace Rooms\nWorkspaceHome · Projects · Boards · Processes · Recently"]
  W2 --> W3["Wave 3 · Libraries\nCoworkers · Artifacts · Skills"]
  W3 --> W4["Wave 4 · Settings & Infra\nUser · Profile · Compute · Connect"]
  W4 --> W5["Wave 5 · Entry & Audit\nLogin · Onboarding · 3-Theme Sweep · E2E"]
```

### Wave 0 · Shared Craft Foundation (Highest Leverage)
**Files:** `src/styles/themes.css`, `src/styles/tokens.css`, `src/components/ui.module.css`, `src/components/ui.tsx`, `src/shell/shell.module.css`, `src/shell/palette.module.css`
- **W0-1 — Canvas & Elevation Unification:** Align `.work` background (`--bg-paper`) so every page shares `/chat`'s seamless surface beside `--bg-rail`; ensure all popovers/menus use opaque `--bg-float` + `--shadow-float`.
- **W0-2 — Button, Chip, Input & PageHead Polish:**
  - Make `.button:disabled` borderless and calm (`opacity: 0.42`, no wireframe ring).
  - Soften `.primary` in dark theme (ember `--accent` or refined elevated highlight — no full-white block).
  - Refine `.pageHead` to Newsreader `--t-page` (`30–34px`, weight 400) with generous spacing and make `.pageEyebrow` optional & quiet rather than loud all-caps.
  - Standardize reusable `.floatingMenu` / `.slideSheet` / `.tactileInput` patterns from `/chat` into `grammar.module.css` (or `ui.module.css`).
- **W0-3 — Shell Rail & TabStrip Restraint:** Refine active state, spacing, and subtle separator contrast in `Rail.tsx` / `TabStrip.tsx` / `CommandPalette.tsx`.
- **Gate W0:** `npm run check`, `npm test`, and spot-check `/chat`, `/overview`, `/user` in `dark` / `warm` / `light` with zero regressions.

---

### Wave 1 · Core Work Surfaces (`Overview`, `Files`, `Notes`)
- **W1-1 · Overview (`Overview.tsx`, `overview.module.css`):**
  - Upgrade intent box to match `/chat`'s tactile Composer feel (`20–22px` radius, calm shadow, squircle ember submit button).
  - Replace dashed `+ New workspace` box and bordered workspace cards with clean surface-stepped `--bg-surface` tiles + subtle `--rim`.
  - Clean `Continue` & `Needs you` lists (borderless hover rows, quiet amber/ember accents, no uppercase section clutter).
- **W1-2 · Files / Material Library (`Files.tsx`, `files.module.css`, new `FileCover.tsx`, `fileFavorites.ts`):**
  - Execute [material-library-replan.md](material-library-replan.md) directly: full-width square card grid (`repeat(auto-fill, minmax(180px, 1fr))`, `12px` gap, `12px` radius, `aspect-ratio: 1`), single clean toolbar, 5 filter chips (`Recommended / Favorites / Folders / Images / All`), title inside top-left, centered crisp type icon or real PNG fill, **remove permanent left folder tree, right detail panel, and top hint line**.
- **W1-3 · Notes (`Notes.tsx`, `notes.module.css`, `NoteEditor.tsx`, `NoteReader.tsx`):**
  - Remove permanent middle note-list column; introduce a Claude-style top-left `Notes ▾` floating switcher + `+` button (mirroring `ThreadsMenu`) so writing/reading owns a single serene Newsreader document canvas (`max-width: 700px`).
- **Gate W1:** Visual screenshots of `/overview`, `/w/:wsId/files`, `/notes` across `dark` / `warm` / `light` + `npm run check` + `npm test`.

---

### Wave 2 · Workspace Rooms (`WorkspaceHome`, `Projects`, `Boards`, `Processes`, `Recently`)
- **W2-1 · WorkspaceHome & Projects (`WorkspaceHome.tsx`, `Projects.tsx`, `ProjectDetail.tsx`):**
  - Newsreader titles, surface-stepped cards (no hard borders), clean connection chips with quiet status dots, slide-over connection drawer.
- **W2-2 · Boards, Processes & Recently (`Boards.tsx`, `Processes.tsx`, `Recently.tsx`):**
  - Floating board toolbar styled like `/chat`'s Composer (`--bg-float` + `--shadow-float`); calm 40px/56px row rhythm for Processes & Recently; slide-over run detail inspector instead of permanent split box.
- **Gate W2:** Visual screenshots across `dark` / `warm` / `light` + board/process/project unit tests green.

---

### Wave 3 · Libraries (`Coworkers`, `Artifacts`, `Skills`)
- **W3-1 · Coworkers (`src/pages/coworkers/*`):**
  - Eliminate black-square-inside-bordered-card framing (blend avatar canvas smoothly onto `--bg-surface` card with subtle inner rim, clean typography underneath).
  - Replace glaring white `+ Create Coworker` slab and segmented toggle with subtle elevated pills + ember active accent; remove noisy top prototype disclaimer banner (keep honest local status unobtrusively in detail/empty state only).
- **W3-2 · Artifacts & Skills (`src/pages/artifacts/*`, `Skills.tsx`):**
  - Align card grids, filter chips, and search inputs with Material Library + `/chat` craft; replace boxy native `<select>` controls with sleek floating popovers; calm detail reader in Newsreader prose.
- **Gate W3:** Visual screenshots of `/coworkers`, `/artifacts`, `/skills` across 3 themes + tests green.

---

### Wave 4 · Settings & Infrastructure (`User`, `Profile`, `Compute`, `Connect`)
- **W4-1 · User & Profile (`UserPage.tsx`, `ProfileInit.tsx`, `user.module.css`, `profile.module.css`):**
  - Remove the triple-nested card boxes (`outer banner` + `inner bordered frame` + `nested plan box`).
  - Rebuild as a calm **Claude Settings** flat layout directly on `--bg-paper`: clean borderless left section list, wide right column with Newsreader heading, crisp key-value rows separated by subtle hairlines, calm inline actions.
- **W4-2 · Compute & Connect (`src/pages/compute/*`, `src/pages/connect/*`):**
  - **Fix the `Connect` text collision bug** (`Discord` / `Microsoft Teams` status text overflowing onto description) by giving status/action columns proper flex/grid separation.
  - Replace raw underlined links (`Run something`, `View history`) and harsh bordered `<select>` elements in `Compute` with unified `Button` / popover primitives and clean surface-stepped cards.
- **Gate W4:** Visual screenshots of `/user`, `/compute`, `/connect` across 3 themes + zero layout overlaps + tests green.

---

### Wave 5 · Entry Surfaces & Full Visual Verification
- **W5-1 · Login & Onboarding (`src/pages/auth/*`, `src/pages/onboarding/*`):** Align typography, elevated sheet craft, and button tokens with the unified system.
- **W5-2 · Full Verification Gate:**
  - `npm run check`, `npm run lint` (0 errors in touched files), `npm test`, `npm run e2e` (update any stale DOM selectors honestly alongside layout changes).
  - Capture a complete `1440×900` dark + warm + light visual audit pack covering all flagship routes (`Overview`, `Chat`, `Files`, `Notes`, `Projects`, `Coworkers`, `Artifacts`, `Compute`, `Connect`, `User`).

---

## 4. Per-Wave Discipline (Preventing Another "Ugly First Draft")

1. **No multi-column creep:** Before adding any permanent sidebar or detail column to a page, ask: *"Can this be a top-bar switcher or slide-over sheet like `/chat`?"* Default answer is **yes**.
2. **Visual inspect after every wave:** Never declare a wave done on `tsc` alone — always render in browser at `1440×900` in `dark` (plus `warm` / `light` spot check) and inspect screenshots directly.
3. **Preserve functional honesty:** Every visible control works, or is cleanly `disabled` with reason, or is removed. Never break keyboard shortcuts (`⌘K`, `Enter`, `Esc`).

---

## 5. Two Small Open Decisions Before Wave 0 Starts

| ID | Question | Recommended Default `[P]` |
| --- | --- | --- |
| **Q-U1** | **UI language on `Files / Material Library`:** `material-library-replan.md` used Chinese (`资料库 / 推荐 / 收藏`), while `/chat` and every other route in Thylas are currently **English**. Keep **English across all routes** (including `Library / Recommended / Favorites / Folders / Images / All`) for unity? | **Keep English everywhere** until a formal i18n layer ships. |
| **Q-U2** | **Execution order:** Start with **Wave 0 (shared foundation) → Wave 1 (`Overview`, `Files`, `Notes`)**, or prioritize a specific page first (e.g., `Overview` + `Files` right away)? | **Wave 0 first** (small, fast, immediately improves every route), then **Wave 1**. |
