"use client";

import { Button as AriaButton, type ButtonProps as AriaButtonProps } from "react-aria-components/Button";
import type { ReactNode } from "react";

export type AppButtonVariant = "primary" | "secondary" | "quiet" | "destructive";

export interface AppButtonProps extends AriaButtonProps {
  variant?: AppButtonVariant;
  size?: "sm" | "md";
  iconOnly?: boolean;
  title?: string;
}

const variants: Record<AppButtonVariant, string> = {
  primary:
    "bg-[var(--turf-fill)] text-white border border-black/15 shadow-[var(--btn-sheen)] hover:bg-[var(--turf-hover)] data-[pressed]:bg-[var(--turf-dark)] active:scale-[0.98]",
  secondary:
    "bg-[var(--bg-panel)] text-[var(--ink-1)] border border-[var(--line-strong)] hover:border-[var(--ink-2)] hover:bg-[var(--bg-raised)] data-[pressed]:bg-[var(--bg-subtle)] active:scale-[0.98]",
  quiet:
    "border border-transparent bg-transparent text-[var(--ink-2)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-1)] data-[pressed]:bg-[var(--bg-subtle)] active:scale-[0.98]",
  destructive:
    "bg-[var(--danger-fill)] text-white border border-black/15 shadow-[var(--btn-sheen)] hover:bg-[var(--danger-dark)] data-[pressed]:bg-[var(--danger-dark)] active:scale-[0.98]",
};

/**
 * Shared accessible Crisp Surface action control (`rounded-lg` / 8px unified radius,
 * >=44px mobile touch target, subtle top sheen on filled buttons, zero double-lip shadow).
 */
export function AppButton({
  variant = "secondary",
  size = "sm",
  iconOnly = false,
  className = "",
  title,
  children,
  ...props
}: AppButtonProps) {
  const geometry =
    size === "md"
      ? "min-h-11 rounded-lg px-3.5 text-sm md:min-h-9"
      : "min-h-11 rounded-lg px-2.5 text-xs md:min-h-8";
  const iconGeometry = iconOnly ? "w-11 px-0 md:w-8" : "";

  return (
    <AriaButton
      {...props}
      render={
        title
          ? (nativeProps, renderProps) =>
              props.render ? props.render({ ...nativeProps, title }, renderProps) : <button {...nativeProps} title={title} />
          : props.render
      }
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 font-semibold outline-none transition-[background-color,border-color,color,transform] duration-150 focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)]/75 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-panel)] disabled:cursor-not-allowed disabled:opacity-40 ${geometry} ${iconGeometry} ${variants[variant]} ${typeof className === "string" ? className : ""}`}
    >
      {children as ReactNode}
    </AriaButton>
  );
}
