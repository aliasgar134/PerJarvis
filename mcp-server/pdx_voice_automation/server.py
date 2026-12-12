"""PDX Voice + Automation MCP server.

Exposes the Wyoming 1.7.0 wire protocol (Piper TTS, whisper.cpp STT,
openWakeWord wake word) as MCP tools over ``mcp`` 2.3.0.

Server-side only: host and port are tool arguments chosen by the operator,
never secrets. The server is designed to run next to the Wyoming services
(loopback or trusted LAN); it is not a multi-tenant service.
"""

from mcp.server import MCPServer

from .client import WyomingClient, ClientError, DEFAULT_PORTS

SERVER_NAME = "pdx-voice-automation"

mcp = MCPServer(
    SERVER_NAME,
    version="0.1.0",
    instructions=(
        "Exposes Wyoming 1.7.0 voice services as MCP tools. Each tool takes an "
        "explicit host and port (the operator chooses the Wyoming service it "
        "points at) and never reads credentials from the environment. Audio "
        "is returned as base64 only when explicitly requested."
    ),
)

MAX_AUDIO_BYTES = 16 * 1024 * 1024


def _client(host: str, port: int, timeout: float = 10.0) -> WyomingClient:
    if not isinstance(host, str) or not host.strip():
        raise ValueError("host must be a non-empty string (hostname or IP literal)")
    return WyomingClient(host.strip(), port, connect_timeout=timeout, read_timeout=timeout)


def _parse_port(port: int, default: int, name: str) -> int:
    if port is None:
        return default
    if not isinstance(port, int) or isinstance(port, bool) or not 1 <= port <= 65535:
        raise ValueError(f"{name} must be an integer between 1 and 65535")
    return port


def _parse_sample_format(rate: int, width: int, channels: int) -> None:
    if not (isinstance(rate, int) and rate > 0) or not (isinstance(width, int) and width > 0) or not (isinstance(channels, int) and channels > 0):
        raise ValueError("Audio rate/width/channels must be positive integers")


@mcp.tool()
def describe_voice_service(host: str, port: int | None = None) -> dict:
    """Describe a Wyoming service (runs `describe` -> `info`).

    Returns the service's advertised capabilities as a dict.
    """
    port = _parse_port(port, DEFAULT_PORTS["stt"], "port")
    client = _client(host, port)
    try:
        return {"ok": True, "info": client.describe()}
    except ClientError as error:
        return {"ok": False, "error": str(error)}
    finally:
        client.close()


@mcp.tool()
def synthesize_speech(
    text: str,
    host: str,
    port: int | None = None,
    voice_name: str | None = None,
    voice_language: str | None = None,
    include_audio: bool = False,
) -> dict:
    """Synthesize text to PCM audio via a Wyoming TTS service (Piper by default).

    Returns audio metadata (rate, width, channels, bytes). With include_audio=True,
    also returns the full PCM audio as base64 (max 16 MiB — keep expectations small).
    """
    port = _parse_port(port, DEFAULT_PORTS["tts"], "port")
    if not isinstance(text, str) or not text:
        raise ValueError("text must be a non-empty string")
    client = _client(host, port)
    try:
        result = client.synthesize(text, voice_name, voice_language)
    except ClientError as error:
        return {"ok": False, "error": str(error)}
    finally:
        client.close()
    if len(result["audio"]) > MAX_AUDIO_BYTES:
        return {"ok": False, "error": "Audio is too large to include in the response"}
    response = {
        "ok": True,
        "rate": result["rate"],
        "width": result["width"],
        "channels": result["channels"],
        "audio_bytes": result["audio_bytes"],
    }
    if include_audio:
        import base64

        response["audio_base64"] = base64.b64encode(result["audio"]).decode("ascii")
    return response


@mcp.tool()
def transcribe_audio(
    audio_base64: str,
    host: str,
    port: int | None = None,
    rate: int | None = None,
    width: int | None = None,
    channels: int | None = None,
    language: str | None = None,
    name: str | None = None,
) -> dict:
    """Transcribe PCM audio via a Wyoming STT service (whisper.cpp by default).

    `audio_base64` must be base64 of the raw PCM bytes; rate/width/channels are
    the service's expected input format (defaults: 16000 Hz, 2-byte samples, mono).
    """
    port = _parse_port(port, DEFAULT_PORTS["stt"], "port")
    rate = rate if rate is not None else 16000
    width = width if width is not None else 2
    channels = channels if channels is not None else 1
    _parse_sample_format(rate, width, channels)

    import base64

    try:
        audio = base64.b64decode(audio_base64, validate=True)
    except Exception as error:
        return {"ok": False, "error": f"audio_base64 is invalid: {error}"}
    if len(audio) > MAX_AUDIO_BYTES:
        return {"ok": False, "error": "Audio is too large (max 16 MiB)"}

    client = _client(host, port)
    try:
        result = client.transcribe(audio, rate, width, channels, language, name)
    except ClientError as error:
        return {"ok": False, "error": str(error)}
    finally:
        client.close()
    return {"ok": True, "text": result["text"], "language": result.get("language")}


@mcp.tool()
def detect_wake_word(
    audio_base64: str,
    host: str,
    port: int | None = None,
    rate: int | None = None,
    width: int | None = None,
    channels: int | None = None,
    names: list[str] | None = None,
) -> dict:
    """Detect a wake word in PCM audio via a Wyoming wake service (openWakeWord by default).

    `names`, when provided, restricts detection to those wake words.
    """
    port = _parse_port(port, DEFAULT_PORTS["wake"], "port")
    rate = rate if rate is not None else 16000
    width = width if width is not None else 2
    channels = channels if channels is not None else 1
    _parse_sample_format(rate, width, channels)

    import base64

    try:
        audio = base64.b64decode(audio_base64, validate=True)
    except Exception as error:
        return {"ok": False, "error": f"audio_base64 is invalid: {error}"}
    if len(audio) > MAX_AUDIO_BYTES:
        return {"ok": False, "error": "Audio is too large (max 16 MiB)"}

    # Chunk the audio into ~1-second slices (rate * width * channels per second).
    per_second = rate * width * channels
    if per_second <= 0:
        return {"ok": False, "error": "Audio rate/width/channels must be positive integers"}
    chunk_bytes = min(per_second, len(audio))
    chunks = [audio[i:i + chunk_bytes] for i in range(0, len(audio), chunk_bytes)]

    client = _client(host, port)
    try:
        result = client.detect_wake_word(chunks, rate, width, channels, names)
    except ClientError as error:
        return {"ok": False, "error": str(error)}
    finally:
        client.close()
    return {"ok": True, "detected": result["detected"], "name": result.get("name")}


def main() -> None:
    mcp.run()


if __name__ == "__main__":
    main()
