# Chat / Thread MVP — Execution Plan Series

**Date:** 2026-12-22
**Governing spec:** [MVP-BOUNDARY-SPEC.md](../MVP-BOUNDARY-SPEC.md)
**Current build baseline:** [SPEC.md](../SPEC.md) · [AUDIT.md](../AUDIT.md)
**Language ruling `[C]`:** **English UI copy** across all Chat / Thread surfaces (matches existing `src/pages/chat/*`).
**Order ruling `[C]`:** **UI/UX first** (`M1` → `M2` → `G1` [`M2.5` if failed] → `M3` → `G2`).

---

## 1. Plan files

| Plan | Milestone | Focus | Status |
| --- | --- | --- | --- |
| [M1-ui-ux-plan.md](M1-ui-ux-plan.md) | **M1** | Full visual & UX refactor (English): Thread 3-column workbench, single floating traditional Composer + budget gate, readable stream + snapshot/drift UI, right Inspector + L1 `SpaceOverview` write-back | Done (2026-12-22; code + targeted tests + visual review in dark/warm/light green) |
| [M2-runtime-ablation-plan.md](M2-runtime-ablation-plan.md) | **M2 + G1 (+ M2.5)** | Real context resolution (client local + server authed), `AI_MAX_PROMPT` decoupling, `PUT /api/chat/state` fixes, `conversations.project_id` migration, `space-overview.json`, 10-question ablation & G1 gate | Ready |
| [M3-persistence-closeout-plan.md](M3-persistence-closeout-plan.md) | **M3 + G2** | Provenance Note save-back (GSC candidate meta), full e2e regression + `SPEC.md` update, G2 delivery evidence pack | Blocked on G1 |

---

## 2. Dependency map

```mermaid
flowchart LR
  M0["M0 · Boundary Spec\n(Done)"] --> M11["M1-1 · Shell, Tokens,\nSidebar, Inspector"]
  M11 --> M12["M1-2 · Floating Composer\n& Budget Gate"]
  M11 --> M13["M1-3 · Stream, Snapshot\n& Drift UI"]
  M11 --> M14["M1-4 · SpaceOverview\n& L1 Write-back UI"]
  M12 --> M21["M2-1 · Contracts, DB\n& PUT Fixes"]
  M13 --> M21
  M14 --> M21
  M21 --> M22["M2-2 · Context Assembly\n& Byte-Exact Snapshot"]
  M22 --> M23["M2-3 · SpaceOverview\nFile Persistence"]
  M23 --> M24["M2-4 · 10Q Ablation\n& Blind Eval"]
  M24 --> G1{"G1 · C > B?"}
  G1 -- "Yes" --> M31["M3-1 · Provenance\nNote Save-Back"]
  G1 -- "No" --> M25["M2.5 · L2 Proposal\nLoop & Rerun C"]
  M25 --> G1B{"Rerun C > B?"}
  G1B -- "Yes" --> M31
  G1B -- "No" --> STOP["Stop & Re-evaluate"]
  M31 --> M32["M3-2 · E2E + Unit\n& SPEC Update"]
  M32 --> G2["G2 · Delivery Gate"]
```

---

## 3. Hard guardrails across every plan

1. **Zero extra pipelines** in M1–M3: strictly **1** streaming model call per turn (`/api/ai/stream`). No Sectory, no Evaluater, no exploration loop, no RAG, no tools, no Coworker A2A, no Canvas auto-generation.
2. **No fake controls**: every visible button works, or is `disabled` with a reason, or is removed. Specifically: remove the out-of-scope `Extract artifacts` button from the chat header/empty state; keep GSC write hidden until a real endpoint exists.
3. **Reuse `themes.css`**: no second token scale. Build hierarchy from the 5-step surface ladder (`--bg-app → --bg-paper → --bg-surface → --bg-elevated → --bg-float`), `--rim`, and `.glass` (dark mode only).
4. **Preserve English UI copy** and **no modals except `⌘K`** (D-047) — confirmations, budget gates, and snapshot inspections expand inline.
5. **Respect existing e2e awareness**: see §4 below before changing any `data-*` attribute or footer string.

---

## 4. Known existing e2e checks affected by this refactor

Verified in `scripts/ui-checks.mjs` on 2026-12-22:

| Line | Current assertion | Why it changes | Required plan action |
| --- | --- | --- | --- |
| `:570` | `/^(deepseek\/)+deepseek-chat · dev endpoint · \d+ ms$/` | Removing `dev endpoint` debug copy | Update assertion in M1-3 to match new clean footer format |
| `:2954-2958` | On empty `/chat`, `[data-context-add]` count `=== 0` | Adding `+` context button in draft mode (bug fix) | Update assertion in M1-2 to expect `1` working add control |
| `:2962-2969` | On active chat, exactly one `[data-context-add]` inside pill | Keep single add control inside the floating Composer | Preserve `[data-context-add]` attribute and count `=== 1` |
| `:3007-3025` | Opens `[data-context-popover]`, clicks `[class*="popoverRow"]`, checks evidence on user turn | Must stay functional (fix workspace id loss) | Preserve selectors or update alongside M1-2 |
| `:3030-3063` | `[data-chat-toggle]`, `[data-chat-dock]`, shared conversation send/close | Dock shares `ChatCore` in compact mode | Verify intact in M1-1 & M1-3 |
| `:3084-3087` | Clicks `[data-extract-open]`, expects `[data-extract-panel]` | `Extract artifacts` removed from MVP Chat header | Decide in M1-1: retire check or move Extract trigger out of MVP Chat scope (documented explicitly) |

---

## 5. Defaults carried into M1 (confirm or override at M1 start)

- **`Q-C1` (context budget default `[P]`):** `32_000` characters (`CONTEXT_MAX_CHARS`), decoupled from `AI_MAX_PROMPT = 8000`.
- **`Q-C2` (`space-overview.json` scope `[P]`):** per-`projectId` when a Thread has one, otherwise workspace default.
- **Right Inspector default `[P]`:** open by default on independent `/chat` when viewport width `>= 1120px`, collapsible via header toggle; collapsed drawer toggle on narrower viewports and always drawer-toggle inside `ChatDock`.

---

## 6. Verification commands

```bash
npm run check     # tsc --noEmit
npm run lint      # eslint src server
npm test          # vitest run
npm run e2e       # node scripts/ui-checks.mjs
```
