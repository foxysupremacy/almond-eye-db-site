import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#fafafa] px-4 py-12 text-[#171717] dark:bg-[#141415] dark:text-[#ededed]">
      <section className="w-full max-w-md rounded-xl border border-[#e4e4e7] bg-[#ffffff] p-6 shadow-xs dark:border-[#27272a] dark:bg-[#19191b]">
        <p className="font-mono text-xs font-medium tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
          404 · Not Found
        </p>
        <h1 className="mt-2 text-lg font-semibold tracking-tight text-[#171717] dark:text-[#ededed]">
          Page not found
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
          The route or record you requested does not exist or may have moved.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <Link
            href="/"
            className="inline-flex min-h-9 items-center justify-center rounded-lg bg-[#171717] px-3.5 text-sm font-medium text-[#fafafa] transition-opacity hover:opacity-90 dark:bg-[#ededed] dark:text-[#141415]"
          >
            Back to AlmondEye DB
          </Link>
          <Link
            href="/supports"
            className="inline-flex min-h-9 items-center justify-center rounded-lg border border-[#e4e4e7] bg-transparent px-3.5 text-sm font-medium text-[#171717] transition-colors hover:bg-zinc-100 dark:border-[#27272a] dark:text-[#ededed] dark:hover:bg-zinc-800/60"
          >
            Browse supports
          </Link>
        </div>
      </section>
    </main>
  );
}
