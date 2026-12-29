# Coworker List Mode — UI/UX & Engineering Specification (v1.0 · Colleague Split Desk)

**Date:** 2026-12-29 · **Status:** Approved & Phase 1 Implemented  
**Route:** `/coworkers` (default List Mode; query params `?cw=<id>&thread=<convId>&pane=chat|footprint|memory|collaboration`; `?view=grid` switches to editorial Grid Gallery)  
**Architectural Authority:** [SYSTEM-DESIGN.md](SYSTEM-DESIGN.md) · [DETAIL-UI-DESIGN.md](DETAIL-UI-DESIGN.md) · [AVATAR-VISUAL-SYSTEM.md](AVATAR-VISUAL-SYSTEM.md)  
**Visual Grammar:** [themes.css](../../../src/styles/themes.css) · [clawsgo-benchmark.md](../../design/clawsgo-benchmark.md) · [claude-craft-generalization-plan.md](../ui-ux/claude-craft-generalization-plan.md)

---

## 1. Confirmed Decisions (2026-12-29)

| ID | Decision | Resolution |
| --- | --- | --- |
| **D1** | Legacy flat rows vs Split List | Legacy flat rows upgraded directly into Split List Mode (`List view` ↔ `Grid view` two-mode toggle) |
| **D2** | Default `/coworkers` mode | Split List Mode is the default and persists user preference (`thylas:coworkers:ui:v1`) |
| **D3** | Composer right-side action button | Honest Send (`↑`) / Stop (`■`) circular button — no unbacked voice/STT microphone icon |
| **D4** | Visual Lenses integration | In-place switching (`Chat / Footprint / Memory / Graph`) in the right desk pane while keeping the left roster pinned, plus `Open full Studio ↗` link to `/coworkers/:id` |

---

## 2. Architecture & Shipped Files

| File | Responsibility |
| --- | --- |
| `src/lib/chat.ts` | Backward-compatible optional `coworkerId` & `crewId` fields on `Conversation` |
| `src/state/chat.ts` | `conversationsForCoworker`, `conversationLastAt`, `newConversation({ coworkerId })`, `decideConversationBlock` |
| `src/state/coworkersUi.ts` | Dedicated directory UI preference store (`thylas:coworkers:ui:v1`): view mode + up to 3 pinned Coworkers |
| `src/pages/coworkers/CoworkerDirectory.tsx` | Dual-mode router mounting `CoworkerListWorkbench` (list default) or Grid Gallery & Norse Teams |
| `src/pages/coworkers/CoworkerListWorkbench.tsx` | Dual-pane coordinator: URL query sync (`?cw=&thread=&pane=`), keyboard nav (`⌘F`, `Alt+↑/↓`, `⌘1–4`), 3-part floating desk header, Standing Brief popover, Share menu, embedded 3 Visual Lenses & `GovernanceDrawer` |
| `src/pages/coworkers/CoworkerRosterPane.tsx` | Left pane (`288px`): compact header (`People / Teams`, `List / Grid`, circular `🔍` search, circular `+`), Top 3 Pinned squircle grid, 2-line roster stream with priority status/message preview, context menu, bottom status filter |
| `src/pages/coworkers/CoworkerStreamPane.tsx` | Right live stream: honest empty welcome stage with brief-derived starter chips, bubble stream, structured checklist receipts (`status` blocks), attributed artifact cards, interactive inline gate cards (`proposal / diff / approval`), provenance/snapshot drift/write-back footer, live working row, IME-safe floating pill composer with Context Picker, `@` InvokePalette, BudgetGate & Model Picker |
| `src/pages/coworkers/coworkerList.module.css` | 3-theme (`dark` / `warm` / `light`) dual-pane stylesheet built exclusively on `themes.css` tokens |

---

## 3. Honesty & Visual Guardrails

- **No duplicate shell chrome**: Global `AppShell Rail` remains the single owner of brand & user account footer.
- **Zero fake chat or telemetry**: Empty Coworkers show their real standing brief and starter chips derived from `responsibilities` and `pinnedArtifactIds`; sending streams directly via `/api/ai/stream` with immutable `ContextSnapshot` and drift detection.
- **Three-theme parity**: `light` mirrors crisp white-over-paper messaging clarity (`#111111` user pill), `warm` uses espresso/paper warmth, and `dark` uses restrained ember-tinted elevated pills so no blinding white blocks appear on `#17171A`.
