/**
 * Split photos into columns, always filling the shortest. Greedy and order-based,
 * so appending a new page never moves photos that are already on screen.
 */
export function distribute<T extends { width?: number | null; height?: number | null }>(items: T[], columns: number) {
  const out = Array.from({ length: columns }, () => [] as { item: T; index: number }[]);
  const heights = new Array<number>(columns).fill(0);
  items.forEach((item, index) => {
    const col = heights.indexOf(Math.min(...heights));
    out[col]!.push({ item, index });
    heights[col]! += item.width && item.height ? item.height / item.width : 2 / 3;
  });
  return out;
}
