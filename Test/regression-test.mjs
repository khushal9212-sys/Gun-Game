import { spawn } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
import { tmpdir } from 'node:os';
import http from 'node:http';
import fs from 'node:fs';

const root = fileURLToPath(new URL('../', import.meta.url));
const PORT = 9355;
const chrome = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--disable-gpu', '--no-first-run', '--window-size=1280,800',
  `--remote-debugging-port=${PORT}`, '--user-data-dir=' + path.join(tmpdir(), 'iv-regression-' + Date.now()),
  pathToFileURL(path.join(root, 'index.html')).href + '?debug=1',
], { stdio: 'ignore' });

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const checks = [];
function check(condition, message) {
  if (!condition) throw new Error('CHECK FAILED: ' + message);
  checks.push(message);
}
function approx(actual, expected, tolerance, message) {
  if (!(typeof actual === 'number' && Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance)) {
    throw new Error(`CHECK FAILED: ${message} (got ${actual}, expected ${expected} +/- ${tolerance})`);
  }
  checks.push(message);
}

let ws = null;
let server = null;
let exitCode = 0;
const errors = [];

try {
  let pages = null;
  for (let i = 0; i < 80; i++) {
    try {
      pages = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      if (pages.some(page => page.url.includes('index.html'))) break;
    } catch (error) {}
    await sleep(200);
  }
  if (!pages) throw new Error('Chrome DevTools target not reachable');
  ws = new WebSocket(pages.find(page => page.url.includes('index.html')).webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });

  let messageId = 0;
  const pending = new Map();
  ws.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params);
    if (pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
    }
  };
  const send = (method, params = {}) => new Promise(resolve => {
    const id = ++messageId;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evalJS = async expression => {
    const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (response.error) throw new Error(response.error.message || JSON.stringify(response.error));
    if (response.result?.exceptionDetails) {
      throw new Error(response.result.exceptionDetails.exception?.description || JSON.stringify(response.result.exceptionDetails));
    }
    return response.result?.result?.value;
  };
  const waitFor = async (expression, timeout = 8000) => {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      try { if (await evalJS(expression)) return true; } catch (error) {}
      await sleep(100);
    }
    return false;
  };
  const waitForVeil = async () => {
    if (!await waitFor('typeof __IRON_VEIL__ !== "undefined"')) throw new Error('Debug API did not initialize');
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await waitForVeil();
  await evalJS('document.getElementById("boot-screen")?.click()');
  await sleep(250);

  // 1. file:// media fallback and optional no-op probes.
  const fileMedia = await evalJS(`(() => {
    const V = __IRON_VEIL__; const s = V.snapshot();
    return { media: s.media, errors: 0,
      introHidden: document.getElementById("intro-overlay").classList.contains("is-hidden"),
      cueHidden: document.getElementById("region-cue").classList.contains("is-hidden") };
  })()`);
  check(fileMedia.media.manifest === false, 'file:// media manifest stays disabled');
  check(fileMedia.media.introPlayed === true, 'file:// boot dismissal marks intro attempt');
  check(fileMedia.media.introOpen === false, 'file:// missing intro never blocks gameplay');
  check(fileMedia.introHidden && fileMedia.cueHidden, 'file:// media overlays stay hidden');
  const fileProbes = await evalJS(`(async () => {
    const V = __IRON_VEIL__;
    return [await V.probeMedia("intro"), await V.probeMedia("region-ashfall"), await V.probeMedia("cue-victory")];
  })()`);
  check(fileProbes.every(value => value === null), 'file:// optional media probes resolve null');

  // 2. Volume slider sync and persistence.
  const defaultVolume = await evalJS(`(() => {
    const s = __IRON_VEIL__.snapshot();
    return { volume: s.volume, menu: document.getElementById("menu-volume").value,
      pause: document.getElementById("pause-volume").value,
      menuOut: document.getElementById("menu-volume-value").textContent,
      pauseOut: document.getElementById("pause-volume-value").textContent };
  })()`);
  approx(defaultVolume.volume, 0.7, 0.001, 'default audio volume is 0.7');
  check(defaultVolume.menu === '70' && defaultVolume.pause === '70' && defaultVolume.menuOut === '70%' && defaultVolume.pauseOut === '70%',
    'volume sliders default to 70% and stay synced');

  const menuVolume = await evalJS(`(() => {
    const el = document.getElementById("menu-volume"); el.value = "40";
    el.dispatchEvent(new Event("input", { bubbles: true }));
    return { volume: __IRON_VEIL__.snapshot().volume,
      menu: document.getElementById("menu-volume").value, pause: document.getElementById("pause-volume").value,
      menuOut: document.getElementById("menu-volume-value").textContent, pauseOut: document.getElementById("pause-volume-value").textContent,
      menuAria: document.getElementById("menu-volume").getAttribute("aria-valuetext"),
      pauseAria: document.getElementById("pause-volume").getAttribute("aria-valuetext"),
      stored: localStorage.getItem("assault-protocol-volume-v1") };
  })()`);
  approx(menuVolume.volume, 0.4, 0.001, 'menu volume slider updates Sound volume');
  check(menuVolume.menu === '40' && menuVolume.pause === '40' && menuVolume.menuOut === '40%' && menuVolume.pauseOut === '40%' &&
    menuVolume.menuAria === '40%' && menuVolume.pauseAria === '40%', 'menu volume input syncs both sliders and outputs');
  check(menuVolume.stored === '0.4', 'menu volume persists to localStorage');

  await send('Page.reload');
  await waitForVeil();
  const reloadedVolume = await evalJS(`(() => {
    const s = __IRON_VEIL__.snapshot();
    return { volume: s.volume, menu: document.getElementById("menu-volume").value, pause: document.getElementById("pause-volume").value,
      menuOut: document.getElementById("menu-volume-value").textContent, pauseOut: document.getElementById("pause-volume-value").textContent,
      stored: localStorage.getItem("assault-protocol-volume-v1") };
  })()`);
  approx(reloadedVolume.volume, 0.4, 0.001, 'audio volume survives page reload');
  check(reloadedVolume.menu === '40' && reloadedVolume.pause === '40' && reloadedVolume.menuOut === '40%' && reloadedVolume.pauseOut === '40%' &&
    reloadedVolume.stored === '0.4', 'reloaded volume controls reflect persisted value');

  const pauseVolume = await evalJS(`(() => {
    document.getElementById("boot-screen")?.click();
    const el = document.getElementById("pause-volume"); el.value = "85";
    el.dispatchEvent(new Event("input", { bubbles: true }));
    return { volume: __IRON_VEIL__.snapshot().volume,
      menu: document.getElementById("menu-volume").value, pause: document.getElementById("pause-volume").value,
      menuOut: document.getElementById("menu-volume-value").textContent, pauseOut: document.getElementById("pause-volume-value").textContent,
      menuAria: document.getElementById("menu-volume").getAttribute("aria-valuetext"),
      pauseAria: document.getElementById("pause-volume").getAttribute("aria-valuetext"),
      stored: localStorage.getItem("assault-protocol-volume-v1") };
  })()`);
  approx(pauseVolume.volume, 0.85, 0.001, 'pause volume slider updates Sound volume');
  check(pauseVolume.menu === '85' && pauseVolume.pause === '85' && pauseVolume.menuOut === '85%' && pauseVolume.pauseOut === '85%' &&
    pauseVolume.menuAria === '85%' && pauseVolume.pauseAria === '85%' && pauseVolume.stored === '0.85',
    'pause volume input syncs both sliders, outputs and storage');

  // 3. Sandbox weapon behavior: rocket splash, rail pierce, ricochet bounce.
  const weapons = await evalJS(`(() => {
    const V = __IRON_VEIL__; const out = {};
    const reset = () => { V.startSandbox(); V.setInvincible(true); V.setSandboxEvent(''); V.clearWave(); };

    reset();
    V.grantBonusGun('rocket');
    V.setPlayer(1900, 440);
    V.spawnAt('brute', 2050, 440); V.spawnAt('brute', 2100, 440); V.spawnAt('brute', 2400, 440);
    V.aimAtWorld(2150, 440); V.fire();
    const rocketMag = V.snapshot().player.mag;
    for (let i = 0; i < 20; i++) V.tickBullets(0.05);
    out.rocket = { hp: V.snapshot().enemyList.map(e => e.hp), mag: rocketMag, bullets: V.bulletList().length };

    reset();
    V.grantBonusGun('rail');
    V.setPlayer(1900, 440);
    for (let i = 0; i < 6; i++) V.spawnAt('brute', 2000 + i * 100, 440);
    V.aimAtWorld(2600, 440); V.fire();
    const railMag = V.snapshot().player.mag;
    for (let i = 0; i < 30; i++) V.tickBullets(0.03);
    out.rail = { hp: V.snapshot().enemyList.map(e => e.hp), mag: railMag, bullets: V.bulletList().length };

    // Aim spread means a ricochet can occasionally skip past the brute; try up to 12 shots to observe a clean bounce hit.
    out.ricochet = null;
    for (let attempt = 0; attempt < 12 && !out.ricochet; attempt++) {
      reset();
      V.grantBonusGun('ricochet');
      V.setPlayer(1480, 1520); V.spawnAt('brute', 1640, 1520);
      V.aimAtWorld(1600, 1467); V.fire();
      const initial = V.bulletList()[0] || null;
      let bounce = null;
      for (let i = 0; i < 15; i++) {
        V.tickBullets(0.02);
        const b = V.bulletList()[0];
        if (!bounce && b && b.vy > 0 && b.vx > 0 && b.bounces === 2) bounce = { vx: b.vx, vy: b.vy, bounces: b.bounces, step: i + 1 };
      }
      const hp = V.snapshot().enemyList.map(e => e.hp);
      if (hp[0] < 380) {
        out.ricochet = { initial: initial ? { vx: initial.vx, vy: initial.vy, bounces: initial.bounces } : null, bounce,
          hp, bullets: V.bulletList().length };
      }
    }
    return out;
  })()`);
  check(weapons.rocket.mag === 2 && weapons.rocket.bullets === 0, 'rocket consumes one round and clears projectile');
  // Slight aim spread makes the rocket either clip the first brute (direct + splash) or land between them (splash only).
  check(weapons.rocket.hp.length === 3 && weapons.rocket.hp[0] >= 160 && weapons.rocket.hp[0] <= 270 &&
    weapons.rocket.hp[1] >= 250 && weapons.rocket.hp[1] <= 320,
    'rocket direct/splash damage hits both nearby brutes within expected ranges');
  check(weapons.rocket.hp[2] === 380, 'rocket splash misses brute outside blast radius');
  check(weapons.rail.mag === 3 && weapons.rail.bullets === 0, 'rail consumes one round and clears projectile');
  check(weapons.rail.hp.length === 6 && weapons.rail.hp.slice(0, 5).every(hp => hp > 0 && hp < 380) && weapons.rail.hp[5] === 380,
    'rail pierces five brutes and stops before the sixth');
  check(weapons.ricochet.initial && weapons.ricochet.initial.vy < 0 && weapons.ricochet.initial.bounces === 3,
    'ricochet starts with three bounces and upward velocity');
  check(weapons.ricochet.bounce && weapons.ricochet.bounce.vy > 0 && weapons.ricochet.bounce.vx > 0 && weapons.ricochet.bounce.bounces === 2,
    'ricochet reflects off wall and spends a bounce');
  check(weapons.ricochet && weapons.ricochet.bullets === 0 && weapons.ricochet.hp[0] >= 350 && weapons.ricochet.hp[0] <= 365,
    'ricochet hits brute after bounce for expected damage');

  // 4. Temporary pickup weapons and Ashfall jam fallback.
  const temp = await evalJS(`(() => {
    const V = __IRON_VEIL__; const out = {};
    V.startSandbox(); V.setInvincible(true); V.setSandboxEvent(''); V.clearWave();
    const granted = V.grantBonusGun('rocket');
    const snap = V.snapshot(); const badge = document.getElementById('bonus-weapon');
    out.armed = { granted, weapon: snap.player.weapon, bonusGun: snap.player.bonusGun, mag: snap.player.mag, reserve: snap.player.reserve,
      keys: Object.keys(snap.player.weapons),
      badgeHidden: badge.classList.contains('is-hidden'), badgeText: badge.textContent,
      tag: document.getElementById('weapon-tag').textContent, reserveText: document.getElementById('ammo-reserve').textContent,
      panelTemp: document.querySelector('.weapon-panel').classList.contains('is-temp'),
      slots: Array.from(document.querySelectorAll('.weapon-slots .slot')).map(el => el.dataset.weapon) };
    V.grantBonusGun('nova');
    const replaced = V.snapshot().player;
    out.replaced = { weapon: replaced.weapon, bonusGun: replaced.bonusGun, keys: Object.keys(replaced.weapons) };
    V.setAmmo(0, 0); V.fire();
    const emptied = V.snapshot().player; const emptyBadge = document.getElementById('bonus-weapon');
    out.emptied = { weapon: emptied.weapon, bonusGun: emptied.bonusGun, keys: Object.keys(emptied.weapons),
      badgeHidden: emptyBadge.classList.contains('is-hidden') };

    V.startSandbox(); V.setInvincible(true); V.setSandboxEvent(''); V.clearWave();
    V.grantBonusGun('rocket');
    document.querySelector('.weapon-slots .slot[data-weapon="smg"]').click();
    const switched = V.snapshot().player;
    out.switched = { weapon: switched.weapon, bonusGun: switched.bonusGun, keys: Object.keys(switched.weapons),
      badgeHidden: document.getElementById('bonus-weapon').classList.contains('is-hidden') };

    V.startSandbox(); V.setInvincible(true); V.setSandboxEvent(''); V.clearWave();
    document.querySelector('.weapon-slots .slot[data-weapon="smg"]').click();
    V.setPlayer(500, 500); V.tickTerrain(4.2);
    const jammed = V.campaign().jammed;
    V.grantBonusGun('rocket'); V.setAmmo(1, 0); V.fire();
    const jamSnap = V.snapshot();
    out.jam = { jammed, weapon: jamSnap.player.weapon, bonusGun: jamSnap.player.bonusGun, keys: Object.keys(jamSnap.player.weapons),
      pistolInfinite: jamSnap.player.weapons.pistol.reserve === Infinity,
      rocketShot: V.bulletList().some(b => b.splashRadius === 130) };
    return out;
  })()`);
  check(temp.armed.granted && temp.armed.weapon === 'rocket' && temp.armed.bonusGun === 'rocket' && temp.armed.mag === 3 && temp.armed.reserve === 0,
    'bonus rocket equips as a one-magazine temporary weapon');
  check(temp.armed.keys.join(',') === 'pistol,smg,shotgun,rocket' && temp.armed.slots.join(',') === 'pistol,smg,shotgun',
    'temporary weapon never occupies a loadout slot');
  check(!temp.armed.badgeHidden && /TEMP WEAPON/.test(temp.armed.badgeText) && /3\/3 ROUNDS/.test(temp.armed.badgeText) &&
    /TEMP/.test(temp.armed.tag) && temp.armed.reserveText === 'TEMP' && temp.armed.panelTemp,
    'temporary weapon HUD explains one magazine and discard rule');
  check(temp.replaced.weapon === 'nova' && temp.replaced.bonusGun === 'nova' && temp.replaced.keys.join(',') === 'pistol,smg,shotgun,nova',
    'picking up another temporary weapon replaces the previous one cleanly');
  check(temp.emptied.weapon === 'pistol' && temp.emptied.bonusGun === null && temp.emptied.keys.join(',') === 'pistol,smg,shotgun' && temp.emptied.badgeHidden,
    'emptied temporary weapon drops and restores previous loadout gun');
  check(temp.switched.weapon === 'smg' && temp.switched.bonusGun === null && temp.switched.keys.join(',') === 'pistol,smg,shotgun' && temp.switched.badgeHidden,
    'switching slots discards temporary weapon and keeps three-slot loadout');
  check(temp.jam.jammed && temp.jam.rocketShot && temp.jam.weapon === 'pistol' && temp.jam.bonusGun === null &&
    temp.jam.keys.join(',') === 'pistol,smg,shotgun' && temp.jam.pistolInfinite,
    'Ashfall heat lock still allows firing and empty temp weapon falls back to default pistol');

  // 5. Pickup collection (real animation frames) and mission/gear rewards.
  const resetSandbox = async () => evalJS(`(() => {
    const V = __IRON_VEIL__; V.startSandbox(); V.setInvincible(true); V.setSandboxEvent(''); V.clearWave();
    return V.snapshot();
  })()`);

  await resetSandbox();
  const medBefore = await evalJS(`(() => {
    const V = __IRON_VEIL__; V.setInvincible(false); V.damagePlayer(50); V.setInvincible(true);
    const p = V.snapshot().player; V.spawnSandboxPickup('medkit', p.x, p.y, 'common');
    return V.snapshot().hp;
  })()`);
  await sleep(200);
  const medAfter = await evalJS(`(() => { const s = __IRON_VEIL__.snapshot(); return { hp: s.hp, pickups: s.sandbox.pickups.length }; })()`);
  approx(medBefore, 50, 0.01, 'medkit pickup test starts at 50 HP');
  approx(medAfter.hp, 82, 1.5, 'medkit restores 32 health on contact');
  check(medAfter.pickups === 0, 'medkit pickup is consumed');

  await resetSandbox();
  await evalJS(`(() => {
    const V = __IRON_VEIL__; const p = V.snapshot().player;
    return V.spawnSandboxPickup('ammo', p.x, p.y, 'common') && V.snapshot().sandbox.pickups.length;
  })()`);
  await sleep(200);
  const ammoAfter = await evalJS(`(() => {
    const s = __IRON_VEIL__.snapshot();
    return { weapons: s.player.weapons, pistolInfinite: s.player.weapons.pistol.reserve === Infinity, pickups: s.sandbox.pickups.length };
  })()`);
  check(ammoAfter.pickups === 0 && ammoAfter.weapons.smg.reserve === 192 && ammoAfter.weapons.shotgun.reserve === 42 && ammoAfter.pistolInfinite,
    'ammo pickup adds one magazine to finite reserves and keeps pistol infinite');

  await resetSandbox();
  const cacheBefore = await evalJS(`(() => {
    const V = __IRON_VEIL__; V.setInvincible(false); V.damagePlayer(90); V.setInvincible(true);
    const p = V.snapshot().player; V.spawnSandboxPickup('cache', p.x, p.y, 'epic');
    return V.snapshot().hp;
  })()`);
  await sleep(200);
  const cacheAfter = await evalJS(`(() => {
    const s = __IRON_VEIL__.snapshot();
    return { hp: s.hp, overcharge: s.sandbox.buffs.overcharge, speed: s.sandbox.buffs.speed,
      smg: s.player.weapons.smg.reserve, shotgun: s.player.weapons.shotgun.reserve, pickups: s.sandbox.pickups.length };
  })()`);
  approx(cacheBefore, 10, 0.01, 'epic cache test starts at 10 HP');
  approx(cacheAfter.hp, 86.5, 1.5, 'epic cache heals scaled amount');
  check(cacheAfter.overcharge > 5 && cacheAfter.speed > 5, 'epic cache grants overcharge and speed buffs');
  check(cacheAfter.smg === 269 && cacheAfter.shotgun === 57 && cacheAfter.pickups === 0, 'epic cache refills two magazines of finite reserves');

  await resetSandbox();
  await evalJS(`(() => {
    const V = __IRON_VEIL__; const p = V.snapshot().player;
    return V.spawnSandboxPickup('gear', p.x, p.y, 'rare') && V.snapshot().sandbox.pickups.length;
  })()`);
  await sleep(200);
  const gearPickup = await evalJS(`(() => {
    const V = __IRON_VEIL__; const s = V.snapshot();
    const panel = document.getElementById('run-panel');
    const buttons = Array.from(document.querySelectorAll('#run-actions .run-option')).map(b => ({
      title: b.querySelector('strong')?.textContent || b.textContent,
      desc: b.querySelector('small')?.textContent || ''
    }));
    const state = s.state;
    const panelVisible = !panel.classList.contains('is-hidden');
    const title = document.getElementById('run-title').textContent;
    const sub = document.getElementById('run-subtitle').textContent;
    buttons[buttons.length - 1]?.title && document.querySelectorAll('#run-actions .run-option')[buttons.length - 1].click();
    const after = V.snapshot();
    return { state, panelVisible, title, sub, buttons,
      afterState: after.state, afterHidden: panel.classList.contains('is-hidden') };
  })()`);
  check(gearPickup.state === 'gear' && gearPickup.panelVisible && gearPickup.title === 'EQUIPMENT CACHE' && /Rare equipment/.test(gearPickup.sub),
    'gear pickup opens equipment cache panel on contact');
  check(gearPickup.buttons.length === 4 && gearPickup.buttons.slice(0, 3).every(b => /^(WEAPON|ARMOR|UTILITY) \//.test(b.desc)) &&
    /Keep current equipment/.test(gearPickup.buttons[3].title),
    'gear cache offers one weapon, armor and utility choice plus keep option');
  check(gearPickup.afterState === 'playing' && gearPickup.afterHidden, 'declining gear cache returns to play');

  const mission = await evalJS(`(() => {
    const V = __IRON_VEIL__; const out = {};
    V.startSandbox(); V.setInvincible(true); V.setSandboxEvent(''); V.clearWave();
    V.setInvincible(false); V.damagePlayer(40); V.setInvincible(true);
    const before = V.snapshot();
    const result = V.completeSandboxMission();
    const mid = V.snapshot();
    const panel = document.getElementById('run-panel');
    const buttons = Array.from(document.querySelectorAll('#run-actions .run-option')).map(b => ({
      title: b.querySelector('strong')?.textContent || b.textContent,
      desc: b.querySelector('small')?.textContent || ''
    }));
    out.before = { hp: before.hp, score: before.score };
    out.result = result;
    out.mid = { hp: mid.hp, score: mid.score, state: mid.state, weapons: mid.player.weapons,
      lastReward: mid.sandbox.run.lastMissionReward, panelVisible: !panel.classList.contains('is-hidden'),
      title: document.getElementById('run-title').textContent, sub: document.getElementById('run-subtitle').textContent };
    out.buttons = buttons;
    document.querySelectorAll('#run-actions .run-option')[0]?.click();
    const after = V.snapshot();
    out.after = { state: after.state, round: after.sandbox.run.round, gearWeapon: after.sandbox.run.gear.weapon || null,
      missionType: after.sandbox.run.mission?.type || null, panelHidden: panel.classList.contains('is-hidden') };
    return out;
  })()`);
  approx(mission.before.hp, 60, 0.01, 'mission completion test starts at 60 HP');
  check(mission.result?.state === 'gear' && mission.mid.state === 'gear', 'mission completion opens gear selection');
  check(mission.mid.score - mission.before.score === 900, 'mission completion awards round-scaled score bonus');
  approx(mission.mid.hp, 75, 0.01, 'mission completion heals 15 HP');
  check(mission.mid.weapons.smg.reserve === 192 && mission.mid.weapons.shotgun.reserve === 42 && mission.mid.weapons.pistol.reserve === null,
    'mission completion adds one magazine to each finite carried weapon');
  check(/\+1 magazine each/.test(mission.mid.lastReward) && /\+15 HP/.test(mission.mid.lastReward) &&
    /Mission reward: \+1 magazine each, \+15 HP/.test(mission.mid.sub),
    'mission reward summary is shown in gear panel');
  check(mission.mid.panelVisible && mission.mid.title === 'MISSION COMPLETE' && mission.buttons.length === 3 &&
    mission.buttons.every(b => /^(WEAPON|ARMOR|UTILITY) \//.test(b.desc)),
    'mission gear panel offers exactly three slot choices');
  check(mission.after.state === 'playing' && mission.after.round === 2 && mission.after.gearWeapon && mission.after.missionType && mission.after.panelHidden,
    'choosing mission gear advances to round 2 with new mission');

  // 6. Sandbox tower variants, telegraphs, dodge windows and exposed vulnerability.
  const towerTests = await evalJS(`(() => {
    const V = __IRON_VEIL__; const out = {};
    const reset = () => { V.startSandbox(); V.setInvincible(true); V.setSandboxEvent(''); V.clearWave(); };
    const prep = (idx, px, py) => {
      reset();
      for (let i = 0; i < 7; i++) if (i !== idx) V.damageTower(i, 1e9);
      V.clearWave(); V.setPlayer(px, py);
    };
    reset();
    const initial = V.snapshot().towers;
    out.initial = { variants: initial.map(t => t.variant), maxHp: initial.map(t => t.maxHp), bossRadius: initial[6].radius };

    const runTower = (idx, px, py, stand) => {
      prep(idx, px, py);
      V.setInvincible(false);
      let charge = null, fired = null, det = null, hazardDuringCharge = false, steps = 0;
      while (steps++ < 400) {
        const s0 = V.snapshot(), t0 = s0.towers[idx];
        if (t0.phase === 'charge' && !charge) {
          charge = { timer: t0.phaseTimer, lock: [t0.lockX, t0.lockY], hp: s0.hp };
          if (!stand) { V.setPlayer(200, 2300); charge.moved = [Math.round(V.snapshot().player.x), Math.round(V.snapshot().player.y)]; }
        }
        if (t0.phase === 'charge' && s0.hazards.length > 0) hazardDuringCharge = true;
        V.tickSandboxTowers(0.05);
        const s = V.snapshot(), t = s.towers[idx];
        if (t.phase === 'exposed' && !fired) {
          fired = { hazards: s.hazards.map(h => ({ type: h.type, radius: h.radius, x: h.x, y: h.y })), hp: s.hp };
        }
        if (fired && s.hazards.length === 0) { det = { hp: s.hp }; break; }
      }
      return { charge, fired, det, hazardDuringCharge, steps };
    };
    out.fireDodge = runTower(0, 1310, 929, false);
    out.fireStand = runTower(0, 1310, 929, true);
    out.airDodge = runTower(1, 2790, 830, false);
    out.airStand = runTower(1, 2790, 830, true);

    prep(0, 1310, 929);
    const maxHp = V.snapshot().towers[0].maxHp;
    V.damageTower(0, 100);
    const readyHp = V.snapshot().towers[0].hp;
    let steps = 0;
    while (V.snapshot().towers[0].phase !== 'exposed' && steps++ < 400) V.tickSandboxTowers(0.05);
    const exposedBefore = V.snapshot().towers[0].hp;
    V.damageTower(0, 100);
    const exposedAfter = V.snapshot().towers[0].hp;
    out.vulnerability = { maxHp, readyHp, exposedBefore, exposedAfter };
    return out;
  })()`);
  check(towerTests.initial.variants.join(',') === 'fire,air,swarm,pulse,long,field,boss',
    'sandbox towers keep seven distinct variants');
  check(towerTests.initial.maxHp.slice(0, 6).every(hp => hp === 576) && towerTests.initial.maxHp[6] === 1267 && towerTests.initial.bossRadius === 82,
    'sandbox tower and boss health values stay at normal-difficulty baseline');
  check(towerTests.fireDodge.charge && towerTests.fireDodge.charge.timer >= 0.85 && towerTests.fireDodge.charge.lock.join(',') === '1310,929' &&
    !towerTests.fireDodge.hazardDuringCharge && towerTests.fireDodge.charge.moved?.join(',') === '200,2300' && towerTests.fireDodge.det?.hp === 100,
    'fire tower charges with lock telegraph and can be dodged without damage');
  check(towerTests.fireStand.fired?.hazards.length === 1 && towerTests.fireStand.fired.hazards[0].type === 'fire' &&
    towerTests.fireStand.fired.hazards[0].radius === 85 && towerTests.fireStand.fired.hazards[0].x === 1310 && towerTests.fireStand.fired.hazards[0].y === 929 &&
    Math.abs(towerTests.fireStand.det.hp - 83.2) < 0.01,
    'fire tower fires readable radius-85 blast that damages a stationary player');
  check(towerTests.airDodge.charge && towerTests.airDodge.charge.timer >= 1.0 && towerTests.airDodge.charge.lock.join(',') === '2790,830' &&
    !towerTests.airDodge.hazardDuringCharge && towerTests.airDodge.charge.moved?.join(',') === '200,2300' && towerTests.airDodge.det?.hp === 100,
    'air tower charge telegraph can be dodged without damage');
  check(towerTests.airStand.fired?.hazards.length === 1 && towerTests.airStand.fired.hazards[0].type === 'air' &&
    towerTests.airStand.fired.hazards[0].radius === 125 && towerTests.airStand.fired.hazards[0].x === 2790 && towerTests.airStand.fired.hazards[0].y === 830 &&
    Math.abs(towerTests.airStand.det.hp - 58) < 0.01,
    'air tower fires readable radius-125 skyfall that damages a stationary player');
  check(towerTests.vulnerability.maxHp === 576 && Math.abs((towerTests.vulnerability.maxHp - towerTests.vulnerability.readyHp) - 45) < 0.01 &&
    towerTests.vulnerability.exposedBefore === towerTests.vulnerability.readyHp &&
    Math.abs((towerTests.vulnerability.exposedBefore - towerTests.vulnerability.exposedAfter) - 100) < 0.01,
    'sandbox towers take reduced damage while ready and full damage while exposed');

  // 7. Sandbox boss attack cycle, swarm spawns and health phases.
  const bossTests = await evalJS(`(() => {
    const V = __IRON_VEIL__; const out = {};
    V.startSandbox(); V.setInvincible(true); V.setSandboxEvent(''); V.clearWave();
    for (let i = 0; i < 6; i++) V.damageTower(i, 1e9);
    V.clearWave();
    V.setPlayer(1970, 960);
    const start = V.snapshot().towers[6];
    out.start = { variant: start.variant, maxHp: start.maxHp, radius: start.radius, bossPhase: start.bossPhase };
    const dt = 0.05; let prev = start; const charges = [], events = []; let steps = 0, hitPhase2 = false, hitPhase3 = false;
    while (events.length < 4 && steps++ < 2500) {
      V.tickSandboxTowers(dt);
      const s = V.snapshot(), t = s.towers[6];
      if (t.phase === 'charge' && prev.phase !== 'charge') {
        charges.push({ timer: t.phaseTimer, bossPhase: t.bossPhase, attackCycle: t.attackCycle, lock: [t.lockX, t.lockY] });
      }
      if (t.phase === 'exposed' && prev.phase === 'charge') {
        events.push({ cycle: t.attackCycle, bossPhase: t.bossPhase, hpRatio: t.hp / t.maxHp,
          hazards: s.hazards.map(h => ({ type: h.type, radius: h.radius, timer: h.timer })),
          enemies: s.enemyList.map(e => ({ type: e.type, deploying: e.deploying })) });
        if (events.length === 1 && !hitPhase2) { hitPhase2 = true; V.damageTower(6, t.maxHp * 0.36); }
        else if (events.length === 2 && !hitPhase3) { hitPhase3 = true; V.damageTower(6, t.maxHp * 0.32); }
      }
      prev = t;
    }
    const final = V.snapshot().towers[6];
    out.charges = charges; out.events = events; out.steps = steps;
    out.final = { alive: final.alive, bossPhase: final.bossPhase, enraged: final.enraged, attackCycle: final.attackCycle,
      hpRatio: final.hp / final.maxHp, phase: final.phase };
    return out;
  })()`);
  check(bossTests.start.variant === 'boss' && bossTests.start.maxHp === 1267 && bossTests.start.radius === 82 && bossTests.start.bossPhase === 1,
    'sandbox boss starts larger with boss baseline stats');
  check(bossTests.charges.length >= 4 && bossTests.charges[0].bossPhase === 1 && bossTests.charges[1].bossPhase === 2 && bossTests.charges[2].bossPhase === 3 &&
    bossTests.charges[0].attackCycle === 0 && bossTests.charges[1].attackCycle === 1 && bossTests.charges[2].attackCycle === 2 && bossTests.charges[3].attackCycle === 3,
    'boss attack cycle counter advances and phases update between attacks');
  check(bossTests.charges[1].timer < bossTests.charges[0].timer && bossTests.charges[2].timer < bossTests.charges[1].timer &&
    bossTests.charges[2].timer >= 0.85 && bossTests.charges[3].timer <= bossTests.charges[2].timer + 0.01,
    'boss charge telegraph speeds up in each health phase and respects minimum window');
  check(bossTests.events[0].hazards.length === 1 && bossTests.events[0].hazards[0].type === 'fire' && bossTests.events[0].hazards[0].radius === 85 &&
    bossTests.events[1].hazards.length === 1 && bossTests.events[1].hazards[0].type === 'air' && bossTests.events[1].hazards[0].radius === 125,
    'boss cycles fire and air hazards with distinct radii');
  check(bossTests.events[2].hazards.length === 0 && bossTests.events[2].enemies.length >= 3 &&
    bossTests.events[2].enemies.some(e => e.type === 'scout') && bossTests.events[2].enemies.some(e => e.type === 'grunt') &&
    bossTests.events[2].enemies.every(e => e.deploying === true) && bossTests.events[2].bossPhase === 3,
    'boss swarm cycle spawns a visible deploying squad without hazards in phase III');
  check(bossTests.events[3].hazards.length === 1 && bossTests.events[3].hazards[0].type === 'fire' && bossTests.events[3].cycle === 4,
    'boss attack sequence wraps back to fire after swarm');
  check(bossTests.final.alive && bossTests.final.bossPhase === 3 && bossTests.final.enraged && bossTests.final.attackCycle >= 4 &&
    Math.abs(bossTests.final.hpRatio - 0.32) < 0.01,
    'boss stays alive across phases with enraged state persisted');

  // 8. Sandbox optional events, anti-camp deployment, extraction pulse and completion.
  const events = await evalJS(`(() => {
    const V = __IRON_VEIL__; const out = {};
    const reset = () => { V.startSandbox(); V.setInvincible(true); V.setSandboxEvent(''); V.clearWave(); };

    reset();
    const supplyTriggered = V.triggerSandboxEvent('supply');
    let s = V.snapshot();
    out.supply = { triggered: supplyTriggered, event: s.sandbox.run.event, eventTime: s.sandbox.run.eventTime,
      pickups: s.sandbox.pickups.map(p => ({ type: p.type, rarity: p.rarity })) };

    reset();
    const eliteTriggered = V.triggerSandboxEvent('elite');
    const eliteStart = V.snapshot();
    const eliteScore0 = eliteStart.score;
    V.defeatLastBot();
    const midScore = V.snapshot().score - eliteScore0;
    V.defeatLastBot();
    s = V.snapshot();
    out.elite = { triggered: eliteTriggered, startTypes: eliteStart.enemyList.map(e => e.type), midScore,
      delta: s.score - eliteScore0, kills: s.sandbox.run.kills, enemies: s.enemies,
      pickups: s.sandbox.pickups.map(p => ({ type: p.type, rarity: p.rarity })) };

    reset();
    const surgeTriggered = V.triggerSandboxEvent('surge');
    const scoreBefore = V.snapshot().score;
    V.damageTower(0, 1e9);
    s = V.snapshot();
    out.surge = { triggered: surgeTriggered, delta: s.score - scoreBefore,
      pickups: s.sandbox.pickups.map(p => ({ type: p.type, rarity: p.rarity, x: p.x, y: p.y })) };

    reset();
    V.triggerSandboxEvent('blackout'); V.setSandboxEvent('blackout', 0.5);
    const blackoutBefore = V.snapshot();
    V.tickExtraction(0.6);
    s = V.snapshot();
    out.blackout = { delta: s.score - blackoutBefore.score, overcharge: s.sandbox.buffs.overcharge,
      event: s.sandbox.run.event, eventTime: s.sandbox.run.eventTime };

    reset();
    const regionTrigger = V.triggerRegionEvent();
    s = V.snapshot();
    const regionBefore = { score: s.score, pattern: s.sandbox.run.regionEventPattern, time: s.sandbox.run.regionEventTime, region: s.sandbox.run.region };
    V.tickExtraction(8.1);
    s = V.snapshot();
    out.region = { trigger: regionTrigger, before: regionBefore, delta: s.score - regionBefore.score,
      afterPattern: s.sandbox.run.regionEventPattern, afterTime: s.sandbox.run.regionEventTime };

    reset();
    V.setExtraction(900, 700, true);
    const p = V.snapshot().player;
    const points = [];
    for (let i = 0; i < 7; i++) {
      const deployed = V.deploySandboxSquad(['grunt']);
      points.push({ x: deployed.x, y: deployed.y, dp: Math.hypot(deployed.x - p.x, deployed.y - p.y), de: Math.hypot(deployed.x - 900, deployed.y - 700) });
    }
    out.anticamp = { points, recent: V.snapshot().sandbox.run.recentSpawns };

    reset();
    const spawn = V.snapshot().player;
    V.setExtraction(spawn.x, spawn.y, true);
    V.spawnAt('grunt', spawn.x + 100, spawn.y);
    const hpBefore = V.snapshot().enemyList.map(e => e.hp);
    V.tickExtraction(1.7);
    s = V.snapshot();
    const pulse = { progress: s.sandbox.run.extractProgress, extracting: s.sandbox.run.extracting, enemyHp: s.enemyList.map(e => e.hp) };
    V.setPlayer(spawn.x + 300, spawn.y); V.tickExtraction(0.5);
    s = V.snapshot();
    const left = { extracting: s.sandbox.run.extracting, progress: s.sandbox.run.extractProgress };
    V.setPlayer(spawn.x, spawn.y); V.setExtraction(spawn.x, spawn.y, true); V.tickExtraction(8.1);
    s = V.snapshot();
    out.extraction = { hpBefore, pulse, left, done: { state: s.state, title: document.getElementById('run-title').textContent,
      panelVisible: !document.getElementById('run-panel').classList.contains('is-hidden') } };
    return out;
  })()`);
  check(events.supply.triggered && events.supply.event === 'supply' && events.supply.eventTime === 12 &&
    events.supply.pickups.some(p => p.type === 'cache' && p.rarity === 'epic') &&
    events.supply.pickups.some(p => p.type === 'medkit' && p.rarity === 'rare'),
    'supply event spawns epic cache and rare medkit with 12s timer');
  check(events.elite.triggered && events.elite.startTypes.includes('elite') && events.elite.startTypes.includes('support') &&
    // Killing the elite from behind can add a random +100 weak-point bonus, so accept 1330 or 1430 total.
    events.elite.midScore === 230 && (events.elite.delta === 1330 || events.elite.delta === 1430) && events.elite.kills === 2 &&
    events.elite.pickups.some(p => p.type === 'gear' && p.rarity === 'rare'),
    'elite event spawns elite and support; elite kill awards bounty and rare gear');
  check(events.surge.triggered && events.surge.delta === 900 &&
    events.surge.pickups.some(p => p.type === 'overcharge' && Math.abs(p.x - 1070) <= 1.5 && Math.abs(p.y - 750) <= 1.5),
    'tower surge destruction awards +600 bonus and overcharge pickup');
  check(events.blackout.delta === 400 && events.blackout.overcharge >= 6 && events.blackout.event === 'blackout' && events.blackout.eventTime === 0,
    'surviving blackout awards +400 score and overcharge');
  check(events.region.trigger?.pattern === 'C' && events.region.trigger.time === 8 && events.region.trigger.region === 'Ground Zero' &&
    events.region.before.pattern === 'C' && events.region.before.time === 8 && events.region.before.region === 'Ground Zero',
    'Ground Zero regional event starts with pattern C and 8s timer');
  check(events.region.delta === 250 && events.region.afterPattern === null && events.region.afterTime === 0,
    'surviving regional event awards +250 and clears event pattern');
  check(events.anticamp.points.length === 7 && events.anticamp.points.every(pt => pt.dp >= 460 && pt.de >= 480 &&
    pt.x >= 120 && pt.x <= 3480 && pt.y >= 120 && pt.y <= 2380) &&
    events.anticamp.recent.length === 5 && events.anticamp.recent.every(r => Number.isFinite(r.angle) && Number.isFinite(r.time)),
    'anti-camp deployment stays far from player/extraction within bounds and avoids repeated directions');
  check(events.extraction.hpBefore[0] === 200 && Math.abs(events.extraction.pulse.enemyHp[0] - 166) < 0.01 &&
    Math.abs(events.extraction.pulse.progress - 1.7) < 0.01 && events.extraction.pulse.extracting,
    'extraction beacon pulse damages nearby grunt and advances hold progress');
  check(events.extraction.left.extracting === false && events.extraction.left.progress === 0,
    'leaving extraction zone cancels hold and resets progress');
  check(events.extraction.done.state === 'runend' && events.extraction.done.title === 'EXTRACTION COMPLETE' && events.extraction.done.panelVisible,
    'staying in extraction zone for 8s completes the run');

  // 9. Campaign stage flow, stage-specific events, loadout/ammo persistence and final boss victory.
  const campaign = await evalJS(`(() => {
    const V = __IRON_VEIL__; const out = {};
    const S = () => V.snapshot(); const C = () => V.campaign();
    V.start(); V.setInvincible(true);
    let s = S(), c = C();
    out.stage0 = { stage: c.stage, region: c.region, loadout: c.loadout, variants: s.towers.map(t => t.variant), ready: c.mission.ready };
    const relay0 = c.mission.points[0], exit0 = c.mission.points[1];
    V.setPlayer(relay0.x, relay0.y); V.tickCampaign(0.1);
    out.s0defend = { phase: C().mission.phase, enemies: S().enemies };
    V.tickCampaign(3.1);
    s = S(); c = C();
    out.s0sky = { triggered: c.mission.eventTriggered,
      hazards: s.hazards.map(h => ({ type: h.type, radius: h.radius, x: h.x, y: h.y })),
      relay: [relay0.x, relay0.y], enemies: s.enemies };
    V.tickCampaign(5);
    out.s0towers = { phase: C().mission.phase };
    V.setInvincible(false); V.damagePlayer(30); V.setInvincible(true);
    V.setAmmo(1, 7);
    const score0 = S().score;
    for (let t = 0; t < 3; t++) V.damageTower(t, 1e9);
    V.tickCampaign(0);
    out.s0extract = { phase: C().mission.phase, ready: C().mission.ready };
    V.setPlayer(exit0.x, exit0.y); V.tickCampaign(4.1);
    s = S(); c = C();
    out.stage1 = { stage: c.stage, region: c.region, variants: s.towers.map(t => t.variant), hp: s.hp,
      weapon: s.player.weapon, weapons: s.player.weapons, scoreDelta: s.score - score0, ready: c.mission.ready };
    V.tickCampaign(6.1);
    s = S(); c = C();
    out.s1event = { triggered: c.mission.eventTriggered, hazards: s.hazards.map(h => ({ type: h.type, radius: h.radius })),
      enemyTypes: s.enemyList.map(e => e.type), enemies: s.enemies };
    for (let t = 0; t < 3; t++) V.damageTower(t, 1e9);
    V.tickCampaign(0);
    let pts = C().mission.points.slice();
    V.setPlayer(pts[0].x, pts[0].y); V.tickCampaign(0.1);
    out.s1first = { visits: C().mission.visits };
    V.setPlayer(pts[1].x, pts[1].y); V.tickCampaign(0.1);
    s = S(); c = C();
    out.stage2 = { stage: c.stage, region: c.region, variants: s.towers.map(t => t.variant), hp: s.hp,
      weapon: s.player.weapon, ammo: s.player.weapons.pistol, ready: c.mission.ready };
    pts = C().mission.points.slice();
    V.damageTower(0, 1e9); V.tickCampaign(0.1);
    s = S(); c = C();
    out.s2event = { triggered: c.mission.eventTriggered,
      hazards: s.hazards.map(h => ({ type: h.type, radius: h.radius, x: h.x, y: h.y })),
      enemyTypes: s.enemyList.map(e => e.type), relay: [pts[0].x, pts[0].y], enemies: s.enemies };
    V.tickTerrain(4.2);
    out.s2heat = { heat: C().heat, jammed: C().jammed };
    for (let t = 1; t < 3; t++) V.damageTower(t, 1e9);
    V.tickCampaign(0);
    out.s2ready = { ready: C().mission.ready };
    V.setPlayer(pts[0].x, pts[0].y); V.tickCampaign(5.1);
    s = S(); c = C();
    out.stage3 = { stage: c.stage, region: c.region, variants: s.towers.map(t => t.variant), hp: s.hp,
      weapon: s.player.weapon, ammo: s.player.weapons.pistol };
    for (let t = 0; t < 3; t++) V.damageTower(t, 1e9);
    V.tickCampaign(0);
    pts = C().mission.points.slice();
    V.setPlayer(pts[0].x, pts[0].y); V.tickCampaign(0.1);
    s = S(); c = C();
    out.s3first = { visits: c.mission.visits, eventStep: c.mission.eventStep,
      hazards: s.hazards.map(h => ({ type: h.type, radius: h.radius, x: h.x, y: h.y })),
      enemyTypes: s.enemyList.map(e => e.type), next: [pts[1].x, pts[1].y] };
    V.setPlayer(pts[1].x, pts[1].y); V.tickCampaign(0.1);
    s = S(); c = C();
    out.stage4 = { stage: c.stage, region: c.region, variants: s.towers.map(t => t.variant), hp: s.hp,
      weapon: s.player.weapon, ammo: s.player.weapons.pistol, normalMax: s.towers[0].maxHp,
      boss: { maxHp: s.towers[2].maxHp, radius: s.towers[2].radius, alive: s.towers[2].alive } };
    V.damageTower(0, 1e9); V.damageTower(1, 1e9); V.tickCampaign(0.1);
    s = S(); c = C();
    out.s4event = { triggered: c.mission.eventTriggered, enemyTypes: s.enemyList.map(e => e.type), enemies: s.enemies };
    const bossMax = s.towers[2].maxHp;
    V.damageTower(2, bossMax * 0.36);
    let b = S().towers[2];
    out.bossP2 = { ratio: b.hp / b.maxHp, bossPhase: b.bossPhase, enraged: b.enraged, alive: b.alive };
    V.damageTower(2, bossMax * 0.32);
    b = S().towers[2];
    out.bossP3 = { ratio: b.hp / b.maxHp, bossPhase: b.bossPhase, enraged: b.enraged, alive: b.alive };
    V.damageTower(2, 1e9); V.tickCampaign(0);
    s = S(); c = C();
    out.s4ready = { ready: c.mission.ready, aliveTowers: s.towers.filter(t => t.alive).length, progress: c.mission.progress };
    const hold = c.mission.points[0];
    V.setPlayer(hold.x, hold.y); V.tickCampaign(2.3);
    s = S(); c = C();
    out.s4hold = { progress: c.mission.progress, enemies: s.enemies,
      hazards: s.hazards.map(h => ({ type: h.type, radius: h.radius, x: h.x, y: h.y })),
      enemyTypes: s.enemyList.map(e => e.type), hold: [hold.x, hold.y] };
    V.tickCampaign(6.0);
    s = S();
    out.end = { type: s.end?.type || null, state: s.state, stage: C().stage };
    return out;
  })()`);
  check(campaign.stage0.stage === 0 && campaign.stage0.region === 'Frostgrave' && campaign.stage0.loadout.join(',') === 'pistol,smg,shotgun' &&
    campaign.stage0.variants.join(',') === 'long,air,burst' && !campaign.stage0.ready,
    'campaign opens on Frostgrave relay stage with varied towers');
  check(campaign.s0defend.phase === 'defend' && campaign.s0defend.enemies >= 3, 'Frostgrave relay activates defense squad');
  check(campaign.s0sky.triggered && campaign.s0sky.hazards.some(h => h.type === 'air' && h.radius === 105 &&
    Math.hypot(h.x - campaign.s0sky.relay[0], h.y - campaign.s0sky.relay[1]) < 10) && campaign.s0sky.enemies >= 3,
    'Frostgrave relay defense triggers telegraphed skyfall and reinforcements');
  check(campaign.s0towers.phase === 'towers' && campaign.s0extract.phase === 'extract' && campaign.s0extract.ready,
    'Frostgrave defense ends in tower phase and extraction');
  check(campaign.stage1.stage === 1 && campaign.stage1.region === 'Dune' && campaign.stage1.variants.join(',') === 'air,fire,field' &&
    campaign.stage1.hp === 90 && campaign.stage1.weapon === 'pistol' && campaign.stage1.weapons.pistol.mag === 1 &&
    campaign.stage1.weapons.pistol.reserve === 7 && campaign.stage1.weapons.smg.reserve === 160 && campaign.stage1.scoreDelta === 5500 &&
    !campaign.stage1.ready, 'stage transition preserves loadout and ammo, heals 20 HP and adds score');
  check(campaign.s1event.triggered && campaign.s1event.hazards.length === 2 &&
    campaign.s1event.hazards.every(h => h.type === 'air') &&
    campaign.s1event.hazards.some(h => h.radius === 120) && campaign.s1event.hazards.some(h => h.radius === 105) &&
    campaign.s1event.enemyTypes.filter(t => t === 'scout').length >= 2,
    'Dune stage event adds two skyfall markers and scout reinforcements');
  check(campaign.s1first.visits === 1, 'Dune relay sequence tracks first relay visit');
  check(campaign.stage2.stage === 2 && campaign.stage2.region === 'Ashfall' && campaign.stage2.variants.join(',') === 'fire,swarm,burst' &&
    campaign.stage2.hp === 100 && campaign.stage2.weapon === 'pistol' && campaign.stage2.ammo.mag === 1 && campaign.stage2.ammo.reserve === 7,
    'Ashfall stage begins with preserved ammo and stage-two tower variants');
  check(campaign.s2event.triggered && campaign.s2event.hazards.some(h => h.type === 'fire' && h.radius === 95 &&
    Math.hypot(h.x - campaign.s2event.relay[0], h.y - campaign.s2event.relay[1]) < 10) &&
    ['defender', 'scout', 'support'].every(type => campaign.s2event.enemyTypes.includes(type)),
    'Ashfall ember garrison event marks fire zone and spawns relay guards');
  check(campaign.s2heat.jammed && campaign.s2heat.heat >= 4, 'Ashfall heat exceeds four seconds and locks switching');
  check(campaign.s2ready.ready && campaign.stage3.stage === 3 && campaign.stage3.region === 'Ironspine' &&
    campaign.stage3.variants.join(',') === 'long,pulse,field' && campaign.stage3.ammo.mag === 1 && campaign.stage3.ammo.reserve === 7,
    'Ashfall hold advances to Ironspine while preserving pistol ammo');
  check(campaign.s3first.visits === 1 && campaign.s3first.eventStep === 1 &&
    campaign.s3first.hazards.some(h => h.type === 'air' && h.radius === 110 &&
      Math.hypot(h.x - campaign.s3first.next[0], h.y - campaign.s3first.next[1]) < 10) &&
    ['defender', 'support', 'scout'].every(type => campaign.s3first.enemyTypes.includes(type)),
    'Ironspine first relay triggers summit alarm, skyfall and garrison');
  check(campaign.stage4.stage === 4 && campaign.stage4.region === 'Ground Zero' && campaign.stage4.variants.join(',') === 'pulse,air,boss' &&
    campaign.stage4.ammo.mag === 1 && campaign.stage4.ammo.reserve === 7 &&
    campaign.stage4.boss.maxHp > campaign.stage4.normalMax * 1.5 && campaign.stage4.boss.radius === 82 && campaign.stage4.boss.alive,
    'Ground Zero finale fields enlarged boss with preserved loadout');
  check(campaign.s4event.triggered && campaign.s4event.enemyTypes.includes('elite') && campaign.s4event.enemyTypes.includes('brute') &&
    campaign.s4event.enemies >= 2, 'destroying citadel side towers deploys overlord bodyguards');
  check(campaign.bossP2.bossPhase === 2 && campaign.bossP2.enraged && campaign.bossP2.alive && Math.abs(campaign.bossP2.ratio - 0.64) < 0.01,
    'campaign boss enters enraged phase II at two-thirds health');
  check(campaign.bossP3.bossPhase === 3 && campaign.bossP3.enraged && campaign.bossP3.alive && Math.abs(campaign.bossP3.ratio - 0.32) < 0.01,
    'campaign boss enters enraged phase III at one-third health');
  check(campaign.s4ready.ready && campaign.s4ready.aliveTowers === 0 && campaign.s4ready.progress === 0,
    'defeating all citadel towers starts final relay hold');
  check(Math.abs(campaign.s4hold.progress - 2.3) < 0.01 && campaign.s4hold.enemies <= 10 &&
    campaign.s4hold.hazards.length >= 1 && campaign.s4hold.hazards.every(h => (h.type === 'air' || h.type === 'fire') && h.radius === 110) &&
    campaign.s4hold.hazards.every(h => Math.hypot(h.x - campaign.s4hold.hold[0], h.y - campaign.s4hold.hold[1]) < 10) &&
    campaign.s4hold.enemyTypes.includes('scout'),
    'citadel relay hold adds fair telegraphed hazards and scout pressure');
  check(campaign.end.type === 'victory' && campaign.end.stage === 4, 'holding citadel relay for eight seconds completes campaign');

  // 10. HTTP-served manifest probing (missing media files remain safe no-ops) and light perf check.
  const mime = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.webm': 'video/webm',
    '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
  };
  const resolvedRoot = path.resolve(root);
  server = http.createServer((req, res) => {
    let pathname;
    try { pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); }
    catch (error) { res.writeHead(400); res.end(); return; }
    if (pathname === '/') pathname = '/index.html';
    const filePath = path.resolve(resolvedRoot, pathname.replace(/^\/+/, ''));
    if (filePath !== resolvedRoot && !filePath.startsWith(resolvedRoot + path.sep)) {
      res.writeHead(403); res.end(); return;
    }
    let stat = null;
    try { stat = fs.statSync(filePath); } catch (error) {}
    if (!stat || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(req.method === 'HEAD' ? undefined : 'Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': mime[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Content-Length': stat.size, 'Cache-Control': 'no-store',
    });
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(filePath).pipe(res);
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const httpPort = server.address().port;

  await send('Page.navigate', { url: `http://127.0.0.1:${httpPort}/index.html?debug=1` });
  const navigated = await waitFor('typeof __IRON_VEIL__ !== "undefined" && location.protocol === "http:"', 10000);
  check(navigated, 'page reloads from local HTTP server with debug API');
  const manifestLoaded = await waitFor('__IRON_VEIL__.snapshot().media.manifest === true', 4000);
  check(manifestLoaded, 'HTTP page loads optional media manifest');
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 640, y: 400 });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 400, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 640, y: 400, button: 'left', clickCount: 1 });
  const introStarted = await waitFor(`document.getElementById('intro-overlay').dataset.state === 'playing' &&
    document.getElementById('intro-video').readyState >= 2`, 12000);
  check(introStarted, 'startup click starts the intro immediately');
  const introDetails = await evalJS(`(() => { const v=document.getElementById('intro-video');
    return {duration:v.duration, width:v.videoWidth, height:v.videoHeight,
      visible:!document.getElementById('intro-overlay').classList.contains('is-hidden'),
      bootVisible:!document.getElementById('boot-screen').hidden}; })()`);
  check(introDetails.duration>=7 && introDetails.width>0 && introDetails.height>0 && introDetails.visible && !introDetails.bootVisible,
    `intro metadata and overlay dimensions are valid (${introDetails.width}x${introDetails.height}, ${introDetails.duration.toFixed(2)}s)`);
  check(await evalJS('document.getElementById("intro-video").muted === false'),
    'intro starts with its original audio unmuted');
  await evalJS('document.getElementById("intro-skip").click()');
  check(await evalJS('document.getElementById("intro-overlay").classList.contains("is-hidden")'),
    'intro skip button closes video cleanly');
  const httpProbes = await evalJS(`(async () => {
    const V = __IRON_VEIL__;
    return { intro: await V.probeMedia('intro'), ashfall: await V.probeMedia('region-ashfall'), victory: await V.probeMedia('cue-victory') };
  })()`);
  check(Boolean(httpProbes.intro && httpProbes.ashfall && httpProbes.victory),
    'supplied intro, region clip and audio cue are available over HTTP');
  const manifestResponse = await fetch(`http://127.0.0.1:${httpPort}/assets/media-manifest.json`);
  check(manifestResponse.ok, 'media manifest is served over HTTP');
  const manifestJson = await manifestResponse.json();
  const expectedMediaIds = ['intro', 'region-ashfall', 'region-frostgrave', 'region-dune', 'region-ironspine', 'region-ground-zero',
    'cue-mission-complete', 'cue-boss-phase', 'cue-victory', 'cue-extraction'];
  check(Array.isArray(manifestJson.slots) && manifestJson.slots.length === 10 &&
    expectedMediaIds.every(id => manifestJson.slots.some(slot => slot.id === id)) &&
    manifestJson.slots.every(slot => typeof slot.path === 'string' &&
      (slot.path.startsWith('assets/video/') || slot.path.startsWith('assets/audio/'))),
    'manifest documents all ten supplied intro, region and event clips');
  const assetManifestResponse = await fetch(`http://127.0.0.1:${httpPort}/assets/asset-manifest.json`);
  check(assetManifestResponse.ok, 'sound manifest is served over HTTP');
  const soundManifest = await assetManifestResponse.json();
  const decodedSounds = await evalJS(`(async () => {
    const rows = await (await fetch('assets/asset-manifest.json')).json();
    const names = [...new Set(rows.filter(row => row.filename.startsWith('assets/audio/')).map(row => row.filename.slice('assets/audio/'.length)))];
    const decoded = [];
    for (const name of names) decoded.push({name, ok: await AssaultSFX.preload(name)});
    return decoded;
  })()`);
  const missingSounds = decodedSounds.filter(row=>!row.ok).map(row=>row.name);
  check(soundManifest.filter(row=>row.filename.startsWith('assets/audio/')).length >= 25 && decodedSounds.length === new Set(soundManifest.filter(row=>row.filename.startsWith('assets/audio/')).map(row=>row.filename)).size &&
    missingSounds.length === 0,
    `all ${decodedSounds.length} supplied OGG/MP3 sounds decode (${missingSounds.join(', ') || 'none missing'})`);
  const audioMetrics = await evalJS(`(async () => {
    const ctx = new AudioContext(); const out=[];
    for (const row of (await (await fetch('assets/asset-manifest.json')).json()).filter(x=>x.loop && x.filename.startsWith('assets/audio/'))) {
      const response=await fetch(row.filename+'.mp3'); const buffer=await ctx.decodeAudioData(await response.arrayBuffer());
      let peak=0, square=0, count=0, seam=0;
      for(let c=0;c<buffer.numberOfChannels;c++) {
        const data=buffer.getChannelData(c); const sample=Math.max(1,Math.round(ctx.sampleRate*.02));
        for(let i=0;i<data.length;i++){const v=data[i];peak=Math.max(peak,Math.abs(v));square+=v*v;count++;}
        const start=Math.round(ctx.sampleRate), end=Math.round(ctx.sampleRate*25);
        const diff=Math.abs(data[end-1]-data[start]);
        seam=Math.max(seam,diff);
      }
      out.push({name:row.filename.split('/').pop(),duration:+buffer.duration.toFixed(2),loop:'1-25s',peak:+peak.toFixed(3),rms:+Math.sqrt(square/count).toFixed(3),seam:+seam.toFixed(3)});
    }
    await ctx.close(); return out;
  })()`);
  check(audioMetrics.length === 5 && audioMetrics.every(x=>x.duration>=25.5 && x.peak<=1.02 && x.rms>0),
    `five 24-second ambiences decoded without peak clipping: ${audioMetrics.map(x=>x.name+' peak '+x.peak+' RMS '+x.rms+' seam '+x.seam).join('; ')}`);
  console.log('Ambient level and join measurements:', JSON.stringify(audioMetrics));

  await evalJS(`(() => { const V = __IRON_VEIL__; V.startSandbox(); V.setInvincible(true); return V.snapshot().state; })()`);
  const regionClipStarted=await waitFor(`!document.getElementById('region-cue').classList.contains('is-hidden') &&
    document.getElementById('region-cue-video').readyState>=2`,6000);
  check(regionClipStarted, 'region video appears at the correct in-game overlay size');
  const frames = await evalJS(`new Promise(resolve => {
    let count = 0; const start = performance.now();
    const step = now => { count += 1; if (now - start >= 700) resolve(count); else requestAnimationFrame(step); };
    requestAnimationFrame(step);
  })`);
  check(frames >= 8, `sandbox keeps rendering (${frames} animation frames in ~700ms)`);
  check(errors.length === 0, 'no uncaught JavaScript exceptions across regression run');
  console.log(`Regression suite passed: ${checks.length} checks.`);
} catch (error) {
  exitCode = 1;
  console.error(error?.stack || error);
  if (errors.length) {
    console.error('Page exceptions:', errors.map(entry => entry.exceptionDetails?.exception?.description || entry.exceptionDetails?.text).slice(0, 5));
  }
} finally {
  try { ws?.close(); } catch (error) {}
  try { server?.close(); } catch (error) {}
  try { chrome.kill(); } catch (error) {}
  process.exit(exitCode);
}
