# Camera setup and compatibility

First try **Demo**. For live capture use HTTPS, localhost or the Android APK. Grant camera permission only after choosing an input. Your camera list stays on the device.

| Source | How to use it | Validation |
|---|---|---|
| Laptop and phone cameras | Choose Front camera or Rear camera. These request a preference. Check the actual lens in the preview. | Simulated webcam in Chromium |
| USB webcams and HDMI-to-USB capture cards | Connect first. Choose USB / webcam, allow permission, then choose the label under Camera device. | Two simulated inputs with exact device selection |
| Virtual camera | Start the virtual camera application on your computer, then choose its video input if visible. | Hardware and OS dependent |
| Android USB OTG | Requires USB host support, suitable power and an external camera exposed by Android and WebView. The APK has no direct USB driver. | Physical test pending |
| ESP32-S3 CAM over Wi-Fi, RTSP, ONVIF, MJPEG URL and public traffic feeds | No direct connection. You can open a supported recording, or select a virtual camera provided by software you control. | Direct feeds unsupported |

**USB / webcam opens the system default first.** You may see a built-in camera until you choose the external device. Select Refresh after plugging in a new input. Switching sources resets the session, including zones, calibration and logs. Save CSV first. Pause stops processing. Close camera releases hardware.

If the list is empty, check browser camera permission, close other software using the camera, reconnect it, then use Refresh. If your browser cannot see a camera, VisionForge cannot select it. On Android, try the web app in Chrome and compare it with WebView. Report results via the camera compatibility issue template.

## Motion and areas

Choose Motion for frame differences without downloading weights. Use a stationary camera and a stable scene. A low threshold is more sensitive. The worker downsamples to 96 × 54, subtracts a global brightness shift, and groups adjacent changes of at least 14 grid cells. Slow or tiny objects may disappear. Shadows, camera movement and flicker can generate false events. A motion box describes a changed region, not an identified person.

Select Draw zone and tap two opposite corners. The inside count uses each visible track's bottom center. An existing track changing sides generates Enter or Exit. Tracks first seen inside count toward occupancy without generating a false entry. A lost track does not imply an exit. The dashed crossing line and full-frame dwell timer remain independent. Changing the monitored area starts fresh counters. Use a fixed orientation and redraw after rotating the camera.
