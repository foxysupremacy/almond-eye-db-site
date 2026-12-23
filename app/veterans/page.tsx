import type { Metadata } from "next";
import { DatabaseShell } from "@/features/collection/components/database-shell";
import { VeteransFeature } from "@/features/veterans";

export const metadata: Metadata = {
  title: "Trained Umas (Hall of Fame) | AlmondEye DB",
  description:
    "Inspect locally imported Hall of Fame trained veterans, sparks, support decks, skills, and G1 wins.",
};

export default function VeteransPage() {
  return (
    <DatabaseShell activeTab="veterans">
      <VeteransFeature />
    </DatabaseShell>
  );
}
