import { describe, expect, it } from "vitest";
import { getOpenAccessContext, type UserContext } from "@/lib/auth";
import { canUserReadMaterial } from "@/lib/materials-service";
import type { Material, Profile } from "@/types/database";

const baseProfile: Profile = {
  id: "user-viewer",
  full_name: "Viewer User",
  email: "viewer@example.com",
  role: "viewer",
  avatar_url: null,
  can_download: true,
  can_view_private: false,
  can_upload: false,
  is_active: true,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

const baseMaterial: Material = {
  id: "mat-1",
  title: "Network Lab",
  description: "",
  subject: "Computer Networks",
  file_name: "lab.pdf",
  file_path: "library/lab.pdf",
  thumbnail_path: "library/lab-thumb.webp",
  file_type: "pdf",
  mime_type: "application/pdf",
  file_size: 1024,
  file_hash: "a".repeat(64),
  page_count: 10,
  width: null,
  height: null,
  category_id: null,
  uploaded_by: null,
  tags: ["networks"],
  visibility: "public",
  view_count: 0,
  download_count: 0,
  current_version: 1,
  deleted_at: null,
  deleted_by: null,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

function makeCtx(overrides: Partial<UserContext> & { profileOverrides?: Partial<Profile> } = {}): UserContext {
  const profile: Profile = { ...baseProfile, ...(overrides.profileOverrides || {}) };
  return {
    userId: profile.id,
    clientKey: profile.id,
    email: profile.email,
    profile,
    isOpenAccess: false,
    isAdmin: overrides.isAdmin ?? false,
    canUpload: overrides.canUpload ?? false,
    canViewPrivate: overrides.canViewPrivate ?? false,
    canDownload: overrides.canDownload ?? true,
  };
}

describe("canUserReadMaterial & Open-Access workspace", () => {
  it("grants open-access workspace full read access to active materials and recycle bin", () => {
    const openCtx = getOpenAccessContext();
    expect(canUserReadMaterial(baseMaterial, openCtx)).toBe(true);
    expect(canUserReadMaterial({ ...baseMaterial, visibility: "private" }, openCtx)).toBe(true);
    expect(canUserReadMaterial({ ...baseMaterial, deleted_at: new Date().toISOString() }, openCtx)).toBe(true);
  });

  it("allows anonymous and viewers to read active public materials", () => {
    expect(canUserReadMaterial(baseMaterial, null)).toBe(true);
    expect(canUserReadMaterial(baseMaterial, makeCtx())).toBe(true);
  });

  it("blocks null context and unauthorized viewers from private materials", () => {
    const privateMat: Material = { ...baseMaterial, visibility: "private" };
    expect(canUserReadMaterial(privateMat, null)).toBe(false);
    expect(canUserReadMaterial(privateMat, makeCtx())).toBe(false);
  });

  it("blocks deactivated profiles and restricts recycle bin to admins", () => {
    const privateMat: Material = { ...baseMaterial, visibility: "private" };
    const deactivated = makeCtx({
      canViewPrivate: true,
      profileOverrides: { is_active: false },
    });
    expect(canUserReadMaterial(privateMat, deactivated)).toBe(false);

    const deletedMat: Material = { ...baseMaterial, deleted_at: new Date().toISOString() };
    expect(canUserReadMaterial(deletedMat, null)).toBe(false);
    expect(canUserReadMaterial(deletedMat, makeCtx({ canViewPrivate: true }))).toBe(false);
    expect(canUserReadMaterial(deletedMat, makeCtx({ isAdmin: true }))).toBe(true);
  });
});
