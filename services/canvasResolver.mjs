import fs from 'fs';
import path from 'path';
import axios from 'axios';
import { fileURLToPath } from 'url';
import { getCanvases } from './spotifyCanvasService.mjs';
import { searchSpotifyTracks } from './spotifySearchService.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BASE_DIR = path.resolve(__dirname, '..');
const CANVAS_CACHE_FILE = path.join(BASE_DIR, 'canvas_cache.json');

const canvasCache = new Map();

// Load cache on startup
if (fs.existsSync(CANVAS_CACHE_FILE)) {
  try {
    const raw = fs.readFileSync(CANVAS_CACHE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v === 'string' && v.startsWith('https://canvaz.scdn.co/')) {
        canvasCache.set(k, v);
      }
    }
    console.log(`[CanvasResolver] Loaded ${canvasCache.size} verified canvaz.scdn.co loops from disk.`);
  } catch (e) {
    console.warn('[CanvasResolver] Cache read error:', e.message);
  }
}

function saveCache() {
  try {
    const obj = {};
    for (const [k, v] of canvasCache.entries()) {
      if (v && typeof v === 'string' && v.startsWith('https://canvaz.scdn.co/')) {
        obj[k] = v;
      }
    }
    fs.writeFileSync(CANVAS_CACHE_FILE, JSON.stringify(obj, null, 2), 'utf8');
  } catch (e) {
    console.warn('[CanvasResolver] Cache save error:', e.message);
  }
}

function cleanTitle(title) {
  return (title || '')
    .replace(/^(?:y2mate(?:\.[a-z0-9]+)?\s*[-_]?\s*)/gi, '')
    .replace(/\s*[\(\[](?:feat\.?|ft\.?|featuring|with)[^\)\]]*[\)\]]/gi, '')
    .replace(/\s*(?:feat\.?|ft\.?|featuring)\s+.*$/gi, '')
    .replace(/\s*[\(\[](?:official\s*(?:video|audio|music\s*video|lyric\s*video|visualizer)?)[^\)\]]*[\)\]]/gi, '')
    .replace(/\s*[\(\[](?:lyrics?|audio|video|visualizer)[^\)\]]*[\)\]]/gi, '')
    .replace(/\s*[\(\[](?:slowed(?:\s*\+\s*reverb)?|sped\s*up|remix|edit|tiktok|nightcore|original mix)[^\)\]]*[\)\]]/gi, '')
    .replace(/\s*-\s*(?:slowed(?:\s*\+\s*reverb)?|sped\s*up|remix|edit|tiktok|nightcore).*$/gi, '')
    .replace(/\s*-\s*(?:official\s*video|music\s*video).*$/gi, '')
    .replace(/\s*(?:out now!?|free download!?|free dl!?)/gi, '')
    .trim();
}

function cleanArtist(artist) {
  return (artist || '')
    .replace(/,\s*.*/, '')
    .replace(/&.*/, '')
    .replace(/\s+feat\..*/i, '')
    .replace(/\s+ft\..*/i, '')
    .trim();
}

function makeCacheKey(title, artist) {
  const cA = cleanArtist(artist).toLowerCase();
  const cT = cleanTitle(title).toLowerCase();
  return `${cA}_${cT}`;
}

// Fetch from public fallback mirrors if available
async function fetchFromBackupMirrors(trackId) {
  const mirrors = [
    `https://canvas.auramusic.site/api/canvas?trackId=${trackId}`,
    `https://spotify-canva.vercel.app/api/canvas?trackId=${trackId}`
  ];
  for (const u of mirrors) {
    try {
      const res = await axios.get(u, { timeout: 2500, headers: { 'User-Agent': 'Mozilla/5.0' } });
      const c = res.data?.canvasesList?.[0] || res.data?.data?.canvasesList?.[0] || (res.data?.success && res.data);
      const url = c?.canvasUrl || c?.url;
      if (url && typeof url === 'string' && url.startsWith('https://canvaz.scdn.co/')) {
        return url;
      }
    } catch {}
  }
  return null;
}

export async function resolveCanvas({ title, artist, trackId }) {
  const directId = (trackId || '').replace(/^spotify[:_]/, '').trim();
  const cTitle = cleanTitle(title);
  const cArtist = cleanArtist(artist);
  const cacheKey = directId ? `id_${directId}` : makeCacheKey(cTitle, cArtist);

  // 1. Check in-memory disk cache (Instant 1ms response)
  if (canvasCache.has(cacheKey)) {
    const cachedUrl = canvasCache.get(cacheKey);
    if (cachedUrl) return { success: true, canvasUrl: cachedUrl, cached: true };
  }
  if (!directId && cTitle && cArtist) {
    const rawKey = `${(artist || '').toLowerCase()}_${(title || '').toLowerCase()}`;
    if (canvasCache.has(rawKey)) {
      const cachedUrl = canvasCache.get(rawKey);
      if (cachedUrl) return { success: true, canvasUrl: cachedUrl, cached: true };
    }
  }

  // 2. Direct Spotify Track ID
  if (directId && directId.length >= 10 && directId.length <= 32) {
    // 2a. Internal Protobuf query
    const res = await getCanvases(directId);
    if (res?.canvasUrl) {
      canvasCache.set(cacheKey, res.canvasUrl);
      if (cTitle && cArtist) canvasCache.set(makeCacheKey(cTitle, cArtist), res.canvasUrl);
      saveCache();
      return { success: true, canvasUrl: res.canvasUrl, source: 'spotify_native' };
    }

    // 2b. Backup mirrors
    const mirrorUrl = await fetchFromBackupMirrors(directId);
    if (mirrorUrl) {
      canvasCache.set(cacheKey, mirrorUrl);
      if (cTitle && cArtist) canvasCache.set(makeCacheKey(cTitle, cArtist), mirrorUrl);
      saveCache();
      return { success: true, canvasUrl: mirrorUrl, source: 'spotify_mirror' };
    }
  }

  // 3. Metadata Search & Match (for Apple Music, TIDAL, Deezer, SoundCloud, Audius)
  if (cTitle && cArtist) {
    try {
      const query = `${cTitle} ${cArtist}`;
      const candidates = await searchSpotifyTracks(query, 3);
      for (const cand of candidates) {
        if (!cand?.id) continue;
        const candKey = `id_${cand.id}`;
        if (canvasCache.has(candKey)) {
          const u = canvasCache.get(candKey);
          canvasCache.set(cacheKey, u);
          saveCache();
          return { success: true, canvasUrl: u, source: 'spotify_cached_match' };
        }
        // Try fetching canvas for candidate
        const res = await getCanvases(cand.id);
        if (res?.canvasUrl) {
          canvasCache.set(candKey, res.canvasUrl);
          canvasCache.set(cacheKey, res.canvasUrl);
          saveCache();
          return { success: true, canvasUrl: res.canvasUrl, source: 'spotify_match' };
        }
      }
    } catch (e) {}
  }

  // 4. Fallback: Vertical YouTube Shorts Looping Music Video
  if (cTitle && cArtist) {
    try {
      const q = `${cTitle} ${cArtist} shorts`;
      const url = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q);
      const r = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept-Language': 'en-US,en;q=0.9'
        },
        signal: AbortSignal.timeout(3500)
      });
      if (r.ok) {
        const text = await r.text();
        const shortsMatches = [...text.matchAll(/\/shorts\/([a-zA-Z0-9_-]{11})/g)];
        const shortsIds = [...new Set(shortsMatches.map(m => m[1]))];
        if (shortsIds.length > 0) {
          const mod = await import('@distube/ytdl-core');
          const YtdlClass = mod.Ytdl || mod.default?.Ytdl || mod.default;
          const ytdl = new YtdlClass();
          const info = await ytdl.getInfo(shortsIds[0]);
          const formats = info.formats.filter(f => f.hasVideo && (f.container === 'mp4' || (f.mimeType && f.mimeType.includes('video/mp4'))));
          const format = formats.find(f => f.qualityLabel?.includes('360')) ||
                         formats.find(f => f.qualityLabel?.includes('480')) ||
                         formats.find(f => f.qualityLabel?.includes('720')) ||
                         formats[0];
          if (format?.url) {
            canvasCache.set(cacheKey, format.url);
            return { success: true, canvasUrl: format.url, source: 'youtube_shorts' };
          }
        }
      }
    } catch (e) {}
  }

  return { success: false, canvasUrl: null };
}
