import { describe, expect, it, vi } from "vite-plus/test";

import type { SendMessage } from "./alerts.ts";
import {
  type DeviceStore,
  EXPO_RECEIPTS,
  EXPO_SEND,
  handlePush,
  type PushDeps,
  RECEIPT_DELAY_SEC,
} from "./push.ts";

const DATE = "2026-12-02";
const token = (id: number) => `ExponentPushToken[device-${id}]`;

/** Devices 1..n, none told until claimed. */
function memoryDevices(n: number) {
  const alive = new Set(Array.from({ length: n }, (_, i) => i + 1));
  const sent = new Set<number>();
  const store: DeviceStore = {
    // Like D1's: a select, then a conditional update, with a gap between them where another
    // batch can run.
    claim: async (ids) => {
      const seen = ids.filter((id) => alive.has(id) && !sent.has(id));
      await new Promise((r) => setTimeout(r, 0));
      const taken = seen.filter((id) => !sent.has(id));
      taken.forEach((id) => sent.add(id));
      return taken.map((id) => ({ id, token: token(id), before: null }));
    },
    release: async (claimed) => claimed.forEach((c) => sent.delete(c.id)),
    remove: async (ids) => ids.forEach((id) => alive.delete(id)),
  };
  return { store, alive, sent };
}

/** A stand-in for exp.host: never the real service. */
function fakeExpo(answer: (url: string, body: any) => Response) {
  return vi.fn(async (url: string | URL | Request, init?: RequestInit) =>
    answer(url instanceof Request ? url.url : url.toString(), JSON.parse(init?.body as string)),
  ) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

function deps(
  over: Partial<PushDeps> & Pick<PushDeps, "devices">,
): PushDeps & { queued: [unknown, number][] } {
  const queued: [unknown, number][] = [];
  return {
    fetch: fakeExpo(() => {
      throw new Error("no fetch expected");
    }),
    enqueue: async (m, d) => {
      queued.push([m, d]);
    },
    dryRun: false,
    log: () => {},
    queued,
    ...over,
  };
}

const message = (deviceIds: number[]): SendMessage => ({
  type: "send",
  alert: "hukamnama",
  date: DATE,
  title: "Sri Darbar Sahib Hukamnama",
  body: "ਸੰਤਹੁ ਰਾਮਦਾਸ ਸਰੋਵਰੁ ਨੀਕਾ ॥",
  deviceIds,
});

describe("send", () => {
  it("sends one request for the batch, drops dead tokens and queues the receipts check", async () => {
    const { store, alive } = memoryDevices(3);
    const fetch = fakeExpo((url, body) => {
      expect(url).toBe(EXPO_SEND);
      expect(body).toHaveLength(3);
      expect(body[0]).toMatchObject({
        to: token(1),
        title: "Sri Darbar Sahib Hukamnama",
        data: { url: `/${DATE}` },
      });
      return Response.json({
        data: [
          { status: "ok", id: "t1" },
          { status: "error", message: "gone", details: { error: "DeviceNotRegistered" } },
          { status: "ok", id: "t3" },
        ],
      });
    });
    const d = deps({ fetch, devices: store });

    expect(await handlePush(message([1, 2, 3]), d)).toEqual({ ack: true });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect([...alive]).toEqual([1, 3]);
    expect(d.queued).toEqual([
      [
        {
          type: "receipts",
          tickets: [
            { id: "t1", deviceId: 1 },
            { id: "t3", deviceId: 3 },
          ],
        },
        RECEIPT_DELAY_SEC,
      ],
    ]);
  });

  it("leaves a device whose ticket is an error marked told, so it isn't sent this day tomorrow", async () => {
    const { store, sent } = memoryDevices(1);
    const fetch = fakeExpo(() =>
      Response.json({ data: [{ status: "error", message: "MessageRateExceeded" }] }),
    );
    expect(await handlePush(message([1]), deps({ fetch, devices: store }))).toEqual({ ack: true });
    expect(await handlePush(message([1]), deps({ devices: store }))).toEqual({ ack: true });
    expect([...sent]).toEqual([1]);
  });

  it("takes a device once when two batches for it run at once", async () => {
    const { store } = memoryDevices(2);
    const answer = () =>
      Response.json({
        data: [
          { status: "ok", id: "t1" },
          { status: "ok", id: "t2" },
        ],
      });
    const fetch = fakeExpo(answer);
    await Promise.all([
      handlePush(message([1, 2]), deps({ fetch, devices: store })),
      handlePush(message([1, 2]), deps({ fetch, devices: store })),
    ]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("hands the devices back when Expo can't be reached, so the queue's retry sends", async () => {
    const { store, sent } = memoryDevices(1);
    const fetch = fakeExpo(() => {
      throw new TypeError("network");
    });
    await expect(handlePush(message([1]), deps({ fetch, devices: store }))).rejects.toThrow(
      "network",
    );
    expect(sent.size).toBe(0);
  });

  it("retries only the devices Expo asked to try again, and keeps them on the last try", async () => {
    const answer = () =>
      Response.json({
        data: [
          { status: "ok", id: "t1" },
          { status: "error", message: "slow", details: { error: "MessageRateExceeded" } },
          { status: "error", message: "too big", details: { error: "MessageTooBig" } },
        ],
      });
    const { store, sent } = memoryDevices(3);
    const fetch = fakeExpo(answer);
    expect(await handlePush(message([1, 2, 3]), deps({ fetch, devices: store }))).toEqual({
      retryAfterSec: 60,
    });
    expect([...sent].sort((a, b) => a - b)).toEqual([1, 3]);

    const last = memoryDevices(3);
    const d = deps({ fetch: fakeExpo(answer), devices: last.store, finalAttempt: true });
    expect(await handlePush(message([1, 2, 3]), d)).toEqual({ ack: true });
    expect([...last.sent].sort((a, b) => a - b)).toEqual([1, 2, 3]);
  });

  it("keeps devices marked when Expo is busy on the queue's last try", async () => {
    const { store, sent } = memoryDevices(1);
    const fetch = fakeExpo(() => new Response("", { status: 503 }));
    await handlePush(message([1]), deps({ fetch, devices: store, finalAttempt: true }));
    expect([...sent]).toEqual([1]);
  });

  it("keeps devices marked when something fails after Expo took the request", async () => {
    const { store, sent } = memoryDevices(1);
    const fetch = fakeExpo(() => Response.json({ data: [{ status: "ok", id: "t1" }] }));
    const d = deps({ fetch, devices: store });
    d.enqueue = async () => {
      throw new Error("queue down");
    };
    await expect(handlePush(message([1]), d)).rejects.toThrow("queue down");
    expect([...sent]).toEqual([1]);
  });

  it("skips devices that already had this day, and sends nothing when none are left", async () => {
    const { store, sent } = memoryDevices(2);
    sent.add(1);
    sent.add(2);
    const d = deps({ devices: store });
    expect(await handlePush(message([1, 2]), d)).toEqual({ ack: true });
    expect(d.fetch).not.toHaveBeenCalled();
  });

  it("retries on Expo's rate limit, honouring Retry-After, and marks nothing sent", async () => {
    const { store, sent } = memoryDevices(1);
    const fetch = fakeExpo(
      () => new Response("slow down", { status: 429, headers: { "retry-after": "30" } }),
    );
    expect(await handlePush(message([1]), deps({ fetch, devices: store }))).toEqual({
      retryAfterSec: 30,
    });
    expect(sent.size).toBe(0);
  });

  it("in dry run, logs and marks sent without calling Expo", async () => {
    const { store, sent } = memoryDevices(2);
    const log = vi.fn();
    const d = deps({ devices: store, dryRun: true, log });
    expect(await handlePush(message([1, 2]), d)).toEqual({ ack: true });
    expect(d.fetch).not.toHaveBeenCalled();
    expect([...sent]).toEqual([1, 2]);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("dry run"));
  });

  it("sends the access token when one is set", async () => {
    const { store } = memoryDevices(1);
    const fetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer secret");
      return Response.json({ data: [{ status: "ok", id: "t1" }] });
    }) as unknown as typeof globalThis.fetch;
    await handlePush(message([1]), deps({ fetch, devices: store, accessToken: "secret" }));
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("receipts", () => {
  it("drops devices whose receipt says DeviceNotRegistered", async () => {
    const { store, alive } = memoryDevices(3);
    const fetch = fakeExpo((url, body) => {
      expect(url).toBe(EXPO_RECEIPTS);
      expect(body).toEqual({ ids: ["t1", "t2", "t3"] });
      return Response.json({
        data: {
          t1: { status: "ok" },
          t2: { status: "error", message: "gone", details: { error: "DeviceNotRegistered" } },
          // t3 not ready yet: left alone.
        },
      });
    });
    const tickets = [1, 2, 3].map((n) => ({ id: `t${n}`, deviceId: n }));
    expect(
      await handlePush({ type: "receipts", tickets }, deps({ fetch, devices: store })),
    ).toEqual({ ack: true });
    expect([...alive]).toEqual([1, 3]);
  });

  it("retries when Expo is down", async () => {
    const { store } = memoryDevices(1);
    const fetch = fakeExpo(() => new Response("", { status: 503 }));
    expect(
      await handlePush(
        { type: "receipts", tickets: [{ id: "t1", deviceId: 1 }] },
        deps({ fetch, devices: store }),
      ),
    ).toEqual({ retryAfterSec: 60 });
  });
});
