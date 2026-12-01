const DEFAULT_SUPABASE_URL = 'https://rfgitexvfmctdayeuzyo.supabase.co';

function resolveUpstreamOrigin(): string {
  const envUrl =
    (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
      ?.VITE_SUPABASE_URL || '';
  const raw = (envUrl || DEFAULT_SUPABASE_URL)
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim()
    .replace(/\/+$/, '');

  try {
    const parsed = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
    if (parsed.protocol === 'https:' && parsed.hostname.endsWith('.supabase.co')) {
      return parsed.origin;
    }
  } catch {
    // Fall back to default active Supabase project URL
  }
  return DEFAULT_SUPABASE_URL;
}

const UPSTREAM_ORIGIN = resolveUpstreamOrigin();

const ALLOWED_REQUEST_HEADERS: Array<[string, string]> = [
  ['apikey', 'apikey'],
  ['authorization', 'Authorization'],
  ['content-type', 'Content-Type'],
  ['prefer', 'Prefer'],
  ['accept', 'Accept'],
  ['accept-profile', 'Accept-Profile'],
  ['content-profile', 'Content-Profile'],
  ['x-client-info', 'x-client-info'],
  ['x-supabase-api-version', 'x-supabase-api-version'],
  ['x-upsert', 'x-upsert'],
  ['cache-control', 'Cache-Control'],
  ['range', 'Range'],
  ['if-none-match', 'If-None-Match'],
  ['if-modified-since', 'If-Modified-Since'],
];

const STRIPPED_RESPONSE_HEADERS = new Set([
  'content-encoding',
  'content-length',
  'transfer-encoding',
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailers',
  'upgrade',
]);

// Disable Vercel's automatic body parser so both JSON and binary uploads pass through cleanly
export const config = {
  api: {
    bodyParser: false,
  },
};

interface NodeBufferStatic {
  isBuffer?: (value: unknown) => boolean;
  from: (input: ArrayBuffer | Uint8Array | string) => Uint8Array;
  concat: (list: Uint8Array[]) => Uint8Array;
}

function getNodeBuffer(): NodeBufferStatic | undefined {
  return (globalThis as { Buffer?: NodeBufferStatic }).Buffer;
}

function isBinaryBuffer(value: unknown): value is Uint8Array {
  if (value instanceof Uint8Array) return true;
  const NodeBuffer = getNodeBuffer();
  return Boolean(NodeBuffer?.isBuffer?.(value));
}

function toBuffer(arrayBuffer: ArrayBuffer): Uint8Array {
  const NodeBuffer = getNodeBuffer();
  return NodeBuffer ? NodeBuffer.from(arrayBuffer) : new Uint8Array(arrayBuffer);
}

function concatChunks(chunks: Uint8Array[]): Uint8Array {
  const NodeBuffer = getNodeBuffer();
  if (NodeBuffer?.concat) {
    return NodeBuffer.concat(chunks);
  }
  const total = chunks.reduce((sum, c) => sum + c.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

async function readRequestBody(req: any): Promise<BodyInit | undefined> {
  const method = String(req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return undefined;
  }

  // 1. If body is already provided as string or Buffer/Uint8Array, pass as-is
  if (typeof req.body === 'string') {
    return req.body.length > 0 ? req.body : undefined;
  }
  if (isBinaryBuffer(req.body)) {
    return req.body.byteLength > 0 ? (req.body as unknown as BodyInit) : undefined;
  }

  // 2. If body was pre-parsed as a plain JS object, serialize with JSON.stringify
  if (req.body !== undefined && req.body !== null && typeof req.body === 'object') {
    return JSON.stringify(req.body);
  }

  // 3. Otherwise read raw stream chunks into a Buffer
  if (!req.readableEnded && typeof req[Symbol.asyncIterator] === 'function') {
    const chunks: Uint8Array[] = [];
    for await (const chunk of req) {
      if (typeof chunk === 'string') {
        chunks.push(new TextEncoder().encode(chunk));
      } else if (isBinaryBuffer(chunk)) {
        chunks.push(chunk);
      }
    }
    if (chunks.length > 0) {
      return concatChunks(chunks) as unknown as BodyInit;
    }
  }

  return undefined;
}

function setCorsHeaders(req: any, res: any): void {
  const origin = typeof req.headers?.origin === 'string' ? req.headers.origin : '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, HEAD, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'apikey, Authorization, Content-Type, Prefer, Accept, Accept-Profile, Content-Profile, x-client-info, x-supabase-api-version, x-upsert, Range'
  );
  res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Type, Location');
}

function buildTargetUrl(req: any): URL {
  const rawUrl = typeof req.url === 'string' ? req.url : '/api/supabase-proxy';
  const parsedIncoming = new URL(rawUrl, 'http://localhost');

  let rawSubPath = '';
  const queryPath = req.query?.path;
  if (Array.isArray(queryPath) && queryPath.length > 0) {
    rawSubPath = queryPath.join('/');
  } else if (typeof queryPath === 'string' && queryPath.trim()) {
    rawSubPath = queryPath;
  } else {
    rawSubPath = parsedIncoming.pathname.replace(/^\/api\/supabase-proxy\/?/, '');
  }

  const sanitizedSegments = rawSubPath
    .split('/')
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0 && segment !== '.' && segment !== '..');

  const targetUrl = new URL(`/${sanitizedSegments.join('/')}`, `${UPSTREAM_ORIGIN}/`);

  // Preserve all query parameters except the synthetic `path` rewrite param
  parsedIncoming.searchParams.forEach((value, key) => {
    if (key === 'path') return;
    targetUrl.searchParams.append(key, value);
  });

  // Strict origin lock to prevent SSRF
  if (targetUrl.origin !== UPSTREAM_ORIGIN) {
    throw new Error('Blocked invalid upstream proxy origin.');
  }

  return targetUrl;
}

export default async function handler(req: any, res: any) {
  setCorsHeaders(req, res);

  const method = String(req.method || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    return res.status(204).end();
  }

  let targetUrl: URL;
  try {
    targetUrl = buildTargetUrl(req);
  } catch (err: any) {
    return res.status(400).json({
      message: err?.message || 'Invalid proxy path.',
      code: 'INVALID_PROXY_PATH',
    });
  }

  // Construct clean outgoing headers — explicitly excluding host, connection, content-length, accept-encoding
  const outgoingHeaders: Record<string, string> = {};
  const incomingHeaders = (req.headers ?? {}) as Record<string, string | string[] | undefined>;

  for (const [incomingKey, outgoingKey] of ALLOWED_REQUEST_HEADERS) {
    const rawVal = incomingHeaders[incomingKey];
    const headerVal = Array.isArray(rawVal) ? rawVal.join(', ') : rawVal;
    if (typeof headerVal === 'string' && headerVal.trim() !== '') {
      outgoingHeaders[outgoingKey] = headerVal;
    }
  }

  try {
    const body = await readRequestBody(req);

    // Ensure Content-Type is set if we serialized a JSON object body without a Content-Type header
    if (typeof body === 'string' && !outgoingHeaders['Content-Type']) {
      outgoingHeaders['Content-Type'] = 'application/json';
    }

    const upstreamResponse = await fetch(targetUrl.toString(), {
      method,
      headers: outgoingHeaders,
      body,
      redirect: 'manual',
    });

    upstreamResponse.headers.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (!STRIPPED_RESPONSE_HEADERS.has(lower) && !lower.startsWith('access-control-')) {
        res.setHeader(key, value);
      }
    });

    const contentType = upstreamResponse.headers.get('content-type');
    if (contentType) {
      res.setHeader('Content-Type', contentType);
    }

    if (upstreamResponse.status === 204 || upstreamResponse.status === 304 || method === 'HEAD') {
      return res.status(upstreamResponse.status).end();
    }

    const arrayBuffer = await upstreamResponse.arrayBuffer();
    return res.status(upstreamResponse.status).send(toBuffer(arrayBuffer));
  } catch (err: any) {
    return res.status(502).json({
      message: err?.cause?.message || err?.message || 'Upstream fetch failed',
      code: err?.cause?.code || 'PROXY_ERROR',
    });
  }
}
