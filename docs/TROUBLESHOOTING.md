# Troubleshooting

- **Dashboard asks for Supabase config:** set both browser-safe Supabase variables in `dashboard/.env.local`; restart `npm run dev`. Use an `sb_publishable_…` key and the matching HTTPS project URL.
- **Email confirmation opens localhost:** current Supabase Site URL is `http://localhost:3000`. Update Auth Site URL/redirect allow-list only after you have the final Vercel URL; configure email delivery first.
- **Sign-up email does not arrive:** Supabase currently requires email confirmation. Check project's SMTP/mail delivery/rate limits, and do not turn off confirmation as a shortcut for a public deployment.
- **Health probe says database missing:** apply `pdx_connection_check` migration on a new project only. It is already applied to `perjarvis`.
- **Health says offline/503:** the endpoint shows sanitized service statuses. Verify project URL/key match, project health and the read-only RPC. The endpoint does not check device connectivity.
- **AI button returns disabled/not configured:** no provider call is made unless a provider key, exact model price card, positive user limit, positive server global limit and server-only Supabase service-role key are configured. Check the selected model exists in the user's enabled provider records. Never put keys into the browser.
- **AI limit reached:** daily window is UTC. Check the user Settings limit, the server-wide ceiling, `JARVIS_MODEL_RATES_JSON`, and provider billing. The server-side reservation table serializes concurrent requests.
- **Device says waiting/offline:** no physical companion is currently installed. The registry has no real heartbeat until a supported agent is built and paired. A queued status request cannot deliver without that agent.
- **Microphone unavailable:** use a current browser on HTTPS or localhost, grant microphone permission, and ensure Web Speech recognition is available. Typed chat works independently.
- **Missing Jio TV/Google Calendar:** neither physical Jio capability test nor Google OAuth integration is available. No assumptions or fake connection status are used.
