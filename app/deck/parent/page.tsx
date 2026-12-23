import type { Metadata } from "next";
import { DeckWorkspaceRoute } from "@/features/deck/deck-workspace-route";

export const metadata: Metadata = {
  title: "Parent Deck · AlmondEye DB",
};

export default function ParentDeckPage() {
  return <DeckWorkspaceRoute mode="parent" />;
}
