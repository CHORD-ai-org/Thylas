# Thylas Coworker Avatar Visual System

**Version:** 3.0 *(Two-Layer Hybrid Editorial Portrait Pipeline)*
**Date:** 2026-12-25
**Supersedes:** v2.0 (2026-11-16, 3-hair-variant 48×48 SVG)
**Purpose:** Deliver distinct, museum-grade editorial colleague portraits that work instantaneously offline (Layer 1 Parametric Vector) and support style-locked AI generation or custom upload (Layer 2) without breaking dark/warm/light theme harmony.

---

## 1. Two-Layer Hybrid Pipeline

### Layer 1 · Parametric Editorial Vector Engine *(Always Available · Zero Latency)*
- **12 distinct archetypes** on a crisp `96×96` vector grid (`src/components/CoworkerAvatar.tsx`): windswept profile, sculpted bob, geometric high bun, architectural short crop, quiet left profile, scholar high-collar cowl, sweeping fringe, parted academic waves, minimalist clean dome, twin-wave crest, braided symmetry, and tall crest.
- **6 architectural background motifs** (corner reticles, meridian arc, horizon ticks, gallery margin, orbital ring, clean minimal) rendered at `0.22` stroke opacity and automatically suppressed at `size <= 28px` for sharp optical clarity.
- **6 subtle detail marks** (clean, thin round spectacles, rectangular frames, drop stud, collar pin, editorial monocle).
- **Binary ground invariant**: `--avatar-ground` remains `#000000` in dark and `#FFFFFF` in warm/light; figure carries the signature stroke hue (derived deterministically via FNV-1a or customized via `AvatarConfig`).
- **Instant customization**: `Reroll` (custom seed), archetype/motif cycling, and 6 curated theme cover hues — zero network required.

### Layer 2 · Style-Locked AI Portrait Pipeline *(Opt-In · Server-Backed)*
- **Prompt Compiler (`compileAvatarPrompt` in `src/lib/coworker-avatar.ts`)**: Translates `name`, `role`, `description`, `hue`, and art direction preset (`etched-ink` | `woodcut-minimal` | `architectural-line`) into a strictly constrained monochrome/single-ink editorial prompt (explicitly banning 3D plastic, neon glow, text, watermarks, photorealism, and rainbow gradients).
- **Pluggable Image Adapter (`server/ai/avatar-pipeline.ts`)**:
  - Supports **Gemini Image API** (`GEMINI_API_KEY`, default `imagen-3.0-generate-002`) and **OpenAI-compatible `/v1/images/generations`** (`OPENAI_API_KEY` + optional `AVATAR_IMAGE_BASE_URL` / `AVATAR_IMAGE_MODEL`).
  - `GET /api/coworkers/avatar/status` reports honest configuration state; `POST /api/coworkers/:id/avatar/generate` returns 3 candidates (or `503 not_configured` when no image key is set).
- **Validated Local Storage (`server/routes/coworkerAvatar.ts`)**:
  - `PUT /api/coworkers/:id/avatar` verifies genuine PNG/JPEG/WebP magic bytes (max `2 MB`), stores atomically under `<STORAGE_DIR>/avatars/`, and serves immutably via `GET /api/coworkers/:id/avatar/:file` with strict path-traversal protection.
  - Fallback guarantee: any load failure cleanly falls back to Layer 1 Parametric Vector.

---

## 2. Where It Surfaces

- `src/components/CoworkerAvatar.tsx`: single renderer across directory grids, list rows, `72×72` Living Desk Hero, `Collaboration Graph` nodes, `Memory Map` co-subscriber chips, and `⌘K` Command Palette (`20px`).
- `src/components/AvatarStudio.tsx`: interactive portrait studio embedded in `CoworkerNew` (commissioning) and `CoworkerDetail` (Governance Drawer).
