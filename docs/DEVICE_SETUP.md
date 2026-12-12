# Device setup status

> **Session 2 update (2026-12-12, merged):** on the Session-2 PC both
> phones *were* inspected live and the agent deployed — see
> `documentation/DEVICE_INSPECTION_2026-12-12.md`, `documentation/evidence/`
> and `DEVELOPMENT_STATUS_SESSION2.md`. The "no device inspected" text
> below was accurate for the Session-1/Jarvis PC at its time of writing.
> Honor reboot auto-start is proven; cloud pairing still awaits the
> device API described in `docs/API_CONTRACT.md`.

## Current evidence

This workspace has no Android SDK, `adb`, connected USB device, or ADB-visible network device. No physical Redmi 8A Dual, Redmi 5, Honor NEM-L22, or JMSC200A was inspected. The machine inventory in the project brief is treated as unverified. No application or setting on any phone or TV box has been changed.

The dashboard's device registry is a real, private database feature, not a companion app. It supports owner-created records and displays heartbeats that actually exist. It does not pair, authenticate or communicate with phones today. Registering a phone only creates a record; no device keys are issued. Status requests create a queued record with no active delivery worker and cannot complete until a companion agent exists.

## Safe next steps for physical hardware

Before implementing a phone agent, inspect each device directly with the owner present and read-only first: model/build, Android API level, architecture, installed Termux/Termux:API versions, available storage, battery optimization and existing SSH/app configuration. Do not change settings or install packages without separate confirmation. Preserve the Redmi's existing personal apps/data/settings. Do not infer battery/RAM/network telemetry from its model.

A production device protocol should use one-time pairing codes exchanged out-of-band, unique revocable credentials, short-lived HTTPS requests, strict payload schemas, monotonic sequence/nonce protection, idempotent commands, command acknowledgements and minimal heartbeat data. Never expose ADB, SSH or a broker to the public internet. Commands must be a narrow allowlist, not arbitrary shell access.

For Android 10 and Android 7 devices, background operation and current Play/API restrictions differ. Measure battery impact and test WorkManager/foreground-service behavior, reboot, network loss, battery saver and screen-off operation on each actual model. Do not claim reliable background microphone use; require explicit user foreground action and visible OS notification.

## Jio JMSC200A

No physical Jio set-top box was available. Hardware/SoC, Android/JioOS release, CPU, RAM, storage, installation policy, remote-control support and ADB status are all unknown. Keep the device on its supported OS. Do not enable undocumented debugging, root, flash, remove system apps, contact/spoof provisioning systems, or bypass operator controls. Until authorized tests prove otherwise, support only a browser dashboard opened through normal user controls. Treat it as optional and never as a backend host or single point of failure.
