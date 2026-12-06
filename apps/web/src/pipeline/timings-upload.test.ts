import { sgpcAudioUrl } from "@dh/core";
import { describe, expect, it } from "vite-plus/test";

import { handleTimingsUpload } from "./timings-upload.ts";

const body = {
  url: sgpcAudioUrl("2026-12-02", "katha"),
  lastModified: "2026-12-02T03:47:00+00:00",
  durationSec: 3600,
  chapters: [{ start: 9.9, label: "Shabad read in full" }],
};
const params = { date: "2026-12-02", kind: "katha" };

function call(init: { auth?: string; body?: unknown; token?: string; params?: typeof params }) {
  const stored = new Map<string, string>();
  const request = new Request("https://hukamnama.localhost/api/timings/x/y", {
    method: "PUT",
    headers: init.auth ? { authorization: init.auth } : {},
    body: JSON.stringify(init.body ?? body),
  });
  const deps = {
    token: "token" in init ? init.token : "s3cret",
    bucket: {
      get: async (k: string) => stored.get(k) ?? null,
      put: async (k: string, v: string) => void stored.set(k, v),
    },
  };
  return handleTimingsUpload(request, init.params ?? params, deps).then((res) => ({ res, stored }));
}

describe("handleTimingsUpload", () => {
  it("stores a valid upload beside the day, never in it, and asks the archive to merge it", async () => {
    const { res, stored } = await call({ auth: "Bearer s3cret" });
    expect(res.status).toBe(201);
    expect([...stored.keys()]).toEqual([
      "timings/2026-12-02/katha.json",
      "pending/merge/2026-12-02",
    ]);
  });

  it("takes a day off the mismatch list once that file's timings arrive", async () => {
    const report = (lastModified: string) => JSON.stringify({ lastModified, text: "1", at: "x" });
    const stored = new Map([["mismatch/2026-12-02/katha.json", report(body.lastModified)]]);
    const request = new Request("https://hukamnama.localhost/api/timings/x/y", {
      method: "PUT",
      headers: { authorization: "Bearer s3cret" },
      body: JSON.stringify(body),
    });
    const res = await handleTimingsUpload(request, params, {
      token: "s3cret",
      bucket: {
        get: async (k: string) => stored.get(k) ?? null,
        put: async (k: string, v: string) => void stored.set(k, v),
        delete: async (k: string) => void stored.delete(k),
      },
    });
    expect(res.status).toBe(201);
    expect(stored.has("mismatch/2026-12-02/katha.json")).toBe(false);

    // An upload for an earlier copy of the file leaves the report for the current one.
    stored.set("mismatch/2026-12-02/katha.json", report("2026-12-03T00:00:00Z"));
    await handleTimingsUpload(
      new Request("https://hukamnama.localhost/api/timings/x/y", {
        method: "PUT",
        headers: { authorization: "Bearer s3cret" },
        body: JSON.stringify(body),
      }),
      params,
      {
        token: "s3cret",
        bucket: {
          get: async (k: string) => stored.get(k) ?? null,
          put: async (k: string, v: string) => void stored.set(k, v),
          delete: async (k: string) => void stored.delete(k),
        },
      },
    );
    expect(stored.has("mismatch/2026-12-02/katha.json")).toBe(true);
  });

  it("refuses a wrong or missing token, and everything when none is configured", async () => {
    expect((await call({ auth: "Bearer nope" })).res.status).toBe(401);
    expect((await call({})).res.status).toBe(401);
    expect((await call({ auth: "Bearer s3cret", token: undefined })).res.status).toBe(503);
  });

  it("refuses timings for another day's audio", async () => {
    const { res, stored } = await call({
      auth: "Bearer s3cret",
      params: { date: "2026-12-01", kind: "katha" },
    });
    expect(res.status).toBe(422);
    expect(stored.size).toBe(0);
  });

  it("404s an unknown kind", async () => {
    expect(
      (await call({ auth: "Bearer s3cret", params: { date: "2026-12-02", kind: "kirtan" } })).res
        .status,
    ).toBe(404);
  });
});
