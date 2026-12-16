export type StageName =
  | "fetch-akamaized"
  | "extract-mdb"
  | "fetch-translations"
  | "validate"
  | "shard"
  | "publish-r2";

export const ALL_STAGES: readonly StageName[] = [
  "fetch-akamaized",
  "extract-mdb",
  "fetch-translations",
  "validate",
  "shard",
  "publish-r2",
] as const;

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

export interface PipelineContext {
  siteRoot: string;
  repoRoot: string;
  generatedDir: string;
  sourceDir: string;
  publicDataDir: string;
  cacheDir: string;
  dryRun: boolean;
  skipMissingMdb: boolean;
  mdbPath: string;
}

export interface StageResult {
  stage: StageName;
  status: "ok" | "skipped" | "dry-run";
  summary: string;
  details?: Record<string, unknown>;
}
