"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Link as AriaLink } from "react-aria-components/Link";
import { LoadingAnimation } from "@/app/common/ui/controls/loading-animation";
import { resolveLegacyRootRedirect } from "@/features/deck/model/root-redirect";

/**
 * Lightweight v2 root redirect shim (`/` -> `/deck` or legacy hash target).
 * Preserves `#share=`, `?share=`, `#s=`, `?s=`, `#parenting=<deflate>`, and all legacy `#tab` hashes.
 */
export default function Home() {
  const router = useRouter();

  useEffect(() => {
    const target = resolveLegacyRootRedirect(
      window.location.search,
      window.location.hash,
      window.location.href,
    );
    router.replace(target);
  }, [router]);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[var(--bg-canvas)] px-4 text-center text-[var(--ink-1)]">
      <LoadingAnimation active label="Opening Deck Workspace…" variant="block" fill={false} />
      <p className="text-xs text-[var(--ink-3)]">
        Redirecting to{" "}
        <AriaLink href="/deck" className="font-semibold text-[var(--turf-ink)] hover:underline">
          /deck
        </AriaLink>
        …
      </p>
    </main>
  );
}
