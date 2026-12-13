export const PROVIDER_IDS = ['mock', 'ollama', 'gemini', 'groq', 'openrouter', 'openai_compatible'] as const;
export type ProviderId = typeof PROVIDER_IDS[number];
export type AssistantMessage = { role: 'user' | 'assistant'; content: string };
export type ProviderResult = { content: string; inputTokens: number | null; outputTokens: number | null; costUsd: number; mode: 'mock' | 'local' | 'remote' };

const REMOTE_PROVIDERS: ProviderId[] = ['gemini', 'groq', 'openrouter', 'openai_compatible'];
const keyEnvironment: Partial<Record<ProviderId, string>> = {
  gemini: 'GEMINI_API_KEY',
  groq: 'GROQ_API_KEY',
  openrouter: 'OPENROUTER_API_KEY',
  openai_compatible: 'JARVIS_OPENAI_API_KEY',
};

export function paidProvidersEnabled() {
  return process.env.JARVIS_PAID_PROVIDERS_ENABLED === 'true';
}

export function serverDailyCap() {
  const value = Number(process.env.JARVIS_MAX_DAILY_SPEND_USD ?? 0);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function serverMonthlyCap() {
  const value = Number(process.env.JARVIS_MAX_MONTHLY_SPEND_USD ?? 0);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function serviceRoleConfigured() {
  return !!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
}

function modelRates(): Record<string, { inputPerMillion: number; outputPerMillion: number }> {
  try {
    const parsed = JSON.parse(process.env.JARVIS_MODEL_RATES_JSON || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([, value]) => {
      const rate = value as { inputPerMillion?: unknown; outputPerMillion?: unknown } | null;
      return !!rate && Number.isFinite(rate.inputPerMillion) && Number(rate.inputPerMillion) >= 0
        && Number.isFinite(rate.outputPerMillion) && Number(rate.outputPerMillion) >= 0;
    })) as Record<string, { inputPerMillion: number; outputPerMillion: number }>;
  } catch { return {}; }
}

function compatibleEndpointConfigured() {
  try { return new URL(process.env.JARVIS_OPENAI_COMPATIBLE_URL || '').protocol === 'https:'; }
  catch { return false; }
}

function isPrivateLanHostname(hostname: string) {
  const host = hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local')) return true;
  const match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!match) return false;
  const parts = match.slice(1).map(Number);
  if (parts.some(part => part > 255)) return false;
  const [a, b] = parts;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

/** Admin-configured LAN llama-server base(s) (e.g. http://192.168.1.145:8080,
 * or a comma-separated fallback list, fastest first).
 * Server-side env only (never user input), private-LAN http only, so enabling
 * a LAN model cannot become a user-controlled SSRF primitive. */
function parseLocalAiBase(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' || url.username || url.password) return null;
    if (!isPrivateLanHostname(url.hostname)) return null;
    const path = url.pathname.replace(/\/$/, '');
    if (path !== '' && path !== '/v1') return null;
    return `${url.protocol}//${url.host}`;
  } catch { return null; }
}

export function localAiBaseUrls(): string[] {
  const raw = process.env.JARVIS_LOCAL_AI_URL?.trim();
  if (!raw) return [];
  const out: string[] = [];
  for (const part of raw.split(',')) {
    const base = parseLocalAiBase(part.trim());
    if (base && !out.includes(base)) out.push(base);
  }
  return out;
}

export function localAiBaseUrl(): string | null {
  return localAiBaseUrls()[0] ?? null;
}

async function lanModelsFor(base: string, timeoutMs: number): Promise<string[]> {
  try {
    const response = await fetch(`${base}/v1/models`, {
      method: 'GET', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return [];
    const data: unknown = await response.json();
    const items = (data as { data?: unknown } | null)?.data;
    if (!Array.isArray(items)) return [];
    return items.flatMap(item => {
      const id = item && typeof item === 'object' ? (item as { id?: unknown }).id : null;
      return typeof id === 'string' && id.length <= 160 ? [id] : [];
    }).slice(0, 40);
  } catch {
    return [];
  }
}

export async function lanModels(timeoutMs = 2500): Promise<string[]> {
  for (const base of localAiBaseUrls()) {
    const models = await lanModelsFor(base, timeoutMs);
    if (models.length) return models;
  }
  return [];
}

export async function ollamaModels(timeoutMs = 1200): Promise<string[]> {
  // Deliberately fixed to loopback: a user-controlled URL here would create an SSRF primitive.
  const controller = AbortSignal.timeout(timeoutMs);
  try {
    const response = await fetch('http://127.0.0.1:11434/api/tags', {
      method: 'GET', cache: 'no-store', redirect: 'error', signal: controller,
    });
    if (!response.ok) return [];
    const data: unknown = await response.json();
    if (!data || typeof data !== 'object' || !Array.isArray((data as { models?: unknown }).models)) return [];
    return (data as { models: unknown[] }).models.flatMap(item => {
      const name = item && typeof item === 'object' ? (item as { name?: unknown }).name : null;
      return typeof name === 'string' && name.length <= 160 ? [name] : [];
    }).slice(0, 40);
  } catch {
    return [];
  }
}

export async function providerReadiness() {
  const lanBase = localAiBaseUrls().join(', ') || null;
  const models = lanBase ? await lanModels() : await ollamaModels();
  const pricing = modelRates();
  const paidReady = paidProvidersEnabled() && serverDailyCap() > 0 && serverMonthlyCap() > 0 && serviceRoleConfigured();
  const pricedModels = (provider: ProviderId) => Object.keys(pricing).filter(key => key.startsWith(`${provider}:`)).map(key => key.slice(provider.length + 1)).slice(0, 40);
  const remoteReady = (provider: ProviderId) => paidReady && !!remoteKey(provider) && pricedModels(provider).length > 0 && (provider !== 'openai_compatible' || compatibleEndpointConfigured());
  return {
    paidProvidersEnabled: paidProvidersEnabled(),
    dailySpendLimitUsd: serverDailyCap(),
    monthlySpendLimitUsd: serverMonthlyCap(),
    providers: [
      { id: 'mock', available: true, mode: 'mock', reason: 'Deterministic development response; no model inference or AI provider request.' },
      { id: 'ollama', available: models.length > 0, mode: 'local', models, reason: models.length ? (lanBase ? `Local llama-server is reachable on the LAN at ${lanBase}.` : 'Local Ollama is reachable on this host.') : (lanBase ? `LAN llama-server is not reachable at ${lanBase}.` : 'Ollama is not reachable on this server host at 127.0.0.1:11434.') },
      ...REMOTE_PROVIDERS.map(id => {
        const models = pricedModels(id);
        const endpointReady = id !== 'openai_compatible' || compatibleEndpointConfigured();
        return {
          id, available: remoteReady(id), mode: 'remote', models,
          reason: !paidProvidersEnabled() ? 'Disabled by the global paid-provider safety switch.'
            : !serverDailyCap() || !serverMonthlyCap() ? 'Daily and monthly server spend caps must both be explicitly positive.'
            : !serviceRoleConfigured() ? 'Protected server-side budget service is not configured.'
            : !remoteKey(id) ? 'Server-side provider secret is not configured.'
            : !models.length ? 'No valid exact provider:model price entries are configured.'
            : !endpointReady ? 'The administrator-configured HTTPS endpoint is missing or invalid.'
            : 'Remote provider is enabled by server policy; verify its current pricing and quotas before use.',
        };
      }),
    ],
  };
}

function isValidMessageList(messages: AssistantMessage[]) {
  return messages.length > 0 && messages.length <= 30 && messages.every(message =>
    (message.role === 'user' || message.role === 'assistant') && typeof message.content === 'string' && message.content.trim().length > 0 && message.content.length <= 12_000,
  );
}

export async function invokeNonBillable(provider: 'mock' | 'ollama', model: string, messages: AssistantMessage[], system: string): Promise<ProviderResult> {
  if (!isValidMessageList(messages) || model.length < 1 || model.length > 160) throw new Error('Provider input is invalid.');
  if (provider === 'mock') {
    return {
      content: 'MOCK PROVIDER — no model inference or AI provider request was made. Configure a local Ollama model for real local inference.',
      inputTokens: null, outputTokens: null, costUsd: 0, mode: 'mock',
    };
  }

  const lanBases = localAiBaseUrls();
  if (lanBases.length) {
    const lanErrors: string[] = [];
    for (const lanBase of lanBases) {
      const available = await lanModelsFor(lanBase, 2500);
      if (!available.includes(model)) {
        lanErrors.push(`${lanBase}: model not available`);
        continue;
      }
      let lanResponse: Response;
      try {
        lanResponse = await fetch(`${lanBase}/v1/chat/completions`, {
          method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(120_000),
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, messages: [{ role: 'system', content: system }, ...messages], max_tokens: 256, stream: false }),
        });
      } catch (error) {
        lanErrors.push(error instanceof Error && error.name === 'TimeoutError'
          ? `${lanBase}: timed out (tiny on-device model; try a shorter request)`
          : `${lanBase}: unavailable`);
        continue;
      }
      if (!lanResponse.ok) {
        lanErrors.push(`${lanBase}: HTTP ${lanResponse.status}`);
        continue;
      }
      const lanData: any = await lanResponse.json().catch(() => null);
      const lanContent = lanData?.choices?.[0]?.message?.content;
      if (typeof lanContent !== 'string' || !lanContent.trim()) {
        lanErrors.push(`${lanBase}: empty response`);
        continue;
      }
      return {
        content: lanContent.slice(0, 30_000),
        inputTokens: Number.isFinite(lanData?.usage?.prompt_tokens) ? lanData.usage.prompt_tokens : null,
        outputTokens: Number.isFinite(lanData?.usage?.completion_tokens) ? lanData.usage.completion_tokens : null,
        costUsd: 0, mode: 'local',
      };
    }
    throw new Error(`No LAN llama-server answered (${lanErrors.join('; ')}). Check JARVIS_LOCAL_AI_URL.`);
  }

  const available = await ollamaModels();
  if (!available.includes(model)) throw new Error('That Ollama model is not available on this server. Start Ollama locally and pull the model first.');
  let response: Response;
  try {
    response = await fetch('http://127.0.0.1:11434/api/chat', {
      method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(60_000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages: [{ role: 'system', content: system }, ...messages], stream: false, options: { num_predict: 512 } }),
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') throw new Error('Local Ollama timed out. Try a smaller model or check local resources.');
    throw new Error('Local Ollama is unavailable on the JARVIS server host.');
  }
  if (!response.ok) throw new Error(`Local Ollama returned an error (${response.status}).`);
  const data: any = await response.json().catch(() => null);
  const content = data?.message?.content;
  if (typeof content !== 'string' || !content.trim()) throw new Error('Local Ollama returned an empty or unsupported response.');
  return {
    content: content.slice(0, 30_000),
    inputTokens: Number.isFinite(data?.prompt_eval_count) ? data.prompt_eval_count : null,
    outputTokens: Number.isFinite(data?.eval_count) ? data.eval_count : null,
    costUsd: 0, mode: 'local',
  };
}

export function remoteKey(provider: ProviderId) {
  const environmentName = keyEnvironment[provider];
  return environmentName ? process.env[environmentName]?.trim() || '' : '';
}

export function remoteProvider(id: ProviderId) {
  return REMOTE_PROVIDERS.includes(id);
}
