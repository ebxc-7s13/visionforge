import { useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  calibrate,
  Tracker,
  settings,
  defaults,
  parse,
  type Track,
  type Entry,
  type Point,
} from "./engine";
import models from "./models.json";
import { cacheName, load } from "./model";
import "./style.css";
const root = new URL("./", document.baseURI).href;
const android = location.origin === "https://appassets.androidplatform.net"
if (!android && "serviceWorker" in navigator && import.meta.env.PROD)
  navigator.serviceWorker.register("./sw.js").catch(console.error);
function save(name: string, text: string) {
  if (android) {
    (window as Window & typeof globalThis & { VisionForgeFiles: {save(name:string, data:string):void} }).VisionForgeFiles.save(name,text);
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
const unit = (a: Track) => (a.metric ? "km/h" : "px/s");
const captureCanvas = document.createElement("canvas");
function capture(v: HTMLVideoElement) {
  const c = captureCanvas;
  if (c.width !== v.videoWidth || c.height !== v.videoHeight) {
    c.width = v.videoWidth;
    c.height = v.videoHeight;
  }
  c.getContext("2d")!.drawImage(v, 0, 0);
  return createImageBitmap(c);
}
function App() {
  const video = useRef<HTMLVideoElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    pic = useRef<HTMLImageElement>(null);
  const [source, setSource] = useState("Demo"),
    [status, msg] = useState("Ready to start"),
    [running, run] = useState(false),
    [busy, working] = useState(false),
    [model, choose] = useState(0),
    [ready, setReady] = useState(false);
  const [s, set] = useState(defaults),
    [group, filter] = useState("All"),
    [dir, direction] = useState("Both"),
    [light, theme] = useState(false),
    [search, query] = useState("");
  const [rows, list] = useState<Track[]>([]),
    [events, log] = useState<Entry[]>([]),
    [count, total] = useState(0),
    [stats, show] = useState("—");
  const [points, mark] = useState<Point[]>([]),
    [picking, pick] = useState(false),
    [width, W] = useState(5),
    [depth, D] = useState(10),
    [cal, apply] = useState<ReturnType<typeof calibrate>>();
  const worker = useRef<Worker | null>(null),
    request = useRef<AbortController | null>(null),
    tracker = useRef(new Tracker()),
    epoch = useRef(0),
    fileURL = useRef(""),
    camera = useRef(0);
  const cameraOn = source.includes("camera"),
    image = source === "Image";
  function reset() {
    epoch.current++;
    tracker.current = new Tracker();
    total(0);
    log([]);
    list([]);
    show("—");
  }
  function stop() {
    run(false);
    video.current?.pause();
    epoch.current++;
    msg("Paused");
  }
  function release() {
    camera.current++;
    const v = video.current!;
    (v.srcObject as MediaStream | null)?.getTracks().forEach((t) => {
      t.stop();
    });
    v.srcObject = null;
    v.removeAttribute("src");
    v.load();
    URL.revokeObjectURL(fileURL.current);
  }
  function clearCal() {
    apply(undefined);
    mark([]);
    pick(false);
    reset();
  }
  async function change(name: string, file?: File) {
    stop();
    release();
    clearCal();
    setSource(name);
    const v = video.current!,
      token = camera.current;
    try {
      if (file) {
        fileURL.current = URL.createObjectURL(file);
        if (name === "Image") pic.current!.src = fileURL.current;
        else v.src = fileURL.current;
      } else if (name === "Demo") {
        const blob = await (
          await fetch(
            v.canPlayType("video/webm") ? "./demo.webm" : "./demo.mp4",
          )
        ).blob();
        if (camera.current !== token) return;
        fileURL.current = URL.createObjectURL(blob);
        v.src = fileURL.current;
      } else {
        msg("Waiting for permission…");
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: {
              ideal: name === "Rear camera" ? "environment" : "user",
            },
            width: { ideal: 1280 },
          },
        });
        if (camera.current !== token) {
          stream.getTracks().forEach((t) => {
            t.stop();
          });
          return;
        }
        v.srcObject = stream;
        await v.play();
      }
      msg("Source selected");
    } catch (e) {
      if (camera.current === token)
        msg("Camera unavailable. Check HTTPS and permission. " + String(e));
    }
  }
  function cancel() {
    pending.current = false;
    request.current?.abort();
    worker.current?.terminate();
    worker.current = null;
    working(false);
    setReady(false);
    stop();
    reset();
  }
  async function launch(file?: File) {
    if (!ready) {
      cancel();
      working(true);
      const ctl = new AbortController();
      request.current = ctl;
      try {
        const data = await load(
          model,
          ctl.signal,
          (x) => {
            if (!ctl.signal.aborted) msg(x);
          },
          file,
        );
        ctl.signal.throwIfAborted();
        msg("Starting CPU worker…");
        const w = new Worker(new URL("./detect.ts", import.meta.url));
        worker.current = w;
        w.onerror = (e) => {
          cancel();
          msg("Worker failed. " + e.message);
        };
        w.onmessage = ({ data }) => {
          if (data.error) {
            cancel();
            msg(data.error);
            return;
          }
          if (data.ready) {
            setReady(true);
            working(false);
            msg("Verified · CPU ready");
            start();
          }
        };
        w.postMessage({ model: data, root }, [data]);
      } catch (e) {
        if (!ctl.signal.aborted) {
          working(false);
          msg(String(e) + " • Try local model import");
        }
      }
    } else start();
  }
  async function start() {
    try {
      const v = video.current!;
      if (!image) {
        if (v.ended) {
          v.currentTime = 0;
          reset();
        }
        await v.play();
      } else reset();
      run(true);
      msg("Analyzing locally");
    } catch (e) {
      msg("Playback failed. " + String(e));
    }
  }
  useEffect(() => {
    change("Demo");
    function hide() {
      if (document.hidden) {
        stop();
        if (video.current?.srcObject) change("Demo");
      }
    }
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", hide);
  }, []);
  const cfg = useRef({ s, group, dir, cal });
  cfg.current = { s, group, dir, cal };
  const pending = useRef(false);
  useEffect(() => {
    if (!running || !ready) return;
    const w = worker.current!,
      v = video.current!;
    let raf = 0,
      alive = true,
      last = -Infinity,
      previous = -1,
      clock = performance.now(),
      n = 0,
      fps = 0;
    async function tick(now: number) {
      if (!alive) return;
      raf = requestAnimationFrame(tick);
      if (
        pending.current ||
        now - last < 1000 / cfg.current.s["FPS limit"] ||
        (!image && (v.readyState < 2 || v.seeking || v.paused))
      )
        return;
      const t = image ? 0 : cameraOn ? now / 1000 : v.currentTime;
      if (t === previous) return;
      previous = t;
      last = now;
      pending.current = true;
      const id = epoch.current;
      try {
        const frame = image
          ? await createImageBitmap(pic.current!)
          : await capture(v);
        if (!alive || id !== epoch.current) {
          frame.close();
          pending.current = false;
          return;
        }
        const fw = frame.width;
        w.onmessage = ({ data }) => {
          pending.current = false;
          if (data.error) {
            cancel();
            msg(data.error);
            return;
          }
          if (!alive || id !== epoch.current) return;
          const { s, group, dir, cal } = cfg.current;
          const out = tracker.current.step(
            data.boxes,
            t,
            fw,
            image ? { ...s, "Min hits": 1 } : s,
            group,
            dir,
            cal,
          );
          list(out.visible);
          if (out.events.length) {
            log((old) => [...out.events, ...old].slice(0, s["Event limit"]));
            total(
              (old) =>
                old + out.events.filter((e) => e.event !== "Dwell").length,
            );
          }
          n++;
          const end = performance.now();
          if (end - clock >= 1000) {
            fps = (n * 1000) / (end - clock);
            clock = end;
            n = 0;
          }
          show(
            (fps ? fps.toFixed(1) + " fps · " : "") +
              Math.round(data.ms) +
              " ms",
          );
          if (image) {
            run(false);
            msg("Image complete");
          }
        };
        w.postMessage({ frame }, [frame]);
      } catch (e) {
        pending.current = false;
        stop();
        msg(String(e));
      }
    }
    raf = requestAnimationFrame(tick);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [running, ready, source]);
  useEffect(() => {
    const c = canvas.current!,
      v = video.current!,
      p = pic.current!;
    function draw() {
      c.width = (image ? p.naturalWidth : v.videoWidth) || 960;
      c.height = (image ? p.naturalHeight : v.videoHeight) || 540;
      const g = c.getContext("2d")!,
        x = (c.width * s["Gate X %"]) / 100;
      g.strokeStyle = "#ffd576";
      g.lineWidth = 3;
      g.setLineDash([12, 9]);
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, c.height);
      g.stroke();
      g.setLineDash([]);
      g.strokeStyle = "#9abaff";
      g.beginPath();
      for (const [a, b] of points) {
        g.lineTo(a, b);
        g.fillStyle = "#a3bcff";
        g.fillRect(a - 6, b - 6, 12, 12);
      }
      if (points.length === 4) g.closePath();
      g.stroke();
      for (const a of rows) {
        const { x, y, w, h, label, score } = a.b,
          size = s["Label size"];
        g.strokeStyle = g.fillStyle = "#60ffd1";
        g.lineWidth = s["Box thickness"];
        g.strokeRect(x, y, w, h);
        if (s["Trail length"]) {
          g.beginPath();
          for (const { p } of a.history.slice(-s["Trail length"]))
            g.lineTo(...p);
          g.stroke();
        }
        const text =
          "#" +
          a.id +
          "  " +
          label +
          "  " +
          Math.round(score * 100) +
          "%" +
          (a.speed === null ? "" : "  " + a.speed + " " + unit(a));
        g.font = "bold " + size + "px sans-serif";
        const tw = g.measureText(text).width + 16,
          tx = Math.max(0, Math.min(x, c.width - tw)),
          ty = Math.max(size + 10, y);
        g.fillRect(tx, ty - size - 10, tw, size + 10);
        g.fillStyle = "#062621";
        g.fillText(text, tx + 8, ty - 6);
      }
    }
    draw();
    v.addEventListener("resize", draw);
    p.addEventListener("load", draw);
    return () => {
      v.removeEventListener("resize", draw);
      p.removeEventListener("load", draw);
    };
  }, [rows, s, points, image]);
  function options(values: string[]) {
    return values.map((v) => <option key={v}>{v}</option>);
  }
  const current = models[model];
  return (
    <main className={light ? "light" : ""}>
      <header>
        <b>
          <i>◈</i> VisionForge
        </b>
        <small>LOCAL VISION STUDIO</small>
        <button type="button" onClick={() => theme(!light)}>
          {light ? "Dark" : "Light"} mode
        </button>
      </header>
      <div className="layout">
        <section>
          <nav>
            {["Demo", "Rear camera", "Front camera"].map((k) => (
              <button
                type="button"
                key={k}
                aria-pressed={source === k}
                onClick={() => change(k)}
              >
                {k}
              </button>
            ))}
            <label className="file">
              ＋ Open file
              <input
                type="file"
                accept="image/*,video/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f)
                    change(f.type.startsWith("image") ? "Image" : "Video", f);
                  e.target.value = "";
                }}
              />
            </label>
          </nav>
          <article>
            <div className="view">
              <video
                hidden={image}
                playsInline
                muted
                ref={video}
                poster={source === "Demo" ? "./poster.jpg" : ""}
                onEnded={() => {
                  stop();
                  msg("Playback complete");
                }}
                onError={() => msg("Video unavailable or unsupported codec")}
                onSeeked={() => reset()}
              />
              <img
                hidden={!image}
                ref={pic}
                alt="Local input"
                onError={() => msg("Cannot decode image")}
              />
              <canvas
                ref={canvas}
                onClick={(e) => {
                  if (!picking || points.length >= 4) return;
                  const c = e.currentTarget,
                    r = c.getBoundingClientRect();
                  mark([
                    ...points,
                    [
                      ((e.clientX - r.left) * c.width) / r.width,
                      ((e.clientY - r.top) * c.height) / r.height,
                    ],
                  ]);
                }}
              />
              <strong>
                {source === "Demo" ? "DEMO  /  SYNTHETIC PAN" : source}
              </strong>
            </div>
            <footer>
              <button
                type="button"
                className="primary"
                onClick={() => (busy ? cancel() : running ? stop() : launch())}
              >
                {busy
                  ? "Cancel"
                  : running
                    ? "Pause"
                    : ready
                      ? "Start"
                      : "Load & start"}
              </button>
              {cameraOn && (
                <button type="button" onClick={() => change("Demo")}>
                  Close camera
                </button>
              )}
              {!cameraOn && !image && (
                <button
                  type="button"
                  onClick={() => {
                    video.current!.currentTime = 0;
                    reset();
                  }}
                >
                  Replay
                </button>
              )}
              <span role="status">{status}</span>
            </footer>
          </article>
          <div className="metrics">
            {[
              ["Visible", rows.length],
              ["Crossings", count],
              ["Inference", stats],
            ].map(([k, v]) => (
              <article key={k}>
                <small>{k}</small>
                <h2>{v}</h2>
              </article>
            ))}
          </div>
          <article>
            <h3>
              Session log{" "}
              <button
                type="button"
                disabled={!events.length}
                onClick={() =>
                  save(
                    "events.csv",
                    "seconds,id,class,event,speed,unit\n" +
                      events
                        .map((a) =>
                          Object.values(a)
                            .map((x) =>
                              String(x ?? "").replace(/^[=+@-]/, "'$&"),
                            )
                            .join(","),
                        )
                        .join("\n"),
                  )
                }
              >
                CSV ↓
              </button>
            </h3>
            {!events.length && (
              <p>Cross the dashed line or remain in view to record an event.</p>
            )}
            {events.map((a) => (
              <p key={a.id + a.event}>
                {a.time}s　 #{a.id} {a.label}　 {a.event}　 {a.speed}{" "}
                {a.speed !== null && a.unit}
              </p>
            ))}
          </article>
        </section>
        <aside>
          <article>
            <h3>Analysis</h3>
            <label>
              Detector
              <select
                disabled={busy}
                value={model}
                onChange={(e) => {
                  cancel();
                  pending.current = false;
                  choose(+e.target.value);
                }}
              >
                {models.map((m, i) => (
                  <option key={m.id} value={i}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <p>CPU · WASM　/　v1 · {(current.bytes / 1e6).toFixed(1)} MB</p>
            <p>
              First load requests weights from Google and caches them locally.
              Your frames stay on this device.
            </p>
            <details>
              <summary>Model file &amp; verification</summary>
              <p>
                Weight redistribution license unconfirmed. Review Google’s terms
                before use.
              </p>
              <a
                href={
                  "https://storage.googleapis.com/mediapipe-models/object_detector/" +
                  current.id +
                  "/float32/1/" +
                  current.id +
                  ".tflite"
                }
              >
                Download selected file
              </a>
              <p>SHA-256 {current.sha}</p>
              <input
                aria-label="Import detector"
                type="file"
                disabled={busy || ready}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) launch(f);
                  e.target.value = "";
                }}
              />
            </details>
            <label>
              Detect
              <select
                value={group}
                onChange={(e) => {
                  filter(e.target.value);
                  reset();
                }}
              >
                {options(["All", "Vehicles", "People"])}
              </select>
            </label>
            <label>
              Direction
              <select
                value={dir}
                onChange={(e) => {
                  direction(e.target.value);
                  reset();
                }}
              >
                {options(["Both", "Left", "Right"])}
              </select>
            </label>
            {(Object.keys(settings) as (keyof typeof settings)[])
              .slice(0, 2)
              .map((k) => (
                <label key={k}>
                  {k} · {s[k]}
                  {k === "Confidence" ? "%" : ""}
                  <input
                    type="range"
                    min={settings[k][1]}
                    max={settings[k][2]}
                    value={s[k]}
                    onChange={(e) => set({ ...s, [k]: +e.target.value })}
                  />
                </label>
              ))}
          </article>
          <article>
            <details>
              <summary>Advanced settings</summary>
              <input
                placeholder="Search settings"
                value={search}
                onChange={(e) => query(e.target.value)}
              />
              {(Object.keys(settings) as (keyof typeof settings)[])
                .slice(2)
                .filter((k) => k.toLowerCase().includes(search.toLowerCase()))
                .map((k) => (
                  <label key={k}>
                    {k} · {s[k]}
                    <input
                      type="range"
                      min={settings[k][1]}
                      max={settings[k][2]}
                      value={s[k]}
                      onChange={(e) => {
                        if (k === "Gate X %") reset();
                        set({ ...s, [k]: +e.target.value });
                      }}
                    />
                  </label>
                ))}
              <button
                type="button"
                onClick={() => {
                  set(defaults);
                  reset();
                }}
              >
                Reset
              </button>{" "}
              <button
                type="button"
                onClick={() =>
                  save(
                    "settings.json",
                    JSON.stringify({ version: 1, values: s }),
                  )
                }
              >
                Save JSON
              </button>
              <label>
                Import JSON
                <input
                  type="file"
                  accept=".json"
                  onChange={async (e) => {
                    try {
                      const f = e.target.files![0];
                      if (f.size > 4096) throw Error();
                      set(parse(await f.text()));
                      reset();
                    } catch {
                      msg("Invalid settings");
                    }
                  }}
                />
              </label>
            </details>
            <details>
              <summary>Calibrate speed</summary>
              {source === "Demo" || image ? (
                <p>
                  Use a fixed camera or a stationary-camera video. This demo
                  pans.
                </p>
              ) : (
                <>
                  <p>
                    Only use fixed, unzoomed footage. Select four corners of a
                    measured ground rectangle clockwise from top left. Estimates
                    only.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      clearCal();
                      pick(true);
                    }}
                  >
                    Select corners ({points.length}/4)
                  </button>
                  <label>
                    Width (m)
                    <input
                      type="number"
                      value={width}
                      onChange={(e) => W(+e.target.value)}
                    />
                  </label>
                  <label>
                    Depth (m)
                    <input
                      type="number"
                      value={depth}
                      onChange={(e) => D(+e.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={points.length !== 4}
                    onClick={() => {
                      try {
                        apply(calibrate(points, width, depth));
                        pick(false);
                        reset();
                      } catch (e) {
                        msg(String(e));
                      }
                    }}
                  >
                    Confirm fixed view
                  </button>
                  <button type="button" onClick={clearCal}>
                    Clear
                  </button>
                  {cal && (
                    <p>
                      Active · condition {cal.condition.toFixed(1)} · fit
                      residual {cal.error.toFixed(5)} m. Outside area uses px/s.
                    </p>
                  )}
                </>
              )}
            </details>
            <details>
              <summary>Privacy &amp; local data</summary>
              <p>
                No recording. Session events stay in memory. Clear downloaded
                weights and session below. The offline shell remains.
              </p>
              <button
                type="button"
                onClick={async () => {
                  cancel();
                  pending.current = false;
                  change("Demo");
                  await caches.delete(cacheName);
                  msg("Model cache cleared");
                }}
              >
                Clear models &amp; session
              </button>
            </details>
          </article>
          <article>
            <h3>Active tracks</h3>
            {!rows.length && <p>No confirmed tracks</p>}
            {rows.map((a) => (
              <p key={a.id}>
                #{a.id}　{a.b.label}　{a.speed ?? "—"} {unit(a)}
              </p>
            ))}
          </article>
        </aside>
      </div>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
