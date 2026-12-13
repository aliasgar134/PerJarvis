# Android companion — installation & compatibility

The companion lives in `android-companion/` and targets **API 23+ (Android 6.0)** with
`targetSdk`/`compileSdk` 35. It uses **only** `androidx.work` and reads a minimal, allowlisted
set of `Build`/system fields. It never requests microphone, camera, location, contacts,
storage-read of user files, or shell permissions.

> **Honest status:** no signed APK has been produced in this workspace (no Android SDK/Gradle
> host here). Build it on an authorized Android build host or via the GitHub Actions workflow
> below. Physical enrollment still requires a reachable, non-SSO HTTPS JARVIS endpoint with
> the device migrations and a server-only `SUPABASE_SERVICE_ROLE_KEY`.

## Target devices

| Phone | Model | Android (as shipped → latest seen) | API | Companion |
|---|---|---|---|---|
| Redmi 8A Dual (`olivewood`, M2003C3K3I) | Xiaomi Redmi 8A Dual | 9 (Pie) → 10/11 (MIUI) | 28–30 | ✅ covered by minSdk 23 |
| Redmi 5 | Xiaomi Redmi 5 | 7.1.2 (Nougat) | 25 | ✅ covered by minSdk 23 |
| Honor NEM-L22 (Honor 5C / 7 Lite, `nemo`) | Huawei/Honor 5C | 6.0 (Marshmallow) → 7.0 (Nougat) | 23–24 | ✅ covered by minSdk 23 |

All three are **above** `minSdk 23`, so one universal APK installs on all of them. OEM
battery/Doze policies differ, so background heartbeat cadence is best-effort (WorkManager's
15-minute floor) and may be delayed when the device is idle — this is expected, not a bug.

## Build

Requirements: **JDK 17**, **Gradle 8.11.1+**, **Android SDK Platform 35**.

### Option A — GitHub Actions (recommended)

`.github/workflows/build-android.yml` builds a **debug APK** on every push to `android-companion/`
and uploads it as the `companion-debug-apk` artifact.

1. In repo **Settings → Secrets → Actions**, add `JARVIS_API_BASE_URL` (the approved HTTPS
   origin the app should talk to, e.g. `https://jarvis.example.com`).
2. Run the workflow manually (**Actions → Build Android companion APK → Run workflow**) or push
   to `android-companion/`.
3. Download `companion-debug-apk` from the run's artifacts.

### Option B — local build host

```sh
cd android-companion
gradle -PjarvisApiBaseUrl=https://your-approved-host.example \
  :app:assembleDebug
# APK: app/build/outputs/apk/debug/app-debug.apk
```

To regenerate the Gradle wrapper locally (no jar is committed): `gradle wrapper
--gradle-version 8.11.1` (uses `gradle/wrapper/gradle-wrapper.properties`).

> **Release signing** is an owner responsibility. Add a `signingConfigs` block to
> `android-companion/app/build.gradle.kts` that reads `ANDROID_KEYSTORE_*`, then build
> `:app:assembleRelease`. Never commit the keystore.

## Enrollment (one phone at a time, owner present)

1. Ensure the JARVIS backend is deployed to a reachable HTTPS host with the migration
   `20261212190000_jarvis_runtime_services.sql` (and prior migrations) applied and
   `SUPABASE_SERVICE_ROLE_KEY` configured server-side.
2. In the signed-in dashboard, open **Devices → Generate 10-minute code**. The raw code is
   shown once.
3. Install the same APK on the target phone (sideload the debug APK; enable installing unknown
   apps for the source).
4. Open the companion, paste the one-time code, tap **Pair this device**. The app identifies
   its model, sends only allowlisted telemetry, reports its capabilities, and stores the
   returned bearer encrypted with Android Keystore.
5. Verify the device row and a fresh heartbeat in the dashboard. A fixed read-only status
   request is reflected in the next heartbeat; the app sends no command.

## Recovery

If a phone's local token is lost or the device is retired:

- **Lost/stolen or re-pair:** open **Devices → Request status** then use
  `POST /api/devices/recover` (or the dashboard control) to revoke the device's bearer tokens.
  The node stays; the companion must re-enroll with a fresh code.
- **Retire:** remove the device node in the dashboard; token storage cascades with deletion.

## Troubleshooting

- **"No server configured"** in the app → the APK was built without
  `-PjarvisApiBaseUrl`. Rebuild with the approved HTTPS origin.
- **Pairing fails** → check the code is entered within 10 minutes, used once, and the backend
  host is reachable without an SSO gate.
- **Heartbeat delayed / missing** → expected under OEM battery optimization; add the app to the
  battery-allowlist. Confirm in the dashboard after the phone wakes.
- **Do not treat the model name as proof of support.** Validate each phone's live heartbeat and
  enrollment before relying on it.
