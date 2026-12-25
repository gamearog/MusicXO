import { Innertube, ClientType } from 'youtubei.js';
import { registerProxiedStream } from './streamProxy';

export interface ResolveStreamOptions {
  skipCache?: boolean;
  forceProxy?: boolean;
}

const CHROME_STREAM_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36';

let innertubeInstance: Innertube | null = null;
let innertubeClientType: ClientType | null = null;
let innertubeInitPromise: Promise<Innertube> | null = null;

const streamCache = new Map<string, { stream: any; timestamp: number }>();
const CACHE_TTL_MS = 45 * 60 * 1000; // 45 minutes

function isStreamUrlExpired(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return false;
    const expireStr = u.searchParams.get('expire');
    if (!expireStr) return false;
    const expireSec = parseInt(expireStr, 10);
    if (!Number.isFinite(expireSec)) return false;
    return Date.now() / 1000 >= expireSec - 90;
  } catch {
    return false;
  }
}

function isPlayableAdaptiveAudioFormat(f: any): boolean {
  if (!f || !f.has_audio) return false;
  if (Array.isArray(f.drm_families) && f.drm_families.length > 0) return false;
  const mime = String(f.mime_type || '').toLowerCase();
  if (!mime.startsWith('audio/')) return false;
  // Exclude surround/spatial codecs unsupported by Electron's Chromium pipeline
  if (/(ec-3|ac-3|eac3|ac3|iamf|dtsc|dtse)/i.test(mime)) return false;
  return true;
}

async function getInnertube(clientType = ClientType.VISIONOS): Promise<Innertube> {
  if (innertubeInstance && innertubeClientType === clientType) return innertubeInstance;
  if (innertubeInitPromise && innertubeClientType === clientType) return innertubeInitPromise;

  innertubeClientType = clientType;
  innertubeInitPromise = (async () => {
    try {
      console.log(`[InnertubeMain] Initializing Innertube with client ${clientType}...`);
      const yt = await Innertube.create({
        client_type: clientType,
        cache: null
      });
      innertubeInstance = yt;
      innertubeClientType = clientType;
      return yt;
    } finally {
      innertubeInitPromise = null;
    }
  })();

  return innertubeInitPromise;
}

async function probeRange(
  url: string,
  rangeHeader: string
): Promise<{ ok: boolean; status: number; totalLength?: number }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Range: rangeHeader,
        'User-Agent': CHROME_STREAM_UA,
      },
    });
    const ctype = (res.headers.get('content-type') || '').toLowerCase();
    const crange = res.headers.get('content-range') || '';
    const match = crange.match(/\/(\d+)$/);
    const totalLength = match ? parseInt(match[1], 10) : undefined;
    const ok = (res.status === 206 || res.status === 200) && !ctype.startsWith('text/');
    await res.body?.cancel().catch(() => {});
    return { ok, status: res.status, totalLength };
  } catch {
    return { ok: false, status: 0 };
  } finally {
    clearTimeout(timeout);
  }
}

// Background prewarm on module load
getInnertube().catch(e => console.warn('[InnertubeMain] Prewarm warning:', e));

export async function resolveStreamMain(
  videoId: string,
  forceOpus = false,
  options?: ResolveStreamOptions
) {
  const forceProxy = Boolean(options?.forceProxy);
  const skipCache = Boolean(options?.skipCache);

  if (skipCache) {
    for (const k of [`${videoId}_true_false`, `${videoId}_false_false`, `${videoId}_true_true`, `${videoId}_false_true`]) {
      streamCache.delete(k);
    }
    innertubeInstance = null;
    innertubeClientType = null;
  }

  const cacheKey = `${videoId}_${forceOpus}_${forceProxy}`;
  if (!skipCache) {
    const cached = streamCache.get(cacheKey);
    if (cached && (Date.now() - cached.timestamp < CACHE_TTL_MS) && !isStreamUrlExpired(cached.stream?.url)) {
      return cached.stream;
    }
    if (cached) {
      streamCache.delete(cacheKey);
    }
  }

  const clientTypes = [ClientType.VISIONOS, ClientType.ANDROID_VR, ClientType.IOS];

  for (const clientType of clientTypes) {
    try {
      const yt = await getInnertube(clientType);

      console.log(`[InnertubeMain] Fetching stream for ${videoId} using client ${clientType}...`);
      const info = await yt.getBasicInfo(videoId);
      const playability = info.playability_status?.status;
      if (playability && playability !== 'OK') {
        throw new Error(`Unplayable status (${playability}): ${info.playability_status?.reason || 'No reason provided'}`);
      }

      const rawAudioFormats = info.streaming_data?.adaptive_formats?.filter((f: any) => f.has_audio) || [];
      const adaptiveFormats = rawAudioFormats.filter(isPlayableAdaptiveAudioFormat);
      const candidatePool = adaptiveFormats.length > 0 ? adaptiveFormats : rawAudioFormats;

      let chosen: any = null;
      if (forceOpus) {
        chosen = candidatePool.find((f: any) => f.itag === 251) ||
                 candidatePool.find((f: any) => f.mime_type?.includes('webm') || f.mime_type?.includes('opus'));
      }
      if (!chosen) {
        // High fidelity AAC (itag 140, 130kbps @ 44.1kHz) or best Chromium-playable format
        chosen = candidatePool.find((f: any) => f.itag === 140) ||
                 candidatePool.find((f: any) => f.mime_type?.includes('mp4a')) ||
                 candidatePool.slice().sort((a: any, b: any) => (b.bitrate || 0) - (a.bitrate || 0))[0] ||
                 info.chooseFormat({ type: 'audio', quality: 'best' });
      }

      if (!chosen) {
        throw new Error('No playable audio format found in streaming data');
      }

      const rawUrl = await chosen.decipher(yt.session.player);
      if (!rawUrl) {
        throw new Error('Decipher returned empty URL');
      }

      const mimeType = chosen.mime_type || (forceOpus ? 'audio/webm' : 'audio/mp4');
      const declaredLen = chosen.content_length ? Number(chosen.content_length) : undefined;
      let finalUrl = rawUrl;
      let proxied = false;

      if (clientType === ClientType.VISIONOS && !forceProxy) {
        const directProbe = await probeRange(rawUrl, 'bytes=0-');
        if (!directProbe.ok) {
          const boundedProbe = await probeRange(rawUrl, 'bytes=0-1023');
          if (!boundedProbe.ok) {
            throw new Error(`VISIONOS stream probe failed (${directProbe.status}/${boundedProbe.status})`);
          }
          finalUrl = await registerProxiedStream(
            rawUrl,
            mimeType,
            CHROME_STREAM_UA,
            declaredLen || boundedProbe.totalLength
          );
          proxied = true;
        }
      } else {
        const boundedProbe = await probeRange(rawUrl, 'bytes=0-1023');
        if (!boundedProbe.ok) {
          throw new Error(`${clientType} bounded probe failed (${boundedProbe.status})`);
        }
        finalUrl = await registerProxiedStream(
          rawUrl,
          mimeType,
          CHROME_STREAM_UA,
          declaredLen || boundedProbe.totalLength
        );
        proxied = true;
      }

      const result = {
        url: finalUrl,
        mimeType,
        bitrate: chosen.bitrate || (chosen.itag === 251 ? 148000 : 130000),
        itag: chosen.itag || (forceOpus ? 251 : 140),
        duration: info.basic_info.duration || 0,
        loudnessDb: chosen.loudness_db ?? null,
        proxied,
        client: String(clientType),
      };

      streamCache.set(cacheKey, { stream: result, timestamp: Date.now() });
      console.log(`[InnertubeMain] Resolved stream for ${videoId}: client=${clientType}, itag=${result.itag}, proxied=${proxied}, duration=${result.duration}s`);
      return result;
    } catch (err: any) {
      console.warn(`[InnertubeMain] Client ${clientType} resolution failed for ${videoId}:`, err?.message || err);
      innertubeInstance = null;
      innertubeClientType = null;
    }
  }

  throw new Error(`Unable to resolve stream in main process for videoId: ${videoId}`);
}
