import type { Metadata } from "next";
import { CharactersView } from "@/features/collection";
import { DatabaseShell } from "@/features/collection/components/database-shell";

export const metadata: Metadata = {
  title: "Characters | AlmondEye DB",
  description:
    "Browse playable Uma Musume costumes, base stats, growth rates, evolutions, and career G1 schedules.",
};

export default function CharactersPage() {
  return (
    <DatabaseShell activeTab="characters">
      <CharactersView />
    </DatabaseShell>
  );
}
