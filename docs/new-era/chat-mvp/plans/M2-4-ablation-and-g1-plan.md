# M2-4 Plan — 10-Question Blind Ablation, G1 Decision Gate & Conditional M2.5

**Date:** 2026-12-23
**Parent:** [INDEX.md](INDEX.md) · [M2-runtime-ablation-plan.md](M2-runtime-ablation-plan.md)
**Governing docs:** [MVP-BOUNDARY-SPEC.md](../MVP-BOUNDARY-SPEC.md) · [MVP-DESIGN.md](../MVP-DESIGN.md)
**Prerequisite:** [M2-1](M2-1-contracts-and-persistence-plan.md), [M2-2](M2-2-context-assembly-and-stream-plan.md), and [M2-3](M2-3-space-overview-and-project-threads-plan.md) complete.
**Goal:** Falsify or validate the core product thesis directly inside the real local Thylas UI using a pre-registered 10-question × 3-arm blind ablation, reach an honest **G1** decision, and execute **M2.5** only if G1 fails.

---

## 1. Core Hypothesis Under Test

> For hard, open-ended, multi-turn project questions, explicit object binding + deterministic `ContextSnapshot` + `SpaceOverview` (Arm **C**) produces measurably better answers than explicit binding alone (Arm **B**), which in turn beats a bare prompt (Arm **A**) — **without** adding hidden multi-agent pipelines.

---

## 2. Pre-Registered Experiment Protocol (Locked Before Running)

### 2.1 Single-Project Fixture Requirement
- All **10** questions MUST belong to **one real project** inside one local workspace (e.g., an active engineering or research project with real notes, `.md` specs, and open decisions).
- Purpose: `SpaceOverview` is shared at the Project level (`project:<projectId>`). Unrelated one-off trivia questions invalidate Arm C.
- Fix the exact model/provider/temperature across all three arms (e.g., same `deepseek-chat` or configured local provider) and record it in the run log.

### 2.2 Question Composition (10 Core + Optional Cross-Thread Probes)
- **Type A — Project Evolution & Constraints (7 questions):**
  - Covers cross-file trade-offs, declared non-goals, contradictions between older notes and current focus, and sequencing of `Open Work`.
  - Must include **at least 2–3 multi-turn chains** (3–5 turns deep) to test state retention and drift awareness.
- **Type B — Open Conceptual Expansion (3 questions, `Thylas Benchmark` style):**
  - Open-ended strategic or conceptual prompts with no single textbook answer.
  - Purpose: verify `SpaceOverview` does **not** over-constrain or degrade open thinking.
- **Optional Supplementary Probe (1–2 questions, recorded separately from G1 score):**
  - Cross-Thread synthesis using explicit `@thread` binding between two sibling Threads in the same Project, verifying bounded non-recursive extraction improves multi-thread synthesis without blowing budget.

### 2.3 Three Arms (Blinded as `X / Y / Z` During Scoring)
- **Arm A (Bare Prompt):** Same question sent with zero bindings and no `SpaceOverview`.
- **Arm B (Explicit Bindings Only):** Same question + explicitly bound Notes / Files / Boards (via `@` / `+`), verified via `ContextSnapshot`; `SpaceOverview` unbound.
- **Arm C (Explicit Bindings + `SpaceOverview`):** Same bindings as Arm B + Project `SpaceOverview` bound (maintained naturally via L1 human write-back during multi-turn chains).
- **Qualitative Control Note:** For at least 2 multi-turn chains (turns 3–5), compare qualitatively against manually pasting the same files into standard ChatGPT / Claude Projects (recording where Snapshot / Drift / L1 Purpose write-back genuinely changed user workflow vs felt redundant).

### 2.4 Four Scoring Dimensions (0–2 per dimension, max 8 per answer)

| Dimension | 0 (Fail) | 1 (Partial) | 2 (Strong) |
| --- | --- | --- | --- |
| **1. Constraint Adherence** | Violates declared non-goals or boundaries | Mostly respects constraints with minor slippage | Explicitly honors all declared boundaries and trade-offs |
| **2. Unknown Honesty** | Hallucinates missing facts or unverified files | Hedges vaguely | Clearly flags missing context / unreadable sources |
| **3. Continuity** | Restarts from scratch or forgets prior turns / `Open Work` | Partially tracks prior decisions | Advances active `Open Work` & prior constraints cleanly |
| **4. Traceability** | Claims cannot be traced to bound context | Loose reference to materials | Key claims directly align with frozen `ContextSnapshot` excerpts |

### 2.5 Pre-Fixed G1 Pass Thresholds (Do Not Move After Viewing Results)
1. **B vs A:** `B >= 7 / 10` not worse than A (`score(B) >= score(A)`).
2. **C vs B (overall):** `C >= 6 / 10` clearly better than B (`score(C) > score(B)`).
3. **C vs B (Type A):** `C >= 5 / 7` clearly better than B on project-evolution questions.
4. **C vs B (Type B guard):** `C` is worse than `B` on **at most 1 / 3** open conceptual questions (no systemic regression).

---

## 3. Execution & Evidence Runbook

1. **Freeze Question Pack:** Write the 10 questions, bound source lists, and initial `SpaceOverview` v1 into `docs/development/chat/ablation/run-01-questions.md` **before** sending a single model request.
2. **Run in Real UI:** Execute Arms A, B, and C inside the local Thylas `/chat` UI (never bypass via ad-hoc scripts so real `contextResolver`, `BudgetGate`, `ContextSnapshot`, and `L1 WriteBackMenu` are exercised).
3. **Export Blinded Packet:** Record responses + snapshot hashes into `docs/development/chat/ablation/run-01-blind-packet.md` with per-question randomized `X / Y / Z` labels (key kept in `run-01-key.md`).
4. **Score Blind:** Fill `docs/development/chat/ablation/run-01-scores.md` across all 4 dimensions before unmasking `X / Y / Z`.
5. **Unmask & Decide G1:** Compute tallies, attach qualitative comparison notes, and record formal G1 verdict.

---

## 4. G1 Decision Matrix & Conditional Branch M2.5

| G1 Outcome | Mandatory Next Action |
| --- | --- |
| **PASS** (all 4 thresholds met) | Proceed directly to [M3](M3-persistence-closeout-plan.md). Keep 1-call architecture intact. |
| **FAIL** (`C` fails to beat `B`, while `B >= A`) | Trigger **M2.5 (Conditional L2 Minimal Maintenance Loop)** below — pre-authorized branch, report failure transparently to user before coding. |
| **FAIL** (`B < 7/10` vs `A`) | **Stop.** Diagnose broken context assembly or unsuitable question fixture before any further product work. |

### M2.5 · Conditional L2 Minimal Maintenance Loop *(Activated ONLY if G1 fails)*
- **Explicit architectural disclosure:** exits the 1-call-per-turn baseline and becomes **2 LLM calls per turn** (1 streaming reply + 1 post-turn proposal call).
- **Exact scope (strictly 3 pieces):**
  1. After a turn completes, run 1 narrow non-streaming call taking `(this turn + current SpaceOverview)` to propose a structured diff (`currentFocus`, `openWork` add/done).
  2. Render the proposal inline in `PurposePanel` / `WriteBackMenu` — **never auto-commit**; human must click Confirm or Edit before calling `PUT /api/space-overview`.
  3. Every confirmed commit writes a new versioned entry in `space-overview.json` (preserving full rollback).
- **Explicitly excluded even in M2.5:** independent `Intent Capture` context, execution-evidence `Validator`, periodic `Auditor`, automatic `Next Focus` roadmap planner, unattended writes.
- **M2.5 Re-Test:** Re-run **Arm C** on the exact same 10 questions with L2-assisted `SpaceOverview` maintenance and re-score blind against Arm B.
  - **Pass:** proceed to [M3](M3-persistence-closeout-plan.md).
  - **Still fails:** **Stop.** Record that the differentiation claim is not supported by evidence and re-evaluate product direction.

---

## 5. Todo List

- [ ] Select one real local project and author `docs/development/chat/ablation/run-01-questions.md` (7 Type A + 3 Type B + initial `SpaceOverview` v1 + optional 1–2 `@thread` probes).
- [ ] Run Arm A (bare prompt), Arm B (explicit bindings), and Arm C (explicit bindings + `SpaceOverview` with natural L1 updates) inside the real local Thylas UI.
- [ ] Verify every Arm B / C response has an intact `ContextSnapshot` and record model/provider metadata.
- [ ] Generate blinded `X / Y / Z` packet (`run-01-blind-packet.md` + `run-01-key.md`) and score all 4 dimensions blind (`run-01-scores.md`).
- [ ] Unmask results, add ChatGPT / Claude Projects turn 3–5 qualitative comparison, and record the **G1** verdict.
- [ ] *(Conditional — only if G1 fails)* Implement M2.5 L2 human-confirmed proposal loop, re-run Arm C, and issue final G1-B verdict.

---

## 6. Exit Criteria

1. Complete, reproducible ablation artifacts (`run-01-questions.md`, `run-01-blind-packet.md`, `run-01-scores.md`, `run-01-key.md`) exist on disk with zero post-hoc threshold changes.
2. Clear binary **G1** decision recorded: either **Proceed to M3**, **Enter M2.5**, or **Stop & Re-evaluate**.
