#!/usr/bin/env node
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const repoRoot = path.resolve(root, "..");

const svgPath = path.resolve(repoRoot, "assets/logo.svg");
const ogPath = path.resolve(repoRoot, "assets/og-card-1200x630.png");

if (!fs.existsSync(svgPath)) {
  console.error("Missing SVG:", svgPath);
  process.exit(1);
}

const svgBuf = fs.readFileSync(svgPath);

const targets = [
  { out: path.resolve(root, "src/app/apple-icon.png"), size: 180 },
  { out: path.resolve(root, "public/icon-192.png"),    size: 192 },
  { out: path.resolve(root, "public/icon-512.png"),    size: 512 },
  { out: path.resolve(root, "public/favicon-32.png"),  size: 32  },
  { out: path.resolve(root, "public/favicon-16.png"),  size: 16  },
];

for (const t of targets) {
  await sharp(svgBuf, { density: 384 })
    .resize(t.size, t.size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9, palette: false })
    .toFile(t.out);
  console.log("✓", path.relative(root, t.out), `${t.size}x${t.size}`);
}

if (fs.existsSync(ogPath)) {
  const ogOut = path.resolve(root, "src/app/opengraph-image.png");
  const twOut = path.resolve(root, "src/app/twitter-image.png");
  fs.copyFileSync(ogPath, ogOut);
  fs.copyFileSync(ogPath, twOut);
  console.log("✓ src/app/opengraph-image.png");
  console.log("✓ src/app/twitter-image.png");
} else {
  console.warn("(skipped) og-card-1200x630.png not found at", ogPath);
}

console.log("\nDone — Next.js will pick up icon.svg / apple-icon.png / opengraph-image.png automatically.");
