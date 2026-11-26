import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isServiceRoleConfigured, isSupabaseConfigured } from "@/lib/supabase/config";
import {
  DEFAULT_MAX_FILE_SIZE_BYTES,
  DEFAULT_STORAGE_QUOTA_BYTES,
} from "@/lib/constants";
import type { Profile, SystemSettings } from "@/types/database";

export interface UserContext {
  userId: string | null;
  clientKey: string;
  email: string;
  profile: Profile | null;
  isOpenAccess: boolean;
  isAdmin: boolean;
  canUpload: boolean;
  canViewPrivate: boolean;
  canDownload: boolean;
}

export async function getSystemSettings(): Promise<SystemSettings> {
  const fallback: SystemSettings = {
    id: 1,
    max_file_size_bytes: DEFAULT_MAX_FILE_SIZE_BYTES,
    storage_quota_bytes: DEFAULT_STORAGE_QUOTA_BYTES,
    allow_viewer_uploads: true,
    updated_at: new Date().toISOString(),
    updated_by: null,
  };

  if (!isSupabaseConfigured()) return fallback;

  try {
    const client = isServiceRoleConfigured()
      ? createSupabaseAdminClient()
      : await createSupabaseServerClient();

    const { data, error } = await client
      .from("system_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (error || !data) return fallback;
    return data as SystemSettings;
  } catch {
    return fallback;
  }
}

export function getOpenAccessContext(): UserContext {
  return {
    userId: null,
    clientKey: "shared-library",
    email: "workspace@materialhub.local",
    profile: null,
    isOpenAccess: true,
    isAdmin: true,
    canUpload: true,
    canViewPrivate: true,
    canDownload: true,
  };
}

export async function getCurrentUserContext(): Promise<UserContext> {
  if (!isSupabaseConfigured()) {
    return getOpenAccessContext();
  }

  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return getOpenAccessContext();
    }

    const db = isServiceRoleConfigured() ? createSupabaseAdminClient() : supabase;
    const { data: existingProfile } = await db
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    const profile = (existingProfile as Profile | null) ?? null;
    if (!profile) {
      return {
        ...getOpenAccessContext(),
        userId: user.id,
        clientKey: user.id,
        email: user.email || "workspace@materialhub.local",
      };
    }

    const isActive = profile.is_active;
    return {
      userId: user.id,
      clientKey: user.id,
      email: user.email || profile.email,
      profile,
      isOpenAccess: false,
      isAdmin: isActive && profile.role === "admin",
      canUpload: isActive,
      canViewPrivate: isActive && (profile.role === "admin" || profile.can_view_private),
      canDownload: isActive && (profile.role === "admin" || profile.can_download),
    };
  } catch {
    return getOpenAccessContext();
  }
}
