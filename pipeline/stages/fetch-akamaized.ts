import fs from "node:fs";
import path from "node:path";
import type { PipelineContext, StageResult } from "../types.ts";
import { fetchWithRetry, readJsonIfExists, sha256Short, writeJsonFile } from "../utils.ts";

export interface AkamaizedAssetEntry {
  key: string;
  url: string;
  sha256?: string;
  destRelativePath: string;
}

export interface AkamaizedManifest {
  version: string;
  assets: AkamaizedAssetEntry[];
}

export interface AkamaizedFetchConfig {
  baseUrl?: string;
  manifestUrl?: string;
  headers?: Record<string, string>;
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

/**
 * Typed stub adapter ready for the official Akamaized CDN spec.
 * Configure `AKAMAIZED_CDN_BASE_URL` and `AKAMAIZED_MANIFEST_URL` (or pass a custom
 * `AkamaizedCdnAdapter` implementation) once the CDN schema is supplied.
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

export async function runFetchAkamaized(
  ctx: PipelineContext,
  options?: {
    adapter?: AkamaizedCdnAdapter;
    config?: AkamaizedFetchConfig;
  },
): Promise<StageResult> {
  const adapter = options?.adapter ?? new DefaultAkamaizedStubAdapter();
  const config: AkamaizedFetchConfig = options?.config ?? {
    baseUrl: process.env.AKAMAIZED_CDN_BASE_URL?.trim() || undefined,
    manifestUrl: process.env.AKAMAIZED_MANIFEST_URL?.trim() || undefined,
  };

  if (!adapter.isConfigured(config)) {
    const summary =
      `[${adapter.name}] AKAMAIZED_CDN_BASE_URL / AKAMAIZED_MANIFEST_URL not configured — skipping remote Akamaized sync (pluggable stub ready)`;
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

  let fetched = 0;
  let cached = 0;
  for (const entry of manifest.assets) {
    const destPath = path.join(ctx.sourceDir, "akamaized", entry.destRelativePath);
    if (entry.sha256 && cache.hashes[entry.key] === entry.sha256 && fs.existsSync(destPath)) {
      cached++;
      continue;
    }
    if (ctx.dryRun) {
      fetched++;
      continue;
    }
    const bytes = await adapter.fetchAsset(entry, config);
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, bytes);
    cache.hashes[entry.key] = entry.sha256 ?? sha256Short(bytes, 16);
    fetched++;
  }

  if (!ctx.dryRun) {
    cache.version = manifest.version;
    writeJsonFile(cachePath, cache, { pretty: true });
  }

  return {
    stage: "fetch-akamaized",
    status: ctx.dryRun ? "dry-run" : "ok",
    summary: `Akamaized sync (${manifest.version}): ${fetched} fetched, ${cached} cached`,
    details: { adapter: adapter.name, version: manifest.version, fetched, cached },
  };
}
