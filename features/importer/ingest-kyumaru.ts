import { clearVeterans, getVeteransCount, saveVeterans } from "@/lib/IndexDB/veterans-db";
import { decodeKyumaruSyncPayload } from "@/lib/veterans/import/kyumaru-decode";
import type { KyumaruInventoryDump } from "@/lib/veterans/import/kyumaru-types";
import type { KyumaruVeteranItem } from "@/lib/veterans/types";

export const INVENTORY_UPDATED_EVENT = "almondeye_inventory_updated";
export const OWNED_CARDS_STORAGE_KEY = "almondeye_owned_cards";
export const OWNED_UMAS_STORAGE_KEY = "almondeye_owned_umas";
export const LAST_SYNC_STORAGE_KEY = "almondeye_last_sync";

export type KyumaruIngestKind = "sync-hash" | "veterans" | "inventory" | "compact";

export interface KyumaruIngestResult {
  kind: KyumaruIngestKind;
  cardsCount: number;
  mlbCount: number;
  umasCount: number;
  veteransCount: number;
  importedVeteransCount: number;
  isVeterans: boolean;
  sourceLabel: string;
  message: string;
}

export interface KyumaruImportSummary {
  cardsCount: number;
  mlbCount: number;
  umasCount: number;
  veteransCount: number;
  lastSync: string | null;
}

function safeParseRecord<T>(raw: string | null): Record<string, T> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, T>)
      : {};
  } catch {
    return {};
  }
}

export async function readImportedSummary(): Promise<KyumaruImportSummary> {
  if (typeof window === "undefined") {
    return { cardsCount: 0, mlbCount: 0, umasCount: 0, veteransCount: 0, lastSync: null };
  }
  const cards = safeParseRecord<number>(window.localStorage.getItem(OWNED_CARDS_STORAGE_KEY));
  const umas = safeParseRecord<[number, number]>(window.localStorage.getItem(OWNED_UMAS_STORAGE_KEY));
  const mlbCount = Object.values(cards).filter((lb) => lb === 4).length;
  let veteransCount = 0;
  try {
    veteransCount = await getVeteransCount();
  } catch {
    veteransCount = 0;
  }
  return {
    cardsCount: Object.keys(cards).length,
    mlbCount,
    umasCount: Object.keys(umas).length,
    veteransCount,
    lastSync: window.localStorage.getItem(LAST_SYNC_STORAGE_KEY),
  };
}

function recordSyncTimestamp() {
  window.localStorage.setItem(LAST_SYNC_STORAGE_KEY, new Date().toISOString());
}

/**
 * Single unified Kyumaru ingestion service shared by `/import`, `ImportModal`,
 * and `VeteransView`. Accepts raw `#data=` / URL hash strings, raw JSON strings,
 * or a dropped/picked `File`. Always updates `almondeye_last_sync` across all
 * import types including veterans-only imports.
 */
export async function ingestKyumaruData(
  input: string | File,
  options: { sourceName?: string } = {},
): Promise<KyumaruIngestResult> {
  const sourceName =
    options.sourceName ?? (typeof input === "string" ? "Pasted Data" : input.name || "Imported File");
  const rawText = typeof input === "string" ? input : await input.text();
  let trimmed = rawText.trim();

  if (!trimmed) {
    throw new Error("No import data provided.");
  }

  if (trimmed.includes("#data=")) {
    trimmed = trimmed.split("#data=")[1]?.trim() ?? "";
  }

  // 1. Compressed #data= DEFLATE sync payload
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) {
    const payload = await decodeKyumaruSyncPayload(trimmed);
    if (!payload.cards && !payload.umas) {
      throw new Error("Invalid payload: missing cards or umas.");
    }

    if (payload.cards) {
      window.localStorage.setItem(OWNED_CARDS_STORAGE_KEY, JSON.stringify(payload.cards));
    }
    if (payload.umas) {
      window.localStorage.setItem(OWNED_UMAS_STORAGE_KEY, JSON.stringify(payload.umas));
    }
    recordSyncTimestamp();
    window.dispatchEvent(new Event(INVENTORY_UPDATED_EVENT));

    const summary = await readImportedSummary();
    const syncedCards = Object.keys(payload.cards ?? {}).length;
    const syncedUmas = Object.keys(payload.umas ?? {}).length;

    return {
      kind: "sync-hash",
      ...summary,
      importedVeteransCount: 0,
      isVeterans: false,
      sourceLabel: "In-Game One-Click Sync",
      message: `Successfully synced ${syncedCards} cards & ${syncedUmas} characters!`,
    };
  }

  const parsed = JSON.parse(trimmed) as unknown;

  // 2. Veterans dump (array of trained umas)
  if (
    Array.isArray(parsed) &&
    parsed.length > 0 &&
    typeof parsed[0] === "object" &&
    parsed[0] !== null &&
    "proper_ground_turf" in parsed[0]
  ) {
    const veterans = parsed as KyumaruVeteranItem[];
    await saveVeterans(veterans);
    recordSyncTimestamp();

    const summary = await readImportedSummary();
    return {
      kind: "veterans",
      ...summary,
      importedVeteransCount: veterans.length,
      isVeterans: true,
      sourceLabel: `${sourceName} (${veterans.length} Hall of Fame Veterans)`,
      message: `Successfully imported ${veterans.length} Hall of Fame veterans into local database!`,
    };
  }

  // 3. Full Kyumaru inventory.json dump
  if (parsed && typeof parsed === "object" && ("support_card_list" in parsed || "card_list" in parsed)) {
    const dump = parsed as KyumaruInventoryDump;
    const cardsMap: Record<string, number> = {};
    const umasMap: Record<string, [number, number]> = {};

    if (Array.isArray(dump.support_card_list)) {
      for (const c of dump.support_card_list) {
        cardsMap[String(c.support_card_id)] = c.limit_break_count;
      }
      window.localStorage.setItem(OWNED_CARDS_STORAGE_KEY, JSON.stringify(cardsMap));
    }
    if (Array.isArray(dump.card_list)) {
      for (const u of dump.card_list) {
        umasMap[String(u.card_id)] = [u.rarity, u.talent_level];
      }
      window.localStorage.setItem(OWNED_UMAS_STORAGE_KEY, JSON.stringify(umasMap));
    }

    recordSyncTimestamp();
    window.dispatchEvent(new Event(INVENTORY_UPDATED_EVENT));

    const summary = await readImportedSummary();
    const cardsCount = Object.keys(cardsMap).length;
    const umasCount = Object.keys(umasMap).length;
    return {
      kind: "inventory",
      ...summary,
      importedVeteransCount: 0,
      isVeterans: false,
      sourceLabel: `${sourceName} (${cardsCount} Cards, ${umasCount} Characters)`,
      message: `Imported ${cardsCount} cards and ${umasCount} characters from ${sourceName}!`,
    };
  }

  // 4. Compact { cards, umas } JSON
  if (parsed && typeof parsed === "object" && ("cards" in parsed || "umas" in parsed)) {
    const compact = parsed as { cards?: Record<string, number>; umas?: Record<string, [number, number]> };
    if (compact.cards) {
      window.localStorage.setItem(OWNED_CARDS_STORAGE_KEY, JSON.stringify(compact.cards));
    }
    if (compact.umas) {
      window.localStorage.setItem(OWNED_UMAS_STORAGE_KEY, JSON.stringify(compact.umas));
    }

    recordSyncTimestamp();
    window.dispatchEvent(new Event(INVENTORY_UPDATED_EVENT));

    const summary = await readImportedSummary();
    const cardsCount = Object.keys(compact.cards ?? {}).length;
    const umasCount = Object.keys(compact.umas ?? {}).length;
    return {
      kind: "compact",
      ...summary,
      importedVeteransCount: 0,
      isVeterans: false,
      sourceLabel: `${sourceName} (${cardsCount} Cards, ${umasCount} Characters)`,
      message: `Imported ${cardsCount} cards and ${umasCount} characters!`,
    };
  }

  throw new Error("Unrecognized JSON format. Expected inventory.json or veterans.json.");
}

export async function resetAllImportedData(): Promise<void> {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(OWNED_CARDS_STORAGE_KEY);
  window.localStorage.removeItem(OWNED_UMAS_STORAGE_KEY);
  window.localStorage.removeItem(LAST_SYNC_STORAGE_KEY);
  window.dispatchEvent(new Event(INVENTORY_UPDATED_EVENT));
  await clearVeterans();
}
