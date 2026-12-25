import { Track } from '../types/music';
import { getRadioQueue } from './innertube';
import { Storage } from './storage';

export interface AutoplaySession {
  id: string;
  seedTrack: Track;
  currentTrackId: string;
  playedSongIds: Set<string>;
  queuedSongIds: Set<string>;
  skippedSongIds: Set<string>;
  skippedArtists: Set<string>;
  likedArtists: Set<string>;
  historyArtists: Set<string>;
  artistFrequency: Map<string, number>;
  normalizedSignatures: Set<string>;
  continuationToken?: string;
  lastSeedId: string;
}

function normalizeSignature(title: string, artist: string): string {
  const cleanTitle = title
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, '') // remove (Official Video), [Remix], etc.
    .replace(/[^a-z0-9]/g, '')
    .trim();
  const cleanArtist = artist
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();
  return `${cleanTitle}__${cleanArtist}`;
}

export class RecommendationEngine {
  private static currentSession: AutoplaySession | null = null;
  private static isFetching = false;

  /**
   * Initializes a new Autoplay session.
   * Preserves personalization signals from local storage (liked songs, listening history).
   */
  public static startSession(seedTrack: Track, initialQueue?: Track[]): AutoplaySession {
    const liked = Storage.getLikedSongs();
    const history = Storage.getHistory();

    const likedArtists = new Set<string>();
    for (const t of liked) {
      for (const a of t.artists) {
        if (a.name) likedArtists.add(a.name.toLowerCase().trim());
      }
    }

    const historyArtists = new Set<string>();
    for (const t of history) {
      for (const a of t.artists) {
        if (a.name) historyArtists.add(a.name.toLowerCase().trim());
      }
    }

    const playedSongIds = new Set<string>();
    const queuedSongIds = new Set<string>([seedTrack.id]);
    const normalizedSignatures = new Set<string>();
    const artistFrequency = new Map<string, number>();

    const seedSig = normalizeSignature(seedTrack.title, seedTrack.artists[0]?.name || '');
    normalizedSignatures.add(seedSig);

    if (initialQueue && initialQueue.length > 0) {
      for (const t of initialQueue) {
        queuedSongIds.add(t.id);
        const sig = normalizeSignature(t.title, t.artists[0]?.name || '');
        normalizedSignatures.add(sig);
        const art = (t.artists[0]?.name || '').toLowerCase().trim();
        if (art) {
          artistFrequency.set(art, (artistFrequency.get(art) || 0) + 1);
        }
      }
    }

    const session: AutoplaySession = {
      id: `${Date.now()}_${seedTrack.id}`,
      seedTrack,
      currentTrackId: seedTrack.id,
      playedSongIds,
      queuedSongIds,
      skippedSongIds: new Set<string>(),
      skippedArtists: new Set<string>(),
      likedArtists,
      historyArtists,
      artistFrequency,
      normalizedSignatures,
      continuationToken: undefined,
      lastSeedId: seedTrack.id
    };

    RecommendationEngine.currentSession = session;
    console.log('[RecommendationEngine] Started new session:', session.id, 'seed:', seedTrack.title);
    return session;
  }

  /**
   * Retrieves the active session or creates one on the fly.
   */
  public static getSession(currentTrack?: Track): AutoplaySession {
    if (!RecommendationEngine.currentSession && currentTrack) {
      return RecommendationEngine.startSession(currentTrack);
    }
    return RecommendationEngine.currentSession!;
  }

  /**
   * Records that a track was played to completion or listened to for a meaningful duration.
   */
  public static recordPlay(track: Track): void {
    const session = RecommendationEngine.currentSession;
    if (!session) return;

    session.playedSongIds.add(track.id);
    for (const a of track.artists) {
      const name = a.name.toLowerCase().trim();
      session.artistFrequency.set(name, (session.artistFrequency.get(name) || 0) + 1);
    }
    console.log('[RecommendationEngine] Recorded play for:', track.title, '(Total played in session:', session.playedSongIds.size, ')');
  }

  /**
   * Records negative feedback when a user skips a track early (< 30s).
   * Penalizes the artist to prevent repeating unwanted genres/styles in this session.
   */
  public static recordSkip(track: Track, playedSeconds: number): void {
    const session = RecommendationEngine.currentSession;
    if (!session) return;

    session.skippedSongIds.add(track.id);
    session.playedSongIds.add(track.id); // Also mark as played so it is never recommended again in this session

    if (playedSeconds < 30) {
      for (const a of track.artists) {
        const name = a.name.toLowerCase().trim();
        session.skippedArtists.add(name);
      }
      console.log('[RecommendationEngine] Recorded early skip for:', track.title, 'at', playedSeconds, 's. Penalizing artists:', Array.from(session.skippedArtists));
    }
  }

  /**
   * Explicit user feedback: Not Interested.
   * Immediately prevents this track and penalizes artist from further recommendations in this session.
   */
  public static recordNotInterested(track: Track): void {
    const session = RecommendationEngine.currentSession;
    if (!session) return;

    session.skippedSongIds.add(track.id);
    session.playedSongIds.add(track.id);
    for (const a of track.artists) {
      const name = a.name.toLowerCase().trim();
      if (name) session.skippedArtists.add(name);
    }
    console.log('[RecommendationEngine] Marked Not Interested for:', track.title);
  }

  /**
   * Generates the next batch of non-repeating, personalized recommendations.
   * Strictly filters out already played and already queued songs.
   * Target count: typically 10-12 songs.
   */
  public static async getRecommendations(
    session: AutoplaySession,
    currentTrack: Track,
    targetCount = 10
  ): Promise<Track[]> {
    if (RecommendationEngine.isFetching) {
      console.log('[RecommendationEngine] Recommendation fetch already in progress, skipping duplicate request.');
      return [];
    }

    RecommendationEngine.isFetching = true;
    try {
      const candidates: Track[] = [];
      let nextToken = session.continuationToken;
      let seedId = session.lastSeedId || currentTrack.id;

      // Attempt up to 2 pagination rounds if the first round has too many duplicates
      let attempts = 0;
      while (candidates.length < targetCount && attempts < 2) {
        attempts++;
        console.log(`[RecommendationEngine] Fetching radio batch (attempt ${attempts}), seed: ${seedId}, continuation: ${nextToken ? 'yes' : 'no'}`);
        
        const radioRes = await getRadioQueue(seedId, nextToken);
        nextToken = radioRes.continuationToken;
        session.continuationToken = nextToken;

        if (radioRes.tracks.length === 0) {
          // If continuation token exhausted, switch seed to the current track or a top liked track
          if (seedId !== currentTrack.id) {
            seedId = currentTrack.id;
            session.lastSeedId = currentTrack.id;
            session.continuationToken = undefined;
            nextToken = undefined;
            continue;
          }
          break;
        }

        // Filter and score candidate tracks
        for (const candidate of radioRes.tracks) {
          // Rule 1: NEVER repeat songs already played in this session
          if (session.playedSongIds.has(candidate.id)) {
            continue;
          }

          // Rule 2: NEVER repeat songs already queued
          if (session.queuedSongIds.has(candidate.id)) {
            continue;
          }

          // Rule 3: Deduplicate by title + primary artist signature (catches re-uploads)
          const primaryArtist = candidate.artists[0]?.name || '';
          const sig = normalizeSignature(candidate.title, primaryArtist);
          if (session.normalizedSignatures.has(sig)) {
            continue;
          }

          // Rule 4: Skip penalty (if user explicitly skipped this artist earlier in the session)
          const artLower = primaryArtist.toLowerCase().trim();
          if (session.skippedArtists.has(artLower)) {
            continue;
          }

          // Rule 5: Anti-clustering (max 2 consecutive tracks from the same artist)
          const existingCount = session.artistFrequency.get(artLower) || 0;
          if (existingCount >= 3) {
            continue;
          }

          candidates.push(candidate);
          // Pre-mark signature to avoid intra-batch duplicates
          session.normalizedSignatures.add(sig);

          if (candidates.length >= targetCount * 2) {
            break;
          }
        }

        // If no continuation token was provided by YouTube, update seed to current track for future batches
        if (!nextToken) {
          session.lastSeedId = currentTrack.id;
        }
      }

      // Algorithm-based Personalization Scoring
      const scored = candidates.map(track => {
        let score = 0;
        const artist = (track.artists[0]?.name || '').toLowerCase().trim();

        // 1. Liked artist affinity
        if (session.likedArtists.has(artist)) score += 6;

        // 2. Listening history affinity
        if (session.historyArtists.has(artist)) score += 4;

        // 3. Current playing artist match
        const currentArtist = (currentTrack.artists[0]?.name || '').toLowerCase().trim();
        if (artist && artist === currentArtist) score += 3;

        // 4. Variety bonus: slightly boost artists not yet heard in this session
        if (!session.artistFrequency.has(artist)) score += 2;

        return { track, score };
      });

      // Sort by score descending while keeping organic algorithmic flow
      scored.sort((a, b) => b.score - a.score);

      const approved = scored.slice(0, targetCount).map(s => s.track);

      // Register approved tracks into session
      for (const t of approved) {
        session.queuedSongIds.add(t.id);
        const art = (t.artists[0]?.name || '').toLowerCase().trim();
        if (art) {
          session.artistFrequency.set(art, (session.artistFrequency.get(art) || 0) + 1);
        }
      }

      console.log(`[RecommendationEngine] Successfully generated ${approved.length} personalized, non-duplicate recommendations. Total queued in session: ${session.queuedSongIds.size}`);
      return approved;
    } catch (err) {
      console.warn('[RecommendationEngine] Recommendation generation error:', err);
      return [];
    } finally {
      RecommendationEngine.isFetching = false;
    }
  }
}
