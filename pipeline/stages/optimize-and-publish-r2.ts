import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { DataManifest, PipelineContext, StageResult } from "../types.ts";
import { readJsonIfExists, runConcurrent, sha256Short, writeJsonFile } from "../utils.ts";

export const ASSET_DIRS_TO_OPTIMIZE = [
  "factor",
  "icons",
  "rank",
  "skills",
  "statusrank",
  "track_conditions",
] as const;

const LOSSLESS_DIRS = new Set<string>(["factor", "icons", "skills", "track_conditions"]);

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
  /** Always upload even if hash matches cache (e.g. manifest.json). */
  alwaysUpload?: boolean;
}

function detectWebpEncoder(): "cwebp" | "ffmpeg" | null {
  for (const tool of ["cwebp", "ffmpeg"] as const) {
    const probe = spawnSync(tool, ["-version"], { encoding: "utf8" });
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

export function planPublicWebpUploads(ctx: PipelineContext): R2PublishItem[] {
  const assetsRoot = path.join(ctx.siteRoot, "public", "assets");
  const items: R2PublishItem[] = [];

  for (const dir of ASSET_DIRS_TO_OPTIMIZE) {
    const srcDir = path.join(assetsRoot, dir);
    if (!fs.existsSync(srcDir)) continue;
    for (const file of fs.readdirSync(srcDir).sort()) {
      if (!file.toLowerCase().endsWith(".webp")) continue;
      items.push({
        localPath: path.join(srcDir, file),
        r2Key: `assets/${dir}/${file}`,
        contentType: "image/webp",
        cacheControl: "public, max-age=31536000, immutable",
      });
    }
  }
  return items;
}

function walkWebpFiles(dir: string, root: string, out: R2PublishItem[]): void {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkWebpFiles(full, root, out);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".webp")) {
      const r2Key = path.relative(root, full).split(path.sep).join("/");
      out.push({
        localPath: full,
        r2Key,
        contentType: "image/webp",
        cacheControl: "public, max-age=31536000, immutable",
      });
    }
  }
}

/**
 * Scan `.data/akamaized-assets/` for extracted support card and character stand WebP files.
 * Relative paths mirror exact R2 keys (`support/<id>/<id>/01.webp`, `assets/chara_stand/.../01.webp`).
 */
export function planAkamaizedWebpUploads(ctx: PipelineContext): R2PublishItem[] {
  const items: R2PublishItem[] = [];
  walkWebpFiles(ctx.akamaizedAssetsDir, ctx.akamaizedAssetsDir, items);
  return items;
}

export function buildR2UploadPlan(ctx: PipelineContext, webpItems: WebpConversionPlanItem[]): R2PublishItem[] {
  const uploadsByKey = new Map<string, R2PublishItem>();
  const manifestPath = path.join(ctx.publicDataDir, "manifest.json");
  const manifest = readJsonIfExists<DataManifest>(manifestPath);

  if (manifest) {
    for (const entry of Object.values(manifest.shards)) {
      uploadsByKey.set(`data/${entry.file}`, {
        localPath: path.join(ctx.publicDataDir, entry.file),
        r2Key: `data/${entry.file}`,
        contentType: "application/json; charset=utf-8",
        cacheControl: "public, max-age=31536000, immutable",
      });
    }
    uploadsByKey.set("data/manifest.json", {
      localPath: manifestPath,
      r2Key: "data/manifest.json",
      contentType: "application/json; charset=utf-8",
      cacheControl: "public, max-age=60, stale-while-revalidate=300",
      alwaysUpload: true,
    });
  }

  for (const item of planPublicWebpUploads(ctx)) {
    uploadsByKey.set(item.r2Key, item);
  }

  for (const item of webpItems) {
    uploadsByKey.set(item.r2Key, {
      localPath: item.destPath,
      r2Key: item.r2Key,
      contentType: "image/webp",
      cacheControl: "public, max-age=31536000, immutable",
    });
  }

  for (const item of planAkamaizedWebpUploads(ctx)) {
    uploadsByKey.set(item.r2Key, item);
  }

  return [...uploadsByKey.values()];
}

export async function runOptimizeAndPublishR2(ctx: PipelineContext): Promise<StageResult> {
  const encoder = detectWebpEncoder();
  const plan = planWebpConversions(ctx);
  const publicWebpItems = planPublicWebpUploads(ctx);
  const akamaizedWebpItems = planAkamaizedWebpUploads(ctx);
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
    const dirSegment = item.r2Key.split("/")[1] ?? "";
    const lossless = LOSSLESS_DIRS.has(dirSegment);
    convertPngToWebp(encoder, item.sourcePath, item.destPath, lossless);
    hashCache[item.r2Key] = srcHash;
    converted++;
    totalWebpBytes += fs.statSync(item.destPath).size;
  }

  if (!ctx.dryRun && converted > 0) {
    writeJsonFile(hashCachePath, hashCache, { pretty: true });
  }

  const uploads = buildR2UploadPlan(ctx, plan);
  const uploadCachePath = path.join(ctx.cacheDir, "r2-uploaded-hashes.json");
  const uploadCache = readJsonIfExists<Record<string, string>>(uploadCachePath) ?? {};
  const forceUpload = process.env.R2_FORCE_UPLOAD === "1" || process.argv.includes("--force-upload");
  const bucket = process.env.R2_BUCKET?.trim() || "almond-eye-bucket";
  const endpoint = process.env.R2_ENDPOINT?.trim() || "https://cdn.almond-eye.tech";

  let pendingUploads = 0;
  let skippedUploads = 0;
  for (const item of uploads) {
    if (forceUpload || item.alwaysUpload || !fs.existsSync(item.localPath)) {
      pendingUploads++;
      continue;
    }
    const fileHash = sha256Short(fs.readFileSync(item.localPath), 12);
    if (uploadCache[item.r2Key] === fileHash) {
      skippedUploads++;
    } else {
      pendingUploads++;
    }
  }

  if (ctx.dryRun) {
    const summary =
      `[dry-run] WebP assets: ${publicWebpItems.length} public + ${akamaizedWebpItems.length} akamaized + ${plan.length} PNGs (${(totalSourceBytes / (1024 * 1024)).toFixed(1)} MB) -> ${converted} to convert; ` +
      `R2 upload plan: ${uploads.length} total (${pendingUploads} pending, ${skippedUploads} already uploaded) -> r2://${bucket} (${endpoint})`;
    console.log(summary);
    return {
      stage: "publish-r2",
      status: "dry-run",
      summary,
      details: {
        encoder,
        pngCount: plan.length,
        publicWebpCount: publicWebpItems.length,
        akamaizedWebpCount: akamaizedWebpItems.length,
        converted,
        cached,
        uploadCount: uploads.length,
        pendingUploads,
        skippedUploads,
        bucket,
        endpoint,
      },
    };
  }

  // Publish via wrangler r2 object put when R2_PUBLISH=1 or --publish is passed
  const shouldPublish = process.env.R2_PUBLISH === "1" || process.argv.includes("--publish");
  let uploaded = 0;
  let uploadSkipped = 0;

  if (shouldPublish) {
    const localWrangler = path.join(ctx.siteRoot, "node_modules", ".bin", "wrangler");
    const wranglerCmd = fs.existsSync(localWrangler) ? localWrangler : "npx";
    const wranglerBaseArgs = wranglerCmd === "npx" ? ["wrangler"] : [];
    const wranglerProbe = spawnSync(wranglerCmd, [...wranglerBaseArgs, "--version"], { encoding: "utf8" });
    if (wranglerProbe.status !== 0) {
      throw new Error("Wrangler CLI is required for live R2 publishing. Run with --dry-run or omit --publish.");
    }

    const toUpload: { item: R2PublishItem; fileHash: string }[] = [];
    for (const item of uploads) {
      const fileHash = sha256Short(fs.readFileSync(item.localPath), 12);
      if (!forceUpload && !item.alwaysUpload && uploadCache[item.r2Key] === fileHash) {
        uploadSkipped++;
        continue;
      }
      toUpload.push({ item, fileHash });
    }

    const concurrency = Number(process.env.R2_CONCURRENCY) || 8;
    const uploadAttempt = (item: R2PublishItem): Promise<void> =>
      new Promise((resolve, reject) => {
        const child = spawn(
          wranglerCmd,
          [
            ...wranglerBaseArgs,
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
          { stdio: ["ignore", "pipe", "pipe"] },
        );
        let stderr = "";
        child.stderr.on("data", (chunk: Buffer) => {
          stderr += chunk.toString("utf8");
        });
        child.on("error", (err) => reject(err));
        child.on("close", (code) => {
          if (code === 0) resolve();
          else reject(new Error(`Failed to upload ${item.r2Key} to R2: ${stderr.trim() || `exit ${code}`}`));
        });
      });

    const uploadOne = async (item: R2PublishItem): Promise<void> => {
      const maxRetries = 3;
      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          await uploadAttempt(item);
          return;
        } catch (err) {
          if (attempt >= maxRetries) throw err;
          const delayMs = 750 * attempt * attempt;
          console.warn(`[publish-r2] retry ${attempt}/${maxRetries - 1} for ${item.r2Key} in ${delayMs}ms...`);
          await new Promise((r) => setTimeout(r, delayMs));
        }
      }
    };

    // Always upload manifest.json last so clients never see a manifest pointing to un-uploaded shards.
    const regular = toUpload.filter((x) => !x.item.alwaysUpload);
    const trailing = toUpload.filter((x) => x.item.alwaysUpload);
    let dirtyCount = 0;

    try {
      await runConcurrent(regular, concurrency, async ({ item, fileHash }) => {
        await uploadOne(item);
        uploadCache[item.r2Key] = fileHash;
        uploaded++;
        dirtyCount++;
        if (uploaded % 50 === 0 || uploaded === regular.length) {
          console.log(`  [publish-r2] uploaded ${uploaded}/${toUpload.length} objects to r2://${bucket}...`);
        }
        if (dirtyCount >= 50) {
          dirtyCount = 0;
          writeJsonFile(uploadCachePath, uploadCache, { pretty: true });
        }
      });

      for (const { item, fileHash } of trailing) {
        await uploadOne(item);
        uploadCache[item.r2Key] = fileHash;
        uploaded++;
      }
    } finally {
      if (uploaded > 0) {
        writeJsonFile(uploadCachePath, uploadCache, { pretty: true });
      }
    }
  }

  const summary =
    `WebP ready: ${publicWebpItems.length} public + ${akamaizedWebpItems.length} akamaized + ${converted} converted (${cached} cached); ` +
    `R2 plan=${uploads.length} (${uploaded} uploaded, ${shouldPublish ? uploadSkipped : skippedUploads} cached${shouldPublish ? "" : "; pass --publish to upload"})`;
  console.log(summary);
  return {
    stage: "publish-r2",
    status: "ok",
    summary,
    details: {
      encoder,
      pngCount: plan.length,
      publicWebpCount: publicWebpItems.length,
      akamaizedWebpCount: akamaizedWebpItems.length,
      converted,
      cached,
      totalSourceBytes,
      totalWebpBytes,
      uploadCount: uploads.length,
      uploaded,
      skippedUploads: shouldPublish ? uploadSkipped : skippedUploads,
    },
  };
}
