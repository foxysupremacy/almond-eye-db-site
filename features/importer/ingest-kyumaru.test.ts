import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  ingestKyumaruData,
  LAST_SYNC_STORAGE_KEY,
  OWNED_CARDS_STORAGE_KEY,
  OWNED_UMAS_STORAGE_KEY,
} from "@/features/importer/ingest-kyumaru";

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

describe("ingestKyumaruData", () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    const storage = createMemoryStorage();
    (globalThis as unknown as { window: unknown }).window = {
      localStorage: storage,
      dispatchEvent: () => true,
    };
  });

  afterEach(() => {
    (globalThis as unknown as { window: unknown }).window = originalWindow;
  });

  it("imports inventory.json and records almondeye_last_sync", async () => {
    const payload = JSON.stringify({
      support_card_list: [
        { support_card_id: 30308, limit_break_count: 4 },
        { support_card_id: 30147, limit_break_count: 2 },
      ],
      card_list: [{ card_id: 100101, rarity: 5, talent_level: 5 }],
    });
    const result = await ingestKyumaruData(payload, { sourceName: "inventory.json" });
    expect(result.kind).toBe("inventory");
    expect(result.cardsCount).toBe(2);
    expect(result.mlbCount).toBe(1);
    expect(result.umasCount).toBe(1);
    expect(window.localStorage.getItem(OWNED_CARDS_STORAGE_KEY)).toContain("30308");
    expect(window.localStorage.getItem(OWNED_UMAS_STORAGE_KEY)).toContain("100101");
    expect(window.localStorage.getItem(LAST_SYNC_STORAGE_KEY)).toBeTruthy();
  });

  it("imports compact { cards, umas } JSON cleanly", async () => {
    const result = await ingestKyumaruData(
      JSON.stringify({ cards: { "30308": 4 }, umas: { "100101": [3, 5] } }),
    );
    expect(result.kind).toBe("compact");
    expect(result.mlbCount).toBe(1);
    expect(window.localStorage.getItem(LAST_SYNC_STORAGE_KEY)).toBeTruthy();
  });

  it("rejects unrecognized payloads with an actionable error", async () => {
    let caught: unknown = null;
    try {
      await ingestKyumaruData('{"foo": 123}');
    } catch (err) {
      caught = err;
    }
    expect(caught instanceof Error).toBe(true);
    expect((caught as Error).message).toContain("Unrecognized JSON format");
  });
});
