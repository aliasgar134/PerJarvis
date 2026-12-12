# Installation and deployment

Status checked 12 Dec 2026. The current branch now contains the AI safety, Google read-only integration, and universal Android companion source. Hardware pairing, Google consent, and a production launch are not verified by a code build alone.

## Local dashboard

1. Install Node.js 22.18 or later.
2. `cd dashboard && npm ci`.
3. Copy `.env.example` to `.env.local`.
4. Set the existing Supabase project's HTTPS URL and publishable key. Never put service-role, OAuth, encryption, or provider secrets in a `NEXT_PUBLIC_` variable.
5. `npm run dev` then open `http://localhost:3000`.
6. Register with an email and password. Supabase requires email confirmation; mail delivery and a real account's confirmation/sign-in flow remain untested.

`npm test`, `npm run typecheck`, and `npm run build` are local checks. `npm run build:vercel` also runs live Supabase connection probes and requires the two public Supabase values. Mock provider responses make no model inference; local Ollama requires the JARVIS server host to have Ollama at fixed loopback `http://127.0.0.1:11434`. Do not expose Ollama's port publicly.

## Supabase

The existing `perjarvis` project (`jbusbnfcftkztcdihenz`) is active/healthy. Migrations recorded in the project are:

- `20261212175256_pdx_connection_check`
- `20261212181437_jarvis_core`
- `20261212181924_jarvis_ai_budget`
- `20261212184708_jarvis_safe_local_ai`
- `20261212184719_jarvis_device_pairing`
- `20261212184725_jarvis_google_oauth`

The sensitive monthly budget, reservation, pairing code, device-token, and Google credential tables have RLS enabled and no `anon`/`authenticated` SELECT grants. The new migrations do not fabricate users or devices. For a separate project, apply migrations in timestamp order and verify policies and function privileges before connecting it.

Supabase Auth: email/password and sign-up are enabled; auto-confirm is disabled. The Site URL is the private preview alias; localhost is allowed for development. Google Auth provider sign-in remains disabled—JARVIS's Google integration uses its own Google OAuth client. Choose a stable approved site URL and exact Auth redirect allow-list before public deployment. Configure outbound email separately.

## Remote AI: zero spend by default

Vercel project settings now include:

- `JARVIS_PAID_PROVIDERS_ENABLED=false`
- `JARVIS_MAX_DAILY_SPEND_USD=0`
- `JARVIS_MAX_MONTHLY_SPEND_USD=0`

No remote provider keys or positive model price card are configured. Remote requests are blocked by code unless an administrator explicitly enables the global kill switch and both positive server caps, while a signed-in user also explicitly enables the route and sets positive daily and monthly user limits. Exact current price rates and a server-only `SUPABASE_SERVICE_ROLE_KEY` are additionally required for atomic daily/monthly reservations. Do not set any of these positive without separate approval. Automatic paid fallback is not implemented.

The provider settings let a user add a Mock route or a local Ollama model. Mock is deterministic placeholder output only, not an LLM. Ollama discovery and requests target `127.0.0.1:11434` on the JARVIS server itself; they do not reach a user's device from Vercel. Remote free-tier offers are still disabled because quotas/terms can change or cross into billable use.

## Google Calendar and Gmail

The app requests only `calendar.readonly` and `gmail.metadata` scopes plus the identity scopes needed to show the connected account. Calendar reads return up to 20 upcoming event summaries; Gmail reads at most 10 inbox headers (From/Subject/Date), never message bodies. Data is fetched only when a signed-in user clicks the corresponding load button and is not copied into the JARVIS database. The user can disconnect; the service deletes its encrypted token bundle and requests provider revocation.

The Arena Gmail/Calendar connector credentials validate, but they cannot be reused as the app's OAuth client and no mailbox/calendar data was accessed. To enable the app integration, a project owner must create/configure a Google OAuth web client and add the exact redirect URI:

`https://<approved-host>/api/integrations/google/callback`

Set these server-only Vercel variables: `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `JARVIS_GOOGLE_REDIRECT_URI`, a Base64-encoded random 32-byte `JARVIS_GOOGLE_TOKEN_KEY`, `JARVIS_GOOGLE_STATE_SECRET` (at least 32 unpredictable characters), and `SUPABASE_SERVICE_ROLE_KEY`. Never send these secrets in chat or commit them. The current private preview's SSO gate may prevent Google's callback from reaching the app; use a properly approved reachable host. No OAuth consent or personal data read has happened yet.

## Universal Android companion

Source is in `android-companion/`. It is one native app targeting API 23+ (Android 6 and newer), identifying the model from public Android Build fields and generating a random per-install ID. It stores the per-device token encrypted with Android Keystore and reports only battery, app-data storage, available memory, network type, ABI, Android release and agent version. It requests no location, contacts, camera, microphone, or shell permissions. Background check-ins use WorkManager and may be delayed by OEM battery policy.

This workspace has no Android SDK, Gradle installation, `adb`, or connected devices: **the universal companion has not been built or physically tested here**. Separate Session-2 Termux-agent inspection evidence is documented, but it does not validate this app. Build instructions and the `-PjarvisApiBaseUrl=https://...` parameter are in `android-companion/README.md`. The build needs an approved HTTPS host, current Android SDK 35, JDK 17, Gradle 8.11.1+, the device routes, and server-only Supabase service-role configuration. Each device needs an explicit one-time pairing code; the preview is private/SSO-protected and cannot currently serve as a supported phone endpoint.

Redmi 8A Dual, Redmi 5 and Honor NEM-L22 compatibility still requires read-only inspection and physical testing with the owner present. The Jio JMSC200A is **not** targeted by this APK. Use normal supported browser access only until a vendor-supported integration is independently proven; do not root, flash, spoof ACS/TR-069, disable security, or modify JioOS. No device was paired or changed here.

## Vercel and production

The existing `perjarvis` project is linked to this repository with `dashboard/` as its root and uses `npm run build:vercel`. PR #2 was merged to `main`; its Vercel preview checks passed. The merge automatically triggered a production build, which was canceled before completion because production deployment was not separately authorized, so the prior production deployment remains in place. Follow-up PR #3 is pushed and its Vercel preview check passed; it has not been merged or production deployed. Separate Session-2 commits that Vercel cannot attribute remain blocked; do not rewrite or deploy another session's branch. Choose an approved stable production URL and obtain authorization before starting a production deployment.

After deployment, verify the health endpoint, the read-only OAuth status, and an approved signed-in flow. Do not test Google data reads without explicit user consent; don't make any remote AI request while the global switches and caps remain zero. A ready Vercel deployment is not evidence that Android devices, email delivery, OAuth, or the production user flow work.
