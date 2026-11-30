// Sound effects for the Simulator tab (Shot, Break and Play), made in code with the browser's Web Audio engine: no
// recordings, so they cost nothing, work offline and each hit sounds a little different. Logging real shots stays silent.
/* ---------- sound ---------- */
let sndCtx = null, sndMaster = null, sndNoise = null, sndEnds = [];
const SND_MAX = 8;                                       // sounds at once; the quietest are dropped past that
const soundOn = () => settings.sound === true;          // starts off: phones block sound until a tap, and a club is quiet
const sndVolume = () => settings.volume == null ? .8 : Math.max(0, Math.min(1, +settings.volume));
/* the audio engine is made (or woken) inside a tap, which phones require before they play anything */
function sndInit() {
  if (sndCtx) { if (sndCtx.state === "suspended") sndCtx.resume().catch(() => {}); return sndCtx; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
  try { sndCtx = new AC(); } catch (e) { return null; }
  sndMaster = sndCtx.createGain(); sndMaster.gain.value = sndVolume();
  /* a gentle limiter, so twenty balls meeting on the break don't clip */
  const lim = sndCtx.createDynamicsCompressor();
  lim.threshold.value = -12; lim.knee.value = 6; lim.ratio.value = 8; lim.attack.value = .002; lim.release.value = .1;
  sndMaster.connect(lim); lim.connect(sndCtx.destination);
  const n = sndCtx.sampleRate, buf = sndCtx.createBuffer(1, n, n), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  sndNoise = buf;
  return sndCtx;
}
function sndSetVolume() { if (sndMaster) sndMaster.gain.value = sndVolume(); }
/* loudness from impact speed (in/s) on a log curve, like hearing: silent below lo, full at hi */
function sndLevel(v, lo, hi) { return !(v > lo) ? 0 : Math.min(1, Math.log(v / lo) / Math.log(hi / lo)); }
const jit = k => 1 + (Math.random() * 2 - 1) * k;      // a little variety, so no two hits are identical
/* room for one more sound lasting dur seconds? */
function sndVoice(at, dur) {
  sndEnds = sndEnds.filter(e => e > sndCtx.currentTime);
  if (sndEnds.length >= SND_MAX) return false;
  sndEnds.push(at + dur); return true;
}
/* building blocks: a pitched ping (sine or triangle, optionally sliding) and a filtered burst of noise, each with a
   near-instant attack and an exponential fall to silence */
function sndTone(at, f0, f1, dur, gain, type = "sine") {
  const o = sndCtx.createOscillator(), g = sndCtx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, at); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(Math.max(gain, .0002), at + .0015); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g); g.connect(sndMaster); o.start(at); o.stop(at + dur + .02);
}
function sndHiss(at, dur, gain, kind, freq, q = 1) {
  const s = sndCtx.createBufferSource(), f = sndCtx.createBiquadFilter(), g = sndCtx.createGain();
  s.buffer = sndNoise; f.type = kind; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(Math.max(gain, .0002), at + .001); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  s.connect(f); f.connect(g); g.connect(sndMaster); s.start(at, Math.random() * .8); s.stop(at + dur + .02);
}
/* ball on ball: a sharp, high clack; a gentle kiss is a soft tick */
function sndClack(at, lv) {
  if (!sndVoice(at, .07)) return;
  const g = .15 + .85 * lv, f = 2700 * jit(.06) * (.9 + .2 * lv);
  sndTone(at, f, f * .97, .03 + .035 * lv, .55 * g);
  sndTone(at, f * 1.62, f * 1.58, .018 + .02 * lv, .22 * g);
  sndHiss(at, .01 + .008 * lv, .45 * g, "bandpass", 4200 * jit(.1), 1.1);
}
/* ball on cushion: a low, muffled thud */
function sndThud(at, lv) {
  if (!sndVoice(at, .12)) return;
  const g = .2 + .8 * lv;
  sndTone(at, 150 * jit(.08), 85, .09 + .04 * lv, .8 * g);
  sndHiss(at, .05, .3 * g, "lowpass", 700, .7);
}
/* jaw tip: a harder knock than the cushion */
function sndJaw(at, lv) {
  if (!sndVoice(at, .1)) return;
  const g = .2 + .8 * lv;
  sndTone(at, 230 * jit(.08), 140, .07, .6 * g);
  sndTone(at, 1500 * jit(.08), 1400, .02, .2 * g, "triangle");
}
/* into the pocket: a drop, a short rattle, then the ball settling */
function sndPocket(at, lv) {
  if (!sndVoice(at, .3)) return;
  const g = .3 + .7 * lv;
  sndTone(at, 110 * jit(.06), 60, .14, .7 * g);
  sndHiss(at, .07, .3 * g, "lowpass", 900, .7);
  const n = lv > .5 ? 3 : 2;
  for (let i = 0; i < n; i++) sndTone(at + .035 + i * .032 * jit(.25), 1700 * jit(.15), 1500, .016, (.28 - i * .07) * g, "triangle");
  sndTone(at + .16 * jit(.15), 80, 55, .1, .35 * g);
}
/* Cue tip on the cue ball: a short, dull "tock" of leather on resin, louder and brighter with cue speed. A draw shot
   sounds different at the table: the tip meets the ball low with a quicker, snappier stroke, so it's a crisper, higher
   "click" with less body, followed by the ball biting the cloth as the backspin takes hold. */
function sndStrike(at, pct, draw) {
  if (!sndVoice(at, .1)) return;
  const lv = Math.max(0, Math.min(1, pct / 100)), g = .3 + .7 * lv;
  if (draw) {
    sndHiss(at, .012 + .006 * lv, .7 * g, "bandpass", 2800 + 900 * lv, 2.5);
    sndTone(at, 1900 * jit(.05), 1500, .022, .4 * g, "triangle");
    sndTone(at + .006, 2600 * jit(.05), 2400, .01, .18 * g);              // the snap as the tip leaves
    sndHiss(at + .012, .07 + .05 * lv, .07 * g, "bandpass", 5000, .8);    // cloth brush as the ball grips
    return;
  }
  sndHiss(at, .022 + .01 * lv, .55 * g, "bandpass", 1100 + 900 * lv, 1.6);
  sndTone(at, 950 * jit(.05), 700, .035, .32 * g);
  sndTone(at, 230 * jit(.05), 180, .045, .3 * g);                        // the body of the cue
}
/* ---------- in time with the replay ---------- */
/* what a run will sound like: its contacts in time order (one per ball-on-ball meeting), or null when sound is off */
function soundPlan(r) {
  if (!soundOn() || !simMode() || !sndInit()) return null;
  const ev = [];
  for (const b of r.balls) for (const e of b.events) {
    if (e.type === "hit" && e.v != null) ev.push({ t: e.t, k: "hit", v: e.v });
    else if ((e.type === "cushion" || e.type === "jaw" || e.type === "pocket") && e.v != null) ev.push({ t: e.t, k: e.type, v: e.v });
  }
  ev.sort((a, b) => a.t - b.t);
  return { ev, i: 0, struck: false, pct: S.speedPct, draw: S.tip.y <= -TIP_STUN };
}
/* play what has happened up to replay time t (s); contact: the cue has reached the cue ball */
function soundStep(p, t, contact) {
  if (!p || !soundOn() || !sndCtx) return;
  const at = sndCtx.currentTime + .005;
  if (!p.struck && contact) { p.struck = true; sndStrike(at, p.pct, p.draw); }
  if (!p.struck) return;
  const due = [];
  while (p.i < p.ev.length && p.ev[p.i].t <= t) due.push(p.ev[p.i++]);
  if (due.length > SND_MAX) { due.sort((a, b) => b.v - a.v); due.length = SND_MAX; }   // a frame with a pile-up: the loudest
  for (const e of due) {
    if (e.k === "hit") { const lv = sndLevel(e.v, 3, 250); if (lv > 0) sndClack(at, lv); }
    else if (e.k === "cushion") { const lv = sndLevel(e.v, 6, 250); if (lv > 0) sndThud(at, lv); }
    else if (e.k === "jaw") { const lv = sndLevel(e.v, 6, 250); if (lv > 0) sndJaw(at, lv); }
    else sndPocket(at, Math.max(.15, sndLevel(e.v, 4, 200)));
  }
}
/* ---------- the mute button ---------- */
function sndIcon(on) {
  return `<svg class="sndic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/>` +
    (on ? `<path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`
        : `<path d="M16 9.5l5 5M21 9.5l-5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`) + `</svg>`;
}
function soundBtn(cls) {
  const on = soundOn();
  return `<button class="${cls} sndbtn" data-snd="toggle" aria-pressed="${on}" aria-label="${on ? "Sound on. Tap to mute" : "Sound off. Tap to turn on"}" title="${on ? "Mute" : "Sound on"}">${sndIcon(on)}</button>`;
}
function soundToggle() {
  settings.sound = !soundOn(); saveSettings();
  if (settings.sound && sndInit()) sndClack(sndCtx.currentTime + .01, .45);   // a soft clack, so you know it's on
  renderQuick(); if (playMode()) renderPlayInfo();
  const el = $("setSound"); if (el) el.checked = settings.sound;
  toast(settings.sound ? "Sound on" : "Sound off");
}
