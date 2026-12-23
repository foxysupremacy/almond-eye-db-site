"use client";

// AlmondEye DB - Application Footer
// Displays project branding, unofficial fan disclaimer, community & resource links, and data sync metadata.

import { useEffect, useState } from "react";
import { ArrowUpRightIcon } from "@/app/common/ui/primitives/icons";
import { APP_VERSION, DEPLOYED_AT } from "@/lib/version";

function formatDeployedAgo(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export default function Footer() {
  const [deployedDate, setDeployedDate] = useState(DEPLOYED_AT.slice(0, 10));
  const [deployedAgo, setDeployedAgo] = useState<string | null>(null);

  useEffect(() => {
    const update = () => {
      const d = new Date(DEPLOYED_AT);
      const pad = (n: number) => String(n).padStart(2, "0");
      setDeployedDate(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
      setDeployedAgo(formatDeployedAgo(DEPLOYED_AT));
    };
    update();
    const timer = setInterval(update, 60_000);
    return () => clearInterval(timer);
  }, []);

  return (
    <footer className="mt-auto border-t border-[var(--line)] bg-[var(--bg-panel)] transition-colors">
      <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-5 sm:py-9">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {/* Brand and Description */}
          <div className="space-y-2.5 sm:col-span-2">
            <div className="flex flex-wrap items-center gap-2">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[var(--turf)]" />
              <span className="text-sm font-semibold tracking-tight text-[var(--ink-1)]">
                AlmondEye DB
              </span>
              <span className="rounded-md border border-[var(--turf-line)] bg-[var(--turf-soft)] px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[var(--turf-ink)]">
                v{APP_VERSION}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-[var(--ink-3)]">
                deployed {deployedDate}
                {deployedAgo ? ` · ${deployedAgo}` : ""}
              </span>
            </div>
            <p className="max-w-md text-xs leading-relaxed text-[var(--ink-2)]">
              High-performance Deck Builder, Parent Deck inheritance optimizer, and Skill Activation Visualizer for{" "}
              <span className="font-medium text-[var(--ink-1)]">Uma Musume: Pretty Derby</span>.
            </p>
            <p className="text-[11px] leading-normal text-[var(--ink-3)]">
              Data synchronized with in-memory database and geometry engine.
            </p>
          </div>

          {/* Quick Tools & Resources */}
          <div>
            <h4 className="text-xs font-semibold text-[var(--ink-1)]">Tools &amp; Navigation</h4>
            <ul className="mt-3 space-y-2 text-xs text-[var(--ink-2)]">
              <li>
                <a href="/#main" className="transition-colors hover:text-[var(--turf-ink)]">
                  Main Deck Builder
                </a>
              </li>
              <li>
                <a href="/#parenting" className="transition-colors hover:text-[var(--turf-ink)]">
                  Parenting Hub
                </a>
              </li>
              <li>
                <a href="/#visualizer" className="transition-colors hover:text-[var(--turf-ink)]">
                  Race Track Visualizer
                </a>
              </li>
              <li>
                <a href="/#rankings" className="transition-colors hover:text-[var(--turf-ink)]">
                  Character Rankings
                </a>
              </li>
            </ul>
          </div>

          {/* Community & Feedback */}
          <div>
            <h4 className="text-xs font-semibold text-[var(--ink-1)]">Community &amp; Links</h4>
            <ul className="mt-3 space-y-2 text-xs text-[var(--ink-2)]">
              <li>
                <a
                  href="https://github.com/foxysupremacy/almond-eye-db-site"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 transition-colors hover:text-[var(--turf-ink)]"
                >
                  <span>GitHub Repository</span>
                  <ArrowUpRightIcon className="h-3 w-3 text-[var(--ink-3)]" />
                </a>
              </li>
              <li>
                <a
                  href="https://discord.gg/EFK7zFt4wy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 transition-colors hover:text-[var(--turf-ink)]"
                >
                  <span>Discord Community</span>
                  <ArrowUpRightIcon className="h-3 w-3 text-[var(--ink-3)]" />
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/foxysupremacy/almond-eye-db-site/issues"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 transition-colors hover:text-[var(--turf-ink)]"
                >
                  <span>Report Bug / Issue</span>
                  <ArrowUpRightIcon className="h-3 w-3 text-[var(--ink-3)]" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Disclaimer & Copyright Border */}
        <div className="mt-7 flex flex-col items-center justify-between gap-3 border-t border-[var(--divider)] pt-5 text-center text-[11px] text-[var(--ink-3)] sm:flex-row sm:text-left">
          <p>
            AlmondEye DB is an unofficial, non-commercial fan-made tool. Uma Musume: Pretty Derby and all related media are trademarks and copyright of Cygames, Inc.
          </p>
          <p className="shrink-0 font-mono text-[10px] tabular-nums">
            © {new Date().getFullYear()} AlmondEye DB
          </p>
        </div>
      </div>
    </footer>
  );
}
