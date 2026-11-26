export type UserRole = "admin" | "viewer";
export type MaterialFileType = "pdf" | "image";
export type MaterialVisibility = "public" | "private";
export type CatalogViewMode = "grid" | "list" | "gallery";
export type SortOption = "newest" | "oldest" | "alphabetical" | "most_downloaded";

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  avatar_url: string | null;
  can_download: boolean;
  can_view_private: boolean;
  can_upload: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  color: string;
  created_at: string;
  material_count?: number;
}

export interface Material {
  id: string;
  title: string;
  description: string;
  subject: string;
  file_name: string;
  file_path: string;
  thumbnail_path: string | null;
  file_type: MaterialFileType;
  mime_type: "application/pdf" | "image/jpeg" | "image/png" | "image/webp";
  file_size: number;
  file_hash: string;
  page_count: number | null;
  width: number | null;
  height: number | null;
  category_id: string | null;
  uploaded_by: string | null;
  tags: string[];
  visibility: MaterialVisibility;
  view_count: number;
  download_count: number;
  current_version: number;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface MaterialWithMeta extends Material {
  category: Category | null;
  uploader_name: string;
  is_favorited: boolean;
  thumbnail_url: string | null;
  preview_url?: string | null;
}

export interface MaterialVersion {
  id: string;
  material_id: string;
  version_number: number;
  file_name: string;
  file_path: string;
  thumbnail_path: string | null;
  mime_type: string;
  file_size: number;
  file_hash: string;
  change_note: string;
  uploaded_by: string | null;
  created_at: string;
}

export interface SystemSettings {
  id: number;
  max_file_size_bytes: number;
  storage_quota_bytes: number;
  allow_viewer_uploads: boolean;
  updated_at: string;
  updated_by: string | null;
}

export interface AdminDashboardStats {
  totalMaterials: number;
  totalPdfs: number;
  totalImages: number;
  totalDownloads: number;
  totalViews: number;
  storageUsedBytes: number;
  storageQuotaBytes: number;
  maxFileSizeBytes: number;
  recycleBinCount: number;
  totalUsers: number;
  recentUploads: MaterialWithMeta[];
  categoryDistribution: Array<{
    categoryId: string | null;
    name: string;
    color: string;
    count: number;
    bytes: number;
  }>;
  uploadActivity: Array<{
    date: string;
    uploads: number;
    downloads: number;
    views: number;
  }>;
}

export interface MaterialQueryFilters {
  q?: string;
  categoryId?: string;
  fileType?: "all" | MaterialFileType;
  subject?: string;
  visibility?: "all" | MaterialVisibility;
  dateFrom?: string;
  dateTo?: string;
  sort?: SortOption;
  favoritesOnly?: boolean;
  recentOnly?: boolean;
  deletedOnly?: boolean;
  limit?: number;
  offset?: number;
}
