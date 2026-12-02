/**
 * The shaping test that chose the renderer (verdict in README.md).
 *
 * The same 1080×1920 page of Ang 623 (1 Dec 2026), plus a strip of shaping
 * cases that day lacks, drawn three ways at the same size:
 *
 *   chromium         Playwright/Chromium (HarfBuzz), the reference
 *   satori-harfbuzz  Satori 0.64, which shapes with harfbuzzjs
 *   satori-opentype  Satori 0.32, the last release that shaped with opentype.js
 *
 * Then both Satori builds are run inside workerd, the Cloudflare Workers
 * runtime, to see which one can actually render there.
 *
 *   vpx scripts/shaping-test.ts
 *
 * Writes samples/shaping/*.png and prints the workerd results.
 */
import { spawn } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import { build } from "esbuild";
import { chromium } from "playwright";
import satoriHarfbuzz from "satori";
import satoriOpentype from "satori-0.32";
import { parseDay } from "@dh/core";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const out = here("../samples/shaping/");
const modules = here("../node_modules/");

const day = parseDay(
  JSON.parse(await readFile(here("../../core/fixtures/day-2026-12-01.json"), "utf8")),
);
const shabad = day.verses.map((v) => v.gurmukhi).join(" ");
const viakhya = day.verses
  .slice(1)
  .flatMap((v) => (v.translations.pa?.source === "ss" ? [v.translations.pa.text] : []))
  .join(" ");

type El = { type: string; props: { style?: Record<string, unknown>; children?: unknown } };
const div = (style: Record<string, unknown>, children: unknown): El => ({
  type: "div",
  props: { style: { display: "flex", ...style }, children },
});

const page = div(
  {
    width: 1080,
    height: 1920,
    boxSizing: "border-box",
    flexDirection: "column",
    background: "#FFFFFF",
    padding: "90px 80px",
    fontFamily: "Mukta Mahee",
    gap: 28,
  },
  [
    div(
      { fontSize: 44, fontWeight: 700, color: "#0F172A", justifyContent: "center" },
      "ਅੱਜ ਦਾ ਹੁਕਮਨਾਮਾ ਸ੍ਰੀ ਦਰਬਾਰ ਸਾਹਿਬ",
    ),
    div({ fontSize: 46, fontWeight: 700, color: "#113979", lineHeight: 1.5 }, shabad),
    div({ fontSize: 30, fontWeight: 500, color: "#0F172A", lineHeight: 1.5 }, viakhya),
    div({ fontSize: 30, fontWeight: 600, color: "#475569", justifyContent: "space-between" }, [
      div({}, "1 Dec 2026"),
      div({}, "ਅੰਗ ੬੨੩"),
    ]),
  ],
);

// Cases this day doesn't have, from elsewhere in Gurbani: sihari before a
// conjunct (ਕ੍ਰਿਪਾ), pairin ਹ and ਵ, yakash, udaat, Ik Onkar, nukta letters.
const STRESS = [
  "ੴ ਸਤਿ ਨਾਮੁ ਕਰਤਾ ਪੁਰਖੁ",
  "ਕ੍ਰਿਪਾ ਪ੍ਰਿਥਮੇ ਦ੍ਰਿਸਟਿ ਤ੍ਰਿਸਨਾ",
  "ਤਿਨ੍ਹ ਉਨ੍ਹਾ ਪੜ੍ਹਿਆ ਸ੍ਵਾਮੀ",
  "ਸਤੵ ਤਿਨੑ ਹੁਁ ਨਹੀਂ ਕਰਹੀਂ",
  "ਮੁੰਧ ਸੂੰ ਗੁੱਝਾ ਮਨੁੱਖ ਹਿਰਦੈ",
  "ਸ਼ ਖ਼ ਗ਼ ਜ਼ ਫ਼ ਲ਼ ॥੧॥ ਰਹਾਉ ਦੂਜਾ ॥",
  "॥੨॥੧੧॥ ॥੪॥੭॥੫੭॥",
];
const stress = div(
  {
    width: 1080,
    height: 1100,
    boxSizing: "border-box",
    flexDirection: "column",
    background: "#FFFFFF",
    padding: "40px 50px",
    fontFamily: "Mukta Mahee",
    fontSize: 72,
    fontWeight: 700,
    color: "#113979",
    lineHeight: 1.5,
  },
  STRESS.map((line) => div({}, line)),
);

const CASES = [
  { name: "", node: page, height: 1920 },
  { name: "stress-", node: stress, height: 1100 },
] as const;

function toHtml(node: unknown): string {
  if (node == null) return "";
  if (typeof node === "string") return node.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);
  if (Array.isArray(node)) return node.map(toHtml).join("");
  const el = node as El;
  const css = Object.entries(el.props.style ?? {})
    .map(([k, v]) => {
      const prop = k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      const val = typeof v === "number" && !["fontWeight", "lineHeight"].includes(k) ? `${v}px` : v;
      return `${prop}:${String(val)}`;
    })
    .join(";");
  return `<${el.type} style="${css}">${toHtml(el.props.children)}</${el.type}>`;
}

// The full TTFs, not fontsource's per-script WOFF subsets: Satori ignores
// unicode-range, so with subsets it drew the Latin date and the viakhya's
// commas and hyphens as tofu.
const WEIGHTS = [
  [500, "Medium"],
  [600, "SemiBold"],
  [700, "Bold"],
] as const;
const fonts = await Promise.all(
  WEIGHTS.map(async ([weight, file]) => ({
    name: "Mukta Mahee",
    weight,
    style: "normal" as const,
    data: await readFile(here(`../fonts/MuktaMahee-${file}.ttf`)),
  })),
);

await mkdir(out, { recursive: true });
await initWasm(await readFile(`${modules}@resvg/resvg-wasm/index_bg.wasm`));

// (a) Satori in Node, both builds
for (const [label, satori] of [
  ["satori-harfbuzz", satoriHarfbuzz],
  ["satori-opentype", satoriOpentype],
] as const) {
  for (const c of CASES) {
    const svg = await satori(c.node as never, { width: 1080, height: c.height, fonts });
    const png = new Resvg(svg, { fitTo: { mode: "original" } }).render().asPng();
    await writeFile(`${out}${c.name}${label}.png`, png);
  }
}

// (b) Chromium, the same trees as HTML with the same font files
const faces = fonts
  .map(
    (f) =>
      `@font-face{font-family:"Mukta Mahee";font-weight:${f.weight};src:url(data:font/ttf;base64,${f.data.toString("base64")}) format("truetype")}`,
  )
  .join("");
const browser = await chromium.launch();
for (const c of CASES) {
  const tab = await browser.newPage({ viewport: { width: 1080, height: c.height } });
  await tab.setContent(
    `<!doctype html><meta charset="utf-8"><style>${faces}*{box-sizing:border-box}body{margin:0}</style>${toHtml(c.node)}`,
  );
  await tab.evaluate(() => document.fonts.ready);
  await tab.screenshot({ path: `${out}${c.name}chromium.png` });
  await tab.close();
}
await browser.close();

// (c) Both Satori builds inside workerd, wasm imported as modules the way a
// Worker must (Workers refuse to compile wasm from bytes at runtime).
const WORKER = `
import satori, { init } from "SATORI/standalone";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import layout from "./layout.wasm";
import resvgWasm from "./resvg.wasm";
${WEIGHTS.map(([, f]) => `import ${f} from "./${f}.ttf";`).join("\n")}
const fonts = [${WEIGHTS.map(([w, f]) => `{ name: "Mukta Mahee", weight: ${w}, style: "normal", data: ${f} }`).join(", ")}];
let ready;
export default {
  async fetch(req) {
    try {
      ready ??= Promise.all([init(layout), initWasm(resvgWasm)]);
      await ready;
      const { tree, height } = await req.json();
      const svg = await satori(tree, { width: 1080, height, fonts });
      return new Response(new Resvg(svg).render().asPng());
    } catch (e) {
      return new Response(String(e?.stack ?? e), { status: 500 });
    }
  },
};`;

async function inWorkerd(
  label: string,
  satoriPackage: string,
  layoutWasm: string,
  port: number,
  prelude = "",
) {
  const satoriDir = `${modules}${satoriPackage}`;
  const dir = await mkdtemp(join(tmpdir(), "share-card-workerd-"));
  // The prelude is its own module, imported first, so it runs before Satori's
  // module body (imports are evaluated before the importing module's code).
  await writeFile(join(dir, "prelude.js"), prelude);
  await writeFile(
    join(dir, "src.js"),
    `import "./prelude.js";\n${WORKER.replace("SATORI", satoriPackage)}`,
  );
  await build({
    entryPoints: [join(dir, "src.js")],
    outfile: join(dir, "worker.js"),
    bundle: true,
    format: "esm",
    platform: "neutral",
    mainFields: ["module", "main"],
    conditions: ["worker", "browser", "import"],
    external: ["./*.wasm", "./*.ttf"],
    nodePaths: [modules],
    logLevel: "error",
  });
  await cp(`${satoriDir}/${layoutWasm}`, join(dir, "layout.wasm"));
  await cp(`${modules}@resvg/resvg-wasm/index_bg.wasm`, join(dir, "resvg.wasm"));
  for (const [, f] of WEIGHTS)
    await cp(here(`../fonts/MuktaMahee-${f}.ttf`), join(dir, `${f}.ttf`));
  await writeFile(
    join(dir, "config.capnp"),
    `using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
  services = [(name = "main", worker = .w)],
  sockets = [(name = "http", address = "127.0.0.1:${port}", http = (), service = "main")],
);
const w :Workerd.Worker = (
  modules = [
    (name = "worker.js", esModule = embed "worker.js"),
    (name = "layout.wasm", wasm = embed "layout.wasm"),
    (name = "resvg.wasm", wasm = embed "resvg.wasm"),
${WEIGHTS.map(([, f]) => `    (name = "${f}.ttf", data = embed "${f}.ttf"),`).join("\n")}
  ],
  compatibilityDate = "2026-11-01",
);`,
  );
  // The binary itself: node_modules/.bin/workerd is a Node wrapper whose child
  // outlives kill(), leaving stale workers on the port for the next run.
  const workerd = (createRequire(import.meta.url)("workerd") as { default: string }).default;
  const proc = spawn(workerd, ["serve", join(dir, "config.capnp")], {
    stdio: "ignore",
  });
  try {
    await new Promise((r) => setTimeout(r, 1500));
    for (const c of CASES) {
      const res = await fetch(`http://127.0.0.1:${port}/`, {
        method: "POST",
        body: JSON.stringify({ tree: c.node, height: c.height }),
        signal: AbortSignal.timeout(60_000),
      }).catch((e: unknown) => e as Error);
      if (res instanceof Error) {
        console.log(`workerd ${label} ${c.name || "page"}: ${res.message}`);
      } else if (!res.ok) {
        console.log(`workerd ${label} ${c.name || "page"}: HTTP ${res.status}`);
        console.log(`  ${(await res.text()).split("\n").slice(0, 2).join("\n  ")}`);
      } else {
        await writeFile(
          `${out}${c.name}${label}-workerd.png`,
          new Uint8Array(await res.arrayBuffer()),
        );
        console.log(`workerd ${label} ${c.name || "page"}: rendered`);
      }
    }
  } finally {
    proc.kill();
  }
}

await inWorkerd("satori-harfbuzz", "satori", "layout.wasm", 8791);
// harfbuzzjs's Emscripten loader reads self.location, which Workers lack.
// Given one, it gets as far as compiling its embedded wasm, which Workers
// refuse ("Wasm code generation disallowed by embedder"), and the request hangs.
await inWorkerd(
  "satori-harfbuzz-shimmed",
  "satori",
  "layout.wasm",
  8793,
  'globalThis.location ??= { href: "https://worker.local/" };\n',
);
await inWorkerd("satori-opentype", "satori-0.32", "yoga.wasm", 8792);

console.log(`wrote ${out}`);
