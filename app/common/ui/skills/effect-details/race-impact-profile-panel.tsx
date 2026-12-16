"use client";

import { NumberField, Input, Label } from "react-aria-components/NumberField";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { AppDisclosure } from "@/app/common/ui/controls/app-disclosure";
import {
  defaultRaceImpactProfile,
  type DynamicConditionKey,
  type RaceImpactProfile,
  type RaceImpactStat,
} from "@/lib/race-impact";

const STAT_LABELS: Record<RaceImpactStat, string> = {
  speed: "Speed",
  stamina: "Stamina",
  power: "Power",
  guts: "Guts",
  wisdom: "Wisdom",
};

export function RaceImpactProfilePanel({
  profile,
  dynamicKeys,
  onChange,
  embedded = false,
}: {
  profile: RaceImpactProfile;
  dynamicKeys: DynamicConditionKey[];
  onChange: (next: RaceImpactProfile) => void;
  /** Render the controls without their own disclosure (the host already wraps them in one). */
  embedded?: boolean;
}) {
  const updateStat = (key: RaceImpactStat, parsed: number) => {
    onChange({ ...profile, stats: { ...profile.stats, [key]: Number.isFinite(parsed) ? parsed : profile.stats[key] } });
  };
  const controls = (
        <div className="mt-3 divide-y divide-[var(--divider)] border-t border-[var(--divider)] pt-3">
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 pb-3 sm:grid-cols-5">
            {(Object.keys(STAT_LABELS) as RaceImpactStat[]).map((key) => (
              <NumberField key={key} minValue={1} maxValue={3000} step={1} value={profile.stats[key]} onChange={(value) => updateStat(key, value)} className="flex min-w-0 items-center justify-between gap-2 text-[11px] text-[var(--ink-2)]">
                <Label>{STAT_LABELS[key]}</Label>
                <Input
                  className="w-16 border-b border-[var(--line-strong)] bg-transparent py-0.5 text-right font-mono text-xs font-semibold tabular-nums text-[var(--ink-1)] outline-none focus:border-[var(--turf)]"
                />
              </NumberField>
            ))}
          </div>
          {dynamicKeys.length > 0 && <p className="py-3 text-[11px] leading-relaxed text-[var(--gold-dark)] dark:text-amber-300">
            Dynamic race conditions are assumed to be met for this conditional rating. The inspector highlights each assumed clause.
          </p>}
          <AppButton
            variant="quiet"
            onPress={() => onChange(defaultRaceImpactProfile())}
            className="pt-3 text-[11px] font-semibold text-[var(--turf-ink)]"
          >
            Reset to standard profile
          </AppButton>
        </div>
  );
  if (embedded) {
    return (
      <section aria-label="Race-impact profile">
        <h4 className="text-xs font-semibold text-[var(--turf-ink)]">Race-impact profile</h4>
        <p className="text-[11px] text-[var(--ink-2)]">Shared race stats are saved locally and used across the app.</p>
        {controls}
      </section>
    );
  }
  return (
    <AppDisclosure className="border-y border-[var(--divider)] py-2.5" title={
      <span>
        <span className="block text-xs font-semibold text-[var(--turf-ink)]">Race-impact profile</span>
        <span className="block text-[11px] text-[var(--ink-2)]">Shared race stats are saved locally and used across the app.</span>
      </span>
    }>
      {controls}
    </AppDisclosure>
  );
}
