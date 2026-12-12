# Research and architecture decision 001

I selected MediaPipe Tasks Vision 0.10.22-rc.20250304 (Apache-2.0) in a classic Vite worker. I verified both Google TFLite v1 models through the same adapter in Chromium. Using ONNX Runtime as well would add another runtime without an evaluated ONNX model. No WebGPU claim. Reference [task and model cards](https://ai.google.dev/edge/mediapipe/solutions/vision/object_detector), [web API](https://ai.google.dev/edge/mediapipe/solutions/vision/object_detector/web_js), [EfficientDet paper](https://arxiv.org/abs/1911.09070), [MobileNet V2](https://arxiv.org/abs/1801.04381).

src/models.json contains exact sizes, tensor dimensions and SHA-256 values. I could not establish redistribution terms for those exact weights, so no weights are included. Review provider terms before downloading. MediaPipe handles resizing, normalization, box decoding and suppression from model metadata. The app receives category, score and pixel boxes. The live path transfers at most one bitmap at a time, disposes it, and skips new frames while busy. Use media time for files and monotonic time for camera. The UI reports processed FPS and individual inference time.

I chose the faster SSD default on the provided fixture. The engine uses class-gated Hungarian assignment with IoU, a bounded 100-point history and timeout. It lacks motion prediction and re-identification. It estimates speed from bottom-center displacement over a rolling interval using normalized image and ground coordinates, an eight-parameter homography solved by SVD, a conditioning check and a speed cap. This is not a full Kalman or ByteTrack implementation. Neither synthetic fit nor a detection score guarantees road accuracy.

## External sources excluded

[TfL JamCams](https://api.tfl.gov.uk/Place/Type/JamCam), [511NY](https://www.511ny.org/developers/resources), [NYC DOT](https://www.nyc.gov/html/dot/html/about/datafeeds.shtml). I did not establish both permission for automated analysis and usable browser pixel access, refresh rate, authentication and rate limits for any continuous stream. No proxy or live claim. Demo uses Lkabs' CC0 image, horizontally cropped at 60 pixels per second. See attribution.

[Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits). The build enforces a 30 MB shell target. Only two fixed model keys are accepted. With both files stored, app asset payload is below 50 MB. Browser overhead, old tabs during updates, downloads and user exports are separate.
