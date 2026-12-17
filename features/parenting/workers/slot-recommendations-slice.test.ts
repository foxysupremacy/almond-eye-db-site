import { describe, expect, test } from "bun:test";
import { resetRegistryForTests } from "@/lib/data/registry";
import { hydrateWorkerDataSlice, successionEvolvedSkillByParentCardId } from "@/lib/data/store-state";
import { buildParentingWorkerSlice } from "./slot-recommendations-client";

describe("Recommended worker data slice", () => {
  test("carries the evolved succession uniques (Stay Gold, Epiphaneia, Rhein Kraft) into the worker", () => {
    const slice = structuredClone(buildParentingWorkerSlice());
    try {
      resetRegistryForTests({ rehydrateSync: false }); // a worker starts with an empty store
      hydrateWorkerDataSlice(slice); // what the worker does on "hydrate"
      expect(successionEvolvedSkillByParentCardId.get(113501)?.id).toBe(91101351);
      expect(successionEvolvedSkillByParentCardId.get(114101)?.id).toBe(91101411);
      expect(successionEvolvedSkillByParentCardId.get(110902)?.id).toBe(92111091);
    } finally {
      resetRegistryForTests({ rehydrateSync: true });
    }
  });

  test("carries the skill-rating benchmarks, so the worker grades like the main thread", () => {
    const slice = buildParentingWorkerSlice() as { skillRatingBenchmarks?: { modelVersion?: string } };
    expect(slice.skillRatingBenchmarks?.modelVersion).toBeTruthy();
  });
});
