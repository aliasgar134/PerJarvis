# PDX Voice + Automation — MCP server

Voice and automation integration layer for the PerJarvis dashboard. It exposes
Wyoming 1.7.0 voice services (Piper TTS, whisper.cpp STT, openWakeWord wake word)
as MCP tools over the `mcp` Python SDK 2.3.0.

## Layout

| Path | What |
|---|---|
| `pdx_voice_automation/wire.py` | Wyoming 1.7.0 wire codec (byte-identical to the TypeScript client) |
| `pdx_voice_automation/client.py` | Sync TCP client for describe/synthesize/transcribe/detect |
| `pdx_voice_automation/server.py` | MCP server with the four public tools |
| `tests/` | stdlib `unittest` suite (in-process fake Wyoming servers, no real services needed) |

## Install

Python 3.10+ (tested on 3.11).

```sh
python3 -m venv .venv
./.venv/bin/pip install -r requirements.txt
```

## Run

```sh
./.venv/bin/python -m pdx_voice_automation.server
```

or via the console script:

```sh
./.venv/bin/pdx-voice-automation
```

The server speaks MCP over stdio — connect it with any MCP-compatible host
(e.g. an MCP client with a stdio server entry) and call the tools below.

## Tools

| Tool | What it does |
|---|---|
| `describe_voice_service(host, port?)` | Runs `describe` -> `info` on the service and returns advertised capabilities. |
| `synthesize_speech(text, host, port?, voice_name?, voice_language?, include_audio=False)` | Synthesizes `text` to PCM audio. Returns audio metadata; `audio_base64` only when `include_audio=True`. |
| `transcribe_audio(audio_base64, host, port?, rate=16000, width=2, channels=1, language?, name?)` | Transcribes base64 PCM audio into text. |
| `detect_wake_word(audio_base64, host, port?, rate=16000, width=2, channels=1, names?)` | Detects a wake word in PCM audio. `names` restricts detection. |

## Tests

```sh
./.venv/bin/python -m unittest discover -s tests -v
```

No Wyoming services are required — tests use in-process fake servers.

## Honest boundaries

- No real Piper / whisper.cpp / openWakeWord service is installed or
  configured in this workspace. The tools are real, tested code paths that
  speak Wyoming 1.7.0, but a live voice pipeline requires those services to be
  running and reachable.
- `audio_base64` is the only binary-bearing field in tool output and is only
  included on request; tools never retain audio beyond a single call.
- Do not expose this server beyond a trusted host: there is no authentication
  or rate limiting.
