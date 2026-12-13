"""Wire codec for the Wyoming 1.7.0 protocol (OHF-Voice/wyoming, MIT).

Wire format, identical to the TypeScript client:

    line      = JSON {"type", "version", "data_length"?, "payload_length"?} + "\\n"
    data      = data_length bytes of UTF-8 JSON (optional)
    payload   = payload_length bytes of raw binary (optional)

The data block is merged over any inline ``data`` in the header, with the
block winning on conflicts (same rule as the official implementation).
"""

from __future__ import annotations

import json

PROTOCOL_VERSION = "1.7.0"

DEFAULT_MAX_HEADER_BYTES = 65536
DEFAULT_MAX_DATA_BYTES = 262144
DEFAULT_MAX_PAYLOAD_BYTES = 67108864


class WireError(Exception):
    """Malformed Wyoming message."""


def encode_event(event_type: str, data: dict | None = None, payload: bytes | None = None, version: str = PROTOCOL_VERSION) -> bytes:
    if not isinstance(event_type, str) or not event_type or len(event_type) > 128:
        raise WireError("Wyoming event type must be a non-empty string of at most 128 characters")
    if data is None:
        data = {}
    if not isinstance(data, dict):
        raise WireError("Wyoming event data must be a dict")
    if payload is not None and not isinstance(payload, (bytes, bytearray)):
        raise WireError("Wyoming event payload must be bytes")

    header: dict = {"type": event_type, "version": version}
    data_bytes: bytes | None = None
    if data:
        try:
            data_bytes = json.dumps(data, ensure_ascii=False).encode("utf-8")
        except (TypeError, ValueError) as error:
            raise WireError(f"Wyoming event data is not JSON-serializable: {error}") from error
        header["data_length"] = len(data_bytes)

    payload_bytes = bytes(payload) if payload else None
    if payload_bytes:
        header["payload_length"] = len(payload_bytes)

    line = (json.dumps(header, ensure_ascii=False) + "\n").encode("utf-8")
    return line + (data_bytes or b"") + (payload_bytes or b"")


class Decoder:
    """Incremental Wyoming event parser (feed bytes as they arrive)."""

    def __init__(self, max_header_bytes: int = DEFAULT_MAX_HEADER_BYTES,
                 max_data_bytes: int = DEFAULT_MAX_DATA_BYTES,
                 max_payload_bytes: int = DEFAULT_MAX_PAYLOAD_BYTES):
        self.max_header_bytes = max_header_bytes
        self.max_data_bytes = max_data_bytes
        self.max_payload_bytes = max_payload_bytes
        self._buffer = b""

    @property
    def pending_bytes(self) -> int:
        return len(self._buffer)

    def feed(self, chunk: bytes) -> list[dict]:
        self._buffer += chunk
        events: list[dict] = []
        for _ in range(1024):
            newline = self._buffer.find(b"\n")
            if newline == -1:
                if len(self._buffer) > self.max_header_bytes:
                    raise WireError("Wyoming header exceeds the maximum allowed size")
                return events
            if newline > self.max_header_bytes:
                raise WireError("Wyoming header exceeds the maximum allowed size")
            header = self._parse_header(self._buffer[:newline])
            body_start = newline + 1
            data_length = header.get("_data_length", 0)
            payload_length = header.get("_payload_length", 0)

            available = len(self._buffer) - body_start
            if available < data_length + payload_length:
                return events  # incomplete: wait for more bytes

            data_bytes = self._buffer[body_start:body_start + data_length]
            payload = self._buffer[body_start + data_length:body_start + data_length + payload_length]
            self._buffer = self._buffer[body_start + data_length + payload_length:]

            data: dict = header.get("data") if isinstance(header.get("data"), dict) else {}
            if data_length > 0:
                try:
                    block = json.loads(data_bytes.decode("utf-8"))
                except (ValueError, UnicodeDecodeError) as error:
                    raise WireError("Wyoming data block is not valid JSON") from error
                if not isinstance(block, dict):
                    raise WireError("Wyoming data block must be a JSON object")
                data = {**data, **block}  # block wins, same as the official client

            event = {"type": header.get("type"), "data": data, "payload": bytes(payload) if payload_length else None}
            events.append(event)
        raise WireError("too many events in a single feed")

    def _parse_header(self, raw: bytes) -> dict:
        try:
            parsed = json.loads(raw.decode("utf-8"))
        except (ValueError, UnicodeDecodeError) as error:
            raise WireError("Wyoming header is not valid JSON") from error
        if not isinstance(parsed, dict):
            raise WireError("Wyoming header must be a JSON object")
        event_type = parsed.get("type")
        if not isinstance(event_type, str) or not event_type or len(event_type) > 128:
            raise WireError('Wyoming header is missing a valid "type"')

        def safe_length(value, field):
            if value is None:
                return 0
            if not isinstance(value, int) or isinstance(value, bool) or value < 0:
                raise WireError(f"Wyoming header has a malformed {field}")
            return value

        data_length = safe_length(parsed.get("data_length"), "data_length")
        payload_length = safe_length(parsed.get("payload_length"), "payload_length")
        if data_length > self.max_data_bytes:
            raise WireError("Wyoming data block exceeds the maximum allowed size")
        if payload_length > self.max_payload_bytes:
            raise WireError("Wyoming payload exceeds the maximum allowed size")

        parsed["_data_length"] = data_length
        parsed["_payload_length"] = payload_length
        return parsed


def decode_event(data: bytes) -> dict:
    """Decode a buffer containing exactly one complete Wyoming event."""
    decoder = Decoder()
    events = decoder.feed(data)
    if len(events) != 1 or decoder.pending_bytes > 0:
        raise WireError("Expected exactly one complete Wyoming event")
    return events[0]
