const UPSTREAM_HOST = 'jrmnrwuzsvngusfztskh.supabase.co';
const UPSTREAM_ORIGIN = `https://${UPSTREAM_HOST}`;

const ALLOWED_REQUEST_HEADERS = [
  'apikey',
  'authorization',
  'content-type',
  'prefer',
  'accept',
  'accept-profile',
  'content-profile',
  'x-client-info',
  'x-supabase-api-version',
  'x-upsert',
  'cache-control',
  'range',
  'if-none-match',
  'if-modified-since',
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

// Disable Vercel's automatic JSON body parser so both JSON and binary uploads (up to 50MB) pass through intact
export const config = {
  api: {
    bodyParser: false,
  },
};

function toNodeBuffer(arrayBuffer: ArrayBuffer): unknown {
  const globalWithBuffer = globalThis as {
    Buffer?: { from: (input: ArrayBuffer | Uint8Array) => unknown };
  };
  return globalWithBuffer.Buffer
    ? globalWithBuffer.Buffer.from(arrayBuffer)
    : new Uint8Array(arrayBuffer);
}

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  const totalLength = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const merged = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

async function readRequestBody(req: any): Promise<Uint8Array | string | undefined> {
  const method = String(req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return undefined;
  }

  // If body was already parsed by a runtime middleware
  if (req.body !== undefined && req.body !== null && req.readableEnded) {
    if (typeof req.body === 'string') return req.body;
    if (req.body instanceof Uint8Array) return req.body;
    return JSON.stringify(req.body);
  }

  // Stream raw request bytes (supports JSON, form-data, and binary storage uploads)
  if (typeof req[Symbol.asyncIterator] === 'function') {
    const chunks: Uint8Array[] = [];
    for await (const chunk of req) {
      if (typeof chunk === 'string') {
        chunks.push(new TextEncoder().encode(chunk));
      } else if (chunk instanceof Uint8Array) {
        chunks.push(chunk);
      }
    }
    if (chunks.length > 0) {
      return concatUint8Arrays(chunks);
    }
  }

  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') return req.body;
    if (req.body instanceof Uint8Array) return req.body;
    return JSON.stringify(req.body);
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
  const parsedIncoming = new URL(req.url || '/api/supabase-proxy', 'http://localhost');

  let rawSubPath = '';
  const queryPath = req.query?.path;
  if (Array.isArray(queryPath) && queryPath.length > 0) {
    rawSubPath = queryPath.join('/');
  } else if (typeof queryPath === 'string' && queryPath.trim()) {
    rawSubPath = queryPath;
  } else {
    rawSubPath = parsedIncoming.pathname.replace(/^\/(?:api\/)?supabase-proxy\/?/, '');
  }

  const sanitizedSegments = rawSubPath
    .split('/')
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0 && segment !== '.' && segment !== '..');

  const targetUrl = new URL(`/${sanitizedSegments.join('/')}`, UPSTREAM_ORIGIN);

  // Preserve all remaining query parameters (select, username, eq filters, etc.)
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

  if (String(req.method || '').toUpperCase() === 'OPTIONS') {
    return res.status(204).end();
  }

  let targetUrl: URL;
  try {
    targetUrl = buildTargetUrl(req);
  } catch (err) {
    return res.status(400).json({
      error: 'Bad Request',
      message: err instanceof Error ? err.message : 'Invalid proxy path.',
    });
  }

  const upstreamHeaders = new Headers();
  upstreamHeaders.set('Host', UPSTREAM_HOST);

  const incomingHeaders = (req.headers ?? {}) as Record<string, string | string[] | undefined>;
  for (const headerName of ALLOWED_REQUEST_HEADERS) {
    const rawVal = incomingHeaders[headerName];
    const headerVal = Array.isArray(rawVal) ? rawVal.join(', ') : rawVal;
    if (typeof headerVal === 'string' && headerVal.trim() !== '') {
      upstreamHeaders.set(headerName, headerVal);
    }
  }

  try {
    const body = await readRequestBody(req);
    const method = String(req.method || 'GET').toUpperCase();

    const upstreamResponse = await fetch(targetUrl.toString(), {
      method,
      headers: upstreamHeaders,
      body: body as BodyInit | undefined,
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
    const buffer = toNodeBuffer(arrayBuffer);
    return res.status(upstreamResponse.status).send(buffer);
  } catch (err) {
    return res.status(502).json({
      error: 'Upstream Proxy Error',
      message: err instanceof Error ? err.message : 'Failed to reach upstream Supabase server.',
    });
  }
}
