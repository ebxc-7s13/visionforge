# VisionForge · 0.2.0-alpha.1

[Open the app](https://ebxc-7s13.github.io/visionforge/) · [Download Android APK](https://github.com/ebxc-7s13/visionforge/releases/download/v0.2.0-alpha.1/VisionForge-0.2.0-alpha.1.apk) · [Release files](https://github.com/ebxc-7s13/visionforge/releases/tag/v0.2.0-alpha.1) · [Camera guide](docs/cameras.md)

![Web checks](https://github.com/ebxc-7s13/visionforge/actions/workflows/verify.yml/badge.svg)
![Android checks](https://github.com/ebxc-7s13/visionforge/actions/workflows/android.yml/badge.svg)

Use a camera or a recording to detect objects, count crossings and export activity. Your frames stay local. You can run Motion without downloading AI weights.

![Chromium demo showing live tracking controls](docs/studio.jpg)

## Try the new features

- **USB / webcam** opens your default camera. Allow access and choose an available webcam or capture input. [Check compatibility](docs/cameras.md).
- **Motion** highlights changed areas on a fixed camera. Adjust the threshold to reduce noise.
- **Draw zone** takes two taps. See occupancy, entry and exit events alongside your crossing count.
- **Animals, Electronics and Bags** filter the same detectors as All, Vehicles and People.
- **Android** installs alongside the earlier alpha. Follow the [installation guide](android/README.md). On iPhone use the web app in Safari.

<details><summary>Mobile motion view</summary>

![Motion detection on a simulated phone viewport](docs/motion.jpg)

</details>

## Run locally

Use Node 24. From the repository root run

```sh
npm ci
npm run build
npm run preview
```

Open the localhost link in a current Chromium browser. For a phone, serve dist over HTTPS. Opening index.html from disk or using an insecure LAN address will break browser capabilities. Use your browser's install option where available.

1. Select Demo and Load & start. You request a SHA-256 checked model from Google once. For manual download open Model file & verification and import the selected file. The app needs WebAssembly, worker graphics support, Cache Storage and WebGL2 even for the CPU delegate.
2. Expect a leftward crossing about three seconds in. This is a pan over a still photo, not traffic footage. Both models called the sedan a truck. Use Vehicles for counting. A detection can disappear or get a new ID after occlusion.
3. Choose a camera or local image/video. Allow video permission if prompted. Pause stops analysis. Close camera releases the stream. Switching inputs clears events. Export CSV before changing sources or resetting. Replay resets the timeline. Save JSON exports only the 15 numeric controls. You can also select detector, class group, direction and theme.
4. For speed, use a stationary video, pause, open Calibrate speed, select corners and click top left, top right, bottom right, bottom left of a known ground rectangle. Enter its actual width and depth in metres, confirm and start. Clear and recalibrate after any camera movement. Reprojection residual at four fitted points does not validate real accuracy. Only vehicle contacts inside the region with enough history qualify. Check the displayed units.

## Scope

| Available in alpha | Limits |
|---|---|
| Camera facing preference, image/video files, MP4/WebM demo | Browser codec and device dependent |
| SSD MobileNet V2 and EfficientDet Lite0 | CPU, on-demand weights, local inference |
| Track IDs, trails, directional gate, dwell, CSV | Vertical gate, one rectangular zone, full-frame dwell |
| Four-point planar speed | Experimental. No automatic camera motion detection |
| Offline shell and model cache | Requires successful first load. Browser may evict data |

Read [testing](docs/testing.md), [research](docs/research.md), [privacy](SECURITY.md) and [progress](CHANGELOG.md). See [Actions](https://github.com/ebxc-7s13/visionforge/actions) for deployment status.  Original code under Apache-2.0. See THIRD_PARTY_NOTICES.md.
