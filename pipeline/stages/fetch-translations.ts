import fs from "node:fs";
import path from "node:path";
import type { PipelineContext, StageResult } from "../types.ts";
import {
  fetchWithRetry,
  hasHangulChars,
  hasJapaneseChars,
  readJsonFile,
  readJsonIfExists,
  writeJsonFile,
} from "../utils.ts";

const GAMETORA_MANIFEST_URL = "https://gametora.com/data/manifests/umamusume.json";
const GAMETORA_SOURCES = [
  "factors",
  "skills",
  "character-cards",
  "support-cards",
  "racetracks",
  "races",
] as const;

const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

interface GameToraSupportCardSource {
  support_id: number;
  title_en?: string;
  title_ja?: string;
  char_name?: string;
  url_name?: string;
}

interface GameToraSkillSource {
  id: number;
  name_en?: string;
  enname?: string;
  desc_en?: string;
  endesc?: string;
  inherited?: boolean;
  parent_skills?: number[];
  gene_version?: {
    id?: number;
    name_en?: string;
    enname?: string;
    desc_en?: string;
    name_ko?: string;
    name_tw?: string;
  };
}

export interface HachimiTextData {
  [category: string]: Record<string, string> | undefined;
}

export function loadHachimiTextData(ctx: PipelineContext): { data: HachimiTextData | null; sourcePath: string | null } {
  const candidates = [
    process.env.HACHIMI_TEXT_DATA_PATH?.trim(),
    path.join(ctx.sourceDir, "hachimi", "text_data.json"),
    path.join(ctx.repoRoot, "hachimi_text_data.json"),
  ].filter((p): p is string => Boolean(p));

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return { data: readJsonFile<HachimiTextData>(candidate), sourcePath: candidate };
    }
  }
  return { data: null, sourcePath: null };
}

async function syncGameToraSources(
  ctx: PipelineContext,
  options?: { offline?: boolean },
): Promise<{ updated: number; cached: number; skippedOffline: boolean }> {
  const gtDir = path.join(ctx.sourceDir, "gametora");
  const cachePath = path.join(ctx.cacheDir, "gametora-manifest.json");
  const cachedManifest = readJsonIfExists<Record<string, string>>(cachePath) ?? {};

  if (options?.offline) {
    return { updated: 0, cached: GAMETORA_SOURCES.length, skippedOffline: true };
  }

  let remoteManifest: Record<string, string>;
  try {
    const res = await fetchWithRetry(GAMETORA_MANIFEST_URL, {
      headers: { "User-Agent": BROWSER_UA },
      retries: 2,
      timeoutMs: 12_000,
    });
    remoteManifest = (await res.json()) as Record<string, string>;
  } catch (err) {
    const allPresent = GAMETORA_SOURCES.every((s) => fs.existsSync(path.join(gtDir, `${s}.json`)));
    if (allPresent) {
      console.warn(
        `[fetch-translations] GameTora manifest unreachable (${err instanceof Error ? err.message : String(err)}); using cached lib/data/source/gametora/*.json`,
      );
      return { updated: 0, cached: GAMETORA_SOURCES.length, skippedOffline: true };
    }
    throw err;
  }

  let updated = 0;
  let cached = 0;
  const nextManifest: Record<string, string> = { ...cachedManifest };

  for (const source of GAMETORA_SOURCES) {
    const hash = remoteManifest[source];
    if (!hash) continue;
    const outPath = path.join(gtDir, `${source}.json`);
    if (cachedManifest[source] === hash && fs.existsSync(outPath)) {
      cached++;
      continue;
    }
    const url = `https://gametora.com/data/umamusume/${source}.${hash}.json`;
    if (ctx.dryRun) {
      console.log(`[dry-run] Would fetch ${url} -> ${outPath}`);
      updated++;
      continue;
    }
    const res = await fetchWithRetry(url, {
      headers: { "User-Agent": BROWSER_UA },
      retries: 3,
      timeoutMs: 20_000,
    });
    const parsed = await res.json();
    writeJsonFile(outPath, parsed);
    nextManifest[source] = hash;
    updated++;
  }

  if (!ctx.dryRun && updated > 0) {
    writeJsonFile(cachePath, nextManifest, { pretty: true });
  }

  return { updated, cached, skippedOffline: false };
}

export async function runFetchTranslations(
  ctx: PipelineContext,
  options?: { offline?: boolean },
): Promise<StageResult> {
  const gtSync = await syncGameToraSources(ctx, options);

  // Optional remote Hachimi dump if HACHIMI_TEXT_DATA_URL is configured
  const hachimiUrl = process.env.HACHIMI_TEXT_DATA_URL?.trim();
  if (hachimiUrl && !options?.offline && !ctx.dryRun) {
    const dest = path.join(ctx.sourceDir, "hachimi", "text_data.json");
    const res = await fetchWithRetry(hachimiUrl, { retries: 3, timeoutMs: 25_000 });
    const parsed = await res.json();
    writeJsonFile(dest, parsed);
  }

  const { data: hachimi, sourcePath: hachimiSource } = loadHachimiTextData(ctx);
  const hachimiCardTitles = hachimi?.["76"] ?? {};
  const hachimiSkillNames = hachimi?.["47"] ?? {};

  const gtCardsPath = path.join(ctx.sourceDir, "gametora", "support-cards.json");
  const gtSkillsPath = path.join(ctx.sourceDir, "gametora", "skills.json");
  const gtCards = readJsonIfExists<GameToraSupportCardSource[]>(gtCardsPath) ?? [];
  const gtSkills = readJsonIfExists<GameToraSkillSource[]>(gtSkillsPath) ?? [];

  const gtCardById = new Map(gtCards.map((c) => [Number(c.support_id), c]));
  const gtSkillById = new Map(gtSkills.map((s) => [Number(s.id), s]));

  // Build gene_version lookup strictly from lib/data/source/gametora/skills.json (never stale ../skills.json)
  const gtGeneByInheritId = new Map<number, NonNullable<GameToraSkillSource["gene_version"]>>();
  for (const s of gtSkills) {
    if (s.gene_version?.id) {
      gtGeneByInheritId.set(Number(s.gene_version.id), s.gene_version);
    }
    if (s.inherited && s.id) {
      gtGeneByInheritId.set(Number(s.id), {
        id: s.id,
        name_en: s.name_en || s.enname,
        desc_en: s.desc_en || s.endesc,
      });
    }
  }

  // 1. Fix card titleEn (and preserve bracketed/clean title conventions)
  let cardTitlesFixed = 0;
  const cardsPath = path.join(ctx.generatedDir, "cards.json");
  const cards = readJsonIfExists<Record<string, unknown>[]>(cardsPath);
  if (cards) {
    for (const card of cards) {
      const id = Number(card.id);
      const currentTitle = typeof card.titleEn === "string" ? card.titleEn.trim() : "";
      const needsFix = !currentTitle || hasJapaneseChars(currentTitle);
      if (!needsFix) continue;

      const gt = gtCardById.get(id);
      const gtTitleEn = gt?.title_en?.trim();
      const hTitle = hachimiCardTitles[String(id)]?.trim();
      const candidate = (gtTitleEn && !hasJapaneseChars(gtTitleEn) ? gtTitleEn : null) ||
        (hTitle && !hasJapaneseChars(hTitle) ? hTitle : null);

      if (candidate && candidate !== currentTitle) {
        card.titleEn = candidate;
        cardTitlesFixed++;
      }
      if (!card.urlName && gt?.url_name) {
        card.urlName = gt.url_name;
      }
    }
    if (cardTitlesFixed > 0 && !ctx.dryRun) {
      writeJsonFile(cardsPath, cards);
    }
  }

  // 2. Fix skills-inherit.json descEn & nameEn from lib/data/source/gametora/skills.json
  let inheritDescFixed = 0;
  let inheritNameFixed = 0;
  const inheritPath = path.join(ctx.generatedDir, "skills-inherit.json");
  const uniqueMapPath = path.join(ctx.generatedDir, "unique-inherit-map.json");
  const skillsPath = path.join(ctx.generatedDir, "skills.json");
  const inheritSkills = readJsonIfExists<Record<string, unknown>[]>(inheritPath);
  const uniqueMap = readJsonIfExists<Record<string, number>>(uniqueMapPath) ?? {};
  const baseSkills = readJsonIfExists<Record<string, unknown>[]>(skillsPath) ?? [];
  const baseSkillNameById = new Map(baseSkills.map((s) => [Number(s.id), String(s.nameEn || "")]));

  const origIdsByInheritId = new Map<number, number[]>();
  for (const [origStr, inhId] of Object.entries(uniqueMap)) {
    const list = origIdsByInheritId.get(Number(inhId)) ?? [];
    list.push(Number(origStr));
    origIdsByInheritId.set(Number(inhId), list);
  }

  if (inheritSkills) {
    for (const entry of inheritSkills) {
      const id = Number(entry.id);
      const directGene = gtGeneByInheritId.get(id);
      const parentOrigIds = origIdsByInheritId.get(id) ?? [];
      const parentGene = parentOrigIds
        .map((oid) => gtSkillById.get(oid)?.gene_version)
        .find((g) => Boolean(g?.desc_en || g?.name_en));

      const gene = directGene ?? parentGene;
      if (gene?.desc_en?.trim() && !String(entry.descEn || "").trim()) {
        entry.descEn = gene.desc_en.trim();
        inheritDescFixed++;
      }

      const currentName = String(entry.nameEn || "").trim();
      const parentName = parentOrigIds.map((oid) => baseSkillNameById.get(oid)).find(Boolean);
      const candidateName = gene?.name_en?.trim() || parentName?.trim();
      if (candidateName && (!currentName || hasHangulChars(currentName) || hasJapaneseChars(currentName))) {
        entry.nameEn = candidateName;
        inheritNameFixed++;
      }
    }
    if ((inheritDescFixed > 0 || inheritNameFixed > 0) && !ctx.dryRun) {
      writeJsonFile(inheritPath, inheritSkills);
    }
  }

  // 3. Sync Hachimi skill names onto skills.json, gold-to-white.json, skill-meta.json
  let skillNamesSynced = 0;
  if (Object.keys(hachimiSkillNames).length > 0 && baseSkills.length > 0) {
    let skillsChanged = false;
    for (const skill of baseSkills) {
      const hName = hachimiSkillNames[String(skill.id)]?.trim();
      if (hName && skill.nameEn !== hName) {
        skill.nameEn = hName;
        skillNamesSynced++;
        skillsChanged = true;
      }
    }
    if (skillsChanged && !ctx.dryRun) {
      writeJsonFile(skillsPath, baseSkills);
    }

    const g2wPath = path.join(ctx.generatedDir, "gold-to-white.json");
    const g2w = readJsonIfExists<Record<string, Record<string, unknown>>>(g2wPath);
    if (g2w) {
      let g2wChanged = false;
      for (const [goldId, entry] of Object.entries(g2w)) {
        const hGold = hachimiSkillNames[goldId]?.trim();
        if (hGold && entry.goldNameEn !== hGold) {
          entry.goldNameEn = hGold;
          g2wChanged = true;
        }
        const hWhite = hachimiSkillNames[String(entry.whiteId)]?.trim();
        if (hWhite && entry.whiteNameEn !== hWhite) {
          entry.whiteNameEn = hWhite;
          g2wChanged = true;
        }
      }
      if (g2wChanged && !ctx.dryRun) {
        writeJsonFile(g2wPath, g2w, { pretty: true });
      }
    }

    const skillMetaPath = path.join(ctx.generatedDir, "skill-meta.json");
    const skillMeta = readJsonIfExists<Record<string, Record<string, unknown>>>(skillMetaPath);
    if (skillMeta) {
      let metaChanged = false;
      for (const [sid, meta] of Object.entries(skillMeta)) {
        const hName = hachimiSkillNames[sid]?.trim();
        if (hName && meta.nameEn !== hName) {
          meta.nameEn = hName;
          metaChanged = true;
        }
      }
      if (metaChanged && !ctx.dryRun) {
        writeJsonFile(skillMetaPath, skillMeta);
      }
    }
  }

  const summary = `Translations: GameTora (${gtSync.updated} updated, ${gtSync.cached} cached${gtSync.skippedOffline ? ", offline fallback" : ""}), Hachimi=${hachimiSource ? "loaded" : "absent"}, card titleEn fixed=${cardTitlesFixed}, inherit descEn fixed=${inheritDescFixed}, skill names synced=${skillNamesSynced}`;
  console.log(summary);
  return {
    stage: "fetch-translations",
    status: ctx.dryRun ? "dry-run" : "ok",
    summary,
    details: {
      ...gtSync,
      hachimiLoaded: Boolean(hachimi),
      cardTitlesFixed,
      inheritDescFixed,
      inheritNameFixed,
      skillNamesSynced,
    },
  };
}
