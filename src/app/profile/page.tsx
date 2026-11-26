"use client";

import React from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { HardDrive, Moon, Settings as SettingsIcon, ShieldCheck, Sun } from "lucide-react";
import { useAuth } from "@/components/providers/app-providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { formatBytes } from "@/lib/format";

export default function SettingsPage() {
  const { settings, storageUsedBytes } = useAuth();
  const { theme, setTheme } = useTheme();

  const quotaPct =
    settings.storage_quota_bytes > 0
      ? Math.min(100, Math.round((storageUsedBytes / settings.storage_quota_bytes) * 100))
      : 0;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          <SettingsIcon className="h-6 w-6 text-blue-600" />
          Workspace & Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Customize interface theme and inspect active cloud library capabilities.
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-blue-600" />
                Open Library Access
              </CardTitle>
              <CardDescription>
                Login-free digital library mode backed by Supabase PostgreSQL and Storage.
              </CardDescription>
            </div>
            <Badge variant="success">Active</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Badge variant="default">Direct Uploads Enabled</Badge>
            <Badge variant="purple">Full Catalog & Reader</Badge>
            <Badge variant="secondary">
              Max File Size: {formatBytes(settings.max_file_size_bytes)}
            </Badge>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
            <div className="mb-2 flex items-center justify-between text-xs font-medium">
              <span className="flex items-center gap-1.5">
                <HardDrive className="h-3.5 w-3.5 text-blue-600" />
                Cloud Storage Usage
              </span>
              <span>
                {formatBytes(storageUsedBytes)} / {formatBytes(settings.storage_quota_bytes)} ({quotaPct}%)
              </span>
            </div>
            <Progress value={quotaPct} />
          </div>

          <div className="flex gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/admin">Open Admin Dashboard</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/upload">Upload Material</Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <CardDescription>Switch between light, dark, or system theme.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button
            type="button"
            variant={theme === "light" ? "default" : "outline"}
            onClick={() => setTheme("light")}
          >
            <Sun className="h-4 w-4" />
            Light Mode
          </Button>
          <Button
            type="button"
            variant={theme === "dark" ? "default" : "outline"}
            onClick={() => setTheme("dark")}
          >
            <Moon className="h-4 w-4" />
            Dark Mode
          </Button>
          <Button
            type="button"
            variant={theme === "system" ? "default" : "outline"}
            onClick={() => setTheme("system")}
          >
            System Default
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
