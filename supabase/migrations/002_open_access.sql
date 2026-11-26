-- ==============================================================================
-- MaterialHub - Migration 002: Convert Existing Auth-Gated Schema to Open Access
-- Run this only if you already ran the previous 001_initial_schema.sql.
-- ==============================================================================

ALTER TABLE public.favorites
  ALTER COLUMN user_id DROP NOT NULL;

ALTER TABLE public.favorites
  ADD COLUMN IF NOT EXISTS client_key text NOT NULL DEFAULT 'shared-library';

ALTER TABLE public.favorites
  DROP CONSTRAINT IF EXISTS favorites_user_id_material_id_key;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'favorites_client_key_material_id_key'
  ) THEN
    ALTER TABLE public.favorites
      ADD CONSTRAINT favorites_client_key_material_id_key UNIQUE (client_key, material_id);
  END IF;
END $$;

ALTER TABLE public.recent_views
  ALTER COLUMN user_id DROP NOT NULL;

ALTER TABLE public.recent_views
  ADD COLUMN IF NOT EXISTS client_key text NOT NULL DEFAULT 'shared-library';

ALTER TABLE public.recent_views
  DROP CONSTRAINT IF EXISTS recent_views_user_id_material_id_key;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'recent_views_client_key_material_id_key'
  ) THEN
    ALTER TABLE public.recent_views
      ADD CONSTRAINT recent_views_client_key_material_id_key UNIQUE (client_key, material_id);
  END IF;
END $$;

UPDATE public.system_settings SET allow_viewer_uploads = true WHERE id = 1;
