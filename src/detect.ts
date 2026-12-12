import { FilesetResolver, ObjectDetector } from "@mediapipe/tasks-vision";
import { motion } from "./vision";
let prev = new Uint8Array(0),
  generation = -1;
let ctx: OffscreenCanvasRenderingContext2D | null = null;
let detector: ObjectDetector;
self.onmessage = async ({
  data: { model, root, frame, motionOnly, epoch, threshold },
}) => {
  try {
    if (motionOnly) {
      if (!frame) {
        ctx = new OffscreenCanvas(96, 54).getContext("2d", {
          willReadFrequently: true,
        });
        if (!ctx) throw Error("Motion unavailable");
        self.postMessage({ ready: true });
        return;
      }
      const start = performance.now();
      ctx!.drawImage(frame, 0, 0, 96, 54);
      const rgba = ctx!.getImageData(0, 0, 96, 54).data;
      const next = new Uint8Array(96 * 54);
      for (let i = 0; i < next.length; i++)
        next[i] = (rgba[4 * i] + 2 * rgba[4 * i + 1] + rgba[4 * i + 2]) >> 2;
      const boxes =
        epoch === generation
          ? motion(next, prev, frame.width, frame.height, threshold)
          : [];
      generation = epoch;
      prev = next;
      self.postMessage({ boxes, ms: performance.now() - start });
    } else if (model) {
      detector = await ObjectDetector.createFromOptions(
        await FilesetResolver.forVisionTasks(root + "wasm"),
        {
          baseOptions: {
            modelAssetBuffer: new Uint8Array(model),
            delegate: "CPU",
          },
          scoreThreshold: 0.1,
          maxResults: 100,
        },
      );
      self.postMessage({ ready: true });
    } else {
      const start = performance.now();
      const boxes = detector
        .detect(frame)
        .detections.flatMap(({ categories, boundingBox: b }) =>
          b
            ? [
                {
                  label: categories[0].categoryName,
                  score: categories[0].score,
                  x: b.originX,
                  y: b.originY,
                  w: b.width,
                  h: b.height,
                },
              ]
            : [],
        );
      self.postMessage({ boxes, ms: performance.now() - start });
    }
  } catch (e) {
    self.postMessage({ error: String(e) });
  } finally {
    frame?.close();
  }
};
