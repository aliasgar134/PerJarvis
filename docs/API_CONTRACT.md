# API and data contract

## Dashboard HTTP

### `GET /api/health`
Runs the existing four read-only service probes (Postgres function, Auth settings, Storage bucket listing, Realtime temporary join). Returns `{ checkedAt, ok, durationMs, checks:[{service,state,durationMs}] }`, with HTTP 200 only when all pass; otherwise 503. No bucket names, raw errors or keys are returned. This does not indicate that any phone is online.

### `GET /api/assistant/chat`
Requires `Authorization: Bearer <Supabase access token>`. Returns only whether provider setup is available and a list of provider IDs with configured-key-presence booleans. Never returns secrets or model availability from a provider.

### `POST /api/assistant/chat`
Requires a valid signed-in Supabase bearer token. JSON body:

```json
{
  "provider": "groq",
  "model": "operator-selected-model-id",
  "conversationId": "user-owned-uuid",
  "messages": [{"role":"user","content":"..."}],
  "personality": "...",
  "memories": ["user-approved context"],
  "userDailyLimit": 0.5
}
```

The endpoint caps body/message/context sizes and output, validates provider/model membership and conversation ownership, and applies provider-specific adapters for Gemini or OpenAI-compatible APIs (Groq/OpenRouter/administrator-configured endpoint). The model ID is an operator/user setting; availability is not guaranteed. Only model responses are supported; no tools run. A success returns `content` and token/cost/latency metadata. Provider output and cost are estimated using the matching server price-card entry.

Configuration required for a paid request:

- provider key: `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, or `JARVIS_OPENAI_API_KEY`;
- `SUPABASE_SERVICE_ROLE_KEY` (server-only, budget reservation RPC only);
- positive `JARVIS_MAX_DAILY_SPEND_USD`;
- exact `provider:model` entry in `JARVIS_MODEL_RATES_JSON` with nonnegative `inputPerMillion` and `outputPerMillion` USD rates; and
- positive matching user `settings.values.daily_ai_limit_usd`.

The API reserves approximate worst-case spend in `jarvis_reserve_ai_budget` before contacting a provider and settles the reservation after the response; provider errors conservatively settle the reserved amount. There is no public unauthenticated device API, pairing route, heartbeat route, or completed command API in this version.

### Device API (Session 1, ratified 2026-12-13)

A per-device-token device API now exists in `backend/supabase/functions/`
(`register-device`, `device-heartbeat`, `issue-signed-url`, `file-upsert`,
`sync-report`) over the additive `pdx_*` tables from migration
`20261213120000_pdx_device_pairing.sql`, reusing `device_nodes` /
`device_heartbeats` / `sync_jobs`. It is not unauthenticated: pairing codes
and per-device revocable tokens replace any user JWT on devices, and the
service-role key stays server-side. Full contract, agent-side steps, and
the live deployment checklist: [`PDX_DEVICE_API.md`](PDX_DEVICE_API.md).
Until that migration + function deploy are applied to the live project,
agents remain in the honest LAN/local-queue mode described above.

## Database IDs and ownership

All browser operations use `auth.uid()` via Supabase RLS. A device heartbeat can only be read/written through its owner’s device node policy. A message can only be read/written when both the message user and conversation owner equal the signed-in user. Do not use service-role access for ordinary CRUD.
