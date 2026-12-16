import type { Metadata } from "next";
import { DeckWorkspaceRoute } from "@/features/deck/deck-workspace-route";

export const metadata: Metadata = {
  title: "Main Deck · AlmondEye DB",
};

export default function DeckPage() {
  return <DeckWorkspaceRoute mode="main" />;
}
