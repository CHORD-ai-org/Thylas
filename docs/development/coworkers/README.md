# Coworkers — development documents

**Product authority:** [`docs/product/coworkers/`](../../product/coworkers/README.md) (D-054).
Development docs describe what shipped and what is proposed; they do not amend the
product model.

| Read | File | State | Answers |
| --- | --- | --- | --- |
| 0 | [`../../new-era/coworkers/SYSTEM-DESIGN.md`](../../new-era/coworkers/SYSTEM-DESIGN.md) | **12-24, canonical v2.0 architecture blueprint (moved to `docs/new-era/`)** | Pure long-term Coworker System architecture & protocol spec: 5-object ontology (`Coworker / Crew / Thread / Task / Run`), Always-On state governance, GSC Chunk Memory Views + Transactive Memory + MemTX, 6-topology dynamic InterCoworker runtime (incl. Message Bus, Shared Blackboard, Dynamic Task DAG), Component Operation Layer, Meta Cognition & AMOD organization evaluation loop. |
| 0.5 | [`../../new-era/coworkers/DETAIL-UI-DESIGN.md`](../../new-era/coworkers/DETAIL-UI-DESIGN.md) | **12-25, v2.0 UI/UX layout design spec (moved to `docs/new-era/`)** | Redesign of `/coworkers/:coworkerId` as a **Living Desk + 3 Interactive Visual Lenses** (`Work Footprint` component-operation spatial map · `Memory Map` 3-orbit GSC chunk constellation · `Collaboration Graph` rewirable 6-topology canvas), with Quick-Engage bar (`ChatDock` / Thread) and a slide-over Governance Drawer absorbing `/config`. |
| 1 | [`PLAN.md`](PLAN.md) | 11-12, pre-code snapshot | Original audit and the four-route IA. Its "No Coworker code exists" line is historical. |
| 2 | [`IMPLEMENTATION.md`](IMPLEMENTATION.md) | 11-12, shipped | The four pages, the v1 store, honesty rules, verification numbers (309 unit / 302 e2e at the time). |
| 3 | [`../../new-era/coworkers/AVATAR-VISUAL-SYSTEM.md`](../../new-era/coworkers/AVATAR-VISUAL-SYSTEM.md) | **12-25, v3.0 hybrid avatar system (moved to `docs/new-era/`)** | Two-layer hybrid editorial portrait pipeline: Layer 1 parametric editorial vector engine + Layer 2 opt-in style-locked AI portrait pipeline & local storage. |
| 4 | [`DESIGN.md`](DESIGN.md) | 11-14, design specification + one isolated implementation | The 8 task-brief deliverables: Vision, Domain Model, Creation UX (incl. avatar), Mind Framework & Methodology, Collaboration Model, Minimal Scenario, Local/Cloud Notes, Roadmap. Every decision labelled. §9.2 implemented under D-060. |
| 5 | [`CREATION-WIZARD.md`](CREATION-WIZARD.md) | 11-14, **plan only, not started** | Turn `/coworkers/new` from one form into a 5-step wizard: current-state audit, reusable `ProfileInit` pattern, stage design, file list, e2e acceptance, 5 open decisions, W-1…W-6 units, risks. |

## Current code facts

- Coworker records, config, memberships and activity log are **client-side**
  (`src/state/coworkers.ts`, key `thylas:coworkers:v1`); three seeds are prototype data.
- The real conversation surface is the shipped `ChatCore`; there is no agent runtime,
  no A2A, no tool execution, no Coworker table. Avatars are drawn SVG plates
  (`src/components/CoworkerAvatar.tsx`), not stored image assets.
- Server-side reuse candidates: shared contracts in `src/lib/*`, the session source,
  the per-user file store (D-059), the validated envelope + activity log.
- `src/lib/coworkers.ts` (11-14, D-060) is a **declared** Mind Framework contract:
  six dimensions, version 1, validators, read-only display on the config page. It is
  not executable; `DESIGN.md §10 Q-D` is still open.

## Open conflicts (do not resolve silently)

`DESIGN.md §10` lists five: A2A ownership vs D-054 #7; generated avatars vs `[P]`
mark-only MVP; commissioning journey vs one-screen config; "executable" methodology
vs WAM ownership; Coworker persistence. Each needs a dated human decision.

**Nothing in this directory is an implementation of a multi-agent runtime.**
