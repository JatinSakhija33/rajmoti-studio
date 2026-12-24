/** Which single reel may load and play: an explicit tap wins while visible, else the most visible. */
export const VISIBLE = 0.6;

export function pickActive(ratios: ReadonlyMap<string, number>, tapped: string | null) {
  if (tapped && (ratios.get(tapped) ?? 0) >= VISIBLE) return tapped;
  let best: string | null = null;
  let score = VISIBLE - 0.001;
  for (const [id, ratio] of ratios) {
    if (ratio > score) {
      best = id;
      score = ratio;
    }
  }
  return best;
}
