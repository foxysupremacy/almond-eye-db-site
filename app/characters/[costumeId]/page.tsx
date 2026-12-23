import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DatabaseShell } from "@/features/collection/components/database-shell";
import { CharacterDetailRoute } from "@/features/collection/character-detail-route";
import { parseCollectionRouteId } from "@/features/collection/model/routes";
import { api } from "@/lib/api";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ costumeId: string }>;
}): Promise<Metadata> {
  const { costumeId } = await params;
  const id = parseCollectionRouteId(costumeId);
  if (id === null) {
    return { title: "Character Not Found | AlmondEye DB" };
  }
  const characters = await api.listCharacters().catch(() => []);
  const character = characters.find((entry) => entry.id === id);
  if (!character) {
    return { title: "Character Not Found | AlmondEye DB" };
  }
  const subtitle = character.titleEn || character.titleJp;
  return {
    title: subtitle ? `${character.nameEn} (${subtitle}) | AlmondEye DB` : `${character.nameEn} | AlmondEye DB`,
    description: `${character.nameEn} base stats, aptitudes, unique & evolution skills, and career G1 schedule.`,
  };
}

export default async function CharacterDetailPage({
  params,
}: {
  params: Promise<{ costumeId: string }>;
}) {
  const { costumeId } = await params;
  const id = parseCollectionRouteId(costumeId);
  if (id === null) {
    notFound();
  }
  const characters = await api.listCharacters().catch(() => null);
  if (characters !== null && !characters.some((entry) => entry.id === id)) {
    notFound();
  }

  return (
    <DatabaseShell activeTab="characters">
      <CharacterDetailRoute />
    </DatabaseShell>
  );
}
