# Thylas Overall UI/UX Elevation Plan — From Clean Functional to Flagship Craft

**Date:** 2026-12-25
**Status:** `[P]` Master Elevation Plan *(规划文档，确认优先级与 2 个开放决策后按阶段落地)*
**Baseline Achieved:** Waves 0–5 Claude.ai Single-Canvas Generalization (`e1c67580`) + Overview Redesign
**Companion Specs:** [claude-craft-generalization-plan.md](claude-craft-generalization-plan.md) · [Coworker Detail UI v2.0](../development/coworkers/DETAIL-UI-DESIGN.md) · [Avatar Visual System](../development/coworkers/AVATAR-VISUAL-SYSTEM.md) · [themes.css](../../src/styles/themes.css)

---

## 0. Why a Second-Tier Elevation Now?

Waves 0–5 solved the **hygiene problems**: unified `--bg-paper`, eliminated double borders, cleaned up dark/warm/light themes, and fixed broken overlaps. Thylas now looks **clean and usable**.

Moving from **"clean & usable" (Tier 1)** to **"memorable flagship craft" (Tier 2 — Linear / Claude / Raycast / Arc standard)** requires solving a completely different layer of details (**细枝末节**):
1. **Materiality & Micro-Physics**: Dark cards currently read as flat matte grey; tabs teleport; actions (copy, save, archive, pause) give zero tactile toast + undo feedback; native OS `<select>` and `title=""` tooltips break immersion.
2. **Visual Signatures & Living Artifacts**: `CoworkerAvatar.tsx` still draws only **3 nearly identical 48×48 hair paths** over 1 face path — making every Coworker look like the same clone. `Recently.tsx:19` hardcodes a `pdf` icon for every file regardless of format. Empty states are bare one-liners (`"No work items yet."`).
3. **Interactive Depth on Hero Surfaces**: `CoworkerDetail` still runs the legacy boxed-in `<ChatCore embedded />` instead of the newly designed **Living Desk + 3 Visual Lenses**; `Recently` lacks temporal buckets (`Today / Yesterday / Earlier`), keyboard navigation, and hover context; `⌘K` lacks rich object previews and Coworker/Thread jumping.

---

## 1. Master Architecture: Six Elevation Tracks

```mermaid
flowchart LR
  T1["Track 1 · Materiality,\nMotion & Global Primitives\n(Toast · Tooltip · Select · Rim)"]
  T2["Track 2 · Coworker Avatar\nGeneration Pipeline\n(Parametric Vector + AI Portraits)"]
  T3["Track 3 · Coworker Flagship\nLiving Desk + 3 Visual Lenses\n& Commissioning Studio"]
  T4["Track 4 · Daily Surfaces\nRecently · Covers · Overview\nChat · Notes Micro-Polish"]
  T5["Track 5 · Shell, ⌘K &\nKeyboard-First Craft"]
  T6["Track 6 · 3-Theme Pixel\nQA & Craft Gate"]

  T1 --> T2
  T1 --> T4
  T1 --> T5
  T2 --> T3
  T3 --> T6
  T4 --> T6
  T5 --> T6
```

---

## 2. Track-by-Track Deep Specification

### Track 1 · Materiality, Micro-Motion & Global UI Primitives *(Highest Cross-App Leverage)*

Elevates **every single screen** simultaneously before touching page-specific layouts.

| Unit | Files | Concrete Craft Upgrade |
| --- | --- | --- |
| **E1-1 · Tactile Surface Materiality** | `src/styles/themes.css`, `src/styles/tokens.css`, `src/styles/base.css` | Add directional top-edge inner highlight token (`--rim-top: rgba(255,255,255,0.065)` in dark, subtle inner light in warm/light) for elevated cards, floating composers, and popovers; refine `--shadow-float` multi-stop optical shadows; add optional ultra-subtle (`1.5%`) warm paper grain on `warm` theme hero surfaces. |
| **E1-2 · Micro-Motion Grammar** | `src/styles/base.css`, `src/styles/grammar.module.css` | Standardize 4 crisp state transitions (strictly `<= 220ms`, zero gratuitous bounce, 100% `prefers-reduced-motion` compliant): (1) tactile button active press (`scale(0.985)`), (2) floating menu/popover reveal (`opacity + translateY(3px) + scale(0.98)`), (3) smooth sliding active tab/pill indicator, (4) slide-over drawer & route entrance cadence. |
| **E1-3 · Global Toast & Undo Stack** | `src/state/toast.ts` *(new)*, `src/components/ToastStack.tsx` *(new)*, `src/shell/AppShell.tsx` | Quiet bottom-right opaque `--bg-float` notification stack (`max 3` visible, auto-dismiss `3.5s`, pause on hover) with optional inline **`Undo`** button — wired to Copy, Save as Note, Archive, Pause/Resume, L1 Purpose write-back, and Avatar apply. |
| **E1-4 · Custom Tooltip, Popover Select & Skeletons** | `src/components/ui.tsx`, `src/components/ui.module.css` | (1) `<Tooltip label shortcut="⌘J">` replacing every harsh OS `title="..."` tooltip; (2) `<SelectMenu>` custom floating dropdown replacing every remaining native `<select>` (e.g., `CoworkerConfig`, `Compute`, `Artifacts`, `Skills`); (3) `<Skeleton>` shimmer bars for async API loading states (`ProjectDetail`, `Coworkers`, `Files`); (4) elevated `<EmptyState>` with bespoke minimal line glyphs (`24–32px`) + 1 calm action. |

---

### Track 2 · Coworker Avatar Generation Pipeline *(Signature Visual Craft)*

Replaces the 3-hair-variant `48×48` placeholder in `CoworkerAvatar.tsx` with a **Two-Layer Hybrid Editorial Portrait Pipeline** that works instantaneously offline AND supports real art-directed AI portrait generation without breaking Thylas's dark/warm/light visual harmony.

```mermaid
flowchart TB
  INPUT["Coworker Identity Seed\n(id · name · role · domain · hue · style)"]

  subgraph L1["Layer 1 · Parametric Editorial Vector Engine (Instant · Zero-Latency Fallback)"]
    PROC["Multi-Axis Vector Generator\n12+ Portrait Archetypes · 8+ Role/Accessory Marks\nOptical Stroke Scaling (20px / 48px / 72px / 240px)\nBinary Ground (--avatar-ground) + Signature Stroke"]
  end

  subgraph L2["Layer 2 · Art-Directed AI Portrait Pipeline (Opt-In · Server-Backed)"]
    COMP["Style-Locked Prompt Compiler\nTranslates role/domain → Monochrome Etched Ink /\nEditorial Woodcut / Architectural Silhouette\n(Strict negative prompt: no 3D plastic, no neon, no gradients)"]
    GEN["POST /api/coworkers/:id/avatar/generate\n(Pluggable Image Provider Adapter → 3 Candidates)"]
    NORM["Post-Processing & Palette Normalizer\nSquare 512×512 crop · Luminance/Alpha matting\nDual-theme blend safety (Dark #0E0E10 & Warm #F7F2E9)"]
    STORE["Local Asset Store (server/storage/local.ts)\n+ coworkers.avatar_asset_id & avatar_config"]
  end

  UX["Interactive Avatar Studio Strip\n(In CoworkerNew Wizard & CoworkerDetail Drawer)\nGenerate 3 · Pick · Reroll · Seed/Hue Tune · Upload · Reset to Vector"]

  INPUT --> PROC
  INPUT --> COMP --> GEN --> NORM --> STORE
  PROC --> UX
  STORE --> UX
```

#### Concrete Units in Track 2
- **E2-1 · Parametric Editorial Vector Engine (`src/lib/coworker-avatar.ts`, `src/components/CoworkerAvatar.tsx`)**:
  - Expand from `3 hair × 1 face` to a rich composable editorial portrait grammar: `12` distinct silhouettes/hair-and-head geometries (diverse, gender-neutral, architectural), `8` subtle glasses/collar/mark details, `3` line-texture densities adapted to display size (`size <= 28`: bold simplified glyph; `48–72px`: editorial portrait; `>= 120px`: fine hairline detail).
  - Support custom `seed` override (for instant free rerolling) + curated editorial stroke palette (`6` theme cover hues + custom hex validated safely).
- **E2-2 · Server AI Portrait Generation & Storage Pipeline (`server/routes/coworkerAvatar.ts`, `server/ai/image-provider.ts`, `server/persistence/schema.ts`)**:
  - `POST /api/coworkers/:id/avatar/generate` (B1 auth `session → owner → generate`): compiles style-locked prompt from Coworker profile, calls configured image provider (Gemini Image / OpenAI Images / custom local endpoint via env), normalizes output to crisp `512×512` WebP/PNG candidates.
  - `PUT /api/coworkers/:id/avatar` (commit chosen candidate OR accept user image upload capped at `2 MB`, validated magic bytes, stored via `server/storage/local.ts`) and `GET /api/coworkers/:id/avatar/:assetId` (immutable cache headers).
  - `DELETE /api/coworkers/:id/avatar` cleanly reverts to Layer 1 Parametric Vector.
  - **Dual-Theme Harmony Rule**: Generated portraits obey a locked editorial style (clean monochrome ink/etching or high-contrast portrait with optional transparent/matting background or controlled frame treatment) so they NEVER look like a jarring bright square pasted onto dark `#0E0E10`.
- **E2-3 · Interactive Avatar Studio Strip (`src/components/AvatarStudio.tsx`)**:
  - Embedded cleanly inside both `CoworkerNew` (commissioning step) and `CoworkerDetail` Governance Drawer:
    - Live preview plate (`96×96` + `28×28` mini check in both dark & light preview chips)
    - **`Reroll Vector`** (instant, free) · **Hue Swatches** · **`Generate AI Portraits (3)`** (disabled honestly with setup hint if no image provider key is configured!) · **`Upload Image`** · **`Reset`**
- **E2-4 · Update [AVATAR-VISUAL-SYSTEM.md](../development/coworkers/AVATAR-VISUAL-SYSTEM.md) to v3.0**: Record the formal amendment superseding the 11-16 "no generated portraits" freeze with this explicit Two-Layer Hybrid Pipeline.

---

### Track 3 · Coworker Flagship Surfaces *(Implementing Living Desk v2.0)*

Brings our newly approved [DETAIL-UI-DESIGN.md](../development/coworkers/DETAIL-UI-DESIGN.md) and surrounding Coworker pages to full visual splendor:

- **E3-1 · `CoworkerDetail` Living Desk + 3 Interactive Visual Lenses**:
  - `72×72` Hero Avatar Plate + live presence status + floating Quick-Engage / Delegate bar (`ChatDock` `⌘J` / Thread) + conditional `Needs You` ribbon.
  - Full HTML-node + SVG-edge spatial Focal Stage (`min-height: 540px`, subtle dot-grid surface, Contextual Floating Inspector):
    1. **`Work Footprint`** (5 semantic component lanes + Project scope intersection visual + Audit Stream toggle)
    2. **`Memory Map`** (3-orbit GSC chunk constellation + `Last Run Snapshot` highlight ring + `User Memory Isolated` barrier)
    3. **`Collaboration Graph`** (Crew / Standing Relationships + 6 live-switchable topology layouts + Transactive affinity card)
  - Slide-over **Governance Drawer (`480px`)** absorbing `/coworkers/:id/config` cleanly.
- **E3-2 · `CoworkerDirectory` & `CoworkerNew` Craft Upgrade**:
  - Seamless portrait plate blending in `CoworkerDirectory` grid cards (subtle hover lift + top specular rim + presence dot + quick `"New Thread"` hover icon).
  - Calm multi-step commissioning experience in `CoworkerNew` featuring the live **Avatar Studio Strip** (Track 2) and instant preview card.

---

### Track 4 · High-Frequency Daily Surfaces Micro-Polish

Fixes every tangible "细枝末节" across the pages users spend 80% of their time on:

| Surface | Real Issues Found in Code Today | Concrete Elevation |
| --- | --- | --- |
| **`Recently` (`src/pages/Recently.tsx`)** | (1) Line 19 hardcodes `<TypeGlyph kind="pdf" />` for ALL files; (2) flat ungrouped list; (3) no search, no Threads/Coworkers, no keyboard nav; (4) generic subtitle `"One row per object, most recent first."` | Real extension glyphs (`PDF / CSV / PARQUET / MD / PNG / JSON`), temporal section groups (`Today` / `Yesterday` / `This Week` / `Earlier`), quiet inline search filter, include recent **Threads** & **Coworkers**, `j/k` or `↑/↓` + `Enter` keyboard navigation, subtle right-side quick action on hover (`Open` / `Dock`). |
| **Object Covers (`ArtifactCover.tsx`, `FileCover.tsx`)** | Abstract dummy bars only; image/markdown previews feel generic | Render real text excerpt snippets for local `.md`/Notes, real column headers for `.csv`, crisp real image thumbnails with smooth `opacity` load-in for `.png`, subtle inner specular frame on cover cards. |
| **`Overview` (`Overview.tsx`)** | Good base after recent redesign; can still feel slightly static | Subtle stagger entrance on greeting + continue rows, live status pulse on running processes, refined workspace card hover depth (`--rim-top`), crisp `⌘K` / `⌘J` subtle shortcut hints. |
| **`Chat` & `ChatDock` (`src/pages/chat/*`)** | Solid flagship base; minor micro-interaction polish left | Smooth `ChatDock` open/close & drag-resize physics (with active handle highlight), crisp streaming caret, smooth action bar fade-in on message hover, Copy code block triggers global Toast (`"Copied to clipboard"`). |
| **`Notes` (`src/pages/Notes.tsx`)** | Single-canvas works well; lacks refined reading/writing rhythm | Optional distraction-free focus width polish, live subtle `"Saved"` indicator micro-fade, refined inline Markdown formatting toolbar on text selection, smooth `Notes ▾` popover motion. |
| **`ProjectDetail`, `Boards`, `Files`, `Skills`, `Compute`, `Connect`, `User`** | Consistent surface tokens, but residual raw inputs/empty states | Swap any remaining native `<select>` for `<SelectMenu>`, replace bare one-line empty states with crafted `<EmptyState>`, audit icon optical alignment & `1px` spacing consistency across every route. |

---

### Track 5 · Global Shell, `⌘K` Command Palette & Keyboard-First Craft

What makes flagship desktop-class web apps *feel* effortlessly fast:
- **E5-1 · Global `Rail` & `TabStrip` Refinement (`src/shell/*`)**:
  - Smooth collapsed-rail tooltips (`<Tooltip>` showing name + shortcut).
  - Unobtrusive live badge indicator on `Coworkers` / `Processes` when something is `Needs you` (single calm `--accent` or `--warn` dot — never loud red counter bubbles).
  - Crisp `TabStrip` close button reveal + middle-click close + smooth active pill underline.
- **E5-2 · `⌘K` Command Palette Upgrade (`CommandPalette.tsx`, `palette.module.css`)**:
  - Rich grouped fuzzy search across **Threads, Coworkers (with 20px mini-avatar), Projects, Notes, Files, Workspaces, and Quick Actions** (`New Thread`, `Create Coworker`, `Switch Theme`, `Toggle ChatDock`).
  - Subtle bottom keycap legend bar: `↑↓ Navigate · ↵ Open · ⌘↵ Open in Dock · Esc Close`.
- **E5-3 · Global Shortcut Reference (`?`)**:
  - Quiet floating shortcut sheet (`--bg-float` + `.glass` in dark) listing navigation (`⌘K`, `⌘J`, `⌘\`), list navigation (`j/k`), and composer shortcuts (`@`, `Enter`, `Shift+Enter`).

---

### Track 6 · Visual QA, Accessibility & Craft Benchmark Gate

No track is declared done until it passes **all** visual & engineering gates:

1. **Automated Visual Pack**: Playwright capture at `1440×900` AND `1024×768` across **`dark` (flagship)**, **`warm`**, and **`light`** covering:
   - `/overview`, `/recently`, `/chat`, `/w/:wsId/files`, `/notes`, `/w/:wsId/p/:projectId`, `/coworkers`, `/coworkers/:id` (all 3 lenses + Governance Drawer), `/coworkers/new` (Avatar Studio), `/artifacts`, `/user`, `⌘K` open.
2. **Micro-Craft Checklist**:
   - Zero native `<select>` or browser-default `title` tooltips on primary controls.
   - Zero clipped text, zero horizontal overflow, zero hardcoded hex colors leaking across themes.
   - All `CoworkerAvatar` variants (both Parametric Vector & AI Portrait) look harmonious on dark `#0E0E10` AND warm `#F7F2E9`.
   - `prefers-reduced-motion: reduce` disables transforms cleanly.
   - `npm run check`, targeted `eslint`, `npm test`, and `npm run e2e` green.

---

## 3. Recommended Execution Order & Progress Checklist

### Phase A · Foundations & Immediate Visual Impact
- [x] **E1-1**: Materiality polish (`--rim-top`, `--card-rim`, `--card-rim-hover`, `--surface-grid`, layered `--shadow-float`)
- [x] **E1-2**: Micro-motion grammar (tactile press, `popIn` popover reveal, `slideInRight` drawer easing, `toastIn`, `shimmer`, `prefers-reduced-motion`)
- [x] **E1-3**: Global `ToastStack` (with `Undo`) mounted in `AppShell` + wired across `CodeBlock`, `WriteBackMenu`, `CoworkerDetail`, `GovernanceDrawer`, `CoworkerNew`, `AvatarStudio`
- [x] **E1-4**: `<Tooltip>`, `<SelectMenu>` (with `up/down` placement), `<Skeleton>`, and crafted `<EmptyState>` primitives

### Phase B · Coworker Avatar Generation Pipeline
- [x] **E2-1**: Parametric Editorial Vector Portrait Engine (12 silhouettes on `96×96` grid, 6 motifs, 6 detail marks, optical scaling, reroll seed)
- [x] **E2-2**: Server AI Portrait Pipeline (`GET /api/coworkers/avatar/status`, `POST /api/coworkers/:id/avatar/generate`, `PUT/GET /api/coworkers/:id/avatar` with magic-byte validation & traversal guard)
- [x] **E2-3**: Interactive `AvatarStudio` component (Generate 3 / Pick / Reroll / Archetype & Motif cycle / Hue swatches / Upload / Reset + dark/warm mini previews)
- [x] **E2-4**: Update `AVATAR-VISUAL-SYSTEM.md` to v3.0

### Phase C · Coworker Flagship Surfaces
- [x] **E3-1**: Build `CoworkerDetail` v2.0 (Living Desk + `Work Footprint` / `Memory Map` / `Collaboration Graph` + 480px `GovernanceDrawer`)
- [x] **E3-2**: Elevate `CoworkerDirectory` cards & `CoworkerNew` commissioning wizard with `AvatarStudio` and `<SelectMenu>`

### Phase D · Daily Surfaces & Global Shell Polish
- [x] **E4-1**: Overhaul `Recently` (fix hardcoded `pdf` glyph bug, temporal grouping `Today / Yesterday / This week / Earlier`, inline search, Threads/Coworkers, `j/k` + `Enter` nav)
- [ ] **E4-2**: Upgrade `ArtifactCover` & `FileCover` material previews (real `.md` excerpts, `.csv` headers, real image thumbnails)
- [ ] **E4-3**: Micro-polish `Overview`, `Chat`/`ChatDock`, `Notes`, `ProjectDetail`, and swap remaining native selects across Compute/Artifacts/Skills
- [x] **E5-1**: Polish global `Rail` (custom `<Tooltip>` when collapsed)
- [x] **E5-2**: Upgrade `⌘K` Command Palette (Coworkers with `20px` mini-avatars, Threads, Actions, keycap footer)

### Phase E · Three-Theme Pixel QA Gate
- [x] **E6-1**: `1440×900` visual verification across `dark` & `warm` on `/recently`, `/coworkers`, `/coworkers/:id` (all 3 lenses + `GovernanceDrawer` + `AvatarStudio`), and `⌘K`
- [x] **E6-2**: `tsc --noEmit`, targeted `eslint` (21 files, 0 errors), Vitest (28/28 passed), and `vite build` green

---

## 4. Two Decisions to Confirm Before Starting Phase A / B

| ID | Decision | Options | Recommended Default |
| --- | --- | --- | --- |
| **Q-E1** | **AI Portrait Provider for Track 2 (`E2-2`)**: Which image generation backend should the server adapter target first? | (a) **Gemini Image API** (`GEMINI_API_KEY` — Nano Banana / Imagen) · (b) **OpenAI-compatible `/v1/images/generations`** (`OPENAI_API_KEY` / SiliconFlow / Flux) · (c) **Both via pluggable adapter** (auto-detects whichever key is configured, always falling back gracefully to Layer 1 Parametric Vector) | **(c) Pluggable adapter** (supports Gemini Image + OpenAI-compatible image endpoints, zero hard vendor lock-in, honest fallback when unconfigured) |
| **Q-E2** | **Starting sequence**: Start with **Phase A (Global Materiality + Primitives)** first so every page inherits the upgraded craft immediately, or jump straight into **Phase B + C (Coworker Avatar Pipeline + Living Desk)** first? | (a) **Phase A → B → C → D → E** (cleanest foundation) · (b) **Phase B + C first** (fastest flagship wow on Coworkers) · (c) **Phase A + E4-1 (`Recently`) first** | **(a) Phase A → B → C → D → E** (Phase A is small & fast, and directly powers `AvatarStudio`, `Living Desk`, and `Recently`) |
