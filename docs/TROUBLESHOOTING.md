# Troubleshooting

- **Dashboard asks for Supabase config:** set both browser-safe Supabase variables in `dashboard/.env.local`; restart `npm run dev`. Use an `sb_publishable_…` key and matching HTTPS project URL.
- **Email confirmation opens the wrong URL:** Supabase Site URL is currently the private preview alias and localhost is allowed for local development. Choose a stable approved production URL before changing it; configure mail delivery first.
- **Sign-up email does not arrive:** confirmation is required. Check Supabase SMTP/mail delivery/rate limits. Do not turn off confirmation as a public-deployment shortcut.
- **Health probe says database missing:** `pdx_connection_check` is already applied to the existing project. Do not apply it twice. For a separate project, apply the migrations in timestamp order.
- **Health says offline/503:** check matching public Supabase URL/key and service health. The health endpoint does not check phone connectivity.
- **Remote AI says disabled:** expected by default. Global Vercel flag is false, daily/monthly caps are zero, and there are no provider secrets or price card. No paid request is made. Remote calls require separate user and server authorization plus verified pricing.
- **Ollama unavailable:** the app probes only `127.0.0.1:11434` on the JARVIS server host. Starting Ollama on a phone or the user's browser computer will not make it reachable from Vercel. Never expose Ollama's port publicly.
- **Google connect is unavailable:** the app needs a Google OAuth web client, fixed HTTPS callback URL, AES token key, state HMAC secret, service-role key and public host. Arena connector credential validation is separate. After setup, Calendar and Gmail reads occur only when explicitly clicked; Gmail bodies are not requested.
- **Device pairing unavailable:** the device routes need to be deployed and a server-only service-role key must exist. Codes last ten minutes and are one-use. The preview is SSO-protected, so it is not a supported phone API host.
- **Device says waiting/offline:** this checkout now has companion source, but no APK has been built or installed and no physical phone has been tested. WorkManager is best-effort. A fixed read-only status request is reflected only after the device's next ordinary heartbeat; it does not wake the device or send commands.
- **Android companion build fails:** use JDK 17, Gradle 8.11.1+, Android SDK Platform 35, and pass `-PjarvisApiBaseUrl=https://your-approved-host`; no local SDK/Gradle is available in this sandbox.
- **Microphone unavailable:** use a current browser on HTTPS or localhost, grant microphone permission, and ensure Web Speech recognition is available. Typed chat works independently; there is no wake word.
- **Jio JMSC200A:** no direct integration or compatibility claim. Use normal supported browser access only; do not change firmware, provisioning, root/debug or security settings.
