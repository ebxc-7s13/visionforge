# Test and publish

Use Linux x64 and Node 24. The browser harness uses the npm-packaged Chromium executable with synthetic media in an isolated test environment. Do not use that test instance for browsing. Run

```sh
npm ci
npm audit
npm run lint
npm run typecheck
npm run test:coverage
npm run build
npm run check:size
node weights.mjs
npm run test:e2e
node mobile.mjs
npm run benchmark
```

The weights step fills /tmp or an existing MODELS directory from Google. Once present, Playwright fulfills the download locally using real, checksum-verified bytes. No network is needed for inference tests. The benchmark repeats the same test suite. See benchmark.json for raw timings, hardware and model hashes. Both detectors see identical frames at 0.05 + 0.5i seconds, 0 ≤ i < 16. The first sample is excluded from nearest-rank p50/p95. Latency covers detect and mapping, excludes capture, startup and rendering. Single run on a shared CPU. No real-road accuracy or mobile throughput estimate.

12 unit tests passed locally. Statement coverage across engine.ts and vision.ts was 97.25%. The mobile test covers a 390 pixel viewport, a model-free motion session, two simulated cameras, device selection and cleanup. The wider browser suite checks two real models, one expected demo crossing, export, offline reload and uploads. Lint warnings remain. Real Android cameras, USB hardware, iOS and road accuracy remain unverified.

## Release checks

The web workflow runs tests before deployment. The Android workflow repeats the browser tests, signs an APK and launches it on Android 15. It checks that the app reports an inference time. This smoke test does not measure detection quality or camera compatibility. See android/README.md for instructions. Each prerelease needs a fresh version and a unique package ID when using temporary signing. Never overwrite a published APK.
