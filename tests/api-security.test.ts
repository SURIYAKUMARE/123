import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");
  return {
    ...actual,
    getCurrentUserContext: vi.fn(),
    getSystemSettings: vi.fn(),
  };
});

vi.mock("@/lib/supabase/config", () => ({
  isSupabaseConfigured: () => true,
  isServiceRoleConfigured: () => true,
  getSupabasePublicConfig: () => ({ url: "https://example.supabase.co", anonKey: "anon" }),
}));

vi.mock("@/lib/materials-service", () => ({
  getTotalStorageUsedBytes: vi.fn().mockResolvedValue(0),
  canUserReadMaterial: vi.fn(),
  getMaterialDetail: vi.fn(),
  enrichMaterials: vi.fn(),
  verifyStoredFileObject: vi.fn(),
}));

import { getCurrentUserContext, getOpenAccessContext, getSystemSettings } from "@/lib/auth";
import { POST as prepareUpload } from "@/app/api/materials/prepare-upload/route";
import { DELETE as deleteMaterial } from "@/app/api/materials/[id]/route";
import { GET as getAdminStats } from "@/app/api/admin/stats/route";

const mockedGetAuth = vi.mocked(getCurrentUserContext);
const mockedGetSettings = vi.mocked(getSystemSettings);

describe("API Route validation & permission enforcement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedGetSettings.mockResolvedValue({
      id: 1,
      max_file_size_bytes: 10 * 1024 * 1024, // 10 MB
      storage_quota_bytes: 100 * 1024 * 1024,
      allow_viewer_uploads: true,
      updated_at: new Date().toISOString(),
      updated_by: null,
    });
  });

  it("blocks restricted accounts without upload permission with 403", async () => {
    mockedGetAuth.mockResolvedValue({
      userId: "viewer-1",
      clientKey: "viewer-1",
      email: "v@example.com",
      isOpenAccess: false,
      isAdmin: false,
      canUpload: false,
      canViewPrivate: false,
      canDownload: true,
      profile: {
        id: "viewer-1",
        full_name: "Viewer",
        email: "v@example.com",
        role: "viewer",
        avatar_url: null,
        can_download: true,
        can_view_private: false,
        can_upload: false,
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    });

    const req = new Request("http://localhost/api/materials/prepare-upload", {
      method: "POST",
      body: JSON.stringify({
        fileName: "test.pdf",
        mimeType: "application/pdf",
        fileSize: 1024,
        fileHash: "a".repeat(64),
      }),
    });
    const res = await prepareUpload(req);
    expect(res.status).toBe(403);
  });

  it("rejects oversized files in open-access mode with 413 Payload Too Large", async () => {
    mockedGetAuth.mockResolvedValue(getOpenAccessContext());

    const req = new Request("http://localhost/api/materials/prepare-upload", {
      method: "POST",
      body: JSON.stringify({
        fileName: "huge.pdf",
        mimeType: "application/pdf",
        fileSize: 25 * 1024 * 1024,
        fileHash: "b".repeat(64),
      }),
    });
    const res = await prepareUpload(req);
    expect(res.status).toBe(413);
  });

  it("rejects mismatched extension/MIME files with 400", async () => {
    mockedGetAuth.mockResolvedValue(getOpenAccessContext());

    const req = new Request("http://localhost/api/materials/prepare-upload", {
      method: "POST",
      body: JSON.stringify({
        fileName: "script.exe",
        mimeType: "application/pdf",
        fileSize: 1024,
        fileHash: "c".repeat(64),
      }),
    });
    const res = await prepareUpload(req);
    expect(res.status).toBe(400);
  });

  it("prevents restricted non-admin accounts from deleting materials or reading admin stats", async () => {
    mockedGetAuth.mockResolvedValue({
      userId: "viewer-1",
      clientKey: "viewer-1",
      email: "v@example.com",
      isOpenAccess: false,
      isAdmin: false,
      canUpload: false,
      canViewPrivate: false,
      canDownload: true,
      profile: {
        id: "viewer-1",
        full_name: "Viewer",
        email: "v@example.com",
        role: "viewer",
        avatar_url: null,
        can_download: true,
        can_view_private: false,
        can_upload: false,
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    });

    const delRes = await deleteMaterial(
      new Request("http://localhost/api/materials/11111111-1111-1111-1111-111111111111", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: "11111111-1111-1111-1111-111111111111" }) }
    );
    expect(delRes.status).toBe(403);

    const statsRes = await getAdminStats();
    expect(statsRes.status).toBe(403);
  });
});
