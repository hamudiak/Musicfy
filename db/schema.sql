-- Musicfy Production PostgreSQL / Supabase Schema
-- Safe & idempotent: can be run repeatedly without wiping existing data.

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

CREATE INDEX IF NOT EXISTS idx_playlists_public_created
  ON playlists (is_public, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_playlists_creator
  ON playlists (creator_id);

CREATE INDEX IF NOT EXISTS idx_playlists_updated
  ON playlists (updated_at DESC);

CREATE TABLE IF NOT EXISTS canvas_cache (
  cache_key TEXT PRIMARY KEY,
  canvas_url TEXT NOT NULL,
  updated_at BIGINT NOT NULL
);
