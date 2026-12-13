import assert from 'node:assert/strict';
import test from 'node:test';
import { deviceStatus, summarizeDeviceDiagnostics, type DeviceRow, type HeartbeatRow } from '../lib/devices/diagnostics.ts';

const now = new Date('2026-12-12T12:00:00.000Z').getTime();
const hb = (overrides: Partial<HeartbeatRow> = {}): HeartbeatRow => ({
  received_at: '2026-12-12T11:59:00.000Z', battery_percent: 80, storage_free_bytes: 8_000_000,
  storage_total_bytes: 16_000_000, memory_available_bytes: 4_000_000, memory_total_bytes: 8_000_000,
  network_state: 'wifi', cpu_arch: 'arm64', ...overrides,
});

test('deviceStatus derives online/stale/offline/awaiting from heartbeat freshness', () => {
  assert.equal(deviceStatus('2026-12-12T11:59:00.000Z', now), 'online');
  assert.equal(deviceStatus('2026-12-12T11:00:00.000Z', now), 'stale');
  assert.equal(deviceStatus('2026-12-10T12:00:00.000Z', now), 'offline');
  assert.equal(deviceStatus(null, now), 'awaiting');
  assert.equal(deviceStatus('2026-12-12T11:59:00.000Z', now, true), 'revoked');
});

test('summarizeDeviceDiagnostics aggregates health and flags anomalies', () => {
  const device: DeviceRow = { id: 'dev-1', display_name: 'Redmi 8A Dual', revoked_at: null };
  const heartbeats = [
    hb({ received_at: '2026-12-12T11:55:00.000Z', battery_percent: 80, network_state: 'wifi' }),
    hb({ received_at: '2026-12-12T11:59:00.000Z', battery_percent: 80, network_state: 'wifi' }),
  ];
  const summary = summarizeDeviceDiagnostics(device, heartbeats, new Date(now));
  assert.equal(summary.status, 'online');
  assert.equal(summary.batteryPercent, 80);
  assert.equal(summary.batteryTrend, 'flat');
  assert.equal(summary.storageUsedFraction, 0.5);
  assert.equal(summary.dominantNetwork, 'wifi');
  assert.equal(summary.heartbeatCount, 2);
  assert.deepEqual(summary.anomalies, []);
  assert.equal(summary.recommendedAction, null);
});

test('diagnostics flags low battery and full storage anomalies', () => {
  const device: DeviceRow = { id: 'dev-2', display_name: 'Honor', revoked_at: null };
  const summary = summarizeDeviceDiagnostics(
    device,
    [hb({ battery_percent: 10, storage_free_bytes: 100, storage_total_bytes: 16_000_000, network_state: 'offline' })],
    new Date(now),
  );
  assert.ok(summary.anomalies.includes('Battery at or below 15%'));
  assert.ok(summary.anomalies.includes('Storage nearly full (>=95%)'));
  assert.ok(summary.anomalies.includes('Last known network state was offline'));
});

test('diagnostics handles a device with no heartbeats', () => {
  const device: DeviceRow = { id: 'dev-3', display_name: 'New phone', revoked_at: null };
  const summary = summarizeDeviceDiagnostics(device, [], new Date(now));
  assert.equal(summary.status, 'awaiting');
  assert.equal(summary.heartbeatCount, 0);
  assert.equal(summary.recommendedAction, 'Send a pairing code and enroll the companion.');
});
