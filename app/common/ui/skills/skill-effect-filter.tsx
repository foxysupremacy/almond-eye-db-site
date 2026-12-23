"use client";

import { ToggleButton, ToggleButtonGroup } from "react-aria-components/ToggleButtonGroup";
import { AppButton } from "@/app/common/ui/controls/app-button";
import type { SkillEffectCategory } from "@/lib/skills/effects";
import { EFFECT_CATEGORIES } from "@/app/common/ui/skills/skill-effects";

interface SkillEffectFilterProps {
  selectedEffects: readonly SkillEffectCategory[];
  onToggle: (category: SkillEffectCategory) => void;
  onClear: () => void;
  ariaLabel?: string;
}

/** Shared effect-category chips used by track recommendations and skill lists. */
export function SkillEffectFilter({
  selectedEffects,
  onToggle,
  onClear,
  ariaLabel = "Filter skills by effect",
}: SkillEffectFilterProps) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs font-medium text-[var(--ink-3)]">Effect</span>
      <ToggleButtonGroup
        aria-label={ariaLabel}
        selectionMode="multiple"
        selectedKeys={new Set(selectedEffects)}
        onSelectionChange={(selection) => {
          const next = selection;
          for (const category of EFFECT_CATEGORIES) {
            if (selectedEffects.includes(category.id) !== next.has(category.id)) onToggle(category.id);
          }
        }}
        className="flex flex-wrap items-center gap-1.5"
      >
      {EFFECT_CATEGORIES.map((category) => {
        const active = selectedEffects.includes(category.id);
        return (
          <ToggleButton
            key={category.id}
            id={category.id}
            aria-label={category.label}
            aria-description={category.description}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-[var(--turf)] md:min-h-8 data-[selected]:font-semibold ${
              active
                ? category.badge
                : "border-[var(--line)] bg-[var(--bg-panel)] text-[var(--ink-2)] hover:border-[var(--line-strong)] hover:bg-[var(--bg-raised)] hover:text-[var(--ink-1)]"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${category.dotColor} ${active ? "" : "opacity-55"}`} />
            {category.label}
          </ToggleButton>
        );
      })}
      </ToggleButtonGroup>
      {selectedEffects.length > 0 && (
        <AppButton
          variant="quiet"
          size="sm"
          onPress={onClear}
          className="px-2 text-xs font-medium text-[var(--ink-2)]"
        >
          Clear
        </AppButton>
      )}
    </div>
  );
}
