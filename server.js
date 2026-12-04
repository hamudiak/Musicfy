const express = require('express');
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const sc = require('soundcloud-scraper');
const m3u8 = require('m3u8stream');
const app = express();
const BASE_DIR = process.env.VERCEL ? process.cwd() : __dirname;
const PORT = process.env.PORT || 3000;

// Global process guards to keep server resilient against client aborts & stream errors
process.on('uncaughtException', (err) => {
  console.error('[Process] Caught unhandled exception:', err.message);
});
process.on('unhandledRejection', (reason, promise) => {
  console.error('[Process] Caught unhandled rejection:', reason);
});

// Initialize SoundCloud Client
const scClient = new sc.Client();

// Dynamic SoundCloud client ID cache with auto-refresh
let scClientId = 'IZJljNs8uHEE4aUFoUFDyF8ztrORYxq3';
async function getSoundCloudClientId(force = false) {
  if (scClientId && !force) return scClientId;
  try {
    scClientId = await sc.keygen(force);
    if (!scClientId) throw new Error('keygen returned empty');
    return scClientId;
  } catch (e) {
    return 'IZJljNs8uHEE4aUFoUFDyF8ztrORYxq3'; // reliable fallback key
  }
}

// URL normalization middleware for Vercel Serverless environment
app.use((req, res, next) => {
  if (req.url.startsWith('/index.js')) {
    const rawUrl = req.headers['x-matched-path'] || req.headers['x-forwarded-uri'] || '';
    if (rawUrl && rawUrl !== '/index.js') {
      const qIdx = req.url.indexOf('?');
      req.url = rawUrl + (qIdx !== -1 ? req.url.slice(qIdx) : '');
    } else {
      const qIdx = req.url.indexOf('?');
      const query = qIdx !== -1 ? req.url.slice(qIdx) : '';
      if (req.query.q || req.url.includes('q=')) {
        req.url = '/api/search' + query;
      } else if (req.url.includes('media_url') || req.url.includes('sc_')) {
        req.url = '/api/sc-stream' + query;
      } else if (req.url.includes('tidal')) {
        req.url = '/api/tidal-stream' + query;
      } else if (req.url.includes('deezer')) {
        req.url = '/api/deezer-stream' + query;
      } else if (req.url.includes('apple-stream') || req.url.includes('apple_stream')) {
        req.url = '/api/apple-stream' + query;
      } else if (req.url.includes('spotify-stream') || req.url.includes('spotify_stream')) {
        req.url = '/api/spotify-stream' + query;
      } else if (req.url.includes('download-apk') || req.url.includes('/apk')) {
        req.url = '/api/download-apk' + query;
      } else if (req.url.includes('app-version')) {
        req.url = '/api/app-version' + query;
      } else if (req.url.includes('stream-proxy')) {
        req.url = '/api/stream-proxy' + query;
      } else if (req.url.includes('health')) {
        req.url = '/api/health' + query;
      }
    }
  }

  // If path arrives without /api prefix
  if (!req.url.startsWith('/api/') && (
    req.url.startsWith('/search') ||
    req.url.startsWith('/sc-stream') ||
    req.url.startsWith('/tidal-stream') ||
    req.url.startsWith('/deezer-stream') ||
    req.url.startsWith('/apple-stream') ||
    req.url.startsWith('/spotify-stream') ||
    req.url.startsWith('/audius-stream') ||
    req.url.startsWith('/yt-stream') ||
    req.url.startsWith('/stream-proxy') ||
    req.url.startsWith('/health') ||
    req.url.startsWith('/version') ||
    req.url.startsWith('/canvas') ||
    req.url.startsWith('/artist') ||
    req.url.startsWith('/trending') ||
    req.url.startsWith('/track') ||
    req.url.startsWith('/musicfy.apk') || req.url.startsWith('/Musicfy.apk') || req.url.startsWith('/download-apk') || req.url.startsWith('/apk') ||
    req.url.startsWith('/app-version')
  )) {
    req.url = '/api' + req.url;
  }
  next();
});

// Serve static frontend files
app.use(express.static(path.join(BASE_DIR, 'public')));
app.use(express.json());

app.get(['/', '/playlist/:id', '/playlists/:id'], (req, res) => {
  res.sendFile(path.join(BASE_DIR, 'public', 'index.html'));
});

const AUDIUS_BASE = 'https://api.audius.co';
const APP_NAME = 'Musicfy';

// Helper to format Audius track items to Musicfy unified track model
function formatAudiusTrack(track) {
  if (!track) return null;
  const durationMs = (track.duration || 0) * 1000;
  // Exclude snippets or preview tracks under 45 seconds
  if (durationMs < 45000) return null;

  const artwork = track.artwork
    ? (track.artwork['1000x1000'] || track.artwork['480x480'] || track.artwork['150x150'] || '')
    : '';
  const artworkSmall = track.artwork
    ? (track.artwork['150x150'] || track.artwork['480x480'] || artwork)
    : '';

  return {
    id: `audius_${track.id}`,
    rawId: track.id,
    title: track.title,
    artist: track.user ? (track.user.name || track.user.handle) : 'Unknown Artist',
    artistHandle: track.user ? track.user.handle : '',
    album: track.album_name || (track.user ? `${track.user.name}'s Release` : 'Single'),
    artwork: artwork || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&auto=format&fit=crop',
    artworkSmall: artworkSmall || artwork || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=150&auto=format&fit=crop',
    streamUrl: `${AUDIUS_BASE}/v1/tracks/${track.id}/stream?app_name=${APP_NAME}`,
    previewUrl: `${AUDIUS_BASE}/v1/tracks/${track.id}/stream?app_name=${APP_NAME}`,
    duration: durationMs,
    genre: track.genre || 'Electronic',
    releaseDate: track.created_at || new Date().toISOString(),
    isFullLength: true,
    source: 'audius'
  };
}

function isUnencryptedTranscoding(tr) {
  if (!tr || !tr.url || tr.snipped) return false;
  const u = String(tr.url);
  if (u.includes('/preview/')) return false;
  const proto = (tr.format?.protocol || '').toLowerCase();
  if (!proto) return true;
  if (proto.includes('encrypted') || proto.includes('cbc') || proto.includes('ctr')) return false;
  return proto === 'progressive' || proto === 'hls';
}

// Helper to format SoundCloud v2 track items — strictly filters out any 30s snippets/previews and DRM-encrypted HLS
function formatSoundCloudTrack(t) {
  if (!t) return null;

  // 1. Exclude blocked or snippet policy
  if (t.policy === 'BLOCK' || t.policy === 'SNIP') return null;

  // 2. Real duration check: must be >= 45 seconds (45000 ms)
  const durationMs = t.duration || 0;
  if (durationMs < 45000) return null;

  // 3. Must have valid transcodings
  if (!t.media || !t.media.transcodings || !t.media.transcodings.length) return null;

  // 4. Prefer unencrypted progressive, then unencrypted standard HLS.
  // If track only has DRM-encrypted transcodings (cbc-encrypted-hls/ctr-encrypted-hls), omit media_url so /api/sc-stream resolves clean audio fallback.
  const fullTrans =
    t.media.transcodings.find(tr => isUnencryptedTranscoding(tr) && (tr.format?.protocol || '').toLowerCase() === 'progressive') ||
    t.media.transcodings.find(tr => isUnencryptedTranscoding(tr)) ||
    null;

  const artistName = t.user ? (t.user.username || t.user.name) : 'SoundCloud Artist';
  const artwork = t.artwork_url
    ? t.artwork_url.replace('-large.', '-t500x500.')
    : (t.user?.avatar_url || 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=600&auto=format&fit=crop');
  const artworkSmall = t.artwork_url || t.user?.avatar_url || 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=150&auto=format&fit=crop';
  const metaQs = `&title=${encodeURIComponent(t.title || 'SoundCloud Track')}&artist=${encodeURIComponent(artistName)}&duration=${durationMs}`;
  const streamUrl = fullTrans
    ? `/api/sc-stream?media_url=${encodeURIComponent(fullTrans.url)}&url=${encodeURIComponent(t.permalink_url || '')}${metaQs}`
    : `/api/sc-stream?url=${encodeURIComponent(t.permalink_url || '')}${metaQs}`;

  return {
    id: `sc_${t.id}`,
    rawId: t.id,
    rawUrl: t.permalink_url,
    title: t.title || 'SoundCloud Track',
    artist: artistName,
    album: 'SoundCloud Single',
    artwork,
    artworkSmall,
    streamUrl,
    previewUrl: streamUrl,
    duration: (fullTrans && fullTrans.duration) || durationMs,
    genre: t.genre || 'SoundCloud',
    releaseDate: t.created_at || new Date().toISOString(),
    isFullLength: true,
    source: 'soundcloud'
  };
}

// Helper to format TIDAL track items
const TIDAL_TOKEN = 'CzET4vdadNUFQ5JU';

function formatTidalTrack(t) {
  if (!t || !t.id) return null;
  const durationMs = (t.duration || 0) * 1000;
  if (durationMs < 45000) return null;

  const coverId = t.album && t.album.cover ? t.album.cover.replace(/-/g, '/') : null;
  const artwork = coverId ? `https://resources.tidal.com/images/${coverId}/640x640.jpg` : 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&auto=format&fit=crop';
  const artworkSmall = coverId ? `https://resources.tidal.com/images/${coverId}/320x320.jpg` : artwork;
  
  const artistName = t.artist ? t.artist.name : (t.artists && t.artists[0] ? t.artists[0].name : 'Unknown Artist');
  const streamUrl = `/api/tidal-stream?id=${t.id}&title=${encodeURIComponent(t.title)}&artist=${encodeURIComponent(artistName)}&duration=${durationMs}`;

  return {
    id: `td_${t.id}`,
    rawId: t.id,
    tidalId: t.id,
    rawUrl: t.url || `https://tidal.com/browse/track/${t.id}`,
    embedUrl: `https://embed.tidal.com/tracks/${t.id}`,
    title: t.title,
    artist: artistName,
    album: t.album ? t.album.title : 'TIDAL Release',
    artwork,
    artworkSmall,
    streamUrl,
    previewUrl: streamUrl,
    duration: durationMs,
    genre: 'TIDAL Master',
    releaseDate: t.streamStartDate || new Date().toISOString(),
    isFullLength: true,
    source: 'tidal',
    audioQuality: t.audioQuality || 'LOSSLESS'
  };
}

async function fetchDeezerIsrcs(query, limit = 10) {
  try {
    const sRes = await fetch(`https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=${limit}`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(4000)
    });
    if (!sRes.ok) return [];
    const sJson = await sRes.json();
    const ids = (sJson.data || []).map(t => t.id).filter(Boolean);
    const isrcs = new Set();
    await Promise.allSettled(ids.map(async id => {
      try {
        const tRes = await fetch(`https://api.deezer.com/track/${id}`, {
          headers: { 'User-Agent': 'Mozilla/5.0' },
          signal: AbortSignal.timeout(3500)
        });
        if (tRes.ok) {
          const tj = await tRes.json();
          if (tj.isrc) isrcs.add(tj.isrc.trim());
        }
      } catch (e) {}
    }));
    return Array.from(isrcs);
  } catch (e) {
    return [];
  }
}

async function fetchTidalRawItemsByIsrc(isrc) {
  try {
    const r = await fetch(`https://api.tidal.com/v1/tracks?isrc=${encodeURIComponent(isrc)}&countryCode=US`, {
      headers: {
        'x-tidal-token': TIDAL_TOKEN,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      signal: AbortSignal.timeout(4000)
    });
    if (!r.ok) return [];
    const j = await r.json();
    return j.items || [];
  } catch (e) {
    return [];
  }
}

async function searchTidalTracksViaIsrc(query, limit = 15) {
  const isrcs = await fetchDeezerIsrcs(query, Math.min(limit, 12));
  if (!isrcs.length) return [];
  const results = [];
  const seenKeys = new Set();
  await Promise.allSettled(isrcs.map(async isrc => {
    const items = await fetchTidalRawItemsByIsrc(isrc);
    for (const raw of items) {
      const formatted = formatTidalTrack(raw);
      if (!formatted) continue;
      const key = `${formatted.title.toLowerCase()}_${formatted.artist.toLowerCase()}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        results.push(formatted);
        break;
      }
    }
  }));
  return results.slice(0, limit);
}

async function searchTidalArtistsViaIsrc(query) {
  const isrcs = await fetchDeezerIsrcs(query, 8);
  if (!isrcs.length) return [];
  const artistIds = new Set();
  await Promise.allSettled(isrcs.map(async isrc => {
    const items = await fetchTidalRawItemsByIsrc(isrc);
    for (const raw of items) {
      if (raw.artist && raw.artist.id) artistIds.add(raw.artist.id);
      if (Array.isArray(raw.artists)) {
        raw.artists.forEach(a => { if (a && a.id) artistIds.add(a.id); });
      }
    }
  }));
  const artists = [];
  await Promise.allSettled(Array.from(artistIds).slice(0, 12).map(async aid => {
    try {
      const r = await fetch(`https://api.tidal.com/v1/artists/${aid}?countryCode=US`, {
        headers: { 'x-tidal-token': TIDAL_TOKEN, 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(3500)
      });
      if (!r.ok) return;
      const a = await r.json();
      if (!a || !a.name) return;
      const pictureUrl = a.picture
        ? `https://resources.tidal.com/images/${a.picture.replace(/-/g, '/')}/320x320.jpg`
        : 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=320&auto=format&fit=crop';
      artists.push({
        id: `td_artist_${a.id}`,
        rawId: a.id,
        name: a.name,
        avatar: pictureUrl,
        source: 'tidal',
        subtitle: 'Verified Artist • TIDAL'
      });
    } catch (e) {}
  }));
  const qLower = query.toLowerCase();
  artists.sort((a, b) => (b.name.toLowerCase().includes(qLower) ? 1 : 0) - (a.name.toLowerCase().includes(qLower) ? 1 : 0));
  return artists;
}

// Helper to format Deezer track items (Feature 4: 4th Library Integration)
function formatDeezerTrack(t) {
  if (!t || !t.id) return null;
  const durationMs = (t.duration || 0) * 1000;
  if (durationMs < 30000) return null;

  const artwork = t.album && t.album.cover_big ? t.album.cover_big : (t.artist && t.artist.picture_big ? t.artist.picture_big : 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&auto=format&fit=crop');
  const artworkSmall = t.album && t.album.cover_medium ? t.album.cover_medium : artwork;
  const artistName = t.artist ? t.artist.name : 'Unknown Artist';
  const previewParam = t.preview ? `&preview=${encodeURIComponent(t.preview)}` : '';
  const streamUrl = `/api/deezer-stream?id=${t.id}&title=${encodeURIComponent(t.title)}&artist=${encodeURIComponent(artistName)}&duration=${durationMs}${previewParam}`;

  return {
    id: `dz_${t.id}`,
    rawId: t.id,
    deezerId: t.id,
    rawUrl: t.link || `https://www.deezer.com/track/${t.id}`,
    title: t.title,
    artist: artistName,
    album: t.album ? t.album.title : 'Deezer Hit',
    artwork,
    artworkSmall,
    streamUrl,
    previewUrl: t.preview,
    duration: durationMs,
    genre: 'Deezer Hits',
    releaseDate: new Date().toISOString(),
    isFullLength: true,
    source: 'deezer',
    audioQuality: 'HQ'
  };
}

// Helper to format Apple Music track items (iTunes API)
function formatAppleTrack(t) {
  if (!t || !t.trackId) return null;
  const durationMs = t.trackTimeMillis || 0;
  if (durationMs < 30000) return null;

  const artwork = t.artworkUrl100
    ? t.artworkUrl100.replace('100x100bb.jpg', '600x600bb.jpg').replace('100x100', '600x600')
    : (t.artworkUrl60 || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop');
  const artworkSmall = t.artworkUrl60 || t.artworkUrl100 || artwork;
  const artistName = t.artistName || 'Apple Music Artist';
  const previewParam = t.previewUrl ? `&preview=${encodeURIComponent(t.previewUrl)}` : '';
  const streamUrl = `/api/apple-stream?id=${t.trackId}&title=${encodeURIComponent(t.trackName || '')}&artist=${encodeURIComponent(artistName)}&duration=${durationMs}${previewParam}`;

  return {
    id: `apple_${t.trackId}`,
    rawId: t.trackId,
    appleId: t.trackId,
    rawUrl: t.trackViewUrl || `https://music.apple.com/us/song/${t.trackId}`,
    title: t.trackName || 'Unknown Track',
    artist: artistName,
    album: t.collectionName || 'Apple Music Release',
    artwork,
    artworkSmall,
    streamUrl,
    previewUrl: streamUrl,
    duration: durationMs,
    genre: t.primaryGenreName || 'Apple Music',
    releaseDate: t.releaseDate || new Date().toISOString(),
    isFullLength: true,
    source: 'apple',
    audioQuality: 'LOSSLESS'
  };
}

// Helper to format Spotify track items
function formatSpotifyTrack(t) {
  if (!t || !t.id) return null;
  const durationMs = t.duration_ms || t.duration || 0;
  const images = t.album?.images || t.images || [];
  const artwork = images[0]?.url || t.artwork || '';
  const artworkSmall = images[images.length - 1]?.url || t.artworkSmall || artwork;
  const artistName = (t.artists || []).map(a => a.name).join(', ') || t.artist || 'Spotify Artist';
  const preview = t.preview_url || t.previewUrl || '';
  const previewParam = preview ? `&preview=${encodeURIComponent(preview)}` : '';
  const streamUrl = `/api/spotify-stream?id=${t.id}&title=${encodeURIComponent(t.name || t.title || '')}&artist=${encodeURIComponent(artistName)}&duration=${durationMs}${previewParam}`;

  return {
    id: `spotify_${t.id}`,
    rawId: t.id,
    spotifyId: t.id,
    rawUrl: t.external_urls?.spotify || `https://open.spotify.com/track/${t.id}`,
    title: t.name || t.title || 'Unknown Track',
    artist: artistName,
    album: t.album?.name || t.album || 'Spotify Release',
    artwork,
    artworkSmall,
    streamUrl,
    previewUrl: preview || streamUrl,
    duration: durationMs,
    genre: 'Spotify Hits',
    releaseDate: t.album?.release_date || t.releaseDate || new Date().toISOString(),
    isFullLength: true,
    source: 'spotify',
    audioQuality: 'HQ'
  };
}

let spotifyToken = null;
let spotifyTokenExpiry = 0;

async function getSpotifyToken() {
  if (spotifyToken && Date.now() < spotifyTokenExpiry) return spotifyToken;
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  try {
    const res = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Authorization': 'Basic ' + Buffer.from(`${clientId}:${clientSecret}`).toString('base64')
      },
      body: 'grant_type=client_credentials',
      signal: AbortSignal.timeout(4000)
    });
    if (!res.ok) return null;
    const data = await res.json();
    spotifyToken = data.access_token;
    spotifyTokenExpiry = Date.now() + (data.expires_in - 60) * 1000;
    return spotifyToken;
  } catch (e) {
    return null;
  }
}

// Anonymous Spotify Access Token bootstrapped from public embed pages (Zero-Auth / Zero-Cost)
let spotifyAnonymousToken = null;
let spotifyAnonymousExpiry = 0;

async function getSpotifyAnonymousToken() {
  if (spotifyAnonymousToken && Date.now() < spotifyAnonymousExpiry - 60000) {
    return spotifyAnonymousToken;
  }
  try {
    const embedRes = await fetch('https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC', {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36' },
      signal: AbortSignal.timeout(5000)
    });
    if (!embedRes.ok) return null;
    const html = await embedRes.text();
    const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
    if (!m) return null;
    const nextData = JSON.parse(m[1]);
    const session = nextData.props?.pageProps?.state?.settings?.session;
    if (session && session.accessToken) {
      spotifyAnonymousToken = session.accessToken;
      spotifyAnonymousExpiry = session.accessTokenExpirationTimestampMs || (Date.now() + 3600000);
      return spotifyAnonymousToken;
    }
  } catch (e) {
    console.warn('Failed to bootstrap Spotify anonymous token:', e.message);
  }
  return null;
}

// Scrapes Spotify embed track metadata without credentials
async function fetchSpotifyEmbedTrack(id) {
  try {
    const url = `https://open.spotify.com/embed/track/${id}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
      signal: AbortSignal.timeout(4500)
    });
    if (!res.ok) return null;
    const html = await res.text();
    const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
    if (!m) return null;
    const json = JSON.parse(m[1]);
    const entity = json.props?.pageProps?.state?.data?.entity;
    if (!entity || !entity.name) return null;

    const images = entity.visualIdentity?.image || [];
    const artwork = images[images.length - 1]?.url || '';
    const artworkSmall = images[0]?.url || artwork;
    const artist = (entity.artists || []).map(a => a.name).join(', ') || 'Spotify Artist';
    const previewUrl = entity.audioPreview?.url || '';
    const previewParam = previewUrl ? `&preview=${encodeURIComponent(previewUrl)}` : '';

    return {
      id: `spotify_${entity.id}`,
      rawId: entity.id,
      spotifyId: entity.id,
      rawUrl: `https://open.spotify.com/track/${entity.id}`,
      title: entity.title || entity.name,
      artist,
      album: 'Spotify Release',
      artwork,
      artworkSmall,
      streamUrl: `/api/spotify-stream?id=${entity.id}&title=${encodeURIComponent(entity.title || entity.name)}&artist=${encodeURIComponent(artist)}&duration=${entity.duration || 0}${previewParam}`,
      previewUrl: previewUrl || undefined,
      duration: entity.duration || 0,
      genre: 'Spotify Hits',
      releaseDate: entity.releaseDate?.isoString || new Date().toISOString(),
      isFullLength: true,
      source: 'spotify',
      audioQuality: 'HQ'
    };
  } catch (e) {
    return null;
  }
}

// High-Performance Spotify Search: Official Client Credentials OR Public Pathfinder GraphQL
async function searchSpotify(query, limit = 15) {
  if (!query || !query.trim()) return [];

  // Engine 1: Official Client Credentials if configured
  const token = await getSpotifyToken();
  if (token) {
    try {
      const sUrl = `https://api.spotify.com/v1/search?q=${encodeURIComponent(query)}&type=track&limit=${limit}`;
      const res = await fetch(sUrl, {
        headers: { 'Authorization': `Bearer ${token}` },
        signal: AbortSignal.timeout(4500)
      });
      if (res.ok) {
        const json = await res.json();
        return (json.tracks?.items || []).map(formatSpotifyTrack).filter(Boolean);
      }
    } catch (e) {}
  }

  // Engine 2: Spotify Web Player Pathfinder GraphQL (Zero-Auth, 0 Credentials, 0 Cost)
  try {
    const anonToken = await getSpotifyAnonymousToken();
    if (anonToken) {
      const variables = {
        searchTerm: query,
        offset: 0,
        limit: Math.min(limit, 30),
        numberOfTopResults: 5,
        includeAudiobooks: false,
        includePreReleases: true,
        includeAlbumPreReleases: false,
        includeAuthors: false,
        includeEpisodeContentRatingsV2: false
      };
      const extensions = {
        persistedQuery: {
          version: 1,
          sha256Hash: 'eff59fa0a3d026b88b56fddbcf4bdfa16a186b8175a5c1a358c072e053c2e5b0'
        }
      };
      const params = new URLSearchParams({
        operationName: 'searchDesktop',
        variables: JSON.stringify(variables),
        extensions: JSON.stringify(extensions)
      });
      const url = `https://api-partner.spotify.com/pathfinder/v1/query?${params.toString()}`;
      const res = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${anonToken}`,
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'app-platform': 'WebPlayer'
        },
        signal: AbortSignal.timeout(5000)
      });
      if (res.ok) {
        const json = await res.json();
        const rawTracks = json.data?.searchV2?.tracksV2?.items || [];
        const formatted = rawTracks.map(item => {
          const t = item.item?.data;
          if (!t || !t.id) return null;
          const artistName = (t.artists?.items || []).map(a => a.profile?.name).filter(Boolean).join(', ') || 'Spotify Artist';
          const sources = t.albumOfTrack?.coverArt?.sources || [];
          const artwork = sources.find(s => s.width === 640)?.url || sources[0]?.url || '';
          const artworkSmall = sources.find(s => s.width === 64 || s.width === 300)?.url || artwork;
          const streamUrl = `/api/spotify-stream?id=${t.id}&title=${encodeURIComponent(t.name || '')}&artist=${encodeURIComponent(artistName)}&duration=${t.duration?.totalMilliseconds || 0}`;
          return {
            id: `spotify_${t.id}`,
            rawId: t.id,
            spotifyId: t.id,
            rawUrl: `https://open.spotify.com/track/${t.id}`,
            title: t.name || 'Unknown Track',
            artist: artistName,
            album: t.albumOfTrack?.name || 'Spotify Release',
            artwork,
            artworkSmall,
            streamUrl,
            previewUrl: streamUrl,
            duration: t.duration?.totalMilliseconds || 0,
            genre: 'Spotify Hits',
            releaseDate: new Date().toISOString(),
            isFullLength: true,
            source: 'spotify',
            audioQuality: 'HQ'
          };
        }).filter(Boolean);
        if (formatted.length > 0) return formatted;
      }
    }
  } catch (e) {
    console.warn('Pathfinder Spotify search error:', e.message);
  }

  return [];
}

// In-memory Server-Side Cache for Multi-API Search (10 min TTL)
const searchServerCache = new Map();
const SEARCH_CACHE_TTL = 10 * 60 * 1000;

// 1. Merged Multi-API Search endpoint (Audius + SoundCloud + TIDAL with library, date, duration & author filters)
app.get('/api/search', async (req, res) => {
  const query = (req.query.q || '').trim();
  const limit = Math.min(parseInt(req.query.limit, 10) || 30, 45);
  const offset = parseInt(req.query.offset, 10) || 0;
  const library = (req.query.library || 'all').toLowerCase(); // 'all', 'tidal', 'soundcloud', 'audius'
  const type = (req.query.type || 'track').toLowerCase(); // 'track', 'author', 'podcast'
  const period = (req.query.period || 'all').toLowerCase(); // 'all', '7d', 'month', 'year'
  const length = (req.query.length || 'any').toLowerCase(); // 'any', 'short', 'long'

  if (!query) return res.json({ results: [], total: 0, type });

  const cacheKey = `${query.toLowerCase()}__${limit}__${offset}__${library}__${type}__${period}__${length}`;
  const cached = searchServerCache.get(cacheKey);
  if (cached && (Date.now() - cached.timestamp < SEARCH_CACHE_TTL) && cached.data.results && cached.data.results.length > 0) {
    return res.json(cached.data);
  }

  try {
    const clientId = await getSoundCloudClientId().catch(() => null);

    // ==========================================
    // BRANCH 0: Search Playlists
    // ==========================================
    if (library === 'playlists' || type === 'playlist') {
      const qLower = query.toLowerCase();
      const matched = Array.from(playlistsCache.values()).filter(p => {
        if (p.isPublic === false) return false;
        return (p.title || '').toLowerCase().includes(qLower) ||
          (p.creatorName || '').toLowerCase().includes(qLower) ||
          (p.description || '').toLowerCase().includes(qLower) ||
          (p.tracks || []).some(t => (t.title || '').toLowerCase().includes(qLower) || (t.artist || '').toLowerCase().includes(qLower));
      });
      const playlistResults = matched.map(p => ({
        id: p.id,
        title: p.title,
        artist: p.creatorName || 'Musicfy Playlist',
        album: `${(p.tracks || []).length} tracks`,
        artwork: p.artworkUrl || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop',
        duration: (p.tracks || []).reduce((sum, t) => sum + (t.durationMs || 0), 0),
        source: 'Playlist',
        isPlaylist: true,
        trackCount: (p.tracks || []).length,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt
      }));
      return res.json({ results: playlistResults, total: playlistResults.length, type: 'playlist' });
    }

    // ==========================================
    // BRANCH 1: Search Authors / Artists
    // ==========================================
    if (type === 'author') {
      const audiusAuthorPromise = (async () => {
        if (library !== 'all' && library !== 'audius') return [];
        try {
          const url = `${AUDIUS_BASE}/v1/users/search?query=${encodeURIComponent(query)}&app_name=${APP_NAME}`;
          const response = await fetch(url, { headers: { 'Accept': 'application/json' }, signal: AbortSignal.timeout(4500) });
          if (!response.ok) return [];
          const json = await response.json();
          return (json.data || []).slice(0, 15).map(u => {
            const avatar = u.profile_picture ? (u.profile_picture['480x480'] || u.profile_picture['150x150'] || u.profile_picture['1000x1000']) : '';
            return {
              id: `au_artist_${u.id}`,
              name: u.name || u.handle || 'Audius Creator',
              avatar: avatar || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300&auto=format&fit=crop',
              source: 'audius',
              subtitle: `@${u.handle || 'audius'} • Audius Creator`
            };
          });
        } catch (e) {
          return [];
        }
      })();

      const scAuthorPromise = (async () => {
        if (library !== 'all' && library !== 'soundcloud') return [];
        try {
          const url = `https://api-v2.soundcloud.com/search/users?q=${encodeURIComponent(query)}&client_id=${clientId}&limit=15&offset=${offset}`;
          const response = await fetch(url, { signal: AbortSignal.timeout(4500) });
          if (!response.ok) return [];
          const json = await response.json();
          return (json.collection || []).map(u => {
            const avatar = u.avatar_url ? u.avatar_url.replace('-large.', '-t300x300.') : '';
            return {
              id: `sc_artist_${u.id}`,
              name: u.username || u.name || 'SoundCloud Artist',
              avatar: avatar || 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=300&auto=format&fit=crop',
              source: 'soundcloud',
              subtitle: `${(u.followers_count || 0).toLocaleString()} followers • SoundCloud`
            };
          });
        } catch (e) {
          return [];
        }
      })();

      const tidalAuthorPromise = (async () => {
        if (library !== 'all' && library !== 'tidal') return [];
        try {
          const url = `https://api.tidal.com/v1/search/artists?query=${encodeURIComponent(query)}&limit=15&offset=${offset}&countryCode=US`;
          const response = await fetch(url, {
            headers: {
              'x-tidal-token': TIDAL_TOKEN,
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            },
            signal: AbortSignal.timeout(4500)
          });
          if (response.ok) {
            const json = await response.json();
            const items = (json.items || []).map(a => {
              const pictureUrl = a.picture
                ? `https://resources.tidal.com/images/${a.picture.replace(/-/g, '/')}/320x320.jpg`
                : 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=320&auto=format&fit=crop';
              return {
                id: `td_artist_${a.id}`,
                name: a.name,
                avatar: pictureUrl,
                source: 'tidal',
                subtitle: 'Verified Artist • TIDAL'
              };
            });
            if (items.length > 0) return items;
          }
        } catch (e) {}
        return await searchTidalArtistsViaIsrc(query);
      })();

      const appleAuthorPromise = (async () => {
        if (library !== 'all' && library !== 'apple') return [];
        try {
          const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=musicArtist&limit=15`;
          const response = await fetch(url, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
            signal: AbortSignal.timeout(4500)
          });
          if (!response.ok) return [];
          const json = await response.json();
          return (json.results || []).map(a => ({
            id: `apple_art_${a.artistId}`,
            name: a.artistName,
            avatar: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=320&auto=format&fit=crop',
            source: 'apple',
            subtitle: a.primaryGenreName ? `${a.primaryGenreName} • Apple Music` : 'Verified Artist • Apple Music'
          }));
        } catch (e) {
          return [];
        }
      })();

const deezerAuthorPromise = (async () => {
        if (library !== 'all' && library !== 'deezer') return [];
        try {
          const url = `https://api.deezer.com/search/artist?q=${encodeURIComponent(query)}&limit=15`;
          const response = await fetch(url, { 
            headers: { 'Accept-Language': 'en-US,en;q=0.9', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
            signal: AbortSignal.timeout(4500) 
          });
          if (!response.ok) return [];
          const json = await response.json();
          return (json.data || []).map(a => ({
            id: `dz_artist_${a.id}`,
            name: a.name,
            avatar: a.picture_big || a.picture_medium || a.picture || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=320&auto=format&fit=crop',
            source: 'deezer',
            subtitle: `${(a.nb_fan || 0).toLocaleString()} fans • Deezer`
          }));
        } catch (e) {
          return [];
        }
      })();

      const spotifyAuthorPromise = (async () => {
        if (library !== 'all' && library !== 'spotify') return [];
        const token = await getSpotifyToken();
        if (token) {
          try {
            const res = await fetch(`https://api.spotify.com/v1/search?q=${encodeURIComponent(query)}&type=artist&limit=15`, {
              headers: { 'Authorization': `Bearer ${token}` },
              signal: AbortSignal.timeout(4500)
            });
            if (res.ok) {
              const json = await res.json();
              return (json.artists?.items || []).map(a => ({
                id: `spotify_art_${a.id}`,
                name: a.name,
                avatar: a.images?.[0]?.url || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=320&auto=format&fit=crop',
                source: 'spotify',
                subtitle: (a.genres && a.genres[0]) ? `${a.genres[0]} • Spotify` : 'Verified Artist • Spotify'
              }));
            }
          } catch (e) {}
        }

        // Pathfinder GraphQL anonymous search for artists
        try {
          const anonToken = await getSpotifyAnonymousToken();
          if (anonToken) {
            const variables = {
              searchTerm: query,
              offset: 0,
              limit: 15,
              numberOfTopResults: 5,
              includeAudiobooks: false,
              includePreReleases: true,
              includeAlbumPreReleases: false,
              includeAuthors: true,
              includeEpisodeContentRatingsV2: false
            };
            const extensions = {
              persistedQuery: {
                version: 1,
                sha256Hash: 'eff59fa0a3d026b88b56fddbcf4bdfa16a186b8175a5c1a358c072e053c2e5b0'
              }
            };
            const params = new URLSearchParams({
              operationName: 'searchDesktop',
              variables: JSON.stringify(variables),
              extensions: JSON.stringify(extensions)
            });
            const res = await fetch(`https://api-partner.spotify.com/pathfinder/v1/query?${params.toString()}`, {
              headers: {
                'Authorization': `Bearer ${anonToken}`,
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
                'app-platform': 'WebPlayer'
              },
              signal: AbortSignal.timeout(4500)
            });
            if (res.ok) {
              const json = await res.json();
              const items = json.data?.searchV2?.artists?.items || [];
              return items.map(a => {
                const d = a.data;
                if (!d || !d.profile?.name) return null;
                const id = d.uri?.split(':')?.[2] || '';
                const avatar = d.visuals?.avatarImage?.sources?.[0]?.url || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=320&auto=format&fit=crop';
                return {
                  id: `spotify_art_${id}`,
                  name: d.profile.name,
                  avatar,
                  source: 'spotify',
                  subtitle: 'Verified Artist • Spotify'
                };
              }).filter(Boolean);
            }
          }
        } catch (e) {}

        return [];
      })();

      const authorResults = await Promise.allSettled([audiusAuthorPromise, scAuthorPromise, tidalAuthorPromise, deezerAuthorPromise, appleAuthorPromise, spotifyAuthorPromise]);
      const auArtists = authorResults[0].status === 'fulfilled' ? authorResults[0].value : [];
      const scArtists = authorResults[1].status === 'fulfilled' ? authorResults[1].value : [];
      const tdArtists = authorResults[2].status === 'fulfilled' ? authorResults[2].value : [];
      const dzArtists = authorResults[3].status === 'fulfilled' ? authorResults[3].value : [];
      const appleArtists = authorResults[4].status === 'fulfilled' ? authorResults[4].value : [];
      const spotifyArtists = authorResults[5].status === 'fulfilled' ? authorResults[5].value : [];

      const mergedArtists = [];
      const seenNames = new Set();
      const maxLen = Math.max(tdArtists.length, scArtists.length, auArtists.length, dzArtists.length, appleArtists.length, spotifyArtists.length);
      for (let i = 0; i < maxLen; i++) {
        [tdArtists[i], appleArtists[i], spotifyArtists[i], dzArtists[i], scArtists[i], auArtists[i]].forEach(item => {
          if (item && item.name && !seenNames.has(item.name.toLowerCase())) {
            seenNames.add(item.name.toLowerCase());
            mergedArtists.push(item);
          }
        });
      }



      const filteredArtists = library !== 'all'
        ? mergedArtists.filter(item => (item.source || '').toLowerCase() === library)
        : mergedArtists;

      const authorResponse = { results: filteredArtists, resultCount: filteredArtists.length, type: 'author' };
      if (filteredArtists.length > 0) {
        searchServerCache.set(cacheKey, { timestamp: Date.now(), data: authorResponse });
      }
      return res.json(authorResponse);
    }

    // ==========================================
    // BRANCH 2: Search Tracks & Podcasts
    // ==========================================
    const searchQuery = type === 'podcast' ? `${query} podcast` : query;

    // A. Audius Search Promise
    const audiusPromise = (async () => {
      if (library !== 'all' && library !== 'audius') return [];
      try {
        const url = `${AUDIUS_BASE}/v1/tracks/search?query=${encodeURIComponent(searchQuery)}&limit=${limit}&offset=${offset}&app_name=${APP_NAME}`;
        const response = await fetch(url, { headers: { 'Accept': 'application/json' }, signal: AbortSignal.timeout(5000) });
        if (!response.ok) return [];
        const json = await response.json();
        return (json.data || []).map(formatAudiusTrack).filter(Boolean);
      } catch (e) {
        console.warn('Audius search fetch error:', e.message);
        return [];
      }
    })();

    // B. SoundCloud Search Promise
    const soundcloudPromise = (async () => {
      if (library !== 'all' && library !== 'soundcloud') return [];
      try {
        const scLimit = Math.min(limit * 2, 45);
        const url = `https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(searchQuery)}&client_id=${clientId}&limit=${scLimit}&offset=${offset}`;
        const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
        if (!response.ok) return [];
        const json = await response.json();
        return (json.collection || [])
          .map(formatSoundCloudTrack)
          .filter(Boolean)
          .slice(0, limit);
      } catch (e) {
        console.warn('SoundCloud search fetch error:', e.message);
        return [];
      }
    })();

    // C. TIDAL Developer API Search Promise
    const tidalPromise = (async () => {
      if (library !== 'all' && library !== 'tidal') return [];
      try {
        const url = `https://api.tidal.com/v1/search/tracks?query=${encodeURIComponent(searchQuery)}&limit=${limit}&offset=${offset}&countryCode=US`;
        const response = await fetch(url, {
          headers: {
            'x-tidal-token': TIDAL_TOKEN,
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
          },
          signal: AbortSignal.timeout(5000)
        });
        if (response.ok) {
          const json = await response.json();
          const items = (json.items || []).map(formatTidalTrack).filter(Boolean);
          if (items.length > 0) return items;
        }
      } catch (e) {
        console.warn('TIDAL search fetch error:', e.message);
      }
      return await searchTidalTracksViaIsrc(searchQuery, limit);
    })();

    // D. Deezer Search Promise (Feature 4)
    const deezerPromise = (async () => {
      if (library !== 'all' && library !== 'deezer') return [];
      try {
        const url = `https://api.deezer.com/search?q=${encodeURIComponent(searchQuery)}&limit=${limit}&offset=${offset}`;
        const response = await fetch(url, { 
          headers: { 'Accept-Language': 'en-US,en;q=0.9', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
          signal: AbortSignal.timeout(5000) 
        });
        if (!response.ok) return [];
        const json = await response.json();
        return (json.data || []).map(formatDeezerTrack).filter(Boolean);
      } catch (e) {
        console.warn('Deezer search fetch error:', e.message);
        return [];
      }
    })();

    // E. Apple Music Search Promise (iTunes Search API)
    const applePromise = (async () => {
      if (library !== 'all' && library !== 'apple') return [];
      try {
        const url = `https://itunes.apple.com/search?term=${encodeURIComponent(searchQuery)}&media=music&entity=song&limit=${limit}&offset=${offset}`;
        const response = await fetch(url, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
          },
          signal: AbortSignal.timeout(5000)
        });
        if (!response.ok) return [];
        const json = await response.json();
        return (json.results || []).map(formatAppleTrack).filter(Boolean);
      } catch (e) {
        console.warn('Apple Music search fetch error:', e.message);
        return [];
      }
    })();

    // F. Spotify Search Promise (Dual-Engine: Official API or Embed Scraper)
    const spotifyPromise = (async () => {
      if (library !== 'all' && library !== 'spotify') return [];
      try {
        return await searchSpotify(searchQuery, limit);
      } catch (e) {
        console.warn('Spotify search error:', e.message);
        return [];
      }
    })();

    // Execute in parallel with safety across all 6 libraries
    const trackResults = await Promise.allSettled([audiusPromise, soundcloudPromise, tidalPromise, deezerPromise, applePromise, spotifyPromise]);
    const audiusTracks = trackResults[0].status === 'fulfilled' ? trackResults[0].value : [];
    const soundcloudTracks = trackResults[1].status === 'fulfilled' ? trackResults[1].value : [];
    const tidalTracks = trackResults[2].status === 'fulfilled' ? trackResults[2].value : [];
    const deezerTracks = trackResults[3].status === 'fulfilled' ? trackResults[3].value : [];
    const appleTracks = trackResults[4].status === 'fulfilled' ? trackResults[4].value : [];
    const spotifyTracks = trackResults[5].status === 'fulfilled' ? trackResults[5].value : [];

    // Interleave/merge results seamlessly from requested libraries
    let merged = [];
    const maxLen = Math.max(audiusTracks.length, soundcloudTracks.length, tidalTracks.length, deezerTracks.length, appleTracks.length, spotifyTracks.length);
    for (let i = 0; i < maxLen; i++) {
      if (tidalTracks[i]) merged.push(tidalTracks[i]);
      if (appleTracks[i]) merged.push(appleTracks[i]);
      if (spotifyTracks[i]) merged.push(spotifyTracks[i]);
      if (deezerTracks[i]) merged.push(deezerTracks[i]);
      if (soundcloudTracks[i]) merged.push(soundcloudTracks[i]);
      if (audiusTracks[i]) merged.push(audiusTracks[i]);
    }

    // Apply Duration / Length Filter
    if (length === 'short') {
      merged = merged.filter(t => t.duration && t.duration < 300000); // < 5 mins
    } else if (length === 'long') {
      merged = merged.filter(t => t.duration && t.duration >= 300000); // >= 5 mins
    }

    // Apply Period Filter
    if (period !== 'all') {
      const now = Date.now();
      let maxAgeMs = Infinity;
      if (period === '7d') maxAgeMs = 7 * 24 * 60 * 60 * 1000;
      else if (period === 'month') maxAgeMs = 30 * 24 * 60 * 60 * 1000;
      else if (period === 'year') maxAgeMs = 365 * 24 * 60 * 60 * 1000;

      merged = merged.filter(t => {
        if (!t.releaseDate) return true;
        const releaseTime = new Date(t.releaseDate).getTime();
        return !isNaN(releaseTime) ? (now - releaseTime <= maxAgeMs) : true;
      });
    }

    // Enforce strict library filter if a specific library was requested
    if (library !== 'all') {
      merged = merged.filter(t => (t.source || '').toLowerCase() === library);
    }

    const trackResponse = { results: merged, resultCount: merged.length, type: 'track' };
    if (merged.length > 0) {
      searchServerCache.set(cacheKey, { timestamp: Date.now(), data: trackResponse });
    }
    return res.json(trackResponse);
  } catch (err) {
    console.error('Merged search error:', err.message);
    if (cached && cached.data) {
      return res.json(cached.data);
    }
    res.json({ results: [], resultCount: 0, error: err.message, type });
  }
});

// Direct SoundCloud audio streaming proxy with automatic HLS, DRM fallback & Progressive routing
app.get('/api/sc-stream', async (req, res) => {
  const { media_url, url, title, artist, duration } = req.query;
  const wantsJson = req.query.format === 'json' || (req.headers.accept && req.headers.accept.includes('application/json'));
  if (!media_url && !url && !title) return res.status(400).send('Missing audio stream url parameter');

  let fallbackTitle = (title || '').trim();
  let fallbackArtist = (artist || '').trim();
  let fallbackDuration = parseInt(duration, 10) || 0;

  try {
    let clientId = await getSoundCloudClientId();
    let streamFinalUrl = null;

    if (media_url && !String(media_url).includes('/preview/')) {
      let mediaResp = await fetch(`${media_url}${String(media_url).includes('?') ? '&' : '?'}client_id=${clientId}`, {
        signal: AbortSignal.timeout(4500)
      });
      if (mediaResp.status === 401 || mediaResp.status === 403) {
        clientId = await getSoundCloudClientId(true);
        mediaResp = await fetch(`${media_url}${String(media_url).includes('?') ? '&' : '?'}client_id=${clientId}`, {
          signal: AbortSignal.timeout(4500)
        });
      }
      if (mediaResp.ok) {
        const data = await mediaResp.json();
        if (data.url && !data.url.includes('/cbcs/') && !data.url.includes('/cenc/') && !data.url.includes('/preview/')) {
          streamFinalUrl = data.url;
        }
      }
    }

    if (!streamFinalUrl && url) {
      let resolveRes = await fetch(`https://api-v2.soundcloud.com/resolve?url=${encodeURIComponent(url)}&client_id=${clientId}`, {
        signal: AbortSignal.timeout(4500)
      });
      if (resolveRes.status === 401 || resolveRes.status === 403) {
        clientId = await getSoundCloudClientId(true);
        resolveRes = await fetch(`https://api-v2.soundcloud.com/resolve?url=${encodeURIComponent(url)}&client_id=${clientId}`, {
          signal: AbortSignal.timeout(4500)
        });
      }
      if (resolveRes.ok) {
        const trackData = await resolveRes.json();
        if (!fallbackTitle && trackData.title) fallbackTitle = trackData.title;
        if (!fallbackArtist && trackData.user) fallbackArtist = trackData.user.username || trackData.user.name || '';
        if (!fallbackDuration && trackData.duration) fallbackDuration = trackData.duration;

        if (trackData.policy !== 'SNIP' && trackData.policy !== 'BLOCK') {
          const transcodings = trackData.media?.transcodings || [];
          const trans =
            transcodings.find(tr => isUnencryptedTranscoding(tr) && (tr.format?.protocol || '').toLowerCase() === 'progressive') ||
            transcodings.find(tr => isUnencryptedTranscoding(tr)) ||
            null;
          if (trans) {
            const mRes = await fetch(`${trans.url}${trans.url.includes('?') ? '&' : '?'}client_id=${clientId}`, {
              signal: AbortSignal.timeout(4500)
            });
            if (mRes.ok) {
              const mData = await mRes.json();
              if (mData.url && !mData.url.includes('/cbcs/') && !mData.url.includes('/cenc/') && !mData.url.includes('/preview/')) {
                streamFinalUrl = mData.url;
              }
            }
          }
        }
      }
    }

    if (streamFinalUrl) {
      const isHls = streamFinalUrl.includes('.m3u8') || streamFinalUrl.includes('/hls') || streamFinalUrl.includes('playlist');
      if (wantsJson) {
        return res.json({
          streamUrl: streamFinalUrl,
          isHls,
          source: 'soundcloud',
          duration: fallbackDuration > 1000 ? Math.round(fallbackDuration / 1000) : fallbackDuration
        });
      }

      if (isHls) {
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Accept-Ranges', 'bytes');
        const hlsStream = m3u8(streamFinalUrl);
        hlsStream.on('error', (err) => {
          console.warn('HLS stream pipe error:', err.message);
          if (!res.headersSent) res.status(500).end();
        });
        return hlsStream.pipe(res);
      }

      return proxyAudioStream(req, res, streamFinalUrl, 'audio/mpeg');
    }

    // If SoundCloud only had DRM-encrypted / SNIP audio, derive metadata from permalink if needed and fall back to full-length resolver
    if (!fallbackTitle && url) {
      const slugMatch = String(url).match(/soundcloud\.com\/([^/]+)\/([^/?#]+)/i);
      if (slugMatch) {
        fallbackArtist = fallbackArtist || slugMatch[1].replace(/[-_]+/g, ' ');
        fallbackTitle = slugMatch[2].replace(/[-_]+/g, ' ');
      }
    }

    if (fallbackTitle || fallbackArtist) {
      return handleStreamResolution(req, res, 'soundcloud', '', fallbackTitle, fallbackArtist, fallbackDuration, null);
    }

    // Last resort scClient
    if (url) {
      const info = await scClient.getSongInfo(url);
      let stream;
      try {
        stream = await info.downloadProgressive();
      } catch (e1) {
        stream = await info.downloadHLS();
      }
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Accept-Ranges', 'bytes');
      return stream.pipe(res);
    }

    if (wantsJson) return res.status(404).json({ error: 'SoundCloud stream unavailable' });
    return res.status(404).send('SoundCloud stream unavailable');
  } catch (e) {
    console.error('SoundCloud stream proxy error:', e.message);
    if (fallbackTitle || fallbackArtist) {
      return handleStreamResolution(req, res, 'soundcloud', '', fallbackTitle, fallbackArtist, fallbackDuration, null);
    }
    if (!res.headersSent) {
      if (wantsJson) return res.status(500).json({ error: e.message });
      res.status(500).send('Streaming error: ' + e.message);
    }
  }
});

// Global In-Memory Stream Cache (3h TTL for YouTube URLs, 12h TTL for others, up to 2000 entries)
const streamResolverCache = new Map();
const STREAM_RESOLVER_CACHE_TTL = 12 * 60 * 60 * 1000;
const YOUTUBE_CACHE_TTL = 3 * 60 * 60 * 1000;

// Universal resilient Audio Proxy with Range support & clean MIME type
async function proxyAudioStream(req, res, targetUrl, mimeType = 'audio/mp4') {
  try {
    const headers = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    };
    if (req.headers.range) {
      headers['Range'] = req.headers.range;
    }
    const upstream = await fetch(targetUrl, {
      headers,
      signal: AbortSignal.timeout(10000)
    });

    if (!upstream.ok && upstream.status !== 206) {
      if (!res.headersSent) return res.status(upstream.status).send('Upstream audio unavailable');
      return;
    }

    res.status(upstream.status);
    res.set({
      'Content-Type': mimeType,
      'Accept-Ranges': 'bytes',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=3600'
    });

    if (upstream.headers.has('content-length')) {
      res.set('Content-Length', upstream.headers.get('content-length'));
    }
    if (upstream.headers.has('content-range')) {
      res.set('Content-Range', upstream.headers.get('content-range'));
    }

    const nodeStream = Readable.fromWeb(upstream.body);
    nodeStream.on('error', () => {});
    nodeStream.pipe(res);
  } catch (err) {
    if (!res.headersSent) {
      res.status(502).send('Streaming error: ' + err.message);
    }
  }
}

const STREAM_VARIANT_KEYWORDS = [
  'ultra slowed', 'super slowed', 'mega slowed', 'slowed',
  'sped up', 'reverb', 'remix', 'nightcore', 'bootleg',
  'mashup', 'acoustic', 'live', 'instrumental'
];

let ytDatacenterBlockedUntil = 0;

async function fetchYouTubeAudioViaInnertube(videoId) {
  try {
    const r = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X)'
      },
      body: JSON.stringify({
        videoId,
        context: {
          client: {
            clientName: 'IOS',
            clientVersion: '20.10.4',
            deviceModel: 'iPhone16,2',
            hl: 'en',
            gl: 'US'
          }
        }
      }),
      signal: AbortSignal.timeout(3500)
    });
    if (!r.ok) return null;
    const j = await r.json();
    const pStatus = j.playabilityStatus?.status;
    if (pStatus === 'LOGIN_REQUIRED') return { blocked: true };
    if (pStatus !== 'OK') return null;
    const adaptive = j.streamingData?.adaptiveFormats || [];
    const audioFormats = adaptive.filter(f => f.mimeType && f.mimeType.startsWith('audio/') && f.url);
    if (!audioFormats.length) return null;

    audioFormats.sort((a, b) => {
      const aMp4 = a.mimeType.includes('audio/mp4') ? 1 : 0;
      const bMp4 = b.mimeType.includes('audio/mp4') ? 1 : 0;
      if (aMp4 !== bMp4) return bMp4 - aMp4;
      return (b.bitrate || 0) - (a.bitrate || 0);
    });

    const chosen = audioFormats[0];
    const cleanMime = (chosen.mimeType || 'audio/mp4').split(';')[0].trim();
    return { url: chosen.url, mimeType: cleanMime };
  } catch (e) {
    return null;
  }
}

// High-Fidelity 1:1 Full-Length Studio Audio Resolver (SoundCloud Full Masters + Fast YouTube Innertube IOS + YTDL Fallback)
async function resolveFullLengthAudio(rawTitleOrClean, cleanTitleOrArtist, cleanArtistOrDur, maybeDur) {
  let rawTitle, cleanTitle, cleanArtist, targetDurationMs;
  if (arguments.length >= 4) {
    rawTitle = rawTitleOrClean || '';
    cleanTitle = cleanTitleOrArtist || '';
    cleanArtist = cleanArtistOrDur || '';
    targetDurationMs = maybeDur;
  } else {
    rawTitle = rawTitleOrClean || '';
    cleanTitle = rawTitleOrClean || '';
    cleanArtist = cleanTitleOrArtist || '';
    targetDurationMs = cleanArtistOrDur;
  }

  if (!cleanTitle && !rawTitle && !cleanArtist) return null;
  const targetSec = Math.round((parseInt(targetDurationMs, 10) || 0) / 1000);
  const rawLower = (rawTitle || cleanTitle).toLowerCase();
  const requestedVariants = STREAM_VARIANT_KEYWORDS.filter(v => rawLower.includes(v));
  const preservedTitle = (rawTitle || cleanTitle)
    .replace(/\s*[\(\[](?:official\s*(?:audio|video|music\s*video|lyric\s*video|visualizer)|lyrics?|audio|hd|4k|explicit|clean|remastered)[\)\]]/gi, '')
    .trim();
  const effectiveTitle = requestedVariants.length > 0 ? (preservedTitle || cleanTitle) : (cleanTitle || preservedTitle);
  const titleWords = (cleanTitle || effectiveTitle)
    .toLowerCase()
    .replace(/[^a-z0-9\s\u00C0-\u024F]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 2);

  // 1. Tier 1: SoundCloud Full-Length Studio Master Match (strictly unencrypted progressive MP3 or standard HLS)
  try {
    let key = await getSoundCloudClientId();
    const q = `${effectiveTitle} ${cleanArtist}`.trim();
    const scUrl = `https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(q)}&client_id=${key}&limit=10`;
    let res = await fetch(scUrl, { signal: AbortSignal.timeout(3500) });
    if (res.status === 401 || res.status === 403) {
      key = await getSoundCloudClientId(true);
      res = await fetch(`https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(q)}&client_id=${key}&limit=10`, {
        signal: AbortSignal.timeout(3500)
      });
    }
    if (res.ok) {
      const json = await res.json();
      const tracks = json.collection || [];
      const candidates = [];
      const relaxedScCandidates = [];

      for (const t of tracks) {
        if (t.policy === 'SNIP' || t.policy === 'BLOCK') continue;
        const durSec = Math.round((t.duration || 0) / 1000);
        if (durSec < 45 || durSec > 900) continue;

        const tTitle = (t.title || '').toLowerCase();
        if (tTitle.includes('1 hour') || tTitle.includes('10 hour') || tTitle.includes('tribute') || tTitle.includes('reaction') || tTitle.includes('tutorial')) {
          continue;
        }

        const trans =
          t.media?.transcodings?.find(m => isUnencryptedTranscoding(m) && (m.format?.protocol || '').toLowerCase() === 'progressive') ||
          t.media?.transcodings?.find(m => isUnencryptedTranscoding(m) && (m.format?.mime_type || '').includes('audio/mp4')) ||
          t.media?.transcodings?.find(m => isUnencryptedTranscoding(m));

        if (!trans) continue;

        // Collect relaxed SoundCloud full-length fallback if title words match
        const scWordHits = titleWords.length > 0 ? titleWords.filter(w => tTitle.includes(w)).length : 1;
        const scWordRatio = titleWords.length > 0 ? scWordHits / titleWords.length : 1;
        if (durSec <= 600 && (scWordRatio >= 0.6 || tTitle.includes((cleanTitle || effectiveTitle).toLowerCase()))) {
          let rScore = targetSec > 0 ? -Math.abs(durSec - targetSec) : 0;
          if (requestedVariants.length > 0 && requestedVariants.some(v => tTitle.includes(v))) rScore += 200;
          if (requestedVariants.length === 0 && !STREAM_VARIANT_KEYWORDS.some(v => tTitle.includes(v))) rScore += 150;
          relaxedScCandidates.push({
            title: t.title,
            durSec,
            score: rScore,
            trans
          });
        }

        // Strict variant & duration checks
        const unrequestedVariant = STREAM_VARIANT_KEYWORDS.some(v => !requestedVariants.includes(v) && tTitle.includes(v));
        if (unrequestedVariant) continue;
        if (requestedVariants.length > 0 && !requestedVariants.some(v => tTitle.includes(v))) continue;
        if (targetSec > 30 && Math.abs(durSec - targetSec) > Math.max(25, Math.round(targetSec * 0.25))) continue;

        candidates.push({
          title: t.title,
          durSec,
          diff: targetSec > 0 ? Math.abs(durSec - targetSec) : 0,
          trans
        });
      }

      if (candidates.length > 0) {
        candidates.sort((a, b) => a.diff - b.diff);
        for (const best of candidates.slice(0, 3)) {
          const mRes = await fetch(`${best.trans.url}${best.trans.url.includes('?') ? '&' : '?'}client_id=${key}`, {
            signal: AbortSignal.timeout(3000)
          });
          if (mRes.ok) {
            const mData = await mRes.json();
            if (mData.url && !mData.url.includes('/cbcs/') && !mData.url.includes('/cenc/') && !mData.url.includes('/preview/')) {
              return {
                source: 'soundcloud',
                title: best.title,
                durationSec: best.durSec,
                protocol: best.trans.format?.protocol,
                isHls: best.trans.format?.protocol === 'hls' || mData.url.includes('.m3u8'),
                mimeType: 'audio/mpeg',
                streamUrl: mData.url
              };
            }
          }
        }
      }

      // Hold relaxed SoundCloud matches in outer scope if YouTube fails on datacenter IPs
      var savedRelaxedSc = relaxedScCandidates.sort((a, b) => b.score - a.score);
      var savedScKey = key;
    }
  } catch (scErr) {}

  // 2. Tier 2: YouTube Full Audio via Fast Innertube IOS Client (+ capped 3.5s ytdl-core backup)
  if (Date.now() >= ytDatacenterBlockedUntil) {
    try {
      const queries = [];
      if (effectiveTitle && cleanArtist) {
        queries.push(`${effectiveTitle} ${cleanArtist}`.trim());
        queries.push(`${effectiveTitle} ${cleanArtist} audio`.trim());
      }
      if (effectiveTitle) {
        queries.push(effectiveTitle.trim());
      }

      const candidates = [];
      const seenVids = new Set();

      for (const q of queries.slice(0, 2)) {
        const searchUrl = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q);
        const sRes = await fetch(searchUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept-Language': 'en-US,en;q=0.9'
          },
          signal: AbortSignal.timeout(3500)
        });
        if (!sRes.ok) continue;
        const html = await sRes.text();
        const m = html.match(/var ytInitialData = ({[\s\S]*?});<\/script>/);
        if (!m) continue;

        const data = JSON.parse(m[1]);
        const contents = data.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents?.[0]?.itemSectionRenderer?.contents || [];
        for (const c of contents) {
          const vr = c.videoRenderer;
          if (!vr || !vr.videoId || !vr.lengthText?.simpleText) continue;
          if (seenVids.has(vr.videoId)) continue;
          seenVids.add(vr.videoId);

          const durParts = vr.lengthText.simpleText.split(':').map(Number);
          let sec = 0;
          if (durParts.length === 2) sec = durParts[0] * 60 + durParts[1];
          else if (durParts.length === 3) sec = durParts[0] * 3600 + durParts[1] * 60 + durParts[2];

          const minSec = (targetSec > 0 && targetSec < 50) ? 25 : 45;
          if (sec < minSec || sec > 900) continue;

          const vTitle = vr.title?.runs?.[0]?.text || '';
          const vLower = vTitle.toLowerCase();
          if (vLower.includes('1 hour') || vLower.includes('10 hour') || vLower.includes('reaction') || vLower.includes('tutorial') || vLower.includes('type beat')) {
            continue;
          }

          let score = 0;
          if (titleWords.length > 0) {
            const hits = titleWords.filter(w => vLower.includes(w)).length;
            const ratio = hits / titleWords.length;
            if (ratio < 0.5 && !vLower.includes((cleanTitle || effectiveTitle).toLowerCase())) continue;
            score += Math.round(ratio * 40);
          }
          if (cleanArtist && vLower.includes(cleanArtist.toLowerCase())) {
            score += 15;
          }
          for (const v of requestedVariants) {
            if (vLower.includes(v)) score += 30;
            else score -= 10;
          }
          for (const v of ['slowed', 'sped up', 'nightcore', '8d audio', 'chopped']) {
            if (!requestedVariants.includes(v) && vLower.includes(v)) {
              score -= 35;
            }
          }
          if (targetSec > 30) {
            const diff = Math.abs(sec - targetSec);
            if (diff <= 10) score += 60;
            else if (diff <= Math.max(25, Math.round(targetSec * 0.25))) score += 35;
            else score -= Math.min(40, Math.round(diff / 5));
          }

          candidates.push({ videoId: vr.videoId, title: vTitle, sec, score });
          if (candidates.length >= 10) break;
        }
        if (candidates.length >= 3) break;
      }

      candidates.sort((a, b) => b.score - a.score);

      let dcBlocked = false;
      for (const cand of candidates.slice(0, 2)) {
        const iosAudio = await fetchYouTubeAudioViaInnertube(cand.videoId);
        if (iosAudio && iosAudio.blocked) {
          ytDatacenterBlockedUntil = Date.now() + 10 * 60 * 1000;
          dcBlocked = true;
          break;
        }
        if (iosAudio && iosAudio.url) {
          return {
            source: 'youtube',
            title: cand.title,
            durationSec: cand.sec,
            protocol: 'progressive',
            isHls: false,
            mimeType: iosAudio.mimeType || 'audio/mp4',
            streamUrl: iosAudio.url
          };
        }
      }

      // Capped backup: ytdl-core (3.5s hard cap, skipped immediately if datacenter blocked)
      if (!dcBlocked && candidates.length > 0) {
        const ytdl = await getYtdl();
        if (ytdl) {
          const cand = candidates[0];
          try {
            const info = await Promise.race([
              ytdl.getInfo(cand.videoId),
              new Promise((_, reject) => setTimeout(() => reject(new Error('ytdl timeout')), 3500))
            ]);
            const audioFormats = (info.formats || []).filter(f => !f.hasVideo && f.hasAudio && f.url);
            if (audioFormats.length > 0) {
              audioFormats.sort((a, b) => (b.audioBitrate || 0) - (a.audioBitrate || 0));
              return {
                source: 'youtube',
                title: cand.title,
                durationSec: cand.sec,
                protocol: 'progressive',
                isHls: false,
                mimeType: 'audio/mp4',
                streamUrl: audioFormats[0].url
              };
            }
          } catch (_) {}
        }
      }
    } catch (ytErr) {
      console.warn('YouTube full audio resolve error:', ytErr.message);
    }
  }

  // 3. Tier 3: Relaxed SoundCloud Full-Length Fallback (works reliably from cloud datacenter IPs)
  if (typeof savedRelaxedSc !== 'undefined' && savedRelaxedSc.length > 0) {
    for (const best of savedRelaxedSc.slice(0, 2)) {
      try {
        const mRes = await fetch(`${best.trans.url}${best.trans.url.includes('?') ? '&' : '?'}client_id=${savedScKey}`, {
          signal: AbortSignal.timeout(3000)
        });
        if (mRes.ok) {
          const mData = await mRes.json();
          if (mData.url && !mData.url.includes('/cbcs/') && !mData.url.includes('/cenc/') && !mData.url.includes('/preview/')) {
            return {
              source: 'soundcloud',
              title: best.title,
              durationSec: best.durSec,
              protocol: best.trans.format?.protocol,
              isHls: best.trans.format?.protocol === 'hls' || mData.url.includes('.m3u8'),
              mimeType: 'audio/mpeg',
              streamUrl: mData.url
            };
          }
        }
      } catch (_) {}
    }
  }

  return null;
}

// Proxy endpoint for IP-locked YouTube audio URLs resolved on server
app.get('/api/stream-proxy', async (req, res) => {
  const key = (req.query.key || '').trim().toLowerCase();
  if (!key) return res.status(400).send('Missing key parameter');
  const cached = streamResolverCache.get(key);
  const ttl = cached?.source === 'youtube' ? YOUTUBE_CACHE_TTL : STREAM_RESOLVER_CACHE_TTL;
  if (cached && (Date.now() - cached.ts < ttl) && cached.url) {
    return proxyAudioStream(req, res, cached.url, cached.mimeType || 'audio/mp4');
  }
  return res.status(404).send('Stream proxy entry expired or not found');
});

// Unified Full-Length Audio Resolver Dispatcher with Preview Safeguard
async function handleStreamResolution(req, res, serviceName, cleanId, title, artist, duration, preview) {
  const rawTitle = (title || '').trim();
  const cleanTitle = rawTitle.replace(/\s*[\(\[].*?[\)\]]/g, '').trim() || rawTitle;
  const cleanArtist = (artist || '').split(',')[0].split('&')[0].trim();
  const cacheKey = `${serviceName}_${cleanId || ((rawTitle || cleanTitle) + '__' + cleanArtist)}`.toLowerCase();

  const wantsJson = req.query.format === 'json' || (req.headers.accept && req.headers.accept.includes('application/json'));

  // 1. In-Memory Cache hit (0ms)
  const cached = streamResolverCache.get(cacheKey);
  const cacheTtl = cached?.source === 'youtube' ? YOUTUBE_CACHE_TTL : STREAM_RESOLVER_CACHE_TTL;
  if (cached && (Date.now() - cached.ts < cacheTtl)) {
    if (wantsJson) {
      if (cached.source === 'youtube') {
        return res.json({
          streamUrl: `/api/stream-proxy?key=${encodeURIComponent(cacheKey)}`,
          isHls: false,
          proxied: true,
          source: 'youtube',
          duration: cached.duration || 0
        });
      }
      return res.json({ streamUrl: cached.url, isHls: cached.isHls, duration: cached.duration || 0, source: cached.source });
    }
    if (cached.source === 'youtube') {
      return proxyAudioStream(req, res, cached.url, cached.mimeType || 'audio/mp4');
    }
    return res.redirect(cached.url);
  }

  // 2. PRIMARY: Resolve Full-Length Studio Audio Master (>= 45s, SoundCloud / YouTube)
  let fullMatch = null;
  if (rawTitle || cleanTitle || cleanArtist) {
    fullMatch = await resolveFullLengthAudio(rawTitle, cleanTitle, cleanArtist, duration);
  }

  if (fullMatch && fullMatch.streamUrl) {
    if (streamResolverCache.size >= 2000) {
      const firstKey = streamResolverCache.keys().next().value;
      if (firstKey) streamResolverCache.delete(firstKey);
    }
    streamResolverCache.set(cacheKey, {
      url: fullMatch.streamUrl,
      isHls: fullMatch.isHls,
      source: fullMatch.source,
      mimeType: fullMatch.mimeType || 'audio/mp4',
      duration: fullMatch.durationSec,
      ts: Date.now()
    });

    if (wantsJson) {
      if (fullMatch.source === 'youtube') {
        return res.json({
          streamUrl: `/api/stream-proxy?key=${encodeURIComponent(cacheKey)}`,
          isHls: false,
          proxied: true,
          duration: fullMatch.durationSec,
          source: 'youtube'
        });
      }
      return res.json({
        streamUrl: fullMatch.streamUrl,
        isHls: fullMatch.isHls,
        duration: fullMatch.durationSec,
        source: fullMatch.source
      });
    }

    if (fullMatch.source === 'youtube') {
      return proxyAudioStream(req, res, fullMatch.streamUrl, fullMatch.mimeType || 'audio/mp4');
    }
    return res.redirect(fullMatch.streamUrl);
  }

  // 3. FALLBACK: Service-specific preview stream (only if full track couldn't be resolved)
  let fallbackUrl = preview && /^https?:\/\//i.test(preview) ? preview : null;

  if (!fallbackUrl && serviceName === 'spotify' && cleanId) {
    try {
      const spRes = await fetch(`https://open.spotify.com/embed/track/${cleanId}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
        signal: AbortSignal.timeout(2500)
      });
      if (spRes.ok) {
        const html = await spRes.text();
        const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
        if (m) {
          const spData = JSON.parse(m[1]);
          fallbackUrl = spData?.props?.pageProps?.state?.data?.entity?.audioPreview?.url || null;
        }
      }
    } catch (e) {}
  } else if (!fallbackUrl && serviceName === 'deezer' && cleanId) {
    try {
      const dzRes = await fetch(`https://api.deezer.com/track/${cleanId}`, { signal: AbortSignal.timeout(2500) });
      if (dzRes.ok) {
        const dzData = await dzRes.json();
        fallbackUrl = dzData.preview || null;
      }
    } catch (e) {}
  } else if (!fallbackUrl && serviceName === 'tidal' && cleanId) {
    try {
      const tdRes = await fetch(`https://api.tidal.com/v1/tracks/${cleanId}/previewurl?countryCode=US`, {
        headers: { 'x-tidal-token': TIDAL_TOKEN },
        signal: AbortSignal.timeout(2500)
      });
      if (tdRes.ok) {
        const tdData = await tdRes.json();
        fallbackUrl = tdData.url || null;
      }
    } catch (e) {}
  } else if (!fallbackUrl && serviceName === 'apple' && cleanId) {
    try {
      const itunesRes = await fetch(`https://itunes.apple.com/lookup?id=${cleanId}&entity=song`, { signal: AbortSignal.timeout(2500) });
      if (itunesRes.ok) {
        const d = await itunesRes.json();
        fallbackUrl = d.results?.[0]?.previewUrl || null;
      }
    } catch (e) {}
  }

  // Last-resort cross-library Deezer preview safety net so a track never returns 404
  if (!fallbackUrl && (cleanTitle || cleanArtist)) {
    try {
      const dzSearchRes = await fetch(`https://api.deezer.com/search?q=${encodeURIComponent((cleanTitle + ' ' + cleanArtist).trim())}&limit=1`, {
        signal: AbortSignal.timeout(2000)
      });
      if (dzSearchRes.ok) {
        const dzSearchJson = await dzSearchRes.json();
        fallbackUrl = dzSearchJson?.data?.[0]?.preview || null;
      }
    } catch (e) {}
  }

  if (fallbackUrl) {
    if (wantsJson) {
      return res.json({ streamUrl: fallbackUrl, isHls: false, isPreview: true });
    }
    if (serviceName === 'apple') {
      return proxyAudioStream(req, res, fallbackUrl, 'audio/mp4');
    }
    return res.redirect(fallbackUrl);
  }

  if (wantsJson) return res.status(404).json({ error: 'Stream not found' });
  return res.status(404).send('Audio stream not available');
}

// 1. Spotify Stream Resolver
app.get('/api/spotify-stream', async (req, res) => {
  const { id, preview, title, artist, duration } = req.query;
  const cleanId = (id || '').replace(/^spotify_/, '').trim();
  return handleStreamResolution(req, res, 'spotify', cleanId, title, artist, duration, preview);
});

// 2. Apple Music Stream Resolver
app.get('/api/apple-stream', async (req, res) => {
  const { id, preview, title, artist, duration } = req.query;
  const cleanId = (id || '').replace(/^apple_/, '').trim();
  return handleStreamResolution(req, res, 'apple', cleanId, title, artist, duration, preview);
});

// 3. Deezer Stream Resolver
app.get('/api/deezer-stream', async (req, res) => {
  const { id, preview, title, artist, duration } = req.query;
  const cleanId = (id || '').replace(/^dz_/, '').trim();
  return handleStreamResolution(req, res, 'deezer', cleanId, title, artist, duration, preview);
});

// 4. TIDAL Stream Resolver
app.get('/api/tidal-stream', async (req, res) => {
  const { id, preview, title, artist, duration } = req.query;
  const cleanId = (id || '').replace(/^td_/, '').trim();
  return handleStreamResolution(req, res, 'tidal', cleanId, title, artist, duration, preview);
});

// SoundCloud track info endpoint (enriches artwork and duration on demand)
app.get('/api/sc-info', async (req, res) => {
  const trackUrl = req.query.url;
  if (!trackUrl) return res.status(400).json({ error: 'Missing url parameter' });

  try {
    const clientId = await getSoundCloudClientId();
    const resolveRes = await fetch(`https://api-v2.soundcloud.com/resolve?url=${encodeURIComponent(trackUrl)}&client_id=${clientId}`);
    if (resolveRes.ok) {
      const info = await resolveRes.json();


    return res.json({
        title: info.title,
        artist: info.user ? (info.user.username || info.user.name) : 'SoundCloud Artist',
        artwork: info.artwork_url ? info.artwork_url.replace('-large.', '-t500x500.') : null,
        duration: info.duration || 180000,
        genre: info.genre || 'SoundCloud'
      });
    }

    const fallbackInfo = await scClient.getSongInfo(trackUrl);
    res.json({
      title: fallbackInfo.title,
      artist: fallbackInfo.author ? (fallbackInfo.author.name || fallbackInfo.author.username) : 'SoundCloud Artist',
      artwork: fallbackInfo.thumbnail || null,
      duration: fallbackInfo.duration || 180000,
      genre: fallbackInfo.genre || 'SoundCloud'
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Direct Audio Download Proxy (handles both Audius and SoundCloud streams safely)
app.get('/api/download', async (req, res) => {
  const { url, title, artist } = req.query;
  if (!url) return res.status(400).send('Missing download url');

  const cleanTitle = (title || 'track').replace(/[\\/:*?"<>|]/g, '');
  const cleanArtist = (artist || 'artist').replace(/[\\/:*?"<>|]/g, '');
  const filename = `${cleanArtist} - ${cleanTitle}.mp3`;

  try {
    let audioStream = null;

    if (url.includes('/api/sc-stream') || url.includes('soundcloud.com')) {
      const clientId = await getSoundCloudClientId();

      let streamFinalUrl = null;
      if (url.includes('media_url=')) {
        const mediaUrl = decodeURIComponent(url.split('media_url=')[1].split('&')[0]);
        const mRes = await fetch(`${mediaUrl}?client_id=${clientId}`);
        if (mRes.ok) {
          const mData = await mRes.json();
          streamFinalUrl = mData.url;
        }
      }

      if (!streamFinalUrl) {
        let permalink = url;
        if (url.includes('url=')) {
          permalink = decodeURIComponent(url.split('url=')[1].split('&')[0]);
        }
        const resolveRes = await fetch(`https://api-v2.soundcloud.com/resolve?url=${encodeURIComponent(permalink)}&client_id=${clientId}`);
        if (resolveRes.ok) {
          const trackData = await resolveRes.json();
          const trans = trackData.media && trackData.media.transcodings && trackData.media.transcodings[0];
          if (trans) {
            const mRes = await fetch(`${trans.url}?client_id=${clientId}`);
            if (mRes.ok) {
              const mData = await mRes.json();
              streamFinalUrl = mData.url;
            }
          }
        }
      }

      if (streamFinalUrl) {
        if (streamFinalUrl.includes('.m3u8') || streamFinalUrl.includes('playlist')) {
          audioStream = m3u8(streamFinalUrl);
        } else {
          const resp = await fetch(streamFinalUrl);
          audioStream = Readable.fromWeb(resp.body);
        }
      } else {
        // Fallback to scraper
        let realUrl = url;
        if (url.includes('url=')) realUrl = decodeURIComponent(url.split('url=')[1].split('&')[0]);
        const info = await scClient.getSongInfo(realUrl);
        try {
          audioStream = await info.downloadProgressive();
        } catch (e1) {
          audioStream = await info.downloadHLS();
        }
      }
    } else {
      // Audius, TIDAL, or direct stream URL
      let targetUrl = url;
      if (url.startsWith('/api/')) {
        targetUrl = `http://localhost:${PORT}${url}`;
      }
      const audioResp = await fetch(targetUrl, { redirect: 'follow' });
      if (!audioResp.ok) throw new Error(`Audio fetch failed: ${audioResp.statusText}`);
      audioStream = Readable.fromWeb(audioResp.body);
    }

    if (!audioStream) {
      throw new Error('Unable to resolve audio source stream');
    }

    // ONLY set attachment headers after stream is successfully established!
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"; filename*=UTF-8''${encodeURIComponent(filename)}`);
    res.setHeader('Content-Type', 'audio/mpeg');

    audioStream.pipe(res);
  } catch (err) {
    console.error('Download proxy error:', err.message);
    if (!res.headersSent) {
      res.status(502).json({ error: 'Download failed: ' + err.message });
    }
  }
});

// 2. Rich Homepage feed powered by Audius Trending, Underground, and Genres
app.get('/api/home-feed', async (req, res) => {
  try {
    const fetchTrendingCategory = async (params) => {
      try {
        const url = `${AUDIUS_BASE}/v1/tracks/trending?app_name=${APP_NAME}&${params}`;
        const response = await fetch(url);
        const json = await response.json();
        return (json.data || []).map(formatAudiusTrack).filter(Boolean);
      } catch (e) {
        return [];
      }
    };

    const fetchUnderground = async (limit = 8) => {
      try {
        const url = `${AUDIUS_BASE}/v1/tracks/trending/underground?app_name=${APP_NAME}&limit=${limit}`;
        const response = await fetch(url);
        const json = await response.json();
        return (json.data || []).map(formatAudiusTrack).filter(Boolean);
      } catch (e) {
        return [];
      }
    };

    const fetchPodcasts = async (limit = 8) => {
      try {
        const clientId = await getSoundCloudClientId();
        const scRes = await fetch(`https://api-v2.soundcloud.com/search/tracks?q=podcast&client_id=${clientId}&limit=16`);
        if (!scRes.ok) return [];
        const json = await scRes.json();
        return (json.collection || []).map(formatSoundCloudTrack).filter(Boolean).slice(0, limit);
      } catch (e) {
        return [];
      }
    };

    const timeRanges = ['week', 'month', 'allTime'];
    const randomTime = () => timeRanges[Math.floor(Math.random() * timeRanges.length)];
    const genres = ['Pop', 'Electronic', 'Hip-Hop/Rap', 'Alternative', 'R&B/Soul', 'House', 'Techno', 'Rock'];
    const randomGenre = () => genres[Math.floor(Math.random() * genres.length)];

    // Parallel fetch for homepage sections with dynamic randomized seeds
    const [quickPicks, trendingHits, chillVibes, topCharts, workoutBeats, podcasts] = await Promise.all([
      fetchTrendingCategory(`limit=12&time=${randomTime()}`).then(arr => arr.sort(() => 0.5 - Math.random()).slice(0, 6)),
      fetchTrendingCategory(`limit=20&time=${randomTime()}`).then(arr => arr.sort(() => 0.5 - Math.random()).slice(0, 10)),
      fetchTrendingCategory(`genre=${randomGenre()}&limit=12`).then(arr => arr.sort(() => 0.5 - Math.random()).slice(0, 8)),
      fetchUnderground(16).then(arr => arr.sort(() => 0.5 - Math.random()).slice(0, 8)),
      fetchTrendingCategory(`genre=${randomGenre()}&limit=12`).then(arr => arr.sort(() => 0.5 - Math.random()).slice(0, 8)),
      fetchPodcasts(8)
    ]);

    res.json({
      quickPicks,
      trendingHits,
      chillVibes,
      topCharts,
      workoutBeats,
      podcasts
    });
  } catch (err) {
    console.error('Home feed error:', err.message);
    res.status(500).json({ error: 'Failed to load home feed' });
  }
});

// In-memory Server-Side Cache for Author Catalogs (15 min TTL)
const artistServerCache = new Map();
const ARTIST_CACHE_TTL = 15 * 60 * 1000;

// 3. Merged Multi-Library Artist Catalog & Versions Endpoint (TIDAL + Audius + SoundCloud)
app.get('/api/artist', async (req, res) => {
  const artist = (req.query.name || '').trim();
  const limit = Math.min(parseInt(req.query.limit, 10) || 50, 100);
  const library = (req.query.library || 'all').toLowerCase();
  const trackName = (req.query.trackName || '').trim();

  if (!artist) {
    return res.json({ artist: '', avatar: null, library, trackName: null, results: [], counts: { total: 0, tidal: 0, apple: 0, spotify: 0, deezer: 0, audius: 0, soundcloud: 0 } });
  }

  const cacheKey = `${artist.toLowerCase()}__${library}__${trackName.toLowerCase()}`;
  const cached = artistServerCache.get(cacheKey);
  if (cached && (Date.now() - cached.timestamp < ARTIST_CACHE_TTL) && cached.data.results && cached.data.results.length > 0) {
    return res.json(cached.data);
  }

  try {
    const clientId = await getSoundCloudClientId().catch(() => null);
    let artistAvatar = null;
    let tidalArtistId = null;
    let audiusUserId = null;
    let appleArtistId = null;

    // Fast profile lookup to retrieve artist avatar and IDs across TIDAL & Audius
    await Promise.all([
      (async () => {
        try {
          const tidalSearchUrl = `https://api.tidal.com/v1/search/artists?query=${encodeURIComponent(artist)}&limit=1&countryCode=US`;
          const response = await fetch(tidalSearchUrl, {
            headers: {
              'x-tidal-token': TIDAL_TOKEN,
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            },
            signal: AbortSignal.timeout(4500)
          });
          if (response.ok) {
            const json = await response.json();
            const a = (json.items || [])[0];
            if (a) {
              tidalArtistId = a.id;
              if (a.picture) {
                artistAvatar = `https://resources.tidal.com/images/${a.picture.replace(/-/g, '/')}/320x320.jpg`;
              }
            }
          }
          if (!tidalArtistId) {
            const isrcArtists = await searchTidalArtistsViaIsrc(artist);
            const best = isrcArtists.find(x => x.name.toLowerCase() === artist.toLowerCase()) || isrcArtists[0];
            if (best && best.rawId) {
              tidalArtistId = best.rawId;
              if (best.avatar && !artistAvatar) artistAvatar = best.avatar;
            }
          }
        } catch (e) {}
      })(),
      (async () => {
        try {
          const audiusUserUrl = `${AUDIUS_BASE}/v1/users/search?query=${encodeURIComponent(artist)}&app_name=${APP_NAME}`;
          const response = await fetch(audiusUserUrl, {
            headers: { 'Accept': 'application/json' },
            signal: AbortSignal.timeout(4500)
          });
          if (response.ok) {
            const json = await response.json();
            const u = (json.data || [])[0];
            if (u) {
              audiusUserId = u.id;
              if (!artistAvatar && u.profile_picture) {
                artistAvatar = u.profile_picture['480x480'] || u.profile_picture['150x150'] || u.profile_picture['1000x1000'] || null;
              }
            }
          }
        } catch (e) {}
      })(),
      (async () => {
        try {
          const scUserUrl = `https://api-v2.soundcloud.com/search/users?q=${encodeURIComponent(artist)}&client_id=${clientId}&limit=1`;
          const response = await fetch(scUserUrl, { signal: AbortSignal.timeout(4500) });
          if (response.ok) {
            const json = await response.json();
            const u = (json.collection || [])[0];
            if (u && u.avatar_url && !u.avatar_url.includes('default_avatar')) {
              const scAvatar = u.avatar_url.replace('-large.', '-t300x300.');
              if (!artistAvatar) artistAvatar = scAvatar;
            }
          }
        } catch (e) {}
      })(),
      (async () => {
        try {
          const itunesArtistUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(artist)}&entity=musicArtist&limit=1`;
          const response = await fetch(itunesArtistUrl, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
            signal: AbortSignal.timeout(4500)
          });
          if (response.ok) {
            const json = await response.json();
            const a = (json.results || [])[0];
            if (a && a.artistId) {
              appleArtistId = a.artistId;
            }
          }
        } catch (e) {}
      })()
    ]);

    const searchQuery = trackName ? `${artist} ${trackName}` : artist;

    // 1. TIDAL Promise
    const tidalPromise = (async () => {
      if (library !== 'all' && library !== 'tidal') return [];
      try {
        let items = [];
        const seenIds = new Set();

        if (!trackName && tidalArtistId) {
          try {
            const topTracksUrl = `https://api.tidal.com/v1/artists/${tidalArtistId}/toptracks?limit=${limit}&countryCode=US`;
            const topResp = await fetch(topTracksUrl, {
              headers: {
                'x-tidal-token': TIDAL_TOKEN,
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
              },
              signal: AbortSignal.timeout(5000)
            });
            if (topResp.ok) {
              const topJson = await topResp.json();
              (topJson.items || []).forEach(t => {
                if (t && t.id && !seenIds.has(t.id)) {
                  seenIds.add(t.id);
                  items.push(t);
                }
              });
            }
          } catch (e) {}
        }

        // Search tracks for additional singles, collaborations, versions or remixes
        const searchTracksUrl = `https://api.tidal.com/v1/search/tracks?query=${encodeURIComponent(searchQuery)}&limit=${limit}&countryCode=US`;
        const searchResp = await fetch(searchTracksUrl, {
          headers: {
            'x-tidal-token': TIDAL_TOKEN,
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
          },
          signal: AbortSignal.timeout(5000)
        });
        if (searchResp.ok) {
          const sJson = await searchResp.json();
          (sJson.items || []).forEach(t => {
            if (t && t.id && !seenIds.has(t.id)) {
              seenIds.add(t.id);
              items.push(t);
            }
          });
        }

        const formatted = items.map(formatTidalTrack).filter(Boolean);
        if (formatted.length === 0) {
          return await searchTidalTracksViaIsrc(searchQuery, limit);
        }
        return formatted;
      } catch (e) {
        return [];
      }
    })();

    // 2. Audius Promise
    const audiusPromise = (async () => {
      if (library !== 'all' && library !== 'audius') return [];
      try {
        let items = [];
        const seenIds = new Set();

        if (!trackName && audiusUserId) {
          try {
            const userTracksUrl = `${AUDIUS_BASE}/v1/users/${audiusUserId}/tracks?app_name=${APP_NAME}`;
            const utResp = await fetch(userTracksUrl, { signal: AbortSignal.timeout(5000) });
            if (utResp.ok) {
              const utJson = await utResp.json();
              (utJson.data || []).forEach(t => {
                if (t && t.id && !seenIds.has(t.id)) {
                  seenIds.add(t.id);
                  items.push(t);
                }
              });
            }
          } catch (e) {}
        }

        // Search tracks for catalog releases, remix productions & related tracks
        const sUrl = `${AUDIUS_BASE}/v1/tracks/search?query=${encodeURIComponent(searchQuery)}&limit=${limit}&app_name=${APP_NAME}`;
        const sResp = await fetch(sUrl, { signal: AbortSignal.timeout(5000) });
        if (sResp.ok) {
          const sJson = await sResp.json();
          (sJson.data || []).forEach(t => {
            if (t && t.id && !seenIds.has(t.id)) {
              seenIds.add(t.id);
              items.push(t);
            }
          });
        }

        return items.map(formatAudiusTrack).filter(Boolean);
      } catch (e) {
        return [];
      }
    })();

    // 3. SoundCloud Promise
    const soundcloudPromise = (async () => {
      if (library !== 'all' && library !== 'soundcloud') return [];
      try {
        const scLimit = Math.max(limit * 2, 50);
        const url = `https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(searchQuery)}&client_id=${clientId}&limit=${scLimit}`;
        const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
        if (!response.ok) return [];
        const json = await response.json();
        return (json.collection || [])
          .map(formatSoundCloudTrack)
          .filter(Boolean)
          .slice(0, limit);
      } catch (e) {
        return [];
      }
    })();

    // 4. Deezer Promise
    const deezerPromise = (async () => {
      if (library !== 'all' && library !== 'deezer') return [];
      try {
        const url = `https://api.deezer.com/search?q=${encodeURIComponent(searchQuery)}&limit=${limit}`;
        const response = await fetch(url, { 
          headers: { 'Accept-Language': 'en-US,en;q=0.9', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
          signal: AbortSignal.timeout(5000) 
        });
        if (!response.ok) return [];
        const json = await response.json();
        return (json.data || []).map(formatDeezerTrack).filter(Boolean);
      } catch (e) {
        return [];
      }
    })();

    // 5. Apple Music Promise
    const applePromise = (async () => {
      if (library !== 'all' && library !== 'apple') return [];
      try {
        let items = [];
        const seenIds = new Set();
        if (!trackName && appleArtistId) {
          try {
            const lookupUrl = `https://itunes.apple.com/lookup?id=${appleArtistId}&entity=song&limit=${limit}`;
            const lResp = await fetch(lookupUrl, {
              headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
              signal: AbortSignal.timeout(5000)
            });
            if (lResp.ok) {
              const lJson = await lResp.json();
              (lJson.results || []).filter(r => r.wrapperType === 'track').forEach(t => {
                if (t && t.trackId && !seenIds.has(t.trackId)) {
                  seenIds.add(t.trackId);
                  items.push(t);
                }
              });
            }
          } catch (e) {}
        }

        const sUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(searchQuery)}&media=music&entity=song&limit=${limit}`;
        const sResp = await fetch(sUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
          signal: AbortSignal.timeout(5000)
        });
        if (sResp.ok) {
          const sJson = await sResp.json();
          (sJson.results || []).forEach(t => {
            if (t && t.trackId && !seenIds.has(t.trackId)) {
              seenIds.add(t.trackId);
              items.push(t);
            }
          });
        }

        return items.map(formatAppleTrack).filter(Boolean);
      } catch (e) {
        return [];
      }
    })();

    // 6. Spotify Promise
    const spotifyPromise = (async () => {
      if (library !== 'all' && library !== 'spotify') return [];
      try {
        return await searchSpotify(searchQuery, limit);
      } catch (e) {
        return [];
      }
    })();

    const [tidalTracks, audiusTracks, scTracks, dzTracks, appleTracks, spotifyTracks] = await Promise.all([tidalPromise, audiusPromise, soundcloudPromise, deezerPromise, applePromise, spotifyPromise]);

    let merged = [];
    if (library === 'tidal') {
      merged = tidalTracks;
    } else if (library === 'audius') {
      merged = audiusTracks;
    } else if (library === 'soundcloud') {
      merged = scTracks;
    } else if (library === 'deezer') {
      merged = dzTracks;
    } else if (library === 'apple') {
      merged = appleTracks;
    } else if (library === 'spotify') {
      merged = spotifyTracks;
    } else {
      // Merged round-robin from all six sources
      const maxLen = Math.max(tidalTracks.length, scTracks.length, audiusTracks.length, dzTracks.length, appleTracks.length, spotifyTracks.length);
      for (let i = 0; i < maxLen; i++) {
        if (tidalTracks[i]) merged.push(tidalTracks[i]);
        if (appleTracks[i]) merged.push(appleTracks[i]);
        if (spotifyTracks[i]) merged.push(spotifyTracks[i]);
        if (dzTracks[i]) merged.push(dzTracks[i]);
        if (scTracks[i]) merged.push(scTracks[i]);
        if (audiusTracks[i]) merged.push(audiusTracks[i]);
      }
    }

    // De-duplicate tracks by track id
    const finalTracks = [];
    const seenIds = new Set();
    for (const t of merged) {
      if (!seenIds.has(t.id)) {
        seenIds.add(t.id);
        finalTracks.push(t);
      }
    }

    // If profile avatar was not found, pick highest quality artwork from artist releases
    if (!artistAvatar && finalTracks.length > 0) {
      const trackWithArt = finalTracks.find(t => t.artwork && !t.artwork.includes('placeholder'));
      if (trackWithArt) {
        artistAvatar = trackWithArt.artwork || trackWithArt.artworkSmall;
      }
    }

    const responseData = {
      artist,
      avatar: artistAvatar || null,
      library,
      trackName: trackName || null,
      results: finalTracks,
      counts: {
        total: finalTracks.length,
        tidal: tidalTracks.length,
        apple: appleTracks.length,
        spotify: spotifyTracks.length,
        deezer: dzTracks.length,
        audius: audiusTracks.length,
        soundcloud: scTracks.length
      }
    };

    if (finalTracks.length > 0) {
      artistServerCache.set(cacheKey, { timestamp: Date.now(), data: responseData });
    }

    return res.json(responseData);
  } catch (err) {
    console.error('API /api/artist error:', err);
    if (cached && cached.data) {
      return res.json(cached.data);
    }
    return res.json({
      artist,
      avatar: null,
      library,
      trackName: trackName || null,
      results: [],
      counts: { total: 0, tidal: 0, audius: 0, soundcloud: 0 }
    });
  }
});

// ==========================================
// 4. Persistent Playlists Management API (PostgreSQL / Supabase / JSON Fallback)
// ==========================================
const db = require('./services/db');
const PLAYLISTS_FILE = process.env.VERCEL
  ? path.join('/tmp', 'playlists.json')
  : path.join(BASE_DIR, 'playlists.json');

const playlistsCache = new Map();

const dbReadyPromise = db.initAndSeedPlaylists(playlistsCache, PLAYLISTS_FILE).catch((e) => {
  console.warn('[DB] Init fallback warning:', e.message);
  return db.getStorageMode();
});

app.get('/api/health', async (req, res) => {
  await dbReadyPromise;
  return res.json({
    ok: true,
    service: 'musicfy',
    version: '1.0.50',
    storage: db.getStorageMode(),
    playlistsCount: playlistsCache.size,
    uptimeSec: Math.round(process.uptime())
  });
});

// 1. GET /api/playlists - List & Search Playlists (with sorting: latest or modified)
app.get('/api/playlists', async (req, res) => {
  await dbReadyPromise;
  await db.refreshFromDb(playlistsCache);
  const { sort = 'latest', q = '', creatorId = '', mine = '', limit = 50 } = req.query;
  const queryLower = (q || '').trim().toLowerCase();
  const maxLimit = Math.min(parseInt(limit, 10) || 50, 100);

  let list = Array.from(playlistsCache.values()).map(p => {
    const title = p.title || p.name || 'Untitled Playlist';
    const artwork = p.artworkUrl || p.artwork || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80';
    return {
      ...p,
      title,
      name: title,
      artworkUrl: artwork,
      artwork,
      tracks: Array.isArray(p.tracks) ? p.tracks : []
    };
  });

  // Filter visibility:
  // If requesting user's own playlists (mine=true or creatorId provided without all=true)
  if ((mine === 'true' || req.query.onlyMine === 'true') && creatorId) {
    list = list.filter(p => p.creatorId === creatorId);
  } else if (creatorId && !queryLower && req.query.all !== 'true') {
    list = list.filter(p => p.creatorId === creatorId);
  } else {
    // Return all public playlists
    list = list.filter(p => p.isPublic !== false);
  }

  // Filter by search query if provided
  if (queryLower) {
    list = list.filter(p => {
      const matchTitle = (p.title || '').toLowerCase().includes(queryLower);
      const matchCreator = (p.creatorName || '').toLowerCase().includes(queryLower);
      const matchDesc = (p.description || '').toLowerCase().includes(queryLower);
      const matchTrack = (p.tracks || []).some(t =>
        (t.title || '').toLowerCase().includes(queryLower) ||
        (t.artist || '').toLowerCase().includes(queryLower)
      );
      return matchTitle || matchCreator || matchDesc || matchTrack;
    });
  }

  // Sort
  if (sort === 'modified') {
    list.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
  } else {
    // 'latest' by default: creation date descending
    list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }

  return res.json({
    success: true,
    total: list.length,
    playlists: list.slice(0, maxLimit)
  });
});

// 2. GET /api/playlists/:id - Get specific playlist (works for direct share links)
app.get('/api/playlists/:id', async (req, res) => {
  await dbReadyPromise;
  const { id } = req.params;
  let pl = playlistsCache.get(id);
  if (!pl) {
    await db.refreshFromDb(playlistsCache, true);
    pl = playlistsCache.get(id);
  }
  if (!pl) {
    return res.status(404).json({ success: false, error: 'Playlist not found' });
  }
  const title = pl.title || pl.name || 'Untitled Playlist';
  const artwork = pl.artworkUrl || pl.artwork || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80';
  const normalized = {
    ...pl,
    title,
    name: title,
    artworkUrl: artwork,
    artwork,
    tracks: Array.isArray(pl.tracks) ? pl.tracks : []
  };
  return res.json({ success: true, playlist: normalized, ...normalized });
});

// 3. POST /api/playlists - Create new playlist
app.post('/api/playlists', async (req, res) => {
  await dbReadyPromise;
  const title = (req.body?.title || req.body?.name || '').trim();
  const description = (req.body?.description || '').trim();
  const isPublic = req.body?.isPublic !== false;
  let creatorId = (req.body?.creatorId || req.body?.requesterId || '').trim();
  const creatorName = (req.body?.creatorName || 'Musicfy User').trim();
  const tracks = Array.isArray(req.body?.tracks) ? req.body.tracks : [];

  if (!title) {
    return res.status(400).json({ success: false, error: 'Playlist title is required' });
  }
  if (!creatorId) {
    creatorId = `user_${Math.random().toString(36).substr(2, 9)}`;
  }

  const id = `pl_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
  const now = Date.now();
  const trackList = Array.isArray(tracks) ? tracks : [];
  let artworkUrl = null;
  if (trackList.length > 0) {
    artworkUrl = trackList[0].artworkUrl || trackList[0].artwork || trackList[0].artworkSmall || null;
  }
  const defaultArt = artworkUrl || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80';

  const newPlaylist = {
    id,
    title,
    name: title,
    description,
    isPublic,
    creatorId,
    creatorName,
    artworkUrl: defaultArt,
    artwork: defaultArt,
    tracks: trackList,
    createdAt: now,
    updatedAt: now
  };

  playlistsCache.set(id, newPlaylist);
  await db.upsertPlaylist(newPlaylist);

  return res.status(201).json({ success: true, playlist: newPlaylist, ...newPlaylist });
});

// 4. PUT /api/playlists/:id - Update playlist details (rename, description, toggle public/private)
app.put('/api/playlists/:id', async (req, res) => {
  await dbReadyPromise;
  const { id } = req.params;
  const { title, name, description, isPublic, creatorId, tracks } = req.body || {};

  let pl = playlistsCache.get(id);
  if (!pl) {
    await db.refreshFromDb(playlistsCache, true);
    pl = playlistsCache.get(id);
  }
  if (!pl) {
    return res.status(404).json({ success: false, error: 'Playlist not found' });
  }

  // Permission Guard: Only the creator can modify their playlist
  if (creatorId && pl.creatorId && pl.creatorId !== creatorId) {
    return res.status(403).json({ success: false, error: 'Permission denied: You can only edit your own playlists' });
  }

  const finalTitle = (title || name || '').trim();
  if (finalTitle) {
    pl.title = finalTitle;
    pl.name = finalTitle;
  }
  if (description !== undefined) pl.description = description.trim();
  if (isPublic !== undefined) pl.isPublic = !!isPublic;
  if (Array.isArray(tracks)) {
    pl.tracks = tracks;
    if (tracks.length > 0) {
      const art = tracks[0].artworkUrl || tracks[0].artwork || tracks[0].artworkSmall;
      if (art) {
        pl.artworkUrl = art;
        pl.artwork = art;
      }
    }
  }
  pl.updatedAt = Date.now();

  playlistsCache.set(id, pl);
  await db.upsertPlaylist(pl);

  return res.json({ success: true, playlist: pl, ...pl });
});

// 5. POST /api/playlists/:id/tracks - Add a track to playlist
app.post('/api/playlists/:id/tracks', async (req, res) => {
  await dbReadyPromise;
  const { id } = req.params;
  const { track, playlistFallback, playlist } = req.body || {};
  const creatorId = req.body?.creatorId || req.body?.requesterId;

  if (!track || !track.id) {
    return res.status(400).json({ success: false, error: 'Valid track is required' });
  }

  let pl = playlistsCache.get(id);

  // Auto-restore playlist if created on another lambda instance or present in fallback
  const fallback = playlistFallback || playlist;
  if (!pl && fallback) {
    const title = fallback.title || fallback.name || 'My Playlist';
    const defaultArt = fallback.artworkUrl || fallback.artwork || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80';
    pl = {
      ...fallback,
      id,
      title,
      name: title,
      creatorId: fallback.creatorId || creatorId || 'user_anon',
      creatorName: fallback.creatorName || 'You',
      artworkUrl: defaultArt,
      artwork: defaultArt,
      tracks: Array.isArray(fallback.tracks) ? fallback.tracks : [],
      createdAt: fallback.createdAt || Date.now(),
      updatedAt: Date.now()
    };
    playlistsCache.set(id, pl);
    await db.upsertPlaylist(pl);
  }

  // Second fallback: refresh from cloud database
  if (!pl) {
    await db.refreshFromDb(playlistsCache, true);
    pl = playlistsCache.get(id);
  }

  if (!pl) {
    return res.status(404).json({ success: false, error: 'Playlist not found' });
  }

  // Permission Guard
  if (creatorId && pl.creatorId && pl.creatorId !== creatorId) {
    return res.status(403).json({ success: false, error: 'Permission denied: You can only modify your own playlists' });
  }

  if (!pl.tracks) pl.tracks = [];

  const exists = pl.tracks.some(t => t.id === track.id);
  if (!exists) {
    // Normalize track model
    const normalizedTrack = {
      id: track.id,
      title: track.title || 'Untitled Track',
      artist: track.artist || 'Unknown Artist',
      artwork: track.artwork || track.artworkSmall || track.artworkUrl || '',
      artworkSmall: track.artworkSmall || track.artwork || track.artworkUrl || '',
      artworkUrl: track.artworkUrl || track.artwork || track.artworkSmall || '',
      streamUrl: track.streamUrl || track.previewUrl || '',
      previewUrl: track.previewUrl || track.streamUrl || '',
      duration: track.duration || 0,
      source: track.source || 'Musicfy',
      album: track.album || ''
    };

    pl.tracks.push(normalizedTrack);
    const art = normalizedTrack.artwork || normalizedTrack.artworkUrl;
    if ((!pl.artworkUrl || pl.artworkUrl.includes('unsplash')) && art) {
      pl.artworkUrl = art;
      pl.artwork = art;
    }
    pl.updatedAt = Date.now();
    playlistsCache.set(id, pl);
    await db.upsertPlaylist(pl);
  }

  return res.json({ success: true, playlist: pl, added: !exists, ...pl });
});

// 6. DELETE /api/playlists/:id/tracks/:trackId - Remove track from playlist
app.delete('/api/playlists/:id/tracks/:trackId', async (req, res) => {
  await dbReadyPromise;
  const { id, trackId } = req.params;
  const creatorId = req.query.creatorId || req.body?.creatorId || req.body?.requesterId;

  let pl = playlistsCache.get(id);
  if (!pl) {
    await db.refreshFromDb(playlistsCache, true);
    pl = playlistsCache.get(id);
  }
  if (!pl) {
    return res.status(404).json({ success: false, error: 'Playlist not found' });
  }

  // Permission Guard
  if (creatorId && pl.creatorId && pl.creatorId !== creatorId) {
    return res.status(403).json({ success: false, error: 'Permission denied: You can only modify your own playlists' });
  }

  if (!pl.tracks) pl.tracks = [];
  const initialLen = pl.tracks.length;
  pl.tracks = pl.tracks.filter(t => t.id !== trackId);

  if (pl.tracks.length !== initialLen) {
    if (pl.tracks.length > 0) {
      const art = pl.tracks[0].artworkUrl || pl.tracks[0].artwork || pl.tracks[0].artworkSmall;
      if (art) {
        pl.artworkUrl = art;
        pl.artwork = art;
      }
    }
    pl.updatedAt = Date.now();
    playlistsCache.set(id, pl);
    await db.upsertPlaylist(pl);
  }

  return res.json({ success: true, playlist: pl, ...pl });
});

// 7. DELETE /api/playlists/:id - Delete playlist
app.delete('/api/playlists/:id', async (req, res) => {
  await dbReadyPromise;
  const { id } = req.params;
  const creatorId = req.query.creatorId || req.body?.creatorId || req.body?.requesterId;

  let pl = playlistsCache.get(id);
  if (!pl) {
    await db.refreshFromDb(playlistsCache, true);
    pl = playlistsCache.get(id);
  }
  if (!pl) {
    return res.status(404).json({ success: false, error: 'Playlist not found' });
  }

  // Permission Guard: cannot delete if not the creator
  if (creatorId && pl.creatorId && pl.creatorId !== creatorId) {
    return res.status(403).json({ success: false, error: 'Permission denied: You can only delete your own playlists' });
  }

  playlistsCache.delete(id);
  await db.deletePlaylist(id);

  return res.json({ success: true, message: 'Playlist deleted successfully' });
});

// 8. POST /api/playlists/sync - Sync local device playlists with server
app.post('/api/playlists/sync', async (req, res) => {
  await dbReadyPromise;
  await db.refreshFromDb(playlistsCache);
  const { creatorId, playlists } = req.body || {};
  let syncedCount = 0;

  if (Array.isArray(playlists)) {
    for (const p of playlists) {
      if (p && p.id) {
        const title = p.title || p.name || 'My Playlist';
        const defaultArt = p.artworkUrl || p.artwork || (p.tracks?.[0]?.artwork) || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80';
        const existing = playlistsCache.get(p.id);

        if (!existing) {
          const created = {
            ...p,
            id: p.id,
            title,
            name: title,
            isPublic: p.isPublic !== false,
            creatorId: p.creatorId || creatorId || 'user_anon',
            creatorName: p.creatorName || 'You',
            artworkUrl: defaultArt,
            artwork: defaultArt,
            tracks: Array.isArray(p.tracks) ? p.tracks : [],
            createdAt: p.createdAt || Date.now(),
            updatedAt: p.updatedAt || Date.now()
          };
          playlistsCache.set(p.id, created);
          await db.upsertPlaylist(created);
          syncedCount++;
        } else {
          // If already exists, update tracks and metadata if incoming has more tracks or is newer
          const incomingTracks = Array.isArray(p.tracks) ? p.tracks : [];
          const existingTracks = Array.isArray(existing.tracks) ? existing.tracks : [];
          const incomingUpdated = p.updatedAt || 0;
          const existingUpdated = existing.updatedAt || 0;

          if (incomingTracks.length >= existingTracks.length || incomingUpdated > existingUpdated) {
            existing.title = title;
            existing.name = title;
            if (p.description !== undefined) existing.description = p.description;
            if (p.isPublic !== undefined) existing.isPublic = !!p.isPublic;
            if (incomingTracks.length > 0) {
              existing.tracks = incomingTracks;
              const art = incomingTracks[0]?.artworkUrl || incomingTracks[0]?.artwork;
              if (art) {
                existing.artworkUrl = art;
                existing.artwork = art;
              }
            }
            existing.updatedAt = Math.max(incomingUpdated, Date.now());
            playlistsCache.set(p.id, existing);
            await db.upsertPlaylist(existing);
            syncedCount++;
          }
        }
      }
    }
  }

  const allList = Array.from(playlistsCache.values()).filter(p => {
    if (!p) return false;
    if (p.isPublic !== false) return true;
    if (creatorId && (p.creatorId === creatorId || p.creatorId === 'user_current_owner')) return true;
    return false;
  });

  return res.json({ success: true, synced: syncedCount, playlists: allList });
});

// 5. Lyrics API proxy (LRCLIB)
app.get('/api/lyrics', async (req, res) => {
  const { title, artist, duration } = req.query;
  if (!title || !artist) {
    return res.json({ lyrics: null });
  }

  try {
    const cleanTitle = title.replace(/\(.*?\)|\[.*?\]/g, '').trim();
    const cleanArtist = artist.split(',')[0].split('&')[0].trim();

    let url = `https://lrclib.net/api/get?artist_name=${encodeURIComponent(cleanArtist)}&track_name=${encodeURIComponent(cleanTitle)}`;
    if (duration) {
      url += `&duration=${Math.round(parseInt(duration, 10) / 1000)}`;
    }

    let response = await fetch(url, {
      headers: { 'User-Agent': 'Musicfy/1.0 (https://github.com/musicfy-player)' }
    });

    if (response.status === 404) {
      let searchResp = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(cleanArtist + ' ' + cleanTitle)}`, {
        headers: { 'User-Agent': 'Musicfy/1.0 (https://github.com/musicfy-player)' }
      });
      let list = searchResp.ok ? await searchResp.json() : [];
      if (!list || list.length === 0) {
        const trackResp = await fetch(`https://lrclib.net/api/search?track_name=${encodeURIComponent(cleanTitle)}`, {
          headers: { 'User-Agent': 'Musicfy/1.0 (https://github.com/musicfy-player)' }
        });
        if (trackResp.ok) list = await trackResp.json();
      }
      if (list && list.length > 0) {
        const durSec = duration ? Math.round(parseInt(duration, 10) / 1000) : 0;
        const best = list.find(item => item.syncedLyrics && durSec > 0 && Math.abs((item.duration || 0) - durSec) <= 8) || list[0];
        if (best.plainLyrics || best.syncedLyrics) {
          return res.json({
            lyrics: best.plainLyrics || best.syncedLyrics,
            synced: best.syncedLyrics || null
          });
        }
      }
      return res.json({ lyrics: null });
    }

    if (response.ok) {
      const data = await response.json();


    return res.json({
        lyrics: data.plainLyrics || data.syncedLyrics || null,
        synced: data.syncedLyrics || null
      });
    }

    res.json({ lyrics: null });
  } catch (err) {
    console.error('Lyrics fetch error:', err.message);
    res.json({ lyrics: null });
  }
});

// --- Test Bridge API (Antigravity <-> ZCode Collaboration) ---
const TEST_BRIDGE_DIR = path.join(BASE_DIR, '.test_bridge');
if (!fs.existsSync(TEST_BRIDGE_DIR)) {
  try { fs.mkdirSync(TEST_BRIDGE_DIR, { recursive: true }); } catch (e) {}
}

app.get('/api/test-bridge/pending', (req, res) => {
  const reqFile = path.join(TEST_BRIDGE_DIR, 'test_requests.json');
  if (fs.existsSync(reqFile)) {
    try {
      const data = JSON.parse(fs.readFileSync(reqFile, 'utf8'));
      return res.json({ status: 'ok', data });
    } catch (e) {
      return res.status(500).json({ error: 'Failed to read test requests' });
    }
  }
  res.json({ status: 'empty', data: null });
});

app.post('/api/test-bridge/results', express.json(), (req, res) => {
  const resFile = path.join(TEST_BRIDGE_DIR, 'test_results.json');
  try {
    fs.writeFileSync(resFile, JSON.stringify(req.body, null, 2), 'utf8');
    return res.json({ status: 'ok', message: 'Test results stored successfully' });
  } catch (e) {
    return res.status(500).json({ error: 'Failed to write test results' });
  }
});

app.get('/api/test-bridge/results', (req, res) => {
  const resFile = path.join(TEST_BRIDGE_DIR, 'test_results.json');
  if (fs.existsSync(resFile)) {
    try {
      const data = JSON.parse(fs.readFileSync(resFile, 'utf8'));
      return res.json({ status: 'ok', data });
    } catch (e) {
      return res.status(500).json({ error: 'Failed to read test results' });
    }
  }
  res.json({ status: 'empty', data: null });
});

// --- Spotify-style Canvas & YouTube Shorts Looping Music Video API ---
const CANVAS_CACHE_FILE = path.join(BASE_DIR, 'canvas_cache.json');
const CANVAS_MEDIA_DIR = path.join(BASE_DIR, 'public', 'canvas_media');
if (!fs.existsSync(CANVAS_MEDIA_DIR)) {
  fs.mkdirSync(CANVAS_MEDIA_DIR, { recursive: true });
}
const canvasCache = new Map();
let ytdlInstance = null;
async function getYtdl() {
  if (ytdlInstance) return ytdlInstance;
  try {
    const mod = await import('@distube/ytdl-core');
    const YtdlClass = mod.Ytdl || mod.default?.Ytdl;
    if (YtdlClass) {
      ytdlInstance = new YtdlClass();
    }
    return ytdlInstance;
  } catch (e) {
    console.warn('[YTDL] Dynamic import error:', e.message);
    return null;
  }
}


// Load cached canvases from disk
if (fs.existsSync(CANVAS_CACHE_FILE)) {
  try {
    const raw = fs.readFileSync(CANVAS_CACHE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    for (const [k, v] of Object.entries(parsed)) {
      canvasCache.set(k, v);
    }
    console.log(`[Canvas] Loaded ${canvasCache.size} cached visuals from disk.`);
  } catch (e) {
    console.warn('[Canvas] Could not read canvas cache:', e.message);
  }
}

function saveCanvasCache() {
  try {
    const obj = {};
    for (const [k, v] of canvasCache.entries()) {
      obj[k] = v;
    }
    fs.writeFileSync(CANVAS_CACHE_FILE, JSON.stringify(obj, null, 2), 'utf8');
  } catch (e) {
    console.warn('[Canvas] Could not save canvas cache:', e.message);
  }
}

function generateCanvasQueryCandidates(title, artist) {
  const queries = [];
  const rawTitle = (title || '').trim();
  const rawArtist = (artist || '').trim();

  let coreTitle = rawTitle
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

  let primaryArtist = rawArtist
    .replace(/,\s*.*/, '')
    .replace(/&.*/, '')
    .replace(/\s+feat\..*/i, '')
    .replace(/\s+ft\..*/i, '')
    .trim();

  if (coreTitle && primaryArtist) {
    queries.push(`${coreTitle} ${primaryArtist}`);
  }
  if (rawTitle && primaryArtist && rawTitle !== coreTitle) {
    queries.push(`${rawTitle} ${primaryArtist}`);
  }
  // Check if title has embedded artist "Artist - Song" or "Song - Artist"
  if (rawTitle.includes(' - ')) {
    const parts = rawTitle.split(' - ').map(p => p.trim());
    if (parts.length === 2) {
      queries.push(`${parts[1]} ${parts[0]}`);
      queries.push(`${parts[0]} ${parts[1]}`);
    }
  }
  if (coreTitle && !queries.includes(coreTitle)) {
    queries.push(coreTitle);
  }
  return [...new Set(queries.filter(Boolean))];
}

function extractAndCacheVideoInBackground(videoId) {
  if (!videoId || typeof videoId !== 'string') return;
  const filePath = path.join(CANVAS_MEDIA_DIR, `${videoId}.mp4`);
  if (fs.existsSync(filePath) && fs.statSync(filePath).size > 1000) return;

  extractShortStreamUrl(videoId).then(streamUrl => {
    if (!streamUrl) return;
    fetch(streamUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    }).then(r => {
      if (r.ok && r.body) {
        const fileStream = fs.createWriteStream(filePath);
        const nodeStream = Readable.fromWeb(r.body);
        nodeStream.on('error', () => {
          try { fileStream.destroy(); fs.unlinkSync(filePath); } catch (e) {}
        });
        fileStream.on('error', () => {
          try { fs.unlinkSync(filePath); } catch (e) {}
        });
        fileStream.on('finish', () => {
          console.log(`[Canvas] Proactively cached ${videoId}.mp4 to disk`);
        });
        nodeStream.pipe(fileStream);
      }
    }).catch(() => {});
  }).catch(() => {});
}

async function fetchSpotifyCanvasFromCDN(trackId) {
  try {
    const res = await fetch(`https://spotify-canva.vercel.app/api/canvas?trackId=${trackId}`, {
      signal: AbortSignal.timeout(2500)
    });
    if (!res.ok) return null;
    const data = await res.json();
    const c = data?.canvasesList?.[0];
    if (c && c.canvasUrl && c.canvasUrl.startsWith('https://canvaz.scdn.co/')) {
      return c.canvasUrl;
    }
  } catch (e) {}
  return null;
}

async function extractShortStreamUrl(videoIdOrUrl) {
  try {
    const ytdl = await getYtdl();
    if (!ytdl) return null;
    const vid = videoIdOrUrl.replace(/^.*(?:shorts\/|v=|\/)/, '').replace(/\.mp4$/i, '').trim();
    const targetUrl = `https://www.youtube.com/watch?v=${vid}`;
    const info = await ytdl.getInfo(targetUrl);
    const formats = info.formats.filter(f => f.hasVideo && (f.container === 'mp4' || (f.mimeType && f.mimeType.includes('video/mp4'))));
    const format = formats.find(f => f.qualityLabel?.includes('360')) ||
                   formats.find(f => f.qualityLabel?.includes('480')) ||
                   formats.find(f => f.qualityLabel?.includes('720')) ||
                   formats[0];
    return format?.url || null;
  } catch (e) {
    return null;
  }
}

async function searchYouTubeShorts(query) {
  try {
    const url = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(query);
    const r = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    });
    const text = await r.text();
    const shortsMatches = [...text.matchAll(/\/shorts\/([a-zA-Z0-9_-]{11})/g)];
    const shortsIds = [...new Set(shortsMatches.map(m => m[1]))];
    if (shortsIds.length > 0) return shortsIds[0];
    const vidMatches = [...text.matchAll(/"videoId":"([a-zA-Z0-9_-]{11})"/g)];
    const vidIds = [...new Set(vidMatches.map(m => m[1]))];
    return vidIds.length > 0 ? vidIds[0] : null;
  } catch (e) {
    return null;
  }
}

async function resolveYouTubeShortVideo(title, artist) {
  const candidates = generateCanvasQueryCandidates(title, artist);
  for (const q of candidates) {
    const searchQueries = [`${q} shorts`, `${q} #shorts`, `${q} official video`];
    for (const query of searchQueries) {
      try {
        const vid = await searchYouTubeShorts(query);
        if (vid && typeof vid === 'string' && vid.length === 11) {
          extractAndCacheVideoInBackground(vid);
          return vid;
        }
      } catch (e) {}
    }
  }
  return null;
}

// Media proxy/server for cached YouTube Shorts video loops
app.get('/api/canvas-media/:filename', async (req, res) => {
  const filename = req.params.filename;
  const filePath = path.join(CANVAS_MEDIA_DIR, filename);

  if (fs.existsSync(filePath) && fs.statSync(filePath).size > 1000) {
    return res.sendFile(filePath, (err) => {
      if (err && !res.headersSent) {
        if (err.statusCode === 416 || err.code === 'ERR_RANGE_NOT_SATISFIABLE') {
          return res.status(416).end();
        }
        res.status(err.status || 500).end();
      }
    });
  }

  const videoId = filename.replace(/\.mp4$/i, '');
  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return res.status(400).send('Invalid video id');
  }

  try {
    const streamUrl = await extractShortStreamUrl(videoId);
    if (!streamUrl) {
      return res.status(404).send('Stream not available');
    }

    const remoteRes = await fetch(streamUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });
    if (!remoteRes.ok) return res.status(502).send('Error from upstream');

    const contentType = remoteRes.headers.get('content-type') || 'video/mp4';
    const contentLength = remoteRes.headers.get('content-length');
    const headers = { 'Content-Type': contentType };
    if (contentLength) headers['Content-Length'] = contentLength;
    res.writeHead(200, headers);

    const nodeStream = Readable.fromWeb(remoteRes.body);
    const fileOut = fs.createWriteStream(filePath);

    nodeStream.on('data', chunk => {
      try { fileOut.write(chunk); } catch (e) {}
    });
    nodeStream.on('end', () => {
      try { fileOut.end(); } catch (e) {}
    });
    nodeStream.on('error', () => {
      try { fileOut.destroy(); fs.unlinkSync(filePath); } catch (e) {}
    });
    fileOut.on('error', () => {
      try { fs.unlinkSync(filePath); } catch (e) {}
    });

    req.on('close', () => {
      try { nodeStream.destroy(); } catch (e) {}
    });

    nodeStream.pipe(res);
  } catch (err) {
    if (!res.headersSent) {
      res.status(500).send('Streaming error: ' + err.message);
    }
  }
});

let canvasResolverModule = null;
async function getCanvasResolver() {
  if (!canvasResolverModule) {
    canvasResolverModule = await import('./services/canvasResolver.mjs');
  }
  return canvasResolverModule;
}

app.get('/api/canvas', async (req, res) => {
  const title = (req.query.title || '').trim();
  const artist = (req.query.artist || '').trim();
  const directTrackId = (req.query.trackId || '').trim();

  if (!title && !artist && !directTrackId) {
    return res.status(400).json({ success: false, error: 'Missing title/artist or trackId' });
  }

  try {
    const resolver = await getCanvasResolver();
    const result = await resolver.resolveCanvas({ title, artist, trackId: directTrackId });
    return res.json({
      success: !!result.canvasUrl,
      canvasUrl: result.canvasUrl || null,
      source: result.source || (result.cached ? 'cache' : null)
    });
  } catch (err) {
    return res.json({ success: false, canvasUrl: null, error: err.message });
  }
});

// --- App Auto-Update API (Always fresh metadata) ---
app.get(['/api/app-version', '/app-version'], (req, res) => {
  res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
  const versionFile = path.join(BASE_DIR, 'public', 'version.json');
  if (fs.existsSync(versionFile)) {
    try {
      const vData = JSON.parse(fs.readFileSync(versionFile, 'utf8'));
      const apkPath = fs.existsSync(path.join(BASE_DIR, 'public', 'musicfy.apk'))
        ? path.join(BASE_DIR, 'public', 'musicfy.apk')
        : path.join(BASE_DIR, 'public', 'Musicfy.apk');
      if (fs.existsSync(apkPath)) {
        try {
          const stats = fs.statSync(apkPath);
          vData.apkSize = stats.size;
        } catch (e) {}
      }
      return res.json(vData);
    } catch (e) {}
  }

  const apkPath = fs.existsSync(path.join(BASE_DIR, 'public', 'musicfy.apk'))
    ? path.join(BASE_DIR, 'public', 'musicfy.apk')
    : path.join(BASE_DIR, 'public', 'Musicfy.apk');
  let apkSize = 0;
  let lastModified = Date.now();
  if (fs.existsSync(apkPath)) {
    try {
      const stats = fs.statSync(apkPath);
      apkSize = stats.size;
      lastModified = stats.mtimeMs;
    } catch (e) {}
  }

  const protocol = req.headers['x-forwarded-proto'] || (req.secure ? 'https' : 'http');
  const host = req.headers['x-forwarded-host'] || req.get('host') || 'musicfyapp.live';
  const fullApkUrl = `${protocol}://${host}/musicfy.apk`;

  res.json({
    versionCode: 27,
    versionName: '1.0.26',
    apkUrl: fullApkUrl,
    title: 'New Update Available',
    message: 'Musicfy v1.0.26 is ready.',
    releaseNotes: '• Direct APK download and background streaming updates.',
    apkSize: apkSize,
    publishedAt: lastModified
  });
});

// --- Android APK Direct Download Route (Both case variants supported) ---
app.get(['/musicfy.apk', '/Musicfy.apk', '/api/musicfy.apk', '/api/Musicfy.apk', '/api/download-apk', '/download-apk', '/api/apk', '/apk'], (req, res) => {
  res.set('Cache-Control', 'public, max-age=300, must-revalidate');
  const apkPath = fs.existsSync(path.join(BASE_DIR, 'public', 'musicfy.apk'))
    ? path.join(BASE_DIR, 'public', 'musicfy.apk')
    : (fs.existsSync(path.join(BASE_DIR, 'public', 'Musicfy.apk'))
      ? path.join(BASE_DIR, 'public', 'Musicfy.apk')
      : path.join(BASE_DIR, 'Musicfy.apk'));

  if (fs.existsSync(apkPath)) {
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="Musicfy.apk"');
    return res.sendFile(apkPath);
  }
  return res.redirect(302, 'https://musicfyapp.live/musicfy.apk');
});

if (!process.env.VERCEL && !process.env.MUSICFY_NO_LISTEN) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log('\n  Musicfy running at http://localhost:' + PORT + '\n');
  });
}

app.use((err, req, res, next) => {
  console.error('[Express Error]', err);
  res.status(500).type('text/plain').send('Runtime Error:\n\n' + (err.stack || err.message));
});

module.exports = app;
