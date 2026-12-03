/**
 * Auto-fit: text steps down in size until the card holds it, and is never
 * drawn past the frame.
 *
 * Measuring needs the real shaper, so the browser measures: the card page
 * runs `chooseFit` with a `fits` that applies a step and checks the box. This
 * module decides which steps to try and in what order, and is what the
 * tests exercise.
 */

/** One size to try. Sizes are CSS px on the 1080-wide card. */
export interface FitStep {
  /** Gurbani size. */
  g: number;
  /** Translation size (viakhya, English), when the step shows one. */
  t: number;
  /** Leave the translation out to make room for the Gurbani. */
  drop: boolean;
}

export interface FitRange {
  /** Largest and smallest Gurbani size, and the step between. */
  max: number;
  min: number;
  step: number;
  /** Translation size as a share of the Gurbani size, with a floor. */
  ratio: number;
  minT: number;
}

/**
 * Steps from largest to smallest. With a translation: every size with it,
 * then (if `dropMin` is given) every size without it down to `dropMin`.
 * The Gurbani always wins the space; the translation is what gives way.
 */
export function fitSteps(
  r: FitRange,
  { translation, dropMin }: { translation: boolean; dropMin?: number },
): FitStep[] {
  const sizes = (max: number, min: number) => {
    const out: number[] = [];
    for (let g = max; g >= min; g -= r.step) out.push(g);
    return out;
  };
  const t = (g: number) => Math.max(r.minT, Math.round(g * r.ratio));
  if (!translation) return sizes(r.max, r.min).map((g) => ({ g, t: 0, drop: true }));
  const withIt = sizes(r.max, r.min).map((g) => ({ g, t: t(g), drop: false }));
  if (dropMin === undefined) return withIt;
  return [...withIt, ...sizes(r.max, dropMin).map((g) => ({ g, t: 0, drop: true }))];
}

/**
 * The first step that fits, or null if none does (the renderer then fails
 * rather than ship a card with text cut off).
 *
 * Self-contained on purpose: the card page inlines it with
 * `chooseFit.toString()`, so it may not call anything outside itself.
 */
export function chooseFit<S>(steps: readonly S[], fits: (step: S) => boolean): number | null {
  for (let i = 0; i < steps.length; i++) {
    if (fits(steps[i] as S)) return i;
  }
  return null;
}
