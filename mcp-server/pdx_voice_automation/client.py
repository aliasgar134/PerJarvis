"""Sync Wyoming 1.7.0 TCP client (stdlib only).

Mirrors the TypeScript client's behavior:
  describe                        -> info
  transcribe + audio               -> transcript
  synthesize                       -> audio-start + audio-chunk* + audio-stop
  detect/audio                    -> detection | not-detected

The client is synchronous and blocks on the socket with explicit timeouts;
it is intended for the MCP server (which serves one request at a time) and
for host-side scripts, not for long-lived always-on loops.
"""

from __future__ import annotations

import socket
from typing import BinaryIO, Callable, Optional

from .wire import encode_event

DEFAULT_PORTS = {
    "tts": 10200,
    "stt": 10300,
    "wake": 10400,
}

DEFAULT_CONNECT_TIMEOUT = 5.0
DEFAULT_READ_TIMEOUT = 30.0
MAX_HEADER_BYTES = 65536


class ClientError(Exception):
    """Connection or response error from a Wyoming service."""


def _recv_exact(sock: socket.socket, n: int, context: str) -> bytes:
    chunks = bytearray()
    while len(chunks) < n:
        try:
            piece = sock.recv(n - len(chunks))
        except socket.timeout as error:
            raise ClientError(f"Timeout waiting for {context}") from error
        if not piece:
            raise ClientError(f"Connection closed while waiting for {context}")
        chunks.extend(piece)
    return bytes(chunks)


class WyomingClient:
    def __init__(self, host: str, port: int, connect_timeout: float = DEFAULT_CONNECT_TIMEOUT,
                 read_timeout: float = DEFAULT_READ_TIMEOUT):
        if not isinstance(host, str) or not host:
            raise ClientError("Host must be a non-empty string")
        if not isinstance(port, int) or isinstance(port, bool) or not 1 <= port <= 65535:
            raise ClientError("Port must be an integer between 1 and 65535")
        self.host = host
        self.port = port
        self.connect_timeout = connect_timeout
        self.read_timeout = read_timeout
        self._sock: Optional[socket.socket] = None

    # -- lifecycle ------------------------------------------------------

    def connect(self) -> None:
        if self._sock is not None:
            return
        try:
            self._sock = socket.create_connection((self.host, self.port), timeout=self.connect_timeout)
        except (socket.timeout, ConnectionRefusedError, OSError) as error:
            raise ClientError(f"Could not connect to the Wyoming service ({error})") from error
        self._sock.settimeout(self.read_timeout)

    def close(self) -> None:
        sock = self._sock
        self._sock = None
        if sock is not None:
            try:
                sock.close()
            except OSError:
                pass

    def __enter__(self) -> "WyomingClient":
        self.connect()
        return self

    def __exit__(self, *exc) -> None:
        self.close()

    # -- IO -------------------------------------------------------------

    def _send(self, event_type: str, data: Optional[dict] = None, payload: Optional[bytes] = None) -> None:
        if self._sock is None:
            raise ClientError("Client is not connected")
        try:
            self._sock.sendall(encode_event(event_type, data, payload))
        except OSError as error:
            raise ClientError(f"Failed to send the Wyoming event: {error}") from error

    def _read_event(self) -> dict:
        if self._sock is None:
            raise ClientError("Client is not connected")
        line = bytearray()
        while True:
            try:
                piece = self._sock.recv(1)
            except socket.timeout as error:
                raise ClientError(f"Timeout waiting for the Wyoming event ({self.read_timeout} s)") from error
            if not piece:
                raise ClientError("Connection closed while waiting for the Wyoming event")
            if piece == b"\n":
                break
            line.extend(piece)
            if len(line) > MAX_HEADER_BYTES:
                raise ClientError("Wyoming header exceeds the maximum allowed size")

        import json as _json

        try:
            header = _json.loads(line.decode("utf-8"))
        except (ValueError, UnicodeDecodeError) as error:
            raise ClientError("Wyoming header is not valid JSON") from error
        if not isinstance(header, dict):
            raise ClientError("Wyoming header must be a JSON object")
        event_type = header.get("type")
        if not isinstance(event_type, str) or not event_type:
            raise ClientError('Wyoming header is missing a valid "type"')

        def safe_length(value, field):
            if value is None:
                return 0
            if not isinstance(value, int) or isinstance(value, bool) or value < 0:
                raise ClientError(f"Wyoming header has a malformed {field}")
            return value

        data_length = safe_length(header.get("data_length"), "data_length")
        payload_length = safe_length(header.get("payload_length"), "payload_length")
        if data_length > 262144:
            raise ClientError("Wyoming data block exceeds the maximum allowed size")
        if payload_length > 67108864:
            raise ClientError("Wyoming payload exceeds the maximum allowed size")

        data_block = _recv_exact(self._sock, data_length, "the Wyoming data block") if data_length else b""
        payload = _recv_exact(self._sock, payload_length, "the Wyoming payload") if payload_length else b""

        data = header.get("data") if isinstance(header.get("data"), dict) else {}
        if data_length > 0:
            try:
                block = _json.loads(data_block.decode("utf-8"))
            except (ValueError, UnicodeDecodeError) as error:
                raise ClientError("Wyoming data block is not valid JSON") from error
            if not isinstance(block, dict):
                raise ClientError("Wyoming data block must be a JSON object")
            data = {**data, **block}

        return {"type": event_type, "data": data, "payload": payload if payload_length else None}

    # -- events -----------------------------------------------------------

    def describe(self) -> dict:
        self.connect()
        self._send("describe")
        event = self._read_event()
        if event["type"] != "info":
            raise ClientError(f'Expected an "info" event from the Wyoming service, got "{event["type"]}"')
        return event["data"]

    def synthesize(self, text: str, voice_name: Optional[str] = None,
                   voice_language: Optional[str] = None) -> dict:
        if not isinstance(text, str) or not text:
            raise ClientError("Synthesis text must be a non-empty string")
        if len(text) > 200_000:
            raise ClientError("Synthesis text is too long (max 200,000 characters)")
        self.connect()

        voice: dict = {}
        if voice_name:
            voice["name"] = voice_name
        if voice_language:
            voice["language"] = voice_language

        data: dict = {"text": text}
        if voice:
            data["voice"] = voice
        self._send("synthesize", data)

        rate = width = channels = 0
        chunks: list[bytes] = []
        for _ in range(10000):
            event = self._read_event()
            etype = event["type"]
            if etype == "audio-start":
                fields = event["data"]
                rate, width, channels = fields.get("rate") or 0, fields.get("width") or 0, fields.get("channels") or 0
                if not (isinstance(rate, int) and rate > 0 and isinstance(width, int) and width > 0 and isinstance(channels, int) and channels > 0):
                    raise ClientError('Wyoming "audio-start" event has an invalid format')
            elif etype == "audio-chunk":
                payload = event["payload"]
                if not payload:
                    raise ClientError('Wyoming "audio-chunk" event carries no payload')
                chunks.append(payload)
            elif etype == "audio-stop":
                if rate == 0:
                    raise ClientError('Wyoming "audio-stop" arrived before "audio-start"')
                return {
                    "audio": b"".join(chunks),
                    "audio_bytes": len(b"".join(chunks)),
                    "rate": rate,
                    "width": width,
                    "channels": channels,
                }
            else:
                raise ClientError(f'Unexpected Wyoming event during synthesis: "{etype}"')
        raise ClientError("Too many events during synthesis")

    def transcribe(self, audio: bytes, rate: int, width: int, channels: int,
                   language: Optional[str] = None, name: Optional[str] = None) -> dict:
        if not isinstance(audio, (bytes, bytearray)):
            raise ClientError("Transcription audio must be bytes")
        if not audio:
            raise ClientError("Transcription audio must not be empty")
        if not (isinstance(rate, int) and rate > 0) or not (isinstance(width, int) and width > 0) or not (isinstance(channels, int) and channels > 0):
            raise ClientError("Audio rate/width/channels must be positive integers")
        self.connect()

        data: dict = {}
        if name:
            data["name"] = name
        if language:
            data["language"] = language
        self._send("transcribe", data)
        self._send("audio-start", {"rate": rate, "width": width, "channels": channels})
        self._send("audio-chunk", {"rate": rate, "width": width, "channels": channels}, bytes(audio))
        self._send("audio-stop", {})

        text = ""
        for _ in range(10000):
            event = self._read_event()
            etype = event["type"]
            if etype == "transcript":
                t = event["data"].get("text")
                language_out = event["data"].get("language")
                final = t if isinstance(t, str) and t else text
                return {"text": final, "language": language_out if isinstance(language_out, str) else language}
            elif etype == "transcript-chunk":
                t = event["data"].get("text")
                if isinstance(t, str):
                    text += t
            elif etype in ("transcript-start", "transcript-stop"):
                continue
            else:
                raise ClientError(f'Unexpected Wyoming event during transcription: "{etype}"')
        raise ClientError("Too many events during transcription")

    def detect_wake_word(self, chunks, rate: int, width: int, channels: int,
                        names: Optional[list] = None) -> dict:
        if not isinstance(chunks, list) or not chunks:
            raise ClientError("Wake detection requires at least one audio chunk")
        if not (isinstance(rate, int) and rate > 0) or not (isinstance(width, int) and width > 0) or not (isinstance(channels, int) and channels > 0):
            raise ClientError("Audio rate/width/channels must be positive integers")
        if names is not None and (not isinstance(names, list) or any(not isinstance(n, str) or not n for n in names)):
            raise ClientError("Wake detection names must be an array of non-empty strings")
        self.connect()

        data: dict = {}
        if names is not None:
            data["names"] = names
        self._send("detect", data)
        self._send("audio-start", {"rate": rate, "width": width, "channels": channels})
        for chunk in chunks:
            self._send("audio-chunk", {"rate": rate, "width": width, "channels": channels}, bytes(chunk))
        self._send("audio-stop", {})

        for _ in range(10000):
            event = self._read_event()
            etype = event["type"]
            if etype == "detection":
                name = event["data"].get("name")
                return {"detected": True, "name": name if isinstance(name, str) else None}
            elif etype == "not-detected":
                return {"detected": False}
            else:
                raise ClientError(f'Unexpected Wyoming event during wake detection: "{etype}"')
        raise ClientError("Too many events during wake detection")
