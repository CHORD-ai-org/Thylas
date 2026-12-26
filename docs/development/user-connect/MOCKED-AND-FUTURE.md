# Mocked and future — User & Connect

What is sample data, what is real, and what a backend would have to provide. The
interface already says these things in place; this file is the same list in one row
per fact, so a future reader does not have to rediscover them from the code.

> **2026-12-26 update:** The reusable server-side OAuth 2.0 connector foundation
> (`server/integrations/{crypto,store,oauth}.ts`, `server/routes/integrations.ts`)
> and the first live read-only connector (**Google Calendar**, `app-gcal`) have
> landed. See [`../../new-era/connectors/CONNECTOR-FOUNDATION.md`](../../new-era/connectors/CONNECTOR-FOUNDATION.md) for the full
> architecture, security invariants, and generalization playbook for future
> providers.

## Mocked in this build

| # | Fact | Where it shows | What is actually true |
| --- | --- | --- | --- |
| M1 | The four sample connections (GitHub, Slack, Google Drive, OpenAlex) | Connected list, detail pages | Authored in `data/connect.ts`. No OAuth client exists for these four yet; live connections (starting with Google Calendar) appear above them with a `LIVE` badge. |
| M2 | Sample `lastAccessed` and Activity entries | Sample Connected rows, sample detail Activity | Sample rows remain static; live connections record real access timestamps and real activity events on the server. |
| M3 | Catalog availability tiers | Discover | The tier is a fact about this build's scope, not the app's real-world integrability. |
| M4 | Usage meters and plan | User → Identity | What the metering service would return; the billing provider is not connected. |
| M5 | Compute pool summary numbers | User → My environment | Read live from the compute store — real relative to the compute seeds, which are themselves samples. |

## Real in this build

| # | Fact | Where | What is actually true |
| --- | --- | --- |
| R1 | Display name override | User → Identity, rail footer | Persisted `thylas:user:v1`; empty input restores the provider name. |
| R2 | Row density | User → Preferences | Persisted; sets `--h-row` on change. |
| R3 | Landing page | User → Preferences | Persisted; the router's index redirect reads it. |
| R4 | Default workspace | User → Preferences → My environment | Persisted; resolved against the live workspace list, so a deleted one degrades honestly. |
| R5 | Disconnect a connection | Connect detail | Live connections revoke tokens upstream and delete encrypted local records; sample connections record a tombstone in `thylas:connect:v1`. |
| R6 | Register a custom integration | Connect → Custom | Stored locally with status "Registered · not connected"; nothing calls it. |
| R7 | Live Google Calendar OAuth connector (read-only) | Connect → Discover → Google Calendar, `/connect/integrations/live-gcal-*` | Real OAuth 2.0 + PKCE flow, AES-256-GCM encrypted local JSON store (`.workbuddy/integrations/`), automatic token refresh, live calendar/event preview, connection probe, real activity log, and upstream token revocation on disconnect. |

## What a backend must provide (future integration points)

1. **Additional OAuth provider adapters** — the OAuth PKCE + AES-256-GCM token store foundation is shipped (see [`../../new-era/connectors/CONNECTOR-FOUNDATION.md`](../../new-era/connectors/CONNECTOR-FOUNDATION.md)); remaining catalog apps (GitHub, Google Drive, Notion, Linear, Slack, Figma) can now generalize directly on top of it, and Postgres storage can swap in behind `IntegrationStore`.
2. **Identity service** — sign-out, avatar, sessions/devices replace the disabled rows.
3. **Integration runtime** — real connection state, real activity, sync scheduling;
   `lastAccessed` stops being sample data.
4. **Notification service** — the prototype switch becomes a real preference.
5. **Org policy service** — org-shared integrations (the Slack row) gain policy display;
   the boundary table in the brief stays the source of truth for who may see what.
