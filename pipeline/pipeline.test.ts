import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseCliArgs } from "./cli.ts";
import { DefaultAkamaizedStubAdapter, runFetchAkamaized, type AkamaizedCdnAdapter } from "./stages/fetch-akamaized.ts";
import { runExtractMdb } from "./stages/extract-mdb.ts";
import {
  buildAndValidateShards,
  runShard,
  stripDuplicateCourseData,
  stripDuplicateEvolutions,
  stripDuplicateSkillMeta,
} from "./stages/validate-and-shard.ts";
import { runOptimizeAndPublishR2 } from "./stages/optimize-and-publish-r2.ts";
import { createPipelineContext } from "./utils.ts";

const SITE_ROOT = path.resolve(import.meta.dirname, "..");

describe("pipeline CLI argument parsing", () => {
  test("parses --stage list, --dry-run, and --skip-missing-mdb", () => {
    const opts = parseCliArgs(["--stage=validate,shard", "--dry-run", "--skip-missing-mdb"]);
    expect(opts.stages).toEqual(["validate", "shard"]);
    expect(opts.dryRun).toBe(true);
    expect(opts.skipMissingMdb).toBe(true);
  });

  test("rejects unknown stage names", () => {
    let caught: unknown;
    try {
      parseCliArgs(["--stage=unknown-stage"]);
    } catch (err) {
      caught = err;
    }
    expect(caught instanceof Error).toBe(true);
    expect((caught as Error).message).toMatch(/Unknown stage/);
  });
});

describe("pipeline fetch-akamaized stub", () => {
  test("skips gracefully when unconfigured", async () => {
    const ctx = createPipelineContext({ siteRoot: SITE_ROOT, dryRun: true });
    const res = await runFetchAkamaized(ctx, { config: {} });
    expect(res.status).toBe("skipped");
    expect(new DefaultAkamaizedStubAdapter().isConfigured({})).toBe(false);
  });

  test("supports pluggable adapter in dry-run mode", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "almond-akamaized-"));
    try {
      const ctx = {
        ...createPipelineContext({ siteRoot: SITE_ROOT, dryRun: true }),
        cacheDir: path.join(tmp, "cache"),
        sourceDir: path.join(tmp, "source"),
      };
      const adapter: AkamaizedCdnAdapter = {
        name: "mock-akamaized",
        isConfigured: () => true,
        resolveManifest: async () => ({
          version: "v-test",
          assets: [{ key: "icon1", url: "https://example.com/1.png", destRelativePath: "1.png" }],
        }),
        fetchAsset: async () => new Uint8Array([1, 2, 3]),
      };
      const res = await runFetchAkamaized(ctx, { adapter, config: { baseUrl: "https://example.com" } });
      expect(res.status).toBe("dry-run");
      expect(res.details?.fetched).toBe(1);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe("pipeline extract-mdb missing mdb handling", () => {
  test("throws clear actionable error when mdb is missing", async () => {
    const ctx = {
      ...createPipelineContext({ siteRoot: SITE_ROOT, dryRun: true }),
      mdbPath: "/nonexistent/path/master.mdb",
      skipMissingMdb: false,
    };
    let caught: unknown;
    try {
      await runExtractMdb(ctx);
    } catch (err) {
      caught = err;
    }
    expect(caught instanceof Error).toBe(true);
    expect((caught as Error).message).toMatch(/--stage=validate,shard/);
  });

  test("skips gracefully when skipMissingMdb is enabled", async () => {
    const ctx = {
      ...createPipelineContext({ siteRoot: SITE_ROOT, dryRun: true, skipMissingMdb: true }),
      mdbPath: "/nonexistent/path/master.mdb",
    };
    const res = await runExtractMdb(ctx);
    expect(res.status).toBe("skipped");
  });
});

describe("pipeline deduplication, Zod validation & sharding", () => {
  test("strips duplicate fields from skillMeta, racetracks.data, and characterEvolutions", () => {
    const { deduped: sm, bytesSaved: smSaved } = stripDuplicateSkillMeta({
      "100011": {
        nameEn: "Shooting Star",
        nameJp: "シューティングスター",
        descEn: "Desc",
        rarity: 3,
        styles: [1],
        distances: [2, 3],
        surfaces: [1],
        isGeneric: false,
        conditions: [{ condition: "x==1" }],
      },
    });
    expect(sm["100011"]).toEqual({ styles: [1], distances: [2, 3], surfaces: [1], isGeneric: false });
    expect(smSaved).toBeGreaterThan(0);

    const { deduped: tracks, bytesSaved: trSaved } = stripDuplicateCourseData([
      {
        id: 10006,
        nameJa: "東京",
        nameEn: "Tokyo",
        courseCount: 1,
        courses: [
          {
            id: 10604,
            trackId: 10006,
            distance: 3,
            inout: 1,
            length: 2000,
            terrain: 1,
            turn: 2,
            corners: [{ start: 100, end: 200 }],
            data: {
              corners: [{ start: 100, end: 200 }],
              laps: [{ start: 0, end: 2000, lap: 1 }],
            },
          },
        ],
      },
    ]);
    expect(tracks[0].courses[0].data.corners).toBeUndefined();
    expect(tracks[0].courses[0].data.laps).toEqual([{ start: 0, end: 2000, lap: 1 }]);
    expect(trSaved).toBeGreaterThan(0);

    const skillsMap = new Map<number, Record<string, unknown>>([
      [100101111, { id: 100101111, nameEn: "Evo", nameJp: "進化", descEn: "Desc", descJp: "説明", iconId: 20016 }],
    ]);
    const { deduped: evos, bytesSaved: evSaved } = stripDuplicateEvolutions(
      {
        "100101": [
          {
            rank: 3,
            baseSkillId: 200161,
            skillId: 100101111,
            nameEn: "Evo",
            nameJp: "進化",
            descEn: "Desc",
            descJp: "説明",
            iconId: 20016,
            branchTag: "Medium",
          },
        ],
      },
      skillsMap,
    );
    expect(evos["100101"][0]).toEqual({ rank: 3, baseSkillId: 200161, skillId: 100101111, branchTag: "Medium" });
    expect(evSaved).toBeGreaterThan(0);
  });

  test("validates live lib/data/generated with 0 FK errors and emits manifest to temp dir", async () => {
    const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), "almond-shards-"));
    try {
      const ctx = {
        ...createPipelineContext({ siteRoot: SITE_ROOT }),
        publicDataDir: tmpOut,
      };
      const built = buildAndValidateShards(ctx.generatedDir);
      expect(built.fkErrors).toEqual([]);
      expect(built.shards.core.cards.length).toBeGreaterThan(500);
      expect(built.shards.core.characters.length).toBeGreaterThan(200);
      expect(built.shards.core.successionEvo.length).toBeGreaterThanOrEqual(3);

      const res = await runShard(ctx, built);
      expect(res.status).toBe("ok");
      const manifest = JSON.parse(fs.readFileSync(path.join(tmpOut, "manifest.json"), "utf8"));
      expect(manifest.version).toBe(2);
      for (const name of ["core", "parenting", "visualizer", "collection"] as const) {
        const entry = manifest.shards[name];
        expect(fs.existsSync(path.join(tmpOut, entry.file))).toBe(true);
      }
    } finally {
      fs.rmSync(tmpOut, { recursive: true, force: true });
    }
  });

  test("optimize-and-publish-r2 dry-run computes WebP & R2 upload plan", async () => {
    const ctx = createPipelineContext({ siteRoot: SITE_ROOT, dryRun: true });
    const res = await runOptimizeAndPublishR2(ctx);
    expect(res.status).toBe("dry-run");
    expect((res.details?.pngCount as number) ?? 0).toBeGreaterThan(0);
  }, 20_000); // walks ~950 image files; slow file access (e.g. a OneDrive folder) under a full run
});
