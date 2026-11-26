"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Maximize2,
  Minimize2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface PdfReaderProps {
  url: string;
  fileName: string;
  onDownload: () => void;
}

export function PdfReader({ url, fileName, onDownload }: PdfReaderProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [scale, setScale] = useState(1.2);
  const [loadingDoc, setLoadingDoc] = useState(true);
  const [renderingPage, setRenderingPage] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Load PDF document
  useEffect(() => {
    let cancelled = false;
    let loadedDoc: PDFDocumentProxy | null = null;

    async function load() {
      setLoadingDoc(true);
      setError(null);
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        const loadingTask = pdfjs.getDocument({ url, withCredentials: false });
        const doc = await loadingTask.promise;
        if (cancelled) {
          await doc.destroy();
          return;
        }
        loadedDoc = doc;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setPageNumber(1);
        setPageInput("1");
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load PDF document.");
        }
      } finally {
        if (!cancelled) setLoadingDoc(false);
      }
    }

    load();

    return () => {
      cancelled = true;
      if (loadedDoc) {
        loadedDoc.destroy().catch(() => {});
      }
    };
  }, [url]);

  // Render active page
  const renderPage = useCallback(async () => {
    if (!pdfDoc || !canvasRef.current) return;

    if (renderTaskRef.current) {
      try {
        renderTaskRef.current.cancel();
      } catch {
        // ignore cancel error
      }
    }

    setRenderingPage(true);
    try {
      const page = await pdfDoc.getPage(pageNumber);
      const viewport = page.getViewport({ scale });
      const canvas = canvasRef.current;
      if (!canvas) return;

      const outputScale = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(viewport.width * outputScale);
      canvas.height = Math.floor(viewport.height * outputScale);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;

      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.setTransform(outputScale, 0, 0, outputScale, 0, 0);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, viewport.width, viewport.height);
      }

      const task = page.render({
        canvas,
        canvasContext: ctx ?? undefined,
        viewport,
      });
      renderTaskRef.current = task;
      await task.promise;
    } catch (err: unknown) {
      if (err && typeof err === "object" && "name" in err && err.name === "RenderingCancelledException") {
        return;
      }
    } finally {
      setRenderingPage(false);
    }
  }, [pdfDoc, pageNumber, scale]);

  useEffect(() => {
    renderPage();
  }, [renderPage]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  function goToPage(target: number) {
    const clamped = Math.max(1, Math.min(numPages || 1, target));
    setPageNumber(clamped);
    setPageInput(String(clamped));
  }

  async function toggleFullscreen() {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen().catch(() => {});
    } else {
      await document.exitFullscreen().catch(() => {});
    }
  }

  return (
    <div
      ref={containerRef}
      className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-950"
    >
      {/* PDF Reader Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="icon"
            variant="outline"
            disabled={pageNumber <= 1 || loadingDoc}
            onClick={() => goToPage(pageNumber - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = Number(pageInput);
              if (Number.isInteger(parsed)) goToPage(parsed);
            }}
            className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300"
          >
            <Input
              aria-label="Page number"
              className="h-8 w-14 px-2 text-center text-xs"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
            />
            <span className="whitespace-nowrap font-medium">/ {numPages || "—"}</span>
          </form>

          <Button
            type="button"
            size="icon"
            variant="outline"
            disabled={pageNumber >= numPages || loadingDoc}
            onClick={() => goToPage(pageNumber + 1)}
            aria-label="Next page"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="icon"
            variant="outline"
            onClick={() => setScale((s) => Math.max(0.5, Number((s - 0.2).toFixed(2))))}
            aria-label="Zoom out"
          >
            <ZoomOut className="h-4 w-4" />
          </Button>
          <span className="w-12 text-center text-xs font-medium text-slate-600 dark:text-slate-300">
            {Math.round(scale * 100)}%
          </span>
          <Button
            type="button"
            size="icon"
            variant="outline"
            onClick={() => setScale((s) => Math.min(2.6, Number((s + 0.2).toFixed(2))))}
            aria-label="Zoom in"
          >
            <ZoomIn className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={() => setScale(1.2)}
            aria-label="Reset zoom"
            title="Reset zoom"
          >
            <RotateCcw className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="outline"
            onClick={toggleFullscreen}
            aria-label="Toggle full screen"
            title={isFullscreen ? "Exit full screen" : "Full screen"}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>
          <Button type="button" size="sm" onClick={onDownload} title={`Download ${fileName}`}>
            <Download className="h-4 w-4" />
            <span className="hidden sm:inline">Download PDF</span>
          </Button>
        </div>
      </div>

      {/* Canvas Viewport */}
      <div className="relative flex min-h-[540px] max-h-[82vh] flex-1 items-start justify-center overflow-auto p-4 sm:p-6">
        {loadingDoc ? (
          <div className="my-auto flex flex-col items-center gap-3 text-sm text-slate-500">
            <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
            Loading PDF reader...
          </div>
        ) : error ? (
          <div className="my-auto max-w-md rounded-2xl border border-red-200 bg-red-50 p-5 text-center text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            <p className="font-semibold">Could not render PDF inline</p>
            <p className="mt-1 text-xs opacity-90">{error}</p>
            <Button size="sm" className="mt-4" onClick={onDownload}>
              <Download className="h-4 w-4" />
              Download Original PDF
            </Button>
          </div>
        ) : (
          <div className="relative">
            {renderingPage && (
              <div className="absolute right-3 top-3 z-10 rounded-full bg-slate-900/75 px-2.5 py-1 text-[11px] text-white">
                Rendering...
              </div>
            )}
            <canvas
              ref={canvasRef}
              className="rounded-lg bg-white shadow-xl ring-1 ring-slate-200 dark:ring-slate-800"
            />
          </div>
        )}
      </div>
    </div>
  );
}
