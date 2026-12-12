# Device setup and evidence

> **Separate-session evidence (2026-12-12):** Session 2 reports live read-only inspection of the phones and deployment of its device agent. See `documentation/DEVICE_INSPECTION_2026-12-12.md`, `documentation/evidence/`, and `DEVELOPMENT_STATUS_SESSION2.md`. Its report states Honor reboot auto-start was verified; cloud pairing still depends on device API availability. This current workspace session had no device-control interface and did not independently repeat those checks.

## Software now present in this branch

`android-companion/` contains one native Android app source targeting API 23+ for phone/tablet devices. It reads public Build fields (manufacturer/model, Android release and ABI), creates a random per-install ID, encrypts its bearer credential with Android Keystore, and submits a limited heartbeat using WorkManager. It asks for network access only. Its payload is battery percent, app-data filesystem free/total bytes, available/total memory, network type, ABI, Android release and agent version. No commands, screenshots, location, microphone, camera, contacts, installed apps, or file transfer are implemented.

The dashboard has a short-lived one-time pairing-code flow. The backend issues hashed codes/tokens and heartbeat records, with token tables protected from browser roles. Pairing and heartbeat operations require the server routes to be deployed and a server-only `SUPABASE_SERVICE_ROLE_KEY`. No pairing code, device identity, or token was issued by this session. The Termux agent v0.3 and native Android companion are separate implementations that now target the same ratified routes in `docs/API_CONTRACT.md`; their protocol alignment is source-level only and neither has been paired to the current production service from this workspace.

## Build and local hardware status

This workspace has no Android SDK, Gradle, `adb`, attached USB device, or ADB-visible network device. This session did not inspect physical Redmi 8A Dual, Redmi 5, Honor NEM-L22, or Jio JMSC200A hardware, build an APK, or install/change a setting. The separate-session evidence referenced above is not evidence that this branch's companion has been built, installed, or tested.

One source APK can target Android API 23+ generally; that is a compilation target, not verified compatibility with each model or OEM firmware. Android versions differ in battery optimization and background scheduling. WorkManager's 15-minute minimum is best-effort and may be delayed. Test one device at a time, retain existing apps/data/settings, and revoke the JARVIS node when retiring a phone.

## Pairing flow when deployment is ready

1. Deploy the approved branch to an HTTPS origin reachable without a Vercel SSO gate; configure the server-only Supabase service-role key.
2. Build the companion from `android-companion/README.md`, passing that approved HTTPS base URL. APK creation must run on an authorized Android build host.
3. In the signed-in dashboard create a ten-minute pairing code. On each phone, install the same app and enter its one-time code. The app identifies its model and sends the first minimal heartbeat.
4. Verify the exact device row and fresh heartbeat in the dashboard. A fixed read-only status request is reflected in the next heartbeat; it does not send or execute a command. Keep the Devices page open to see its auto-refresh.
5. To revoke, remove the device node in the dashboard; token storage cascades with deletion. Reinstalling creates a new app ID and requires a new pairing code.

Per-device one-time pairing is an explicit owner action; automatic, silent enrollment is not safe. An installable APK and a reachable non-SSO host are still needed before this branch's companion flow is operational.

## Target devices and safety boundary

- **Redmi 8A Dual, Redmi 5, Honor NEM-L22:** candidate phones for the same app. Preserve personal apps/data/settings. Any additional inspection or test on these exact units must be performed with the owner present and device-side authorization; no root, bootloader changes, firmware flashes, debloating, factory reset, or replacement of user apps.
- **Jio JMSC200A:** not supported by this Android companion and no direct integration is claimed. Keep vendor OS/operator controls intact. Until a documented, authorized Jio API is verified, use normal browser access through user-operated controls only. Do not access/spoof TR-069/ACS, bypass provisioning, enable undocumented root/debug, or disable OTA/security. The box must never become a required backend host.

No claims of compatibility or synchronization are made for the Android companion in this branch. Read the referenced separate-session evidence for that work's claimed tests; do not conflate it with tests of this code.
