import type { Box, Point } from "./engine";
export const groups: Record<string, string[]> = {
  People: ["person"],
  Vehicles: ["car", "truck", "bus", "motorcycle", "bicycle"],
  Animals: [
    "dog",
    "cat",
    "bird",
    "horse",
    "sheep",
    "cow",
    "elephant",
    "bear",
    "zebra",
    "giraffe",
  ],
  Electronics: ["tv", "laptop", "cell phone", "keyboard", "mouse", "remote"],
  Bags: ["backpack", "handbag", "suitcase"],
  Motion: ["motion"],
};
export function accepts(group: string, label: string) {
  return group === "All" || !!groups[group]?.includes(label);
}
export function inside(p: Point, zone: Point[]) {
  if (zone.length !== 2) return false;
  const [[x, y], [a, b]] = zone;
  return (p[0] - x) * (p[0] - a) <= 0 && (p[1] - y) * (p[1] - b) <= 0;
}
export class Region {
  private previous = new Map<number, boolean>();
  observe(id: number, value: boolean) {
    const prior = this.previous.get(id);
    this.previous.set(id, value);
    return prior === undefined || prior === value
      ? null
      : value
        ? "Enter"
        : "Exit";
  }
  prune(ids: Set<number>) {
    for (const id of this.previous.keys())
      if (!ids.has(id)) this.previous.delete(id);
  }
}
// A 96 x 54 luminance grid limits work independently of camera resolution.
export function motion(
  current: Uint8Array,
  previous: Uint8Array,
  width: number,
  height: number,
  threshold: number,
): Box[] {
  const n = 96 * 54,
    active = new Uint8Array(n);
  if (current.length !== n || previous.length !== n) return [];
  let shift = 0;
  for (let i = 0; i < n; i++) shift += current[i] - previous[i];
  shift /= n;
  for (let i = 0; i < n; i++)
    active[i] = Number(Math.abs(current[i] - previous[i] - shift) >= threshold);
  const result: Box[] = [];
  for (let i = 0; i < n; i++) {
    if (!active[i]) continue;
    const q = [i];
    active[i] = 0;
    let l = 96,
      r = 0,
      t = 54,
      b = 0;
    for (let k = 0; k < q.length; k++) {
      const index = q[k],
        x = index % 96,
        y = Math.floor(index / 96);
      l = Math.min(l, x);
      r = Math.max(r, x);
      t = Math.min(t, y);
      b = Math.max(b, y);
      for (const j of [
        x > 0 ? index - 1 : -1,
        x < 95 ? index + 1 : -1,
        index - 96,
        index + 96,
      ])
        if (active[j]) {
          active[j] = 0;
          q.push(j);
        }
    }
    if (q.length >= 14)
      result.push({
        label: "motion",
        score: 1,
        x: (l * width) / 96,
        y: (t * height) / 54,
        w: ((r - l + 1) * width) / 96,
        h: ((b - t + 1) * height) / 54,
      });
  }
  return result.sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 30);
}
