"use client";

import { useEffect, useState } from "react";
import { AppButton } from "@/app/common/ui/controls/app-button";
import { LoadingAnimation } from "@/app/common/ui/controls/loading-animation";
import { BrandMark } from "@/app/common/ui/primitives/brand-mark";
import { ChevronLeftIcon, DownloadIcon, LineageIcon, LinkIcon } from "@/app/common/ui/primitives/icons";
import PaletteToggle from "@/app/components/palette-toggle";
import ThemeToggle from "@/app/components/theme-toggle";
import { CharacterPickerModal } from "@/features/parenting";
import { PartnerCard, PartnerSectionToggles } from "./components/partner-card";
import { partnerCodeFromHash, usePartnerCardViewModel } from "./view-models";

function useHashCode(): string | null | undefined {
  const [code, setCode] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const read = () => setCode(partnerCodeFromHash(window.location.hash));
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  return code;
}

function PartnerScreen({ code }: { code: string | null }) {
  const { state, commands } = usePartnerCardViewModel(code);

  if (state.status === "loading") {
    return <LoadingAnimation active label="Opening partner card..." size="md" fill={false} className="py-16" />;
  }

  if (state.status === "invalid" || !state.model) {
    return (
      <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-12 text-center shadow-[var(--card-shadow)]">
        <h1 className="text-lg font-semibold text-[var(--ink-1)]">This partner link doesn&apos;t work</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm text-[var(--ink-2)]">
          The link may be cut off or changed. Ask the sender to copy it again from their Trained Umas tab.
        </p>
        <a
          href="/deck"
          className="mt-5 inline-flex min-h-11 items-center rounded-lg border border-black/15 bg-[var(--turf-fill)] px-4 py-2 text-xs font-semibold text-white shadow-[var(--btn-sheen)] transition-colors hover:bg-[var(--turf-hover)] md:min-h-9"
        >
          Go to the deck builder
        </a>
      </div>
    );
  }

  return (
    <>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <PartnerSectionToggles shared={state.sharedSections} visible={state.visibleSections} onToggle={commands.toggleSection} />
        <div className="flex flex-wrap items-center gap-1.5">
          <AppButton variant="secondary" onPress={commands.copyLink}>
            <LinkIcon className="h-3.5 w-3.5" /> Copy link
          </AppButton>
          <AppButton variant="secondary" onPress={commands.downloadPng} isDisabled={state.isExporting}>
            <DownloadIcon className="h-3.5 w-3.5" /> {state.isExporting ? "Saving..." : "Download PNG"}
          </AppButton>
          <AppButton variant="primary" onPress={commands.useAsBorrowedParent} isDisabled={!state.canBorrow}>
            <LineageIcon className="h-3.5 w-3.5" /> Use as borrowed parent
          </AppButton>
        </div>
      </div>

      <PartnerCard
        model={state.model}
        sections={state.visibleSections}
        affinity={state.affinity}
        trainee={state.trainee}
        onPickTrainee={commands.openTraineePicker}
      />

      <CharacterPickerModal
        isOpen={state.isTraineePickerOpen}
        onClose={commands.closeTraineePicker}
        characters={state.characters}
        onSelect={commands.selectTrainee}
        title="Affinity with which trainee?"
      />

      {state.notice && (
        <div
          role="status"
          className="fixed inset-x-0 bottom-6 z-[300] mx-auto w-fit rounded-lg bg-[var(--ink-1)] px-3 py-2 text-xs font-semibold text-[var(--bg-panel)] shadow-[var(--float-shadow)] animate-in fade-in slide-in-from-bottom-2 duration-200 ease-out-quart"
        >
          {state.notice}
        </div>
      )}
    </>
  );
}

/** `/partner#v=…` — read-only Partner Card for a shared trained uma. */
export default function PartnerView() {
  const code = useHashCode();
  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--ink-1)]">
      {/* Turf Green Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--topbar-border)] bg-[var(--topbar-bg)] text-[var(--topbar-ink)]">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <a
              href="/deck"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-[var(--topbar-ink)]/90 transition-colors hover:bg-[var(--topbar-wash)]/15 hover:text-[var(--topbar-ink)]"
            >
              <ChevronLeftIcon className="h-4 w-4" />
              <span>AlmondEye <span className="text-[var(--topbar-accent)]">DB</span></span>
            </a>
            <span className="h-4 w-px bg-[var(--topbar-wash)]/25" aria-hidden="true" />
            <div className="flex min-w-0 items-center gap-2">
              <BrandMark className="h-6 w-6 lg:h-6 lg:w-6" />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[var(--topbar-ink)]">
                  Partner Card
                </p>
                <p className="hidden truncate text-[10px] text-[var(--topbar-ink)]/75 sm:block">
                  Shared trained uma
                </p>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <PaletteToggle tone="topbar" />
            <ThemeToggle tone="topbar" />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full min-w-0 max-w-3xl px-4 py-8 sm:px-6">
        {code === undefined ? (
          <LoadingAnimation active label="Opening partner card..." size="md" fill={false} className="py-16" />
        ) : (
          <PartnerScreen code={code} />
        )}
      </main>
    </div>
  );
}
