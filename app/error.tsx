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
    <main className="flex min-h-[calc(100dvh-4rem)] items-center justify-center bg-[#fafafa] px-4 py-12 text-[#171717] dark:bg-[#141415] dark:text-[#ededed]">
      <section
        role="alert"
        className="w-full max-w-md rounded-xl border border-[#e4e4e7] bg-[#ffffff] p-6 shadow-xs dark:border-[#27272a] dark:bg-[#19191b]"
      >
        <p className="text-xs font-medium tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
          Application Error
        </p>
        <h1 className="mt-2 text-lg font-semibold tracking-tight text-[#171717] dark:text-[#ededed]">
          Something went wrong
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
          An unexpected error interrupted this view. You can retry loading the page or return to the main
          workspace.
        </p>
        {error.digest && (
          <p className="mt-3 rounded-md border border-[#e4e4e7] bg-[#fafafa] px-2.5 py-1.5 font-mono text-xs text-zinc-500 dark:border-[#27272a] dark:bg-[#141415] dark:text-zinc-400">
            Digest: {error.digest}
          </p>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-lg bg-[#171717] px-3.5 text-sm font-medium text-[#fafafa] transition-opacity hover:opacity-90 dark:bg-[#ededed] dark:text-[#141415]"
          >
            Try again
          </button>
          <Link
            href="/"
            className="inline-flex min-h-9 items-center justify-center rounded-lg border border-[#e4e4e7] bg-transparent px-3.5 text-sm font-medium text-[#171717] transition-colors hover:bg-zinc-100 dark:border-[#27272a] dark:text-[#ededed] dark:hover:bg-zinc-800/60"
          >
            Return home
          </Link>
        </div>
      </section>
    </main>
  );
}
