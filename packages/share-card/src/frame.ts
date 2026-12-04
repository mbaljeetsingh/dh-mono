/**
 * The "Darbar" frame: a thin amber rule with a small rosette in each corner, and the lotus
 * divider. Our own drawing, never stock art. Thin because the Gurbani needs the room: the vine
 * band it replaced (Dec 2026) took a fifth of the width.
 *
 * Builders return a plain node tree ({ tag, attrs, children }) rather than a
 * string, so the app can map the same tree onto react-native-svg components
 * later; `toSvg` turns it into markup for the share images.
 *
 * Sizes are in design units: the kit was drawn for a 270-wide card, and a
 * 1080-wide image shows it at scale 4.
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

/* ---- the frame ---- */

/** Where things sit, in design units. */
export const DARBAR = {
  /** The rule, from the edge. */
  outer: 5,
  /** Radius of a corner rosette, centred on the rule's corner. */
  corner: 4.25,
} as const;

/** The Darbar frame for a w × h card (design units), as a full-size <svg>. */
export function darbarFrame(w: number, h: number): SvgNode {
  const { outer: o, corner: r } = DARBAR;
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
      "stroke-width": 1,
    },
    svg,
  );
  for (const x of [o, w - o]) {
    for (const y of [o, h - o]) {
      // The rule stops short of the rosette.
      el("circle", { cx: r2(x), cy: r2(y), r: r + 0.25, fill: PAGE }, svg);
      MOTIF.rosette(svg, x, y, r);
    }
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
