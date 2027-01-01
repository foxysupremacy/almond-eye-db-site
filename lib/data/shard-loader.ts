// Runtime versioned shard loader with Cache API + in-memory caching.
//
// Reads `NEXT_PUBLIC_DATA_CDN_URL` (default `/data/manifest.json`, the files
// deployed with the site). Browsers fetch that path, Workers reads it through the
// `ASSETS` binding, and Bun tests / Node dev read it from disk. Uses dynamic
// `process.getBuiltinModule` so Vite/vinext never bundles static JSON, `node:fs`
// or `cloudflare:workers` into client/worker JS.

export type ShardName = "core" | "parenting" | "visualizer" | "collection";

export interface ShardManifestEntry {
  file: string;
  hash: string;
  bytes: number;
  datasets: string[];
}

export interface DataManifest {
  version: 2;
  generatedAt: string;
  shards: Record<ShardName, ShardManifestEntry>;
}

const DATA_CACHE_NAME = "almondeye-data-v2";
const PROD_FALLBACK_MANIFEST_URL = "https://cdn.almond-eye.tech/data/manifest.json";
/**
 * The `ASSETS` binding needs an absolute URL. Workers ignores the host, but in `vinext dev`
 * the request goes through Vite, which blocks hosts other than `localhost` / `*.localhost`.
 */
const ASSETS_ORIGIN = "https://assets.localhost";

interface AssetsBinding {
  fetch(url: string): Promise<Response>;
}

interface FsLike {
  existsSync(path: string): boolean;
  readFileSync(path: string, encoding: "utf8"): string;
}

interface PathLike {
  join(...paths: string[]): string;
  dirname(p: string): string;
  resolve(...paths: string[]): string;
}

function getNodeModules(): { fs: FsLike; path: PathLike } | null {
  if (typeof process === "undefined" || typeof process.getBuiltinModule !== "function") {
    return null;
  }
  const fs = process.getBuiltinModule("node:fs") as FsLike | undefined;
  const path = process.getBuiltinModule("node:path") as PathLike | undefined;
  if (!fs || !path) return null;
  return { fs, path };
}

function findPublicDataDir(fs: FsLike, path: PathLike): string | null {
  let dir = typeof process !== "undefined" && typeof process.cwd === "function" ? process.cwd() : ".";
  for (let i = 0; i < 6; i++) {
    const candidate = path.join(dir, "public", "data");
    if (fs.existsSync(path.join(candidate, "manifest.json"))) return candidate;
    const nested = path.join(dir, "almond-eye-db-site", "public", "data");
    if (fs.existsSync(path.join(nested, "manifest.json"))) return nested;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

/** The site's own deployed files. Only defined on Workers. */
function getAssetsBinding(): AssetsBinding | null {
  if (typeof process === "undefined" || typeof process.getBuiltinModule !== "function") {
    return null;
  }
  try {
    const workers = process.getBuiltinModule("cloudflare:workers") as
      | { env?: { ASSETS?: AssetsBinding } }
      | undefined;
    return workers?.env?.ASSETS ?? null;
  } catch {
    return null;
  }
}

function hasLocalData(): boolean {
  const mods = getNodeModules();
  return mods !== null && findPublicDataDir(mods.fs, mods.path) !== null;
}

export function normalizeManifestUrl(raw?: string | null): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "/data/manifest.json";
  if (trimmed.endsWith(".json")) return trimmed;
  const clean = trimmed.replace(/\/+$/, "");
  if (clean.endsWith("/data")) return `${clean}/manifest.json`;
  return `${clean}/data/manifest.json`;
}

export function getManifestUrl(): string {
  const configured =
    (typeof process !== "undefined" ? process.env?.NEXT_PUBLIC_DATA_CDN_URL : undefined) ||
    (globalThis as { __NEXT_PUBLIC_DATA_CDN_URL__?: string }).__NEXT_PUBLIC_DATA_CDN_URL__;
  const url = normalizeManifestUrl(configured);
  // A server cannot fetch a relative URL, so without the files on disk it reads the copy
  // deployed with it. The CDN copy is uploaded by hand and can lag, so it is a last resort.
  // Workers does expose `node:fs`; only the missing data directory tells it apart.
  if (typeof window === "undefined" && url.startsWith("/") && !hasLocalData()) {
    return getAssetsBinding() ? `${ASSETS_ORIGIN}${url}` : PROD_FALLBACK_MANIFEST_URL;
  }
  return url;
}

export function resolveShardUrl(manifestUrl: string, shardFile: string): string {
  const idx = manifestUrl.lastIndexOf("/");
  const base = idx >= 0 ? manifestUrl.slice(0, idx + 1) : "/";
  return `${base}${shardFile}`;
}

export function readShardFromDiskSync<T>(name: ShardName): T | null {
  const mods = getNodeModules();
  if (!mods) return null;
  const dataDir = findPublicDataDir(mods.fs, mods.path);
  if (!dataDir) return null;
  const manifest = JSON.parse(
    mods.fs.readFileSync(mods.path.join(dataDir, "manifest.json"), "utf8"),
  ) as DataManifest;
  const entry = manifest.shards?.[name];
  if (!entry) return null;
  const shardPath = mods.path.join(dataDir, entry.file);
  if (!mods.fs.existsSync(shardPath)) return null;
  return JSON.parse(mods.fs.readFileSync(shardPath, "utf8")) as T;
}

let manifestPromise: Promise<DataManifest> | null = null;
const shardPromises = new Map<string, Promise<unknown>>();
let customFetch: typeof fetch | null = null;

export function setShardFetchForTests(fn: typeof fetch | null): void {
  customFetch = fn;
}

export function resetShardLoaderCache(): void {
  manifestPromise = null;
  shardPromises.clear();
}

function fetchData(url: string, init?: RequestInit): Promise<Response> {
  if (customFetch) return customFetch(url, init);
  if (url.startsWith(`${ASSETS_ORIGIN}/`)) {
    const assets = getAssetsBinding();
    if (assets) return assets.fetch(url);
  }
  return fetch(url, init);
}

export async function loadManifest(): Promise<DataManifest> {
  if (manifestPromise) return manifestPromise;

  const manifestUrl = getManifestUrl();
  const attempt = (async () => {
    // Prefer local disk in Node/Bun dev/tests when using default relative `/data/manifest.json`
    if (manifestUrl.startsWith("/") && !customFetch) {
      const mods = getNodeModules();
      const dataDir = mods ? findPublicDataDir(mods.fs, mods.path) : null;
      if (mods && dataDir) {
        return JSON.parse(mods.fs.readFileSync(mods.path.join(dataDir, "manifest.json"), "utf8")) as DataManifest;
      }
    }

    const res = await fetchData(manifestUrl, { cache: "no-cache" });
    if (!res.ok) {
      throw new Error(`Failed to fetch data manifest (${res.status}) from ${manifestUrl}`);
    }
    return (await res.json()) as DataManifest;
  })();

  manifestPromise = attempt;
  attempt.catch(() => {
    if (manifestPromise === attempt) manifestPromise = null;
  });
  return attempt;
}

async function openDataCache(): Promise<Cache | null> {
  if (typeof caches === "undefined") return null;
  try {
    return await caches.open(DATA_CACHE_NAME);
  } catch {
    return null;
  }
}

async function pruneOldShardCacheEntries(
  cache: Cache,
  shardName: ShardName,
  keepUrl: string,
): Promise<void> {
  try {
    const keys = await cache.keys();
    const pattern = new RegExp(`/${shardName}\\.[a-f0-9]+\\.json$`);
    await Promise.all(
      keys
        .filter((req) => pattern.test(req.url) && req.url !== keepUrl)
        .map((req) => cache.delete(req)),
    );
  } catch {
    // Cache cleanup is best-effort only.
  }
}

export async function loadShard<T>(name: ShardName): Promise<T> {
  const manifestUrl = getManifestUrl();

  // Fast disk path for Bun tests / Node local SSR when no custom fetch mock is installed
  if (manifestUrl.startsWith("/") && !customFetch) {
    const localData = readShardFromDiskSync<T>(name);
    if (localData !== null) return localData;
  }

  const manifest = await loadManifest();
  const entry = manifest.shards?.[name];
  if (!entry) {
    throw new Error(`Manifest is missing shard "${name}"`);
  }

  const cacheKey = `${name}:${entry.hash}`;
  const existing = shardPromises.get(cacheKey);
  if (existing) return existing as Promise<T>;

  const shardUrl = resolveShardUrl(manifestUrl, entry.file);
  const attempt = (async () => {
    // The binding is already local to the Worker, so caching it again gains nothing.
    const cache = shardUrl.startsWith(`${ASSETS_ORIGIN}/`) ? null : await openDataCache();
    if (cache) {
      const hit = await cache.match(shardUrl);
      if (hit) {
        return (await hit.json()) as T;
      }
    }

    // Workers throws on "force-cache"; shard names are content-hashed, so the default is safe there.
    const init: RequestInit | undefined = typeof window === "undefined" ? undefined : { cache: "force-cache" };
    const res = await fetchData(shardUrl, init);
    if (!res.ok) {
      throw new Error(`Failed to fetch shard "${name}" (${res.status}) from ${shardUrl}`);
    }
    if (cache) {
      await cache.put(shardUrl, res.clone());
      await pruneOldShardCacheEntries(cache, name, shardUrl);
    }
    return (await res.json()) as T;
  })();

  shardPromises.set(cacheKey, attempt);
  attempt.catch(() => {
    if (shardPromises.get(cacheKey) === attempt) shardPromises.delete(cacheKey);
  });
  return attempt;
}
