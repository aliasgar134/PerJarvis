# JARVIS universal Android companion (starter)

One native app targets Android API 23+ (Android 6 and later); it identifies manufacturer/model, Android release and ABI from public `Build` fields and uses a random per-install UUID. It does not collect Android ID, serial number, location, contacts, installed apps, camera, microphone, or arbitrary command output.

The companion implements an explicit one-time pairing-code exchange, stores the returned bearer credential encrypted with an Android Keystore AES-GCM key, and sends minimal heartbeat telemetry through WorkManager (15-minute minimum interval). Reported fields are battery percent, app-data storage capacity/free bytes, memory capacity/available bytes, network type, ABI, Android release and agent version. Background execution is best-effort under Android battery policies; no real-device reliability is claimed.

## Build

Requirements: JDK 17, Gradle 8.11.1+ (or a Gradle wrapper generated on a trusted build host), and Android SDK Platform 35. The sandbox used for this implementation has no Android SDK, Gradle installation, or attached devices, so **no APK has been built or tested**.

Set the eventual approved HTTPS JARVIS origin at build time; do not use localhost for a phone build:

```sh
gradle -PjarvisApiBaseUrl=https://your-approved-host.example :app:assembleDebug
```

The APK output is `app/build/outputs/apk/debug/app-debug.apk`. Use a signed release build for distribution. Do not commit signing keys or put Supabase/provider secrets in the APK. Android requests use only the HTTPS JARVIS API. The API must have the pairing/heartbeat migration applied and a server-side Supabase service-role key before enrollment can work.

## Pair and test

1. Configure a publicly reachable, approved HTTPS JARVIS host with the device API migration and server-only service-role key. The current preview is private/SSO protected and is not a supported mobile API endpoint.
2. Install the same APK on a supported phone. On each phone, enter a fresh one-time code created from the signed-in dashboard. Pairing code expires after ten minutes and can be used once.
3. Check the dashboard for the authenticated heartbeat and verify revocation by removing/revoking the device. Do not infer support from the model name alone.

The JMSC200A is not targeted by this Android APK. It remains limited to normal, user-operated browser access until a supported Jio integration is independently verified. No physical device or OpenCode/device-session interface was available here.
