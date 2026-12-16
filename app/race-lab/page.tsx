import type { Metadata } from "next";
import { AppShellFrame } from "@/app/components/app-shell-frame";
import { VisualizerFeature } from "@/features/visualizer";
import { RaceLabSubTabs } from "./race-lab-sub-tabs";

export const metadata: Metadata = {
  title: "Race Lab · Visualizer · AlmondEye DB",
};

export default function RaceLabPage() {
  return (
    <AppShellFrame activeRoute="race-lab" enableSpatialInspector={false}>
      <div className="flex flex-col gap-5">
        <RaceLabSubTabs activeTab="visualizer" />
        <VisualizerFeature />
      </div>
    </AppShellFrame>
  );
}
