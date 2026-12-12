import { accepts, inside, Region } from "./vision";
import match from "munkres-js";
import { Matrix, SVD } from "ml-matrix";
export type Point = [number, number];
export type Box = {
  x: number;
  y: number;
  w: number;
  h: number;
  score: number;
  label: string;
};
export const vehicles = ["car", "bus", "truck", "motorcycle", "bicycle"];
export const settings = {
  Confidence: [35, 10, 95],
  "FPS limit": [12, 1, 30],
  "Max objects": [30, 1, 100],
  "Match IoU": [20, 1, 95],
  "Min hits": [2, 1, 8],
  "Max gap ms": [650, 100, 3000],
  "Gate X %": [50, 1, 99],
  "Dead band px": [5, 0, 40],
  "Trail length": [16, 0, 80],
  "Speed window ms": [900, 300, 2500],
  "Speed cap km/h": [180, 10, 350],
  "Label size": [18, 10, 50],
  "Box thickness": [3, 1, 10],
  "Event limit": [100, 1, 500],
  "Dwell seconds": [5, 1, 90],
};
export type Settings = Record<keyof typeof settings, number>;
export const defaults = Object.fromEntries(
  Object.entries(settings).map(([k, [v]]) => [k, v]),
) as Settings;
export function parse(s: string) {
  const { version, values } = JSON.parse(s);
  if (
    version !== 1 ||
    Object.keys(values).length !== Object.keys(settings).length
  )
    throw Error("Invalid settings");
  const out = { ...defaults };
  for (const k of Object.keys(settings) as (keyof Settings)[]) {
    const [, min, max] = settings[k],
      v = values[k];
    if (!Number.isInteger(v) || v < min || v > max) throw Error(k);
    out[k] = v;
  }
  return out;
}
export function iou(a: Box, b: Box) {
  const w = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)),
    h = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return (w * h) / (a.w * a.h + b.w * b.h - w * h || 1);
}
export function calibrate(p: Point[], width: number, depth: number) {
  const invalid = () => {
    throw Error(
      "Select four well-separated corners in order and enter positive dimensions",
    );
  };
  if (
    p.length !== 4 ||
    ![width, depth].every((v) => Number.isFinite(v) && v > 0 && v <= 10000)
  )
    invalid();
  const cross = ([x, y]: Point, i: number) => {
    const [a, b] = p[i],
      [c, d] = p[(i + 1) % 4];
    return (c - a) * (y - b) - (d - b) * (x - a);
  };
  const sign = Math.sign(cross(p[2], 0));
  if (p.some((_, i) => !(sign * cross(p[(i + 2) % 4], i) > 25))) invalid();
  const cx = p.reduce((s, a) => s + a[0] / 4, 0),
    cy = p.reduce((s, a) => s + a[1] / 4, 0);
  const scale = Math.max(...p.map(([x, y]) => Math.hypot(x - cx, y - cy)));
  const A = p.flatMap(([a, b], i) => {
    const x = (a - cx) / scale,
      y = (b - cy) / scale,
      u = [-1, 1, 1, -1][i],
      v = i < 2 ? -1 : 1;
    return [
      [x, y, 1, 0, 0, 0, -x * u, -y * u],
      [0, 0, 0, x, y, 1, -x * v, -y * v],
    ];
  });
  const svd = new SVD(new Matrix(A));
  if (svd.condition > 1e4) invalid();
  const h = svd
    .solve(Matrix.columnVector([-1, -1, 1, -1, 1, 1, -1, 1]))
    .to1DArray();
  function project(q: Point): Point | null {
    if (p.some((_, i) => sign * cross(q, i) < -1e-5)) return null;
    const x = (q[0] - cx) / scale,
      y = (q[1] - cy) / scale,
      z = h[6] * x + h[7] * y + 1;
    return z > 1e-7
      ? [
          ((1 + (h[0] * x + h[1] * y + h[2]) / z) * width) / 2,
          ((1 + (h[3] * x + h[4] * y + h[5]) / z) * depth) / 2,
        ]
      : null;
  }
  const error = Math.max(
    ...p.map((q, i) => {
      const a = project(q);
      return a
        ? Math.hypot(a[0] - [0, width, width, 0][i], a[1] - (i < 2 ? 0 : depth))
        : Infinity;
    }),
  );
  if (!(error < 1e-4)) invalid();
  return { project, error, condition: svd.condition };
}
type Sample = { p: Point; t: number };
export type Track = {
  id: number;
  b: Box;
  history: Sample[];
  hits: number;
  side: number;
  counted: boolean;
  dwell: boolean;
  start: number;
  speed: number | null;
  metric: boolean;
};
export type Entry = {
  time: number;
  id: number;
  label: string;
  event: string;
  speed: number | null;
  unit: string;
};
export class Tracker {
  tracks: Track[] = [];
  seq = 0;
  last = -1;
  region = new Region();
  step(
    boxes: Box[],
    t: number,
    w: number,
    s: Settings,
    group: string,
    dir: string,
    cal?: ReturnType<typeof calibrate>,
    zone: Point[] = [],
  ) {
    const events: Entry[] = [];
    if (t <= this.last) this.tracks = [];
    this.last = t;
    this.tracks = this.tracks.filter(
      (a) => t - a.history.at(-1)!.t <= s["Max gap ms"] / 1000,
    );
    this.region.prune(new Set(this.tracks.map((a) => a.id)));
    const ds = boxes
      .filter(
        (b) =>
          b.score >= s.Confidence / 100 &&
          b.w > 0 &&
          b.h > 0 &&
          accepts(group, b.label),
      )
      .slice(0, s["Max objects"]);
    const cost = this.tracks.map((a) =>
      ds.map((b) => {
        const v = iou(a.b, b);
        return a.b.label === b.label && v >= s["Match IoU"] / 100
          ? 1 - v
          : 1000;
      }),
    );
    const pairs = new Map<number, Track>();
    if (cost.length && ds.length)
      for (const [i, j] of match(cost.map((row) => row.slice())))
        if (cost[i][j] < 1) pairs.set(j, this.tracks[i]);
    const visible: Track[] = [];
    ds.forEach((b, i) => {
      let a = pairs.get(i);
      if (!a) {
        a = {
          id: ++this.seq,
          b,
          history: [],
          start: t,
          hits: 0,
          side: 0,
          counted: false,
          dwell: false,
          speed: null,
          metric: false,
        };
        this.tracks.push(a);
      }
      a.b = b;
      a.hits++;
      const p: Point = [b.x + b.w / 2, b.y + b.h];
      a.history.push({ t, p });
      if (a.history.length > 100) a.history.shift();
      const old = a.history.find(
        (v) => t - v.t <= s["Speed window ms"] / 1000,
      )!;
      const m = vehicles.includes(b.label) && cal ? cal.project(p) : null,
        n = m && cal?.project(old.p);
      a.metric = !!(m && n);
      const [x, y] = n || old.p,
        [u, v] = n && m ? m : p;
      const speed =
        (Math.hypot(x - u, y - v) / (t - old.t)) * (a.metric ? 3.6 : 1);
      a.speed =
        t - old.t >= 0.2 && (!a.metric || speed <= s["Speed cap km/h"])
          ? Math.round(speed * 10) / 10
          : null;
      const d = p[0] - (w * s["Gate X %"]) / 100,
        side = Math.abs(d) > s["Dead band px"] ? Math.sign(d) : 0;
      if (a.hits < s["Min hits"]) {
        if (side) a.side = side;
        return;
      }
      visible.push(a);
      const record = (event: string) =>
        events.push({
          time: +t.toFixed(3),
          id: a.id,
          label: b.label,
          event,
          speed: a.speed,
          unit: a.metric ? "km/h" : "px/s",
        });
      if (zone.length === 2) {
        const event = this.region.observe(a.id, inside(p, zone));
        if (event) record(event);
      }
      if (!a.dwell && t - a.start >= s["Dwell seconds"]) {
        record("Dwell");
        a.dwell = true;
      }
      if (side && a.side && side !== a.side && !a.counted) {
        const way = side > 0 ? "Right" : "Left";
        if (dir === "Both" || dir === way) {
          record(way);
          a.counted = true;
        }
      }
      if (side) a.side = side;
    });
    return { visible, events };
  }
}
