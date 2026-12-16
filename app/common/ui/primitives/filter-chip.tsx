"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

export type FilterChipTone = "sakura" | "turf" | "gold";

export interface FilterChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  active?: boolean;
  tone?: FilterChipTone;
  icon?: ReactNode;
  count?: number | string;
  children: ReactNode;
}

const ACTIVE_TONE_CLASSES: Record<FilterChipTone, string> = {
  sakura:
    "border-black/15 bg-[var(--sakura-fill)] text-white font-semibold shadow-[var(--btn-sheen)] hover:bg-[var(--sakura-dark)]",
  turf:
    "border-black/15 bg-[var(--turf-fill)] text-white font-semibold shadow-[var(--btn-sheen)] hover:bg-[var(--turf-hover)]",
  gold:
    "border-[var(--gold)]/45 bg-[var(--gold-soft)] text-[var(--gold-dark)] font-semibold hover:border-[var(--gold)]",
};

const INACTIVE_CLASS =
  "border-[var(--line)] bg-[var(--bg-canvas)] text-[var(--ink-2)] font-medium hover:border-[var(--line-strong)] hover:bg-[var(--bg-raised)] hover:text-[var(--ink-1)]";

/**
 * Unified `8px` (`rounded-lg`) filter chip with Apple HIG contrast and >=44px mobile touch target.
 * Intentionally omits bounce/scale motion on frequent filter toggles.
 */
export function FilterChip({
  active = false,
  tone = "sakura",
  icon,
  count,
  className = "",
  type = "button",
  children,
  ...props
}: FilterChipProps) {
  return (
    <button
      type={type}
      aria-pressed={active}
      className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 text-xs leading-none whitespace-nowrap outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-40 md:min-h-8 ${
        active ? ACTIVE_TONE_CLASSES[tone] : INACTIVE_CLASS
      } ${className}`}
      {...props}
    >
      {icon && <span className="inline-flex shrink-0 items-center">{icon}</span>}
      <span>{children}</span>
      {count !== undefined && (
        <span
          className={`font-mono text-[11px] tabular-nums ${
            active && tone !== "gold" ? "text-white/90" : "text-[var(--ink-3)]"
          }`}
        >
          {count}
        </span>
      )}
    </button>
  );
}
