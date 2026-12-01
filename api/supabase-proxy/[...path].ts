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

function buildCorsHeaders(request: Request): Headers {
  const headers = new Headers();
  const origin = request.headers.get('origin');
  headers.set('Access-Control-Allow-Origin', origin || '*');
  headers.set('Vary', 'Origin');
  headers.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, HEAD, OPTIONS');
  headers.set(
    'Access-Control-Allow-Headers',
    'apikey, Authorization, Content-Type, Prefer, Accept, Accept-Profile, Content-Profile, x-client-info, x-supabase-api-version, x-upsert, Range'
  );
  headers.set('Access-Control-Expose-Headers', 'Content-Range, Content-Type, Location');
  return headers;
}

function buildTargetUrl(request: Request): URL {
  const incomingUrl = new URL(request.url);
  const rawPath = incomingUrl.pathname.replace(/^\/(?:api\/)?supabase-proxy\/?/, '');
  const sanitizedSegments = rawPath
    .split('/')
    .filter((segment) => segment.length > 0 && segment !== '.' && segment !== '..');

  const targetUrl = new URL(`/${sanitizedSegments.join('/')}`, UPSTREAM_ORIGIN);

  incomingUrl.searchParams.forEach((value, key) => {
    if (key === '...path' || key === 'path' && rawPath.length > 0 && value === rawPath) {
      return;
    }
    targetUrl.searchParams.append(key, value);
  });

  // Strict origin lock to prevent SSRF
  if (targetUrl.origin !== UPSTREAM_ORIGIN) {
    throw new Error('Blocked invalid proxy target origin.');
  }

  return targetUrl;
}

async function handleProxy(request: Request): Promise<Response> {
  const corsHeaders = buildCorsHeaders(request);

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: corsHeaders,
    });
  }

  let targetUrl: URL;
  try {
    targetUrl = buildTargetUrl(request);
  } catch (err) {
    corsHeaders.set('Content-Type', 'application/json');
    return new Response(
      JSON.stringify({
        error: 'Bad Request',
        message: err instanceof Error ? err.message : 'Invalid proxy request path.',
      }),
      { status: 400, headers: corsHeaders }
    );
  }

  const upstreamHeaders = new Headers();
  upstreamHeaders.set('Host', UPSTREAM_HOST);

  for (const headerName of ALLOWED_REQUEST_HEADERS) {
    const value = request.headers.get(headerName);
    if (value !== null && value.trim() !== '') {
      upstreamHeaders.set(headerName, value);
    }
  }

  const hasBody = !['GET', 'HEAD', 'OPTIONS'].includes(request.method.toUpperCase());
  const bodyBuffer = hasBody ? await request.arrayBuffer() : undefined;

  try {
    const upstreamResponse = await fetch(targetUrl.toString(), {
      method: request.method,
      headers: upstreamHeaders,
      body: bodyBuffer && bodyBuffer.byteLength > 0 ? bodyBuffer : undefined,
      redirect: 'manual',
    });

    const responseHeaders = buildCorsHeaders(request);
    upstreamResponse.headers.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (!STRIPPED_RESPONSE_HEADERS.has(lower) && !lower.startsWith('access-control-')) {
        responseHeaders.append(key, value);
      }
    });

    const status = upstreamResponse.status;
    if (status === 204 || status === 304 || request.method === 'HEAD') {
      return new Response(null, {
        status,
        headers: responseHeaders,
      });
    }

    const responseBody = await upstreamResponse.arrayBuffer();
    return new Response(responseBody, {
      status,
      headers: responseHeaders,
    });
  } catch (err) {
    corsHeaders.set('Content-Type', 'application/json');
    return new Response(
      JSON.stringify({
        error: 'Upstream Proxy Error',
        message:
          err instanceof Error ? err.message : 'Failed to reach upstream Supabase service.',
      }),
      { status: 502, headers: corsHeaders }
    );
  }
}

export async function GET(request: Request): Promise<Response> {
  return handleProxy(request);
}

export async function POST(request: Request): Promise<Response> {
  return handleProxy(request);
}

export async function PATCH(request: Request): Promise<Response> {
  return handleProxy(request);
}

export async function PUT(request: Request): Promise<Response> {
  return handleProxy(request);
}

export async function DELETE(request: Request): Promise<Response> {
  return handleProxy(request);
}

export async function OPTIONS(request: Request): Promise<Response> {
  return handleProxy(request);
}

export async function HEAD(request: Request): Promise<Response> {
  return handleProxy(request);
}
