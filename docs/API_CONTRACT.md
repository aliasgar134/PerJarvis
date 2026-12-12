# API and data contract

All app APIs use HTTPS in deployed environments, `Cache-Control: no-store`, strict size limits, and generic errors. No route executes shell commands or treats model output as an operation.

## Dashboard HTTP

### `GET /api/health`
Runs four existing read-only Supabase probes (database, Auth, Storage, Realtime). Returns HTTP 200 only when all pass; otherwise 503. No phone state is inferred from this endpoint.

### `GET /api/assistant/chat`
Requires `Authorization: Bearer <Supabase access token>`. Returns non-secret readiness for Mock, local Ollama, and remote providers. The Ollama probe is a GET against fixed `127.0.0.1:11434`; it does not connect to a user's device. Remote provider availability stays false unless all server-side safety configuration is present. Readiness does not imply a model inference has run.

### `POST /api/assistant/chat`
Requires a valid signed-in bearer token, enabled owner-scoped provider/model record and owner-scoped conversation. JSON body includes only `provider`, `model`, and `conversationId` (8 KB limit). The server loads up to 30 most-recent user/assistant messages and saved personality from that user's database rows, rejects more than 60 KB of conversation text, and loads enabled memories only when the persisted `memory_enabled` preference is true. Client-supplied history, personality and memory context are not trusted. Output is capped; no tools are invoked. Successful local/mock/remote calls and provider failures are recorded to the user's model-usage history by the authenticated API route, never by client-submitted usage values.

Provider behavior:

- `mock`: deterministic “MOCK PROVIDER” output; no AI inference/provider call.
- `ollama`: server-side request to the fixed loopback Ollama URL only, with tools disabled and output cap. The JARVIS host must run Ollama and contain the selected model.
- `gemini`, `groq`, `openrouter`, `openai_compatible`: potentially billable remote APIs. Dispatch is rejected before any provider network request unless user `paid_provider_access` is true, server `JARVIS_PAID_PROVIDERS_ENABLED=true`, positive user/global daily and monthly caps exist, server secrets and exact model price exist, and the server-only Supabase budget key is present. The service reserves a conservative UTF-8-byte-based input estimate plus the configured 512-token output ceiling atomically in both daily and monthly ledgers before dispatch. Provider errors settle the reservation conservatively. There is no automatic fallback.

Remote environment variables: `JARVIS_PAID_PROVIDERS_ENABLED` (false by default), `JARVIS_MAX_DAILY_SPEND_USD=0`, `JARVIS_MAX_MONTHLY_SPEND_USD=0`, `JARVIS_MODEL_RATES_JSON`, the selected provider secret, and `SUPABASE_SERVICE_ROLE_KEY`. Current Vercel paid switches and caps are false/zero; no provider secrets or price card are configured. Free-tier marketing does not bypass this block.

## Device APIs

### `POST /api/devices/pair`
Requires a signed-in Supabase bearer token. Creates a high-entropy, one-time, ten-minute pairing code, stores only its SHA-256 hash, and limits code issuance to five per account per 15 minutes. The raw code is returned once to the owner. Requires the service-only Supabase key and device migrations.

### `POST /api/devices/enroll`
No normal account bearer token. Accepts the one-time code plus strict Android identity metadata. A service-only atomic RPC consumes the code once, creates an owner-scoped device node, and stores only a hash of a randomly generated device bearer token. Returns the plaintext token once to the companion. Invalid/expired/used codes are indistinguishable. Pairing requires HTTPS.

### `POST /api/devices/heartbeat`
Requires the per-device bearer token (never the Supabase anon key). Verifies the token hash and active device; accepts only battery, storage/memory sizes, network enum, CPU ABI, Android release and agent version; nullable battery/storage/memory values represent unavailable readings and are displayed as unknown, not zero. Rate limits one heartbeat per 45 seconds; writes only the minimal heartbeat; rejects revoked devices. The next regular heartbeat fulfills queued fixed `device.request_status` records and stores the same minimal summary in the audit rows; this is a read-only acknowledgement, not a device command or polling queue. No location, contacts, installed apps, microphone, arbitrary commands, or file transfer are exposed. Deleting a device cascades token revocation.

## Google OAuth and read-only data

All user-facing routes below require a signed-in Supabase bearer token except the OAuth callback, which validates a ten-minute HMAC-signed, HttpOnly, Secure, SameSite=Lax state cookie bound to the user. Tokens are encrypted with an application AES-256-GCM key before they enter a service-role-only table.

- `POST /api/integrations/google/authorize`: begins OAuth consent for `calendar.readonly`, `gmail.metadata`, `openid`, and verified email. Does not read Google content.
- `GET /api/integrations/google/callback`: exchanges the user-approved code, checks returned scopes and account email, encrypts tokens and redirects to the app. Client ID/secret, fixed HTTPS redirect URI, token encryption key, state HMAC secret, and service-role key must be configured.
- `GET /api/integrations/google/status`: reports connected/configured status and account email only; it does not fetch email or events.
- `POST /api/integrations/google/calendar`: fetches at most 20 upcoming primary-calendar event summaries/start/end; read-only. Returned data is ephemeral and not persisted.
- `POST /api/integrations/google/gmail`: fetches at most 10 inbox message headers (From/Subject/Date) with Gmail `metadata` format; no message bodies. Returned data is ephemeral and not persisted.
- `DELETE /api/integrations/google/status`: requests provider revocation and deletes this user's locally encrypted token bundle.

Google access occurs only after user OAuth consent and an explicit “load” button. The Arena connector credentials are not app OAuth credentials. No Google account or content has been connected/read by this implementation. Write scopes, sending mail, event creation, attachments, and background sync are not supported.

## Database ownership

The browser uses the Supabase publishable key and signed-in JWT only. `jarvis_ai_budget_monthly`, reservations, device pairing codes/tokens and Google credentials have RLS enabled and no browser grants. Server-only routines use Supabase service role after validating user/device identity. Provider/Google secrets are never placed in personal tables or browser code. Conversation history is not silently converted into long-term memory.
