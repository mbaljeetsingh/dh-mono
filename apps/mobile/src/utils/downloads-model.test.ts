/**
 * The downloads store against a model of the phone: SGPC's HEAD, each transfer's end and each
 * pause answered in whatever order fast-check's scheduler picks, between taps on ↓, the ring,
 * ↻, ✓ and ♥, the app going to the background and coming back, and the app being killed and
 * opened again. Whatever the order: nothing kept for a day not saved, no kept entry without its
 * file, no file left behind (a Katha is 36 MB), one transfer per recording, no ring spinning on
 * nothing, and what was paused for the background carries on when the app is back.
 */
import fc from "fast-check";
import { expect, it } from "vite-plus/test";

import {
  createDownloads,
  downloadKey,
  fileName,
  PART,
  viewOf,
  type Downloader,
  type DownloadsStore,
} from "./downloads.ts";
import type { TrackKind } from "./player-store.ts";

// Fixed seed in CI; FC_RUNS=5000 for a deep random run (fast-check prints the seed and counterexample on failure).
const deep = Number(process.env.FC_RUNS) || 0;
const fcParams = deep ? { numRuns: deep } : { seed: 1209, numRuns: 1500 };

// Two days and two kinds, so taps land on the same recording often.
const DATES = ["2026-12-05", "2026-12-06"] as const;
const KINDS = ["recitation", "katha"] as const satisfies readonly TrackKind[];
// SGPC's Last-Modified for a first upload and a second one (15 Jun 2025's file was replaced).
const LMS = ["Sat, 05 Dec 2026 03:46:09 GMT", "Sat, 19 Dec 2026 03:46:09 GMT"] as const;
const urlOf = (date: string, kind: TrackKind) => `https://hs.sgpc.net/${kind}/${date}.mp3`;

type Head = { ok: boolean; lm: 0 | 1 } | null;
interface Answers {
  /** SGPC's answers to HEAD, taken in turn. */
  heads: Head[];
  /** How each transfer ends if nothing pauses or cancels it first. */
  outcomes: ("complete" | "fail")[];
  /** Whether each pause works (pauseAsync can throw; src/audio/downloads.ts then cancels). */
  pauses: boolean[];
}

interface FakeTransfer {
  key: string;
  name: string;
  /** The app's life it belongs to: a killed app's transfers never answer. */
  life: number;
  settled: boolean;
  cancelled: boolean;
}

const keyOf = (name: string) => {
  const m = /^(\d{4}-\d{2}-\d{2})-(recitation|katha)-/.exec(name);
  if (!m) throw new Error(`not a download's name: ${name}`);
  return downloadKey(m[1]!, m[2] as TrackKind);
};

/** The phone: its downloads folder, its storage, the saved days, the one store, and the person. */
function phone(s: Pick<fc.Scheduler, "schedule">, answers: Answers) {
  const files = new Set<string>();
  const saved = new Set<string>();
  let stored: string | undefined;
  let life = 0;
  let names = 0;
  let heads = 0;
  let starts = 0;
  let pauses = 0;
  const transfers: FakeTransfer[] = [];
  const pausing: { life: number; answered: Promise<unknown> }[] = [];
  const violations: string[] = [];
  let store: DownloadsStore | null = null;
  const person = {
    /** The app is in the background (suspended, not yet woken). */
    away: false,
    /** Recordings the person last asked for (↓ or ↻) and hasn't stopped or deleted since. */
    wanted: new Set<string>(),
    /** Kept files of a day un-saved while one played: removed 500 ms later (use-downloads.ts). */
    leaving: new Set<string>(),
    /** Copies replaced by a newer upload: left for the next launch, the player may be reading. */
    replaced: new Set<string>(),
  };

  const nth = <T>(xs: T[], i: number) => xs[i % xs.length]!;
  const isLive = (t: FakeTransfer) => t.life === life && !t.settled && !t.cancelled;
  // Runs `fn` when the scheduler says, unless the app was killed in the meantime.
  const later = (label: string, fn: () => void) => {
    const mine = life;
    void s.schedule(Promise.resolve(), label).then(() => {
      if (life === mine) fn();
    });
  };

  // As src/audio/downloads.ts does with expo-file-system.
  const downloader: Downloader = {
    head(url) {
      const answer = nth(answers.heads, heads++);
      return new Promise((resolve) =>
        later(`head ${url.slice(22)} → ${JSON.stringify(answer)}`, () =>
          resolve(answer && { ok: answer.ok, lastModified: LMS[answer.lm], bytes: 1000 }),
        ),
      );
    },
    start(_url, name, _onProgress, resume) {
      const key = keyOf(name);
      // DownloadTask.fromSavable can't carry on into a part file that's gone.
      if (resume && !files.has(name + PART)) throw new Error("no part file to resume");
      const others = transfers.filter((t) => t.key === key && isLive(t)).map((t) => t.name);
      if (others.length) violations.push(`${name} started while ${others.join(", ")} still runs`);
      files.add(name + PART);
      const t: FakeTransfer = { key, name, life, settled: false, cancelled: false };
      transfers.push(t);
      let resolve!: (complete: boolean) => void;
      let reject!: (error: Error) => void;
      const done = new Promise<boolean>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      // The first answer wins, as when a cancel crosses a transfer that has just finished.
      const end = (result: boolean | Error) => {
        if (t.settled) return;
        t.settled = true;
        if (result instanceof Error) reject(result);
        else resolve(result);
      };
      const outcome = nth(answers.outcomes, starts++);
      later(`${outcome} ${name}`, () => end(outcome === "complete" || new Error("no signal")));
      return {
        done,
        pause() {
          const works = nth(answers.pauses, pauses++);
          const answered = new Promise<string | undefined>((res) =>
            later(`pause ${name} ${works ? "works" : "fails"}`, () => {
              // Finished already: pauseAsync throws, and cancelling a finished task does nothing.
              if (t.settled) return res(undefined);
              if (!works) {
                t.cancelled = true;
                end(new Error("cancelled"));
                return res(undefined);
              }
              end(false);
              res(`resume:${name}`);
            }),
          );
          pausing.push({ life, answered });
          return answered;
        },
        cancel() {
          t.cancelled = true;
          later(`cancel ${name}`, () => end(new Error("cancelled")));
        },
      };
    },
    finish(name) {
      // File.moveSync throws when the part file isn't there.
      if (!files.has(name + PART)) throw new Error(`no part file for ${name}`);
      files.delete(name + PART);
      files.add(name);
    },
    exists: (name) => files.has(name),
    remove(name) {
      // The player may be reading a kept file: it is un-kept before it's deleted.
      const kept = store && Object.values(store.getState().kept).find((k) => k.name === name);
      if (kept) violations.push(`deleted ${name} while it is the kept copy`);
      // Nor a copy just replaced by a newer upload: only the next launch's sweep deletes those.
      if (person.replaced.has(name)) violations.push(`deleted ${name}, replaced in this session`);
      files.delete(name);
      files.delete(name + PART);
    },
    list: () => [...files],
  };

  /** The app opened: a new store over what the last one left. */
  const open = () => {
    store = null;
    store = createDownloads({
      downloader,
      storage: { get: () => stored, set: (v) => (stored = v) },
      savedDates: () => new Set(saved),
      newName: (date, kind) => fileName(date, kind, String(names++)),
    });
    store.subscribe((now, before) => {
      for (const [key, k] of Object.entries(before.kept))
        if (now.kept[key] && now.kept[key].name !== k.name) person.replaced.add(k.name);
    });
  };
  open();
  return {
    files,
    saved,
    violations,
    person,
    later,
    get store() {
      return store!;
    },
    /** Killed and opened again: the old store's transfers and HEADs never answer. */
    relaunch() {
      life++;
      person.away = false;
      person.wanted.clear();
      person.leaving.clear();
      person.replaced.clear();
      open();
    },
    liveTransfers: () => transfers.filter(isLive),
    /** This life's pauses still to answer (a killed app's never will). */
    pausing: () => Promise.all(pausing.filter((x) => x.life === life).map((x) => x.answered)),
  };
}

type Phone = ReturnType<typeof phone>;

type Cmd =
  | { do: "save"; d: number }
  | { do: "unsave"; d: number; playing: boolean }
  | { do: "download"; d: number; k: number; lm: 0 | 1 | null; save: boolean }
  | { do: "stop" | "resume" | "remove" | "discard"; d: number; k: number }
  | { do: "suspend" | "wake" | "relaunch" | "away-and-back" };
/** A tap or an app event, then how many scheduled answers arrive before the next one. */
type Step = { cmd: Cmd; after: number };

const isTap = (cmd: Cmd) => !["suspend", "wake", "relaunch", "away-and-back"].includes(cmd.do);

const d = fc.nat({ max: DATES.length - 1 });
const k = fc.nat({ max: KINDS.length - 1 });
const download = fc.record({
  do: fc.constant("download" as const),
  d,
  k,
  lm: fc.constantFrom(0 as const, 1 as const, null),
  save: fc.boolean(),
});
const cmdArb: fc.Arbitrary<Cmd> = fc.oneof(
  { weight: 4, arbitrary: download },
  { weight: 1, arbitrary: fc.record({ do: fc.constant("save" as const), d }) },
  {
    weight: 1,
    arbitrary: fc.record({ do: fc.constant("unsave" as const), d, playing: fc.boolean() }),
  },
  { weight: 4, arbitrary: fc.record({ do: fc.constantFrom("stop", "resume"), d, k }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constantFrom("remove", "discard"), d, k }) },
  { weight: 3, arbitrary: fc.record({ do: fc.constantFrom("suspend", "wake", "away-and-back") }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constant("relaunch" as const) }) },
);
const stepsArb = fc.array(fc.record({ cmd: cmdArb, after: fc.nat({ max: 2 }) }), {
  minLength: 6,
  maxLength: 24,
  size: "max",
});
const answersArb: fc.Arbitrary<Answers> = fc.record({
  heads: fc.array(
    fc.oneof(
      { weight: 4, arbitrary: fc.record({ ok: fc.constant(true), lm: fc.constantFrom(0, 1) }) },
      { weight: 1, arbitrary: fc.constantFrom<Head>(null, { ok: false, lm: 0 }) },
    ),
    { minLength: 1, maxLength: 5 },
  ),
  outcomes: fc.array(fc.constantFrom("complete", "complete", "fail"), {
    minLength: 1,
    maxLength: 5,
  }),
  pauses: fc.array(fc.constantFrom(true, true, false), { minLength: 1, maxLength: 3 }),
});

/** What the app does (src/hooks/use-downloads.ts, the AppState listener in src/audio/downloads.ts). */
function act(p: Phone, cmd: Cmd) {
  const st = p.store.getState();
  const { person } = p;
  const date = "d" in cmd ? DATES[cmd.d]! : "";
  const kind = "k" in cmd ? KINDS[cmd.k]! : "katha";
  const key = downloadKey(date, kind);
  const track = (promise: Promise<unknown>) =>
    void promise.catch((e: unknown) => p.violations.push(`${cmd.do} threw ${String(e)}`));
  switch (cmd.do) {
    case "save":
      p.saved.add(date);
      break;
    case "unsave":
      p.saved.delete(date);
      for (const kind of KINDS) person.wanted.delete(downloadKey(date, kind));
      if (!cmd.playing) {
        st.removeDay(date);
        break;
      }
      // Playing from the phone: the player moves to SGPC's copy, and the files go a moment later.
      const going = Object.values(st.kept)
        .filter((k) => k.date === date)
        .map((k) => k.name);
      for (const name of going) person.leaving.add(name);
      p.later(`removeDay ${date}`, () => {
        p.store.getState().removeDay(date);
        for (const name of going) person.leaving.delete(name);
      });
      break;
    case "download":
      // ↓ on a day not saved saves it first.
      if (cmd.save) p.saved.add(date);
      // A recording part-way down shows ↻, not ↓: download() leaves it as it is.
      if (!st.unfinished[key]) person.wanted.add(key);
      track(st.download(date, kind, urlOf(date, kind), cmd.lm === null ? null : LMS[cmd.lm]));
      break;
    case "resume":
      person.wanted.add(key);
      track(st.resume(date, kind));
      break;
    case "stop":
      person.wanted.delete(key);
      track(st.stop(date, kind));
      break;
    case "remove":
    case "discard":
      person.wanted.delete(key);
      st[cmd.do](date, kind);
      break;
    case "suspend":
      person.away = true;
      track(st.suspend());
      break;
    case "wake":
      person.away = false;
      track(st.wake());
      break;
    case "away-and-back":
      // A quick look at another app: back before the pauses have answered.
      act(p, { do: "suspend" });
      act(p, { do: "wake" });
      break;
    case "relaunch":
      p.relaunch();
      break;
  }
}

/** Long enough for every continuation of an answer to run. */
const drain = async () => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
};

/** What holds at every moment. */
function always(p: Phone) {
  expect(p.violations).toEqual([]);
  for (const kept of Object.values(p.store.getState().kept)) {
    if (!p.person.leaving.has(kept.name))
      expect(p.saved, `${kept.name} kept for a day not saved`).toContain(kept.date);
    expect(p.files, `${kept.name} kept without its file`).toContain(kept.name);
  }
}

/** Files no entry names; `left` are those allowed to wait for the next launch's sweep. */
function orphans(p: Phone, left = new Set<string>()) {
  const { kept, unfinished } = p.store.getState();
  const named = new Set([
    ...Object.values(kept).map((k) => k.name),
    ...Object.values(unfinished).map((u) => u.name + PART),
  ]);
  return [...p.files].filter((f) => !named.has(f) && !left.has(f));
}

async function run(s: fc.Scheduler, steps: Step[], answers: Answers) {
  const p = phone(s, answers);
  const answer = async () => {
    await s.waitNext(1);
    await drain();
    always(p);
  };
  for (const { cmd, after } of steps) {
    if (isTap(cmd)) {
      // A native pause answers in milliseconds, before a person can tap again; the app going
      // away or coming back can still cross one. (The tap that can beat it is pinned below.)
      await s.waitFor(p.pausing());
      // Nobody taps an app in the background: it comes back first.
      if (p.person.away) act(p, { do: "wake" });
    }
    act(p, cmd);
    await drain();
    always(p);
    if (cmd.do === "relaunch") expect(orphans(p)).toEqual([]);
    for (let i = 0; i < after && s.count() > 0; i++) await answer();
  }
  while (s.count() > 0) await answer();

  // Everything has answered: no ring spins on a transfer that isn't there.
  expect(p.liveTransfers()).toEqual([]);
  const { kept, unfinished } = p.store.getState();
  expect(Object.values(unfinished).filter((u) => u.state === "loading")).toEqual([]);
  // Paused for the background and the app is back: it carried on (or finished, or failed).
  if (!p.person.away) {
    const paused = Object.entries(unfinished).filter(
      ([key, u]) => u.resume && p.person.wanted.has(key),
    );
    expect(paused.map(([key]) => key)).toEqual([]);
  }
  // Deleting frees the space now, not at the next launch: only a replaced copy waits.
  expect(orphans(p, p.person.replaced)).toEqual([]);

  // Opened again, it finds what it left, and the folder holds only that.
  const names = (ks: typeof kept) =>
    Object.fromEntries(Object.entries(ks).map(([key, k]) => [key, k.name]));
  p.relaunch();
  expect(names(p.store.getState().kept)).toEqual(names(kept));
  always(p);
  expect(orphans(p)).toEqual([]);
}

it(
  "downloads keep their rules in any order of answers and taps",
  async () => {
    await fc.assert(
      fc.asyncProperty(fc.scheduler(), stepsArb, answersArb, (s, steps, answers) =>
        run(s, steps, answers),
      ),
      fcParams,
    );
  },
  // It takes 2 to 5 seconds on GitHub's machines, and 5 is where a test is given up by default.
  deep ? 0 : 30_000,
);

/** A scheduler driven by hand, for a counterexample written out: each answer comes when called. */
function byHand() {
  const waiting: { label: string; release: () => void }[] = [];
  return {
    schedule<T>(task: Promise<T>, label?: string) {
      return new Promise<T>((resolve) =>
        waiting.push({ label: label ?? "", release: () => resolve(task) }),
      );
    },
    async answer(prefix: string) {
      const i = waiting.findIndex((w) => w.label.startsWith(prefix));
      if (i < 0)
        throw new Error(`nothing waits for ${prefix}: ${waiting.map((w) => w.label).join(", ")}`);
      waiting.splice(i, 1)[0]!.release();
      await drain();
    },
  };
}

// pause() takes the transfer out of `live` before the native pause answers, so a remove() in
// that gap has nothing to cancel, and the answer then patches whatever entry holds the key by
// then: a new download's ring shows "stopped" (with the old attempt's resume data) while its
// transfer runs, ↻ does nothing until it ends, and both transfers run at once. A person can't
// confirm the un-save and tap ↓ inside a native pause (milliseconds), so the model above waits
// for pauses before each tap; this is the order it then can't reach.
it("a pause answered after its day was un-saved and downloaded again leaves the new download alone", async () => {
  const s = byHand();
  const p = phone(s, { heads: [{ ok: true, lm: 0 }], outcomes: ["complete"], pauses: [true] });
  act(p, { do: "download", d: 0, k: 1, lm: 0, save: true });
  await drain();
  await s.answer("head");
  act(p, { do: "stop", d: 0, k: 1 }); // the ring tapped: pausing
  await drain();
  act(p, { do: "unsave", d: 0, playing: false });
  act(p, { do: "download", d: 0, k: 1, lm: 0, save: true });
  await drain();
  await s.answer("head"); // the new transfer starts
  await s.answer("pause"); // the old one's pause answers
  expect(viewOf(p.store.getState(), DATES[0], "katha").state).toBe("loading");
});
