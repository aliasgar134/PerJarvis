"""Host-side safety/contract tests for the stdlib Termux agent.

These tests mock the phone telemetry and HTTP boundary. They validate client
behavior only; they do not claim a physical-device or backend integration test.
Run with: python -m unittest discover -s device-agents/shared -p 'test_*.py'
"""
import contextlib
import importlib.util
import io
import json
import os
import stat
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

AGENT_PATH = Path(__file__).with_name("agent.py")
os.environ.setdefault("PDX_HOME", tempfile.mkdtemp(prefix="pdx-agent-test-import-"))
spec = importlib.util.spec_from_file_location("pdx_agent_under_test", AGENT_PATH)
agent = importlib.util.module_from_spec(spec)
spec.loader.exec_module(agent)


class AgentBackendTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="pdx-agent-test-")
        base = Path(self.temp.name)
        agent.BASE = base
        agent.CONFIG_PATH = base / "config.json"
        agent.DEVICE_ID_PATH = base / "device_id"
        agent.DEVICE_KEY_PATH = base / "device_key"
        agent.QUEUE_PATH = base / "queue.jsonl"
        agent.MANIFEST_PATH = base / "manifest.json"
        agent.HEARTBEAT_LOG = base / "heartbeats.jsonl"
        agent.SEQ_PATH = base / "seq"
        agent.DEVICE_UUID_PATH = base / "device_uuid"
        agent.DEVICE_TOKEN_PATH = base / "device_token"
        agent.DEFAULT_SHARED = base / "shared"

    def tearDown(self):
        self.temp.cleanup()

    def test_backend_url_requires_https_except_loopback_development(self):
        self.assertEqual(agent.validated_backend_url("https://jarvis.example/"), "https://jarvis.example")
        self.assertEqual(agent.validated_backend_url("http://localhost:3000/"), "http://localhost:3000")
        self.assertEqual(agent.validated_backend_url("http://127.0.0.1:3000"), "http://127.0.0.1:3000")
        for value in (
            "http://jarvis.example", "https://user:pass@jarvis.example", "https://jarvis.example/path?token=x",
            "https://jarvis.example/#fragment", "https://jarvis.example:bad", "not a url", "",
        ):
            with self.subTest(value=value):
                self.assertEqual(agent.validated_backend_url(value), "")

    def test_enroll_sends_only_pairing_payload_and_stores_token_private(self):
        secret_token = "device-secret-that-must-not-be-printed"
        agent.save_config({"backend_url": "https://jarvis.example/", "device_name": "Redmi"})
        reply = json.dumps({"accessToken": secret_token, "deviceId": "device-uuid"})
        output = io.StringIO()
        with patch.object(agent, "http_json", return_value=(200, reply)) as request, contextlib.redirect_stdout(output):
            result = agent.cmd_enroll(type("Args", (), {"code": "ab12cd", "backend_url": ""})())

        self.assertEqual(result, 0)
        request.assert_called_once()
        method, url, headers, body = request.call_args.args
        self.assertEqual((method, url, headers), ("POST", "https://jarvis.example/api/devices/enroll", {}))
        self.assertEqual(set(body), {"code", "deviceKey", "deviceName", "osVersion", "agentVersion"})
        self.assertEqual(body["code"], "AB12CD")
        self.assertTrue(body["deviceKey"])
        self.assertEqual(agent.DEVICE_TOKEN_PATH.read_text().strip(), secret_token)
        self.assertEqual(stat.S_IMODE(agent.DEVICE_TOKEN_PATH.stat().st_mode), 0o600)
        saved_config = agent.load_config()
        self.assertNotIn("device_token", saved_config)
        self.assertEqual(saved_config["enrolled_device_id"], "device-uuid")
        self.assertNotIn(secret_token, output.getvalue())

    def test_enroll_refuses_plain_http_external_host_before_network(self):
        agent.save_config({"backend_url": "http://jarvis.example"})
        output = io.StringIO()
        with patch.object(agent, "http_json") as request, contextlib.redirect_stdout(output):
            result = agent.cmd_enroll(type("Args", (), {"code": "AB12CD", "backend_url": ""})())
        self.assertEqual(result, 2)
        request.assert_not_called()
        self.assertIn("HTTPS", output.getvalue())
        self.assertFalse(agent.DEVICE_TOKEN_PATH.exists())

    def test_malformed_enroll_response_never_persists_token(self):
        agent.save_config({"backend_url": "https://jarvis.example"})
        with patch.object(agent, "http_json", return_value=(200, '{"accessToken":"partial"}')):
            result = agent.cmd_enroll(type("Args", (), {"code": "AB12CD", "backend_url": ""})())
        self.assertEqual(result, 1)
        self.assertFalse(agent.DEVICE_TOKEN_PATH.exists())

    def test_heartbeat_uses_minimal_contract_and_device_bearer_only(self):
        token = "device-secret"
        agent.save_config({"backend_url": "https://jarvis.example/", "publishable_key": "must-not-be-sent"})
        agent.DEVICE_TOKEN_PATH.write_text(token)
        status = {
            "battery": {"percentage": 120},
            "storage": [{"free_mb": 10, "total_mb": 20}],
            "memory": {"available_mb": 30, "total_mb": 40},
            "cpu_abi": "arm64-v8a", "ip": "unknown", "os": "Android 10",
        }
        output = io.StringIO()
        with patch.object(agent, "collect_status", return_value=status), patch.object(agent, "next_seq", return_value=42), \
                patch.object(agent, "http_json", return_value=(200, "{}")) as request, contextlib.redirect_stdout(output):
            result = agent.cmd_heartbeat(type("Args", (), {})())

        self.assertEqual(result, 0)
        method, url, headers, body = request.call_args.args
        self.assertEqual((method, url), ("POST", "https://jarvis.example/api/devices/heartbeat"))
        self.assertEqual(headers, {"Authorization": "Bearer " + token})
        self.assertNotIn("apikey", headers)
        self.assertEqual(body, {
            "batteryPercent": 100, "storageFreeBytes": 10 * 1048576, "storageTotalBytes": 20 * 1048576,
            "memoryAvailableBytes": 30 * 1048576, "memoryTotalBytes": 40 * 1048576,
            "cpuArch": "arm64-v8a", "networkState": "unknown", "osVersion": "Android 10",
            "agentVersion": agent.AGENT_VERSION, "seq": 42,
        })
        self.assertNotIn(token, output.getvalue())

    def test_heartbeat_preserves_unknown_telemetry_instead_of_fabricating_zero_or_wifi(self):
        agent.save_config({"backend_url": "https://jarvis.example"})
        agent.DEVICE_TOKEN_PATH.write_text("device-secret")
        status = {
            "battery": {}, "storage": [{"path": "/data", "error": "unavailable"}],
            "memory": {"available_mb": 0, "total_mb": 0}, "cpu_abi": "arm64-v8a",
            "ip": "192.168.1.8", "os": "Android 10",
        }
        with patch.object(agent, "collect_status", return_value=status), patch.object(agent, "next_seq", return_value=1), \
                patch.object(agent, "http_json", return_value=(200, "{}")) as request:
            result = agent.cmd_heartbeat(type("Args", (), {})())
        self.assertEqual(result, 0)
        body = request.call_args.args[3]
        self.assertIsNone(body["batteryPercent"])
        self.assertIsNone(body["storageFreeBytes"])
        self.assertIsNone(body["storageTotalBytes"])
        self.assertIsNone(body["memoryAvailableBytes"])
        self.assertIsNone(body["memoryTotalBytes"])
        self.assertEqual(body["networkState"], "unknown")

    def test_heartbeat_refuses_insecure_external_url_without_token_transmission(self):
        agent.save_config({"backend_url": "http://jarvis.example"})
        agent.DEVICE_TOKEN_PATH.write_text("secret")
        with patch.object(agent, "collect_status", return_value={}), patch.object(agent, "next_seq", return_value=1), \
                patch.object(agent, "http_json") as request:
            result = agent.cmd_heartbeat(type("Args", (), {})())
        self.assertEqual(result, 2)
        request.assert_not_called()

    def test_redirect_handler_rejects_redirects(self):
        handler = agent.NoRedirectHandler()
        self.assertIsNone(handler.redirect_request(None, None, 302, "Found", {}, "http://attacker.invalid"))


if __name__ == "__main__":
    unittest.main()
