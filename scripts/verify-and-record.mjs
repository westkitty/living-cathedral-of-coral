import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const distDir = path.join(root, "dist");
const artifactsDir = path.join(root, "artifacts");
const framesDir = "/tmp/coral-timelapse-frames";
fs.mkdirSync(artifactsDir, { recursive: true });
fs.rmSync(framesDir, { recursive: true, force: true });
fs.mkdirSync(framesDir, { recursive: true });

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".bin": "application/octet-stream",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".json": "application/json"
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      const prefix = "/living-cathedral-of-coral/";
      let rel = urlPath.startsWith(prefix) ? urlPath.slice(prefix.length) : urlPath.replace(/^\//, "");
      if (!rel || rel.endsWith("/")) rel += "index.html";
      const filePath = path.join(distDir, rel);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filePath);
        res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
        fs.createReadStream(filePath).pipe(res);
      } else {
        res.writeHead(404);
        res.end("Not found: " + rel);
      }
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

const { server, port } = await startStaticServer();
const URL = `http://127.0.0.1:${port}/living-cathedral-of-coral/`;
console.log("Static server ready at", URL);

try {
  const browser = await chromium.launch({
    headless: true,
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--ignore-gpu-blocklist"
    ]
  });

  const desktopErrors = [];
  const mobileErrors = [];

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    acceptDownloads: true
  });
  const page = await context.newPage();
  page.on("console", (msg) => {
    if (msg.type() === "error") desktopErrors.push(msg.text());
  });
  page.on("pageerror", (err) => desktopErrors.push(String(err)));

  await page.goto(URL, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__CORAL_STUDIO__ && window.__CORAL_STUDIO__.getState().faceCount > 10000, {
    timeout: 15000
  });

  // Screenshot 2: Full-silhouette grown cathedral with studio drawer open
  await page.evaluate(() => {
    window.__CORAL_STUDIO__.setAutoOrbit(false);
    window.__CORAL_STUDIO__.setCameraOrbit(0.38, 1.18, 8.6, 1.0);
    window.__CORAL_STUDIO__.setDrawerOpen(true);
  });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(artifactsDir, "02-grown-cathedral.png"), type: "png" });
  console.log("Saved artifacts/02-grown-cathedral.png");

  // Verify Brain Coral specimen switch + in-browser STL download
  await page.click('button[data-specimen="brain-coral"]');
  await page.waitForFunction(() => window.__CORAL_STUDIO__.getState().preset === "brain-coral", { timeout: 10000 });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.click("#btn-export-stl")
  ]);
  const dlPath = "/tmp/browser-exported-coral.stl";
  await download.saveAs(dlPath);
  console.log("In-browser STL download succeeded:", download.suggestedFilename(), fs.statSync(dlPath).size, "bytes");

  // Record 45-second cinema time-lapse (900 frames @ 20 fps = exact 45.00s)
  console.log("Recording 45-second time-lapse (900 frames @ 20fps)...");
  await page.evaluate(() => {
    window.__CORAL_STUDIO__.setDrawerOpen(false);
    window.__CORAL_STUDIO__.setAutoOrbit(false);
    window.__CORAL_STUDIO__.startLiveGrowth("ruffled-sea-fan", 18500);
    window.__CORAL_STUDIO__.setGrowing(false);
    window.__CORAL_STUDIO__.setCurrent(0.62, 0.72, 0.18);
  });

  const TOTAL_FRAMES = 900;
  let savedEarlyShot = false;

  for (let f = 0; f < TOTAL_FRAMES; f++) {
    const t = f / TOTAL_FRAMES;

    await page.evaluate(({ frame, progress }) => {
      const api = window.__CORAL_STUDIO__;
      // 0..2.5s (0..50): seed sphere resting on seabed
      // 2.5..18s (50..360): rapid blossoming (120 steps)
      if (frame >= 50 && frame < 360 && frame % 3 === 0) {
        api.stepSimulation(1);
      }
      // 18..27s (360..540): Redirect Current visibly & grow 72 more steps
      if (frame === 360) {
        api.setCurrent(-0.88, 0.68, 0.42);
      }
      if (frame > 360 && frame < 540) {
        const u = (frame - 360) / 180;
        api.setCurrent(-0.88 + u * 0.42, 0.68 + u * 0.24, 0.42 - u * 0.92);
        if (frame % 3 === 0) api.stepSimulation(1);
      }
      // 27..45s (540..900): settling & majestic 360 orbit around full coral cathedral
      if (frame >= 540 && frame < 600 && frame % 6 === 0) {
        api.stepSimulation(1);
      }

      const growEase = Math.min(1.0, progress / 0.62);
      const smoothEase = growEase * growEase * (3 - 2 * growEase);
      const azimuth = 0.22 + progress * Math.PI * 2.25;
      const polar = 1.24 - Math.sin(progress * Math.PI * 2.0) * 0.14;
      const dist = 3.8 + smoothEase * 4.6;
      const targetY = 0.1 + smoothEase * 0.95;
      api.setCameraOrbit(azimuth, polar, dist, targetY);
    }, { frame: f, progress: t });

    if (!savedEarlyShot && f === 155) {
      await page.screenshot({ path: path.join(artifactsDir, "01-seed-growth.png"), type: "png" });
      savedEarlyShot = true;
      console.log("Saved artifacts/01-seed-growth.png");
    }

    const frameName = path.join(framesDir, `frame_${String(f).padStart(4, "0")}.jpg`);
    await page.screenshot({ path: frameName, type: "jpeg", quality: 90 });

    if (f % 225 === 0 || f === TOTAL_FRAMES - 1) {
      const st = await page.evaluate(() => window.__CORAL_STUDIO__.getState());
      console.log(`  Frame ${f + 1}/${TOTAL_FRAMES}: faces=${st.faceCount}, step=${st.stepCount}, hasNaN=${st.hasNaN}`);
    }
  }

  await context.close();

  // Mobile portrait verification (390x844)
  const mobileCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true
  });
  const mPage = await mobileCtx.newPage();
  mPage.on("console", (msg) => {
    if (msg.type() === "error") mobileErrors.push(msg.text());
  });
  mPage.on("pageerror", (err) => mobileErrors.push(String(err)));

  await mPage.goto(URL, { waitUntil: "networkidle" });
  await mPage.waitForFunction(() => window.__CORAL_STUDIO__ && window.__CORAL_STUDIO__.getState().faceCount > 10000, {
    timeout: 15000
  });
  await mPage.evaluate(() => {
    window.__CORAL_STUDIO__.setAutoOrbit(false);
    window.__CORAL_STUDIO__.setCameraOrbit(0.45, 1.18, 11.2, 0.95);
  });
  await mPage.waitForTimeout(250);
  await mPage.screenshot({ path: path.join(artifactsDir, "03-mobile-portrait.png"), type: "png" });
  console.log("Saved artifacts/03-mobile-portrait.png");

  await mobileCtx.close();
  await browser.close();

  console.log("Desktop console/page errors:", desktopErrors.length);
  console.log("Mobile console/page errors:", mobileErrors.length);
  if (desktopErrors.length > 0 || mobileErrors.length > 0) {
    console.error("Errors:", { desktopErrors, mobileErrors });
    process.exit(1);
  }
} finally {
  server.close();
}
