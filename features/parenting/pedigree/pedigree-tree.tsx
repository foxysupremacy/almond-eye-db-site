"use client";

import type { AptitudeKey, LoopAncestorSlot, ParentingLoopConfig } from "@/lib/parenting/loop-planner";
import { PinkSparkPicker } from "../components/pink-spark-fields";
import type { EditableFactorPlan } from "../hooks/use-pedigree-model";
import { SLOT_LABEL } from "./pedigree-slots";

export function SparkInput({ slot, goal, onChange, compact }: {
  slot: LoopAncestorSlot;
  goal: NonNullable<ParentingLoopConfig["factorGoals"]>[LoopAncestorSlot];
  onChange: (goal: EditableFactorPlan) => void;
  compact?: boolean;
}) {
  return (
    <div role="group" aria-label={`${SLOT_LABEL[slot]} pink spark input`} className="min-w-0 px-0.5 pt-1">
      <PinkSparkPicker
        compact={compact}
        label={SLOT_LABEL[slot]}
        value={goal?.pink as AptitudeKey | null | undefined}
        stars={goal?.pinkStars ?? undefined}
        onChange={(pink, pinkStars) =>
          onChange({
            ...(pink === undefined ? {} : { pink: pink as AptitudeKey | null }),
            ...(pinkStars === undefined ? {} : { pinkStars }),
          })
        }
      />
    </div>
  );
}
