# Coworker Detail Page — UI/UX Layout Design Specification (v2.0 · Living Desk & Visual Lenses)

**Date:** 2026-12-25 *(Redesigned from v1 admin-tab draft)*
**Route:** `/coworkers/:coworkerId` (lens sub-routes `/coworkers/:coworkerId/:lens`; `/coworkers/:coworkerId/config` opens the Governance Drawer)
**Status:** Formal UI/UX Design Specification *(纯设计文档，确认后再进入前端实现)*
**Architectural Authority:** [SYSTEM-DESIGN.md](SYSTEM-DESIGN.md) · [AVATAR-VISUAL-SYSTEM.md](AVATAR-VISUAL-SYSTEM.md)
**Visual Grammar:** [themes.css](../../../src/styles/themes.css) · [claude-craft-generalization-plan.md](../../design/claude-craft-generalization-plan.md)
**UI Copy Language:** English

---

## 1. Design Thesis: Stepping Into a Colleague's Studio, Not an Admin Panel

### 1.1 What Failed Before (Both Legacy & v1 Draft)
- **Legacy `CoworkerDetail.tsx`** boxed `<ChatCore embedded />` into a bordered panel — reducing a persistent colleague to a chatbot with a sidebar.
- **The v1 5-tab draft** made the opposite mistake: it mapped backend modules 1:1 into 5 flat SaaS admin tabs (`Workspace / Memory / Collaboration / Capabilities / Charter`). It turned **GSC Chunks** into a boring table, **Dynamic Topologies** into static text cards, and **Component Operations** into an AWS IAM permission matrix.

### 1.2 The Breakthrough Paradigm: Living Desk + Three Interactive Visual Lenses

A Coworker in Thylas has **three signature mechanisms that no ordinary AI product has**:
1. **GSC Chunk Memory Boundary** (*what lives in this colleague's head, what is shared, what is isolated*)
2. **Dynamic InterCoworker Collaboration** (*how this colleague wires into other colleagues and switches topologies mid-flight*)
3. **Thylas Component Operation Paths** (*how this colleague reaches out and operates Threads, Artifacts, Boards, and GSC*)

Therefore, the page layout follows one strict rule:
> **Give those three signature mechanisms a dedicated, tactile, visual Focal Stage — and demote all static configuration, forms, and raw permission matrices into a quiet slide-over Governance Drawer (`Configure`).**

No inner left sidebar (respecting `AppShell`'s global rail). No boxed-in chat window. No IAM admin tables on the main canvas.

---

## 2. Page Macro-Skeleton & Route Contract

### 2.1 Four-Layer Vertical Rhythm (Centered Single Canvas, `max-width: 1080px`)

```text
┌──────────────────────────────────────────────────────────────────────────────────┐
│  ← Coworkers                                                                     │
│                                                                                  │
│  ┌────────┐  Mira                                   [+ Engage / Thread]          │
│  │  SVG   │  Research Specialist · Systems          [Pause]   [Configure ⚙]      │
│  │ 72×72  │  ● Active · 2 tasks in Thylas Core · 1 proposal awaiting commit      │
│  └────────┘                                                                      │
│                                                                                  │
│  ┌────────────────────────────────────────────────────────────────────────────┐  │
│  │ Delegate a task or start a thread with Mira…  [Project ▾] [@]  [Dock ⌘J ↗] │  │
│  └────────────────────────────────────────────────────────────────────────────┘  │
│                                                                                  │
│  [ Needs you · 1 ]  Chunk A diff proposal ready for commit  ·  [Inspect] [Diff]  │
│  (Quiet attention ribbon — renders ONLY when a task is blocked or needs commit)  │
│                                                                                  │
│  ╭──────────────────┬───────────────────────┬─────────────────────╮              │
│  │  Work Footprint  │      Memory Map       │ Collaboration Graph │   [View ▾]   │
│  ╰──────────────────┴───────────────────────┴─────────────────────╯              │
│                                                                                  │
│  ┌────────────────────────────────────────────────────────────────────────────┐  │
│  │                                                                            │  │
│  │                     INTERACTIVE VISUAL FOCAL STAGE                         │  │
│  │         (Full-bleed `--bg-surface` canvas, min-height 540px,               │  │
│  │          direct manipulation + contextual floating Inspector card)         │  │
│  │                                                                            │  │
│  └────────────────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────────────────┘
                                                       ┌──────────────────────────┐
                                                       │ Governance Drawer (480px)│
                                                       │ (Hidden by default;      │
                                                       │  slides over on          │
                                                       │  Configure ⚙ or /config) │
                                                       └──────────────────────────┘
```

### 2.2 URL-Backed Lens Routes (D10 — URL Is the Only Location Truth)

| Route | Focal Stage | What the User Experiences |
| --- | --- | --- |
| `/coworkers/:id` *(default)* | **Lens 1 · Work Footprint** | Live hub-and-spoke spatial map of Mira's active tasks and every Thylas component (`Threads`, `Artifacts`, `GSC`, `Boards`, `Handoffs`) she has touched or proposed, with clickable provenance & `Undo` |
| `/coworkers/:id/memory` | **Lens 2 · Memory Map** | Spatial **GSC Chunk Constellation** centered on Mira — orbits for Personal / Shared / Reference / Transactive, visual edge semantics for Access Policy & `MemTX` proposals, direct chunk plug/unplug |
| `/coworkers/:id/collaboration` | **Lens 3 · Collaboration Graph** | Interactive **InterCoworker Topology Canvas** — live switchable between `Orchestrator–Subagent`, `Generator–Verifier`, `Agent Teams`, `Message Bus`, `Shared Blackboard`, `Dynamic DAG`, plus Transactive affinity inspection |
| `/coworkers/:id/config` | **Default Lens + Governance Drawer open** | Smooth backward-compatible deep link into the slide-over Governance Drawer (Identity, Responsibilities, Mind Framework, 3-Way Grants, Runtime/Wake-up Quota, Lifecycle) |

---

## 3. Top Studio Frame (Always Calm, Never Cluttered)

### 3.1 Identity & Presence Hero
- **Portrait Plate (`72 × 72px`)**: `border-radius: 16px`, `background: var(--avatar-ground)` (`#000` dark / `#FFF` warm & light), `box-shadow: inset 0 0 0 1px var(--rim-strong)`, rendering `<CoworkerAvatar id={coworker.id} size={72} />`. Larger than the v1 draft so the colleague's visual mark anchors the entire studio.
- **Presence Line (Living Status, Not a Dead Enum)**:
  - Active with work: `● Active · Working on 2 tasks in Thylas Core · 1 proposal needs commit`
  - Active idle: `● Ready · 8 bound chunks · 2 crews`
  - Paused: `● Paused · New runs and event triggers muted`
- **Action Cluster (3 Clean Controls Only)**:
  1. **`+ New Thread`** (primary subtle pill; opens a Thread bound to this Coworker)
  2. **`Pause` / `Resume`** (`data-coworker-pause`)
  3. **`Configure ⚙`** (toggles the right-hand **Governance Drawer**; replaces the old `/config` full-page detour)

### 3.2 Floating Quick-Engage / Delegate Bar
- Single `--bg-elevated` pill card (`border-radius: 14px`, `--rim`, `--rim-strong` on focus), `1–4` auto-expanding lines.
- Left controls: optional `[Project ▾]` scope chip + `[@]` explicit context binder (`InvokePalette`).
- Right controls: `[Dock ⌘J ▾]` delivery target (`Open in ChatDock` default vs `Open full Thread`) + Send (`↗`).
- Submitting never creates a cramped box on the page — it dispatches cleanly into `ChatDock` (`⌘J`) beside the studio or jumps to `/chat/:threadId`.

### 3.3 Conditional Attention Ribbon (`Needs You`)
- Appears **only** when there is a `Blocked / NeedsHuman` task, a pending `L2/L3` component approval, or a `MemTX` shared-memory commit proposal awaiting human review.
- Zero height when nothing needs attention — keeps the studio serene. Clicking `Inspect` highlights the exact node inside the Focal Stage and opens its inline approval card (zero modals, per D-047).

---

## 4. The Three Interactive Visual Lenses (Core Signature Craft)

The Focal Stage sits inside a calm `--bg-surface` container (`border-radius: 18px`, `box-shadow: inset 0 0 0 1px var(--rim)`, `min-height: 540px`, subtle dot-grid backdrop at `4%` opacity in dark / `5%` in warm-light so it reads unmistakably as a **spatial instrument**, not a spreadsheet).

Whenever the user clicks any node or edge inside any lens, a **Contextual Floating Inspector Card** (`320px` wide, `--bg-float` + `.glass` in dark mode, pinned inside the stage's right edge) appears smoothly with details and direct actions — keeping the visual map unobstructed.

---

### Lens 1 · `Work Footprint` — Component Operation Paths & Active Studio

**Replaces:** Dry IAM permission toggles + monospace audit log tables.
**Visual Metaphor:** A **Hub-and-Spoke Component Flow** showing *Mira on the left reaching across Thylas's 5 semantic component lanes* — making Component Operations, Risk Tiers (`L0–L3`), and 3-Way Grants visually legible at a glance.

```mermaid
flowchart LR
  MIRA["Mira\n(72px SVG · Active)\nGrant Scope: Thylas Core"]

  subgraph Lanes["Thylas Semantic Component Lanes (Interactive Object Cards)"]
    L1["THREADS (L1 · Quota 2/5)\n• Agent Harness Distillation (4 turns) ↗\n• Context Snapshot Drift (2 turns) ↗"]
    L2["ARTIFACTS & NOTES (L1 / L2)\n• Note: Memory Trade-offs (v3 · Signed)\n• Proposal: Chunk A Diff [Needs Commit]"]
    L3["GSC KNOWLEDGE (L1 / L2)\n• gsc.append_buffer → Chunk B (v8)\n• gsc.propose_chunk_update → Chunk A"]
    L4["BOARDS & WORKSPACE (L0)\n• board.read → System Architecture Map"]
    L5["CREW & HANDOFFS (L1)\n• task.handoff ← Received from Archer"]
  end

  MIRA -- "thread.create · L1 · undo" --> L1
  MIRA -- "note.create · L1 · snap #a9f" --> L2
  MIRA -- "gsc.propose · L2 · pending" --> L3
  MIRA -. "read-only · L0" .-> L4
  MIRA -- "handoff · signed" --> L5
```

#### Visual Encoding & Direct Interactions
1. **Scope Pill in Stage Top-Left**: `Scope: [All Projects ▾]` or `[Thylas Core ▾]`. Picking a specific Project visually updates the lane headers and connectors using the real **3-Way Grant Intersection (`Self ∩ Workspace ∩ Project`)**:
   - **Unlocked & Active lane**: crisp full-contrast connector + live object cards.
   - **Unlocked & Idle lane**: quiet muted lane card (`Ready · 0 operations yet`).
   - **Restricted by Workspace or Project**: dashed low-opacity lane with a subtle lock tag (`Blocked by Project grant`) — users *feel* the permission boundary spatially instead of reading an IAM table.
2. **Operation Connectors (Edges)**: Each connector carries a tiny mono pill naming the exact semantic operation (`thread.create`, `gsc.append_buffer`) and a **Risk Dot** (`L0` `--ok`, `L1` `--ink-2`, `L2` `--warn`, `L3` `--error`).
3. **Interactive Object Cards**:
   - Clicking a **Thread card** opens that Thread (or peeks its last turn in the floating Inspector with `"Open in ChatDock"`).
   - Clicking a **Pending Proposal card** opens the inline Diff + Provenance (`runId`, `contextSnapshotId`) with **`Commit`** / **`Reject`** right inside the floating Inspector.
   - Clicking any **connector pill** shows the exact operation payload, timestamp, snapshot link, and a one-click **`Undo`** button for `L1` reversible operations.
4. **Stage Top-Right View Toggle**: **`Spatial Map`** *(default)* ↔ **`Audit Stream`** (compact chronological append-only trace for deep inspection when needed).

---

### Lens 2 · `Memory Map` — GSC Chunk Constellation & Boundary Canvas

**Replaces:** Flat list of bound chunks.
**Visual Metaphor:** A **Three-Orbit Cognitive Boundary Map** centered on Mira — visually proving **Axiom 2 (`Memory Binding ≠ Context Injection`)**, **Axiom 3 (`Write ≠ Commit`)**, and **User Memory Isolation** without a single paragraph of prose.

```mermaid
flowchart TB
  subgraph Stage["Memory Map — Personalized GSC Chunk View"]
    subgraph Inner["Inner Orbit · Personal Core (Direct Write)"]
      P1["Episodic Log\n14 reviewed runs · v4"]
      P2["Research Heuristics\nProcedural · v2"]
    end

    CORE(("Mira\nCore + Snapshot Ring\nLast Run: 9.4k / 32k chars\n3 of 8 chunks retrieved"))

    subgraph Middle["Middle Orbit · Shared GSC Topic Docs"]
      S1["Chunk A · Design Principles (v12)\nCo-readers: Architect, Critic\n⚠ 1 MemTX Proposal Pending"]
      S2["Chunk B · Literature & Evidence (v8)\nCo-readers: Architect"]
    end

    subgraph Outer["Outer Orbit · Reference & Transactive"]
      R1["Ref · AlphaXiv Notes (Read-only)"]
      T1["Transactive Map\nKnows: Architect(Arch), Critic(Audit)"]
    end

    ISO["🔒 User Memory Boundary — Isolated\n(No implicit read or write access)"]
  end

  CORE <== "Direct Write" ==> P1
  CORE <== "Direct Write" ==> P2
  CORE -- "Propose Update (MemTX)" --> S1
  CORE -- "Read + Append" --> S2
  CORE -. "Read Only" .-> R1
  CORE -. "Read (AMOD Updated)" .-> T1
  CORE x--x ISO
```

#### Visual Encoding & Direct Interactions
1. **Center Node — Context Snapshot Ring**:
   - Displays Mira's avatar inside a subtle dual ring: **outer ring** = total registered chunks (`8 bound`); **inner highlighted arc** = chunks actually retrieved into her *last Run's `ContextSnapshot`* (`3 / 8 retrieved · 9.4k chars`).
   - Hovering or clicking `"Highlight Last Snapshot"` dims the 5 unretrieved chunks and illuminates the 3 retrieved chunks — making **`Binding ≠ Injection`** instantaneously tangible.
2. **Edge Semantics (No Legend Needed After 2 Seconds)**:
   - **Thick solid double line** (`Direct Write` — Personal Core only)
   - **Warm amber dashed line + badge** (`Propose Update` — highlights pending `MemTX` diff awaiting commit)
   - **Solid single line** (`Append` — append-only buffer)
   - **Fine dotted line** (`Read` / `Subscribe` — read-only reference or subscribed stream)
   - **Broken crossed boundary bar** (`Isolated` — separates User Memory cleanly outside the orbits)
3. **Co-Subscriber Avatars on Shared Chunks**: Shared GSC chunk cards display tiny `18px` `CoworkerAvatar` chips of other Coworkers registered to the same chunk — showing shared knowledge overlap at a glance.
4. **Direct Manipulation**:
   - **Click any Chunk Node** → Floating Inspector displays chunk version, latest excerpt preview, **Access Policy Pill Toggles** (`Read`, `Subscribe`, `Append`, `Propose`, `Direct Write`), pending `MemTX` Diff (`Commit` / `Rollback`), and `Unplug Chunk`.
   - **`+ Plug GSC Chunk`** button in stage top-right → inline search/picker popover (`--bg-float`) to wire a new chunk directly into the map with chosen Access Policy.
   - **Orbit Filter Pills** in stage top-left: `All` · `Personal` · `Shared` · `Thread` · `Reference` · `Transactive`.

---

### Lens 3 · `Collaboration Graph` — Rewirable InterCoworker Topology Canvas

**Replaces:** Static Crew cards + static peer text list.
**Visual Metaphor:** An **Interactive Organizational Graph** where Mira sits inside her live Crew or standing relationship network — and where **Collaboration Topology is a visible, switchable structural object**.

```mermaid
flowchart TB
  subgraph Modes["Stage Toolbar: Crew Selector [Research Crew ▾] · Topology Switcher"]
    M["Orchestrator–Subagent | Generator–Verifier | Agent Teams | Message Bus | Shared Blackboard | Dynamic DAG"]
  end

  subgraph Canvas["Interactive Topology Canvas (Example: Mid-Flight Shared Blackboard → Verifier)"]
    ARCH["Architect\nCoordinator · SVG 44px"]
    MIRA["Mira (Current)\nLiterature · SVG 48px ★"]
    R2["Archer\nSystems · SVG 44px"]
    BB[("Shared Blackboard\nHypothesis Board · v7 CAS\n2 locked partitions")]
    CRIT["Critic\nIndependent Verifier · SVG 44px"]
  end

  ARCH -- "Delegate (Envelope #14)" --> MIRA
  ARCH -- "Delegate (Envelope #15)" --> R2
  MIRA <== "CAS Read/Write" ==> BB
  R2 <== "CAS Read/Write" ==> BB
  BB -- "Checkpoint → Review" --> CRIT
  CRIT -. "Challenge / Verdict" .-> ARCH
```

#### Visual Encoding & Direct Interactions
1. **Stage Top Toolbar**:
   - **Context selector**: `[Standing Relationships]` *(long-term Collaboration Contract)* OR any active **`[Crew: Research Crew ▾]`** / **`[Session: Harness Study ▾]`**.
   - **Live Topology Switcher Pills**: `Orchestrator–Subagent` · `Generator–Verifier` · `Agent Teams` · `Message Bus` · `Shared Blackboard` · `Dynamic DAG`.
   - Switching the topology pill **physically re-layouts the canvas** to show how information and control flow under that topology:
     - *Orchestrator–Subagent*: hierarchical tree with Delegation Envelopes.
     - *Generator–Verifier*: paired creation/verification loop with explicit max-revision counter.
     - *Shared Blackboard*: central versioned Blackboard node with CAS partition indicators.
     - *Message Bus*: horizontal Topic Bus spine with subscription filter chips and per-Coworker wake-up budget bars.
     - *Dynamic DAG*: left-to-right task dependency graph with parallel branches and node checkpoints.
   - If viewing an active Crew/Session, switching shows a non-destructive preview bar: **`Propose Topology Switch (Checkpoint)`** — honoring transactional checkpoint switching (`SYSTEM-DESIGN.md §5.3`).
2. **Directional Primitive Edges**:
   - Edges visually differentiate `Delegate` (solid arrow), `Handoff` (bold transfer arrow with signed package glyph), `Review / Challenge` (amber curved return arc), `Ask` (light dashed line), and `Publish` (edge to output artifact).
3. **Click Peer Node → Transactive Affinity Card (AMOD Evidence)**:
   - Clicking `Architect` or `Critic` opens the floating Inspector showing the **empirical Transactive relationship with Mira** (e.g., *Handoff fidelity: high · Review acceptance: 88% across 16 runs · Role overlap: low · Last AMOD review: 2d ago*) — objective collaboration telemetry, never HR stars.
4. **Click Any Edge → Relationship Contract Editor**:
   - Lets the user inspect or edit permitted primitives between Mira and that peer (`Can Delegate`, `Can Handoff`, `Can Review`, `Shared Chunks`) right in context, plus `+ Connect Coworker` in stage top-right.

---

## 5. The Quiet Governance Drawer (`Configure ⚙`)

By moving all form-heavy administration into a **480px slide-over drawer** (`--bg-surface`, `--rim`, `box-shadow: var(--shadow-float)`, dismissible via `Esc` or `×`, URL-synced when opened via `/coworkers/:id/config`), the main studio stays pure, visual, and uncluttered while preserving 100% of configuration power.

Inside the drawer, five calm collapsible/flat sections (matching `User` settings craft):
1. **Identity**: Avatar preview (`48px`), Name, Role/Specialty, concise Description.
2. **Responsibilities**: Editable `Responsible for` (`forWork`), `Not responsible for` (`notFor`), `What good output looks like` (`output`) with inline `Save changes` (`data-save-responsibilities`).
3. **Mind Framework (`v1`)**: The 6 structured dimensions (`Reasoning principles`, `Context policy`, `Uncertainty policy`, `Decision rules`, `Reflection`, `Method selection`) + version indicator.
4. **Employment, Participation & Raw Grant Matrix**: Workspace **Employment (入职)** rows + nested Project **Participation (参工)** rows (`+ Enroll in workspace`, `Remove`), plus expandable raw `Self ∩ Workspace ∩ Project` capability toggles for power audits.
5. **Runtime, Wake-up Governance & Lifecycle**: Preferred model, per-Run step/token budget, concurrency cap, event **Wake-up Quota** + instant **`Mute all event triggers`** circuit-breaker switch, `Pause / Resume` (`data-config-status`), `Archive`, and `Delete` (`data-coworker-delete`) with inline confirmation strip (no modal).

---

## 6. Honesty Rules & Progressive Visual States (Before Full Runtime Exists)

Visual richness must **never** mean fake data or fabricated numbers. Every lens renders honestly at every stage of backend readiness:

| Lens | Early State (No Live Runtime / GSC Yet) | Live State (Full v2.0 Runtime) |
| --- | --- | --- |
| **Work Footprint** | Renders Mira anchored on the left with real bound/participating Threads & pinned Artifacts from existing stores; unlinked lanes (`GSC`, `Boards`, `Handoffs`) show quiet dashed silhouettes labeled `"Not connected yet"` — zero fake timestamps or invented runs | Live component flow, real `L0–L3` operation connectors, real `Undo` tokens and `Needs you` approval cards |
| **Memory Map** | Renders Mira in center + real pinned Artifacts / local declared Notes in the Reference/Shared orbits; empty Personal/Transactive orbits render subtle dashed empty slots (`"+ Register when GSC connects"`) + the real `User Memory Isolated` boundary | Live GSC Chunk constellation, real `Last Run Snapshot` highlight ring, real co-subscriber avatars and `MemTX` diff commits |
| **Collaboration Graph** | Renders Mira + existing Coworkers from the directory/teams in `Standing Relationships` mode; topology switcher lets users explore/configure intended Crew topologies cleanly with an honest tag (`"Declared topology · runtime coordinator pending"`) and empty Transactive note (`"Populates after first reviewed run"`) | Live active Crew topologies, real in-flight delegation envelopes, live Checkpoint topology switch, real AMOD Transactive affinity metrics |

---

## 7. Aesthetic Craft, Responsive Behavior & Three-Theme Parity

### 7.1 Visual Craft Guidelines (Anti-Clutter Guardrails)
- **Calm computational aesthetic**: Spatial canvases are NOT neon sci-fi graphs. Nodes use `--bg-elevated` with `1px var(--rim-strong)` and generous padding; connectors use quiet `1.5px` strokes in `--line-strong` and `--ink-3`, reserving `--accent` / `--warn` / `--error` strictly for active focus, pending proposals, and risk states.
- **Readable density**: Cap visible primary nodes in a single viewport cleanly (e.g., group overflow chunks into `"+4 more"` expandable cluster pills) so the canvas never degrades into a hairball.
- **Keyboard & accessibility**: Every visual node and connector is a real focusable DOM element (`<button>` / `<a>`) layered over SVG edges (hybrid HTML-nodes + SVG-edges architecture — crisp text rendering, native screen-reader & keyboard navigation, effortless theme token support, zero blurry `<canvas>` text).

### 7.2 Responsive Adaptation
- **`>= 1200px` (Flagship `1440 × 900`)**: Full `1080px` studio width; Focal Stage `min-height: 540px`; floating Inspector card overlays cleanly inside the right `320px` of the stage without shifting the whole page.
- **`860px – 1199px`**: Stage scales fluidly; horizontal lanes compact gracefully; Governance Drawer stays `440px` slide-over.
- **`< 860px`**: Focal Stage gracefully switches to a compact vertical connected-node flow (preserving visual edges & badges while staying single-column readable); Inspector opens as a bottom inline sheet inside the stage.

### 7.3 Three-Theme Parity (`themes.css`)
- **`dark` (Flagship)**: `--bg-paper` (`#0E0E10`) page, `--bg-surface` (`#17171A`) spatial stage with subtle `rgba(255,255,255,0.04)` dot grid, `--bg-elevated` (`#202024`) nodes, `.glass` on Floating Inspector & Governance Drawer, `#000` `--avatar-ground`.
- **`warm`**: Paper ground (`#F7F2E9`), `--bg-surface` (`#FCFAF5`) stage with subtle warm sepia dot grid, `#FFF` `--avatar-ground`, terracotta `--accent` (`#A85B38`) on active lens & focus ring.
- **`light`**: Crisp neutral white ladder, clean hairline connectors, `#FFF` `--avatar-ground`, full AA contrast on all `11px` mono labels.

---

## 8. Legacy Selector & Route Compatibility

To ensure future implementation does not silently break existing tests or links:
- Preserve `data-coworker-avatar`, `data-coworker-pause`, `data-pinned-artifact="<id>"` on the studio surface.
- Preserve `data-save-responsibilities`, `data-add-membership`, `data-remove-membership="<wsId>"`, `data-mind-framework`, `data-config-status`, `data-coworker-delete` inside the Governance Drawer.
- Keep `/coworkers/:coworkerId/config` functional by mounting the same `CoworkerDetail` studio with the Governance Drawer pre-opened.
