-- Musicfy Production PostgreSQL / Supabase Schema
-- Safe & idempotent: can be run repeatedly without wiping existing data.

CREATE TABLE IF NOT EXISTS public.playlists (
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
  ON public.playlists (is_public, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_playlists_creator
  ON public.playlists (creator_id);

CREATE INDEX IF NOT EXISTS idx_playlists_updated
  ON public.playlists (updated_at DESC);

CREATE TABLE IF NOT EXISTS public.canvas_cache (
  cache_key TEXT PRIMARY KEY,
  canvas_url TEXT NOT NULL,
  updated_at BIGINT NOT NULL
);

ALTER TABLE public.playlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canvas_cache ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'playlists' AND policyname = 'Public playlists are viewable by everyone'
  ) THEN
    CREATE POLICY "Public playlists are viewable by everyone"
      ON public.playlists
      FOR SELECT
      TO anon, authenticated
      USING (is_public = true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'canvas_cache' AND policyname = 'Canvas cache is readable'
  ) THEN
    CREATE POLICY "Canvas cache is readable"
      ON public.canvas_cache
      FOR SELECT
      TO anon, authenticated
      USING (true);
  END IF;
END $$;
