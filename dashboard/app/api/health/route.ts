import { checkConnection } from '../../../lib/connection.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 15;

// Share only in-flight work on a warm instance; never cache a prior success.
let running: ReturnType<typeof checkConnection> | undefined;

export async function GET() {
  running ??= checkConnection().finally(() => { running = undefined; });
  const report = await running;
  return Response.json(report, {
    status: report.ok ? 200 : 503,
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  });
}
