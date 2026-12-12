import { chromium } from "@playwright/test";
import chrome from "@sparticuz/chromium";
import { preview } from "vite";
import fs from "node:fs";
import os from "node:os";
import assert from "node:assert/strict";
import models from "./src/models.json" with { type: "json" };
const server = await preview({
  preview: { host: "127.0.0.1", port: 4290, strictPort: true },
});
const b = await chromium.launch({
  executablePath: await chrome.executablePath(),
  args: [
    "--no-sandbox",
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
  ],
});
const results = { cpu: os.cpus()[0].model, browser: b.version(), models: [] };
try {
  for (const [i, m] of models.entries()) {
    const p = await b.newPage();
    p.setDefaultTimeout(25000);
    p.on("pageerror", console.error);
    p.on("console", (msg) => {
      if (msg.type() === "error") console.log(msg.text().slice(0, 250));
    });
    const requests = [];
    p.on("request", (r) => requests.push([r.method(), r.url()]));
    const file = (process.env.MODELS || "/tmp") + "/" + m.id + ".tflite";
    if (fs.existsSync(file))
      await p.route("https://storage.googleapis.com/**", (r) =>
        r.fulfill({
          path: file,
          headers: { "access-control-allow-origin": "*" },
        }),
      );
    await p.goto("http://127.0.0.1:4290/");
    const button = (name) => p.getByRole("button", { name, exact: true });
    const status = () => p.getByRole("status").textContent();
    await p.locator("select").first().selectOption(String(i));
    await button("Load & start").click();
    await p.waitForTimeout(2300);
    console.log(
      await p.evaluate(() => document.querySelector("video").error?.message),
    );
    console.log(
      m.name,
      await status(),
      await p.locator("h2").allTextContents(),
    );
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.screenshot({ path: "docs/" + m.id + ".png", fullPage: true });
    await p.getByText("Playback complete").waitFor();
    console.log(await p.locator("section").innerText());
    assert.equal(await p.locator("h2").nth(1).innerText(), "1");
    await Promise.all([p.waitForEvent("download"), button("CSV ↓").click()]);
    assert.ok(
      requests.every(
        ([method, url]) =>
          method === "GET" &&
          /^(http:\/\/127\.0\.0\.1|https:\/\/storage.googleapis.com|blob:|data:)/.test(
            url,
          ),
      ),
    );
    const samples = await p.evaluate(async () => {
      const worker = new Worker(
        performance
          .getEntriesByType("resource")
          .find((x) => x.name.includes("/detect-")).name,
      );
      function send(data) {
        return new Promise((ok, fail) => {
          worker.onmessage = (e) =>
            e.data.error ? fail(e.data.error) : ok(e.data);
          worker.onerror = fail;
          worker.postMessage(data);
        });
      }
      const cache = await caches.open("visionforge-model-v1");
      const model = await (
        await cache.match((await cache.keys())[0])
      ).arrayBuffer();
      await send({ model, root: document.baseURI });
      const v = document.querySelector("video"),
        arr = [];
      for (let i = 0; i < 16; i++) {
        await new Promise((ok) => {
          v.onseeked = ok;
          v.currentTime = i * 0.5 + 0.05;
        });
        const f = await createImageBitmap(v);
        const { boxes, ms } = await send({ frame: f });
        f.close();
        arr.push([ms, boxes[0]?.label, boxes[0]?.score]);
      }
      worker.terminate();
      return arr;
    });
    const sorted = samples
      .slice(1)
      .map((r) => r[0])
      .sort((a, b) => a - b);
    results.models.push({ ...m, samples, p50: sorted[7], p95: sorted[14] });
    if (!i) {
      await p.setViewportSize({ width: 390, height: 844 });
      await p
        .locator("input[type=file]")
        .first()
        .setInputFiles("public/poster.jpg");
      await button("Start").click();
      await p.getByText("Image complete").waitFor();
      assert.equal(await p.locator("h2").first().innerText(), "1");
      await p.screenshot({ path: "docs/mobile.png", fullPage: true });
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await button("Rear camera").click();
      await p.waitForFunction(
        () => document.querySelector("video").srcObject?.active,
      );
      await button("Start").click();
      await p.waitForFunction(() =>
        document.querySelectorAll("h2")[2].innerText.includes("ms"),
      );
      await button("Pause").click();
      await button("Close camera").click();
      await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
      await p.context().setOffline(true);
      await p.reload();
      await button("Load & start").click();
      await p.waitForFunction(
        () => document.querySelector("h2")?.innerText === "1",
      );
      console.log(
        "Offline:",
        await status(),
        await p.locator("h2").allTextContents(),
      );
      assert.equal(await p.locator("h2").first().innerText(), "1");
    }
    await p.close();
  }
  fs.writeFileSync("docs/benchmark.json", JSON.stringify(results, null, 2));
  console.log("PASS");
} finally {
  await b.close();
  await server.close();
}
