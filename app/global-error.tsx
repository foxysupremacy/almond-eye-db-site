"use client";

import "./globals.css";
import { useEffect } from "react";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--ink-1)] antialiased">
        <main className="flex min-h-dvh items-center justify-center px-4 py-12">
          <section
            role="alert"
            className="w-full max-w-md rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-6 shadow-[var(--card-shadow)]"
          >
            <p className="text-xs font-semibold text-[var(--danger-dark)] dark:text-[var(--danger-ink)]">
              Fatal error
            </p>
            <h1 className="mt-2 text-lg font-semibold tracking-tight text-[var(--ink-1)]">
              AlmondEye DB encountered a critical error
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[var(--ink-2)]">
              The root layout failed to render. Retry to recover the session or reload the home page.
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
              <a
                href="/"
                className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--line-strong)] bg-[var(--bg-panel)] px-3.5 text-sm font-semibold text-[var(--ink-1)] transition-colors hover:border-[var(--ink-2)] hover:bg-[var(--bg-raised)] md:min-h-9"
              >
                Reload home
              </a>
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
