export const DEVICE_CAPABILITIES = [
  'battery_reporting',
  'storage_reporting',
  'memory_reporting',
  'network_reporting',
  'background_heartbeat',
  'secure_enrollment',
  'notifications',
  'file_transfer',
] as const;

export type DeviceCapability = (typeof DEVICE_CAPABILITIES)[number];
export type DeviceCapabilities = Record<DeviceCapability, boolean>;

/**
 * Parse a device-reported capability map. Every known capability is normalized to a
 * boolean; any unknown key makes the whole payload invalid so the contract stays strict.
 */
export function parseDeviceCapabilities(value: unknown): DeviceCapabilities | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const obj = value as Record<string, unknown>;
  const result = {} as Record<string, boolean>;
  for (const name of DEVICE_CAPABILITIES) {
    result[name] = obj[name] === true;
  }
  for (const key of Object.keys(obj)) {
    if (!(DEVICE_CAPABILITIES as readonly string[]).includes(key)) return null;
  }
  return result as DeviceCapabilities;
}
