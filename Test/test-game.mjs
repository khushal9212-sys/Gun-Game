import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = process.env.IV_OUT || ROOT;
const PORT = 9335;
const profile = path.join(os.tmpdir(), `iv-cdp-${Date.now()}`);
const pageUrl = `${pathToFileURL(path.join(ROOT, "index.html")).href}?debug=1`;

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
const consoleMessages = [];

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

async function key(code, keyName, keyCode, hold = 0) {
  await send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: keyName,
    code,
    windowsVirtualKeyCode: keyCode,
    nativeVirtualKeyCode: keyCode,
  });
  if (hold > 0) await sleep(hold);
  await send("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: keyName,
    code,
    windowsVirtualKeyCode: keyCode,
    nativeVirtualKeyCode: keyCode,
  });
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
    if (message.method === "Runtime.consoleAPICalled") {
      consoleMessages.push(
        message.params.args.map((argument) => argument.value ?? argument.description).join(" ")
      );
    }
  });

  await send("Runtime.enable");
  await send("Page.enable");
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await evaluate('Boolean(window.__IRON_VEIL__)')) break;
    await sleep(200);
  }
  await evaluate('document.getElementById("boot-skip")?.click(); true');
  await sleep(300);
  console.log("READY:", await evaluate('window.__IRON_VEIL__ ? "yes" : "no"'));
  await screenshot("preview-menu.png");

  await evaluate('document.getElementById("start-btn").click(); true');
  await sleep(5500);
  console.log("GAMEPLAY:", await evaluate("JSON.stringify(window.__IRON_VEIL__.snapshot())"));
  const fps = await evaluate(`
    new Promise((resolve) => {
      let frames = 0;
      const started = performance.now();
      function tick(now) {
        frames += 1;
        if (now - started >= 2000) resolve((frames / (now - started)) * 1000);
        else requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    })
  `);
  console.log("FPS:", Math.round(fps * 10) / 10);
  await screenshot("preview-play.png");

  await evaluate(`
    window.__IRON_VEIL__.setInvincible(true);
    window.__IRON_VEIL__.clearWave();
    window.__IRON_VEIL__.setPlayer(1200, 860);
    window.__IRON_VEIL__.spawnAt("grunt", 1200, 760);
    window.__IRON_VEIL__.spawnAt("brute", 1400, 760);
    window.__IRON_VEIL__.setMouseWorld(1200, 760);
    true
  `);
  await key("Digit2", "2", 50);
  await evaluate('document.getElementById("game").dispatchEvent(new PointerEvent("pointerdown", { button: 0, bubbles: true })); true');
  for (let i = 0; i < 14; i += 1) {
    await sleep(55);
    const snapshot = JSON.parse(await evaluate("JSON.stringify(window.__IRON_VEIL__.snapshot())"));
    const target = snapshot.enemyList.find((enemy) => enemy.type === "grunt") || snapshot.enemyList[0];
    if (target) await evaluate(`window.__IRON_VEIL__.setMouseWorld(${target.x}, ${target.y}); true`);
    if (i === 6) await screenshot("preview-combat.png");
  }
  await evaluate('window.dispatchEvent(new PointerEvent("pointerup", { button: 0, bubbles: true })); true');
  console.log("AFTER LIVE FIRE:", await evaluate("JSON.stringify(window.__IRON_VEIL__.snapshot())"));

  // Pause / resume.
  await key("Escape", "Escape", 27);
  await sleep(250);
  console.log("PAUSE:", await evaluate("JSON.stringify(window.__IRON_VEIL__.snapshot())"));
  await key("Escape", "Escape", 27);
  await sleep(250);

  // Switch and reload paths.
  await key("Digit2", "2", 50);
  await sleep(100);
  await send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: 900,
    y: 300,
    button: "left",
    buttons: 1,
    clickCount: 1,
  });
  await sleep(450);
  await send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: 900,
    y: 300,
    button: "left",
    buttons: 0,
    clickCount: 1,
  });
  await key("KeyR", "r", 82);
  await sleep(1700);
  console.log("WEAPON:", await evaluate("JSON.stringify(window.__IRON_VEIL__.snapshot())"));

  // Clear the opening wave and confirm the intermission begins wave 2.
  await evaluate("window.__IRON_VEIL__.clearWave(); true");
  await sleep(4000);
  console.log("WAVE TWO:", await evaluate("JSON.stringify(window.__IRON_VEIL__.snapshot())"));

  // Teleport near the northwest tower and hold fire at it.
  await evaluate("window.__IRON_VEIL__.setPlayer(470, 585); window.__IRON_VEIL__.setMouseWorld(470, 430); true");
  await sleep(1000);
  await evaluate('document.getElementById("game").dispatchEvent(new PointerEvent("pointerdown", { button: 0, bubbles: true })); true');
  await sleep(850);
  await screenshot("preview-action.png");
  await sleep(350);
  await evaluate('window.dispatchEvent(new PointerEvent("pointerup", { button: 0, bubbles: true })); true');
  console.log("AFTER FIRE:", await evaluate("JSON.stringify(window.__IRON_VEIL__.snapshot())"));

  // Complete the campaign objectives before capturing the victory screen.
  await evaluate(`(() => {
    const V = window.__IRON_VEIL__;
    for (let stage = 0; stage < 5; stage++) {
      let state = V.campaign();
      if (stage === 0) {
        const p = state.mission.points[0];
        V.setPlayer(p.x, p.y); V.tickCampaign(.1); V.tickCampaign(8.1);
      }
      for (let i = 0; i < 3; i++) V.damageTower(i, 100000);
      V.tickCampaign(0);
      state = V.campaign();
      const count = [0, 1, 3].includes(stage) ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const p = state.mission.points[i];
        V.setPlayer(p.x, p.y); V.tickCampaign(10);
      }
    }
    return true;
  })()`);
  await sleep(2300);
  if (await evaluate('window.__IRON_VEIL__.snapshot().end?.type') !== "victory") throw new Error("Victory flow failed");
  console.log("VICTORY:", await evaluate("JSON.stringify(window.__IRON_VEIL__.snapshot().end)"));
  await screenshot("preview-victory.png");

  // Redeploy, then trigger defeat.
  await evaluate('document.getElementById("again-btn").click(); true');
  await sleep(600);
  await evaluate("window.__IRON_VEIL__.damagePlayer(9999); true");
  await sleep(1900);
  console.log("DEFEAT:", await evaluate("JSON.stringify(window.__IRON_VEIL__.snapshot())"));
  await screenshot("preview-defeat.png");

  console.log("EXCEPTIONS:", JSON.stringify(exceptions, null, 2));
  console.log("CONSOLE:", JSON.stringify(consoleMessages, null, 2));
} catch (error) {
  console.error("TEST ERROR:", error);
  process.exitCode = 1;
} finally {
  if (ws) {
    try {
      ws.close();
    } catch (error) {
      // Ignore close errors.
    }
  }
  chrome.kill();
  await sleep(500);
  try {
    fs.rmSync(profile, { recursive: true, force: true });
  } catch (error) {
    // Profile cleanup is best effort.
  }
}
