import { expect, it } from "vite-plus/test";

import {
  dropPlace,
  justCarriedOn,
  keepPlace,
  type KathaPlace,
  parsePlaces,
  placeIn,
  timeLeft,
} from "./katha-place.ts";

const FILE = "Wed, 23 Dec 2026 04:01:10 GMT";
const at = (seconds: number, date = "2026-12-23"): KathaPlace => ({
  date,
  at: seconds,
  duration: 3545,
  lastModified: FILE,
});

it("keeps a place once 30 seconds in, and drops it in the last 30", () => {
  expect(keepPlace([], at(29))).toEqual([]);
  expect(keepPlace([], at(30))).toEqual([at(30)]);
  expect(keepPlace([at(30)], at(3514))).toEqual([at(3514)]);
  expect(keepPlace([at(3514)], at(3515))).toEqual([]);
});

it("leaves the place alone when the Katha has only just been started again", () => {
  // Tapped by mistake, or reported from 0:00 before the jump to the place has landed.
  expect(keepPlace([at(1502)], at(0))).toEqual([at(1502)]);
});

it("keeps one place a day, newest first, for the last ten Kathas", () => {
  let places: KathaPlace[] = [];
  for (let d = 1; d <= 12; d++)
    places = keepPlace(places, at(100, `2026-12-${String(d).padStart(2, "0")}`));
  places = keepPlace(places, at(900, "2026-12-05"));
  expect(places).toHaveLength(10);
  expect(places[0]).toEqual(at(900, "2026-12-05"));
  expect(places.map((p) => p.date)).not.toContain("2026-12-02");
});

it("finds the place only in the file it was made in", () => {
  const places = [at(1502)];
  // HTTP dates and ISO dates name the same instant.
  expect(placeIn(places, "2026-12-23", "2026-12-23T04:01:10.000Z")).toEqual(at(1502));
  expect(placeIn(places, "2026-12-23", "2026-12-24T04:01:10.000Z")).toBeNull();
  // SGPC can't be reached: the place stands until the file answers.
  expect(placeIn(places, "2026-12-23", null)).toEqual(at(1502));
  expect(placeIn(places, "2026-12-22")).toBeNull();
  expect(placeIn(dropPlace(places, "2026-12-23"), "2026-12-23")).toBeNull();
});

it("says a Katha carried on for 15 seconds, and not once it is played again from the top", () => {
  expect(justCarriedOn(1502, 1502)).toBe(true);
  expect(justCarriedOn(1502, 1516.9)).toBe(true);
  expect(justCarriedOn(1502, 1517)).toBe(false);
  expect(justCarriedOn(1502, 0)).toBe(false);
  expect(justCarriedOn(null, 0)).toBe(false);
});

it("says how long is left", () => {
  expect(timeLeft(at(1502))).toBe("34 min left");
  expect(timeLeft(at(3510))).toBe("1 min left");
});

it("reads what it stored, and nothing else", () => {
  expect(parsePlaces(JSON.stringify([at(1502)]))).toEqual([at(1502)]);
  expect(parsePlaces(null)).toEqual([]);
  expect(parsePlaces("not json")).toEqual([]);
  expect(parsePlaces('[{"date":"2026-12-23"}]')).toEqual([]);
});
