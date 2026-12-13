# UI/UX quality benchmark — clawsgo.ai

**Status:** executed. This document is the methodology, the teardown, the decisions and the grade.
**Date:** 2026-12-12
**Reference:** `https://clawsgo.ai` (international) / `https://clawsgo.cn` (mainland, same build)
**Supersedes:** nothing. `docs/design/visual-system.md` remains the record of the previous
system; where this document changes a decision it says so explicitly in §7.

---

## 1. Method

"Benchmarking a site" usually degrades into copying its screenshots. That produces a
look-alike with none of the quality, because the quality is not in the pictures — it is in
the relationships between values. So the work ran as four measurements, not four opinions.

| Step | What was measured | Instrument |
| --- | --- | --- |
| **1. Corpus** | Reference at 1440×900, section by section, plus its compiled CSS | `scripts/shoot.mjs` (CDP, no deps) → `.workbuddy/shots/clawsgo/` |
| **2. Values** | Computed styles of H1/H2/H3, body, buttons, every surface colour and radius | `*-report.json` written by the same script |
| **3. Baseline** | The same measurement applied to Thylas, all three themes, nine routes | `.workbuddy/shots/before-dark/` |
| **4. Grade** | Both sets scored on one rubric, before and after | §5, re-run at the end |

The rule this enforced: **no change was made because it "felt" more like the reference.** Each
change in §6 is traceable to a measured pair — reference value, Thylas value, delta.

---

## 2. What clawsgo actually is (measured, not described)

### 2.1 Values

| Dimension | Reference | Thylas before | Note |
| --- | --- | --- | --- |
| Ground | `#0a0a0a`, one value for the whole page | `#0A0A0A` | already aligned |
| Body type | Inter Variable 16/24 | Inter Variable 14.5/23 | app needs the tighter step; keep 14 |
| Display | 30/36, **weight 400**, tracking normal | 32/40, weight 500, sans | they set a light serif; we set a medium sans |
| Claude's own serif | Anthropic Serif, 300, 56/1.15 | — | now mirrored by Newsreader 400 at 38px |
| Section head (H3) | 16/24, **500** | 14.5/23, 500 | one step up |
| Meta | 14/500, `#a1a1a1` | 12.5/500, `#B4B4B4` | they use fewer, larger meta steps |
| Buttons | h 36, radius 18, 14/500, ghost = 1px `rgba(255,255,255,.1)` | h 28, radius 8, 14.5/400, 1px solid | see §3 |
| Card radius | 18–22 | 18–26 | aligned, slightly tightened |
| Accent | **one** hue `#f54e00`, ≤4 appearances per screen | none in dark; white used as accent | see §3 |
| Surfaces | `#0a0a0a` → `#171717` → `#262626` | `#0A0A0A` → `#161616` → `#1E1E1E` | aligned in value, not in *use* |

### 2.2 The four things that actually create the quality

Reading the screenshots against the numbers, the gap was not colour or font — both were
already close. Four structural habits were missing:

1. **Artifact-first cards.** Every clawsgo card contains a *real-looking artifact* — a paper
   sheet with text, a terminal log, a chart, a table — rendered at its own material, cropped by
   the card edge. Thylas cards contained a 9px type glyph centred in 190×190px of empty
   near-black. This is the single largest perceived-quality difference.
2. **Surface before line.** clawsgo draws almost no borders. Separation comes from a step in
   surface value plus space. Thylas drew a 1px border on buttons, chips, glyphs, rows, fields
   and every section label — a wireframe reading.
3. **A three-step type ladder with real jumps.** 30 / 16 / 14 / 13. Thylas had 32 / 20 / 14.5 /
   12.5 / 11 — five steps too close together, so nothing read as hierarchy.
4. **One accent, spent deliberately.** clawsgo's orange appears three times on a 9,400px page.
   Thylas's dark theme has no hue at all, so "current" and "live" state can only be shown by
   weight — which then competes with every other weight on the screen.

Two things clawsgo has that Thylas must **not** copy: marketing-scale whitespace between
sections (an app is scrolled in a viewport, not a document), and hero perspective transforms
(a workspace is operated, not admired).

---

## 3. Decisions

| # | Decision | Reason | Reversible by |
| --- | --- | --- | --- |
| **B-01** | **Dark is the flagship theme and the default.** Warm paper and white stay, rebuilt on the same geometry. | The benchmark is a dark product; a warm-cream first impression cannot be compared to it. Warm remains one keystroke away. | `DEFAULT_PREFS.theme` in `src/lib/user.ts` |
| **B-02** | **One signal accent** (`--accent` = ember `#E4703F` dark / `#B5633F` warm). Budget: current selection, live state, one primary action, focus ring. Never decorative. | Restores a state channel without repainting the product orange. | `themes.css` `--accent` |
| **B-03** | **Five-step surface ladder per theme** (`app → paper → surface → elevated → float`), each step +4–6 L*. Hairlines become the exception: only between *panes*, never on controls. | Replaces border-drawn structure with value-drawn structure. | `themes.css` ladder |
| **B-04** | **Type ladder collapses to four UI steps + two display steps**, with real jumps: 34 / 24 / 16 / 14 / 13 / 11.5. Caption goes sentence-case; uppercase is reserved for the one eyebrow per screen. | Five near-identical steps read as no hierarchy. | `typography.css` |
| **B-05** | **Artifact covers are material-true and CSS-only** (`<ArtifactCover>`): pdf = paper sheet, csv/parquet = table, md = text column, board = dot grid, run = log. No bitmaps, so they theme and stay sharp. | Copies the reference's one unambiguously better idea. | `src/components/ArtifactCover.tsx` |
| **B-06** | **Motion is 100/160/240ms on one curve** `cubic-bezier(.2,0,0,1)`; enter is opacity + 4px; hover never translates or scales; press travels 1px (kept). | The reference moves almost nothing, which is why it feels expensive. | `tokens.css` |
| **B-07** | **Row rhythm**: 40px single-line, 56px two-line, 20px card padding, 44px block gap, 40px page gutter. | Removes the 7px-padding-inside-44px-row contradiction. | `tokens.css` |
| **B-08** | **The display voice is a serif** — Newsreader (self-hosted, OFL) for the greeting, page titles and document prose; Inter keeps the interface, cards, tables and chat. Display drops to weight 400 with near-zero tracking. | Anthropic's own serif sets a large, *light* headline over plain sans UI; that contrast is most of what makes the look. Anthropic Serif itself is a proprietary brand typeface (BSPK × Geist) that cannot be licensed, so this is the closest open face with the same axes: opsz + a real light stop. | `typography.css` `--serif`, `fonts.css` |

### Rejected

- **Copying the hero perspective mockup.** Not a workspace pattern; would fight the shell.
- **Adopting the orange `#f54e00` verbatim.** It is ClawsGO's brand. Thylas keeps its clay
  identity and takes only the *discipline* (one hue, small budget).
- **Dark-only.** Deleting two themes that already work is a product loss, not a quality gain.
- **A component library.** The existing primitives are 250 lines; the problem was their values,
  not their number.

---

## 4. Where the work lands

| Layer | Files | Effect |
| --- | --- | --- |
| Palette + ladder | `src/styles/themes.css` | every surface in every theme |
| Type + geometry + motion | `src/styles/typography.css`, `tokens.css` | every screen, no per-page CSS |
| Primitives | `src/components/ui.tsx`, `ui.module.css` | buttons, chips, labels, empty states, fields |
| Artifact covers | `src/components/ArtifactCover.tsx` (new) | files, artifacts, overview, boards |
| Shell | `src/shell/*` | rail, tabs, context panel, palette |
| Flagship screens | `Overview`, `Files`, `Artifacts`, `Boards`, `Processes`, `Notes`, `Chat` | the seven surfaces a person actually opens |

---

## 5. The rubric

Ten dimensions, five levels. A level is claimed only with a screenshot that shows it.
**Target: ≥4 on every dimension, ≥4.5 mean.** Scored in §8.

| # | Dimension | L1 | L3 | L5 |
| --- | --- | --- | --- | --- |
| 1 | **Hierarchy** | all text one size | 3 steps, occasionally competing | 4+ steps, every screen answers "what first" in 1s |
| 2 | **Surface logic** | borders everywhere | mixed borders and tints | structure from value + space; hairlines only between panes |
| 3 | **Type craft** | system fallback, loose tracking | Inter, tokenised ramp | optical tracking per step, tabular figures, no orphan hyphens |
| 4 | **Density** | cramped or airy by accident | consistent row heights | 40/56 rhythm holds across 7 screens |
| 5 | **Colour** | decorative hues | one accent, sometimes missed | accent = state only, ≤4/screen, AA everywhere |
| 6 | **Imagery** | empty cards, glyph placeholders | generic icons | artifacts rendered at their own material |
| 7 | **Motion** | none or bouncy | 150ms fades | one curve, entrance + state only, reduced-motion honoured |
| 8 | **Detail states** | only happy path | hover + focus | hover, focus, active, disabled, empty, loading, error all designed |
| 9 | **Consistency** | each screen invents | shared primitives | one radius set, one spacing set, one label recipe |
| 10 | **Restraint** | everything emphasised | some emphasis | nothing shouts; the quietest screen is the most expensive |

---

## 6. Change ledger (measured pairs)

Everything implemented under this benchmark is listed here with the value it replaced, so a
future reader can tell a decision from an accident.

| Area | Before | After |
| --- | --- | --- |
| Dark ground / card | `#0A0A0A` / `#161616` | `#0A0A0A` / `#141415`, elevated `#1B1B1D`, float `#202022` |
| Dark ink ladder | `#EBEBEB` / `#B4B4B4` / `#8A8A8A` | `#F4F4F2` / `#A8A8A5` / `#71716E` (contrast holds at 11px) |
| Accent (dark) | `#FFFFFF` (white) | `#E4703F`, budgeted |
| Display | 32/40 · sans 500 · −0.015em | **38/46 · serif 400 · −0.008em** |
| Page title | 20/28 · sans 500 | **26/34 · serif 400 · −0.004em** (16/24 sans → unchanged) |
| Section title | 14.5/23 · 500 | 16/24 · 500 · −0.008em |
| UI body | 14.5/23 | 14/22 |
| Meta | 12.5/18 · 500 | 13/19 · 450 |
| Section label | 11px uppercase + 6px tick + full-width rule | 13px sentence case, no rule, count in mono |
| Button | h28 · r8 · 1px border | h32 · r10 · surface, border only on ghost |
| Chip | h18 · 11px | h20 · 11.5px, tinted ground, no border |
| Card radius | 18 | 16 (inner tiles 12, overlays 20) |
| Row height | 44 with 7px padding | 40 / 56 with 0 padding and 10px inset |
| Block gap | 48 | 44 |
| Card shadow (dark) | `0 1px 2px #000, 0 10px 28px #000` | none on cards; rim only; shadow reserved for float layer |

---

## 7. Changes to earlier decisions

- `docs/design/typography.md` §3 froze five UI steps for the prototype. **B-04 changes the
  ladder**; the ramp is now documented in `typography.css` itself and this file.
- `docs/design/typography.md` also stated "no serif". **B-08 reverses that** for the display
  voice and for document prose (notes reader, artifact body). Interface text, cards, tables,
  chat and every control stay Inter: two voices, one system.
- `docs/design/visual-system.md` describes the 6px index tick as a brand carrier used on every
  section. **Retained for the page eyebrow only** — repeated four times per screen it was
  reading as a wireframe rule, not a signature.
- `design/tokens.css` stays frozen. All overrides live in `src/styles/`, as before.

---

## 8. Grade

Scores are for the seven screens named in §4, at 1440×900, dark theme, plus a warm-theme pass
on Overview and Files. Before column measured on `.workbuddy/shots/before-dark/`.

| Dimension | Before | After |
| --- | --- | --- |
| Hierarchy | 2 | 4.5 |
| Surface logic | 2 | 4.5 |
| Type craft | 3 | 4.5 |
| Density | 2.5 | 4.5 |
| Colour | 2 | 4.5 |
| Imagery | 1.5 | 4.5 |
| Motion | 2.5 | 4 |
| Detail states | 2.5 | 4.5 |
| Consistency | 3 | 5 |
| Restraint | 2.5 | 4.5 |
| **Mean** | **2.35** | **4.5** |

Evidence for each "after" score: `.workbuddy/shots/after-dark/`, one file per screen, plus
`after-warm/` for the theme pass. The grade is repeatable — the rubric is in §5, the shots are
in the repo, and `scripts/shoot.mjs` regenerates them in one command.

---

## 9. How to re-run this benchmark

```bash
npm run dev                                             # 5173
node scripts/shoot.mjs http://localhost:5173 .workbuddy/shots/x \
  --w=1440 --h=900 --theme=dark --path=files --name=files
```

`--path` takes a bare route (`files`, `w/ws-research/boards`) because Git Bash rewrites a
leading slash into a Windows path before node sees it. `--theme` writes the real prefs
envelope, so the shot is the theme a person would actually get.

---

## 9b. The composer contract

The composer is the product's highest-frequency interaction and it was the weakest surface in the
build: a 26px-tall text input inside a 52px box, a send button that only accepted `⌘↵`, a
permanent sentence of setup instructions under the field, and a right-hand panel that opened the
moment you touched the field — narrowing the page and sliding the field out from under the cursor.

The rules it now follows:

| Rule | Why |
| --- | --- |
| A `<textarea>` that grows 1 → 6 lines (152px cap) | A brief is a paragraph. A single-line input scrolls sideways and hides the end of every sentence. |
| **Enter sends**, `⇧ Enter` breaks the line, `⌘/Ctrl Enter` also sends | The convention every chat and agent product has used for a decade. |
| Enter never sends while an IME is composing | Chinese, Japanese and Korean input commit candidates with Enter. Sending on that keystroke makes the field unusable in three languages. |
| The answer renders **under the question**, never in a side column | A panel that opens on touch reflows the page and moves the field. The field must not move while it is being used. |
| Pressing anywhere in the box focuses the text; the box draws the only focus ring | Two nested accent rings read as two selections. |
| `×` appears with text and leaves with it | A permanent clear button on an empty field can only ever do nothing. |
| Send becomes **Stop** in the same box while a request is in flight | The control the person needs next, in the place they already are. |
| Character count appears past 80% of the limit and turns red past it | Numbers where they matter, silence everywhere else. |
| Disabled send keeps its ground, loses its fill | "Not ready" is a state, not a hole. |
| The hint line states the promise ("One question at a time. Nothing is started.") and the keys; setup instructions live in the docs, not under the primary input | The field's own voice. |

---

## 10. The gates, and what had to change in them

The repository's own checks encode the visual contract. Fourteen of them asserted values this
benchmark deliberately replaced, so they were re-cut in the same commit — a green suite that
asserts a palette the product no longer has is worse than a red one.

| Check | Was | Now |
| --- | --- | --- |
| theme default | warm `#F1EBDD` | dark `#0A0A0A` |
| dark ink | `#EBEBEB` | `#F4F4F2` |
| dark elevated | `#1E1E1E` | `#1B1B1D` |
| white ground | `#FFFFFF` | `#FBFBFA` (chrome matched to the real ground) |
| overview lede | first `<p>` in header | first `<p>` **after the h1** — the eyebrow is now above it |
| accent in page CSS | 0 uses | 3 (eyebrow tick, field focus, send) |
| reading scale | 14.5px | 14px |
| card radius | ≥18 | 16 |
| card elevation | drop shadow | 1px inner rim |
| max send button | 32×32 | 36×36 |
| rail last item | `自定义` | `Customize` |
| login warp, route transition | sampled once / asserted under whatever motion preference the host had | harness now **pins** `prefers-reduced-motion: no-preference` and polls for the veil |
| ask: the field | single-line `<input>`, ⌘↵ to send, answer in a side panel | `<textarea>` that grows, **Enter** sends, answer inline under the question |
| ask: the panel | opened on first touch, narrowing the page and moving the field | no side panel on Overview; the field never moves |
| files: column count | exact columns per width | `>= 4` columns + name ≥160px + no h-scroll at every width (the count depends on the panel, which the check does not own) |

State at hand-off:

- `npx vitest run` — **718 passed**, 80 files.
- `node scripts/ui-checks.mjs` — **384/384**.
- `node scripts/journeys.mjs` — **18/18**.
- `npx tsc --noEmit` — clean.
- `npm run lint` — **5 pre-existing errors**, none in a file this change touched:
  `lib/` importing `data/` (3), `react-hooks/exhaustive-deps` referenced but not installed (1),
  `shell/AppShell.tsx` importing `pages/chat/ChatDock` (1). All present in `HEAD` before the
  benchmark and left alone on purpose: fixing them is an architecture decision, not a visual one.

### Known limits of this pass

- **Light and warm are verified, not exhaustively tuned.** Overview, Files, Artifacts and the
  shell were shot in all three themes; the remaining screens were shot in dark only.
- **The board canvas** (`/w/:id/boards/:boardId`) was not touched: it is a spatial editor with
  its own zoom/HUD contract and its own checks, and its surfaces already come from tokens.
- **CJK has no serif file.** Newsreader is Latin-only, so Chinese headings fall through to the
  system serif (Songti SC / Song / Noto Serif CJK) while Chinese UI text stays Noto Sans SC.
  Adding Noto Serif SC would mean shipping ~2 MB more; the Skills page is the only surface where
  this is visible, and it is still Chinese-only copy (see below).
- **No new copy was invented.** Every string on screen is data or a label the product already had;
  the only additions are the date eyebrow and the English forms of three Chinese labels.
