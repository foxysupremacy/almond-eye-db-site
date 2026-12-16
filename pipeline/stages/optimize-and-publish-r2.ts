import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { DataManifest, PipelineContext, StageResult } from "../types.ts";
import { readJsonIfExists, sha256Short, writeJsonFile } from "../utils.ts";

const ASSET_DIRS_TO_OPTIMIZE = ["rank", "skills", "statusrank", "track_conditions"] as const;

export interface WebpConversionPlanItem {
  sourcePath: string;
  destPath: string;
  r2Key: string;
  sourceBytes: number;
}

export interface R2PublishItem {
  localPath: string;
  r2Key: string;
  contentType: string;
  cacheControl: string;
}

function detectWebpEncoder(): "cwebp" | "ffmpeg" | null {
  for (const tool of ["cwebp", "ffmpeg"] as const) {
    const probe = spawnSync(tool, [tool === "ffmpeg" ? "-version" : "-version"], {
      encoding: "utf8",
    });
    if (!probe.error && probe.status === 0) return tool;
  }
  return null;
}

function convertPngToWebp(
  encoder: "cwebp" | "ffmpeg",
  src: string,
  dest: string,
  lossless: boolean,
): void {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const args =
    encoder === "cwebp"
      ? [...(lossless ? ["-lossless"] : ["-q", "85"]), "-quiet", src, "-o", dest]
      : [
          "-y",
          "-loglevel",
          "error",
          "-i",
          src,
          "-c:v",
          "libwebp",
          ...(lossless ? ["-lossless", "1"] : ["-quality", "85"]),
          dest,
        ];
  const res = spawnSync(encoder, args, { encoding: "utf8" });
  if (res.status !== 0 || res.error) {
    throw new Error(`WebP conversion failed for ${src}: ${res.stderr || res.error?.message}`);
  }
}

export function planWebpConversions(ctx: PipelineContext): WebpConversionPlanItem[] {
  const assetsRoot = path.join(ctx.siteRoot, "public", "assets");
  const stagingRoot = path.join(ctx.siteRoot, ".data", "r2-staging", "assets");
  const items: WebpConversionPlanItem[] = [];

  for (const dir of ASSET_DIRS_TO_OPTIMIZE) {
    const srcDir = path.join(assetsRoot, dir);
    if (!fs.existsSync(srcDir)) continue;
    for (const file of fs.readdirSync(srcDir).sort()) {
      if (!file.toLowerCase().endsWith(".png")) continue;
      const sourcePath = path.join(srcDir, file);
      const webpName = file.replace(/\.png$/i, ".webp");
      const destPath = path.join(stagingRoot, dir, webpName);
      items.push({
        sourcePath,
        destPath,
        r2Key: `assets/${dir}/${webpName}`,
        sourceBytes: fs.statSync(sourcePath).size,
      });
    }
  }
  return items;
}

export function buildR2UploadPlan(ctx: PipelineContext, webpItems: WebpConversionPlanItem[]): R2PublishItem[] {
  const uploads: R2PublishItem[] = [];
  const manifestPath = path.join(ctx.publicDataDir, "manifest.json");
  const manifest = readJsonIfExists<DataManifest>(manifestPath);

  if (manifest) {
    for (const entry of Object.values(manifest.shards)) {
      uploads.push({
        localPath: path.join(ctx.publicDataDir, entry.file),
        r2Key: `data/${entry.file}`,
        contentType: "application/json; charset=utf-8",
        cacheControl: "public, max-age=31536000, immutable",
      });
    }
    uploads.push({
      localPath: manifestPath,
      r2Key: "data/manifest.json",
      contentType: "application/json; charset=utf-8",
      cacheControl: "public, max-age=60, stale-while-revalidate=300",
    });
  }

  for (const item of webpItems) {
    uploads.push({
      localPath: item.destPath,
      r2Key: item.r2Key,
      contentType: "image/webp",
      cacheControl: "public, max-age=31536000, immutable",
    });
  }

  return uploads;
}

export async function runOptimizeAndPublishR2(ctx: PipelineContext): Promise<StageResult> {
  const encoder = detectWebpEncoder();
  const plan = planWebpConversions(ctx);
  const hashCachePath = path.join(ctx.cacheDir, "webp-hashes.json");
  const hashCache = readJsonIfExists<Record<string, string>>(hashCachePath) ?? {};

  let converted = 0;
  let cached = 0;
  let totalSourceBytes = 0;
  let totalWebpBytes = 0;

  for (const item of plan) {
    totalSourceBytes += item.sourceBytes;
    const srcHash = ctx.dryRun
      ? `${item.sourceBytes}`
      : sha256Short(fs.readFileSync(item.sourcePath), 12);

    if (hashCache[item.r2Key] === srcHash && fs.existsSync(item.destPath)) {
      cached++;
      totalWebpBytes += fs.statSync(item.destPath).size;
      continue;
    }

    if (ctx.dryRun) {
      converted++;
      continue;
    }

    if (!encoder) {
      throw new Error(
        "Neither `cwebp` nor `ffmpeg` is available on PATH for WebP conversion. Install ffmpeg/webp or run with --dry-run.",
      );
    }
    const lossless = item.r2Key.includes("/skills/") || item.r2Key.includes("/track_conditions/");
    convertPngToWebp(encoder, item.sourcePath, item.destPath, lossless);
    hashCache[item.r2Key] = srcHash;
    converted++;
    totalWebpBytes += fs.statSync(item.destPath).size;
  }

  if (!ctx.dryRun && converted > 0) {
    writeJsonFile(hashCachePath, hashCache, { pretty: true });
  }

  const uploads = buildR2UploadPlan(ctx, plan);
  const bucket = process.env.R2_BUCKET?.trim() || "almond-eye-cdn";
  const endpoint = process.env.R2_ENDPOINT?.trim() || "https://cdn.almond-eye.tech";

  if (ctx.dryRun) {
    const summary =
      `[dry-run] WebP plan: ${plan.length} PNGs (${(totalSourceBytes / (1024 * 1024)).toFixed(1)} MB) in ${ASSET_DIRS_TO_OPTIMIZE.join(", ")} -> ${converted} to convert, ${cached} cached; R2 upload plan: ${uploads.length} objects -> r2://${bucket} (${endpoint})`;
    console.log(summary);
    return {
      stage: "publish-r2",
      status: "dry-run",
      summary,
      details: {
        encoder,
        pngCount: plan.length,
        converted,
        cached,
        uploadCount: uploads.length,
        bucket,
        endpoint,
      },
    };
  }

  // Publish via wrangler r2 object put when R2_PUBLISH=1 & wrangler available
  const shouldPublish = process.env.R2_PUBLISH === "1" || process.argv.includes("--publish");
  let uploaded = 0;
  if (shouldPublish) {
    const wranglerProbe = spawnSync("npx", ["wrangler", "--version"], { encoding: "utf8" });
    if (wranglerProbe.status !== 0) {
      throw new Error("Wrangler CLI is required for live R2 publishing. Run with --dry-run or omit --publish.");
    }
    for (const item of uploads) {
      const res = spawnSync(
        "npx",
        [
          "wrangler",
          "r2",
          "object",
          "put",
          `${bucket}/${item.r2Key}`,
          "--file",
          item.localPath,
          "--content-type",
          item.contentType,
          "--cache-control",
          item.cacheControl,
          "--remote",
        ],
        { encoding: "utf8" },
      );
      if (res.status !== 0) {
        throw new Error(`Failed to upload ${item.r2Key} to R2: ${res.stderr}`);
      }
      uploaded++;
    }
  }

  const summary =
    `WebP optimized: ${converted} converted, ${cached} cached (${(totalSourceBytes / (1024 * 1024)).toFixed(1)} MB -> ${(totalWebpBytes / (1024 * 1024)).toFixed(2)} MB); R2 plan=${uploads.length} (${uploaded} uploaded${shouldPublish ? "" : "; pass --publish to upload"})`;
  console.log(summary);
  return {
    stage: "publish-r2",
    status: "ok",
    summary,
    details: { encoder, converted, cached, totalSourceBytes, totalWebpBytes, uploadCount: uploads.length, uploaded },
  };
}
