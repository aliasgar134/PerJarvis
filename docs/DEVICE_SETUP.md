# Device setup and evidence

## Software now present

`android-companion/` contains one native Android app source targeting API 23+ for phone/tablet devices. It reads only public Build fields (manufacturer/model, Android release and ABI), creates a random per-install ID, encrypts its bearer credential with Android Keystore, and submits a limited heartbeat using WorkManager. It asks for network access only. Its payload is battery percent, app-data filesystem free/total bytes, available/total memory, network type, ABI, Android release and agent version. No commands, screenshots, location, microphone, camera, contacts, installed apps, or file transfer are implemented.

The dashboard has a short-lived one-time pairing-code flow. The new backend issues hashed codes/tokens and heartbeat records, with token tables protected from browser roles. Pairing and heartbeat operations require the new Vercel code to be deployed and a server-only `SUPABASE_SERVICE_ROLE_KEY`. No pairing code, device identity, or token has been issued here.

## Hardware status

This workspace has no Android SDK, Gradle, `adb`, attached USB device, or ADB-visible network device. No physical Redmi 8A Dual, Redmi 5, Honor NEM-L22, or Jio JMSC200A was inspected. Android version/build, CPU architecture, storage, battery behavior, installed apps, USB debugging state, and background restrictions on those exact units remain unverified. No APK has been built and no setting/app was installed or changed.

One source APK can target Android API 23+ generally; that is a compilation target, not verified compatibility with each model or OEM firmware. Android 7-era and newer phones differ in battery optimization and background scheduling. WorkManager's 15-minute minimum is best-effort and may be delayed. Test one device at a time, retain existing apps/data/settings, and revoke the JARVIS node when retiring a phone.

## Pairing flow when deployment is ready

1. Deploy the approved branch to an HTTPS origin that is reachable without the Vercel SSO gate; configure the server-only Supabase service-role key.
2. Build the companion from `android-companion/README.md`, passing that approved HTTPS base URL. The sandbox lacks Gradle and Android SDK, so APK creation must run on an authorized Android build host.
3. In the signed-in dashboard create a ten-minute pairing code. On each phone, install the same app and enter its one-time code. The app identifies its model and sends the first minimal heartbeat.
4. Verify the exact device row and fresh heartbeat in the dashboard. A queued status request is not delivered; no command executor exists.
5. To revoke, remove the device node in the dashboard; token storage cascades with deletion. Reinstalling creates a new app ID and requires a new pairing code.

Per-device one-time pairing is an explicit owner action; automatic, silent enrollment is not safe. An installable APK, reachable non-SSO host, and actual test devices are still needed before this flow is operational.

## Target devices

- **Redmi 8A Dual, Redmi 5, Honor NEM-L22:** all are candidate Android phones for the same app. Their exact firmware/capabilities must be read-only inspected in the separate device sessions with the owner present before testing. No root, bootloader changes, firmware flashes, debloating, factory reset, or replacement of user apps.
- **Jio JMSC200A:** not supported by this Android companion and no direct integration is claimed. Keep the vendor OS and operator controls intact. Until a documented, authorized Jio API is verified, use only normal browser access through user-operated controls. Do not access/spoof TR-069/ACS, bypass provisioning, enable undocumented root/debug, or disable OTA/security. The box must never become a required backend host.

The current session has no OpenCode/device-control interface, so it cannot install, configure, or physically test any device. No claims of device compatibility or synchronization are made.
