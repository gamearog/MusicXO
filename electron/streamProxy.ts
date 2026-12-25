import http from 'http';
import crypto from 'crypto';

interface RegisteredStream {
  url: string;
  mimeType: string;
  userAgent: string;
  totalLength?: number;
  createdAt: number;
}

const MAX_REGISTERED_STREAMS = 60;
const CHUNK_SIZE_BYTES = 1024 * 1024; // 1 MB bounded range for upstream compatibility
const PROXY_TOKEN = crypto.randomBytes(16).toString('hex');
const registeredStreams = new Map<string, RegisteredStream>();

let server: http.Server | null = null;
let serverPort: number | null = null;
let startPromise: Promise<number> | null = null;

function isAllowedUpstreamUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    return u.protocol === 'https:' && (u.hostname.endsWith('.googlevideo.com') || u.hostname === 'googlevideo.com');
  } catch {
    return false;
  }
}

function parseContentRangeTotal(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined;
  const match = headerValue.match(/\/(\d+)$/);
  if (!match) return undefined;
  const n = parseInt(match[1], 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function parseClientRange(rangeHeader: string | undefined, totalLength?: number): { start: number; end?: number } {
  if (!rangeHeader) return { start: 0 };
  const match = rangeHeader.match(/bytes=(\d+)-(\d*)/i);
  if (!match) return { start: 0 };
  const start = parseInt(match[1], 10);
  const rawEnd = match[2] ? parseInt(match[2], 10) : undefined;
  if (!Number.isFinite(start) || start < 0) return { start: 0 };
  if (rawEnd !== undefined && Number.isFinite(rawEnd) && rawEnd >= start) {
    return {
      start,
      end: totalLength !== undefined ? Math.min(rawEnd, totalLength - 1) : rawEnd,
    };
  }
  return { start };
}

async function handleProxyRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405);
    res.end('Method Not Allowed');
    return;
  }

  const parsed = new URL(req.url || '/', 'http://127.0.0.1');
  if (parsed.pathname !== '/stream' || parsed.searchParams.get('token') !== PROXY_TOKEN) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  const streamId = parsed.searchParams.get('id') || '';
  const entry = registeredStreams.get(streamId);
  if (!entry || !isAllowedUpstreamUrl(entry.url)) {
    res.writeHead(404);
    res.end('Stream Not Found');
    return;
  }

  const { start, end: requestedEnd } = parseClientRange(req.headers.range, entry.totalLength);
  // Bounded range bypasses YouTube's open-ended `bytes=0-` 403 block on mobile/VR clients
  let targetEnd = requestedEnd !== undefined
    ? Math.min(requestedEnd, start + CHUNK_SIZE_BYTES - 1)
    : start + CHUNK_SIZE_BYTES - 1;
  if (entry.totalLength !== undefined) {
    if (start >= entry.totalLength) {
      res.writeHead(416, { 'Content-Range': `bytes */${entry.totalLength}` });
      res.end();
      return;
    }
    targetEnd = Math.min(targetEnd, entry.totalLength - 1);
  }

  const controller = new AbortController();
  const cleanup = () => controller.abort();
  req.on('close', cleanup);
  res.on('close', cleanup);

  try {
    const upstream = await fetch(entry.url, {
      method: req.method,
      signal: controller.signal,
      headers: {
        Range: `bytes=${start}-${targetEnd}`,
        'User-Agent': entry.userAgent,
      },
    });

    if (!upstream.ok && upstream.status !== 206) {
      console.warn(`[StreamProxy] Upstream rejected range bytes=${start}-${targetEnd} with HTTP ${upstream.status}`);
      res.writeHead(upstream.status);
      res.end();
      return;
    }

    const total = entry.totalLength ?? parseContentRangeTotal(upstream.headers.get('content-range'));
    if (total && !entry.totalLength) {
      entry.totalLength = total;
    }

    const contentRange = upstream.headers.get('content-range') ||
      (total ? `bytes ${start}-${targetEnd}/${total}` : undefined);
    const contentLength = upstream.headers.get('content-length');
    const contentType = upstream.headers.get('content-type') || entry.mimeType || 'audio/mp4';

    const headers: http.OutgoingHttpHeaders = {
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store',
    };
    if (contentRange) headers['Content-Range'] = contentRange;
    if (contentLength) headers['Content-Length'] = contentLength;

    res.writeHead(upstream.status === 206 || contentRange ? 206 : 200, headers);

    if (req.method === 'HEAD' || !upstream.body) {
      res.end();
      return;
    }

    const reader = upstream.body.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (res.writableEnded || res.destroyed) break;
        const ok = res.write(Buffer.from(value));
        if (!ok) {
          await new Promise<void>((resolve) => {
            const finish = () => {
              res.off('drain', finish);
              res.off('close', finish);
              res.off('error', finish);
              resolve();
            };
            res.once('drain', finish);
            res.once('close', finish);
            res.once('error', finish);
          });
        }
      }
      if (!res.writableEnded) res.end();
    } finally {
      reader.cancel().catch(() => {});
      reader.releaseLock();
    }
  } catch (err: any) {
    if (err?.name !== 'AbortError' && !res.headersSent) {
      res.writeHead(502);
    }
    if (!res.writableEnded) res.end();
  }
}

/**
 * Ensures the local loopback HTTP range proxy is listening on 127.0.0.1.
 */
export async function ensureStreamProxyServer(): Promise<number> {
  if (serverPort !== null) return serverPort;
  if (startPromise) return startPromise;

  startPromise = new Promise<number>((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      handleProxyRequest(req, res).catch(() => {
        if (!res.writableEnded) res.end();
      });
    });

    srv.on('error', (err) => {
      startPromise = null;
      reject(err);
    });

    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        startPromise = null;
        reject(new Error('Failed to bind local stream proxy port'));
        return;
      }
      server = srv;
      serverPort = addr.port;
      resolve(addr.port);
    });
  });

  return startPromise;
}

/**
 * Registers an upstream GoogleVideo URL under an opaque ID and returns its loopback range proxy URL.
 */
export async function registerProxiedStream(
  url: string,
  mimeType: string,
  userAgent: string,
  totalLength?: number
): Promise<string> {
  if (!isAllowedUpstreamUrl(url)) {
    throw new Error('Blocked non-GoogleVideo stream URL');
  }

  const port = await ensureStreamProxyServer();
  const id = crypto.randomBytes(12).toString('hex');

  if (registeredStreams.size >= MAX_REGISTERED_STREAMS) {
    const oldestKey = registeredStreams.keys().next().value;
    if (oldestKey) registeredStreams.delete(oldestKey);
  }

  registeredStreams.set(id, {
    url,
    mimeType,
    userAgent,
    totalLength,
    createdAt: Date.now(),
  });

  return `http://127.0.0.1:${port}/stream?id=${id}&token=${PROXY_TOKEN}`;
}

export function stopStreamProxyServer(): void {
  if (server) {
    try { server.close(); } catch {}
    server = null;
    serverPort = null;
    startPromise = null;
  }
  registeredStreams.clear();
}
