"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Edit3, FolderKanban, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/app-providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Category } from "@/types/database";

const PRESET_COLORS = [
  "#2563eb",
  "#7c3aed",
  "#4f46e5",
  "#0284c7",
  "#059669",
  "#d97706",
  "#dc2626",
  "#db2777",
];

export function CategoriesClient({ initialCategories }: { initialCategories: Category[] }) {
  const { user } = useAuth();
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState("#2563eb");
  const [saving, setSaving] = useState(false);

  function openCreate() {
    setEditing(null);
    setName("");
    setDescription("");
    setColor("#2563eb");
    setDialogOpen(true);
  }

  function openEdit(cat: Category) {
    setEditing(cat);
    setName(cat.name);
    setDescription(cat.description);
    setColor(cat.color);
    setDialogOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const endpoint = editing ? `/api/categories/${editing.id}` : "/api/categories";
      const method = editing ? "PATCH" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description, color }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to save category.");
        return;
      }

      if (editing) {
        setCategories((prev) =>
          prev.map((c) => (c.id === editing.id ? { ...c, ...data.category } : c))
        );
        toast.success("Category updated");
      } else {
        setCategories((prev) =>
          [...prev, data.category].sort((a, b) => a.name.localeCompare(b.name))
        );
        toast.success("Category created");
      }
      setDialogOpen(false);
    } catch {
      toast.error("Failed to save category.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(cat: Category) {
    try {
      const res = await fetch(`/api/categories/${cat.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        toast.error(data.error || "Failed to delete category.");
        return;
      }
      setCategories((prev) => prev.filter((c) => c.id !== cat.id));
      toast.success(`Deleted "${cat.name}"`);
    } catch {
      toast.error("Failed to delete category.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            <FolderKanban className="h-6 w-6 text-blue-600" />
            Categories
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Browse materials organized by subject area and collection.
          </p>
        </div>

        {user?.isAdmin && (
          <Button type="button" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            New Category
          </Button>
        )}
      </div>

      {categories.length === 0 ? (
        <Card className="p-12 text-center">
          <CardTitle>No categories yet</CardTitle>
          <CardDescription className="mt-2">
            {user?.isAdmin
              ? "Create your first category to organize uploaded documents and images."
              : "Administrators have not added categories yet."}
          </CardDescription>
          {user?.isAdmin && (
            <div className="mt-5">
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" />
                Create Category
              </Button>
            </div>
          )}
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((cat) => (
            <Card key={cat.id} className="group flex flex-col justify-between transition hover:border-blue-300 hover:shadow-md">
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-sm"
                      style={{ backgroundColor: cat.color }}
                    >
                      <FolderKanban className="h-5 w-5" />
                    </div>
                    <div>
                      <CardTitle>{cat.name}</CardTitle>
                      <Badge variant="secondary" className="mt-1">
                        {cat.material_count ?? 0} material(s)
                      </Badge>
                    </div>
                  </div>
                  {user?.isAdmin && (
                    <div className="flex items-center gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Edit ${cat.name}`}
                        onClick={() => openEdit(cat)}
                      >
                        <Edit3 className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Delete ${cat.name}`}
                        onClick={() => handleDelete(cat)}
                      >
                        <Trash2 className="h-4 w-4 text-red-500" />
                      </Button>
                    </div>
                  )}
                </div>
                {cat.description && (
                  <CardDescription className="pt-2">{cat.description}</CardDescription>
                )}
              </CardHeader>
              <CardContent>
                <Button asChild variant="outline" size="sm" className="w-full justify-between">
                  <Link href={`/materials?categoryId=${cat.id}`}>
                    Browse Materials
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Category" : "Create Category"}</DialogTitle>
            <DialogDescription>
              Organize materials cleanly across the catalog and upload forms.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium">Category Name *</label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Computer Networks"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium">Description</label>
              <Textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief summary of materials in this category"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium">Badge Color</label>
              <div className="flex flex-wrap gap-2">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={`h-7 w-7 rounded-full border-2 transition ${
                      color === c ? "scale-110 border-slate-900 dark:border-white" : "border-transparent"
                    }`}
                    style={{ backgroundColor: c }}
                    aria-label={`Select color ${c}`}
                  />
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : editing ? "Save Changes" : "Create Category"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
