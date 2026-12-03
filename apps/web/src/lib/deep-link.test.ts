import { expect, it } from "vite-plus/test";

import { searchString } from "./deep-link.ts";

// Reading links is @dh/core's (deep-link.test.ts there); writing them is the page's.
it("writes links back", () => {
  expect(searchString({ t: 124.6 })).toBe("?t=124");
  expect(searchString({ line: 6 })).toBe("?line=6");
  expect(searchString({ t: 60, audio: "katha" })).toBe("?t=60&audio=katha");
  expect(searchString({})).toBe("");
});
