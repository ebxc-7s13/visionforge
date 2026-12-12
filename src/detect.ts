import { FilesetResolver, ObjectDetector } from "@mediapipe/tasks-vision";
let detector: ObjectDetector;
self.onmessage = async ({ data: { model, root, frame } }) => {
  try {
    if (model) {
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
