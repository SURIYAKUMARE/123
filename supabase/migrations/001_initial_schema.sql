-- ==============================================================================
-- MaterialHub - Initial Database Schema (Open-Access Mode, No Login Required)
-- Target: Supabase PostgreSQL 15+
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ==============================================================================
-- 1. TABLES
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  email text NOT NULL UNIQUE,
  role text NOT NULL DEFAULT 'viewer' CHECK (role IN ('admin', 'viewer')),
  avatar_url text,
  can_download boolean NOT NULL DEFAULT true,
  can_view_private boolean NOT NULL DEFAULT false,
  can_upload boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  color text NOT NULL DEFAULT '#4f46e5',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.materials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  subject text NOT NULL DEFAULT '',
  file_name text NOT NULL,
  file_path text NOT NULL UNIQUE,
  thumbnail_path text,
  file_type text NOT NULL CHECK (file_type IN ('pdf', 'image')),
  mime_type text NOT NULL CHECK (
    mime_type IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')
  ),
  file_size bigint NOT NULL CHECK (file_size > 0),
  file_hash text NOT NULL,
  page_count integer CHECK (page_count IS NULL OR page_count > 0),
  width integer CHECK (width IS NULL OR width > 0),
  height integer CHECK (height IS NULL OR height > 0),
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  tags text[] NOT NULL DEFAULT '{}',
  visibility text NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private')),
  view_count integer NOT NULL DEFAULT 0 CHECK (view_count >= 0),
  download_count integer NOT NULL DEFAULT 0 CHECK (download_count >= 0),
  current_version integer not null default 1 CHECK (current_version >= 1),
  deleted_at timestamptz,
  deleted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.favorites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  client_key text NOT NULL DEFAULT 'shared-library',
  material_id uuid NOT NULL REFERENCES public.materials(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_key, material_id)
);

CREATE TABLE IF NOT EXISTS public.material_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  material_id uuid NOT NULL REFERENCES public.materials(id) ON DELETE CASCADE,
  version_number integer NOT NULL CHECK (version_number >= 1),
  file_name text NOT NULL,
  file_path text NOT NULL,
  thumbnail_path text,
  mime_type text NOT NULL CHECK (
    mime_type IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')
  ),
  file_size bigint NOT NULL CHECK (file_size > 0),
  file_hash text NOT NULL,
  change_note text NOT NULL DEFAULT '',
  uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (material_id, version_number)
);

CREATE TABLE IF NOT EXISTS public.recent_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  client_key text NOT NULL DEFAULT 'shared-library',
  material_id uuid NOT NULL REFERENCES public.materials(id) ON DELETE CASCADE,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_key, material_id)
);

CREATE TABLE IF NOT EXISTS public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  material_id uuid REFERENCES public.materials(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (
    action IN (
      'upload',
      'view',
      'download',
      'update',
      'replace',
      'soft_delete',
      'restore',
      'hard_delete'
    )
  ),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.system_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  max_file_size_bytes bigint NOT NULL DEFAULT 52428800 CHECK (max_file_size_bytes >= 1048576),
  storage_quota_bytes bigint NOT NULL DEFAULT 1073741824 CHECK (storage_quota_bytes >= 10485760),
  allow_viewer_uploads boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);

INSERT INTO public.system_settings (id, max_file_size_bytes, storage_quota_bytes, allow_viewer_uploads)
VALUES (1, 52428800, 1073741824, true)
ON CONFLICT (id) DO NOTHING;

-- ==============================================================================
-- 2. INDEXES
-- ==============================================================================

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);
CREATE INDEX IF NOT EXISTS idx_categories_slug ON public.categories(slug);

CREATE INDEX IF NOT EXISTS idx_materials_category_id ON public.materials(category_id);
CREATE INDEX IF NOT EXISTS idx_materials_file_type ON public.materials(file_type);
CREATE INDEX IF NOT EXISTS idx_materials_visibility ON public.materials(visibility);
CREATE INDEX IF NOT EXISTS idx_materials_uploaded_by ON public.materials(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_materials_created_at ON public.materials(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_materials_download_count ON public.materials(download_count DESC);
CREATE INDEX IF NOT EXISTS idx_materials_file_hash ON public.materials(file_hash);
CREATE INDEX IF NOT EXISTS idx_materials_deleted_at ON public.materials(deleted_at);
CREATE INDEX IF NOT EXISTS idx_materials_tags ON public.materials USING GIN(tags);
CREATE INDEX IF NOT EXISTS idx_materials_search_fts ON public.materials USING GIN (
  to_tsvector(
    'english',
    coalesce(title, '') || ' ' || coalesce(subject, '') || ' ' || coalesce(description, '') || ' ' || coalesce(file_name, '')
  )
);

CREATE INDEX IF NOT EXISTS idx_favorites_client_key ON public.favorites(client_key);
CREATE INDEX IF NOT EXISTS idx_favorites_material_id ON public.favorites(material_id);

CREATE INDEX IF NOT EXISTS idx_material_versions_material_id ON public.material_versions(material_id, version_number DESC);
CREATE INDEX IF NOT EXISTS idx_recent_views_client_viewed ON public.recent_views(client_key, viewed_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON public.activity_logs(created_at DESC, action);

-- ==============================================================================
-- 3. HELPER FUNCTIONS
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.increment_material_view(p_material_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.materials
  SET view_count = view_count + 1
  WHERE id = p_material_id
    AND deleted_at IS NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.increment_material_download(p_material_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.materials
  SET download_count = download_count + 1
  WHERE id = p_material_id
    AND deleted_at IS NULL;
END;
$$;

-- ==============================================================================
-- 4. TRIGGERS
-- ==============================================================================

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_materials_updated_at ON public.materials;
CREATE TRIGGER trg_materials_updated_at
  BEFORE UPDATE ON public.materials
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_system_settings_updated_at ON public.system_settings;
CREATE TRIGGER trg_system_settings_updated_at
  BEFORE UPDATE ON public.system_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ==============================================================================
-- 5. ROW LEVEL SECURITY (RLS) - Open-Access Workspace + Server-Mediated Writes
-- ==============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.material_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recent_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "categories_open_all" ON public.categories;
CREATE POLICY "categories_open_all" ON public.categories
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "materials_open_all" ON public.materials;
CREATE POLICY "materials_open_all" ON public.materials
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "favorites_open_all" ON public.favorites;
CREATE POLICY "favorites_open_all" ON public.favorites
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "material_versions_open_all" ON public.material_versions;
CREATE POLICY "material_versions_open_all" ON public.material_versions
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "recent_views_open_all" ON public.recent_views;
CREATE POLICY "recent_views_open_all" ON public.recent_views
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "activity_logs_open_all" ON public.activity_logs;
CREATE POLICY "activity_logs_open_all" ON public.activity_logs
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "system_settings_open_all" ON public.system_settings;
CREATE POLICY "system_settings_open_all" ON public.system_settings
  FOR ALL USING (true) WITH CHECK (true);
