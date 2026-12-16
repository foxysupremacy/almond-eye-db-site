"use client";

import { useRouter } from "next/navigation";
import { AppShellFrame } from "@/app/components/app-shell-frame";
import { DeckSubTabs } from "@/features/deck/components/deck-sub-tabs";
import { DeckFeature } from "@/features/deck/deck-feature";
import ParentDeckView from "@/features/deck/screens/parent-deck-view";

export interface DeckWorkspaceRouteProps {
  mode: "main" | "parent";
}

export function DeckWorkspaceRoute({ mode }: DeckWorkspaceRouteProps) {
  const router = useRouter();

  return (
    <AppShellFrame activeRoute="deck">
      <div className="flex flex-col gap-5">
        <DeckSubTabs activeTab={mode} />
        {mode === "main" ? (
          <DeckFeature />
        ) : (
          <ParentDeckView onNavigateToParenting={() => router.push("/parenting")} />
        )}
      </div>
    </AppShellFrame>
  );
}
