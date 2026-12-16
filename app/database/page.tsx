import type { Metadata } from "next";
import { SupportsView } from "@/features/collection";
import { DatabaseShell } from "@/features/collection/components/database-shell";

export const metadata: Metadata = {
  title: "Database — Supports, Characters & Trained Umas | AlmondEye DB",
  description:
    "Browse Uma Musume support cards, playable characters, and Hall of Fame trained veterans.",
};

export default function DatabasePage() {
  return (
    <DatabaseShell activeTab="supports">
      <SupportsView />
    </DatabaseShell>
  );
}
