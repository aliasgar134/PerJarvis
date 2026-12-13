import assert from 'node:assert/strict';
import test from 'node:test';
import { parseDeviceCapabilities } from '../lib/devices/capabilities.ts';

test('parseDeviceCapabilities normalizes known keys to booleans', () => {
  const parsed = parseDeviceCapabilities({ battery_reporting: true, file_transfer: false, notifications: true });
  assert.ok(parsed);
  assert.equal(parsed!.battery_reporting, true);
  assert.equal(parsed!.file_transfer, false);
  assert.equal(parsed!.notifications, true);
  assert.equal(parsed!.secure_enrollment, false);
});

test('parseDeviceCapabilities rejects unknown keys and non-objects', () => {
  assert.equal(parseDeviceCapabilities({ battery_reporting: true, evil: true }), null);
  assert.equal(parseDeviceCapabilities(null), null);
  assert.equal(parseDeviceCapabilities('battery_reporting'), null);
  assert.equal(parseDeviceCapabilities([{ battery_reporting: true }]), null);
});
