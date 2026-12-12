export type DeviceHeartbeat = {
  batteryPercent: number | null;
  storageFreeBytes: number | null;
  storageTotalBytes: number | null;
  memoryAvailableBytes: number | null;
  memoryTotalBytes: number | null;
  cpuArch: string;
  networkState: 'wifi' | 'mobile' | 'ethernet' | 'offline' | 'unknown';
  osVersion: string;
  agentVersion: string;
};

export type StatusRequestSummary = {
  received_at: string;
  battery_percent: number | null;
  storage_free_bytes: number | null;
  memory_available_bytes: number | null;
  network_state: DeviceHeartbeat['networkState'];
  cpu_arch: string;
};

export function statusRequestSummary(heartbeat: DeviceHeartbeat, receivedAt: string): StatusRequestSummary {
  return {
    received_at: receivedAt,
    battery_percent: heartbeat.batteryPercent,
    storage_free_bytes: heartbeat.storageFreeBytes,
    memory_available_bytes: heartbeat.memoryAvailableBytes,
    network_state: heartbeat.networkState,
    cpu_arch: heartbeat.cpuArch,
  };
}

const nullableSize = (value: unknown) => value === null
  || Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) <= 10_000_000_000_000;

/** Parse the allowlisted heartbeat shape; null numeric readings mean unavailable, not zero. */
export function parseDeviceHeartbeat(value: unknown): DeviceHeartbeat | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  const battery = body.batteryPercent;
  const storageFree = body.storageFreeBytes;
  const storageTotal = body.storageTotalBytes;
  const memoryAvailable = body.memoryAvailableBytes;
  const memoryTotal = body.memoryTotalBytes;
  const arch = typeof body.cpuArch === 'string' ? body.cpuArch : '';
  const network = body.networkState;
  if (!(battery === null || Number.isInteger(battery) && Number(battery) >= 0 && Number(battery) <= 100)
    || !nullableSize(storageFree) || !nullableSize(storageTotal)
    || storageFree !== null && storageTotal !== null && Number(storageFree) > Number(storageTotal)
    || !nullableSize(memoryAvailable) || !nullableSize(memoryTotal)
    || memoryAvailable !== null && memoryTotal !== null && Number(memoryAvailable) > Number(memoryTotal)
    || !/^[A-Za-z0-9._-]{1,40}$/.test(arch)
    || !['wifi', 'mobile', 'ethernet', 'offline', 'unknown'].includes(String(network))) return null;
  return {
    batteryPercent: battery as number | null,
    storageFreeBytes: storageFree as number | null,
    storageTotalBytes: storageTotal as number | null,
    memoryAvailableBytes: memoryAvailable as number | null,
    memoryTotalBytes: memoryTotal as number | null,
    cpuArch: arch,
    networkState: network as DeviceHeartbeat['networkState'],
    osVersion: typeof body.osVersion === 'string' ? body.osVersion.slice(0, 80) : '',
    agentVersion: typeof body.agentVersion === 'string' ? body.agentVersion.slice(0, 40) : '',
  };
}
