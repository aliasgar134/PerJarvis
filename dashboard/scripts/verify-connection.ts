import { setTimeout as wait } from 'node:timers/promises';
import { GET } from '../app/api/health/route.ts';
import { isReport } from '../lib/report.ts';

// Use the same handler and environment as the deployed application. Never log a key or raw response.
for (let attempt = 1; attempt <= 2; attempt++) {
  const response = await GET();
  const report: unknown = await response.json();
  if (!isReport(report)) throw new Error('PDX: malformed health report');
  console.log(`PDX live check ${attempt} at ${report.checkedAt}: HTTP ${response.status}`);
  for (const {service, state, durationMs} of report.checks) {
    console.log(`PDX ${service}: ${state} (${durationMs === null ? 'not run' : durationMs + ' ms'})`);
  }
  if (response.ok && report.ok) break;
  if (attempt === 2 || report.checks.some(check => check.state === 'configuration')) {
    throw new Error('PDX: Supabase connection not verified; stopping deployment.');
  }
  await wait(1500);
}
