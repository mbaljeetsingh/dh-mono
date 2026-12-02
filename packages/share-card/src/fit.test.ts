import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vite-plus/test";
import { parseDay, type Day } from "@dh/core";
import { chooseFit, type FitStep, fitSteps } from "./fit.ts";
import { shabadText, viakhya } from "./text.ts";

const day = (path: string): Day =>
  parseDay(JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")));
const ang623 = day("../../core/fixtures/day-2026-12-01.json");
const shortest = day("../days/day-2025-12-26.json"); // Ang 590, 6 verses
const longest = day("../days/day-2026-04-26.json"); // Ang 766, 54 verses

const range = { max: 56, min: 30, step: 2, ratio: 0.6, minT: 22 };

/**
 * A stand-in for the browser's measurement: text height from a rough
 * characters-per-line estimate in the Status card's text box (840 × 1250 px).
 * Good enough to check which way the steps go, not to pick real sizes.
 */
function fitsStatus(gurbani: string, translation: string) {
  const height = (chars: number, px: number, leading: number) =>
    Math.ceil(chars / (840 / (px * 0.5))) * px * leading;
  return (s: FitStep) =>
    height(gurbani.length, s.g, 1.55) + (s.drop ? 0 : height(translation.length, s.t, 1.6) + s.g) <=
    1250;
}

describe("fitSteps", () => {
  it("steps down from max to min, translation first, then without it", () => {
    const steps = fitSteps(range, { translation: true, dropMin: 24 });
    const withT = steps.filter((s) => !s.drop);
    const without = steps.filter((s) => s.drop);
    expect(withT.map((s) => s.g)).toEqual([56, 54, 52, 50, 48, 46, 44, 42, 40, 38, 36, 34, 32, 30]);
    expect(without[0]!.g).toBe(56);
    expect(without.at(-1)!.g).toBe(24);
    // Every step with the translation comes before any step without it.
    expect(steps.findIndex((s) => s.drop)).toBe(withT.length);
  });

  it("keeps the translation readable: never under its floor", () => {
    for (const s of fitSteps(range, { translation: true })) {
      expect(s.t).toBeGreaterThanOrEqual(range.minT);
      expect(s.t).toBeLessThan(s.g);
    }
  });

  it("without a translation, every step drops it", () => {
    expect(fitSteps(range, { translation: false }).every((s) => s.drop && s.t === 0)).toBe(true);
  });
});

describe("chooseFit", () => {
  it("returns the first (largest) step that fits", () => {
    expect(chooseFit([60, 50, 40, 30], (g) => g <= 45)).toBe(2);
  });

  it("returns null when nothing fits, so the renderer refuses rather than overflow", () => {
    expect(chooseFit([60, 50], () => false)).toBeNull();
  });

  it("is self-contained, so the card page can inline its source", () => {
    // A fresh context, as the card page is: nothing from this module in scope.
    const inlined = runInNewContext(`(${chooseFit.toString()})`) as typeof chooseFit;
    expect(inlined([3, 2, 1], (n: number) => n < 3)).toBe(1);
  });

  it("gives a short day big type with its viakhya", () => {
    const steps = fitSteps(range, { translation: true, dropMin: 24 });
    const i = chooseFit(
      steps,
      fitsStatus(shabadText(shortest.verses), viakhya(shortest.verses)!.text),
    );
    expect(i).not.toBeNull();
    expect(steps[i!]!.drop).toBe(false);
    expect(steps[i!]!.g).toBeGreaterThanOrEqual(44);
  });

  it("fits Ang 623 with its viakhya, smaller than the short day", () => {
    const steps = fitSteps(range, { translation: true, dropMin: 24 });
    const i = chooseFit(steps, fitsStatus(shabadText(ang623.verses), viakhya(ang623.verses)!.text));
    expect(steps[i!]!.drop).toBe(false);
    expect(steps[i!]!.g).toBeLessThan(50);
  });

  it("drops the viakhya on the longest day rather than shrink the Gurbani away", () => {
    const steps = fitSteps(range, { translation: true, dropMin: 24 });
    const i = chooseFit(
      steps,
      fitsStatus(shabadText(longest.verses), viakhya(longest.verses)!.text),
    );
    expect(i).not.toBeNull();
    expect(steps[i!]!.drop).toBe(true);
  });
});
