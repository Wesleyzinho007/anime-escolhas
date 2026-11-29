// fx.js — feedback "jogo vivo": áudio procedural (Web Audio API, zero arquivos) + háptica.
// O AudioContext só nasce no primeiro gesto do usuário (regra de autoplay dos celulares).
import { CONFIG } from './config.js';

let ctx = null;

export function isSoundOn() {
  try { return localStorage.getItem(CONFIG.soundKey) !== 'off'; } catch { return true; }
}

export function setSound(on) {
  try { localStorage.setItem(CONFIG.soundKey, on ? 'on' : 'off'); } catch { /* ignora */ }
}

// Devolve o AudioContext pronto (ou null se som desligado / sem suporte).
function audio() {
  if (!isSoundOn()) return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// Chamar dentro de um clique/toque para liberar o áudio no mobile.
export function unlockAudio() {
  try { audio(); } catch { /* ignora */ }
}

// Oscilador com envelope curto (ataque rápido, decaimento exponencial) e low-pass opcional.
function tone(ac, { type = 'sine', freq, freqEnd, start = 0, dur = 0.12, gain = 0.15, lowpass }) {
  const t = ac.currentTime + start;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + 0.006);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node = osc;
  if (lowpass) {
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    osc.connect(filter);
    node = filter;
  }
  node.connect(amp);
  amp.connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.03);
}

// Rajada curta de ruído filtrado (textura de "clique" e de impacto).
function noise(ac, { dur = 0.03, gain = 0.2, lowpass = 3000 }) {
  const length = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const src = ac.createBufferSource();
  const filter = ac.createBiquadFilter();
  const amp = ac.createGain();
  src.buffer = buffer;
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  amp.gain.value = gain;
  src.connect(filter);
  filter.connect(amp);
  amp.connect(ac.destination);
  src.start();
}

const SOUNDS = {
  click: (ac) => {
    noise(ac, { dur: 0.025, gain: 0.22, lowpass: 3500 });
    tone(ac, { type: 'square', freq: 1900, freqEnd: 900, dur: 0.035, gain: 0.04 });
  },
  unlock: (ac) => {
    tone(ac, { type: 'sine', freq: 880, dur: 0.16, gain: 0.14 });
    tone(ac, { type: 'sine', freq: 1318.5, start: 0.09, dur: 0.26, gain: 0.12 });
  },
  // Impacto seco e grave ao perder HP.
  damage: (ac) => {
    noise(ac, { dur: 0.09, gain: 0.3, lowpass: 900 });
    tone(ac, { type: 'sawtooth', freq: 180, freqEnd: 70, dur: 0.18, gain: 0.12, lowpass: 600 });
  },
  // Tique-taque discreto nos últimos 5 s do timer.
  tick: (ac) => {
    noise(ac, { dur: 0.012, gain: 0.12, lowpass: 5200 });
    tone(ac, { type: 'square', freq: 2600, dur: 0.02, gain: 0.025 });
  },
  // Blip agudo e curto quando os pontos sobem.
  score: (ac) => {
    tone(ac, { type: 'sine', freq: 1568, dur: 0.07, gain: 0.06 });
    tone(ac, { type: 'sine', freq: 2093, start: 0.05, dur: 0.09, gain: 0.05 });
  },
  // Pulso grave duplo e abafado ao entrar em estado crítico.
  heartbeat: (ac) => {
    tone(ac, { type: 'sine', freq: 62, freqEnd: 40, dur: 0.22, gain: 0.55, lowpass: 140 });
    tone(ac, { type: 'sine', freq: 58, freqEnd: 38, start: 0.24, dur: 0.26, gain: 0.4, lowpass: 140 });
  },
  death: (ac) => {
    tone(ac, { type: 'sine', freq: 120, freqEnd: 36, dur: 0.75, gain: 0.5, lowpass: 220 });
    noise(ac, { dur: 0.35, gain: 0.35, lowpass: 380 });
  },
  ending: (ac) => {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      tone(ac, { type: 'triangle', freq, start: i * 0.06, dur: 1.2, gain: 0.08 });
    });
  }
};

const VIBRATION = { click: 15, unlock: 15, damage: 40, heartbeat: [30, 120, 30], death: [25, 35, 55] };

export function play(name) {
  try {
    const ac = audio();
    if (ac && SOUNDS[name]) SOUNDS[name](ac);
  } catch { /* áudio nunca pode quebrar o jogo */ }
}

export function haptic(name) {
  try {
    if (typeof navigator.vibrate === 'function' && VIBRATION[name]) navigator.vibrate(VIBRATION[name]);
  } catch { /* ignora */ }
}

// Som + vibração juntos.
export function feedback(name) {
  play(name);
  haptic(name);
}
