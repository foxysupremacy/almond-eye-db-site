import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Database } from "bun:sqlite";
import type { PipelineContext, StageResult } from "../types.ts";
import { fetchWithRetry, readJsonIfExists, runConcurrent, sha256Short, writeJsonFile } from "../utils.ts";
import {
  buildAkamaizedUrl,
  decryptUmaBundle,
  UMA_AKAMAIZED_DEFAULT_BASE_URL,
  UMA_AKAMAIZED_DEFAULT_PLATFORM,
  UMA_META_DB_KEY,
} from "./akamaized-crypto.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKER_SCRIPT = path.resolve(__dirname, "../helpers/akamaized_worker.py");
const UV_WORKER_PACKAGES = ["apsw-sqlite3mc", "UnityPy", "Pillow"] as const;
const DEFAULT_CONCURRENCY = 10;

/**
 * Unity stores `tex_support_card_<id>` as an anamorphic 2048x2048 power-of-two texture
 * that renders at a 3:4 portrait aspect ratio in-game (matching the original 300x400 PNGs).
 * Resizing to 600x800 restores the exact 3:4 ratio at 2x Retina sharpness and ~4x smaller size.
 */
export const SUPPORT_CARD_ART_SIZE = [600, 800] as const;

export type AkamaizedExtractKind = "raw" | "texture" | "atlas-sprites";

export interface AkamaizedAssetEntry {
  key: string;
  url: string;
  sha256?: string;
  destRelativePath: string;
  /** Absolute output path (file for `texture`/`raw`, directory for `atlas-sprites`). */
  destAbsolutePath?: string;
  /** Signed 64-bit XOR bundle key from `meta.a.e` as decimal string. */
  bundleKey?: string;
  /** `meta.a.m` asset module name. */
  assetModule?: string;
  /** `meta.a.h` bundle hash. */
  bundleHash?: string;
  /** Extraction mode (default: `raw` for stub adapter). */
  extractKind?: AkamaizedExtractKind;
  /** Expected Texture2D name (optional disambiguator). */
  expectedTextureName?: string;
  /** Sprite name prefixes when `extractKind === "atlas-sprites"`. */
  spritePrefixes?: string[];
  /** WebP lossless encoding flag for sharp UI icons. */
  lossless?: boolean;
  /** WebP lossy quality (1-100) when `lossless` is false. */
  quality?: number;
  /** Optional target `[width, height]` to un-stretch anamorphic Unity textures before saving. */
  resize?: readonly [number, number];
  /** Asset group label for summary reporting. */
  group?: "skills" | "support" | "chara_stand" | "rank" | "statusrank" | "track_conditions" | "icons";
}

export interface AkamaizedManifest {
  version: string;
  assets: AkamaizedAssetEntry[];
  missingInMeta?: string[];
}

export interface AkamaizedFetchConfig {
  baseUrl?: string;
  manifestUrl?: string;
  headers?: Record<string, string>;
  metaPath?: string;
  datDir?: string;
  platform?: string;
  dbKey?: string;
  offline?: boolean;
  force?: boolean;
}

export interface AkamaizedCdnAdapter {
  readonly name: string;
  isConfigured(config: AkamaizedFetchConfig): boolean;
  resolveManifest(config: AkamaizedFetchConfig): Promise<AkamaizedManifest>;
  fetchAsset(entry: AkamaizedAssetEntry, config: AkamaizedFetchConfig): Promise<Uint8Array>;
}

interface AkamaizedCache {
  version: string;
  hashes: Record<string, string>;
}

interface MetaRow {
  n: string;
  h: string;
  m: string;
  e: string;
}

interface TargetSpec {
  key: string;
  metaName: string;
  destRelativePath: string;
  destAbsolutePath: string;
  extractKind: "texture" | "atlas-sprites";
  expectedTextureName?: string;
  spritePrefixes?: string[];
  lossless: boolean;
  quality: number;
  resize?: readonly [number, number];
  group: NonNullable<AkamaizedAssetEntry["group"]>;
}

/**
 * Typed stub adapter for JSON-manifest Akamaized CDN sources (kept for backward compatibility & unit tests).
 */
export class DefaultAkamaizedStubAdapter implements AkamaizedCdnAdapter {
  readonly name = "akamaized-stub";

  isConfigured(config: AkamaizedFetchConfig): boolean {
    return Boolean(config.baseUrl && config.manifestUrl);
  }

  async resolveManifest(config: AkamaizedFetchConfig): Promise<AkamaizedManifest> {
    if (!config.manifestUrl) {
      throw new Error("Akamaized manifestUrl is not configured");
    }
    const res = await fetchWithRetry(config.manifestUrl, { headers: config.headers });
    return (await res.json()) as AkamaizedManifest;
  }

  async fetchAsset(entry: AkamaizedAssetEntry, config: AkamaizedFetchConfig): Promise<Uint8Array> {
    const resolvedUrl = entry.url.startsWith("http")
      ? entry.url
      : `${(config.baseUrl || "").replace(/\/$/, "")}/${entry.url.replace(/^\//, "")}`;
    const res = await fetchWithRetry(resolvedUrl, { headers: config.headers });
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (entry.sha256) {
      const actual = sha256Short(bytes, entry.sha256.length);
      if (actual !== entry.sha256) {
        throw new Error(`Checksum mismatch for ${entry.key}: expected ${entry.sha256}, got ${actual}`);
      }
    }
    return bytes;
  }
}

function invokePythonWorker<T>(subcmd: "query-meta" | "extract-batch", payload: unknown): T {
  const uvBin = process.env.UV_BIN?.trim() || "uv";
  const uvArgs = [
    "run",
    "--quiet",
    "--python",
    "3.12",
    ...UV_WORKER_PACKAGES.flatMap((pkg) => ["--with", pkg]),
    "python3",
    WORKER_SCRIPT,
    subcmd,
  ];
  const res = spawnSync(uvBin, uvArgs, {
    input: JSON.stringify(payload),
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (res.error) {
    throw new Error(`Failed to spawn ${uvBin} for akamaized_worker (${subcmd}): ${res.error.message}`);
  }
  if (res.status !== 0) {
    throw new Error(`akamaized_worker (${subcmd}) exited with ${res.status}: ${res.stderr || res.stdout}`);
  }
  return JSON.parse(res.stdout) as T;
}

/**
 * Collect exact `meta.a.n` targets needed by `almond-eye-db-site` from generated datasets + UI atlases.
 */
export function buildSiteAssetTargets(ctx: PipelineContext): TargetSpec[] {
  const targets: TargetSpec[] = [];
  const publicAssetsDir = path.join(ctx.siteRoot, "public", "assets");

  // 1. Skill icons referenced by skills.json, skills-inherit.json, character-evolutions.json
  const skillIconIds = new Set<number>();
  const skills = readJsonIfExists<{ iconId?: number | null }[]>(path.join(ctx.generatedDir, "skills.json")) ?? [];
  const inheritSkills =
    readJsonIfExists<{ iconId?: number | null }[]>(path.join(ctx.generatedDir, "skills-inherit.json")) ?? [];
  const evolutions =
    readJsonIfExists<Record<string, { iconId?: number | null }[]>>(
      path.join(ctx.generatedDir, "character-evolutions.json"),
    ) ?? {};

  for (const s of [...skills, ...inheritSkills]) {
    const id = Number(s.iconId);
    if (Number.isFinite(id) && id > 0) skillIconIds.add(id);
  }
  for (const list of Object.values(evolutions)) {
    for (const e of list) {
      const id = Number(e.iconId);
      if (Number.isFinite(id) && id > 0) skillIconIds.add(id);
    }
  }

  for (const iconId of [...skillIconIds].sort((a, b) => a - b)) {
    const name = `utx_ico_skill_${iconId}`;
    targets.push({
      key: `skills/${name}`,
      metaName: `outgame/skillicon/${name}`,
      destRelativePath: `assets/skills/${name}.webp`,
      destAbsolutePath: path.join(publicAssetsDir, "skills", `${name}.webp`),
      extractKind: "texture",
      expectedTextureName: name,
      lossless: true,
      quality: 100,
      group: "skills",
    });
  }

  // 2. Support card full art (01.webp) & portrait (02.webp)
  const cards = readJsonIfExists<{ id?: number }[]>(path.join(ctx.generatedDir, "cards.json")) ?? [];
  const cardIds = [...new Set(cards.map((c) => Number(c.id)).filter((id) => Number.isFinite(id) && id > 0))].sort(
    (a, b) => a - b,
  );
  for (const cardId of cardIds) {
    targets.push({
      key: `support/${cardId}/01`,
      metaName: `supportcard/support${cardId}/tex_support_card_${cardId}`,
      destRelativePath: `support/${cardId}/${cardId}/01.webp`,
      destAbsolutePath: path.join(ctx.akamaizedAssetsDir, "support", String(cardId), String(cardId), "01.webp"),
      extractKind: "texture",
      expectedTextureName: `tex_support_card_${cardId}`,
      lossless: false,
      quality: 85,
      resize: SUPPORT_CARD_ART_SIZE,
      group: "support",
    });
    targets.push({
      key: `support/${cardId}/02`,
      metaName: `supportcard/support${cardId}/support_card_s_${cardId}`,
      destRelativePath: `support/${cardId}/${cardId}/02.webp`,
      destAbsolutePath: path.join(ctx.akamaizedAssetsDir, "support", String(cardId), String(cardId), "02.webp"),
      extractKind: "texture",
      expectedTextureName: `support_card_s_${cardId}`,
      lossless: false,
      quality: 85,
      group: "support",
    });
  }

  // 3. Playable character stands (assets/chara_stand/<cardId>/<paddedCharId>/01.webp)
  // Resolve each card's race_dress_id from master.mdb (alt costumes like 103302 use dress 103346 in meta).
  const dressIdByCardId = new Map<number, number>();
  if (ctx.mdbPath && fs.existsSync(ctx.mdbPath)) {
    const mdb = new Database(ctx.mdbPath, { readonly: true });
    try {
      const rows = mdb
        .query("SELECT card_id, race_dress_id FROM card_rarity_data WHERE rarity = 3 AND race_dress_id > 0")
        .all() as { card_id: number; race_dress_id: number }[];
      for (const r of rows) {
        dressIdByCardId.set(Number(r.card_id), Number(r.race_dress_id));
      }
    } finally {
      mdb.close();
    }
  }

  const characters =
    readJsonIfExists<{ id?: number; charId?: number }[]>(path.join(ctx.generatedDir, "characters.json")) ?? [];
  const seenChara = new Set<number>();
  for (const ch of characters) {
    const cardId = Number(ch.id);
    if (!Number.isFinite(cardId) || cardId <= 0 || seenChara.has(cardId)) continue;
    seenChara.add(cardId);
    const charId = Number(ch.charId) || Math.floor(cardId / 100);
    const dressId = dressIdByCardId.get(cardId) ?? cardId;
    const paddedCharId = String(charId).padStart(6, "0");
    targets.push({
      key: `chara_stand/${cardId}/01`,
      metaName: `chara/chr${charId}/chara_stand_${charId}_${dressId}`,
      destRelativePath: `assets/chara_stand/${cardId}/${paddedCharId}/01.webp`,
      destAbsolutePath: path.join(ctx.akamaizedAssetsDir, "assets", "chara_stand", String(cardId), paddedCharId, "01.webp"),
      extractKind: "texture",
      expectedTextureName: `chara_stand_${charId}_${dressId}`,
      lossless: false,
      quality: 85,
      group: "chara_stand",
    });
  }

  // 4. Stat / card-type obtain icons (00..06)
  for (let i = 0; i <= 6; i++) {
    const idx = String(i).padStart(2, "0");
    const name = `utx_ico_obtain_${idx}`;
    targets.push({
      key: `icons/${name}`,
      metaName: `single/obtainicon/${name}`,
      destRelativePath: `assets/icons/${name}.webp`,
      destAbsolutePath: path.join(publicAssetsDir, "icons", `${name}.webp`),
      extractKind: "texture",
      expectedTextureName: name,
      lossless: true,
      quality: 100,
      group: "icons",
    });
  }

  // 5. UI Sprite Atlases (rank, statusrank, track_conditions)
  targets.push(
    {
      key: "atlas/rank_tex",
      metaName: "atlas/rank/rank_tex",
      destRelativePath: "assets/rank",
      destAbsolutePath: path.join(publicAssetsDir, "rank"),
      extractKind: "atlas-sprites",
      spritePrefixes: ["utx_txt_rank_"],
      lossless: false,
      quality: 85,
      group: "rank",
    },
    {
      key: "atlas/statusrank_tex",
      metaName: "atlas/statusrank/statusrank_tex",
      destRelativePath: "assets/statusrank",
      destAbsolutePath: path.join(publicAssetsDir, "statusrank"),
      extractKind: "atlas-sprites",
      spritePrefixes: ["utx_ico_statusrank_"],
      lossless: false,
      quality: 85,
      group: "statusrank",
    },
    {
      key: "atlas/common_tex",
      metaName: "atlas/common/common_tex",
      destRelativePath: "assets/track_conditions",
      destAbsolutePath: path.join(publicAssetsDir, "track_conditions"),
      extractKind: "atlas-sprites",
      spritePrefixes: ["utx_ico_weather_", "utx_ico_timezone_", "utx_ico_motivation_m_", "utx_txt_season_"],
      lossless: true,
      quality: 100,
      group: "track_conditions",
    },
  );

  return targets;
}

/**
 * Adapter that reads Umamusume's encrypted `meta` DB, checks local `dat/` first,
 * falls back to Akamaized CDN for missing bundles, decrypts XOR in pure TS,
 * and batch-unpacks Unity Texture2D/Sprite objects directly to WebP.
 */
export class MetaAkamaizedAdapter implements AkamaizedCdnAdapter {
  readonly name = "umamusume-meta-akamaized";
  private readonly ctx: PipelineContext;

  constructor(ctx: PipelineContext) {
    this.ctx = ctx;
  }

  isConfigured(config: AkamaizedFetchConfig): boolean {
    return Boolean(config.metaPath && fs.existsSync(config.metaPath));
  }

  async resolveManifest(config: AkamaizedFetchConfig): Promise<AkamaizedManifest> {
    if (!config.metaPath || !fs.existsSync(config.metaPath)) {
      throw new Error(`Umamusume meta DB not found at ${config.metaPath || "<unset>"}`);
    }

    const targets = buildSiteAssetTargets(this.ctx);
    const exactNames = targets.map((t) => t.metaName);
    const queried = invokePythonWorker<{ rows: MetaRow[] }>("query-meta", {
      metaPath: config.metaPath,
      dbKey: config.dbKey || UMA_META_DB_KEY,
      exactNames,
    });

    const rowByName = new Map<string, MetaRow>(queried.rows.map((r) => [r.n, r]));
    const baseUrl = config.baseUrl || UMA_AKAMAIZED_DEFAULT_BASE_URL;
    const platform = config.platform || UMA_AKAMAIZED_DEFAULT_PLATFORM;

    const assets: AkamaizedAssetEntry[] = [];
    const missingInMeta: string[] = [];

    for (const target of targets) {
      const row = rowByName.get(target.metaName);
      if (!row) {
        missingInMeta.push(target.metaName);
        continue;
      }
      assets.push({
        key: target.key,
        url: buildAkamaizedUrl(baseUrl, platform, row.m, row.h),
        sha256: row.h,
        bundleHash: row.h,
        bundleKey: row.e,
        assetModule: row.m,
        destRelativePath: target.destRelativePath,
        destAbsolutePath: target.destAbsolutePath,
        extractKind: target.extractKind,
        expectedTextureName: target.expectedTextureName,
        spritePrefixes: target.spritePrefixes,
        lossless: target.lossless,
        quality: target.quality,
        resize: target.resize,
        group: target.group,
      });
    }

    const mtimeIso = new Date(fs.statSync(config.metaPath).mtimeMs).toISOString().slice(0, 10);
    return {
      version: `meta-${mtimeIso}`,
      assets,
      missingInMeta,
    };
  }

  localBundlePath(entry: AkamaizedAssetEntry, config: AkamaizedFetchConfig): string | null {
    if (!config.datDir || !entry.bundleHash) return null;
    const candidate = path.join(config.datDir, entry.bundleHash.slice(0, 2), entry.bundleHash);
    return fs.existsSync(candidate) ? candidate : null;
  }

  async fetchAsset(entry: AkamaizedAssetEntry, config: AkamaizedFetchConfig): Promise<Uint8Array> {
    let raw: Uint8Array;
    const localPath = this.localBundlePath(entry, config);
    if (localPath) {
      raw = new Uint8Array(fs.readFileSync(localPath));
    } else {
      if (config.offline) {
        throw new Error(`Offline mode: bundle ${entry.bundleHash} for ${entry.key} missing from local dat/`);
      }
      const res = await fetchWithRetry(entry.url, { headers: config.headers, retries: 3, timeoutMs: 25_000 });
      raw = new Uint8Array(await res.arrayBuffer());
    }
    const keyBigInt = entry.bundleKey ? BigInt(entry.bundleKey) : BigInt(0);
    return decryptUmaBundle(raw, keyBigInt);
  }
}

function isAtlasPopulated(destDir: string, prefixes: string[] | undefined): boolean {
  if (!fs.existsSync(destDir)) return false;
  const files = fs.readdirSync(destDir).filter((f) => f.endsWith(".webp"));
  if (!prefixes || prefixes.length === 0) return files.length > 0;
  return prefixes.every((prefix) => files.some((f) => f.startsWith(prefix)));
}

function cacheFingerprint(entry: AkamaizedAssetEntry): string | undefined {
  if (!entry.sha256) return undefined;
  return entry.resize ? `${entry.sha256}@${entry.resize[0]}x${entry.resize[1]}` : entry.sha256;
}

function isTargetPresentOnDisk(entry: AkamaizedAssetEntry, fallbackDestPath: string): boolean {
  const dest = entry.destAbsolutePath || fallbackDestPath;
  if (entry.extractKind === "atlas-sprites") {
    return isAtlasPopulated(dest, entry.spritePrefixes);
  }
  return fs.existsSync(dest);
}

export async function runFetchAkamaized(
  ctx: PipelineContext,
  options?: {
    adapter?: AkamaizedCdnAdapter;
    config?: AkamaizedFetchConfig;
  },
): Promise<StageResult> {
  const defaultMetaConfig: AkamaizedFetchConfig = {
    baseUrl: process.env.AKAMAIZED_CDN_BASE_URL?.trim() || UMA_AKAMAIZED_DEFAULT_BASE_URL,
    manifestUrl: process.env.AKAMAIZED_MANIFEST_URL?.trim() || undefined,
    metaPath: ctx.metaPath || undefined,
    datDir: ctx.datDir || undefined,
    platform: process.env.AKAMAIZED_PLATFORM?.trim() || UMA_AKAMAIZED_DEFAULT_PLATFORM,
    dbKey: process.env.UMAMUSUME_META_DB_KEY?.trim() || UMA_META_DB_KEY,
    offline: ctx.offline,
    force: process.env.AKAMAIZED_FORCE === "1" || process.argv.includes("--force-akamaized"),
  };

  const config: AkamaizedFetchConfig = options?.config ?? defaultMetaConfig;
  const adapter: AkamaizedCdnAdapter =
    options?.adapter ??
    (config.metaPath && fs.existsSync(config.metaPath)
      ? new MetaAkamaizedAdapter(ctx)
      : new DefaultAkamaizedStubAdapter());

  if (!adapter.isConfigured(config)) {
    const summary =
      `[${adapter.name}] UMAMUSUME_GAME_DATA_DIR / UMAMUSUME_META_PATH not configured or meta absent — skipping Akamaized sync`;
    console.log(summary);
    return {
      stage: "fetch-akamaized",
      status: "skipped",
      summary,
      details: { adapter: adapter.name, configured: false },
    };
  }

  const cachePath = path.join(ctx.cacheDir, "akamaized-cache.json");
  const cache = readJsonIfExists<AkamaizedCache>(cachePath) ?? { version: "", hashes: {} };
  const manifest = await adapter.resolveManifest(config);

  const pending: AkamaizedAssetEntry[] = [];
  let cached = 0;
  let localHits = 0;
  let cdnHits = 0;
  let skippedOffline = 0;
  const groupCounts: Record<string, { pending: number; cached: number }> = {};

  for (const entry of manifest.assets) {
    const grp = entry.group ?? "raw";
    groupCounts[grp] ??= { pending: 0, cached: 0 };
    const defaultDest = path.join(ctx.sourceDir, "akamaized", entry.destRelativePath);
    const present = isTargetPresentOnDisk(entry, defaultDest);
    const fingerprint = cacheFingerprint(entry);

    if (!config.force && fingerprint && cache.hashes[entry.key] === fingerprint && present) {
      cached++;
      groupCounts[grp].cached++;
      continue;
    }

    if (adapter instanceof MetaAkamaizedAdapter) {
      if (adapter.localBundlePath(entry, config)) {
        localHits++;
      } else if (config.offline) {
        skippedOffline++;
        continue;
      } else {
        cdnHits++;
      }
    }

    pending.push(entry);
    groupCounts[grp].pending++;
  }

  if (ctx.dryRun) {
    const summary =
      `[dry-run] Akamaized sync (${manifest.version}): ${pending.length} to process (${localHits} local dat/, ${cdnHits} CDN), ${cached} cached` +
      (skippedOffline > 0 ? `, ${skippedOffline} skipped offline` : "") +
      (manifest.missingInMeta?.length ? `, ${manifest.missingInMeta.length} absent in meta` : "");
    console.log(summary);
    return {
      stage: "fetch-akamaized",
      status: "dry-run",
      summary,
      details: {
        adapter: adapter.name,
        version: manifest.version,
        fetched: pending.length,
        cached,
        localHits,
        cdnHits,
        skippedOffline,
        missingInMeta: manifest.missingInMeta?.length ?? 0,
        groupCounts,
      },
    };
  }

  let fetched = 0;
  let failed = 0;
  const rawEntries = pending.filter((e) => !e.extractKind || e.extractKind === "raw");
  const unityEntries = pending.filter((e) => e.extractKind === "texture" || e.extractKind === "atlas-sprites");

  // Raw entries (legacy stub / non-Unity adapters)
  for (const entry of rawEntries) {
    const destPath = entry.destAbsolutePath || path.join(ctx.sourceDir, "akamaized", entry.destRelativePath);
    const bytes = await adapter.fetchAsset(entry, config);
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, bytes);
    cache.hashes[entry.key] = entry.sha256 ?? sha256Short(bytes, 16);
    fetched++;
  }

  // Unity bundles: fetch & XOR-decrypt concurrently in TS, then batch-unpack to WebP in one Python worker call
  if (unityEntries.length > 0) {
    const tmpBundlesDir = path.join(ctx.cacheDir, `tmp-bundles-${Date.now()}`);
    fs.mkdirSync(tmpBundlesDir, { recursive: true });

    try {
      const concurrency = Number(process.env.AKAMAIZED_CONCURRENCY) || DEFAULT_CONCURRENCY;
      const prepared = await runConcurrent(unityEntries, concurrency, async (entry, idx) => {
        try {
          const decrypted = await adapter.fetchAsset(entry, config);
          const tmpPath = path.join(tmpBundlesDir, `${idx}_${entry.bundleHash || sha256Short(entry.key, 8)}`);
          fs.writeFileSync(tmpPath, decrypted);
          return { entry, tmpPath, error: null as string | null };
        } catch (err) {
          return { entry, tmpPath: null as string | null, error: err instanceof Error ? err.message : String(err) };
        }
      });

      const workerTasks: Record<string, unknown>[] = [];
      const entryByTmpPath = new Map<string, AkamaizedAssetEntry>();

      for (const item of prepared) {
        if (item.error || !item.tmpPath) {
          failed++;
          console.warn(`[fetch-akamaized] Failed to fetch ${item.entry.key}: ${item.error}`);
          continue;
        }
        entryByTmpPath.set(item.tmpPath, item.entry);
        if (item.entry.extractKind === "atlas-sprites") {
          workerTasks.push({
            kind: "atlas-sprites",
            bundlePath: item.tmpPath,
            destDir: item.entry.destAbsolutePath,
            prefixes: item.entry.spritePrefixes ?? [],
            lossless: Boolean(item.entry.lossless),
            quality: item.entry.quality ?? 85,
            resize: item.entry.resize ? [...item.entry.resize] : undefined,
            overwrite: true,
          });
        } else {
          workerTasks.push({
            kind: "texture",
            bundlePath: item.tmpPath,
            destPath: item.entry.destAbsolutePath,
            expectedName: item.entry.expectedTextureName,
            lossless: Boolean(item.entry.lossless),
            quality: item.entry.quality ?? 85,
            resize: item.entry.resize ? [...item.entry.resize] : undefined,
            overwrite: true,
          });
        }
      }

      if (workerTasks.length > 0) {
        const extractRes = invokePythonWorker<{
          extracted: string[];
          skipped: string[];
          errors: { bundlePath: string; error: string }[];
        }>("extract-batch", { tasks: workerTasks });

        const failedPaths = new Set(extractRes.errors.map((e) => e.bundlePath));
        for (const err of extractRes.errors) {
          const entry = entryByTmpPath.get(err.bundlePath);
          console.warn(`[fetch-akamaized] Failed to extract ${entry?.key ?? err.bundlePath}: ${err.error}`);
          failed++;
        }

        for (const [tmpPath, entry] of entryByTmpPath) {
          if (failedPaths.has(tmpPath)) continue;
          const fingerprint = cacheFingerprint(entry);
          if (fingerprint) cache.hashes[entry.key] = fingerprint;
          fetched++;
        }
      }
    } finally {
      fs.rmSync(tmpBundlesDir, { recursive: true, force: true });
    }
  }

  cache.version = manifest.version;
  writeJsonFile(cachePath, cache, { pretty: true });

  const summary =
    `Akamaized sync (${manifest.version}): ${fetched} extracted (${localHits} local dat/, ${cdnHits} CDN), ${cached} cached` +
    (failed > 0 ? `, ${failed} failed` : "") +
    (skippedOffline > 0 ? `, ${skippedOffline} skipped offline` : "");
  console.log(summary);

  return {
    stage: "fetch-akamaized",
    status: "ok",
    summary,
    details: {
      adapter: adapter.name,
      version: manifest.version,
      fetched,
      cached,
      failed,
      localHits,
      cdnHits,
      skippedOffline,
      missingInMeta: manifest.missingInMeta?.length ?? 0,
      groupCounts,
    },
  };
}
