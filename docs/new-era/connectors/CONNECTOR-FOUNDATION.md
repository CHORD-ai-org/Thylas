# Connect — Live OAuth Connector Foundation & Google Calendar MVP

**Date:** 2026-12-26  
**State:** Shipped (M0 + M1 + M2) · Verified by unit tests (19/19) & live browser QA  
**Purpose:** Record the completion of Thylas's first live external connector foundation — proven end-to-end with **Google Calendar (read-only)** — and define the generalization playbook for onboarding future connectors (GitHub, Google Drive, Notion, Linear, Slack, Figma, etc.).

---

## 1. Executive Summary

Prior to this milestone, every entry in `/connect` was static authored sample data. We have now shipped a **reusable server-side OAuth 2.0 connector foundation** together with **Google Calendar (read-only)** as its first reference adapter:

- **Zero plaintext credentials on disk, zero tokens in the browser:** OAuth tokens are encrypted at rest with **AES-256-GCM** inside per-owner local JSON files under `.workbuddy/integrations/` (git-ignored) and stripped before any API response.
- **Reusable OAuth 2.0 + PKCE (S256) engine:** Signed HttpOnly `state` cookies, 10-minute transaction TTL, open-redirect protection, automatic token refresh, upstream token revocation on disconnect, and honest `revoked` / `expired` state tracking.
- **Storage-agnostic interface:** All routes talk to `IntegrationStore`, so migrating from local encrypted JSON files to the planned Postgres `integrations` / `integration_events` tables requires swapping only the store implementation.
- **Reference-not-copy (`引用不复制`) & strict read-only MVP:** Google Calendar requests only `calendar.readonly`, `openid`, and `email`; events are fetched live on demand and never mirrored to disk.
- **Honest Connect UI:** `/connect` separates `LIVE` connections from static samples; `/connect/apps/app-gcal` reports missing server env vars and displays the exact copyable redirect URI when unconfigured; `/connect/integrations/live-gcal-*` renders live upcoming events, real activity logs, connection probing, reauthorization, and upstream-revoking disconnect.

---

## 2. Layered Architecture (Reusable Base vs. Provider Adapter)

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ UI Layer (Connect Surfaces)                                              │
│  src/pages/connect/{ConnectPages,parts}.tsx    ← Generic Live + Sample   │
│  src/pages/connect/GoogleCalendarPanel.tsx     ← Provider-specific UI    │
│  src/state/integrations.ts                     ← Generic client store    │
├──────────────────────────────────────────────────────────────────────────┤
│ Shared Wire Contract (Token-free public types & error envelope)          │
│  src/lib/integrations.ts                                                 │
├──────────────────────────────────────────────────────────────────────────┤
│ Server HTTP Router & Lifecycle Engine                                    │
│  server/routes/integrations.ts  (mounted in server/router.ts)            │
│  ├── Generic: list / get / delete / refresh / activity / auth guard      │
│  └── Provider dispatch: Google OAuth start/callback, probe, calendars,   │
│                         events                                           │
├──────────────────────────────────────────────────────────────────────────┤
│ Reusable Security & Persistence Foundation (Provider-Agnostic)           │
│  server/integrations/crypto.ts  ← AES-256-GCM + key resolution (.key)    │
│  server/integrations/store.ts   ← IntegrationStore + encrypted JSON file │
│  server/integrations/oauth.ts   ← PKCE S256 + HMAC state cookie + guard  │
├──────────────────────────────────────────────────────────────────────────┤
│ Provider Adapter (Swappable per external service)                        │
│  server/integrations/googleCalendar.ts ← Google OAuth + Calendar REST v3 │
└──────────────────────────────────────────────────────────────────────────┘
```

### 2.1 Reusable Foundation (Shared by All Future Connectors)

| Module | Responsibility | Reuse Guarantee |
| --- | --- | --- |
| `server/integrations/crypto.ts` | AES-256-GCM encrypt/decrypt, `CONNECTOR_ENCRYPTION_KEY` derivation, local random `.key` generation (`0o600`) when env var is unset | 100% provider-agnostic |
| `server/integrations/store.ts` | `IntegrationStore` contract (`list`, `get`, `findByAccount`, `upsert`, `remove`, `updateTokens`, `updateStatus`, `appendActivity`) + atomic per-owner encrypted JSON implementation + `toPublicIntegration()` token stripper | 100% provider-agnostic; Postgres backend can drop in behind `IntegrationStore` |
| `server/integrations/oauth.ts` | `generateCodeVerifier`, `computeCodeChallenge` (S256), `generateOAuthState`, HMAC-SHA256 signed HttpOnly `thylas_oauth_tx` cookie, 10 min TTL, `safeReturnTo()` open-redirect guard | Reusable across every OAuth 2.0 provider (Google, GitHub, Notion, Linear, Slack, Figma) |
| `src/lib/integrations.ts` | Shared `LiveIntegration` public schema, `LiveIntegrationStatus`, `IntegrationActivity`, standard `integrationFailure()` / HTTP status mapping | Extend with provider-specific read DTOs |
| `src/state/integrations.ts` | Client external store (`useLiveIntegrations`, `refreshLiveIntegrations`, `disconnectLiveIntegration`, `probeLiveIntegration`) | Directly serves every live provider shown in `/connect` |
| `server/config.ts` | Single env-var boundary (`readConfig`) | Add one typed block per new provider |

### 2.2 First Reference Adapter: Google Calendar (Read-Only)

| Module / Endpoint | Capability |
| --- | --- |
| `server/integrations/googleCalendar.ts` | Pure Node `fetch` adapter (injectable `FetchLike` for offline tests): `buildGoogleAuthUrl`, `exchangeGoogleCode`, `refreshGoogleToken`, `revokeGoogleToken`, `fetchGoogleUserEmail`, `listGoogleCalendars`, `listGoogleCalendarEvents` + `normalizeGoogleEvent` |
| `GET /api/integrations/providers/google-calendar/status` | Honest readiness check returning `{ configured, missing, redirectUri, scopes, readOnly: true }` |
| `GET /api/integrations/oauth/google/start` | Sets signed HttpOnly PKCE/state cookie and 302 redirects to Google consent screen (`calendar.readonly openid email`, `access_type=offline`, `prompt=consent`) |
| `GET /api/integrations/oauth/google/callback` | Validates state + PKCE cookie, exchanges code, reads account email, encrypts & persists tokens, logs activity, redirects to `/connect/integrations/:id?connected=1` |
| `GET /api/integrations`, `GET /api/integrations/:id` | Returns public metadata + activity log (tokens never returned) |
| `DELETE /api/integrations/:id` | Calls Google revoke endpoint (best-effort) and deletes local encrypted record |
| `POST /api/integrations/:id/probe` | Auto-refreshes expiring tokens (60s skew), checks live reachability, marks `revoked` on `invalid_grant` / `401` |
| `GET /api/integrations/:id/calendars` | Lists visible calendars (sorted with primary first) |
| `GET /api/integrations/:id/events` | Fetches expanded single/recurring events (`today`, `7d`, `30d`, or explicit `timeMin`/`timeMax`, optional `q`) and records real activity |
| `src/pages/connect/GoogleCalendarPanel.tsx` | Setup card (missing env pills + copyable redirect URI) and live detail page (Upcoming events preview, calendar switcher, range selector, probe, real activity, reauthorize, disconnect) |

---

## 3. Security & Product Boundary Invariants

Every future connector built on this foundation must preserve these invariants:

1. **Tokens never leave the server:** Browser responses only ever pass through `toPublicIntegration()`.
2. **Encrypted at rest:** Raw files under `.workbuddy/integrations/*.json` store `encryptedTokens` (`AES-256-GCM` with per-write random 12-byte IV and auth tag), never plaintext tokens.
3. **Fail closed when IdP is configured:** When `CHORD_ISSUER` is set (`sessionSource.mode === 'pending-idp'`), every protected `/api/integrations*` route returns `401 unauthorized` unless verified. Local single-operator dev mode (`CHORD_ISSUER` empty) uses the dev session cookie when present or scopes to `local-dev`.
4. **Least privilege, read-only first:** New connectors start read-only with explicit `beyond` statements listing what is intentionally impossible. Any future write scope must require explicit opt-in and a human confirmation step (Candidate → Review → Commit).
5. **Reference, not copy (`引用不复制`):** Connectors query external resources on demand rather than silently mirroring whole third-party accounts into Thylas.
6. **Honest configuration states:** Missing credentials disable authorization controls and name the exact environment variables needed; no mock flow ever claims a live connection.

---

## 4. Generalization Playbook: Onboarding the Next Connector

To add a new OAuth connector (e.g., **GitHub**, **Google Drive**, **Notion**, **Linear**, **Slack**, or **Figma**) on top of this foundation:

1. **Add provider env config (`server/config.ts` & `.env.example`):**
   Add `<PROVIDER>_OAUTH_CLIENT_ID`, `<PROVIDER>_OAUTH_CLIENT_SECRET`, and optional redirect URI to `ServerConfig`.
2. **Create a pure provider adapter (`server/integrations/<provider>.ts`):**
   Implement auth URL builder (reusing `oauth.ts` PKCE/state), token exchange/refresh/revoke, account identity lookup, and normalized read-only resource fetchers with injectable `FetchLike`.
3. **Register provider routes (`server/routes/integrations.ts`):**
   Reuse `IntegrationStore`, `ensureFreshAccessToken`, `resolveOwnerId`, and the existing `GET / DELETE /api/integrations[/:id]` lifecycle; add provider-specific `status`, `oauth/<provider>/{start,callback}`, `probe`, and read endpoints.
4. **Add thin Connect UI panel (`src/pages/connect/<Provider>Panel.tsx`):**
   Plug the setup card into `ConnectAppDetail` for `app.id === 'app-<provider>'` and the live read preview into `ConnectIntegrationDetail` (routing by `record.appId`).
5. **Add offline deterministic tests (`server/integrations/*.test.ts`):**
   Verify `not_configured` status, `pending-idp` 401 guard, OAuth PKCE/state mismatch rejection, token auto-refresh, upstream revoke on disconnect, and zero plaintext token leakage on disk.

---

## 5. Verification Record (2026-12-26)

- **Automated tests:** `server/integrations/integrations.test.ts` + `src/data/connect.test.ts` + `src/state/connect.test.ts` — **19/19 passed** (covers AES-256-GCM tamper/key checks, zero plaintext on disk, owner isolation, PKCE/state/open-redirect guards, full OAuth → refresh → events → revoke lifecycle, and `pending-idp` 401 fail-closed).
- **Static & build checks:** `npm run check` (`tsc --noEmit`), targeted `eslint` (0 errors, 0 warnings), and `npm run build` (`vite build`) all green.
- **Live browser QA (1440×900):** Verified `/connect`, `/connect/discover`, and `/connect/apps/app-gcal` against the running local server (`GET /api/integrations` and `GET /api/integrations/providers/google-calendar/status` returning `200 OK`, missing env pills, copyable redirect URI + toast, disabled `Authorize` button until configured, and `?oauth_error=` banner rendering).

---

## 6. Next Evolution (M3 & Beyond)

- **Chat `@` explicit context binding:** Allow users to explicitly attach a live calendar window (e.g., `Google Calendar · Next 7 days`) into a Thread's `ContextSnapshot` (never auto-injected).
- **Project Connections (`project_connections`):** Register `kind: 'google-calendar'` references (`integrationId:calendarId`) under `server/connectors.ts` health probes.
- **Postgres `IntegrationStore` backend:** Implement `createPgIntegrationStore` over `integrations` + `integration_events` tables when `DATABASE_URL` is active, without changing any route or UI contract.
- **Second connector validation:** Onboard **Google Drive** (reusing Google OAuth credentials with `drive.readonly`) or **GitHub** (`repo-read` / `issues-read`) to exercise multi-provider generalization.
