import { it, expect } from "vitest";
import { calibrate, defaults, Tracker, parse, iou, type Point } from "./engine";
const box = (x: number, label = "car") => ({
  label,
  x: x - 20,
  y: 20,
  w: 40,
  h: 20,
  score: 0.9,
});
const p: Point[] = [
  [0, 0],
  [100, 0],
  [100, 100],
  [0, 100],
];
const cal = calibrate(p, 10, 10);
it("maps a perspective trapezoid", () => {
  const c = calibrate(
    [
      [20, 0],
      [80, 0],
      [100, 100],
      [0, 100],
    ],
    8,
    10,
  );
  expect(c.project([50, 37.5])![1]).toBeCloseTo(5);
  expect(c.project([1, 2])).toBeNull();
});
it("rejects degenerate and crossed quads", () => {
  for (const a of [[], [p[0], p[0], p[1], p[2]], [p[1], p[0], p[2], p[3]]])
    expect(() => calibrate(a, 1, 1)).toThrow();
  expect(() => calibrate(p, -1, 1)).toThrow();
});
it("checks settings and bounds", () => {
  expect(parse(JSON.stringify({ version: 1, values: defaults }))).toEqual(
    defaults,
  );
  for (const obj of [
    {},
    { version: 1, values: {} },
    { version: 1, values: { ...defaults, Confidence: 101 } },
  ])
    expect(() => parse(JSON.stringify(obj))).toThrow();
});
it("handles empty, overlap and separation", () => {
  expect(iou(box(10), box(10))).toBe(1);
  expect(iou(box(10), box(50))).toBe(0);
  expect(
    new Tracker().step([], 0, 100, defaults, "All", "Both").visible,
  ).toEqual([]);
});
it("deduplicates with hysteresis and variable intervals", () => {
  const tr = new Tracker();
  const events = [0, 0.23, 0.4, 0.61, 0.84, 1, 1.2, 1.4].flatMap(
    (t, i) =>
      tr.step(
        [box([30, 41, 50, 53, 60, 57, 46, 40][i])],
        t,
        100,
        defaults,
        "Vehicles",
        "Both",
        cal,
      ).events,
  );
  expect(events).toHaveLength(1);
  expect(events[0].event).toBe("Right");
});
it("estimates 36 km/h across dropped frames", () => {
  const tr = new Tracker();
  for (const t of [0, 0.1, 0.25, 0.46])
    tr.step([box(10 + t * 100)], t, 100, defaults, "All", "Both", cal);
  expect(tr.tracks[0].speed).toBe(36);
});
it("rejects outliers and resets after gaps and seek", () => {
  const tr = new Tracker();
  const go = (x: number, t: number) =>
    tr.step(
      [box(x)],
      t,
      100,
      { ...defaults, "Speed cap km/h": 10 },
      "All",
      "Left",
      cal,
    );
  go(40, 0);
  expect(go(60, 0.3).visible[0].speed).toBeNull();
  expect(go(60, 3).visible).toHaveLength(0);
  expect(go(60, 0).visible).toHaveLength(0);
});
it("associates by geometry across reorder and logs dwell once", () => {
  const tr = new Tracker();
  for (let i = 0; i <= 12; i++) {
    const { events, visible } = tr.step(
      i % 2 ? [box(90), box(10)] : [box(10), box(90)],
      i / 2,
      100,
      defaults,
      "All",
      "Both",
    );
    expect(events.length).toBe(i === 10 ? 2 : 0);
    if (i) expect(visible[0].id).toBe(i % 2 ? 2 : 1);
  }
});
it("filters classes, scores and directions", () => {
  const tr = new Tracker();
  for (const x of [40, 60])
    expect(
      tr.step(
        [box(x, "person"), box(x), { ...box(10, "person"), score: 0.1 }],
        x / 100,
        100,
        defaults,
        "People",
        "Left",
      ).events,
    ).toHaveLength(0);
  expect(tr.tracks).toHaveLength(1);
});

import { accepts, inside, motion, Region } from "./vision";
it("distinguishes categories and rejects unknown groups", () => {
  expect(accepts("Animals", "dog")).toBe(true);
  expect(accepts("Electronics", "cell phone")).toBe(true);
  expect(accepts("Bags", "backpack")).toBe(true);
  expect(accepts("Vehicles", "dog")).toBe(false);
  expect(accepts("unknown", "car")).toBe(false);
});
it("counts entry and exit in reversed corners without spawning false entry", () => {
  const tr = new Tracker();
  const zone: Point[] = [
    [55, 60],
    [30, 10],
  ];
  const events = [10, 20, 35, 42, 60, 65].flatMap(
    (x, i) =>
      tr.step([box(x)], i * 0.2, 100, defaults, "All", "Both", undefined, zone)
        .events,
  );
  expect(events.map((e) => e.event)).toEqual(["Enter", "Exit", "Right"]);
  expect(inside([35, 12], zone)).toBe(true);
  const r = new Region();
  expect(r.observe(2, true)).toBeNull();
  r.prune(new Set());
  expect(r.observe(2, false)).toBeNull();
});
it("detects connected changes, suppresses camera-wide brightness and speckle", () => {
  const base = new Uint8Array(96 * 54),
    now = new Uint8Array(base.length).fill(60);
  now[0] = 100;
  expect(motion(now, base, 960, 540, 20)).toEqual([]);
  for (let y = 5; y < 10; y++) now.fill(180, y * 96 + 10, y * 96 + 15);
  expect(motion(now, base, 960, 540, 20)).toEqual([
    { x: 100, y: 50, w: 50, h: 50, score: 1, label: "motion" },
  ]);
  expect(motion(now, new Uint8Array(0), 960, 540, 20)).toEqual([]);
});
