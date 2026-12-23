"use client";

import Link from "next/link";
import { useEffect } from "react";

interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function AppError({ error, reset }: ErrorPageProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-[calc(100dvh-4rem)] items-center justify-center bg-[var(--bg-canvas)] px-4 py-12 text-[var(--ink-1)]">
      <section
        role="alert"
        className="w-full max-w-md rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-6 shadow-[var(--card-shadow)]"
      >
        <p className="text-xs font-semibold text-[var(--danger-dark)] dark:text-[var(--danger-ink)]">
          Application error
        </p>
        <h1 className="mt-2 text-lg font-semibold tracking-tight text-[var(--ink-1)]">
          Something went wrong
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--ink-2)]">
          An unexpected error interrupted this view. You can retry loading the page or return to the main
          workspace.
        </p>
        {error.digest && (
          <p className="mt-3 rounded-md border border-[var(--line)] bg-[var(--bg-subtle)] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[var(--ink-2)]">
            Digest: {error.digest}
          </p>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-black/15 bg-[var(--turf-fill)] px-3.5 text-sm font-semibold text-white shadow-[var(--btn-sheen)] transition-colors hover:bg-[var(--turf-hover)] active:scale-[0.98] md:min-h-9"
          >
            Try again
          </button>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--line-strong)] bg-[var(--bg-panel)] px-3.5 text-sm font-semibold text-[var(--ink-1)] transition-colors hover:border-[var(--ink-2)] hover:bg-[var(--bg-raised)] md:min-h-9"
          >
            Return home
          </Link>
        </div>
      </section>
    </main>
  );
}
