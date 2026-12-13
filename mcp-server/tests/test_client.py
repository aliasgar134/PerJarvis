"""WyomingClient tests against an in-process fake Wyoming server.

Mirrors the TypeScript client tests: live TCP, in-process, no real Wyoming
services required. The fake server reads the 1.7.0 wire format and writes
canned responses, so the client is exercised exactly as a real service
would.
"""

import json
import os
import socket
import sys
import threading
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from pdx_voice_automation.client import ClientError, WyomingClient
from pdx_voice_automation.wire import encode_event


def _recv_exact(sock, n):
    chunks = bytearray()
    while len(chunks) < n:
        piece = sock.recv(n - len(chunks))
        if not piece:
            raise ConnectionError("closed")
        chunks.extend(piece)
    return bytes(chunks)


class FakeWyomingServer:
    """Minimal fake Wyoming service. `respond(conn, events)` runs after the
    client sends `wait_for` events and may send raw responses back."""

    def __init__(self, wait_for, respond):
        self._wait_for = wait_for
        self._respond = respond
        self._sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        self._sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        self._sock.bind(("127.0.0.1", 0))
        self._sock.listen(1)
        self.port = self._sock.getsockname()[1]
        self.errors = []
        self._thread = threading.Thread(target=self._run, daemon=True)
        self._thread.start()

    def _run(self):
        try:
            conn, _ = self._sock.accept()
            conn.settimeout(10)
            self._handle(conn)
            conn.close()
        except Exception as error:  # keep the test deterministic
            self.errors.append(error)
        finally:
            try:
                self._sock.close()
            except OSError:
                pass

    def _handle(self, conn):
        received = []
        buf = b""
        header_seen = 0

        # Read events until we have the expected number of headers.
        while True:
            if len(received) >= self._wait_for:
                break
            piece = conn.recv(1024)
            if not piece:
                return
            buf += piece
            while True:
                newline = buf.find(b"\n")
                if newline == -1:
                    break
                header = json.loads(buf[:newline].decode("utf-8"))
                data_len = header.get("data_length", 0)
                payload_len = header.get("payload_length", 0)
                needed = newline + 1 + data_len + payload_len
                if len(buf) < needed:
                    break  # wait for more
                data_bytes = buf[newline + 1:newline + 1 + data_len]
                payload_bytes = buf[newline + 1 + data_len:newline + 1 + data_len + payload_len]
                data = json.loads(data_bytes.decode("utf-8")) if data_len else {}
                received.append({"type": header["type"], "data": data, "payload": payload_bytes if payload_len else None})
                header_seen += 1
                buf = buf[needed:]

        self._respond(conn, received)

    def stop(self):
        self._thread.join(timeout=2)


def _send(conn, event_type, data=None, payload=None):
    conn.sendall(encode_event(event_type, data, payload))


class ClientTest(unittest.TestCase):
    def _run_and_stop(self, server, fn):
        try:
            result = fn()
            return result, server.errors
        finally:
            server.stop()

    def test_describe_returns_info(self):
        info = {"asr": {"models": []}, "tts": {"models": []}}

        def respond(conn, received):
            self.assertEqual(received[0]["type"], "describe")
            _send(conn, "info", info)

        server = FakeWyomingServer(1, respond)
        try:
            client = WyomingClient("127.0.0.1", server.port, connect_timeout=5, read_timeout=5)
            info_result = client.describe()
            self.assertEqual(info_result, info)
            client.close()
            self.assertEqual(server.errors, [])
        finally:
            server.stop()

    def test_describe_rejects_a_wrong_response(self):
        def respond(conn, received):
            _send(conn, "audio-start", {"rate": 24000, "width": 2, "channels": 1})

        server = FakeWyomingServer(1, respond)
        try:
            client = WyomingClient("127.0.0.1", server.port, connect_timeout=5, read_timeout=5)
            with self.assertRaises(ClientError) as ctx:
                client.describe()
            self.assertIn("info", str(ctx.exception))
            client.close()
        finally:
            server.stop()

    def test_synthesize_assembles_chunks(self):
        chunk_a = b"\x01\x02\x03\x04"
        chunk_b = b"\x05\x06"

        def respond(conn, received):
            self.assertEqual(received[0]["type"], "synthesize")
            self.assertEqual(received[0]["data"]["text"], "hello world")
            _send(conn, "audio-start", {"rate": 24000, "width": 2, "channels": 1})
            _send(conn, "audio-chunk", {"rate": 24000, "width": 2, "channels": 1}, chunk_a)
            _send(conn, "audio-chunk", {"rate": 24000, "width": 2, "channels": 1}, chunk_b)
            _send(conn, "audio-stop", {})

        server = FakeWyomingServer(1, respond)
        try:
            client = WyomingClient("127.0.0.1", server.port, connect_timeout=5, read_timeout=5)
            result = client.synthesize("hello world")
            self.assertEqual(result["audio"], chunk_a + chunk_b)
            self.assertEqual(result["rate"], 24000)
            self.assertEqual(result["width"], 2)
            self.assertEqual(result["channels"], 1)
            client.close()
            self.assertEqual(server.errors, [])
        finally:
            server.stop()

    def test_transcribe_sends_the_expected_event_sequence(self):
        audio = b"\x10\x20\x30\x40"

        def respond(conn, received):
            types = [r["type"] for r in received]
            self.assertEqual(types, ["transcribe", "audio-start", "audio-chunk", "audio-stop"])
            self.assertEqual(received[1]["data"]["rate"], 16000)
            self.assertEqual(received[2]["payload"], audio)
            _send(conn, "transcript", {"text": "open the door", "language": "en"})

        server = FakeWyomingServer(4, respond)
        try:
            client = WyomingClient("127.0.0.1", server.port, connect_timeout=5, read_timeout=5)
            result = client.transcribe(audio, 16000, 2, 1, language="en")
            self.assertEqual(result["text"], "open the door")
            self.assertEqual(result["language"], "en")
            client.close()
            self.assertEqual(server.errors, [])
        finally:
            server.stop()

    def test_detect_wake_word_returns_detected(self):
        chunk = b"\x01\x02"

        def respond(conn, received):
            types = [r["type"] for r in received]
            self.assertEqual(types, ["detect", "audio-start", "audio-chunk", "audio-stop"])
            _send(conn, "detection", {"name": "jarvis"})

        server = FakeWyomingServer(4, respond)
        try:
            client = WyomingClient("127.0.0.1", server.port, connect_timeout=5, read_timeout=5)
            result = client.detect_wake_word([chunk], 16000, 2, 1, ["jarvis"])
            self.assertTrue(result["detected"])
            self.assertEqual(result["name"], "jarvis")
            client.close()
            self.assertEqual(server.errors, [])
        finally:
            server.stop()

    def test_detect_wake_word_returns_not_detected(self):
        def respond(conn, received):
            _send(conn, "not-detected", {})

        server = FakeWyomingServer(4, respond)
        try:
            client = WyomingClient("127.0.0.1", server.port, connect_timeout=5, read_timeout=5)
            result = client.detect_wake_word([b"\x01"], 16000, 2, 1)
            self.assertFalse(result["detected"])
            client.close()
            self.assertEqual(server.errors, [])
        finally:
            server.stop()

    def test_read_timeout_surfaces(self):
        def respond(conn, received):
            _send(conn, "audio-start", {"rate": 1, "width": 1, "channels": 1})
            # then silence: audio-stop never comes, and the connection stays open
            import time

            time.sleep(3)

        server = FakeWyomingServer(1, respond)
        try:
            client = WyomingClient("127.0.0.1", server.port, connect_timeout=5, read_timeout=1)
            with self.assertRaises(ClientError) as ctx:
                client.synthesize("hello")
            self.assertIn("Timeout", str(ctx.exception))
            client.close()
        finally:
            server.stop()

    def test_connection_failure_surfaces_a_clear_error(self):
        # Port 1 is reserved; connecting to it must fail fast.
        client = WyomingClient("127.0.0.1", 1, connect_timeout=0.5)
        with self.assertRaises(ClientError) as ctx:
            client.describe()
        self.assertIn("Could not connect", str(ctx.exception))


if __name__ == "__main__":
    unittest.main()
