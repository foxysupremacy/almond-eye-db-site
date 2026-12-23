import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--bg-canvas)] px-4 py-12 text-[var(--ink-1)]">
      <section className="w-full max-w-md rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-6 shadow-[var(--card-shadow)]">
        <p className="font-mono text-xs font-semibold tabular-nums text-[var(--ink-3)]">
          404 · Not found
        </p>
        <h1 className="mt-2 text-lg font-semibold tracking-tight text-[var(--ink-1)]">
          Page not found
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--ink-2)]">
          The route or record you requested does not exist or may have moved.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-black/15 bg-[var(--turf-fill)] px-3.5 text-sm font-semibold text-white shadow-[var(--btn-sheen)] transition-colors hover:bg-[var(--turf-hover)] active:scale-[0.98] md:min-h-9"
          >
            Back to AlmondEye DB
          </Link>
          <Link
            href="/supports"
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--line-strong)] bg-[var(--bg-panel)] px-3.5 text-sm font-semibold text-[var(--ink-1)] transition-colors hover:border-[var(--ink-2)] hover:bg-[var(--bg-raised)] md:min-h-9"
          >
            Browse supports
          </Link>
        </div>
      </section>
    </main>
  );
}
