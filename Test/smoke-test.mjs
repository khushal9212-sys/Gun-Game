import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = process.env.IV_OUT || ROOT;
const PORT = 9336;
const profile = path.join(os.tmpdir(), `iv-smoke-${Date.now()}`);
const pageUrl = pathToFileURL(path.join(ROOT, "index.html")).href;

const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    "--disable-gpu",
    "--disable-crash-reporter",
    "--disable-dev-shm-usage",
    "--no-first-run",
    "--remote-allow-origins=*",
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    "--window-size=1440,900",
    "--hide-scrollbars",
    pageUrl,
  ],
  { stdio: "ignore" }
);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForTargets() {
  for (let i = 0; i < 80; i += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const targets = await response.json();
      const page = targets.find((target) => target.type === "page" && target.url.includes("index.html"));
      if (page) return page;
    } catch (error) {
      // Chrome is still starting.
    }
    await sleep(250);
  }
  throw new Error("Chrome target did not appear");
}

let ws;
let nextId = 1;
const pending = new Map();
const exceptions = [];

function send(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  const response = await send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (response.exceptionDetails) throw new Error(JSON.stringify(response.exceptionDetails));
  return response.result ? response.result.value : undefined;
}

async function screenshot(name) {
  const shot = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(path.join(OUT, name), Buffer.from(shot.data, "base64"));
}

try {
  const target = await waitForTargets();
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });

  ws.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const request = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) request.reject(new Error(JSON.stringify(message.error)));
      else request.resolve(message.result || {});
      return;
    }
    if (message.method === "Runtime.exceptionThrown") exceptions.push(message.params.exceptionDetails);
  });

  await send("Runtime.enable");
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  for (let attempt = 0; attempt < 80; attempt++) {
    if (await evaluate('document.readyState === "complete" && Boolean(document.getElementById("boot-screen"))')) break;
    await sleep(200);
  }
  for (let attempt = 0; attempt < 40; attempt++) {
    if (await evaluate('document.getElementById("boot-screen")?.hidden === true')) break;
    await sleep(200);
  }
  if (!await evaluate('document.getElementById("boot-screen")?.hidden === true')) throw new Error("Opening screen did not close");

  const menuMetrics = await evaluate(`
    JSON.stringify((() => {
      const button = document.getElementById("start-btn").getBoundingClientRect();
      const brief = document.querySelector(".briefing").getBoundingClientRect();
      const footer = document.querySelector(".difficulty-control").getBoundingClientRect();
      return {
        viewport: [innerWidth, innerHeight],
        button: [button.x, button.y, button.width, button.height],
        briefing: [brief.x, brief.y, brief.width, brief.height],
        difficultyBottom: footer.bottom,
        menuVisible: !document.getElementById("menu-screen").classList.contains("is-hidden")
      };
    })())
  `);
  console.log("MENU METRICS:", menuMetrics);
  await screenshot("screenshot-menu.png");

  const buttonCenter = JSON.parse(
    await evaluate(`
      JSON.stringify((() => {
        const r = document.getElementById("start-btn").getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      })())
    `)
  );
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: buttonCenter.x, y: buttonCenter.y, button: "left", buttons: 1, clickCount: 1 });
  await sleep(60);
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: buttonCenter.x, y: buttonCenter.y, button: "left", buttons: 0, clickCount: 1 });
  await sleep(6500);
  if (!await evaluate('!document.getElementById("hud").classList.contains("is-hidden")'))
    throw new Error("Campaign did not start");

  console.log("GAME HUD:", await evaluate(`
    JSON.stringify({
      hudVisible: !document.getElementById("hud").classList.contains("is-hidden"),
      hp: document.getElementById("hp-value").textContent,
      ammo: document.getElementById("ammo-value").textContent,
      wave: document.getElementById("wave").textContent,
      hostiles: document.getElementById("hostiles").textContent,
      score: document.getElementById("score").textContent
    })
  `));
  await screenshot("screenshot-gameplay.png");

  const ammoBefore = Number(await evaluate('document.getElementById("ammo-value").textContent'));
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1000, y: 350 });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: 1000, y: 350, button: "left", buttons: 1, clickCount: 1 });
  await sleep(500);
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 1000, y: 350, button: "left", buttons: 0, clickCount: 1 });
  await sleep(100);
  const ammoAfter = Number(await evaluate('document.getElementById("ammo-value").textContent'));
  console.log("FIRE CHECK:", { ammoBefore, ammoAfter, decreased: ammoAfter < ammoBefore });
  if (ammoAfter >= ammoBefore) throw new Error("Firing did not consume ammo");

  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await sleep(200);
  console.log("PAUSE VISIBLE:", await evaluate('!document.getElementById("pause-screen").classList.contains("is-hidden")'));
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await sleep(200);
  console.log("RESUMED:", await evaluate('document.getElementById("pause-screen").classList.contains("is-hidden")'));

  console.log("EXCEPTIONS:", JSON.stringify(exceptions, null, 2));
} catch (error) {
  console.error("SMOKE TEST ERROR:", error);
  process.exitCode = 1;
} finally {
  if (ws) {
    try {
      ws.close();
    } catch (error) {
      // Ignore.
    }
  }
  chrome.kill();
  await sleep(500);
  try {
    fs.rmSync(profile, { recursive: true, force: true });
  } catch (error) {
    // Ignore.
  }
}
