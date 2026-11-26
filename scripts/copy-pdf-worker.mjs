import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const candidates = [
  path.join(root, "node_modules", "pdfjs-dist", "build", "pdf.worker.min.mjs"),
  path.join(root, "node_modules", "pdfjs-dist", "build", "pdf.worker.mjs"),
  path.join(root, "node_modules", "pdfjs-dist", "legacy", "build", "pdf.worker.min.mjs"),
];

const targetDir = path.join(root, "public");
const targetFile = path.join(targetDir, "pdf.worker.min.mjs");

const source = candidates.find((candidate) => fs.existsSync(candidate));
if (!source) {
  console.warn("[copy-pdf-worker] pdfjs-dist worker not found yet, skipping.");
  process.exit(0);
}

fs.mkdirSync(targetDir, { recursive: true });
fs.copyFileSync(source, targetFile);
console.log(`[copy-pdf-worker] Copied ${path.relative(root, source)} -> public/pdf.worker.min.mjs`);
