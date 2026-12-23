"use client";

import { AppButton } from "@/app/common/ui/controls/app-button";
import { MinusIcon, PlusIcon } from "@/app/common/ui/primitives/icons";
import SkillIcon from "@/app/common/ui/skills/skill-icon";
import { MAX_SKILL_COUNT } from "../model/stamina-prefs";

/** One −/+ count (0..20). `name` is the full accessible noun, e.g. "9.5% recovery". */
export function BucketCounter({ iconId, label, sublabel, name, value, onChange }: {
  /** Skill icon of the bucket's effect and rarity. */
  iconId: number;
  label: string;
  sublabel?: string;
  name: string;
  value: number;
  onChange(next: number): void;
}) {
  return (
    <div role="group" aria-label={name} className="flex min-w-0 items-center justify-between gap-2 py-1.5">
      <div className="flex min-w-0 items-center gap-1.5">
        <span aria-hidden="true" className="flex-none"><SkillIcon iconId={iconId} className="h-6 w-6 flex-none object-contain" /></span>
        <div className="min-w-0">
          <p className="truncate font-mono text-sm font-semibold tabular-nums text-[var(--ink-1)]">{label}</p>
          {sublabel ? <p className="mt-0.5 truncate text-[11px] text-[var(--ink-3)]">{sublabel}</p> : null}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <AppButton variant="secondary" iconOnly aria-label={`Decrease ${name}`} isDisabled={value <= 0} onPress={() => onChange(Math.max(0, value - 1))}>
          <MinusIcon className="h-3.5 w-3.5" />
        </AppButton>
        <output aria-live="polite" className={`w-7 text-center font-mono text-sm font-semibold tabular-nums ${value > 0 ? "text-[var(--ink-1)]" : "text-[var(--ink-3)]"}`}>{value}</output>
        <AppButton variant="secondary" iconOnly aria-label={`Increase ${name}`} isDisabled={value >= MAX_SKILL_COUNT} onPress={() => onChange(Math.min(MAX_SKILL_COUNT, value + 1))}>
          <PlusIcon className="h-3.5 w-3.5" />
        </AppButton>
      </div>
    </div>
  );
}
