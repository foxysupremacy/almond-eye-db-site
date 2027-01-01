import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  getManifestUrl,
  loadManifest,
  loadShard,
  normalizeManifestUrl,
  resetShardLoaderCache,
  resolveShardUrl,
  setShardFetchForTests,
} from "./shard-loader";
import {
  cardsById,
  charactersById,
  getCharacterEvolutions,
  loadCardEffects,
  loadCharacterEvolutions,
  loadCoreData,
  loadCourseShapesDataset,
  loadPvpRecommendations,
  loadRacetracks,
  resetRegistryForTests,
  skillMetaMap,
  skillsById,
  successionEvolvedSkillByParentCardId,
} from "./registry";

const SITE_ROOT = path.resolve(import.meta.dirname, "../..");
const PUBLIC_DATA_DIR = path.join(SITE_ROOT, "public", "data");

afterEach(() => {
  setShardFetchForTests(null);
  delete process.env.NEXT_PUBLIC_DATA_CDN_URL;
  resetRegistryForTests({ rehydrateSync: true });
});

describe("shard-loader URL resolution & Cache API", () => {
  test("normalizes default, CDN origin, and manifest URLs", () => {
    expect(normalizeManifestUrl(undefined)).toBe("/data/manifest.json");
    expect(normalizeManifestUrl("")).toBe("/data/manifest.json");
    expect(normalizeManifestUrl("https://cdn.almond-eye.tech")).toBe(
      "https://cdn.almond-eye.tech/data/manifest.json",
    );
    expect(normalizeManifestUrl("https://cdn.almond-eye.tech/data")).toBe(
      "https://cdn.almond-eye.tech/data/manifest.json",
    );
    expect(normalizeManifestUrl("https://cdn.almond-eye.tech/data/manifest.json")).toBe(
      "https://cdn.almond-eye.tech/data/manifest.json",
    );
    expect(resolveShardUrl("https://cdn.almond-eye.tech/data/manifest.json", "core.abc123.json")).toBe(
      "https://cdn.almond-eye.tech/data/core.abc123.json",
    );
  });

  test("reads NEXT_PUBLIC_DATA_CDN_URL when configured", () => {
    process.env.NEXT_PUBLIC_DATA_CDN_URL = "https://cdn.almond-eye.tech/data/manifest.json";
    expect(getManifestUrl()).toBe("https://cdn.almond-eye.tech/data/manifest.json");
  });

  test("uses Cache API on subsequent loads and prunes stale shard hashes", async () => {
    resetShardLoaderCache();
    process.env.NEXT_PUBLIC_DATA_CDN_URL = "https://cdn.example.test/data/manifest.json";

    const store = new Map<string, Response>();
    store.set("https://cdn.example.test/data/core.0123abcd99.json", new Response("{}"));
    const deletedKeys: string[] = [];

    const keyOf = (req: RequestInfo | URL): string =>
      typeof req === "string" ? req : req instanceof URL ? req.href : req.url;

    const mockCache: Cache = {
      match: async (req) => store.get(keyOf(req))?.clone(),
      put: async (req, res) => {
        store.set(keyOf(req), res);
      },
      delete: async (req) => {
        const key = keyOf(req);
        deletedKeys.push(key);
        return store.delete(key);
      },
      keys: async () => [...store.keys()].map((u) => new Request(u)),
      add: async () => {},
      addAll: async () => {},
      matchAll: async () => [],
    };
    const prevCaches = (globalThis as { caches?: CacheStorage }).caches;
    (globalThis as { caches?: unknown }).caches = {
      open: async () => mockCache,
    };

    let fetchCount = 0;
    setShardFetchForTests(async (input) => {
      fetchCount++;
      const url = String(input);
      if (url.endsWith("manifest.json")) {
        return new Response(
          JSON.stringify({
            version: 2,
            generatedAt: "2026-01-01T00:00:00Z",
            shards: {
              core: { file: "core.fedcba9876.json", hash: "fedcba9876", bytes: 12, datasets: [] },
              parenting: { file: "parenting.a1b2c3d4e5.json", hash: "a1b2c3d4e5", bytes: 12, datasets: [] },
              visualizer: { file: "visualizer.1122334455.json", hash: "1122334455", bytes: 12, datasets: [] },
              collection: { file: "collection.6677889900.json", hash: "6677889900", bytes: 12, datasets: [] },
            },
          }),
        );
      }
      if (url.endsWith("core.fedcba9876.json")) {
        return new Response(JSON.stringify({ ok: true }));
      }
      return new Response("not found", { status: 404 });
    });

    try {
      const m = await loadManifest();
      expect(m.shards.core.hash).toBe("fedcba9876");
      const first = await loadShard<{ ok: boolean }>("core");
      expect(first.ok).toBe(true);
      expect(fetchCount).toBe(2); // manifest + core shard

      // Reset in-memory promise cache only: Cache API should serve core shard without fetching
      resetShardLoaderCache();
      const second = await loadShard<{ ok: boolean }>("core");
      expect(second.ok).toBe(true);
      expect(fetchCount).toBe(3); // manifest only, core served from Cache API
      expect(deletedKeys).toContain("https://cdn.example.test/data/core.0123abcd99.json");
    } finally {
      (globalThis as { caches?: CacheStorage }).caches = prevCaches;
    }
  });

  // Cloudflare's runtime exposes `node:fs`, but the project files are not on its disk.
  test("server without local data files loads from the CDN with cache modes Workers accept", async () => {
    const cwd = process.cwd();
    const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), "almond-worker-"));
    const prevFetch = globalThis.fetch;
    const requested: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input)).href; // throws on relative URLs, as Workers does
      if (init?.cache === "force-cache") throw new TypeError("Unsupported cache mode: force-cache");
      requested.push(url);
      return new Response(fs.readFileSync(path.join(PUBLIC_DATA_DIR, url.split("/").pop()!), "utf8"));
    }) as typeof fetch;
    process.chdir(emptyDir);
    resetShardLoaderCache();
    try {
      expect(getManifestUrl()).toBe("https://cdn.almond-eye.tech/data/manifest.json");
      const core = await loadShard<Record<string, unknown>>("core");
      expect(Object.keys(core).length).toBeGreaterThan(0);
      expect(requested.every((url) => url.startsWith("https://cdn.almond-eye.tech/data/"))).toBe(true);
    } finally {
      process.chdir(cwd);
      globalThis.fetch = prevFetch;
      fs.rmdirSync(emptyDir);
      resetShardLoaderCache();
    }
  });

  // The CDN copy only changes when someone uploads it, so it can lag behind a deploy.
  test("server on Workers reads the data files deployed with it, not the CDN", async () => {
    const cwd = process.cwd();
    const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), "almond-worker-"));
    const prevFetch = globalThis.fetch;
    const prevGetBuiltinModule = process.getBuiltinModule;
    const requested: string[] = [];
    const ASSETS = {
      fetch: async (input: RequestInfo | URL) => {
        const { hostname, pathname } = new URL(String(input));
        // In `vinext dev` the binding goes through Vite, which answers 403 to any other host.
        if (hostname !== "localhost" && !hostname.endsWith(".localhost")) {
          return new Response("Blocked request.", { status: 403 });
        }
        requested.push(pathname);
        return new Response(fs.readFileSync(path.join(SITE_ROOT, "public", pathname), "utf8"));
      },
    };
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      throw new Error(`unexpected network request: ${String(input)}`);
    }) as unknown as typeof fetch;
    process.getBuiltinModule = ((id: string) =>
      id === "cloudflare:workers"
        ? { env: { ASSETS } }
        : prevGetBuiltinModule.call(process, id)) as typeof process.getBuiltinModule;
    process.chdir(emptyDir);
    resetShardLoaderCache();
    try {
      const core = await loadShard<Record<string, unknown>>("core");
      expect(Object.keys(core).length).toBeGreaterThan(0);
      const manifest = await loadManifest();
      expect(requested).toEqual(["/data/manifest.json", `/data/${manifest.shards.core.file}`]);
    } finally {
      process.chdir(cwd);
      process.getBuiltinModule = prevGetBuiltinModule;
      globalThis.fetch = prevFetch;
      fs.rmdirSync(emptyDir);
      resetShardLoaderCache();
    }
  });

  test("async registry hydration from public/data shards reconstructs deduped fields", async () => {
    resetRegistryForTests({ rehydrateSync: false });
    expect(cardsById.size).toBe(0);

    // Fetch directly from disk via custom fetch to exercise full async hydration path
    setShardFetchForTests(async (input) => {
      const url = String(input);
      const file = url.split("/").pop()!;
      const body = fs.readFileSync(path.join(PUBLIC_DATA_DIR, file), "utf8");
      return new Response(body, { status: 200 });
    });

    await loadCoreData();
    expect(cardsById.size).toBeGreaterThan(500);
    expect(charactersById.size).toBeGreaterThan(200);
    expect(skillsById.size).toBeGreaterThan(2000);
    expect(successionEvolvedSkillByParentCardId.size).toBeGreaterThanOrEqual(3);

    // Verify reconstructed skillMetaMap fields
    const sampleMeta = skillMetaMap["10071"];
    expect(sampleMeta?.nameEn).toBeTruthy();
    expect(Array.isArray(sampleMeta?.conditions)).toBe(true);

    // Verify reconstructed racetrack course.data fields
    const tracks = await loadRacetracks();
    expect(tracks.length).toBeGreaterThan(10);
    expect(Array.isArray(tracks[0].courses[0].data.corners)).toBe(true);

    // Verify collection & visualizer shards
    const evos = await loadCharacterEvolutions();
    expect(Object.keys(evos).length).toBeGreaterThan(200);
    expect(getCharacterEvolutions(100101)[0]?.nameEn).toBeTruthy();
    expect(Object.keys(await loadCardEffects()).length).toBeGreaterThan(500);
    expect((await loadPvpRecommendations()).version).toBe(1);
    expect(Object.keys((await loadCourseShapesDataset()) as Record<string, unknown>).length).toBeGreaterThan(50);
  });
});
