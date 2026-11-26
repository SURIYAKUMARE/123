import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { getCurrentUserContext } from "@/lib/auth";
import { getMaterialDetail, listCategoriesWithCounts } from "@/lib/materials-service";
import { MaterialDetailClient } from "@/components/viewer/material-detail-client";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function MaterialDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await getCurrentUserContext();
  const [detail, categories] = await Promise.all([
    getMaterialDetail(id, ctx, { trackView: false }),
    listCategoriesWithCounts(ctx),
  ]);

  if (!detail) {
    if (!ctx) {
      return (
        <Card className="mx-auto max-w-lg p-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-950/60">
            <Lock className="h-6 w-6" />
          </div>
          <CardTitle>Material unavailable or private</CardTitle>
          <CardDescription className="mt-2">
            This material may be private or no longer available. Sign in if you have permission to view private assets.
          </CardDescription>
          <div className="mt-6 flex justify-center gap-3">
            <Button asChild variant="outline">
              <Link href="/materials">Browse Catalog</Link>
            </Button>
          </div>
        </Card>
      );
    }
    notFound();
  }

  return (
    <MaterialDetailClient
      initialMaterial={detail.material}
      initialVersions={detail.versions}
      initialPreviewUrl={detail.previewUrl || `/api/materials/${id}/file`}
      categories={categories}
    />
  );
}
