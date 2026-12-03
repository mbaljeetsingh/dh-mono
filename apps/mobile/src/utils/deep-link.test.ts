import { describe, expect, it } from "vite-plus/test";

import { appPathFor, linkKey, searchFromParams } from "./deep-link.ts";

describe("appPathFor", () => {
  it("opens Today for the site's root, with its parameters", () => {
    expect(appPathFor("https://hukamnama.app")).toBe("/");
    expect(appPathFor("https://hukamnama.app/")).toBe("/");
    expect(appPathFor("https://hukamnama.app/?t=124")).toBe("/?t=124");
    expect(appPathFor("https://www.hukamnama.app/?line=6")).toBe("/?line=6");
  });

  it("opens a day's page as that day", () => {
    expect(appPathFor("https://hukamnama.app/2026-12-01")).toBe("/day/2026-12-01");
    expect(appPathFor("https://hukamnama.app/2026-12-01/?line=6#x")).toBe("/day/2026-12-01?line=6");
    expect(appPathFor("https://hukamnama.app/2026-12-01?t=1388&audio=katha")).toBe(
      "/day/2026-12-01?t=1388&audio=katha",
    );
  });

  it("keeps only parameters that make sense, as the web does", () => {
    expect(appPathFor("https://hukamnama.app/2026-12-01?line=0&t=abc&audio=kirtan&x=1")).toBe(
      "/day/2026-12-01",
    );
    expect(appPathFor("https://hukamnama.app/?t=%31%32&line=%E0%A4")).toBe("/?t=12");
  });

  it("sends other pages of the site to Today", () => {
    expect(appPathFor("https://hukamnama.app/privacy/")).toBe("/");
  });

  it("leaves every other URL for Expo Router", () => {
    for (const url of [
      "hukamnama://day/2026-12-01",
      "/day/2026-12-01?line=6",
      "exp+hukamnama://expo-development-client/?url=http%3A%2F%2F10.0.0.2%3A8081",
      "https://hukamnama.app.example.com/2026-12-01",
    ]) {
      expect(appPathFor(url)).toBe(url);
    }
  });
});

it("reads a route's params, the first of a repeated one", () => {
  expect(searchFromParams({ line: ["6", "7"], t: "124.56", audio: "katha", date: "x" })).toEqual({
    line: 6,
    t: 124.6,
    audio: "katha",
  });
  expect(searchFromParams({})).toEqual({});
});

it("names each link once, and nothing for a plain open", () => {
  expect(linkKey("2026-12-01", { line: 6 })).toBe("2026-12-01?line=6");
  expect(linkKey("2026-12-01", {})).toBeNull();
});
