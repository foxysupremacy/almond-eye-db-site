import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { PipelineContext } from "./types.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Parse simple KEY=VALUE lines from `.env` without clobbering existing process.env. */
export function loadPipelineEnv(siteRoot: string): void {
  const candidates = [
    path.join(siteRoot, ".env"),
    path.join(path.dirname(siteRoot), ".env"),
  ];
  for (const envPath of candidates) {
    if (!fs.existsSync(envPath)) continue;
    const raw = fs.readFileSync(envPath, "utf8");
    for (const rawLine of raw.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!(key in process.env)) {
        process.env[key] = val;
      }
    }
  }
}

export function createPipelineContext(options?: {
  dryRun?: boolean;
  skipMissingMdb?: boolean;
  siteRoot?: string;
}): PipelineContext {
  const siteRoot = options?.siteRoot ?? path.resolve(__dirname, "..");
  loadPipelineEnv(siteRoot);
  const repoRoot = path.resolve(siteRoot, "..");
  return {
    siteRoot,
    repoRoot,
    generatedDir: path.join(siteRoot, "lib", "data", "generated"),
    sourceDir: path.join(siteRoot, "lib", "data", "source"),
    publicDataDir: path.join(siteRoot, "public", "data"),
    cacheDir: path.join(siteRoot, ".data", "pipeline-cache"),
    dryRun: Boolean(options?.dryRun),
    skipMissingMdb: Boolean(options?.skipMissingMdb),
    mdbPath: (process.env.UMAMUSUME_MDB_PATH || "").trim(),
  };
}

export function readJsonFile<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
}

export function readJsonIfExists<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) return null;
  return readJsonFile<T>(filePath);
}

export function writeJsonFile(
  filePath: string,
  data: unknown,
  options?: { pretty?: boolean; dryRun?: boolean },
): number {
  const serialized = options?.pretty
    ? JSON.stringify(data, null, 2)
    : JSON.stringify(data);
  const bytes = Buffer.byteLength(serialized, "utf8");
  if (!options?.dryRun) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, serialized, "utf8");
  }
  return bytes;
}

export function sha256Short(content: string | Uint8Array, length = 10): string {
  return crypto.createHash("sha256").update(content).digest("hex").slice(0, length);
}

export interface RetryFetchOptions {
  headers?: Record<string, string>;
  retries?: number;
  baseDelayMs?: number;
  timeoutMs?: number;
}

export async function fetchWithRetry(
  url: string,
  options: RetryFetchOptions = {},
): Promise<Response> {
  const retries = options.retries ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 400;
  const timeoutMs = options.timeoutMs ?? 20_000;

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        headers: options.headers,
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) return res;
      if (res.status >= 400 && res.status < 500 && res.status !== 429) {
        throw new Error(`HTTP ${res.status} for ${url}`);
      }
      lastError = new Error(`HTTP ${res.status} for ${url}`);
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
    }
    if (attempt < retries) {
      const delay = baseDelayMs * 2 ** attempt + Math.floor(Math.random() * 150);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

export function hasJapaneseChars(value: string | undefined | null): boolean {
  if (!value) return false;
  return /[\u3040-\u30ff\u4e00-\u9faf]/.test(value);
}

export function hasHangulChars(value: string | undefined | null): boolean {
  if (!value) return false;
  return /[\uac00-\ud7af\u1100-\u11ff]/.test(value);
}
