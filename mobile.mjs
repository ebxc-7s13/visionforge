import { chromium } from "@playwright/test";
import chrome from "@sparticuz/chromium";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4291, strictPort: true },
});
const b = await chromium.launch({
  executablePath: await chrome.executablePath(),
  args: [
    "--no-sandbox",
    "--use-fake-device-for-media-stream=device-count=2",
    "--use-fake-ui-for-media-stream",
  ],
});
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  let remote = 0;
  p.on("request", (r) => {
    if (r.url().includes("googleapis")) remote++;
  });
  p.on("pageerror", console.error);
  await p.goto("http://127.0.0.1:4291/");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("Motion");
  await click("＋ Draw zone");
  const c = p.locator("canvas");
  await c.click({ position: { x: 70, y: 50 } });
  await c.click({ position: { x: 270, y: 170 } });
  await click("Start");
  await p.waitForFunction(
    () => Number(document.querySelector("h2").innerText) > 0,
  );
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.screenshot({ path: "docs/motion.png", fullPage: true });
  assert.equal(remote, 0);
  await click("Clear zone");
  await click("USB / webcam");
  const picker = p.getByLabel("Camera device");
  await p.waitForFunction(
    () => document.querySelector(".devicebar select")?.options.length >= 3,
  );
  const orig = await picker.inputValue();
  const target = await picker.evaluate(
    (e) => [...e.options].find((o) => o.value && o.value !== e.value).value,
  );
  await picker.selectOption(target);
  await p.waitForFunction(
    (id) =>
      document
        .querySelector("video")
        .srcObject?.getVideoTracks()[0]
        .getSettings().deviceId === id,
    target,
  );
  assert.notEqual(orig, target);
  await click("Refresh");
  await click("Start");
  await p.waitForFunction(() =>
    document.querySelectorAll("h2")[2].innerText.includes("ms"),
  );
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await click("Close camera");
  assert.equal(
    await p.evaluate(() => document.querySelector("video").srcObject),
    null,
  );
  console.log(
    "PASS motion without model, zone selection, two simulated cameras, exact switch, refresh, mobile fit, release",
  );
} finally {
  await b.close();
  await server.close();
}
