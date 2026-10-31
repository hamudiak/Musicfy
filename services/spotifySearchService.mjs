import axios from 'axios';
import { getToken } from './spotifyAuthService.mjs';

const PATHFINDER_URL = 'https://api-partner.spotify.com/pathfinder/v1/query';
const FIND_TRACKS_HASH = '755858df4daab8d212980b02a81dcf8c9a58447de318b59d07c4651a1d0450b9';

function normalize(item) {
  const track = item?.item?.data || item?.data || item;
  const uri = track?.uri;
  if (!uri || !uri.startsWith('spotify:track:')) return null;
  const id = uri.split(':').pop();
  const artistItems = track.artists?.items || [];
  const album = track.albumOfTrack || track.album;
  return {
    id,
    uri,
    name: track.name,
    artists: artistItems.map(a => ({
      name: a.profile?.name || a.name,
      id: (a.uri || '').split(':').pop() || a.id,
    })).filter(a => a.name),
    duration_ms: track.duration?.totalMilliseconds || track.duration_ms || track.duration,
    album: album ? {
      name: album.name,
      id: (album.uri || '').split(':').pop() || album.id,
    } : null,
  };
}

let anonTokenCache = null;
let anonTokenExpiry = 0;

async function getAnonymousToken() {
  if (anonTokenCache && Date.now() < anonTokenExpiry - 60000) {
    return anonTokenCache;
  }
  try {
    const embedRes = await fetch('https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC', {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
      signal: AbortSignal.timeout(5000)
    });
    if (!embedRes.ok) return null;
    const html = await embedRes.text();
    const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
    if (!m) return null;
    const nextData = JSON.parse(m[1]);
    const session = nextData.props?.pageProps?.state?.settings?.session;
    if (session?.accessToken) {
      anonTokenCache = session.accessToken;
      anonTokenExpiry = session.accessTokenExpirationTimestampMs || (Date.now() + 3600000);
      return anonTokenCache;
    }
  } catch (e) {}
  return null;
}

export async function searchSpotifyTracks(query, limit = 5) {
  if (!query || !query.trim()) return [];

  // Try official transport token first
  try {
    const accessToken = await getToken('transport', 'mobile-web-player');
    if (accessToken) {
      const res = await axios.post(
        PATHFINDER_URL,
        {
          operationName: 'findTracks',
          variables: {
            query: query.trim(),
            limit,
            offset: 0,
          },
          extensions: {
            persistedQuery: {
              version: 1,
              sha256Hash: FIND_TRACKS_HASH,
            },
          },
        },
        {
          timeout: 5000,
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Accept': 'application/json',
            'Content-Type': 'application/json',
            'app-platform': 'WebPlayer',
            'Spotify-App-Version': '1.2.62.318.g83f5768a',
            'Origin': 'https://open.spotify.com/',
            'Referer': 'https://open.spotify.com/',
            'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          },
          validateStatus: () => true,
        }
      );

      if (res.status === 200) {
        const hits = res.data?.data?.searchV2?.tracksV2?.items || [];
        const result = hits.map(normalize).filter(Boolean);
        if (result.length > 0) return result;
      }
    }
  } catch (_) {}

  // Fallback to anonymous desktop search
  try {
    const anonToken = await getAnonymousToken();
    if (!anonToken) return [];

    const variables = {
      searchTerm: query.trim(),
      offset: 0,
      limit,
      numberOfTopResults: limit,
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
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'app-platform': 'WebPlayer'
      },
      signal: AbortSignal.timeout(5000)
    });
    if (res.ok) {
      const json = await res.json();
      const rawTracks = json.data?.searchV2?.tracksV2?.items || [];
      return rawTracks.map(item => {
        const t = item.item?.data;
        if (!t || !t.id) return null;
        return {
          id: t.id,
          uri: `spotify:track:${t.id}`,
          name: t.name,
          artists: (t.artists?.items || []).map(a => ({ name: a.profile?.name })).filter(a => a.name)
        };
      }).filter(Boolean);
    }
  } catch (_) {}

  return [];
}
