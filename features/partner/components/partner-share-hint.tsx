import { LinkIcon } from "@/app/common/ui/primitives/icons";

/** Discovery hint shown after a veterans import: where the Partner Card share lives. */
export function PartnerShareHint({ onNavigate, className = "" }: { onNavigate?: () => void; className?: string }) {
  return (
    <div className={`flex items-center gap-2.5 text-xs ${className}`}>
      <LinkIcon className="h-4 w-4 flex-none text-[var(--turf-ink)]" />
      <p className="min-w-0 flex-1 text-[var(--ink-2)]">
        <span className="font-semibold text-[var(--ink-1)]">Share a trained uma as a partner card.</span>{" "}
        Put it in Parent 1 or 2 on the Parenting tab, then press <strong>Share Parent</strong>. Friends can view it and borrow it.
      </p>
      <a
        href="/parenting"
        onClick={onNavigate}
        className="inline-flex min-h-11 flex-none items-center font-semibold text-[var(--turf-ink)] hover:underline md:min-h-0"
      >
        Open Parenting
      </a>
    </div>
  );
}
