# Architecture and current boundary

## Running components

- **Web UI/API:** `dashboard/`, Next.js 16 App Router + React 19 + TypeScript, hosted as a Vercel-ready project with `dashboard/` as project root. Uses browser PWA manifest and Supabase JS client.
- **Shared source of truth:** existing Supabase project `perjarvis`, Singapore region. Auth, PostgreSQL, RLS, Storage service and Realtime service were healthy when checked. Storage is not yet used for user files; Realtime is used only by the existing health probe.
- **API security:** `/api/health` exposes only sanitized service status/timing. `/api/assistant/chat` validates a signed-in user's bearer token, checks owner-owned conversation/provider configuration, never accepts tool execution, and uses server-only credentials. It requires a user cap, server cap, model price card and a server-only budget RPC to be configured. Provider output is limited to 512 generated tokens.
- **Atomic spend controls:** `jarvis_ai_budget_daily` serializes concurrent reservations per user and UTC day. Budget functions are `SECURITY DEFINER`, fixed `search_path`, and executable only by `service_role`; `anon` and `authenticated` were verified not to execute them. The service-role key must exist only in Vercel server environment or a private local environment file.
- **Personal data:** accounts own their data with RLS policies. `profiles` and `settings` are initialized when Supabase creates a new auth user. For any pre-existing account, the UI inserts its settings row using its own authenticated user ID.

## Database domains

The first core migration defines profiles, settings, devices/capabilities/heartbeats, conversations/messages, memories, skills, permissions/executions, reminders, calendar events, notes, activity, provider/model configuration and usage, sync jobs and notifications. Every user-data table enables RLS and uses the user ID or a policy that proves ownership through its parent device/conversation. AI spend reservations live in server-only tables.

No sample or mock records are seeded. A device appears only after the account owner registers it. “Online” is computed from a real heartbeat no older than five minutes; a recently stale heartbeat is labelled stale, otherwise offline/waiting. A queued status request is not a successful device action.

## Explicitly not running

No Android companion/API, pairing endpoint, device credential, heartbeat publisher, command-delivery worker, offline phone queue, PDX file sync, notification scheduler, LangGraph agent, MCP server, Google OAuth callback, Google Calendar sync, external web search, Home Assistant host, local inference server, Jio box integration, wake-word detector or Android APK is present. The dashboard represents these limitations explicitly. The user must not rely on local reminders as alarms or on the registry as a connected-device view until those services exist.

## Why there is no LangGraph/MCP service now

The delivered backend handles a small, deterministic chat request with no tool calls or multi-step state transitions. Adding an agent framework would not improve the current feature and would increase privileges/complexity. The web endpoint is intentionally model-only; the skill list is not an execution mechanism. A future orchestrator should use typed allowlisted tools and explicit confirmation boundaries before it is connected to device actions.
