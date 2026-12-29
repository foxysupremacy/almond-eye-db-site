import { ALL_STAGES, type StageName, type StageResult } from "./types.ts";
import { createPipelineContext } from "./utils.ts";
import { runFetchAkamaized } from "./stages/fetch-akamaized.ts";
import { runExtractMdb } from "./stages/extract-mdb.ts";
import { runFetchTranslations } from "./stages/fetch-translations.ts";
import { runShard, runValidate, type BuildShardsResult } from "./stages/validate-and-shard.ts";
import { runOptimizeAndPublishR2 } from "./stages/optimize-and-publish-r2.ts";

export interface CliOptions {
  stages: StageName[];
  dryRun: boolean;
  skipMissingMdb: boolean;
  offline: boolean;
  help: boolean;
}

const STAGE_ALIASES: Record<string, StageName> = {
  "fetch-akamaized": "fetch-akamaized",
  akamaized: "fetch-akamaized",
  "extract-mdb": "extract-mdb",
  mdb: "extract-mdb",
  "fetch-translations": "fetch-translations",
  translations: "fetch-translations",
  validate: "validate",
  shard: "shard",
  "publish-r2": "publish-r2",
  "optimize-r2": "publish-r2",
  r2: "publish-r2",
};

export function parseCliArgs(argv: string[]): CliOptions {
  let stages: StageName[] = [...ALL_STAGES];
  let dryRun = false;
  let skipMissingMdb = false;
  let offline = false;
  let help = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--skip-missing-mdb") {
      skipMissingMdb = true;
    } else if (arg === "--offline") {
      offline = true;
    } else if (arg.startsWith("--stage=")) {
      const raw = arg.slice("--stage=".length);
      stages = parseStageList(raw);
    } else if (arg === "--stage" && argv[i + 1]) {
      stages = parseStageList(argv[++i]);
    }
  }

  return { stages, dryRun, skipMissingMdb, offline, help };
}

function parseStageList(raw: string): StageName[] {
  const parts = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    throw new Error("No stages specified after --stage=");
  }
  const resolved: StageName[] = [];
  for (const part of parts) {
    const mapped = STAGE_ALIASES[part];
    if (!mapped) {
      throw new Error(`Unknown stage "${part}". Valid stages: ${ALL_STAGES.join(", ")}`);
    }
    if (!resolved.includes(mapped)) resolved.push(mapped);
  }
  return resolved;
}

function printHelp(): void {
  console.log(
    `AlmondEye DB Data Pipeline v2

Usage:
  bun run pipeline [--stage=<stages>] [--dry-run] [--skip-missing-mdb] [--offline]

Stages (comma-separated, default: all):
  extract-mdb          Extract game master data from master.mdb (bun:sqlite)
  fetch-akamaized      Sync missing/updated game WebP assets from local dat/ + Akamaized CDN (via meta DB)
  fetch-translations   Sync GameTora + Hachimi translations and patch EN titles/descs
  validate             Run Zod schema & foreign-key integrity checks
  shard                Emit deduplicated content-hashed shards + public/data/manifest.json
  publish-r2           Optimize remaining PNGs to WebP and upload all WebP assets + shards to R2

Flags:
  --dry-run            Compute and report changes without writing files or uploading
  --skip-missing-mdb   Skip extract-mdb gracefully if master.mdb is absent
  --offline            Use cached GameTora sources and local dat/ only (no remote CDN fetches)
  --help, -h           Show this help text`,
  );
}

export async function runPipeline(options: CliOptions): Promise<StageResult[]> {
  const ctx = createPipelineContext({
    dryRun: options.dryRun,
    skipMissingMdb: options.skipMissingMdb,
    offline: options.offline,
  });

  const results: StageResult[] = [];
  let cachedValidation: BuildShardsResult | undefined;

  for (const stage of options.stages) {
    console.log(`\n=== pipeline: ${stage}${ctx.dryRun ? " (dry-run)" : ""} ===`);
    if (stage === "fetch-akamaized") {
      results.push(await runFetchAkamaized(ctx));
    } else if (stage === "extract-mdb") {
      results.push(await runExtractMdb(ctx));
      cachedValidation = undefined;
    } else if (stage === "fetch-translations") {
      results.push(await runFetchTranslations(ctx, { offline: options.offline }));
      cachedValidation = undefined;
    } else if (stage === "validate") {
      const out = await runValidate(ctx);
      cachedValidation = out.validated;
      results.push(out.result);
    } else if (stage === "shard") {
      results.push(await runShard(ctx, cachedValidation));
    } else if (stage === "publish-r2") {
      results.push(await runOptimizeAndPublishR2(ctx));
    }
  }

  return results;
}

if (import.meta.main) {
  const options = parseCliArgs(process.argv.slice(2));
  if (options.help) {
    printHelp();
    process.exit(0);
  }
  runPipeline(options).catch((err) => {
    console.error(`\n[pipeline error] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
