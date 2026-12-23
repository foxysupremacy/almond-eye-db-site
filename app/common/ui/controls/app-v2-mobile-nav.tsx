"use client";

import { Link as AriaLink } from "react-aria-components/Link";
import { useActiveIndicator } from "@/app/common/hooks/use-active-indicator";
import { V2_MOBILE_NAV_ITEMS, type V2PrimaryRoute } from "@/app/tabs";

export interface AppV2MobileNavProps {
  activeRoute: V2PrimaryRoute;
  onRoutePreload?: (href: string) => void;
}

/**
 * 1-to-1 5-item mobile bottom navigation bar for v2 (`Deck`, `Parenting`, `Race Lab`, `Rankings`, `Database`).
 * Restyled in Turf Craft surfaces with unified `8px` (`rounded-lg`) active indicator.
 */
export function AppV2MobileNav({ activeRoute, onRoutePreload }: AppV2MobileNavProps) {
  const indicator = useActiveIndicator<HTMLElement>(activeRoute);

  return (
    <nav
      ref={indicator.containerRef}
      aria-label="Mobile navigation"
      className="mobile-bottom-nav [view-transition-name:app-mobile-nav] fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[var(--line)] bg-[var(--bg-panel)]/95 px-1 pt-1 backdrop-blur-md lg:hidden"
    >
      <span
        aria-hidden="true"
        style={indicator.indicatorStyle}
        className={`pointer-events-none absolute left-0 top-0 rounded-lg bg-[var(--turf-soft)] ${
          indicator.visible ? "opacity-100" : "opacity-0"
        } ${indicator.animate ? "transition-[transform,width,height,opacity] duration-[250ms] [transition-timing-function:var(--ease-hig)]" : ""}`}
      />
      {V2_MOBILE_NAV_ITEMS.map(({ id, label, href, icon: Icon }) => {
        const active = activeRoute === id;
        return (
          <AriaLink
            key={id}
            href={href}
            aria-current={active ? "page" : undefined}
            onPressStart={() => onRoutePreload?.(href)}
            onFocus={() => onRoutePreload?.(href)}
            className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-lg text-[10px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--turf-fill)] ${
              active ? "font-semibold text-[var(--turf-ink)]" : "font-medium text-[var(--ink-3)]"
            }`}
          >
            <span
              data-indicator-active={active ? "true" : undefined}
              className="relative grid h-7 w-9 place-items-center rounded-lg"
            >
              <Icon className="h-4 w-4" />
            </span>
            <span className="truncate">{label}</span>
          </AriaLink>
        );
      })}
    </nav>
  );
}
