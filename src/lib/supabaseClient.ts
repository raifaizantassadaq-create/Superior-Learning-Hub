import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const FALLBACK_SUPABASE_URL = 'https://rfgitexvfmctdayeuzyo.supabase.co';
const SUPABASE_PROXY_PATH = '/api/supabase-proxy';

function resolveDirectSupabaseUrl(rawValue: unknown): string {
  if (typeof rawValue !== 'string') return FALLBACK_SUPABASE_URL;

  const trimmed = rawValue.trim().replace(/^["']|["']$/g, '').trim();
  if (!trimmed || /\s/.test(trimmed)) return FALLBACK_SUPABASE_URL;

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed.replace(/^http:\/\//i, 'https://')
    : `https://${trimmed}`;

  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'https:' || !parsed.hostname.includes('.')) {
      return FALLBACK_SUPABASE_URL;
    }
    return parsed.origin.replace(/\/+$/, '');
  } catch {
    return FALLBACK_SUPABASE_URL;
  }
}

function shouldUseDeployedProxy(): boolean {
  if (!import.meta.env.PROD || typeof window === 'undefined') {
    return false;
  }

  const host = window.location.hostname.toLowerCase();
  if (
    !host ||
    host.includes('localhost') ||
    host.includes('127.0.0.1') ||
    host.includes('aistudio') ||
    (host.startsWith('ais-') && host.endsWith('.run.app'))
  ) {
    return false;
  }

  return true;
}

function resolveSupabaseAnonKey(rawValue: unknown): string {
  if (typeof rawValue !== 'string') return '';
  return rawValue.trim().replace(/^["']|["']$/g, '').trim();
}

/**
 * Routes HTTP REST/Auth/Storage requests through Vercel's `/api/supabase-proxy`
 * in production while allowing Supabase Realtime WebSockets to connect directly
 * to `wss://<project>.supabase.co/realtime/v1/websocket` with zero proxy latency.
 */
function createProxiedFetch(
  directOrigin: string,
  proxyBaseUrl: string,
  anonKey: string
): typeof fetch {
  return (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    if (!rawUrl.startsWith(directOrigin)) {
      return fetch(input, init);
    }

    const rewrittenUrl = `${proxyBaseUrl}${rawUrl.slice(directOrigin.length)}`;
    const mergedHeaders = new Headers(
      init?.headers ?? (input instanceof Request ? input.headers : undefined)
    );
    if (anonKey && !mergedHeaders.has('apikey')) {
      mergedHeaders.set('apikey', anonKey);
    }

    if (input instanceof Request) {
      const method = (init?.method ?? input.method ?? 'GET').toUpperCase();
      const proxiedRequest = new Request(rewrittenUrl, {
        method,
        headers: mergedHeaders,
        body:
          init?.body !== undefined
            ? init.body
            : method !== 'GET' && method !== 'HEAD'
              ? input.body
              : undefined,
        credentials: init?.credentials ?? input.credentials,
        mode: init?.mode ?? input.mode,
        cache: init?.cache ?? input.cache,
        redirect: init?.redirect ?? input.redirect,
        referrer: init?.referrer ?? input.referrer,
        signal: init?.signal ?? input.signal,
      });
      return fetch(proxiedRequest);
    }

    return fetch(rewrittenUrl, {
      ...init,
      headers: mergedHeaders,
    });
  };
}

const usingDeployedProxy = shouldUseDeployedProxy();
const directSupabaseUrl = resolveDirectSupabaseUrl(import.meta.env.VITE_SUPABASE_URL);
const proxyBaseUrl =
  typeof window !== 'undefined'
    ? `${window.location.origin.replace(/\/+$/, '')}${SUPABASE_PROXY_PATH}`
    : directSupabaseUrl;

export const supabaseUrl = directSupabaseUrl;
export const supabaseRestProxyUrl = usingDeployedProxy ? proxyBaseUrl : directSupabaseUrl;
export const supabaseRealtimeWsUrl = `${directSupabaseUrl.replace(/^https:/i, 'wss:')}/realtime/v1/websocket`;

const supabaseAnonKey = resolveSupabaseAnonKey(import.meta.env.VITE_SUPABASE_ANON_KEY);

export const isSupabaseConfigured = Boolean(directSupabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(directSupabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
      realtime: {
        params: {
          eventsPerSecond: 20,
        },
      },
      ...(usingDeployedProxy
        ? {
            global: {
              fetch: createProxiedFetch(directSupabaseUrl, proxyBaseUrl, supabaseAnonKey),
              headers: {
                apikey: supabaseAnonKey,
              },
            },
          }
        : {}),
    })
  : null;

/**
 * Formats the real error returned by Supabase (including HTTP status and code when present)
 * without hiding or replacing it with a generic network message.
 */
export function formatSupabaseAuthError(err: unknown, fallbackMessage: string): string {
  if (err && typeof err === 'object') {
    const record = err as {
      message?: unknown;
      status?: unknown;
      statusCode?: unknown;
      code?: unknown;
      error_description?: unknown;
      name?: unknown;
    };

    const rawMessage =
      typeof record.message === 'string' && record.message.trim()
        ? record.message.trim()
        : typeof record.error_description === 'string' && record.error_description.trim()
          ? record.error_description.trim()
          : '';

    const statusVal = record.status ?? record.statusCode;
    const metaParts: string[] = [];
    if (
      (typeof statusVal === 'number' && statusVal > 0) ||
      (typeof statusVal === 'string' && statusVal.trim())
    ) {
      metaParts.push(`HTTP ${statusVal}`);
    }
    if (typeof record.code === 'string' && record.code.trim()) {
      metaParts.push(`code: ${record.code.trim()}`);
    }

    if (rawMessage) {
      return metaParts.length > 0 ? `${rawMessage} (${metaParts.join(', ')})` : rawMessage;
    }

    if (typeof record.name === 'string' && record.name.trim()) {
      return metaParts.length > 0
        ? `${record.name.trim()} (${metaParts.join(', ')})`
        : record.name.trim();
    }
  }

  if (typeof err === 'string' && err.trim()) {
    return err.trim();
  }

  return fallbackMessage;
}

export function getSupabaseClient(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured. Verify VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment.'
    );
  }
  return supabase;
}
