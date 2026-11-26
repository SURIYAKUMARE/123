"use client";

export interface ProcessedFileAsset {
  fileHash: string;
  previewDataUrl: string | null;
  thumbnailBlob: Blob | null;
  pageCount: number | null;
  width: number | null;
  height: number | null;
}

export async function computeFileSha256(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

function canvasToBlob(canvas: HTMLCanvasElement, mime = "image/webp", quality = 0.85): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        canvas.toBlob((fallback) => resolve(fallback), "image/png");
      },
      mime,
      quality
    );
  });
}

export async function processPdfForPreview(file: File): Promise<{
  previewDataUrl: string | null;
  thumbnailBlob: Blob | null;
  pageCount: number | null;
}> {
  try {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjs.getDocument({ data: new Uint8Array(arrayBuffer) });
    const pdf = await loadingTask.promise;
    const pageCount = pdf.numPages;

    const firstPage = await pdf.getPage(1);
    const unscaledViewport = firstPage.getViewport({ scale: 1 });
    const targetWidth = 720;
    const scale = Math.min(2, Math.max(0.5, targetWidth / unscaledViewport.width));
    const viewport = firstPage.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);

    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    await firstPage.render({
      canvas,
      canvasContext: ctx ?? undefined,
      viewport,
    }).promise;

    const previewDataUrl = canvas.toDataURL("image/webp", 0.86);
    const thumbnailBlob = await canvasToBlob(canvas, "image/webp", 0.85);

    await pdf.destroy();

    return {
      previewDataUrl,
      thumbnailBlob,
      pageCount,
    };
  } catch {
    return {
      previewDataUrl: null,
      thumbnailBlob: null,
      pageCount: null,
    };
  }
}

export async function processImageForPreview(file: File): Promise<{
  previewDataUrl: string | null;
  thumbnailBlob: Blob | null;
  width: number | null;
  height: number | null;
}> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = async () => {
      try {
        const naturalWidth = img.naturalWidth || null;
        const naturalHeight = img.naturalHeight || null;

        const maxDim = 720;
        const ratio =
          naturalWidth && naturalHeight
            ? Math.min(1, maxDim / Math.max(naturalWidth, naturalHeight))
            : 1;

        const targetW = Math.max(1, Math.round((naturalWidth || 720) * ratio));
        const targetH = Math.max(1, Math.round((naturalHeight || 720) * ratio));

        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;

        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, targetW, targetH);
        }

        const previewDataUrl = canvas.toDataURL("image/webp", 0.86);
        const thumbnailBlob = await canvasToBlob(canvas, "image/webp", 0.85);

        URL.revokeObjectURL(objectUrl);
        resolve({
          previewDataUrl,
          thumbnailBlob,
          width: naturalWidth,
          height: naturalHeight,
        });
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve({ previewDataUrl: null, thumbnailBlob: null, width: null, height: null });
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ previewDataUrl: null, thumbnailBlob: null, width: null, height: null });
    };

    img.src = objectUrl;
  });
}

export function uploadToSignedUrlWithProgress(
  signedUrl: string,
  fileBody: Blob,
  onProgress?: (percent: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", signedUrl, true);
    xhr.setRequestHeader("x-upsert", "false");

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve();
      } else {
        reject(new Error(`Cloud storage upload failed (${xhr.status}): ${xhr.responseText || "Unknown error"}`));
      }
    };

    xhr.onerror = () => {
      reject(new Error("Network error while uploading file to cloud storage."));
    };

    const formData = new FormData();
    formData.append("cacheControl", "3600");
    formData.append("", fileBody);
    xhr.send(formData);
  });
}
