import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DatabaseShell } from "@/features/collection/components/database-shell";
import { parseCollectionRouteId } from "@/features/collection/model/routes";
import { SupportDetailRoute } from "@/features/collection/support-detail-route";
import { api } from "@/lib/api";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ cardId: string }>;
}): Promise<Metadata> {
  const { cardId } = await params;
  const id = parseCollectionRouteId(cardId);
  if (id === null) {
    return { title: "Support Card Not Found | AlmondEye DB" };
  }
  const cards = await api.listCardIndex().catch(() => []);
  const card = cards.find((entry) => entry.id === id);
  if (!card) {
    return { title: "Support Card Not Found | AlmondEye DB" };
  }
  const rarityLabel = card.rarity === 3 ? "SSR" : card.rarity === 2 ? "SR" : "R";
  const displayName = card.charName || card.nameEn;
  const subtitle = card.titleEn || card.titleJa || card.nameJp;
  return {
    title: `${displayName} (${rarityLabel}) | AlmondEye DB`,
    description: subtitle
      ? `${displayName} — ${subtitle}. Support card skills, chain events, and training effects.`
      : `${displayName} support card skills, chain events, and training effects.`,
  };
}

export default async function SupportDetailPage({
  params,
}: {
  params: Promise<{ cardId: string }>;
}) {
  const { cardId } = await params;
  const id = parseCollectionRouteId(cardId);
  if (id === null) {
    notFound();
  }
  const cards = await api.listCardIndex().catch(() => null);
  if (cards !== null && !cards.some((entry) => entry.id === id)) {
    notFound();
  }

  return (
    <DatabaseShell activeTab="supports">
      <SupportDetailRoute />
    </DatabaseShell>
  );
}
