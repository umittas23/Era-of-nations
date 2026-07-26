/**
 * Era of Nations — Minimal Army Sound Engine
 * Procedurally synthesized with Web Audio API. Zero external files. Royalty-free.
 */

const MUTED_KEY  = "eon-sound-muted";
const VOLUME_KEY = "eon-sound-volume";

function readMuted():  boolean { try { return localStorage.getItem(MUTED_KEY)  === "true"; } catch { return false; } }
function readVolume(): number  { try { const v = Number(localStorage.getItem(VOLUME_KEY)); return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.7; } catch { return 0.7; } }

let _muted   = readMuted();
let _volume  = readVolume();
let _unlocked = false;
let _ctx: AudioContext | null = null;
let _master: GainNode  | null = null;
const _listeners = new Set<() => void>();

function getCtx(): AudioContext | null {
  try {
    if (!_ctx || _ctx.state === "closed") {
      const Ctor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      _ctx = new Ctor();
      _master = _ctx.createGain();
      _master.gain.value = _muted ? 0 : _volume;
      _master.connect(_ctx.destination);
    }
    if (_ctx.state === "suspended") _ctx.resume().catch(() => {});
    return _ctx;
  } catch { return null; }
}

function master(): GainNode {
  getCtx();
  return _master!;
}

// ─── public settings API ────────────────────────────────────────────────────

export function getMuted():  boolean { return _muted; }
export function getVolume(): number  { return _volume; }

export function setMuted(v: boolean): void {
  _muted = v;
  try { localStorage.setItem(MUTED_KEY, String(v)); } catch {}
  if (_master) _master.gain.value = v ? 0 : _volume;
  _listeners.forEach((fn) => fn());
}

export function setVolume(v: number): void {
  _volume = Math.max(0, Math.min(1, v));
  try { localStorage.setItem(VOLUME_KEY, String(_volume)); } catch {}
  if (_master && !_muted) _master.gain.value = _volume;
  _listeners.forEach((fn) => fn());
}

export function subscribeSoundSettings(fn: () => void): () => void {
  _listeners.add(fn);
  return () => _listeners.delete(fn);
}

export function unlockAudio(): void {
  if (_unlocked) return;
  const ctx = getCtx();
  if (!ctx) return;
  _unlocked = true;
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
}

export function initAudioOnFirstGesture(): void {
  if (_unlocked) return;
  const events = ["click", "keydown", "touchstart", "pointerdown"] as const;
  const handler = () => { unlockAudio(); events.forEach((e) => document.removeEventListener(e, handler)); };
  events.forEach((e) => document.addEventListener(e, handler, { once: true, capture: true }));
}

// ─── low-level helpers ──────────────────────────────────────────────────────

function osc(
  dest: AudioNode, type: OscillatorType, freq: number, gain: number,
  t: number, dur: number, freqEnd?: number, freqTC?: number, gainEnd?: number, gainTC?: number,
): void {
  const ctx = getCtx(); if (!ctx) return;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  if (gainEnd !== undefined && gainTC) g.gain.setTargetAtTime(gainEnd, t, gainTC);
  g.gain.setTargetAtTime(0, t + dur * 0.82, dur * 0.14);
  const o = ctx.createOscillator();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (freqEnd !== undefined && freqTC) o.frequency.setTargetAtTime(freqEnd, t, freqTC);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.06);
}

function noise(
  dest: AudioNode, gain: number, t: number, dur: number,
  filterFreq = 2000, gainEnd?: number, gainTC?: number,
): void {
  const ctx = getCtx(); if (!ctx) return;
  const len = Math.ceil(ctx.sampleRate * (dur + 0.12));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(); src.buffer = buf;
  const filt = ctx.createBiquadFilter(); filt.type = "lowpass"; filt.frequency.value = filterFreq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  if (gainEnd !== undefined && gainTC) g.gain.setTargetAtTime(gainEnd, t, gainTC);
  g.gain.setTargetAtTime(0, t + dur * 0.82, dur * 0.14);
  src.connect(filt); filt.connect(g); g.connect(dest);
  src.start(t); src.stop(t + dur + 0.12);
}

// ─── sound definitions ──────────────────────────────────────────────────────

type SoundName = "armyMove" | "armyMarch" | "armyAttack" | "navalMove";

const _cooldowns: Record<SoundName, number> = { armyMove: 80, armyMarch: 350, armyAttack: 200, navalMove: 300 };
const _lastPlayed = new Map<SoundName, number>();

function playArmyMove(): void {
  const ctx = getCtx(); if (!ctx) return;
  const t = ctx.currentTime; const m = master();
  noise(m, 0.32, t, 0.11, 280, 0, 0.038);
  osc(m, "sine", 85, 0.28, t, 0.14, 52, 0.048);
  noise(m, 0.1, t + 0.01, 0.04, 5500, 0, 0.01);
}

function playArmyMarch(): void {
  const ctx = getCtx(); if (!ctx) return;
  const t = ctx.currentTime; const m = master(); const step = 0.21;
  for (let i = 0; i < 4; i++) {
    const ti = t + i * step;
    noise(m, 0.26, ti, 0.09, 480, 0, 0.032);
    osc(m, "sine", 92, 0.3, ti, 0.11, 56, 0.044);
    if (i === 2) { noise(m, 0.18, ti, 0.07, 5000, 0, 0.022); osc(m, "triangle", 220, 0.08, ti, 0.06, 180, 0.025); }
  }
  noise(m, 0.05, t, step * 4, 350, 0, step * 1.2);
}

function playArmyAttack(): void {
  const ctx = getCtx(); if (!ctx) return;
  const t = ctx.currentTime; const m = master();
  osc(m, "sine", 55, 0.6, t, 0.55, 28, 0.14, 0, 0.18);
  osc(m, "sine", 120, 0.45, t, 0.38, 42, 0.1);
  noise(m, 0.5, t, 0.22, 1800, 0, 0.06);
  noise(m, 0.22, t + 0.04, 0.09, 6000, 0, 0.025);
  noise(m, 0.18, t + 0.18, 0.5, 380, 0, 0.18);
}

function playNavalMove(): void {
  const ctx = getCtx(); if (!ctx) return;
  const t = ctx.currentTime; const m = master();
  noise(m, 0.22, t, 0.28, 1800, 0, 0.09);
  noise(m, 0.13, t + 0.08, 0.28, 550, 0.04, 0.14);
  osc(m, "sine", 78, 0.09, t, 0.9, 83, 0.5, 0, 0.32);
}

const soundFns: Record<SoundName, () => void> = {
  armyMove: playArmyMove, armyMarch: playArmyMarch, armyAttack: playArmyAttack, navalMove: playNavalMove,
};

export function playSound(name: SoundName): void {
  if (_muted) return;
  const now = performance.now();
  const last = _lastPlayed.get(name) ?? 0;
  if (now - last < _cooldowns[name]) return;
  _lastPlayed.set(name, now);

  const doPlay = () => { try { soundFns[name](); } catch (e) { console.warn("[sound]", name, e); } };
  const ctx = getCtx(); if (!ctx) return;
  _unlocked = true;
  if (ctx.state === "running") doPlay();
  else ctx.resume().then(doPlay).catch(() => {});
}
