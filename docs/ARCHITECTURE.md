# Architecture and current boundary

## Running components and source

- **Dashboard/API source:** `dashboard/`, Next.js App Router + React + TypeScript. Existing Vercel project root is `dashboard/`; deployment of the current working tree still needs verification.
- **Android source:** `android-companion/`, one small native app targeting API 23+. It uses Android Keystore for its per-device bearer token and WorkManager for best-effort heartbeats. No APK or hardware test has been produced.
- **Shared source of truth:** existing Supabase project `perjarvis`, Singapore region. Auth, PostgreSQL, RLS, Storage, and Realtime were healthy when last checked. Storage is not used for personal files; Realtime is used by the health probe only.
- **Assistant providers:** Mock returns clearly labeled deterministic output; Ollama is restricted to `127.0.0.1:11434` on the JARVIS server. Remote Gemini/Groq/OpenRouter/OpenAI-compatible dispatch requires explicit per-user opt-in, a separate global server kill switch, daily and monthly positive caps, model prices, server secrets, and service-only atomic budget RPCs. Current server kill switch/caps are off/zero, so remote requests are blocked before provider dispatch. No fallback is present. The API reloads conversation history and memory preferences from owner-scoped records and writes usage telemetry server-side.
- **Google integration:** OAuth code requests only Calendar read-only and Gmail metadata-only scopes; access tokens are encrypted server-side. User content routes are on-demand and return data transiently, not persisted. They remain unavailable until OAuth client, encryption/HMAC keys, redirect URI, service-role key and an approved reachable host are configured.
- **Device API:** signed-in one-time code issuance, atomic device enrollment, hashed revocable token storage, and a schema-limited heartbeat route. A regular heartbeat fulfills fixed read-only status requests and updates their audit rows; no remote command executor, file sync, or notification worker exists. API deployment needs service-role credentials.
- **Personal data:** accounts own records with RLS. Profiles/settings initialize on Supabase Auth user creation; the UI creates a settings row for an existing account if needed.

## Database domains

Core tables cover profiles, settings, devices/capabilities/heartbeats, conversations/messages, memories, skills, permissions/executions, reminders, local calendar events, notes, activity, provider/model configuration/usage, sync jobs and notifications. Later migrations add the monthly AI ledger, secure pairing codes/device tokens, and encrypted Google credential storage. Sensitive server-only tables have RLS and no `anon` or `authenticated` SELECT grants. No user/device/OAuth records were seeded.

A device appears in the dashboard after owner registration or successful one-time pairing. “Online” is computed from a real heartbeat no older than five minutes. “Request status” queues a fixed read-only request that is fulfilled by the next regular heartbeat; the dashboard refreshes while its Devices page remains open. It does not send commands to the device.

## Explicitly not operational

No built APK, physical device pairing/test, Jio JMSC200A integration, wake-word detector, phone command executor, arbitrary-shell tool, file transfer, push notification worker, external Google writes, email body access, or production OAuth consent exists. Local reminders are not alarms. The device registry must not be treated as proof of connected hardware. The Jio box remains limited to normal user-operated browser use until a supported integration is proven.

## Why there is no LangGraph/MCP service now

The assistant supports one bounded model response and no tool calls or multi-step orchestration. Adding a general agent framework would increase privileges without enabling a verified feature. Any future tool action should be a typed allowlisted adapter with strict input validation, explicit per-user permissions, audit logging, and confirmation for sensitive operations.
