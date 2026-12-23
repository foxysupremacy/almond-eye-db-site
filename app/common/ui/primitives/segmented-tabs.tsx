"use client";

import type { ReactNode } from "react";

export interface SegmentedTabOption<T extends string = string> {
  readonly value: T;
  readonly label: ReactNode;
  readonly icon?: ReactNode;
  readonly badge?: ReactNode;
  readonly disabled?: boolean;
  readonly title?: string;
}

export interface SegmentedTabsProps<T extends string = string> {
  options: readonly SegmentedTabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  size?: "sm" | "md";
  tone?: "surface" | "topbar";
  className?: string;
}

/**
 * Exact nested-radius segmented control:
 * outer rail `rounded-xl` (12px) with `p-1` (4px) -> inner items `rounded-lg` (8px).
 */
export function SegmentedTabs<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = "sm",
  tone = "surface",
  className = "",
}: SegmentedTabsProps<T>) {
  const railTone =
    tone === "topbar"
      ? "bg-[var(--topbar-rail)] border-transparent"
      : "bg-[var(--bg-subtle)] border border-[var(--line)]";

  const heightClass = size === "md" ? "min-h-11 px-3 text-xs md:min-h-8" : "min-h-10 px-2.5 text-xs md:min-h-7";

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex items-center gap-1 rounded-xl p-1 ${railTone} ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        const itemTone =
          tone === "topbar"
            ? active
              ? "bg-[var(--topbar-active-bg)] text-[var(--topbar-active-ink)] font-semibold"
              : "text-[var(--topbar-ink)]/90 hover:bg-[var(--topbar-wash)]/14 hover:text-[var(--topbar-ink)] font-medium"
            : active
              ? "bg-[var(--bg-panel)] text-[var(--ink-1)] font-semibold shadow-[var(--card-shadow)]"
              : "text-[var(--ink-2)] hover:text-[var(--ink-1)] font-medium";

        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={opt.disabled}
            title={opt.title}
            onClick={() => {
              if (!opt.disabled && opt.value !== value) onChange(opt.value);
            }}
            className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg whitespace-nowrap outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] disabled:cursor-not-allowed disabled:opacity-40 ${heightClass} ${itemTone}`}
          >
            {opt.icon && <span className="inline-flex shrink-0 items-center">{opt.icon}</span>}
            <span>{opt.label}</span>
            {opt.badge && <span className="inline-flex shrink-0 items-center">{opt.badge}</span>}
          </button>
        );
      })}
    </div>
  );
}
