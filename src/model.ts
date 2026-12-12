import models from "./models.json";
export const cacheName = "visionforge-model-v1";
export async function load(
  index: number,
  signal: AbortSignal,
  status: (s: string) => void,
  file?: File,
) {
  const { id, bytes, sha } = models[index],
    url =
      "https://storage.googleapis.com/mediapipe-models/object_detector/" +
      id +
      "/float32/1/" +
      id +
      ".tflite";
  if (file && file.size !== bytes) throw Error("Incorrect file size");
  const cache = await caches.open(cacheName);
  const cached = await cache.match(url);
  let data: ArrayBuffer;
  if (file) data = await file.arrayBuffer();
  else if (cached) data = await cached.arrayBuffer();
  else {
    const info = await navigator.storage?.estimate();
    if (info?.quota && info.quota - (info.usage || 0) < bytes * 2)
      throw Error("Insufficient storage");
    status("Connecting to Google…");
    const r = await fetch(url, {
      signal,
      credentials: "omit",
      cache: "no-store",
    });
    if (!r.ok || !r.body)
      throw Error("Download failed. Import the model file instead.");
    const reader = r.body.getReader(),
      buf = new Uint8Array(bytes);
    let n = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (n + value.length > bytes) {
        await reader.cancel();
        throw Error("Oversized model");
      }
      buf.set(value, n);
      n += value.length;
      status("Downloading " + Math.round((100 * n) / bytes) + "%");
    }
    if (n !== bytes) throw Error("Incomplete model");
    data = buf.buffer;
  }
  signal.throwIfAborted();
  const digest = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", data)),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
  if (digest !== sha) {
    await cache.delete(url);
    throw Error("Checksum failed. Select the correct model and retry.");
  }
  if (!cached) await cache.put(url, new Response(data.slice(0)));
  return data;
}
