import type { AssistantMessage, ProviderId } from './providers.ts';

export type ModelUsageRecord = {
  user_id: string;
  provider: ProviderId;
  model: string;
  input_tokens: number | null;
  output_tokens: number | null;
  cost_usd: number | null;
  latency_ms: number | null;
  status: 'simulated' | 'succeeded' | 'succeeded_estimated' | 'failed';
};

type UsageClient = {
  from: (table: 'model_usage') => {
    insert: (record: ModelUsageRecord) => PromiseLike<{ error: unknown }>;
  };
};

/**
 * Reserve against a byte-based input upper estimate plus provider message framing,
 * instead of an average characters-per-token ratio that can undercount Unicode.
 */
export function conservativeInputTokenEstimate(system: string, messages: AssistantMessage[]) {
  const contentBytes = Buffer.byteLength(system, 'utf8')
    + messages.reduce((total, message) => total + Buffer.byteLength(message.content, 'utf8'), 0);
  const framingAllowance = 32 * (messages.length + 1);
  return Math.max(1, contentBytes + framingAllowance);
}

/** Usage rows are written by the authenticated API request, not trusted client telemetry. */
export async function recordModelUsage(client: UsageClient, record: ModelUsageRecord): Promise<boolean> {
  try {
    const { error } = await client.from('model_usage').insert(record);
    return !error;
  } catch {
    return false;
  }
}
