# Security and permission model

- Supabase Auth signs users in. Browser code uses only the project URL and publishable key. Personal records use RLS. No service key, OAuth secret, encryption key, or provider key enters the dashboard bundle.
- The chat endpoint validates the JWT, bounded body, enabled owner-configured model and conversation ownership. It reloads recent conversation messages, personality, and the memory-context switch from owner-scoped database rows; client-supplied chat history or memory is not trusted. It only sends user/assistant messages and never invokes tools or shell commands. Usage is written by the authenticated API route rather than accepted from client telemetry.
- **Remote AI dispatch is off.** Remote providers (even “free-tier” offers that could become billable) require both explicit user authorization and a server-side kill switch, positive daily and monthly user/global caps, a provider secret, an exact price card and service-only budget API. Vercel currently has the global flag false and caps zero; provider keys/rate card are absent. All missing/zero configuration fails closed before provider network access. There is no fallback. Mock mode is deterministic text and performs no model inference. Ollama is fixed to `127.0.0.1:11434` on the JARVIS server host to avoid arbitrary URL/SSRF configuration.
- Future remote spend is estimated/reserved in separate daily and monthly locked ledgers before dispatch, then settled. Budget tables/RPCs have RLS and browser grants disabled; service-role-only procedure permissions were checked. Price cards are operator-maintained, so enabling later requires current vendor pricing review.
- Pairing uses a one-use random code with short expiry, hash-at-rest, atomic consumption, hashed device bearer tokens, service-role-only storage, and revocation cascade. Heartbeats are schema-limited and throttled. A queued status-only request is fulfilled by the next ordinary heartbeat; it does not send a command or run an executor. No file transfer exists. The companion stores its token encrypted with Android Keystore and has no microphone, camera, location, contacts, or shell permissions. No device has yet been paired or tested.
- Google OAuth uses signed short-lived state, HTTPS fixed redirect URI, read-only Calendar and Gmail metadata scopes, and AES-GCM encrypted refresh/access tokens in a server-only RLS table. Calendar/inbox data is fetched only after the signed-in user presses a load button, is bounded to 20 event summaries or 10 header-only messages, and is not persisted. Disconnect deletes local tokens and requests provider revocation. Google client credentials are not configured; no personal content has been read.
- Tool operations are not LLM-callable. Arbitrary commands and remote shell are not implemented. Any future operation beyond fixed status collection needs an explicit allowlist, strict validation, per-user permission, device identity, timeout and audit; sensitive actions require confirmation.
- Long-term memory is never inferred from chat. A user explicitly creates/edits/disables/deletes memory; context use is a separate setting.
- Speech recognition is push-to-talk only, browser-permission controlled. No wake word, hidden recording, or audio retention/upload exists.

## Operational safeguards

1. Never commit `.env.local`, provider/API/OAuth credentials, signing keys, or a Supabase service-role key.
2. Keep all credentials server-only. Do not use `NEXT_PUBLIC_` for secrets.
3. Keep redirect URLs narrow and current. Prefer MFA for Supabase/Vercel/Google project owners.
4. Review migration SQL, RLS and function grants before each schema change. Do not remove RLS to make errors disappear.
5. Back up before schema changes and test restoration. Do not upload whole-device backups.
6. Treat user text, email headers and memory as untrusted content. Never add arbitrary command execution or unrestricted device control.
7. Never claim a build, pairing, mail read, Google consent, AI request or physical test succeeded unless the corresponding action was actually verified.
