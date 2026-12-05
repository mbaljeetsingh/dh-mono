import { expect, it } from "vite-plus/test";

import { parseThemeChoice } from "./theme-choice.ts";

it("is System unless Light or Dark was chosen", () => {
  expect(parseThemeChoice(undefined)).toBe("system");
  expect(parseThemeChoice("sepia")).toBe("system");
  expect(parseThemeChoice("light")).toBe("light");
  expect(parseThemeChoice("dark")).toBe("dark");
  expect(parseThemeChoice("system")).toBe("system");
});
