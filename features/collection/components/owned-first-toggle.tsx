"use client";

import { ToggleButton } from "react-aria-components/ToggleButton";

export function OwnedFirstToggle({ isSelected, onChange, controls }: { isSelected: boolean; onChange: (selected: boolean) => void; controls: string }) {
  return (
    <ToggleButton
      isSelected={isSelected}
      onChange={onChange}
      aria-controls={controls}
      className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-[var(--line)] bg-[var(--bg-panel)] px-3 text-xs font-semibold text-[var(--ink-2)] outline-none transition-colors duration-150 hover:border-[var(--line-strong)] hover:bg-[var(--bg-raised)] hover:text-[var(--ink-1)] data-[selected]:border-black/15 data-[selected]:bg-[var(--turf-fill)] data-[selected]:text-white data-[selected]:shadow-[var(--btn-sheen)] data-[focus-visible]:ring-2 data-[focus-visible]:ring-[var(--turf-fill)]/75 md:min-h-8"
    >
      Owned first
    </ToggleButton>
  );
}
