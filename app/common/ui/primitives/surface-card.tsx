import type { HTMLAttributes, ReactNode } from "react";

export type SurfaceCardVariant = "default" | "subtle" | "raised";
export type SurfaceCardPadding = "none" | "sm" | "md" | "lg";

export interface SurfaceCardProps extends HTMLAttributes<HTMLElement> {
  as?: "div" | "section" | "article" | "aside";
  variant?: SurfaceCardVariant;
  padding?: SurfaceCardPadding;
  interactive?: boolean;
  selected?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<SurfaceCardVariant, string> = {
  default: "bg-[var(--bg-panel)] border-[var(--line)] shadow-[var(--card-shadow)]",
  subtle: "bg-[var(--bg-subtle)] border-[var(--line)]",
  raised: "bg-[var(--bg-raised)] border-[var(--line)] shadow-[var(--card-shadow)]",
};

const PADDING_CLASSES: Record<SurfaceCardPadding, string> = {
  none: "",
  sm: "p-3",
  md: "p-4",
  lg: "p-5",
};

/**
 * Shared Turf Craft panel surface (`rounded-xl` / `12px`, `1px solid var(--line)`).
 * Uses subtle ambient elevation on Light and crisp surface step + hairline on Dark.
 */
export function SurfaceCard({
  as: Tag = "div",
  variant = "default",
  padding = "none",
  interactive = false,
  selected = false,
  className = "",
  children,
  ...props
}: SurfaceCardProps) {
  const interactiveClasses = interactive
    ? "cursor-pointer transition-[border-color,background-color,box-shadow] duration-150 hover:border-[var(--sakura)] hover:bg-[var(--bg-raised)] hover:shadow-[var(--card-shadow-hover)]"
    : "";
  const selectedClasses = selected
    ? "border-[var(--turf)] ring-1 ring-[var(--turf)]"
    : "";

  return (
    <Tag
      className={`rounded-xl border text-[var(--ink-1)] ${VARIANT_CLASSES[variant]} ${PADDING_CLASSES[padding]} ${interactiveClasses} ${selectedClasses} ${className}`}
      {...props}
    >
      {children}
    </Tag>
  );
}
