"use client";

import { useRouter } from "next/navigation";
import { AppShellFrame } from "@/app/components/app-shell-frame";
import { RankingsFeature } from "@/features/rankings";

export default function RankingsPage() {
  const router = useRouter();
  return (
    <AppShellFrame activeRoute="rankings">
      <RankingsFeature onNavigateToParenting={() => router.push("/parenting")} />
    </AppShellFrame>
  );
}
