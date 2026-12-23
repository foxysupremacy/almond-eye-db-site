import type { Metadata } from "next";
import { SupportsView } from "@/features/collection";
import { DatabaseShell } from "@/features/collection/components/database-shell";

export const metadata: Metadata = {
  title: "Support Cards | AlmondEye DB",
  description:
    "Browse Uma Musume support cards, filter by type, rarity, ownership, and granted skills.",
};

export default function SupportsPage() {
  return (
    <DatabaseShell activeTab="supports">
      <SupportsView />
    </DatabaseShell>
  );
}
