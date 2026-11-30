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
/* Phenolic balls are heavy: the hit is a short, solid knock with its weight in the low mids, and it dies away almost at
   once. Long, pure, high tones make it sound like plastic, so every sound here is mostly filtered noise (the impact)
   over a low, quickly damped tone (the mass), with only a touch of brightness that grows with force. */
/* ball on ball: a solid "thock"; a gentle kiss is a soft, dull tick */
function sndClack(at, lv) {
  if (!sndVoice(at, .08)) return;
  const g = .2 + .8 * lv, f = 620 * jit(.05) * (.92 + .16 * lv);
  sndHiss(at, .007 + .009 * lv, 1.1 * g, "lowpass", (1500 + 1700 * lv) * jit(.08), .9);   // the impact itself
  sndTone(at, f, f * .86, .022 + .02 * lv, .55 * g);                                        // the weight of the ball
  sndTone(at, f * 2.76, f * 2.6, .008 + .006 * lv, .12 * g * lv);                           // a little edge on hard hits
  sndHiss(at, .05, .08 * g, "lowpass", 600, .5);                                            // the table under it
}
/* ball on cushion: a low, muffled thud as the rubber gives */
function sndThud(at, lv) {
  if (!sndVoice(at, .15)) return;
  const g = .25 + .75 * lv;
  sndTone(at, 120 * jit(.08), 70, .11 + .04 * lv, .85 * g);
  sndTone(at, 300 * jit(.08), 220, .03, .3 * g);
  sndHiss(at, .06, .35 * g, "lowpass", 450, .6);
}
/* jaw tip: a harder, woodier knock than the cushion */
function sndJaw(at, lv) {
  if (!sndVoice(at, .12)) return;
  const g = .25 + .75 * lv;
  sndTone(at, 190 * jit(.08), 120, .08, .7 * g);
  sndHiss(at, .012, .45 * g, "bandpass", 900, 1);
}
/* into the pocket: a heavy drop, a short dull rattle, then the ball settling */
function sndPocket(at, lv) {
  if (!sndVoice(at, .32)) return;
  const g = .35 + .65 * lv;
  sndTone(at, 95 * jit(.06), 52, .16, .85 * g);
  sndHiss(at, .08, .35 * g, "lowpass", 600, .6);
  const n = lv > .5 ? 3 : 2;
  for (let i = 0; i < n; i++) sndHiss(at + .03 + i * .03 * jit(.25), .012, (.4 - i * .1) * g, "bandpass", 1000 * jit(.2), 1.2);
  sndTone(at + .16 * jit(.15), 70, 48, .12, .4 * g);
}
/* Cue tip on the cue ball: a dull, heavy "thock" of leather on resin, louder and a little brighter with cue speed. A draw
   shot sounds different at the table: the tip meets the ball low with a quicker, snappier stroke, so it's a crisper,
   sharper "tck" with less body, followed by the ball biting the cloth as the backspin takes hold. */
function sndStrike(at, pct, draw) {
  if (!sndVoice(at, .12)) return;
  const lv = Math.max(0, Math.min(1, pct / 100)), g = .35 + .65 * lv;
  if (draw) {
    sndHiss(at, .009 + .004 * lv, .85 * g, "bandpass", 1700 + 700 * lv, 1.3);
    sndTone(at, 820 * jit(.05), 680, .018, .4 * g);
    sndTone(at, 180 * jit(.05), 150, .03, .2 * g);
    sndHiss(at + .012, .07 + .05 * lv, .06 * g, "bandpass", 4200, .8);    // cloth brush as the ball grips
    return;
  }
  sndHiss(at, .014 + .006 * lv, .9 * g, "lowpass", 900 + 700 * lv, .8);
  sndTone(at, 420 * jit(.05), 300, .035, .45 * g);
  sndTone(at, 150 * jit(.05), 120, .06, .35 * g);                        // the body of the cue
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
