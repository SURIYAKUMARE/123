"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { motion, AnimatePresence } from "framer-motion";
import {
  BookOpen,
  Clock,
  FileText,
  FolderKanban,
  HardDrive,
  Heart,
  Home,
  Image as ImageIcon,
  Layers,
  Menu,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  UploadCloud,
  X,
} from "lucide-react";
import { useAuth } from "@/components/providers/app-providers";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { cn, formatBytes } from "@/lib/format";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/materials", label: "All Materials", icon: Layers },
  { href: "/upload", label: "Upload Material", icon: UploadCloud },
  { href: "/pdf-library", label: "PDF Library", icon: FileText },
  { href: "/image-gallery", label: "Image Gallery", icon: ImageIcon },
  { href: "/categories", label: "Categories", icon: FolderKanban },
  { href: "/favorites", label: "Favorites", icon: Heart },
  { href: "/recent", label: "Recent Uploads", icon: Clock },
  { href: "/admin", label: "Admin Dashboard", icon: ShieldCheck },
  { href: "/profile", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { theme, setTheme } = useTheme();
  const { user, settings, storageUsedBytes } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const quotaPct =
    settings.storage_quota_bytes > 0
      ? Math.min(100, Math.round((storageUsedBytes / settings.storage_quota_bytes) * 100))
      : 0;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-3 rounded-xl px-2 py-1.5"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white shadow-md shadow-blue-600/20">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <span className="block text-base font-bold tracking-tight text-slate-900 dark:text-white">
              MaterialHub
            </span>
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Digital Library
            </span>
          </div>
        </Link>

        <Button asChild className="w-full justify-center">
          <Link href="/upload" onClick={() => setMobileOpen(false)}>
            <UploadCloud className="h-4 w-4" />
            Upload Material
          </Link>
        </Button>

        <nav className="space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                  active
                    ? "bg-gradient-to-r from-blue-50 to-violet-50 text-blue-700 shadow-xs ring-1 ring-blue-200/70 dark:from-blue-950/60 dark:to-violet-950/50 dark:text-blue-300 dark:ring-blue-800/60"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100"
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    active ? "text-blue-600 dark:text-blue-400" : "text-slate-400"
                  )}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 pt-4">
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/90 p-3.5 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="mb-2 flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
            <span className="flex items-center gap-1.5">
              <HardDrive className="h-3.5 w-3.5 text-blue-600" />
              Cloud Storage
            </span>
            <span>{quotaPct}%</span>
          </div>
          <Progress value={quotaPct} />
          <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            {formatBytes(storageUsedBytes)} of {formatBytes(settings.storage_quota_bytes)} used
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                {user?.profile?.full_name || "Open Library"}
              </p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                Direct Cloud Access
              </p>
            </div>
            <Badge variant="purple">Workspace</Badge>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0A0F1E] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-68 border-r border-slate-200/80 bg-white/95 backdrop-blur-md lg:block dark:border-slate-800/80 dark:bg-slate-950/90">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs lg:hidden"
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 280 }}
              className="fixed inset-y-0 left-0 z-50 w-72 border-r border-slate-200 bg-white shadow-2xl lg:hidden dark:border-slate-800 dark:bg-slate-950"
            >
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileOpen(false)}
                className="absolute right-3 top-3 rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
              {sidebarContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="lg:pl-68">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur-md sm:px-6 dark:border-slate-800/80 dark:bg-slate-950/85">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 lg:hidden">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-violet-600 text-white">
                <BookOpen className="h-4 w-4" />
              </div>
              <span className="font-bold text-slate-900 dark:text-white">MaterialHub</span>
            </div>
            <div className="hidden items-center gap-2 text-xs font-medium text-slate-500 lg:flex dark:text-slate-400">
              <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              Persistent Cloud Catalog
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Toggle color theme"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
              <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
            </Button>

            <Button asChild size="sm" className="hidden sm:inline-flex">
              <Link href="/upload">
                <UploadCloud className="h-4 w-4" />
                Upload
              </Link>
            </Button>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
}
