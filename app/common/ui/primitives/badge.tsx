import React from "react";

export type BadgeSize = "compact" | "standard" | "comfortable";
export type BadgeTone =
  | "neutral"
  | "turf"
  | "sakura"
  | "gold"
  | "teal"
  | "emerald"
  | "sky"
  | "blue"
  | "indigo"
  | "violet"
  | "purple"
  | "pink"
  | "amber"
  | "rose";
export type BadgeEmphasis = "soft" | "solid" | "outline";

const SIZE_CLASSES: Record<BadgeSize, string> = {
  compact: "h-5 px-1.5 text-[9px]",
  standard: "h-6 px-2 text-[10px]",
  comfortable: "h-7 px-2.5 text-[11px]",
};

const ICON_SIZE_CLASSES: Record<BadgeSize, string> = {
  compact: "h-3 w-3",
  standard: "h-3.5 w-3.5",
  comfortable: "h-4 w-4",
};

const SOFT_TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "bg-[var(--bg-subtle)] text-[var(--ink-2)] border-[var(--line)]",
  turf: "bg-[var(--turf-soft)] text-[var(--turf-ink)] border-[var(--turf-line)]",
  sakura: "bg-[var(--sakura-soft)] text-[var(--sakura-dark)] dark:text-[var(--sakura-ink)] border-[var(--sakura-line)]",
  gold: "bg-[var(--gold-soft)] text-[var(--gold-dark)] border-[var(--gold)]/35",
  teal: "bg-[#E6F5F4] dark:bg-[#57B4AE]/18 text-[#246662] dark:text-[#8AD8D3] border-[#3D9893]/35",
  emerald: "bg-[var(--game-green-soft)] text-[var(--game-green-ink)] border-[var(--game-green-line)]",
  sky: "bg-[#EAF3FC] dark:bg-[#549EE0]/20 text-[#245F94] dark:text-[#9FD0F8] border-[#549EE0]/35",
  blue: "bg-[#EAF3FC] dark:bg-[#549EE0]/20 text-[#245F94] dark:text-[#9FD0F8] border-[#549EE0]/35",
  indigo: "bg-indigo-100/80 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 border-indigo-200/80 dark:border-indigo-800/80",
  violet: "bg-[#F2ECFA] dark:bg-[#6C44A8]/25 text-[#5B3B8C] dark:text-[#D9C6F7] border-[#6C44A8]/30",
  purple: "bg-[#F2ECFA] dark:bg-[#6C44A8]/25 text-[#5B3B8C] dark:text-[#D9C6F7] border-[#6C44A8]/30",
  pink: "bg-[var(--game-pink-soft)] text-[var(--game-pink-dark)] dark:text-[var(--game-pink-ink)] border-[var(--game-pink-line)]",
  amber: "bg-[var(--gold-soft)] text-[var(--gold-dark)] border-[var(--gold)]/35",
  rose: "bg-[var(--game-pink-soft)] text-[var(--game-pink-dark)] dark:text-[var(--game-pink-ink)] border-[var(--game-pink-line)]",
};

const SOLID_TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "bg-[var(--ink-1)] text-[var(--bg-panel)] border-black/15",
  turf: "bg-[var(--turf-fill)] text-white border-black/15",
  sakura: "bg-[var(--sakura-fill)] text-white border-black/15",
  gold: "bg-[var(--gold)] text-[#2E1F08] border-black/15",
  teal: "bg-[var(--teal)] text-white border-black/15",
  emerald: "bg-[var(--game-green-fill)] text-white border-black/15",
  sky: "bg-sky-700 text-white border-black/15",
  blue: "bg-blue-700 text-white border-black/15",
  indigo: "bg-indigo-700 text-white border-black/15",
  violet: "bg-[#5B3B8C] text-white border-black/15",
  purple: "bg-[#5B3B8C] text-white border-black/15",
  pink: "bg-[var(--game-pink-fill)] text-white border-black/15",
  amber: "bg-[var(--gold)] text-[#2E1F08] border-black/15",
  rose: "bg-[var(--game-pink-fill)] text-white border-black/15",
};

const OUTLINE_TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "bg-transparent text-[var(--ink-2)] border-[var(--line-strong)]",
  turf: "bg-transparent text-[var(--turf-ink)] border-[var(--turf-line)]",
  sakura: "bg-transparent text-[var(--sakura-dark)] dark:text-[var(--sakura-ink)] border-[var(--sakura-line)]",
  gold: "bg-transparent text-[var(--gold-dark)] border-[var(--gold)]/50",
  teal: "bg-transparent text-[#246662] dark:text-[#8AD8D3] border-[#3D9893]/50",
  emerald: "bg-transparent text-[var(--game-green-ink)] border-[var(--game-green-line)]",
  sky: "bg-transparent text-[#245F94] dark:text-[#9FD0F8] border-[#549EE0]/45",
  blue: "bg-transparent text-[#245F94] dark:text-[#9FD0F8] border-[#549EE0]/45",
  indigo: "bg-transparent text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700",
  violet: "bg-transparent text-[#5B3B8C] dark:text-[#D9C6F7] border-[#6C44A8]/45",
  purple: "bg-transparent text-[#5B3B8C] dark:text-[#D9C6F7] border-[#6C44A8]/45",
  pink: "bg-transparent text-[var(--game-pink-dark)] dark:text-[var(--game-pink-ink)] border-[var(--game-pink-line)]",
  amber: "bg-transparent text-[var(--gold-dark)] border-amber-400 dark:border-amber-700",
  rose: "bg-transparent text-[var(--game-pink-dark)] dark:text-[var(--game-pink-ink)] border-[var(--game-pink-line)]",
};

export interface BadgeClassNameOptions {
  size?: BadgeSize;
  tone?: BadgeTone;
  emphasis?: BadgeEmphasis;
  uppercase?: boolean;
  fullWidth?: boolean;
}

export function badgeClassName({
  size = "standard",
  tone,
  emphasis = "soft",
  uppercase = false,
  fullWidth = false,
}: BadgeClassNameOptions = {}) {
  const toneClasses = tone
    ? emphasis === "solid"
      ? SOLID_TONE_CLASSES[tone]
      : emphasis === "outline"
        ? OUTLINE_TONE_CLASSES[tone]
        : SOFT_TONE_CLASSES[tone]
    : "";

  return [
    "inline-flex items-center justify-center gap-1 rounded-md border font-semibold leading-none whitespace-nowrap shrink-0",
    SIZE_CLASSES[size],
    toneClasses,
    uppercase ? "uppercase tracking-wide" : "",
    fullWidth ? "w-full" : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, BadgeClassNameOptions {
  icon?: React.ReactNode;
}

export function Badge({
  children,
  icon,
  className = "",
  size = "standard",
  tone,
  emphasis = "soft",
  uppercase = false,
  fullWidth = false,
  ...props
}: BadgeProps) {
  return (
    <span
      className={`${badgeClassName({ size, tone, emphasis, uppercase, fullWidth })} ${className}`}
      {...props}
    >
      {icon && <span className={`inline-flex flex-none ${ICON_SIZE_CLASSES[size]}`}>{icon}</span>}
      {children}
    </span>
  );
}

export function BadgeGroup({
  children,
  className = "",
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`} {...props}>
      {children}
    </div>
  );
}
