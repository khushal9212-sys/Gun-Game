// Optional helper for Assault Protocol sounds. Exposes window.AssaultSFX.
(() => {
  const BASE = "assets/audio/", cache = new Map();
  let ctx, out, level = 0.7, muted = false, bed = null, bedName = null;
  function init() {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return false;
      ctx = new C(); out = ctx.createGain(); out.connect(ctx.destination); apply();
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return true;
  }
  function apply() { if (out) out.gain.value = muted ? 0 : level * 0.5; }
  async function decode(name, ext) {
    const r = await fetch(BASE + name + "." + ext);
    if (!r.ok) throw new Error(r.status);
    return { buffer: await ctx.decodeAudioData(await r.arrayBuffer()), ext };
  }
  function load(name, preferred = "ogg") {
    const key=name+"|"+preferred;
    if (!cache.has(key)) {
      const fallback=preferred==="ogg"?"mp3":"ogg";
      cache.set(key, decode(name, preferred).catch(() => decode(name, fallback)).catch(() => null));
    }
    return cache.get(key);
  }
  async function play(name, { gain = 1, rate = 1 } = {}) {
    if (muted || !init()) return;
    const a = await load(name);
    if (!a) return;
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = a.buffer; s.playbackRate.value = rate; g.gain.value = gain;
    s.connect(g); g.connect(out); s.start();
  }
  function stopBed() {
    if (!bed) return;
    bed.g.gain.setTargetAtTime(0, ctx.currentTime, 0.4); bed.s.stop(ctx.currentTime + 2); bed = null;
  }
  async function ambient(region) {
    const name = region ? region.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-ambient" : null;
    if (name === bedName || !init()) return;
    bedName = name; stopBed();
    if (!name) return;
    const a = await load(name, "mp3");
    if (!a || bedName !== name) return;
    stopBed();
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = a.buffer; s.loop = true;
    if (a.ext === "mp3") { s.loopStart = 1; s.loopEnd = 25; }
    g.gain.setValueAtTime(0, ctx.currentTime); g.gain.setTargetAtTime(0.7, ctx.currentTime, 0.6);
    s.connect(g); g.connect(out); s.start(0, s.loopStart);
    bed = { s, g };
  }
  window.AssaultSFX = { play, ambient, async preload(name) { if (!init()) return false; return Boolean(await load(name)); },
    setLevel(v, m) { level = v; muted = !!m; apply(); } };
})();
