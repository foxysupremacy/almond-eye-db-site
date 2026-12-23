"use client";

import { useEffect, useState } from "react";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { HEADER_ICON_ACTION_CLASS } from "@/app/common/ui/primitives/header-action";
import { MonitorIcon, MoonIcon, SunIcon } from "@/app/common/ui/primitives/icons";

export type ThemePreference = "light" | "dark" | "system";

export interface ThemeToggleProps {
  /** Use `topbar` styling when mounted inside the Turf Green top bar. */
  tone?: "default" | "topbar";
  className?: string;
}

export const TOPBAR_BUTTON_CLASS =
  "inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--topbar-ink)]/25 bg-[var(--topbar-wash)]/12 text-[var(--topbar-ink)] outline-none transition-[background-color,transform] duration-150 hover:bg-[var(--topbar-wash)]/20 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[var(--topbar-ink)]/80";

/** Light-first Turf Daylight ↔ Warm Plum-Dark ↔ System theme switcher. */
export default function ThemeToggle({ tone = "default", className = "" }: ThemeToggleProps) {
  const [theme, setTheme] = useState<ThemePreference>("light");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const saved = localStorage.getItem("almond_theme") as ThemePreference | null;
      if (saved === "light" || saved === "dark" || saved === "system") {
        setTheme(saved);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!mounted) return;

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

    function applyTheme(t: ThemePreference) {
      const isDark = t === "dark" || (t === "system" && mediaQuery.matches);
      if (isDark) {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
    }

    applyTheme(theme);

    function onMediaChange() {
      if (theme === "system") {
        applyTheme("system");
      }
    }

    mediaQuery.addEventListener("change", onMediaChange);
    return () => mediaQuery.removeEventListener("change", onMediaChange);
  }, [theme, mounted]);

  function cycleTheme() {
    setTheme((curr) => {
      const next: ThemePreference = curr === "light" ? "dark" : curr === "dark" ? "system" : "light";
      try {
        localStorage.setItem("almond_theme", next);
      } catch {}
      return next;
    });
  }

  const buttonClass =
    tone === "topbar" ? `${TOPBAR_BUTTON_CLASS} ${className}` : `${HEADER_ICON_ACTION_CLASS} ${className}`;

  if (!mounted) {
    return <div className={buttonClass} aria-hidden="true" />;
  }

  const icon = (
    <>
      {theme === "light" && <SunIcon className="h-4 w-4" />}
      {theme === "dark" && (
        <MoonIcon
          className={`h-4 w-4 ${tone === "topbar" ? "text-[var(--topbar-accent)]" : "text-[var(--gold-dark)]"}`}
        />
      )}
      {theme === "system" && (
        <MonitorIcon
          className={`h-4 w-4 ${tone === "topbar" ? "text-[var(--topbar-ink)]" : "text-[var(--turf-ink)]"}`}
        />
      )}
    </>
  );

  if (tone === "topbar") {
    return (
      <button
        type="button"
        onClick={cycleTheme}
        className={buttonClass}
        title={`Current theme: ${theme} (click to toggle)`}
        aria-label={`Current theme: ${theme}. Click to switch theme.`}
      >
        {icon}
      </button>
    );
  }

  return (
    <AppButton
      type="button"
      onPress={cycleTheme}
      variant="secondary"
      iconOnly
      className={buttonClass}
      title={`Current theme: ${theme} (click to toggle)`}
      aria-label={`Current theme: ${theme}. Click to switch theme.`}
    >
      {icon}
    </AppButton>
  );
}
