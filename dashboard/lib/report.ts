export const services = ['database', 'auth', 'storage', 'realtime'] as const;
export type Service = (typeof services)[number];

export const states = ['ok', 'configuration', 'denied', 'missing', 'timeout', 'invalid', 'unavailable'] as const;
export type State = (typeof states)[number];

export type Check = {
  service: Service;
  state: State;
  durationMs: number | null;
};

export type Report = {
  ok: boolean;
  checkedAt: string;
  durationMs: number | null;
  checks: Check[];
};

// A gateway error, HTML login page or partial response is not a passing check.
export function isReport(value: unknown): value is Report {
  const result = value as Report | null;
  const validDuration = (ms: unknown) => ms === null || (typeof ms === 'number' && Number.isFinite(ms) && ms >= 0);
  return !!result && typeof result.checkedAt === 'string' && Number.isFinite(Date.parse(result.checkedAt)) &&
    validDuration(result.durationMs) && Array.isArray(result.checks) && result.checks.length === services.length &&
    result.checks.every((check, i) => check?.service === services[i] && states.includes(check.state) &&
      validDuration(check.durationMs) && (check.state !== 'ok' || check.durationMs !== null)) &&
    result.ok === result.checks.every(check => check.state === 'ok');
}
