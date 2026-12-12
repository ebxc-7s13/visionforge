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
npm run benchmark
```

The weights step fills /tmp or an existing MODELS directory from Google. Once present, Playwright fulfills the download locally using real, checksum-verified bytes. No network is needed for inference tests. The benchmark repeats the same test suite. See benchmark.json for raw timings, hardware and model hashes. Both detectors see identical frames at 0.05 + 0.5i seconds, 0 ≤ i < 16. The first sample is excluded from nearest-rank p50/p95. Latency covers detect and mapping, excludes capture, startup and rendering. Single run on a shared CPU. No real-road accuracy or mobile throughput estimate.

Nine engine tests pass. Engine-only Vitest coverage 97.54% statements, 91.34% branches. Browser checks cover one crossing per detector, download, image, phone viewport, simulated camera and offline reload. Page request inspection checks method and origin for demo traffic, not a complete network audit. No physical device, WebKit, Firefox, extended soak, external live feed, permission-denial or labeled clinical/traffic evaluation. Lint passed with warnings including hook dependencies and non-null assertions. npm audit reported zero known vulnerabilities in the local run.

## Publication

For this public repository set Settings → Pages → Build and deployment → Source → GitHub Actions if not enabled. Push main to test and deploy. A manual dispatch or the exact alpha publication commit creates the prerelease after verification independently of Pages provisioning. Check the Pages URL and test camera and offline operation before dispatch. If starting from a source archive with missing workflow permissions, copy the included workflow into .github/workflows/verify.yml then use

```sh
git add .github/workflows/verify.yml
git commit -m "Enable verification and Pages deployment"
git push origin main
gh workflow run verify.yml --ref main
gh run list --workflow verify.yml
gh release view v0.1.0-alpha.1
```

Never mark this build stable without completing the outstanding gates.
