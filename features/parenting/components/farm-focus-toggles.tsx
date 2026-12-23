"use client";

import { CheckboxGroup, Checkbox } from "react-aria-components/CheckboxGroup";
import { FARM_APTITUDES, type FarmAptitude } from "@/lib/parenting/loop-planner";
import { SHORT } from "./aptitude-controls";
import { ParentingPopover } from "./parenting-popover";

const GROUPS: [FarmAptitude[], FarmAptitude[]] = [["Turf", "Dirt"], ["Sprint", "Mile", "Medium", "Long"]];
const CHOICE = "flex min-h-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--bg-subtle)] px-1 text-xs font-semibold text-[var(--ink-1)] outline-none transition-colors duration-150 hover:border-[var(--line-strong)] data-[selected]:border-black/15 data-[selected]:bg-[var(--turf-fill)] data-[selected]:text-white data-[focus-visible]:ring-2 data-[focus-visible]:ring-[var(--turf-fill)] data-[disabled]:opacity-40";

/** Surface/Distance farm focus: disabled aptitudes drop their floor targets
 * and their G1 races leave the calendar, freeing spark budget for the rest. */
export function FarmFocusToggles({ disabled, onChange }: { disabled: FarmAptitude[]; onChange: (next: FarmAptitude[]) => void }) {
  const disabledSet = new Set(disabled);
  const enabled = FARM_APTITUDES.filter((aptitude) => !disabledSet.has(aptitude));
  const triggerText = disabled.length
    ? `Farm focus: −${disabled.map((aptitude) => SHORT[aptitude]).join(" · −")}`
    : "Farm focus: all";
  return (
    <ParentingPopover
      label="Farm focus"
      className="inline-flex min-h-8 items-center justify-center gap-1 rounded-lg border border-[var(--line-strong)] bg-[var(--bg-panel)] px-2.5 text-[11px] font-semibold text-[var(--ink-1)] transition-colors duration-150 hover:border-[var(--ink-2)] hover:bg-[var(--bg-raised)] cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)]"
      trigger={<span className="truncate">{triggerText}</span>}
    >
      <div className="space-y-2">
        <p className="text-sm font-semibold text-[var(--ink-1)]">Farm focus</p>
        <p className="text-xs text-[var(--ink-2)]">
          Toggled-off aptitudes drop their floor targets and their races leave the G1 calendar — no spark budget is spent on them.
        </p>
        <CheckboxGroup
          aria-label="Farm focus aptitudes"
          value={enabled}
          onChange={(values) => onChange(FARM_APTITUDES.filter((aptitude) => !(values as FarmAptitude[]).includes(aptitude)))}
        >
          {GROUPS.map((group, index) => (
            <div key={index} className="mt-1">
              <p className="mb-1 text-[11px] font-medium text-[var(--ink-3)]">{index === 0 ? "Surface" : "Distance"}</p>
              <div className={`grid gap-1 ${index === 0 ? "grid-cols-2" : "grid-cols-4"}`}>
                {group.map((aptitude) => (
                  <Checkbox key={aptitude} value={aptitude} className={CHOICE}>
                    {SHORT[aptitude]}
                  </Checkbox>
                ))}
              </div>
            </div>
          ))}
        </CheckboxGroup>
      </div>
    </ParentingPopover>
  );
}
