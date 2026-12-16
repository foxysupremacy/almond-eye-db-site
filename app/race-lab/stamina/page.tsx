import type { Metadata } from "next";
import { AppShellFrame } from "@/app/components/app-shell-frame";
import { StaminaFeature } from "@/features/stamina";
import { RaceLabSubTabs } from "../race-lab-sub-tabs";

export const metadata: Metadata = {
  title: "Race Lab · Stamina · AlmondEye DB",
};

export default function RaceLabStaminaPage() {
  return (
    <AppShellFrame activeRoute="race-lab">
      <div className="flex flex-col gap-5">
        <RaceLabSubTabs activeTab="stamina" />
        <StaminaFeature />
      </div>
    </AppShellFrame>
  );
}
