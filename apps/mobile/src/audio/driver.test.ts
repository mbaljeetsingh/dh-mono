/** What the driver asks of expo-audio (a stand-in here) while a recording loads. */
import { beforeEach, expect, it, vi } from "vite-plus/test";

const calls: string[] = [];
let status: (status: object) => void;
const native = {
  isLoaded: false,
  currentTime: 0,
  duration: 3600,
  playing: false,
  addListener: (_event: string, listener: typeof status) => (status = listener),
  play: () => calls.push("play"),
  pause: () => calls.push("pause"),
  async seekTo(seconds: number) {
    calls.push(`seek ${seconds}`);
    native.currentTime = seconds;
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
/** A Katha left at 1502, asked to play; `ready` is its file reporting itself loaded. */
function carryOn() {
  const driver = createNativeAudioDriver(
    ({ position }) => positions.push(position),
    () => {},
  );
  driver.load("katha.mp3", 1502, INFO);
  driver.play();
  return driver;
}
async function ready() {
  native.isLoaded = true;
  status({ isLoaded: true, currentTime: 0, duration: 3600, playing: false });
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
