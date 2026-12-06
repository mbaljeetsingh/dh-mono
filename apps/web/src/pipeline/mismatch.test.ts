import { sgpcAudioUrl } from "@dh/core";
import { describe, expect, it } from "vite-plus/test";

import { handleMismatchReport, listMismatches, sameMismatch } from "./mismatch.ts";

const report = {
  mismatch: true,
  url: sgpcAudioUrl("2019-12-03", "recitation"),
  lastModified: "2019-12-03T01:40:00+00:00",
  text: "1,2,3",
};
const params = { date: "2019-12-03", kind: "recitation" };
const NOW = new Date("2026-12-06T09:00:00Z");

function call(init: { auth?: string; body?: unknown; token?: string; params?: typeof params }) {
  const stored = new Map<string, string>();
  const request = new Request("https://hukamnama.localhost/api/timings/x/y/mismatch", {
    method: "PUT",
    headers: init.auth ? { authorization: init.auth } : {},
    body: JSON.stringify(init.body ?? report),
  });
  const deps = {
    token: "token" in init ? init.token : "s3cret",
    bucket: {
      get: async (k: string) => stored.get(k) ?? null,
      put: async (k: string, v: string) => void stored.set(k, v),
    },
    now: NOW,
  };
  return handleMismatchReport(request, init.params ?? params, deps).then((res) => ({
    res,
    stored,
  }));
}

describe("handleMismatchReport", () => {
  it("keeps which file and which text didn't match", async () => {
    const { res, stored } = await call({ auth: "Bearer s3cret" });
    expect(res.status).toBe(201);
    expect(JSON.parse(stored.get("mismatch/2019-12-03/recitation.json")!)).toEqual({
      lastModified: report.lastModified,
      text: "1,2,3",
      at: NOW.toISOString(),
    });
  });

  it("refuses a wrong token, and everything when none is configured", async () => {
    expect((await call({ auth: "Bearer nope" })).res.status).toBe(401);
    expect((await call({ auth: "Bearer s3cret", token: undefined })).res.status).toBe(503);
  });

  it("refuses a report for another day's file, or without the text", async () => {
    const other = await call({
      auth: "Bearer s3cret",
      params: { date: "2019-12-04", kind: "recitation" },
    });
    expect(other.res.status).toBe(422);
    expect(other.stored.size).toBe(0);
    expect((await call({ auth: "Bearer s3cret", body: { ...report, text: "" } })).res.status).toBe(
      422,
    );
  });
});

describe("sameMismatch", () => {
  const raw = JSON.stringify({ lastModified: "2019-12-03T01:40:00.000Z", text: "1,2,3", at: "x" });
  it("holds only for the same text and the same file", () => {
    expect(sameMismatch(raw, "1,2,3", "2019-12-03T01:40:00+00:00")).not.toBeNull();
    expect(sameMismatch(raw, "1,2", "2019-12-03T01:40:00Z")).toBeNull();
    expect(sameMismatch(raw, "1,2,3", "2019-12-05T00:00:00Z")).toBeNull();
    expect(sameMismatch(null, "1,2,3", "2019-12-03T01:40:00Z")).toBeNull();
    expect(sameMismatch("not json", "1,2,3", "2019-12-03T01:40:00Z")).toBeNull();
  });
});

describe("listMismatches", () => {
  it("lists reported days, newest first", async () => {
    const store = {
      list: async () => [
        "mismatch/2019-12-02/katha.json",
        "mismatch/2023-05-13/recitation.json",
        "mismatch/2019-12-02/recitation.json",
      ],
    };
    expect(await listMismatches(store)).toEqual([
      { date: "2023-05-13", kind: "recitation" },
      { date: "2019-12-02", kind: "katha" },
      { date: "2019-12-02", kind: "recitation" },
    ]);
  });
});
