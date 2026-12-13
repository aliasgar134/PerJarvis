# Jio JMSC200A integration

## Current status: **not supported**

The Jio JMSC200A set-top box is **not** a target of the Android companion and no direct
integration is claimed. It runs operator/vendor firmware and is managed through its own
user-operated controls. The `setupbox/` artifact in this repository is Session 1's investigation
workspace and is **not** wired into the dashboard backend.

## What would be required to change that (future, authorized only)

1. **Authorized access path.** A documented, vendor-supported integration or API for the box.
   Do **not** attempt TR-069/ACS access, provisioning bypass, undocumented root/debug, OTA/security
   disablement, or any operator-control circumvention.
2. **Distinct device type.** If integrated, register it with a dedicated `platform` value in
   `device_nodes` (Android TV already exists; consider `JioSTB`). Do not reuse the phone pairing
   codes or the Android companion APK.
3. **Server-side contract.** A reviewed migration + device-facing routes under `dashboard/app/api/`
   that follow the same security model as the Android APIs (hashed credentials, owner-scoped RLS,
   rate limiting, audit). Do not have the box become a required backend host.
4. **Capability inventory.** Enumerate *supported* operations only (e.g. read-only status,
   playlist/now-playing where the API allows). Anything requiring control of channels, reboots, or
   config writes needs explicit owner authorization and a permission check.

## Safety boundary (must hold regardless of future work)

- Preserve operator OS and operator controls intact.
- No remote command execution, shell, or arbitrary control of the set-top box.
- Never report the Jio box as "online" or "connected" without a real, authorized status signal.
- Keep all Jio work separate from the personal-device dashboard data plane unless an approved
  integration explicitly scopes it.

## Coordination

OpenCode Session 1 owns Jio investigation (`setupbox/`). The principal software agent owns the
backend. Any Jio API proposal must land as a reviewed PR against the integration branch with a
stated authorization basis before any code is connected to the production dashboard.
