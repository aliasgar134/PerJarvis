# Third-party review (updated 13 Dec 2026)

## Repositories forked on 13 Dec 2026

These forks live under the owner's GitHub account (`aliasgar134`). Forking does not vendor code into this repository.

| Upstream | Fork | License | What we actually use |
|---|---|---|---|
| [open-jarvis/OpenJarvis](https://github.com/open-jarvis/OpenJarvis) | [aliasgar134/OpenJarvis](https://github.com/aliasgar134/OpenJarvis) | Apache-2.0 | The Jarvis persona wording was adapted (shortened, safety rules unchanged) into `dashboard/lib/assistant/persona.ts` and the chat system prompt. No OpenJarvis runtime, Python package, model, or binary is bundled. |
| [KenKaiii/Roamies](https://github.com/KenKaiii/Roamies) | [aliasgar134/Roamies](https://github.com/aliasgar134/Roamies) | AGPL-3.0 | Review only. No source, model, or asset is copied into this public repository because AGPL-3.0 would impose copyleft on the combined work. The wake-name validation idea informed our own UI copy; it is not a code copy. |
| [daulathussain/Jarvis-Starter-File](https://github.com/daulathussain/Jarvis-Starter-File) | [aliasgar134/Jarvis-Starter-File](https://github.com/aliasgar134/Jarvis-Starter-File) | No SPDX license reported | Visual brief only. The upstream `src` tree is placeholder stubs (empty layouts, `widgets.tsx` returns a placeholder div, no real voice hook), so no code was imported. The desktop workspace is original PerJarvis code. |

No ONNX/TFLite wake-word weights, APKs, or signing keys were copied from these repositories. The phone's wake word still uses Android `SpeechRecognizer` with a "Jarvis" gate; a tiny on-device wake model remains a separate, model-licensed integration.

## Previous review (12 Dec 2026)

No candidate GitHub repository is vendored, cloned into the product, or built into a service. No third-party Android or TV binary was produced. The repo review used the official GitHub repository API metadata for default branch, archived flag, declared SPDX license, and last-push time on the review date. No upstream source tree was checked out and no commit/tag/release binary was pinned; therefore **there is no upstream commit/tag/version or modification to claim** for these candidates. Before adding any one, pin a reviewed commit/release, inspect its complete license and transitive/model licenses, dependency requirements, security advisories and actual hardware compatibility. Active/default branch is not a reproducible pin.

## Candidate component review

| Candidate (official source) | Default branch · declared license · last pushed (API metadata) | Decision in this build |
|---|---|---|
| [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | `master` · Apache-2.0 · 2026-12-12 | Defer to a real Android companion and physical CPU/memory/language benchmark. No Android project or checked device exists; no model chosen. |
| [openWakeWord](https://github.com/dscripka/openWakeWord) | `main` · Apache-2.0 · 2025-12-30 | Not installed. Needs an always-available capture host and tested wake model; background listening is not enabled in this web-only build. |
| [whisper.cpp](https://github.com/ggml-org/whisper.cpp) | `master` · MIT · 2026-12-11 | Not installed. No capable inference host or chosen/ licensed speech model; test actual hardware before adoption. |
| [faster-whisper](https://github.com/SYSTRAN/faster-whisper) | `master` · MIT · 2026-11-25 | Not installed. No permanent Python inference service; low-memory phone is not assumed suitable. |
| [Piper](https://github.com/OHF-Voice/piper1-gpl) | `main` · GPL-3.0 · 2026-12-12 | Not installed. GPL-3.0 and per-voice model licenses need a deliberate distribution review; current TTS uses browser voices. |
| [Wyoming](https://github.com/OHF-Voice/wyoming) | `main` · MIT · 2026-11-30 | Protocol implemented (Milestone 1); no Wyoming-compatible voice host (Piper / whisper.cpp / openWakeWord) is installed or vendored. |
| [Home Assistant Core](https://github.com/home-assistant/core) | `dev` · Apache-2.0 · 2026-12-12 | Not installed. No always-on authorized home host or discovered integrations/devices; adding it would not make the unknown Jio box a host. |
| [Home Assistant Android](https://github.com/home-assistant/android) | `main` · Apache-2.0 · 2026-12-12 | Not adopted. The hand-authored Android companion source in this checkout does not bundle or derive from this project; no APK is built and no Home Assistant backend exists. |
| [OpenVoiceOS](https://github.com/OpenVoiceOS/OpenVoiceOS) | `main` · no SPDX license reported · 2026-12-12 | Not installed; no useful value alongside the minimal browser speech UI and no voice host. License must be verified before redistribution. |
| [OVOS Core](https://github.com/OpenVoiceOS/ovos-core) | `dev` · Apache-2.0 · 2026-12-09 | Not installed. Stateful autonomous assistant runtime is unnecessary without voice/device services. |
| [LangGraph](https://github.com/langchain-ai/langgraph) | `main` · MIT · 2026-12-12 | Not installed. Current assistant has no graph state, multi-step workflow or tools. Avoid framework overhead until an actual orchestrated flow justifies it. |
| [MCP Python SDK](https://github.com/modelcontextprotocol/python-sdk) | `main` · MIT · 2026-12-12 | Installed (Milestone 1, `mcp==2.3.0`). No voice/tool service is deployed as a long-lived process in this workspace. |
| [Termux](https://github.com/termux/termux-app) | `master` · API reports `NOASSERTION` · 2026-12-11 | Not bundled/modified. The user's existing phone installation was not physically inspected. Preserve it and verify its exact package/source/version on-device first. |
| [Termux:API](https://github.com/termux/termux-api) | `master` · no SPDX license reported · 2026-12-07 | Not installed/modified by this build; actual Android permission setup is unverified. |
| [Termux:Boot](https://github.com/termux/termux-boot) | `master` · no SPDX license reported · 2026-01-20 | Not installed/modified by this build; OS background policy must be physically tested. |
| [scrcpy](https://github.com/Genymobile/scrcpy) | `master` · Apache-2.0 · 2026-12-11 | Not used; requires an authorized local host and interactive device debugging. No ADB host/device is available. |
| [Ollama](https://github.com/ollama/ollama) | `main` · MIT · 2026-12-12 | Not installed. No persistent capable inference host; development PCs are not treated as runtime dependencies. |
| [llama.cpp](https://github.com/ggml-org/llama.cpp) | `master` · MIT · 2026-12-12 | Not installed. No tested local host/model; do not combine phone RAM/CPU and claim single-model acceleration. |
| [Node-RED](https://github.com/node-red/node-red) | `main` · Apache-2.0 · 2026-12-11 | Not installed. No automation host or defined, permissioned flows. |
| [Eclipse Mosquitto](https://github.com/eclipse-mosquitto/mosquitto) | `master` · API reports `NOASSERTION` · 2026-12-10 | Not installed. No broker deployment exists; `mqtt.js` (MIT) is installed as the client adapter. Verify the broker's license before future redistribution. |

**Declared SPDX/last-push fields above reflect upstream GitHub repository metadata only**, not a code review, security audit, release validation, or version pin. Missing SPDX metadata is not proof of a particular license. None of the candidates is labeled abandoned based on this metadata; deferred choices reflect missing host/device and avoiding unnecessary copies.

## Runtime packages already in the dashboard lockfile

Installed by the existing `dashboard/package.json` / lockfile, not copied from source repositories:

| Package | Version | Declared license | Role / modification |
|---|---:|---|---|
| `next` | 16.5.1 | MIT | Next.js App Router web/API hosting; no source modifications. |
| `react`, `react-dom` | 19.3.1 | MIT | UI; no source modifications. |
| `@supabase/supabase-js` | 2.120.0 | MIT | Auth, Postgres APIs and existing service health checks. |
| `lucide-react` | 1.91.0 | ISC | UI icons. |
| `@fontsource-variable/geist` | 5.3.1 | OFL-1.1 | Bundled Geist font assets. |
| `tailwindcss` | 4.3.5 | MIT | CSS build pipeline. |
| `mqtt` | 5.16.1 | MIT | MQTT automation adapter (Milestone 1); no broker bundled/run. |
| TypeScript | 5.9.3 | Apache-2.0 | Type checking/build. |

`npm ci` completed with 0 npm audit findings on 12 Dec 2026. That is not a full supply-chain/security audit. Review the lockfile and run a fresh audit at release time.

## MCP server Python dependencies (Milestone 1)

| Package | Version | Declared license | Role / modification |
|---|---:|---|---|
| `mcp` | 2.3.0 | MIT | MCP Python SDK — `mcp-server/` MCP server exposing Wyoming 1.7.0 voice tools; no upstream source is vendored. |
| Wyoming protocol | 1.7.0 | MIT | Wire protocol (OHF-Voice/wyoming) — implemented from its public spec, no upstream code copied; byte-parity with the official 1.7.0 writer is verified by a shared fixture. |

No voice service (Piper / whisper.cpp / openWakeWord), MQTT broker (Eclipse Mosquitto), or audio model is installed, vendored, or pinned. Those stay owner-configured.

## Android companion build dependencies

The native companion source in `android-companion/` is original project code; no Android assistant, model, or device-agent repository has been copied. The following build dependencies are pinned in Gradle files and are not yet downloaded or compiled in this sandbox:

| Package | Version | Declared license | Role / modification |
|---|---:|---|---|
| Android Gradle Plugin | 8.9.2 | Apache-2.0 | Android application packaging; build-time only. |
| Kotlin Android Gradle Plugin | 2.1.10 | Apache-2.0 | Kotlin compilation; build-time only. |
| `androidx.work:work-runtime-ktx` | 2.10.1 | Apache-2.0 | Best-effort 15-minute heartbeat scheduling; no background microphone or command runner. |

No Gradle wrapper, Android SDK, APK, signing key, or model weights are included. Verify current plugin/library notices and dependency advisories on the authorized build host before release.
