import { Track, Album, StreamData, HomeSection, SearchResults, PlaylistItem } from '../types/music';
import { getHighResThumbnail } from '../utils/thumbnail';
import { cleanArtistList, cleanSubtitle } from '../utils/artist';

const YT_API_URL = 'https://music.youtube.com/youtubei/v1';

let cachedVisitorData: string | null = null;

export async function getVisitorData(): Promise<string | null> {
  if (cachedVisitorData) return cachedVisitorData;
  try {
    const res = await fetch('https://music.youtube.com/sw.js_data');
    const text = await res.text();
    const match = text.match(/Cg[ts][a-zA-Z0-9_\-]+/);
    if (match) {
      cachedVisitorData = match[0];
      return cachedVisitorData;
    }
  } catch (e) {
    console.warn('Could not fetch visitorData:', e);
  }
  return null;
}

function buildHeaders(clientId = '67', clientVersion = '1.20260213.01.00', userAgent?: string, visitorData?: string | null) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Goog-Api-Format-Version': '1',
    'X-YouTube-Client-Name': clientId,
    'X-YouTube-Client-Version': clientVersion,
    'X-Origin': 'https://music.youtube.com',
    'Referer': 'https://music.youtube.com/',
    'User-Agent': userAgent || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0'
  };
  if (visitorData) {
    headers['X-Goog-Visitor-Id'] = visitorData;
  }
  return headers;
}

const rendererStreamCache = new Map<string, { stream: StreamData; cachedAt: number }>();
const RENDERER_CACHE_TTL_MS = 40 * 60 * 1000;

function isRendererStreamExpired(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return false;
    const exp = parseInt(u.searchParams.get('expire') || '', 10);
    if (Number.isFinite(exp) && Date.now() / 1000 >= exp - 90) return true;
    return false;
  } catch {
    return false;
  }
}

export function invalidateStreamCache(videoId: string): void {
  rendererStreamCache.delete(`${videoId}_true_false`);
  rendererStreamCache.delete(`${videoId}_false_false`);
  rendererStreamCache.delete(`${videoId}_true_true`);
  rendererStreamCache.delete(`${videoId}_false_true`);
}

/**
 * Resolves the highest quality playable audio stream with bounded in-memory cache.
 * Prioritizes Opus (itag 251, ~160kbps, 48kHz) or AAC (itag 140, ~130kbps).
 */
export async function resolveStream(
  videoId: string,
  forceOpus = false,
  options?: { skipCache?: boolean; forceProxy?: boolean }
): Promise<StreamData> {
  const cacheKey = `${videoId}_${forceOpus}_${Boolean(options?.forceProxy)}`;
  if (!options?.skipCache) {
    const cached = rendererStreamCache.get(cacheKey);
    if (cached && (Date.now() - cached.cachedAt < RENDERER_CACHE_TTL_MS) && !isRendererStreamExpired(cached.stream.url)) {
      return cached.stream;
    }
    if (cached) {
      rendererStreamCache.delete(cacheKey);
    }
  }

  // If running in Electron, use the Node.js native stream resolver in Main Process
  if (typeof window !== 'undefined' && (window as any).electronAPI?.resolveStream) {
    try {
      const data = await (window as any).electronAPI.resolveStream(videoId, forceOpus, options);
      if (data && data.url) {
        rendererStreamCache.set(cacheKey, { stream: data, cachedAt: Date.now() });
        return data;
      }
    } catch (ipcErr) {
      console.warn('IPC stream resolution failed, trying fallback:', ipcErr);
    }
  }

  const visitorData = await getVisitorData();

  const clients = [
    {
      name: 'VISIONOS',
      version: '0.1',
      id: '101',
      ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
      osName: 'visionOS',
      osVersion: '1.3.21O771',
      deviceMake: 'Apple',
      deviceModel: 'RealityDevice14,1'
    },
    {
      name: 'ANDROID_VR',
      version: '1.65.10',
      id: '28',
      ua: 'com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
      osName: 'Android',
      osVersion: '12L',
      deviceMake: 'Oculus',
      deviceModel: 'Quest 3',
      androidSdkVersion: '32'
    }
  ];

  for (const client of clients) {
    try {
      const headers = buildHeaders(client.id, client.version, client.ua, visitorData);
      const res = await fetch(`${YT_API_URL}/player?prettyPrint=false`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          context: {
            client: {
              clientName: client.name,
              clientVersion: client.version,
              osName: client.osName,
              osVersion: client.osVersion,
              deviceMake: client.deviceMake,
              deviceModel: client.deviceModel,
              androidSdkVersion: client.androidSdkVersion,
              visitorData: visitorData,
              gl: 'US',
              hl: 'en'
            }
          },
          videoId: videoId
        })
      });

      if (!res.ok) continue;

      const data = await res.json();
      if (data?.playabilityStatus?.status !== 'OK') {
        continue;
      }

      const adaptive = data?.streamingData?.adaptiveFormats || [];
      const audioFormats = adaptive.filter((f: any) => {
        const mime = String(f.mimeType || '').toLowerCase();
        return mime.startsWith('audio/') && Boolean(f.url) && !/(ec-3|ac-3|eac3|ac3|iamf)/i.test(mime);
      });

      if (audioFormats.length === 0) continue;

      let chosen = null;
      if (forceOpus) {
        chosen = audioFormats.find((f: any) => f.itag === 251 || f.mimeType?.includes('audio/webm') || f.mimeType?.includes('opus'));
      } else {
        chosen = audioFormats.find((f: any) => f.itag === 140) ||
                 audioFormats.find((f: any) => f.mimeType?.includes('mp4') || f.mimeType?.includes('m4a') || f.mimeType?.includes('aac'));
      }
      if (!chosen) {
        chosen = audioFormats.sort((a: any, b: any) => (b.bitrate || 0) - (a.bitrate || 0))[0];
      }

      if (chosen && chosen.url) {
        const rawSeconds = data?.videoDetails?.lengthSeconds || data?.microformat?.playerMicroformatRenderer?.lengthSeconds;
        const streamDuration = rawSeconds ? parseInt(rawSeconds, 10) : (chosen.approxDurationMs ? Math.round(parseInt(chosen.approxDurationMs, 10) / 1000) : undefined);

        return {
          url: chosen.url,
          mimeType: chosen.mimeType,
          bitrate: chosen.bitrate || (chosen.itag === 251 ? 148000 : 130000),
          itag: chosen.itag || (forceOpus ? 251 : 140),
          duration: streamDuration && Number.isFinite(streamDuration) && streamDuration > 0 ? streamDuration : undefined
        };
      }
    } catch (err) {
      console.warn(`Fallback client ${client.name} failed:`, err);
    }
  }

  throw new Error('All stream formats were unplayable or rate limited');
}

/**
 * YouTube Music Search Suggestions
 */
export async function getSearchSuggestions(query: string): Promise<string[]> {
  if (!query.trim()) return [];
  try {
    const visitorData = await getVisitorData();
    const headers = buildHeaders('67', '1.20260213.01.00', undefined, visitorData);

    const res = await fetch(`${YT_API_URL}/music/get_search_suggestions?prettyPrint=false`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        context: {
          client: {
            clientName: 'WEB_REMIX',
            clientVersion: '1.20260213.01.00',
            gl: 'US',
            hl: 'en',
            visitorData
          }
        },
        input: query
      })
    });

    if (!res.ok) return [];

    const data = await res.json();
    const contents = data?.contents?.[0]?.searchSuggestionsSectionRenderer?.contents || [];
    const suggestions: string[] = [];

    for (const c of contents) {
      const runs = c?.searchSuggestionRenderer?.suggestion?.runs;
      if (runs) {
        suggestions.push(runs.map((r: any) => r.text).join(''));
      }
    }

    return suggestions;
  } catch (e) {
    console.warn('Failed to fetch search suggestions:', e);
    return [];
  }
}

/**
 * Full YouTube Music Search with Filters
 */
export async function searchTracks(query: string, filter?: 'songs' | 'videos' | 'albums' | 'artists' | 'playlists'): Promise<SearchResults> {
  const visitorData = await getVisitorData();
  const headers = buildHeaders('67', '1.20260213.01.00', undefined, visitorData);

  const filterParams: Record<string, string> = {
    songs: 'EgWKAQIIAWoMEAMQBBAJEA4QChAF',
    videos: 'EgWKAQIQAWoMEAMQBBAJEA4QChAF',
    albums: 'EgWKAQIBAWoMEAMQBBAJEA4QChAF',
    artists: 'EgWKAQIgAWoMEAMQBBAJEA4QChAF',
    playlists: 'EgWKAQIoAWoMEAMQBBAJEA4QChAF'
  };

  const body: any = {
    context: {
      client: {
        clientName: 'WEB_REMIX',
        clientVersion: '1.20260213.01.00',
        gl: 'US',
        hl: 'en',
        visitorData
      }
    },
    query
  };

  if (filter && filterParams[filter]) {
    body.params = filterParams[filter];
  }

  const res = await fetch(`${YT_API_URL}/search?prettyPrint=false`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body)
  });

  if (!res.ok) throw new Error(`Search failed: HTTP ${res.status}`);

  const data = await res.json();
  const tabs = data?.contents?.tabbedSearchResultsRenderer?.tabs;
  const sections = tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];

  const results: SearchResults = {
    songs: [],
    videos: [],
    albums: [],
    artists: [],
    playlists: []
  };

  for (const section of sections) {
    const renderers: any[] = [];
    if (section.musicShelfRenderer?.contents) {
      renderers.push(...section.musicShelfRenderer.contents.map((c: any) => c.musicResponsiveListItemRenderer).filter(Boolean));
    }
    if (section.itemSectionRenderer?.contents) {
      renderers.push(...section.itemSectionRenderer.contents.map((c: any) => c.musicResponsiveListItemRenderer).filter(Boolean));
    }

    // Top Result Card
    if (section.musicCardShelfRenderer) {
      const card = section.musicCardShelfRenderer;
      const title = card.title?.runs?.[0]?.text;
      const cardBrowseId = card.title?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId;
      const videoId = card.title?.runs?.[0]?.navigationEndpoint?.watchEndpoint?.videoId ||
                      card.buttons?.[0]?.buttonRenderer?.navigationEndpoint?.watchEndpoint?.videoId;
      const artistRuns = card.subtitle?.runs || [];
      const artists = cleanArtistList(
        artistRuns.map((r: any) => ({ name: r.text, id: r.navigationEndpoint?.browseEndpoint?.browseId }))
      );
      const thumb = card.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails?.slice(-1)[0]?.url;

      if (cardBrowseId?.startsWith('UC') && title) {
        if (!results.artists.some(a => a.id === cardBrowseId)) {
          results.artists.unshift({
            id: cardBrowseId,
            name: title,
            thumbnailUrl: getHighResThumbnail(thumb)
          });
        }
      } else if (videoId && title) {
        const isVideoEntity = filter === 'videos' || /(official\s+)?(music\s+)?video|mv\b|visualizer|\blyric\s*video|\blive\s*(performance|at|\b)/i.test(title);
        const topItem: Track = {
          id: videoId,
          title,
          artists: artists.length ? artists : [{ name: 'Unknown Artist' }],
          thumbnailUrl: getHighResThumbnail(thumb),
          isVideo: isVideoEntity
        };
        if (isVideoEntity) results.videos.push(topItem);
        else results.songs.push(topItem);
      }

      if (card.contents) {
        renderers.push(...card.contents.map((c: any) => c.musicResponsiveListItemRenderer).filter(Boolean));
      }
    }

    for (const r of renderers) {
      const col0 = r.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer;
      const titleRun = col0?.text?.runs?.[0] || col0?.title?.runs?.[0];
      const title = titleRun?.text;
      const videoId = r.playlistItemData?.videoId || 
                      r.navigationEndpoint?.watchEndpoint?.videoId ||
                      titleRun?.navigationEndpoint?.watchEndpoint?.videoId ||
                      r.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;

      const browseId = titleRun?.navigationEndpoint?.browseEndpoint?.browseId;
      const col1 = r.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer;
      const runs = col1?.text?.runs || col1?.title?.runs || [];
      
      const rawThumb = r.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails?.slice(-1)[0]?.url;
      const thumb = getHighResThumbnail(rawThumb);

      // Classify whether it's song, album, artist, or playlist
      const isArtist = browseId?.startsWith('UC');
      const isAlbum = browseId?.startsWith('MPREb_');
      const isPlaylist = browseId?.startsWith('VL') || browseId?.startsWith('PL') || browseId?.startsWith('RDCL');

      if (isArtist && title) {
        results.artists.push({ id: browseId, name: title, thumbnailUrl: thumb });
      } else if (isAlbum && title) {
        results.albums.push({ id: browseId, title, thumbnailUrl: thumb });
      } else if (isPlaylist && title) {
        results.playlists.push({ id: browseId, title, subtitle: runs.map((x: any) => x.text).join(''), thumbnailUrl: thumb });
      } else if (videoId && title) {
        const artists = cleanArtistList(
          runs.map((x: any) => ({ name: x.text, id: x.navigationEndpoint?.browseEndpoint?.browseId }))
        );

        // Detect duration
        let durationSec: number | undefined;
        const durText = runs.find((x: any) => x.text && x.text.match(/^\d+:\d+$/))?.text;
        if (durText) {
          const parts = durText.split(':').map(Number);
          if (parts.length === 2) durationSec = parts[0] * 60 + parts[1];
          else if (parts.length === 3) durationSec = parts[0] * 3600 + parts[1] * 60 + parts[2];
        }

        const isVideoEntity = filter === 'videos' ||
          runs.some((x: any) => typeof x.text === 'string' && (x.text.toLowerCase() === 'video' || x.text.toLowerCase().includes('views'))) ||
          /(official\s+)?(music\s+)?video|mv\b|visualizer|\blyric\s*video|\blive\s*(performance|at|\b)/i.test(title);

        const trackItem: Track = {
          id: videoId,
          title,
          artists: artists.length ? artists : [{ name: 'Unknown Artist' }],
          album: runs.length > 2 && runs[2]?.text ? { title: runs[2].text } : undefined,
          duration: durationSec,
          thumbnailUrl: thumb,
          explicit: r.badges?.some((b: any) => b.musicInlineBadgeRenderer?.icon?.iconType === 'MUSIC_EXPLICIT_BADGE'),
          isVideo: isVideoEntity
        };

        if (isVideoEntity) {
          results.videos.push(trackItem);
        } else {
          results.songs.push(trackItem);
        }
      }
    }
  }

  return results;
}

/**
 * Fetch Home Feed (FEmusic_home)
 */
export async function getHomeFeed(): Promise<HomeSection[]> {
  const visitorData = await getVisitorData();
  const headers = buildHeaders('67', '1.20260213.01.00', undefined, visitorData);

  const res = await fetch(`${YT_API_URL}/browse?prettyPrint=false`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      context: {
        client: {
          clientName: 'WEB_REMIX',
          clientVersion: '1.20260213.01.00',
          gl: 'US',
          hl: 'en',
          visitorData
        }
      },
      browseId: 'FEmusic_home'
    })
  });

  if (!res.ok) throw new Error(`Home browse failed: HTTP ${res.status}`);

  const data = await res.json();
  const tabs = data?.contents?.singleColumnBrowseResultsRenderer?.tabs;
  const sections = tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];

  return parseSectionsFromContents(sections);
}

/**
 * Fetch Explore Feed (FEmusic_explore)
 */
export async function getExploreFeed(): Promise<HomeSection[]> {
  const visitorData = await getVisitorData();
  const headers = buildHeaders('67', '1.20260213.01.00', undefined, visitorData);

  const res = await fetch(`${YT_API_URL}/browse?prettyPrint=false`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      context: {
        client: {
          clientName: 'WEB_REMIX',
          clientVersion: '1.20260213.01.00',
          gl: 'US',
          hl: 'en',
          visitorData
        }
      },
      browseId: 'FEmusic_explore'
    })
  });

  if (!res.ok) throw new Error(`Explore browse failed: HTTP ${res.status}`);

  const data = await res.json();
  const tabs = data?.contents?.singleColumnBrowseResultsRenderer?.tabs;
  const sections = tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];

  return parseSectionsFromContents(sections);
}

/**
 * Fetch Live Trending & Chart Artists directly from YouTube Music (FEmusic_charts)
 */
export async function getTrendingArtists(): Promise<{ id: string; name: string; thumbnailUrl: string }[]> {
  try {
    const visitorData = await getVisitorData();
    const headers = buildHeaders('67', '1.20260213.01.00', undefined, visitorData);

    const res = await fetch(`${YT_API_URL}/browse?prettyPrint=false`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        context: {
          client: {
            clientName: 'WEB_REMIX',
            clientVersion: '1.20260213.01.00',
            gl: 'US',
            hl: 'en',
            visitorData
          }
        },
        browseId: 'FEmusic_charts'
      })
    });

    if (!res.ok) return [];

    const data = await res.json();
    const tabs = data?.contents?.singleColumnBrowseResultsRenderer?.tabs;
    const sections = tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];
    const topArtistsShelf = sections.find((s: any) => {
      const shelf = s.musicCarouselShelfRenderer || s.musicShelfRenderer;
      const title = shelf?.header?.musicCarouselShelfBasicHeaderRenderer?.title?.runs?.[0]?.text || shelf?.title?.runs?.[0]?.text;
      return title && title.toLowerCase().includes('artist');
    });

    const shelf = topArtistsShelf?.musicCarouselShelfRenderer || topArtistsShelf?.musicShelfRenderer;
    const contents = shelf?.contents || [];
    const artists: { id: string; name: string; thumbnailUrl: string }[] = [];

    for (const c of contents) {
      const item = c.musicResponsiveListItemRenderer || c.musicTwoRowItemRenderer;
      const title = item?.title?.runs?.[0]?.text || item?.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text;
      const browseId = item?.navigationEndpoint?.browseEndpoint?.browseId || item?.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId;
      const rawThumb = item?.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails?.slice(-1)[0]?.url || item?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails?.slice(-1)[0]?.url;
      const thumb = getHighResThumbnail(rawThumb);

      if (title && browseId && thumb) {
        artists.push({ id: browseId, name: title, thumbnailUrl: thumb });
      }
    }

    return artists;
  } catch (err) {
    console.warn('Failed to fetch trending artists:', err);
    return [];
  }
}

function parseSectionsFromContents(sections: any[]): HomeSection[] {
  const parsedSections: HomeSection[] = [];

  for (const s of sections) {
    const shelf = s.musicCarouselShelfRenderer || s.musicImmersiveCarouselShelfRenderer;
    if (!shelf) continue;

    const title = shelf.header?.musicCarouselShelfBasicHeaderRenderer?.title?.runs?.[0]?.text;
    const strapline = shelf.header?.musicCarouselShelfBasicHeaderRenderer?.strapline?.runs?.[0]?.text;
    if (!title) continue;

    const contents = shelf.contents || [];
    const items: HomeSection['items'] = [];

    for (const c of contents) {
      const twoRow = c.musicTwoRowItemRenderer;
      if (twoRow) {
        const itemTitle = twoRow.title?.runs?.[0]?.text;
        const subtitleRuns = twoRow.subtitle?.runs || [];
        const rawSubtitle = subtitleRuns.map((r: any) => r.text).join('');
        const subtitle = cleanSubtitle(rawSubtitle);
        const rawThumb = twoRow.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails?.slice(-1)[0]?.url;
        const thumb = getHighResThumbnail(rawThumb);

        const nav = twoRow.navigationEndpoint;
        const videoId = nav?.watchEndpoint?.videoId;
        const browseId = nav?.browseEndpoint?.browseId;

        let type: HomeSection['items'][0]['type'] = 'song';
        if (browseId?.startsWith('MPREb_')) type = 'album';
        else if (browseId?.startsWith('VL') || browseId?.startsWith('PL') || browseId?.startsWith('RDCL') || browseId?.startsWith('MPSP')) type = 'playlist';
        else if (browseId?.startsWith('UC')) type = 'artist';

        if (itemTitle && (videoId || browseId)) {
          items.push({
            id: videoId || browseId!,
            type,
            title: itemTitle,
            subtitle,
            thumbnailUrl: thumb || '',
            videoId,
            browseId
          });
        }
        continue;
      }

      const listItem = c.musicResponsiveListItemRenderer;
      if (listItem) {
        const col0 = listItem.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer;
        const titleRun = col0?.text?.runs?.[0] || col0?.title?.runs?.[0];
        const itemTitle = titleRun?.text;
        const videoId = listItem.playlistItemData?.videoId ||
                        listItem.navigationEndpoint?.watchEndpoint?.videoId ||
                        titleRun?.navigationEndpoint?.watchEndpoint?.videoId ||
                        listItem.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;
        const browseId = titleRun?.navigationEndpoint?.browseEndpoint?.browseId;
        const col1Runs = listItem.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
        const subtitle = cleanSubtitle(col1Runs.map((r: any) => r.text).join(''));
        const rawThumb = listItem.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails?.slice(-1)[0]?.url;
        const thumb = getHighResThumbnail(rawThumb);

        if (itemTitle && (videoId || browseId)) {
          items.push({
            id: videoId || browseId!,
            type: browseId ? 'playlist' : 'song',
            title: itemTitle,
            subtitle,
            thumbnailUrl: thumb || '',
            videoId,
            browseId
          });
        }
      }
    }

    if (items.length > 0) {
      parsedSections.push({ title, strapline, items });
    }
  }

  return parsedSections;
}

/**
 * Fetch Album Details
 */
export async function getAlbum(browseId: string): Promise<{ album: Album; tracks: Track[] }> {
  const visitorData = await getVisitorData();
  const headers = buildHeaders('67', '1.20260213.01.00', undefined, visitorData);

  const res = await fetch(`${YT_API_URL}/browse?prettyPrint=false`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      context: {
        client: {
          clientName: 'WEB_REMIX',
          clientVersion: '1.20260213.01.00',
          gl: 'US',
          hl: 'en',
          visitorData
        }
      },
      browseId
    })
  });

  if (!res.ok) throw new Error(`Album browse failed: HTTP ${res.status}`);

  const data = await res.json();
  const twoCol = data?.contents?.twoColumnBrowseResultsRenderer;
  const singleCol = data?.contents?.singleColumnBrowseResultsRenderer;

  // Header can be at top-level data.header, inside twoColumn tabs, or singleColumn tabs
  const header = data?.header?.musicDetailHeaderRenderer || 
                 data?.header?.musicResponsiveHeaderRenderer ||
                 twoCol?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents?.[0]?.musicResponsiveHeaderRenderer ||
                 singleCol?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents?.[0]?.musicResponsiveHeaderRenderer;

  const title = header?.title?.runs?.[0]?.text || 'Album';
  const subtitleRuns = header?.subtitle?.runs || [];
  const straplineRuns = header?.straplineTextOne?.runs || [];

  const artistName = straplineRuns?.[0]?.text || subtitleRuns?.[0]?.text || '';
  const artistId = straplineRuns?.[0]?.navigationEndpoint?.browseEndpoint?.browseId || 
                   subtitleRuns?.[0]?.navigationEndpoint?.browseEndpoint?.browseId;
  const year = subtitleRuns?.find((r: any) => /^\d{4}$/.test(r.text))?.text || subtitleRuns?.slice(-1)[0]?.text;

  const rawThumb = header?.thumbnail?.croppedSquareThumbnailRenderer?.thumbnail?.thumbnails?.slice(-1)[0]?.url ||
                   header?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails?.slice(-1)[0]?.url || '';
  const thumb = getHighResThumbnail(rawThumb);

  const album: Album = {
    id: browseId,
    title,
    thumbnailUrl: thumb,
    year,
    artists: artistName ? [{ name: artistName, id: artistId }] : []
  };

  // Find track shelf: can be in twoCol.secondaryContents, singleCol.tabs, or twoCol.tabs
  const secContents = twoCol?.secondaryContents?.sectionListRenderer?.contents || 
                      singleCol?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents ||
                      twoCol?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];

  const shelfObj = secContents.find((c: any) => c.musicShelfRenderer || c.musicPlaylistShelfRenderer);
  const shelf = shelfObj?.musicShelfRenderer || shelfObj?.musicPlaylistShelfRenderer;
  const tracks: Track[] = [];

  for (const c of shelf?.contents || []) {
    const item = c.musicResponsiveListItemRenderer;
    if (!item) continue;
    const trackTitle = item.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text;
    const videoId = item.playlistItemData?.videoId || 
                    item.navigationEndpoint?.watchEndpoint?.videoId ||
                    item.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;
    if (trackTitle && videoId) {
      tracks.push({
        id: videoId,
        title: trackTitle,
        artists: album.artists && album.artists.length > 0 ? album.artists : [{ name: artistName || 'Unknown Artist' }],
        album: { id: browseId, title: album.title },
        thumbnailUrl: thumb
      });
    }
  }

  return { album, tracks };
}

/**
 * Fetch Playlist Details & Tracks (Handles VL..., PL..., RDCL...)
 */
export async function getPlaylist(browseId: string): Promise<{ playlist: PlaylistItem; tracks: Track[]; albums?: Album[] }> {
  const visitorData = await getVisitorData();
  const headers = buildHeaders('67', '1.20260213.01.00', undefined, visitorData);

  const effectiveBrowseId = browseId.startsWith('VL') ? browseId : (browseId.startsWith('PL') || browseId.startsWith('RDCL') ? `VL${browseId}` : browseId);

  const res = await fetch(`${YT_API_URL}/browse?prettyPrint=false`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      context: {
        client: {
          clientName: 'WEB_REMIX',
          clientVersion: '1.20260213.01.00',
          gl: 'US',
          hl: 'en',
          visitorData
        }
      },
      browseId: effectiveBrowseId
    })
  });

  if (!res.ok) throw new Error(`Playlist browse failed: HTTP ${res.status}`);

  const data = await res.json();
  const twoCol = data?.contents?.twoColumnBrowseResultsRenderer;
  const header = data?.header?.musicDetailHeaderRenderer || 
                 data?.header?.musicResponsiveHeaderRenderer ||
                 data?.header?.musicImmersiveHeaderRenderer ||
                 data?.header?.musicVisualHeaderRenderer ||
                 twoCol?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents?.[0]?.musicResponsiveHeaderRenderer;

  const title = header?.title?.runs?.[0]?.text || 'Playlist';
  const author = header?.straplineTextOne?.runs?.[0]?.text || 
                 header?.subtitle?.runs?.[0]?.text || 
                 (browseId.startsWith('UC') ? 'Artist' : 'YouTube Music');
  const songCount = header?.secondSubtitle?.runs?.[0]?.text || 
                    header?.subtitle?.runs?.slice(-1)[0]?.text ||
                    (browseId.startsWith('UC') ? 'Top Songs' : undefined);
  const rawThumb = header?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails?.slice(-1)[0]?.url ||
                   header?.thumbnail?.croppedSquareThumbnailRenderer?.thumbnail?.thumbnails?.slice(-1)[0]?.url || '';
  const thumb = getHighResThumbnail(rawThumb);

  const playlist: PlaylistItem = {
    id: browseId,
    title,
    author,
    songCountText: songCount,
    thumbnailUrl: thumb
  };

  const tracks: Track[] = [];
  const secContents = twoCol?.secondaryContents?.sectionListRenderer?.contents || 
                      data?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];

  const shelf = secContents.find((c: any) => c.musicPlaylistShelfRenderer || c.musicShelfRenderer);
  const shelfRenderer = shelf?.musicPlaylistShelfRenderer || shelf?.musicShelfRenderer;

  for (const c of shelfRenderer?.contents || []) {
    const item = c.musicResponsiveListItemRenderer;
    if (!item) continue;

    const trackTitle = item.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text;
    const videoId = item.playlistItemData?.videoId || 
                    item.navigationEndpoint?.watchEndpoint?.videoId ||
                    item.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;

    const col1Runs = item.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
    const artists = cleanArtistList(
      col1Runs.map((r: any) => ({ name: r.text, id: r.navigationEndpoint?.browseEndpoint?.browseId }))
    );

    const rawTrackThumb = item.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails?.slice(-1)[0]?.url;
    const trackThumb = getHighResThumbnail(rawTrackThumb) || thumb;

    if (trackTitle && videoId) {
      tracks.push({
        id: videoId,
        title: trackTitle,
        artists: artists.length ? artists : [{ name: author || 'Unknown Artist' }],
        thumbnailUrl: trackThumb,
        album: { id: browseId, title }
      });
    }
  }

  const albums: Album[] = [];
  if (browseId.startsWith('UC')) {
    const releaseShelves = secContents.filter((c: any) => {
      const s = c.musicCarouselShelfRenderer || c.musicShelfRenderer;
      const t = s?.title?.runs?.[0]?.text || s?.header?.musicCarouselShelfBasicHeaderRenderer?.title?.runs?.[0]?.text;
      if (!t) return false;
      const lower = t.toLowerCase();
      return lower.includes('album') || lower.includes('single') || lower.includes('ep') || lower.includes('release');
    });

    for (const shelfObj of releaseShelves) {
      const sRenderer = shelfObj.musicCarouselShelfRenderer || shelfObj.musicShelfRenderer;
      for (const c of sRenderer?.contents || []) {
        const item = c.musicTwoRowItemRenderer || c.musicResponsiveListItemRenderer;
        const albumTitle = item?.title?.runs?.[0]?.text || item?.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text;
        const albumId = item?.navigationEndpoint?.browseEndpoint?.browseId || 
                        item?.title?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId ||
                        item?.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId;
        const rawAlbumThumb = item?.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails?.slice(-1)[0]?.url || 
                              item?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails?.slice(-1)[0]?.url;
        const year = item?.subtitle?.runs?.find((r: any) => /^\d{4}$/.test(r.text))?.text;
        if (albumTitle && albumId && !albums.some(a => a.id === albumId)) {
          albums.push({
            id: albumId,
            title: albumTitle,
            thumbnailUrl: getHighResThumbnail(rawAlbumThumb),
            year
          });
        }
      }
    }
  }

  return { playlist, tracks, albums };
}

/**
 * YouTube Music Algorithmic Radio Autoplay
 * Provides truly infinite, similar music tracks (no UGC / videos / podcasts).
 */
export async function getRadioQueue(videoId: string, continuationToken?: string): Promise<{ tracks: Track[]; continuationToken?: string }> {
  const visitorData = await getVisitorData();
  const headers = buildHeaders('67', '1.20260213.01.00', undefined, visitorData);

  const body: any = {
    context: {
      client: {
        clientName: 'WEB_REMIX',
        clientVersion: '1.20260213.01.00',
        gl: 'US',
        hl: 'en',
        visitorData
      }
    },
    isAudioOnly: true
  };

  if (continuationToken) {
    body.continuation = continuationToken;
  } else {
    body.playlistId = `RDAMVM${videoId}`;
  }

  const res = await fetch(`${YT_API_URL}/next?prettyPrint=false`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body)
  });

  if (!res.ok) return { tracks: [] };

  const data = await res.json();
  let items: any[] = [];
  let nextContinuation: string | undefined;

  if (continuationToken) {
    const continuationContent = data?.continuationContents?.playlistPanelContinuation;
    items = continuationContent?.contents || [];
    nextContinuation = continuationContent?.continuations?.[0]?.nextRadioContinuationData?.continuation ||
                       continuationContent?.continuations?.[0]?.nextContinuationData?.continuation;
  } else {
    const tabs = data?.contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer?.watchNextTabbedResultsRenderer?.tabs;
    const queueRenderer = tabs?.[0]?.tabRenderer?.content?.musicQueueRenderer;
    const panel = queueRenderer?.content?.playlistPanelRenderer;
    items = panel?.contents || [];
    nextContinuation = panel?.continuations?.[0]?.nextRadioContinuationData?.continuation ||
                       panel?.continuations?.[0]?.nextContinuationData?.continuation;
  }

  const tracks: Track[] = [];

  for (const c of items) {
    const item = c.playlistPanelVideoRenderer;
    if (!item) continue;

    const id = item.videoId;
    const title = item.title?.runs?.[0]?.text;
    if (!id || !title) continue;

    // Filter duration: ignore podcasts (> 15 mins) and sound bites (< 45s)
    const lengthText = item.lengthText?.runs?.[0]?.text || item.lengthText?.simpleText;
    let durationSec: number | undefined;
    if (lengthText) {
      const parts = lengthText.split(':').map(Number);
      if (parts.length === 2) {
        durationSec = parts[0] * 60 + parts[1];
      } else if (parts.length === 3) {
        durationSec = parts[0] * 3600 + parts[1] * 60 + parts[2];
      }
      if (durationSec && (durationSec < 45 || durationSec > 900)) {
        continue;
      }
    }

    const rawThumb = item.thumbnail?.thumbnails?.slice(-1)[0]?.url;
    const thumb = getHighResThumbnail(rawThumb);
    const artistRuns = item.longBylineText?.runs || item.shortBylineText?.runs || [];
    const artists = cleanArtistList(
      artistRuns.map((r: any) => ({ name: r.text, id: r.navigationEndpoint?.browseEndpoint?.browseId }))
    );

    tracks.push({
      id,
      title,
      artists: artists.length ? artists : [{ name: 'Unknown Artist' }],
      thumbnailUrl: thumb || '',
      duration: durationSec
    });
  }

  return { tracks, continuationToken: nextContinuation };
}

/**
 * Fetch Next Queue (backward compatibility wrapper)
 */
export async function getNextQueue(videoId: string, playlistId?: string): Promise<Track[]> {
  const result = await getRadioQueue(videoId);
  return result.tracks;
}
