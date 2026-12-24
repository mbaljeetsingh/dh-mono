/** What the driver asks of expo-audio (a stand-in here), and when, and what it reports. */
import { beforeEach, expect, it, vi } from "vite-plus/test";

const calls: string[] = [];
let tell: (status: object) => void;
const native = {
  isLoaded: false,
  currentTime: 0,
  duration: 3600,
  playing: false,
  get currentStatus() {
    const { isLoaded, currentTime, duration, playing } = native;
    return { isLoaded, currentTime, duration, playing };
  },
  addListener: (_event: string, listener: typeof tell) => (tell = listener),
  play: () => calls.push("play"),
  pause: () => calls.push("pause"),
  replace() {},
  /** As the phone does it: some time after being asked, and with the old clock until then. */
  async seekTo(seconds: number) {
    calls.push(`seek ${seconds}`);
    await Promise.resolve();
    tell(native.currentStatus);
    native.currentTime = seconds;
    tell(native.currentStatus);
  },
  setActiveForLockScreen() {},
};
vi.doMock("expo-audio", () => ({
  createAudioPlayer: () => native,
  setAudioModeAsync: async () => {},
}));
const { createNativeAudioDriver } = await import("./driver.ts");

const flush = () => new Promise((r) => setTimeout(r, 0));
const INFO = { title: "Katha", artist: "Sri Darbar Sahib" };

let positions: number[];
const newDriver = () =>
  createNativeAudioDriver(
    ({ position }) => positions.push(position),
    () => {},
  );
/** A Katha left at 1502, asked to play; `ready` is its file reporting itself loaded. */
function carryOn() {
  const driver = newDriver();
  driver.load("katha.mp3", 1502, INFO);
  driver.play();
  return driver;
}
async function ready() {
  native.isLoaded = true;
  tell(native.currentStatus);
  await flush();
}

beforeEach(() => {
  calls.length = 0;
  positions = [];
  Object.assign(native, { isLoaded: false, currentTime: 0 });
});

it("jumps to the place before anything is heard or reported", async () => {
  carryOn();
  expect(calls).toEqual([]);
  await ready();
  expect(calls).toEqual(["seek 1502", "play"]);
  expect(positions).toEqual([1502]);
});

it("plays from the top when it is moved there while it loads", async () => {
  carryOn().seek(0);
  await ready();
  expect(calls).toEqual(["play"]);
  expect(positions).toEqual([0]);
});

it("stays quiet when it is paused while it loads", async () => {
  carryOn().pause();
  await ready();
  expect(calls).toEqual(["pause", "seek 1502"]);
});

it("plays again from the end only once it is back at the top", async () => {
  const driver = carryOn();
  await ready();
  Object.assign(native, { currentTime: 3600 });
  tell(native.currentStatus);
  calls.length = 0;
  positions = [];

  // iOS does a play sent right behind a jump first: at the end, that's no play at all.
  driver.seek(0);
  driver.play();
  expect(calls).toEqual(["seek 0"]);
  await flush();
  expect(calls).toEqual(["seek 0", "play"]);
  // And never the old place, which would be kept again after "Start over".
  expect(positions).toEqual([0]);
});

it("lands where it was last sent, with the play it was holding", async () => {
  const driver = carryOn();
  await ready();
  calls.length = 0;
  positions = [];
  driver.seek(60);
  driver.play();
  driver.seek(90);
  await flush();
  expect(calls).toEqual(["seek 60", "seek 90", "play"]);
  expect(positions).toEqual([90]);
});

it("takes no position from a late status of the last file", async () => {
  const driver = carryOn();
  await ready();
  const late = [{ ...native.currentStatus }, { ...native.currentStatus, playing: true }];
  driver.load("hukamnama.mp3", 0, INFO);
  driver.play();
  Object.assign(native, { currentTime: 0 });
  positions = [];
  // The new one loaded (from the phone) before the last one's statuses were heard.
  for (const status of late) tell(status);
  expect(positions).toEqual([0, 0]);
});
