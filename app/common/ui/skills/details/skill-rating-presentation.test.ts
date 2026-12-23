import { describe, expect, test } from "bun:test";
import type { AssumedClause, SkillRating } from "@/lib/skill-rating/types";
import { assumptionsForTrigger } from "./skill-rating-presentation";

const clause = (triggerIndex: number, text: string, source: AssumedClause["source"] = "condition"): AssumedClause =>
  ({ clause: text, source, triggerIndex, kind: "rank", description: `Assumed ${text}` });

describe("assumed labels per trigger (K1)", () => {
  // Two alternative branches; the rating selected branch 0, so rating.assumptions only covers branch 0.
  const rating = {
    assumptions: [clause(0, "order<=3")],
    scenarios: [
      { id: "a", paths: [{ triggerIndex: 0, assumptions: [clause(0, "order<=3")] }] },
      { id: "b", paths: [{ triggerIndex: 1, assumptions: [clause(1, "order_rate>50"), clause(1, "order_rate>50")] }] },
    ],
  } as unknown as SkillRating;

  test("an unselected branch keeps its assumed labels", () => {
    expect(assumptionsForTrigger(rating, 1).map((entry) => entry.clause)).toEqual(["order_rate>50"]);
  });

  test("the selected branch's labels are unchanged", () => {
    expect(assumptionsForTrigger(rating, 0).map((entry) => entry.clause)).toEqual(["order<=3"]);
  });
});
