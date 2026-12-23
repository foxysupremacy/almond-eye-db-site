"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Link as AriaLink } from "react-aria-components/Link";
import { api, type CardIndexEntry } from "@/lib/api";
import { useOwnedCards } from "@/app/common/hooks/use-owned-cards";
import { LoadingAnimation } from "@/app/common/ui/controls/loading-animation";
import { ChevronLeftIcon } from "@/app/common/ui/primitives/icons";
import { SupportCardDetailSheet } from "./components/support-card-detail-sheet";
import { parseCollectionRouteId } from "./model/routes";

export function SupportDetailRoute() {
  const params = useParams<{ cardId?: string }>();
  const router = useRouter();
  const cardId = parseCollectionRouteId(params.cardId);
  const [cards, setCards] = useState<CardIndexEntry[] | null>(null);
  const { getLimitBreak, setLimitBreak, removeCard } = useOwnedCards();

  useEffect(() => { api.listCardIndex().then(setCards).catch(() => setCards([])); }, []);
  const card = useMemo(() => cardId === null ? null : cards?.find((entry) => entry.id === cardId) ?? null, [cardId, cards]);

  const loading = cards === null;

  return (
    <div className="relative">
      {!loading && card && (
        <div className="flex flex-col gap-4">
          <div>
            <AriaLink
              href="/supports"
              className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-2)] outline-none transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-1)] focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)]/75 md:min-h-8"
            >
              <ChevronLeftIcon className="h-4 w-4" /> Back to Supports
            </AriaLink>
          </div>

          <SupportCardDetailSheet
            page
            card={card}
            isOpen
            onClose={() => router.push("/supports")}
            limitBreak={getLimitBreak(card.id)}
            onSetLimitBreak={setLimitBreak}
            onRemoveCard={removeCard}
          />
        </div>
      )}
      {!loading && !card && <NotFoundDetail backHref="/supports" backLabel="Back to Supports" label="support card" />}
      <LoadingAnimation active={loading} label="Loading support card..." />
    </div>
  );
}

export function NotFoundDetail({ backHref, backLabel, label }: { backHref: string; backLabel: string; label: string }) {
  return (
    <section className="rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-10 text-center shadow-[var(--card-shadow)]">
      <h1 className="text-lg font-semibold text-[var(--ink-1)]">Unknown {label}</h1>
      <p className="mt-2 text-sm text-[var(--ink-2)]">
        This link does not match an entry in the bundled database.
      </p>
      <AriaLink
        href={backHref}
        className="mt-5 inline-flex min-h-11 items-center rounded-lg border border-black/15 bg-[var(--turf-fill)] px-4 py-2 text-sm font-semibold text-white shadow-[var(--btn-sheen)] outline-none transition-colors hover:bg-[var(--turf-hover)] focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)]/75 md:min-h-9"
      >
        {backLabel}
      </AriaLink>
    </section>
  );
}
