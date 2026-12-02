/**
 * The "Darbar" frame, ported from docs/frames.html: an amber outer rule, a
 * bel (vine) band, a fine blue inner rule, rosette corners, and the lotus
 * divider. Our own drawing, never stock art.
 *
 * Builders return a plain node tree ({ tag, attrs, children }) rather than a
 * string, so the app can map the same tree onto react-native-svg components
 * later; `toSvg` turns it into markup for the share images.
 *
 * Sizes are in design units: the kit was drawn for a 270-wide card, and a
 * 1080-wide image shows it at scale 4. Corners are drawn once at a fixed
 * size; edge bands are whole vine tiles between the corners (see vineBand),
 * so they repeat along any length instead of stretching.
 */
import { palettes } from "@dh/tokens/colors";

export interface SvgNode {
  tag: string;
  attrs: Record<string, string | number>;
  children: SvgNode[];
}

const ORN = palettes.light.highlight; // amber ornament
const ORN2 = palettes.light.verse; // Khalsa blue accent
const PAGE = palettes.light.background; // share images are always light

function el(tag: string, attrs: SvgNode["attrs"], parent?: SvgNode): SvgNode {
  const node: SvgNode = { tag, attrs, children: [] };
  parent?.children.push(node);
  return node;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/* ---- motifs, drawn around (cx, cy), sized by s ---- */

function petal(g: SvgNode, cx: number, cy: number, h: number, w: number, rot: number, op = 1) {
  el(
    "path",
    {
      d: `M${r2(cx)} ${r2(cy)} C${r2(cx - w)} ${r2(cy - h * 0.35)} ${r2(cx - w * 0.8)} ${r2(cy - h * 0.8)} ${r2(cx)} ${r2(cy - h)} C${r2(cx + w * 0.8)} ${r2(cy - h * 0.8)} ${r2(cx + w)} ${r2(cy - h * 0.35)} ${r2(cx)} ${r2(cy)} Z`,
      fill: ORN,
      opacity: op,
      transform: `rotate(${rot} ${r2(cx)} ${r2(cy)})`,
    },
    g,
  );
}

export const MOTIF = {
  /** Kamal: five petals over a base arc. */
  lotus(g: SvgNode, cx: number, cy: number, s: number) {
    petal(g, cx, cy, s, s * 0.28, -62, 0.55);
    petal(g, cx, cy, s, s * 0.28, 62, 0.55);
    petal(g, cx, cy, s * 1.05, s * 0.3, -30, 0.8);
    petal(g, cx, cy, s * 1.05, s * 0.3, 30, 0.8);
    petal(g, cx, cy, s * 1.2, s * 0.32, 0, 1);
    el(
      "path",
      {
        d: `M${r2(cx - s * 0.75)} ${r2(cy + s * 0.05)} Q${r2(cx)} ${r2(cy + s * 0.45)} ${r2(cx + s * 0.75)} ${r2(cy + s * 0.05)}`,
        fill: "none",
        stroke: ORN2,
        "stroke-width": r2(Math.max(0.8, s * 0.08)),
      },
      g,
    );
    el("circle", { cx: r2(cx), cy: r2(cy - s * 0.45), r: r2(s * 0.09), fill: ORN2 }, g);
  },
  /** Eight-petal flower. */
  rosette(g: SvgNode, cx: number, cy: number, s: number) {
    for (let i = 0; i < 8; i++) {
      el(
        "ellipse",
        {
          cx: r2(cx),
          cy: r2(cy - s * 0.55),
          rx: r2(s * 0.2),
          ry: r2(s * 0.48),
          transform: `rotate(${i * 45} ${r2(cx)} ${r2(cy)})`,
          fill: ORN,
          opacity: i % 2 ? 0.55 : 0.95,
        },
        g,
      );
    }
    el("circle", { cx: r2(cx), cy: r2(cy), r: r2(s * 0.24), fill: ORN2 }, g);
  },
};

/* ---- the bel edge tile ---- */

export const BEL_TILE = { width: 22, height: 12 };

/**
 * One vine tile, 22 × 12, centred on y = 6. Drawn as plain paths (not a
 * <pattern>): a pattern anchors its tiles to the page origin, so each band
 * started at a different point of the vine and the ends were cut off against
 * the corners. react-native-svg's pattern support is also patchy.
 */
function vineTile(g: SvgNode) {
  el(
    "path",
    {
      d: "M0 6 C5.5 0.5 11 0.5 11 6 S16.5 11.5 22 6",
      fill: "none",
      stroke: ORN,
      "stroke-width": 1.1,
    },
    g,
  );
  el(
    "ellipse",
    {
      cx: 5.5,
      cy: 3.2,
      rx: 2.2,
      ry: 1.1,
      transform: "rotate(-35 5.5 3.2)",
      fill: ORN,
      opacity: 0.85,
    },
    g,
  );
  el(
    "ellipse",
    {
      cx: 16.5,
      cy: 8.8,
      rx: 2.2,
      ry: 1.1,
      transform: "rotate(-35 16.5 8.8)",
      fill: ORN,
      opacity: 0.85,
    },
    g,
  );
  el("circle", { cx: 11, cy: 6, r: 0.9, fill: ORN2 }, g);
}

/**
 * A band of whole vine tiles from `start` to `end` along one side, its centre
 * line at `centre`. The tile count is rounded so the band ends exactly at the
 * corners (each tile stretches or shrinks a few percent at most), and every
 * band starts at the same point of the vine.
 */
function vineBand(
  parent: SvgNode,
  start: number,
  end: number,
  centre: number,
  vertical: boolean,
): void {
  const length = end - start;
  const n = Math.max(1, Math.round(length / BEL_TILE.width));
  const step = length / n;
  const sx = r2(step / BEL_TILE.width);
  for (let k = 0; k < n; k++) {
    const at = r2(start + k * step);
    const transform = vertical
      ? // rotate(90) turns the tile's length along +y; +6 puts its centre line on `centre`.
        `translate(${r2(centre + BEL_TILE.height / 2)} ${at}) rotate(90) scale(${sx} 1)`
      : `translate(${at} ${r2(centre - BEL_TILE.height / 2)}) scale(${sx} 1)`;
    vineTile(el("g", { transform }, parent));
  }
}

/* ---- the frame ---- */

/** Where things sit, in design units from the edge. */
export const DARBAR = {
  /** The outer amber rule. */
  outer: 5,
  /** Width of the bel band. */
  band: 13,
  /** Side of a rosette corner square: max(band + 4, 16). */
  corner: 17,
  /** The fine blue inner rule: outer + band + 3. */
  inner: 21,
} as const;

/**
 * The Darbar frame for a w × h card (design units), as a full-size <svg>.
 * `id` names the band groups so several frames can share a page.
 */
export function darbarFrame(w: number, h: number, id = "darbar"): SvgNode {
  const { outer: o, band, corner: s, inner: i } = DARBAR;
  const svg = el("svg", {
    xmlns: "http://www.w3.org/2000/svg",
    viewBox: `0 0 ${r2(w)} ${r2(h)}`,
    "aria-hidden": "true",
  });
  el(
    "rect",
    {
      x: o,
      y: o,
      width: r2(w - 2 * o),
      height: r2(h - 2 * o),
      fill: "none",
      stroke: ORN,
      "stroke-width": 1.8,
    },
    svg,
  );

  // Bands run between the corner squares. The top and left bands are drawn
  // once; the bottom and right are their mirror images, so all four sides
  // read the same and meet the corners the same way.
  const from = o + s + 1;
  const centre = o + 1.5 + band / 2;
  const top = el("g", { "data-band": `${id}-top` }, svg);
  vineBand(top, from, w - from, centre, false);
  const left = el("g", { "data-band": `${id}-left` }, svg);
  vineBand(left, from, h - from, centre, true);
  const bottom = el(
    "g",
    { "data-band": `${id}-bottom`, transform: `translate(0 ${r2(h)}) scale(1 -1)` },
    svg,
  );
  bottom.children = top.children;
  const right = el(
    "g",
    { "data-band": `${id}-right`, transform: `translate(${r2(w)} 0) scale(-1 1)` },
    svg,
  );
  right.children = left.children;

  el(
    "rect",
    {
      x: i,
      y: i,
      width: r2(w - 2 * i),
      height: r2(h - 2 * i),
      fill: "none",
      stroke: ORN2,
      "stroke-width": 0.8,
      opacity: 0.75,
    },
    svg,
  );

  // Rosette corners: drawn once for the top-left, mirrored for the others.
  for (const [x, y, sx, sy] of [
    [0, 0, 1, 1],
    [w, 0, -1, 1],
    [0, h, 1, -1],
    [w, h, -1, -1],
  ] as const) {
    const g = el("g", { transform: `translate(${r2(x)} ${r2(y)}) scale(${sx} ${sy})` }, svg);
    el(
      "rect",
      {
        x: o - 1,
        y: o - 1,
        width: s + 2,
        height: s + 2,
        fill: PAGE,
        stroke: ORN,
        "stroke-width": 1,
      },
      g,
    );
    MOTIF.rosette(g, o + s / 2, o + s / 2, s * 0.42);
  }
  return svg;
}

/** The lotus divider: tapered rules either side of a lotus, in a W × H box. */
export function lotusDivider(W = 200, H = 18): SvgNode {
  const svg = el("svg", {
    xmlns: "http://www.w3.org/2000/svg",
    viewBox: `0 0 ${W} ${H}`,
    "aria-hidden": "true",
  });
  const g = el("g", {}, svg);
  const c = W / 2;
  const y = H * 0.62;
  const taper = (x0: number, x1: number, thick: number) =>
    el(
      "path",
      {
        d: `M${r2(x0)} ${r2(y - thick)} L${r2(x1)} ${r2(y)} L${r2(x0)} ${r2(y + thick)} Z`,
        fill: ORN,
      },
      g,
    );
  taper(c - 16, c - W * 0.46, 1.4);
  taper(c + 16, c + W * 0.46, 1.4);
  MOTIF.lotus(g, c, y, H * 0.5);
  for (const k of [-1, 1]) {
    el("circle", { cx: r2(c + k * (W * 0.46 + 4)), cy: r2(y), r: 1.6, fill: ORN2 }, g);
    el("circle", { cx: r2(c + k * 24), cy: r2(y), r: 1.4, fill: ORN2 }, g);
  }
  return svg;
}

const escAttr = (v: string | number) =>
  String(v).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Markup for a node tree. */
export function toSvg(node: SvgNode): string {
  const attrs = Object.entries(node.attrs)
    .map(([k, v]) => ` ${k}="${escAttr(v)}"`)
    .join("");
  if (!node.children.length) return `<${node.tag}${attrs}/>`;
  return `<${node.tag}${attrs}>${node.children.map(toSvg).join("")}</${node.tag}>`;
}
