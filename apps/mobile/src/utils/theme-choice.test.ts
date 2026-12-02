import { expect, it } from "vite-plus/test";

import { parseThemeChoice } from "./theme-choice.ts";

it("is Light unless Dark or Follow phone was chosen", () => {
  expect(parseThemeChoice(undefined)).toBe("light");
  expect(parseThemeChoice("sepia")).toBe("light");
  expect(parseThemeChoice("dark")).toBe("dark");
  expect(parseThemeChoice("system")).toBe("system");
});
