import { expect, test } from "bun:test";
import { hpChange } from "./character-card";

test("HP restored shows a plus, HP spent a single minus", () => {
  expect(hpChange(3.5)).toEqual({ label: "+3.5% HP", costs: false });
  expect(hpChange(-2)).toEqual({ label: "−2.0% HP", costs: true });
});
