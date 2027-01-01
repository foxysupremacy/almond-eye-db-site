import { afterEach, expect, test } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import { DeckProvider } from "@/features/deck/state";
import { CharacterDetailSheet } from "@/features/collection/components/character-detail-sheet";
import { SupportCardDetailSheet } from "@/features/collection/components/support-card-detail-sheet";
import { api, type CharacterIndexEntry, type CardIndexEntry } from "@/lib/api";
import { PRESETS_STORAGE_KEY } from "@/lib/deck/constants";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const mockCharacter: CharacterIndexEntry = {
  id: 110801,
  charId: 1108,
  variant: "01",
  nameEn: "Duramente",
  nameJp: "ドゥラメンテ",
  titleEn: "Red in Black",
  titleJp: "Red in Black",
  rarity: 3,
  release: "2023-12-28",
  aptitude: ["A", "G", "G", "A", "A", "B", "A", "A", "C", "G"],
  baseStats: [100, 100, 100, 100, 100],
  uniqueSkillId: 101081,
  innateSkills: [20001],
  awakeningSkills: [20002, 20003, 20004, 20005],
  eventSkills: [],
  growthRates: [20, 0, 10, 0, 0],
  imgUrl: "https://cdn.almond-eye.tech/assets/chara_stand/110801/001108/01.webp",
};

const mockCard: CardIndexEntry = {
  id: 30188,
  nameEn: "Fine Motion",
  nameJp: "ファインモーション",
  charName: "Fine Motion",
  titleEn: "Thank you for the meal!",
  titleJa: "感謝感激雨あられ",
  rarity: 3,
  type: "wit",
  release: "2021-02-24",
  imgUrl: "https://cdn.almond-eye.tech/support/30188/30188/01.webp",
  portraitUrl: "https://cdn.almond-eye.tech/support/30188/30188/02.webp",
  eventSkills: [],
  hintSkills: [],
  eventDetails: [],
};

test("CharacterDetailSheet renders hero banner with stacked bilingual typography and release date", () => {
  render(
    <DeckProvider>
      <CharacterDetailSheet
        page
        character={mockCharacter}
        isOpen
        onClose={() => {}}
        details={[3, 5]}
        onSetUmaDetails={() => {}}
        onRemoveUma={() => {}}
      />
    </DeckProvider>
  );

  // English primary title
  const heading = screen.getByRole("heading", { level: 3, name: "Duramente" });
  expect(heading).toBeDefined();

  // Japanese subtitle
  expect(screen.getByText("ドゥラメンテ")).toBeDefined();

  // Release date
  expect(screen.getByText(/Release date/i)).toBeDefined();
  expect(screen.getByText("2023-12-28")).toBeDefined();

  // Stand portrait image
  const img = screen.getByAltText("Duramente") as HTMLImageElement;
  expect(img).toBeDefined();
  expect(img.src).toContain("110801");

  // Base Stats, Career G1 Schedule, Skill Badges, Set as Trainee CTA
  expect(screen.getByText("Base Stats:")).toBeDefined();
  expect(screen.getByText(/Career G1 Schedule/i)).toBeDefined();
  expect(screen.getByText("Lv 3 Gold")).toBeDefined();
  const traineeLink = screen.getByRole("link", { name: /Trainee/i });
  expect(traineeLink.getAttribute("href")).toBe("/parenting");
});

test("SupportCardDetailSheet displays centered artwork and continuous layout with both Skills and Training Effects", async () => {
  const user = userEvent.setup();
  render(
    <DeckProvider>
      <SupportCardDetailSheet
        page
        card={mockCard}
        isOpen
        onClose={() => {}}
        limitBreak={4}
        onSetLimitBreak={() => {}}
        onRemoveCard={() => {}}
      />
    </DeckProvider>
  );

  // Centered artwork
  const img = screen.getByAltText("Fine Motion") as HTMLImageElement;
  expect(img).toBeDefined();
  expect(img.src).toContain("01.webp");

  // Title and subtitle
  expect(screen.getByText("Fine Motion")).toBeDefined();
  expect(screen.getByText("Thank you for the meal!")).toBeDefined();

  // Continuous layout: Training Effects section header is present directly on the page without tab clicking
  expect(screen.getByText(/Training Effects/i)).toBeDefined();
  expect(screen.getByText(/Limit Break:/i)).toBeDefined();

  // + Add to Deck CTA adds card into Slot 1
  const addToDeckBtn = screen.getByRole("button", { name: "+ Add to Deck" });
  await user.click(addToDeckBtn);
  expect(screen.getByText("In Main Deck (Slot 1)")).toBeDefined();
});

test("SupportCardDetailSheet counts a skill granted by hint and event once in its active total", async () => {
  // Tokyo turf 2400m, any style
  localStorage.setItem(
    PRESETS_STORAGE_KEY,
    JSON.stringify([
      {
        id: "s",
        name: "Counter",
        mainDeckIds: Array(6).fill(null),
        parentDeckIds: Array(6).fill(null),
        trackInfo: { trackId: 10006, courseId: 10606, runningStyle: null, racerCount: 12 },
      },
    ]),
  );
  // Air Shakur [Cocoon] grants Fuse and Surprise Attack both as hints and through events.
  const card = (await api.listCardIndex()).find((c) => c.id === 30226);
  if (!card) throw new Error("card 30226 missing");
  render(
    <DeckProvider>
      <SupportCardDetailSheet
        page
        card={card}
        isOpen
        onClose={() => {}}
        limitBreak={4}
        onSetLimitBreak={() => {}}
        onRemoveCard={() => {}}
      />
    </DeckProvider>
  );

  // Non-Core Distances and Long Distance Corners do not fire on this course.
  expect(await screen.findByText("8/10 Active")).toBeDefined();
  // The list itself still shows every way the card grants them.
  expect(screen.getByText("Event Skills (5)")).toBeDefined();
  expect(screen.getByText("Hint Skills (7)")).toBeDefined();
});
