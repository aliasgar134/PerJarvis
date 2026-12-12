export type DeviceRow = {
  id: string;
  display_name?: string | null;
  platform?: string | null;
  os_version?: string | null;
  agent_version?: string | null;
  enrolled_at?: string | null;
  revoked_at?: string | null;
  created_at?: string | null;
};

export type HeartbeatRow = {
  received_at: string;
  battery_percent: number | null;
  storage_free_bytes: number | null;
  storage_total_bytes: number | null;
  memory_available_bytes: number | null;
  memory_total_bytes: number | null;
  network_state: string | null;
  cpu_arch: string | null;
};

export type DeviceStatus = 'online' | 'stale' | 'offline' | 'awaiting' | 'revoked';

export const ONLINE_WINDOW_MS = 5 * 60_000;
export const STALE_WINDOW_MS = 24 * 60 * 60_000;

export function deviceStatus(lastHeartbeatAt: string | null, nowMs: number, revoked = false): DeviceStatus {
  if (revoked) return 'revoked';
  if (!lastHeartbeatAt) return 'awaiting';
  const at = Date.parse(lastHeartbeatAt);
  if (!Number.isFinite(at)) return 'awaiting';
  const age = nowMs - at;
  if (age < 0) return 'online';
  if (age <= ONLINE_WINDOW_MS) return 'online';
  if (age <= STALE_WINDOW_MS) return 'stale';
  return 'offline';
}

export type DeviceDiagnostics = {
  deviceId: string;
  displayName: string | null;
  status: DeviceStatus;
  lastHeartbeatAt: string | null;
  lastHeartbeatAgeMs: number | null;
  offlineSinceMs: number | null;
  batteryPercent: number | null;
  batteryTrend: 'rising' | 'falling' | 'flat' | 'unknown';
  storageFreeBytes: number | null;
  storageTotalBytes: number | null;
  storageUsedFraction: number | null;
  dominantNetwork: string | null;
  cpuArch: string | null;
  heartbeatCount: number;
  anomalies: string[];
  recommendedAction: string | null;
};

export function summarizeDeviceDiagnostics(
  device: DeviceRow,
  heartbeats: HeartbeatRow[],
  now: Date = new Date(),
): DeviceDiagnostics {
  const nowMs = now.getTime();
  const sorted = [...heartbeats].sort((a, b) => Date.parse(a.received_at) - Date.parse(b.received_at));
  const latest = sorted.length ? sorted[sorted.length - 1] : null;
  const lastHeartbeatAt = latest?.received_at ?? null;
  const status = deviceStatus(lastHeartbeatAt, nowMs, !!device.revoked_at);
  const lastHeartbeatAgeMs = latest ? nowMs - Date.parse(latest.received_at) : null;
  const offlineSinceMs = status === 'offline' && latest ? lastHeartbeatAgeMs : null;

  let batteryTrend: DeviceDiagnostics['batteryTrend'] = 'unknown';
  const withBattery = sorted.filter(h => typeof h.battery_percent === 'number').slice(-10);
  if (withBattery.length >= 2) {
    const diff = (withBattery[withBattery.length - 1].battery_percent as number) - (withBattery[0].battery_percent as number);
    batteryTrend = diff > 1 ? 'rising' : diff < -1 ? 'falling' : 'flat';
  }

  const storageFreeBytes = latest?.storage_free_bytes ?? null;
  const storageTotalBytes = latest?.storage_total_bytes ?? null;
  let storageUsedFraction: number | null = null;
  if (typeof storageFreeBytes === 'number' && typeof storageTotalBytes === 'number' && storageTotalBytes > 0) {
    storageUsedFraction = Math.max(0, Math.min(1, (storageTotalBytes - storageFreeBytes) / storageTotalBytes));
  }

  const networkCounts = new Map<string, number>();
  for (const h of sorted) if (h.network_state) networkCounts.set(h.network_state, (networkCounts.get(h.network_state) ?? 0) + 1);
  let dominantNetwork: string | null = null;
  let best = -1;
  for (const [net, count] of networkCounts) if (count > best) { best = count; dominantNetwork = net; }

  const anomalies: string[] = [];
  if (status === 'stale') anomalies.push('No heartbeat in over 5 minutes');
  if (status === 'offline') anomalies.push('No heartbeat in over 24 hours');
  if (latest?.battery_percent != null && latest.battery_percent <= 15) anomalies.push('Battery at or below 15%');
  if (storageUsedFraction != null && storageUsedFraction >= 0.95) anomalies.push('Storage nearly full (>=95%)');
  if (dominantNetwork === 'offline') anomalies.push('Last known network state was offline');
  if (batteryTrend === 'falling') anomalies.push('Battery trending down across recent heartbeats');

  let recommendedAction: string | null = null;
  if (device.revoked_at) recommendedAction = 'Device revoked; remove the node or re-enroll with a new pairing code.';
  else if (status === 'awaiting') recommendedAction = 'Send a pairing code and enroll the companion.';
  else if (status === 'offline') recommendedAction = 'Check the device power/network; re-pair if the token was lost.';
  else if (anomalies.length) recommendedAction = 'Review the flagged condition; no remote command is sent automatically.';

  return {
    deviceId: device.id,
    displayName: device.display_name ?? null,
    status,
    lastHeartbeatAt,
    lastHeartbeatAgeMs,
    offlineSinceMs,
    batteryPercent: latest?.battery_percent ?? null,
    batteryTrend,
    storageFreeBytes,
    storageTotalBytes,
    storageUsedFraction,
    dominantNetwork,
    cpuArch: latest?.cpu_arch ?? null,
    heartbeatCount: sorted.length,
    anomalies,
    recommendedAction,
  };
}
