"""MCP tool tests — the tool functions are called directly against the
in-process fake Wyoming server and must handle service failures honestly.
"""

import base64
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from tests.test_client import FakeWyomingServer
import pdx_voice_automation.server as srv


class ToolTests(unittest.TestCase):
    def test_server_exposes_the_public_tools(self):
        for name in ("describe_voice_service", "synthesize_speech", "transcribe_audio", "detect_wake_word"):
            self.assertTrue(callable(getattr(srv, name)), name)

    def test_describe_tool_returns_service_info(self):
        def respond(conn, received):
            from pdx_voice_automation.wire import encode_event
            conn.sendall(encode_event("info", {"tts": {"models": ["piper"]}}))

        server = FakeWyomingServer(1, respond)
        try:
            result = srv.describe_voice_service("127.0.0.1", server.port)
            self.assertTrue(result["ok"])
            self.assertEqual(result["info"]["tts"]["models"], ["piper"])
        finally:
            server.stop()

    def test_describe_tool_reports_service_failure_honestly(self):
        result = srv.describe_voice_service("127.0.0.1", 1)
        self.assertFalse(result["ok"])
        self.assertIn("Could not connect", result["error"])

    def test_synthesize_tool_returns_audio_metadata(self):
        def server_for(_dir=None):
            def respond2(conn, received):
                self.assertEqual(received[0]["type"], "synthesize")
                from pdx_voice_automation.wire import encode_event as enc
                conn.sendall(enc("audio-start", {"rate": 24000, "width": 2, "channels": 1}))
                conn.sendall(enc("audio-chunk", {"rate": 24000, "width": 2, "channels": 1}, b"\x01\x02"))
                conn.sendall(enc("audio-stop", {}))

            server2 = FakeWyomingServer(1, respond2)
            return server2

        # First call: metadata only (default).
        server = server_for()
        try:
            result = srv.synthesize_speech("hello world", "127.0.0.1", server.port)
            self.assertTrue(result["ok"])
            self.assertEqual(result["rate"], 24000)
            self.assertEqual(result["audio_bytes"], 2)
            self.assertNotIn("audio_base64", result)  # off by default
        finally:
            server.stop()

        # Second call: audio included.
        server = server_for()
        try:
            with_audio = srv.synthesize_speech("hello world", "127.0.0.1", server.port, include_audio=True)
            self.assertTrue(with_audio["ok"])
            self.assertEqual(base64.b64decode(with_audio["audio_base64"]), b"\x01\x02")
        finally:
            server.stop()

    def test_transcribe_tool_returns_transcript(self):
        from pdx_voice_automation.wire import encode_event

        def respond(conn, received):
            self.assertEqual([r["type"] for r in received], ["transcribe", "audio-start", "audio-chunk", "audio-stop"])
            conn.sendall(encode_event("transcript", {"text": "open the door", "language": "en"}))

        server = FakeWyomingServer(4, respond)
        try:
            audio_b64 = base64.b64encode(b"\x10\x20\x30\x40").decode("ascii")
            result = srv.transcribe_audio(audio_b64, "127.0.0.1", server.port, 16000, 2, 1, "en")
            self.assertTrue(result["ok"])
            self.assertEqual(result["text"], "open the door")
            self.assertEqual(result["language"], "en")
        finally:
            server.stop()

    def test_transcribe_tool_reports_malformed_base64(self):
        result = srv.transcribe_audio("not valid base64!!!!!", "127.0.0.1", 10300)
        self.assertFalse(result["ok"])
        self.assertIn("audio_base64", result["error"])

    def test_detect_tool_returns_detection(self):
        from pdx_voice_automation.wire import encode_event

        def respond(conn, received):
            self.assertEqual([r["type"] for r in received], ["detect", "audio-start", "audio-chunk", "audio-stop"])
            conn.sendall(encode_event("detection", {"name": "jarvis"}))

        server = FakeWyomingServer(4, respond)
        try:
            audio_b64 = base64.b64encode(b"\x01\x02").decode("ascii")
            result = srv.detect_wake_word(audio_b64, "127.0.0.1", server.port, 16000, 2, 1, ["jarvis"])
            self.assertTrue(result["ok"])
            self.assertTrue(result["detected"])
            self.assertEqual(result["name"], "jarvis")
        finally:
            server.stop()

    def test_detect_tool_returns_not_detected(self):
        from pdx_voice_automation.wire import encode_event

        def respond(conn, received):
            conn.sendall(encode_event("not-detected", {}))

        server = FakeWyomingServer(4, respond)
        try:
            audio_b64 = base64.b64encode(b"\x01\x02").decode("ascii")
            result = srv.detect_wake_word(audio_b64, "127.0.0.1", server.port, 16000, 2, 1)
            self.assertTrue(result["ok"])
            self.assertFalse(result["detected"])
        finally:
            server.stop()

    def test_tools_validate_host_and_port(self):
        with self.assertRaises(ValueError):
            srv.describe_voice_service("", 10200)
        with self.assertRaises(ValueError):
            srv.describe_voice_service("127.0.0.1", 0)
        with self.assertRaises(ValueError):
            srv.synthesize_speech("", "127.0.0.1", 10200)

    def test_transcribe_tool_rejects_bad_sample_format(self):
        with self.assertRaises(ValueError):
            srv.transcribe_audio("AAAA", "127.0.0.1", 10300, 0, 2, 1)


if __name__ == "__main__":
    unittest.main()
