const fs = require('fs');
const path = require('path');

let Pool = null;
try {
  ({ Pool } = require('pg'));
} catch (_) {
  Pool = null;
}

const DEFAULT_ARTWORK = 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80';

let pgPool = null;
let lastDbRefreshAt = 0;

function hasPostgresConfig() {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim() && Pool);
}

function hasSupabaseRestConfig() {
  const url = (process.env.SUPABASE_URL || '').trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
  return Boolean(url && key);
}

function getStorageMode() {
  if (hasPostgresConfig()) return 'postgres';
  if (hasSupabaseRestConfig()) return 'supabase-rest';
  return 'json-file';
}

function getPool() {
  if (!hasPostgresConfig()) return null;
  if (!pgPool) {
    pgPool = new Pool({
      connectionString: process.env.DATABASE_URL.trim(),
      ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 6000
    });
    pgPool.on('error', (err) => {
      console.warn('[DB] Unexpected Postgres pool error:', err.message);
    });
  }
  return pgPool;
}

function getSupabaseHeaders() {
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json'
  };
}

function getSupabaseRestBase() {
  return (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '') + '/rest/v1';
}

function normalizePlaylistRecord(item) {
  if (!item || !item.id) return null;
  const title = item.title || item.name || 'Untitled Playlist';
  const artworkUrl = item.artworkUrl || item.artwork_url || item.artwork || DEFAULT_ARTWORK;
  let tracks = item.tracks;
  if (typeof tracks === 'string') {
    try {
      tracks = JSON.parse(tracks);
    } catch (_) {
      tracks = [];
    }
  }
  if (!Array.isArray(tracks)) tracks = [];

  const createdAt = Number(item.createdAt ?? item.created_at ?? Date.now()) || Date.now();
  const updatedAt = Number(item.updatedAt ?? item.updated_at ?? createdAt) || createdAt;
  const isPublicVal = item.isPublic !== undefined ? item.isPublic : item.is_public;

  return {
    id: String(item.id),
    title,
    name: item.name || title,
    description: item.description || '',
    isPublic: isPublicVal !== false,
    creatorId: String(item.creatorId || item.creator_id || 'user_anon'),
    creatorName: String(item.creatorName || item.creator_name || 'Musicfy User'),
    artworkUrl,
    artwork: artworkUrl,
    tracks,
    createdAt,
    updatedAt
  };
}

function toDbRow(pl) {
  const n = normalizePlaylistRecord(pl);
  if (!n) return null;
  return {
    id: n.id,
    title: n.title,
    name: n.name,
    description: n.description,
    is_public: n.isPublic,
    creator_id: n.creatorId,
    creator_name: n.creatorName,
    artwork_url: n.artworkUrl,
    tracks: n.tracks,
    created_at: n.createdAt,
    updated_at: n.updatedAt
  };
}

function readSeedFileList(seedFilePath) {
  const candidates = [
    seedFilePath,
    path.join(process.cwd(), 'playlists.json'),
    path.join(__dirname, '..', 'playlists.json')
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) {
      try {
        const raw = fs.readFileSync(p, 'utf8');
        const list = JSON.parse(raw);
        if (Array.isArray(list) && list.length > 0) {
          return { filePath: p, list: list.map(normalizePlaylistRecord).filter(Boolean) };
        }
      } catch (e) {
        console.warn(`[DB] Failed to read seed file ${p}:`, e.message);
      }
    }
  }
  return { filePath: seedFilePath, list: [] };
}

function writeJsonFileFallback(playlistsCache, targetFilePath) {
  if (getStorageMode() !== 'json-file' || process.env.VERCEL) return;
  try {
    const dest = targetFilePath || path.join(__dirname, '..', 'playlists.json');
    const list = Array.from(playlistsCache.values());
    fs.writeFileSync(dest, JSON.stringify(list, null, 2), 'utf8');
  } catch (e) {
    console.warn('[DB] Could not write playlists JSON:', e.message);
  }
}

async function ensurePostgresSchema(pool) {
  const schemaPath = path.join(__dirname, '..', 'db', 'schema.sql');
  if (fs.existsSync(schemaPath)) {
    const sql = fs.readFileSync(schemaPath, 'utf8');
    await pool.query(sql);
    return;
  }
  await pool.query(`
    CREATE TABLE IF NOT EXISTS playlists (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      is_public BOOLEAN NOT NULL DEFAULT TRUE,
      creator_id TEXT NOT NULL,
      creator_name TEXT NOT NULL DEFAULT 'Musicfy User',
      artwork_url TEXT NOT NULL DEFAULT '',
      tracks JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_playlists_public_created ON playlists (is_public, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_playlists_creator ON playlists (creator_id);
    CREATE INDEX IF NOT EXISTS idx_playlists_updated ON playlists (updated_at DESC);
    CREATE TABLE IF NOT EXISTS canvas_cache (
      cache_key TEXT PRIMARY KEY,
      canvas_url TEXT NOT NULL,
      updated_at BIGINT NOT NULL
    );
  `);
}

let activePlaylistsCacheRef = null;
let activeSeedFilePath = null;

async function refreshFromDb(playlistsCache, force = false) {
  const targetCache = playlistsCache || activePlaylistsCacheRef;
  if (!targetCache) return false;
  const mode = getStorageMode();
  if (mode === 'json-file') return false;

  const now = Date.now();
  if (!force && now - lastDbRefreshAt < 8000 && targetCache.size > 0) {
    return true;
  }

  try {
    if (mode === 'postgres') {
      const pool = getPool();
      const { rows } = await pool.query('SELECT * FROM playlists ORDER BY created_at DESC');
      for (const row of rows) {
        const pl = normalizePlaylistRecord(row);
        if (pl) targetCache.set(pl.id, pl);
      }
      lastDbRefreshAt = Date.now();
      return true;
    }

    if (mode === 'supabase-rest') {
      const res = await fetch(`${getSupabaseRestBase()}/playlists?select=*&order=created_at.desc`, {
        headers: getSupabaseHeaders(),
        signal: AbortSignal.timeout(6000)
      });
      if (!res.ok) throw new Error(`Supabase REST GET ${res.status}`);
      const rows = await res.json();
      if (Array.isArray(rows)) {
        for (const row of rows) {
          const pl = normalizePlaylistRecord(row);
          if (pl) targetCache.set(pl.id, pl);
        }
        lastDbRefreshAt = Date.now();
        return true;
      }
    }
  } catch (err) {
    console.warn(`[DB] Refresh failed (${mode}):`, err.message);
  }
  return false;
}

async function initAndSeedPlaylists(playlistsCache, seedFilePath) {
  activePlaylistsCacheRef = playlistsCache;
  activeSeedFilePath = seedFilePath;

  const seed = readSeedFileList(seedFilePath);
  for (const pl of seed.list) {
    if (!playlistsCache.has(pl.id)) {
      playlistsCache.set(pl.id, pl);
    }
  }

  const mode = getStorageMode();
  if (mode === 'json-file') {
    console.log(`[DB] Storage mode: json-file (${playlistsCache.size} playlists loaded from ${seed.filePath || 'seed'})`);
    return mode;
  }

  if (mode === 'postgres') {
    try {
      const pool = getPool();
      await ensurePostgresSchema(pool);

      const { rows } = await pool.query('SELECT * FROM playlists ORDER BY created_at DESC');
      for (const row of rows) {
        const pl = normalizePlaylistRecord(row);
        if (pl) playlistsCache.set(pl.id, pl);
      }

      // Non-destructive seed: insert any missing playlists from playlists.json
      for (const pl of seed.list) {
        const r = toDbRow(pl);
        if (!r) continue;
        await pool.query(
          `INSERT INTO playlists (id, title, name, description, is_public, creator_id, creator_name, artwork_url, tracks, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11)
           ON CONFLICT (id) DO NOTHING`,
          [r.id, r.title, r.name, r.description, r.is_public, r.creator_id, r.creator_name, r.artwork_url, JSON.stringify(r.tracks), r.created_at, r.updated_at]
        );
      }
      lastDbRefreshAt = Date.now();
      console.log(`[DB] PostgreSQL ready & seeded (${playlistsCache.size} playlists active)`);
      return mode;
    } catch (err) {
      console.warn('[DB] PostgreSQL init error, keeping in-memory/seed playlists:', err.message);
      return mode;
    }
  }

  if (mode === 'supabase-rest') {
    try {
      await refreshFromDb(playlistsCache, true);
      if (seed.list.length > 0) {
        const rowsToSeed = seed.list.map(toDbRow).filter(Boolean);
        await fetch(`${getSupabaseRestBase()}/playlists?on_conflict=id`, {
          method: 'POST',
          headers: {
            ...getSupabaseHeaders(),
            Prefer: 'resolution=ignore-duplicates,return=minimal'
          },
          body: JSON.stringify(rowsToSeed),
          signal: AbortSignal.timeout(6000)
        });
      }
      lastDbRefreshAt = Date.now();
      console.log(`[DB] Supabase REST ready & seeded (${playlistsCache.size} playlists active)`);
      return mode;
    } catch (err) {
      console.warn('[DB] Supabase REST init error, keeping in-memory/seed playlists:', err.message);
      return mode;
    }
  }

  return mode;
}

async function upsertPlaylist(pl) {
  const normalized = normalizePlaylistRecord(pl);
  if (!normalized) return false;
  if (activePlaylistsCacheRef) {
    activePlaylistsCacheRef.set(normalized.id, normalized);
  }

  const mode = getStorageMode();
  if (mode === 'json-file') {
    if (activePlaylistsCacheRef) {
      writeJsonFileFallback(activePlaylistsCacheRef, activeSeedFilePath);
    }
    return true;
  }

  const r = toDbRow(normalized);
  try {
    if (mode === 'postgres') {
      const pool = getPool();
      await pool.query(
        `INSERT INTO playlists (id, title, name, description, is_public, creator_id, creator_name, artwork_url, tracks, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11)
         ON CONFLICT (id) DO UPDATE SET
           title = EXCLUDED.title,
           name = EXCLUDED.name,
           description = EXCLUDED.description,
           is_public = EXCLUDED.is_public,
           creator_id = EXCLUDED.creator_id,
           creator_name = EXCLUDED.creator_name,
           artwork_url = EXCLUDED.artwork_url,
           tracks = EXCLUDED.tracks,
           updated_at = EXCLUDED.updated_at`,
        [r.id, r.title, r.name, r.description, r.is_public, r.creator_id, r.creator_name, r.artwork_url, JSON.stringify(r.tracks), r.created_at, r.updated_at]
      );
      return true;
    }

    if (mode === 'supabase-rest') {
      const res = await fetch(`${getSupabaseRestBase()}/playlists?on_conflict=id`, {
        method: 'POST',
        headers: {
          ...getSupabaseHeaders(),
          Prefer: 'resolution=merge-duplicates,return=minimal'
        },
        body: JSON.stringify(r),
        signal: AbortSignal.timeout(6000)
      });
      if (!res.ok) throw new Error(`Supabase REST upsert ${res.status}`);
      return true;
    }
  } catch (err) {
    console.warn(`[DB] upsertPlaylist failed (${mode}):`, err.message);
  }
  return false;
}

async function deletePlaylist(id) {
  if (!id) return false;
  if (activePlaylistsCacheRef) {
    activePlaylistsCacheRef.delete(id);
  }

  const mode = getStorageMode();
  if (mode === 'json-file') {
    if (activePlaylistsCacheRef) {
      writeJsonFileFallback(activePlaylistsCacheRef, activeSeedFilePath);
    }
    return true;
  }

  try {
    if (mode === 'postgres') {
      const pool = getPool();
      await pool.query('DELETE FROM playlists WHERE id = $1', [String(id)]);
      return true;
    }

    if (mode === 'supabase-rest') {
      const res = await fetch(`${getSupabaseRestBase()}/playlists?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: getSupabaseHeaders(),
        signal: AbortSignal.timeout(6000)
      });
      if (!res.ok) throw new Error(`Supabase REST delete ${res.status}`);
      return true;
    }
  } catch (err) {
    console.warn(`[DB] deletePlaylist failed (${mode}):`, err.message);
  }
  return false;
}

module.exports = {
  getStorageMode,
  initAndSeedPlaylists,
  refreshFromDb,
  upsertPlaylist,
  deletePlaylist,
  normalizePlaylistRecord
};
