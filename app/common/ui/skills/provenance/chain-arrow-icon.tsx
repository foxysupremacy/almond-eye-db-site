import React from "react";
import { StarIcon } from "@/app/common/ui/primitives/icons";

interface ChainArrowIconProps {
  step: number;
  className?: string;
  size?: "sm" | "md";
}

/**
 * Renders crisp vector SVG chevrons indicating chain progression:
 * Step 1 -> ›, Step 2 -> ››, Step 3 -> ›››
 * Spaced with precision geometry and subtle leading opacity for directional flow.
 */
export function ChainArrowIcon({
  step,
  className = "text-[var(--gold-dark)] dark:text-amber-300",
  size = "md",
}: ChainArrowIconProps) {
  const count = Math.max(1, Math.min(step, 4));
  const h = size === "sm" ? 10 : 12;
  const chevronSpacing = size === "sm" ? 4 : 5.5;
  const totalWidth = 6 + (count - 1) * chevronSpacing;

  return (
    <svg
      width={totalWidth}
      height={h}
      viewBox={`0 0 ${totalWidth} ${h}`}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`inline-block shrink-0 select-none ${className}`}
      aria-hidden="true"
    >
      {Array.from({ length: count }).map((_, i) => {
        const xOffset = i * chevronSpacing;
        // Subtle progressive opacity for trailing chevrons
        const opacity = count === 1 ? 1 : 0.45 + ((i + 1) / count) * 0.55;
        const midY = h / 2;
        const topY = 2;
        const botY = h - 2;
        const tipX = xOffset + (size === "sm" ? 4.5 : 5.5);
        const startX = xOffset + 1;

        return (
          <path
            key={i}
            d={`M ${startX} ${topY} L ${tipX} ${midY} L ${startX} ${botY}`}
            stroke="currentColor"
            strokeWidth={size === "sm" ? 1.75 : 2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={opacity}
          />
        );
      })}
    </svg>
  );
}

interface ChainStepBadgeProps {
  step: number;
  isClimax?: boolean;
  className?: string;
}

/**
 * High-craft progressive step badge pairing the directional chevrons
 * with the event step number. Step 3 (climax) gets a distinctive gold highlight.
 */
export function ChainStepBadge({
  step,
  isClimax = false,
  className = "",
}: ChainStepBadgeProps) {
  const isGoldStep = isClimax || step >= 3;

  if (isGoldStep) {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-md border border-[var(--gold)]/55 bg-[var(--gold-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--gold-dark)] dark:text-amber-200 ${className}`}
        title={`Continuous Event Step ${step} (Gold Skill Climax)`}
      >
        <ChainArrowIcon step={step} size="sm" className="text-[var(--gold-dark)] dark:text-amber-300" />
        <span>Step {step}</span>
        <StarIcon className="h-2.5 w-2.5" />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-2)] ${className}`}
      title={`Continuous Event Step ${step}`}
    >
      <ChainArrowIcon step={step} size="sm" className="text-[var(--ink-3)]" />
      <span>Step {step}</span>
    </span>
  );
}
