"use client";

import { useRouter } from "next/navigation";
import { AppShellFrame } from "@/app/components/app-shell-frame";
import { ParentingFeature } from "@/features/parenting";

export default function ParentingPage() {
  const router = useRouter();
  return (
    <AppShellFrame activeRoute="parenting">
      <ParentingFeature onNavigateToParentDeck={() => router.push("/deck/parent")} />
    </AppShellFrame>
  );
}
