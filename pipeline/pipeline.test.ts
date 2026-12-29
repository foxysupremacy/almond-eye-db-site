import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseCliArgs } from "./cli.ts";
import {
  buildAkamaizedUrl,
  createBundleFinalKey,
  decryptUmaBundle,
  UMA_AKAMAIZED_DEFAULT_BASE_URL,
} from "./stages/akamaized-crypto.ts";
import {
  buildSiteAssetTargets,
  DefaultAkamaizedStubAdapter,
  runFetchAkamaized,
  SUPPORT_CARD_ART_SIZE,
  type AkamaizedCdnAdapter,
} from "./stages/fetch-akamaized.ts";
import { runExtractMdb } from "./stages/extract-mdb.ts";
import {
  buildAndValidateShards,
  runShard,
  stripDuplicateCourseData,
  stripDuplicateEvolutions,
  stripDuplicateSkillMeta,
} from "./stages/validate-and-shard.ts";
import {
  buildR2UploadPlan,
  planAkamaizedWebpUploads,
  runOptimizeAndPublishR2,
} from "./stages/optimize-and-publish-r2.ts";
import { ALL_STAGES } from "./types.ts";
import { createPipelineContext } from "./utils.ts";

const SITE_ROOT = path.resolve(import.meta.dirname, "..");

describe("pipeline CLI argument parsing", () => {
  test("parses --stage list, --dry-run, and --skip-missing-mdb", () => {
    const opts = parseCliArgs(["--stage=validate,shard", "--dry-run", "--skip-missing-mdb"]);
    expect(opts.stages).toEqual(["validate", "shard"]);
    expect(opts.dryRun).toBe(true);
    expect(opts.skipMissingMdb).toBe(true);
  });

  test("default DAG order runs extract-mdb before fetch-akamaized", () => {
    const opts = parseCliArgs([]);
    expect(opts.stages).toEqual([...ALL_STAGES]);
    expect(opts.stages.indexOf("extract-mdb")).toBeLessThan(opts.stages.indexOf("fetch-akamaized"));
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

describe("akamaized crypto & URL helpers", () => {
  test("decryptUmaBundle preserves header [0..256), round-trips XOR for signed 64-bit BigInt keys", () => {
    const raw = new Uint8Array(600);
    for (let i = 0; i < raw.length; i++) raw[i] = (i * 31) & 0xff;

    // 0 key and <=256-byte buffers pass through untouched
    expect(decryptUmaBundle(raw, BigInt(0))).toBe(raw);
    const shortBuf = raw.slice(0, 256);
    expect(decryptUmaBundle(shortBuf, BigInt("-4120322184845428672"))).toBe(shortBuf);

    // Negative 64-bit key (exceeds JS Number.MAX_SAFE_INTEGER)
    const negKey = BigInt("-8524196542361772076");
    const fk = createBundleFinalKey(negKey);
    expect(fk.length).toBe(88);

    const enc = decryptUmaBundle(raw, negKey);
    expect(enc.slice(0, 256)).toEqual(raw.slice(0, 256));
    expect(enc.slice(256)).not.toEqual(raw.slice(256));

    // XOR symmetry restores original bytes exactly
    const dec = decryptUmaBundle(enc, negKey);
    expect(dec).toEqual(raw);
  });

  test("buildAkamaizedUrl routes Generic, Manifest, and platform assetbundles", () => {
    const h = "FEYACCDIGXDDSS7YAQYP4J44KHUX2O5D";
    expect(buildAkamaizedUrl(UMA_AKAMAIZED_DEFAULT_BASE_URL, "Windows", "outgame", h)).toBe(
      `${UMA_AKAMAIZED_DEFAULT_BASE_URL}/Windows/assetbundles/FE/${h}`,
    );
    expect(buildAkamaizedUrl(UMA_AKAMAIZED_DEFAULT_BASE_URL, "Android", "chara", h)).toBe(
      `${UMA_AKAMAIZED_DEFAULT_BASE_URL}/Android/assetbundles/FE/${h}`,
    );
    expect(buildAkamaizedUrl(UMA_AKAMAIZED_DEFAULT_BASE_URL, "Windows", "sound", h)).toBe(
      `${UMA_AKAMAIZED_DEFAULT_BASE_URL}/Generic/FE/${h}`,
    );
    expect(buildAkamaizedUrl(UMA_AKAMAIZED_DEFAULT_BASE_URL, "Windows", "manifest2", h)).toBe(
      `${UMA_AKAMAIZED_DEFAULT_BASE_URL}/Manifest/FE/${h}`,
    );
  });
});

describe("pipeline fetch-akamaized stub", () => {
  test("assigns 3:4 portrait resize only to support card full art (01.webp)", () => {
    const ctx = createPipelineContext({ siteRoot: SITE_ROOT, dryRun: true });
    const targets = buildSiteAssetTargets(ctx);
    const fullArt = targets.filter((t) => t.group === "support" && t.key.endsWith("/01"));
    const portraits = targets.filter((t) => t.group === "support" && t.key.endsWith("/02"));
    const stands = targets.filter((t) => t.group === "chara_stand");

    expect(fullArt.length).toBeGreaterThan(500);
    expect(fullArt.every((t) => t.resize?.[0] === SUPPORT_CARD_ART_SIZE[0] && t.resize?.[1] === SUPPORT_CARD_ART_SIZE[1])).toBe(
      true,
    );
    expect(SUPPORT_CARD_ART_SIZE[0] / SUPPORT_CARD_ART_SIZE[1]).toBeCloseTo(3 / 4, 6);
    expect(portraits.every((t) => t.resize === undefined)).toBe(true);
    expect(stands.every((t) => t.resize === undefined)).toBe(true);
  });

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

  test("optimize-and-publish-r2 dry-run computes WebP & R2 upload plan including akamaized assets", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "almond-r2-"));
    try {
      const akamaizedDir = path.join(tmp, "akamaized-assets");
      const cardWebp = path.join(akamaizedDir, "support", "30001", "30001", "01.webp");
      const standWebp = path.join(akamaizedDir, "assets", "chara_stand", "100101", "001001", "01.webp");
      fs.mkdirSync(path.dirname(cardWebp), { recursive: true });
      fs.mkdirSync(path.dirname(standWebp), { recursive: true });
      fs.writeFileSync(cardWebp, new Uint8Array([0x52, 0x49, 0x46, 0x46]));
      fs.writeFileSync(standWebp, new Uint8Array([0x52, 0x49, 0x46, 0x46]));

      const ctx = {
        ...createPipelineContext({ siteRoot: SITE_ROOT, dryRun: true }),
        akamaizedAssetsDir: akamaizedDir,
      };
      const akUploads = planAkamaizedWebpUploads(ctx);
      expect(akUploads.map((u) => u.r2Key).sort()).toEqual([
        "assets/chara_stand/100101/001001/01.webp",
        "support/30001/30001/01.webp",
      ]);
      expect(akUploads.every((u) => u.contentType === "image/webp")).toBe(true);

      const fullPlan = buildR2UploadPlan(ctx, []);
      expect(fullPlan.some((u) => u.r2Key === "support/30001/30001/01.webp")).toBe(true);
      expect(fullPlan.some((u) => u.r2Key === "assets/chara_stand/100101/001001/01.webp")).toBe(true);

      const res = await runOptimizeAndPublishR2(ctx);
      expect(res.status).toBe("dry-run");
      expect((res.details?.uploadCount as number) ?? 0).toBeGreaterThan(100);
      expect(res.details?.akamaizedWebpCount).toBe(2);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }, 20_000); // walks ~950 image files; slow file access (e.g. a OneDrive folder) under a full run
});
