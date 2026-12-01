import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const FALLBACK_SUPABASE_URL = 'https://jrmnrwuzsvngusfztskh.supabase.co';
const SUPABASE_PROXY_PATH = '/supabase-proxy';

export const SUPABASE_NETWORK_ERROR_MESSAGE =
  'Unable to reach Supabase server. Check your internet/VPN connection or verify VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in AI Studio Secrets.';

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

function resolveSupabaseUrl(rawValue: unknown): string {
  const directUrl = resolveDirectSupabaseUrl(rawValue);
  if (shouldUseDeployedProxy()) {
    const origin = window.location.origin.replace(/\/+$/, '');
    return `${origin}${SUPABASE_PROXY_PATH}`;
  }
  return directUrl;
}

function resolveSupabaseAnonKey(rawValue: unknown): string {
  if (typeof rawValue !== 'string') return '';
  return rawValue.trim().replace(/^["']|["']$/g, '').trim();
}

export const supabaseUrl = resolveSupabaseUrl(import.meta.env.VITE_SUPABASE_URL);
const supabaseAnonKey = resolveSupabaseAnonKey(import.meta.env.VITE_SUPABASE_ANON_KEY);

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

export function isFetchNetworkError(err: unknown): boolean {
  if (err instanceof TypeError) {
    return /failed to fetch|fetch|network/i.test(err.message);
  }
  if (err && typeof err === 'object') {
    const message =
      'message' in err && typeof (err as { message?: unknown }).message === 'string'
        ? (err as { message: string }).message
        : '';
    const name =
      'name' in err && typeof (err as { name?: unknown }).name === 'string'
        ? (err as { name: string }).name
        : '';
    if (
      /failed to fetch|networkerror|network request failed|load failed|authretryablefetcherror/i.test(
        `${name} ${message}`
      )
    ) {
      return true;
    }
  }
  return false;
}

export function formatSupabaseAuthError(err: unknown, fallbackMessage: string): string {
  if (isFetchNetworkError(err)) {
    return SUPABASE_NETWORK_ERROR_MESSAGE;
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  if (
    err &&
    typeof err === 'object' &&
    'message' in err &&
    typeof (err as { message?: unknown }).message === 'string' &&
    (err as { message: string }).message.trim()
  ) {
    return (err as { message: string }).message;
  }
  return fallbackMessage;
}

export function getSupabaseClient(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured. Verify VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in AI Studio Secrets.'
    );
  }
  return supabase;
}
