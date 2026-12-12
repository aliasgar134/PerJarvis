import assert from 'node:assert/strict';
import test from 'node:test';
import { parseDeviceHeartbeat, statusRequestSummary } from '../lib/devices/heartbeat.ts';

const valid = {
  batteryPercent: 67,
  storageFreeBytes: 8_000_000,
  storageTotalBytes: 16_000_000,
  memoryAvailableBytes: 4_000_000,
  memoryTotalBytes: 8_000_000,
  cpuArch: 'arm64-v8a',
  networkState: 'unknown',
  osVersion: 'Android 10',
  agentVersion: '0.3.0',
};

test('heartbeat parser preserves unavailable telemetry as null rather than zero', () => {
  const parsed = parseDeviceHeartbeat({
    ...valid,
    batteryPercent: null,
    storageFreeBytes: null,
    storageTotalBytes: null,
    memoryAvailableBytes: null,
    memoryTotalBytes: null,
  });
  assert.deepEqual(parsed, {
    ...valid,
    batteryPercent: null,
    storageFreeBytes: null,
    storageTotalBytes: null,
    memoryAvailableBytes: null,
    memoryTotalBytes: null,
  });
});

test('heartbeat parser rejects inconsistent and unsafe numeric readings', () => {
  assert.equal(parseDeviceHeartbeat({ ...valid, storageFreeBytes: 20_000_000 }), null);
  assert.equal(parseDeviceHeartbeat({ ...valid, memoryAvailableBytes: Number.MAX_SAFE_INTEGER + 1 }), null);
  assert.equal(parseDeviceHeartbeat({ ...valid, batteryPercent: 101 }), null);
  assert.equal(parseDeviceHeartbeat({ ...valid, networkState: 'cellular' }), null);
  assert.equal(parseDeviceHeartbeat({ ...valid, cpuArch: 'arm64; spoof' }), null);
  assert.equal(parseDeviceHeartbeat({ ...valid, storageFreeBytes: undefined }), null);
});

test('read-only status request result contains only the minimal heartbeat summary', () => {
  const heartbeat = parseDeviceHeartbeat(valid);
  assert.ok(heartbeat);
  const summary = statusRequestSummary(heartbeat, '2026-12-12T20:00:00.000Z');
  assert.deepEqual(Object.keys(summary).sort(), [
    'battery_percent', 'cpu_arch', 'memory_available_bytes', 'network_state', 'received_at', 'storage_free_bytes',
  ]);
  assert.equal(summary.received_at, '2026-12-12T20:00:00.000Z');
});

test('heartbeat parser bounds descriptive metadata and rejects non-object payloads', () => {
  const parsed = parseDeviceHeartbeat({ ...valid, osVersion: 'x'.repeat(100), agentVersion: 'y'.repeat(60) });
  assert.equal(parsed?.osVersion.length, 80);
  assert.equal(parsed?.agentVersion.length, 40);
  assert.equal(parseDeviceHeartbeat(null), null);
  assert.equal(parseDeviceHeartbeat([]), null);
});
