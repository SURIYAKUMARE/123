"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, ExternalLink, Lock, QrCode, Share2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import type { MaterialWithMeta } from "@/types/database";

interface ShareDialogProps {
  material: MaterialWithMeta | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ShareDialog({ material, open, onOpenChange }: ShareDialogProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  const shareUrl =
    typeof window !== "undefined" && material
      ? `${window.location.origin}/materials/${material.id}`
      : "";

  useEffect(() => {
    if (!open || !material || !shareUrl || material.visibility !== "public") return;
    let active = true;

    QRCode.toDataURL(shareUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: "#1e293b",
        light: "#ffffff",
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl("");
      });

    return () => {
      active = false;
    };
  }, [open, material, shareUrl]);

  async function handleCopy() {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success("Shareable link copied to clipboard");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Failed to copy link");
    }
  }

  if (!material) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Share2 className="h-5 w-5 text-blue-600" />
            Share Material
          </DialogTitle>
          <DialogDescription className="truncate">{material.title}</DialogDescription>
        </DialogHeader>

        {material.visibility === "private" ? (
          <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <div className="flex items-center gap-2 font-semibold">
              <Lock className="h-4 w-4" />
              Private Material
            </div>
            <p className="text-xs leading-relaxed">
              This material is marked <strong>Private</strong>. Only administrators and users with private access permissions can open this link. Public QR sharing is disabled for private assets.
            </p>
            <div className="flex gap-2">
              <Input readOnly value={shareUrl} className="text-xs" />
              <Button variant="outline" size="icon" onClick={handleCopy} aria-label="Copy link">
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <Badge variant="success">Public Material</Badge>
              <span className="text-xs text-slate-500">Anyone with link can view</span>
            </div>

            {qrDataUrl && (
              <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                <img
                  src={qrDataUrl}
                  alt={`QR Code for ${material.title}`}
                  className="h-44 w-44 rounded-xl border border-slate-200 bg-white p-2"
                />
                <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
                  <QrCode className="h-3.5 w-3.5" />
                  Scan to open on mobile or tablet
                </p>
              </div>
            )}

            <div className="flex gap-2">
              <Input readOnly value={shareUrl} className="text-xs" aria-label="Share URL" />
              <Button onClick={handleCopy} variant="default" className="shrink-0">
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>

            {qrDataUrl && (
              <div className="flex justify-end">
                <Button asChild variant="outline" size="sm">
                  <a href={qrDataUrl} download={`${material.title.replace(/\s+/g, "_")}-qr.png`}>
                    <ExternalLink className="h-3.5 w-3.5" />
                    Download QR PNG
                  </a>
                </Button>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
