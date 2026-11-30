// fx.js v2 — áudio procedural cinematográfico (Web Audio API, zero arquivos) + háptica.
// Cadeia: cada som → barramento master (ganho) → DynamicsCompressor → saída. O compressor segura
// os picos quando sons se sobrepõem (dano + batimento + tique), então nada distorce nem "clipa".
// O AudioContext só nasce no primeiro gesto do usuário (regra de autoplay dos celulares).
import { CONFIG } from './config.js';

let ctx = null;
let bus = null;
let noiseBuf = null;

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

// Barramento master: ganho geral + compressor (criado uma única vez por contexto).
function master(ac) {
  if (bus) return bus;
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -20;
  comp.knee.value = 14;
  comp.ratio.value = 8;
  comp.attack.value = 0.002;
  comp.release.value = 0.2;
  bus = ac.createGain();
  bus.gain.value = 0.75;
  bus.connect(comp);
  comp.connect(ac.destination);
  return bus;
}

// Chamar dentro de um clique/toque para liberar o áudio no mobile.
export function unlockAudio() {
  try { audio(); } catch { /* ignora */ }
}

// Filtro biquad opcional com varredura de frequência (f → f1).
function filterNode(ac, t, spec) {
  if (!spec) return null;
  const f = ac.createBiquadFilter();
  f.type = spec.type || 'lowpass';
  f.Q.value = spec.q ?? 0.7;
  f.frequency.setValueAtTime(spec.f, t);
  if (spec.f1) f.frequency.exponentialRampToValueAtTime(spec.f1, t + (spec.dur || 0.1));
  return f;
}

// Envelope curto: ataque em "attack" s, decaimento exponencial até "dur".
function envelope(ac, t, { gain, attack = 0.004, dur }) {
  const amp = ac.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  return amp;
}

// Oscilador com glide de altura (f → f1), filtro e envelope próprios.
function tone(ac, { type = 'sine', f, f1, start = 0, dur = 0.12, gain = 0.1, attack, filter, detune = 0 }) {
  const t = ac.currentTime + start;
  const osc = ac.createOscillator();
  osc.type = type;
  osc.detune.value = detune;
  osc.frequency.setValueAtTime(f, t);
  if (f1) osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const amp = envelope(ac, t, { gain, attack, dur });
  const flt = filterNode(ac, t, filter && { dur, ...filter });
  if (flt) { osc.connect(flt); flt.connect(amp); } else osc.connect(amp);
  amp.connect(master(ac));
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

// Ruído branco reaproveitado (1 s gerado uma vez) passando por filtro + envelope.
function noise(ac, { start = 0, dur = 0.05, gain = 0.1, attack = 0.002, filter = { type: 'lowpass', f: 3000 } }) {
  if (!noiseBuf) {
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  }
  const t = ac.currentTime + start;
  const src = ac.createBufferSource();
  src.buffer = noiseBuf;
  const flt = filterNode(ac, t, { dur, ...filter });
  const amp = envelope(ac, t, { gain, attack, dur });
  src.connect(flt);
  flt.connect(amp);
  amp.connect(master(ac));
  src.start(t);
  src.stop(t + dur + 0.05);
}

const SOUNDS = {
  // Abertura de cena: micro-varredura filtrada (painel holográfico ligando), 90 ms.
  boot: (ac) => {
    noise(ac, { dur: 0.09, gain: 0.07, filter: { type: 'bandpass', f: 380, f1: 3400, q: 7 } });
    tone(ac, { type: 'triangle', f: 196, f1: 392, dur: 0.09, gain: 0.025, filter: { type: 'lowpass', f: 1400 } });
  },
  // Escolha (v3.1.1): gatilho tático ultra-seco de 28 ms — estalo filtrado + corpo grave SEM queda de pitch.
  click: (ac) => {
    noise(ac, { dur: 0.012, gain: 0.15, attack: 0.001, filter: { type: 'bandpass', f: 1900, q: 1.1 } });
    tone(ac, { type: 'sine', f: 92, dur: 0.028, gain: 0.16, attack: 0.001, filter: { type: 'lowpass', f: 260 } });
  },
  // Rota secreta/desbloqueada: duas notas em quinta justa (Lá + Mi) com cauda cristalina, 280 ms.
  unlock: (ac) => {
    tone(ac, { type: 'triangle', f: 440, dur: 0.28, gain: 0.07, filter: { type: 'lowpass', f: 3200 } });
    tone(ac, { type: 'triangle', f: 659.25, start: 0.03, dur: 0.25, gain: 0.06, filter: { type: 'lowpass', f: 3600 } });
    tone(ac, { type: 'sine', f: 1760, start: 0.03, dur: 0.18, gain: 0.018, detune: 6 });
    tone(ac, { type: 'sine', f: 2637, start: 0.05, dur: 0.14, gain: 0.01 });
  },
  // Perda de HP: impacto grave + ruído filtrado rápido (lâmina/choque), 220 ms.
  damage: (ac) => {
    tone(ac, { type: 'sine', f: 120, f1: 42, dur: 0.22, gain: 0.5, attack: 0.002, filter: { type: 'lowpass', f: 320 } });
    noise(ac, { dur: 0.12, gain: 0.2, filter: { type: 'bandpass', f: 2400, f1: 420, q: 1.4 } });
    noise(ac, { dur: 0.035, gain: 0.12, filter: { type: 'highpass', f: 4200 } });
  },
  // Entrada no estado crítico: batida dupla cardíaca (lub-dub) em sub-grave 55 → 45 Hz.
  heartbeat: (ac) => {
    tone(ac, { type: 'sine', f: 55, f1: 45, dur: 0.18, gain: 0.7, attack: 0.008, filter: { type: 'lowpass', f: 140 } });
    tone(ac, { type: 'sine', f: 52, f1: 44, start: 0.21, dur: 0.22, gain: 0.5, attack: 0.008, filter: { type: 'lowpass', f: 130 } });
  },
  // Últimos 5 s: pulso seco de radar tático.
  tick: (ac) => {
    tone(ac, { type: 'sine', f: 1180, dur: 0.035, gain: 0.07, attack: 0.001, filter: { type: 'bandpass', f: 1180, q: 9 } });
    noise(ac, { dur: 0.01, gain: 0.05, filter: { type: 'highpass', f: 5000 } });
  },
  // Últimos 2 s: o mesmo radar, levemente mais agudo.
  tickHi: (ac) => {
    tone(ac, { type: 'sine', f: 1480, dur: 0.032, gain: 0.08, attack: 0.001, filter: { type: 'bandpass', f: 1480, q: 9 } });
    noise(ac, { dur: 0.01, gain: 0.06, filter: { type: 'highpass', f: 5200 } });
  },
  // PTS subindo (v3.1.1): só um micro-tick mecânico seco de 16 ms, quase subliminar (nada de "moedinha").
  score: (ac) => {
    noise(ac, { dur: 0.016, gain: 0.025, attack: 0.001, filter: { type: 'highpass', f: 3600, q: 0.7 } });
  },
  // Rank F: queda grave dramática (95 → 28 Hz) + estática filtrada morrendo, 520 ms.
  death: (ac) => {
    tone(ac, { type: 'sawtooth', f: 95, f1: 28, dur: 0.52, gain: 0.32, attack: 0.004, filter: { type: 'lowpass', f: 380, f1: 90 } });
    tone(ac, { type: 'sine', f: 70, f1: 24, dur: 0.52, gain: 0.4, filter: { type: 'lowpass', f: 160 } });
    noise(ac, { dur: 0.5, gain: 0.14, filter: { type: 'lowpass', f: 1800, f1: 140 } });
  },
  // Sobrevivência / Rank S: acorde sombrio em menor com quinta aberta (pads graves filtrados), 700 ms.
  ending: (ac) => {
    const pad = { type: 'sawtooth', dur: 0.7, attack: 0.09, filter: { type: 'lowpass', f: 950, f1: 360 } };
    tone(ac, { ...pad, f: 110, gain: 0.07 }); // Lá2
    tone(ac, { ...pad, f: 164.81, gain: 0.055, detune: -5 }); // Mi3 (quinta)
    tone(ac, { ...pad, f: 220, gain: 0.045, detune: 5 }); // Lá3
    tone(ac, { ...pad, f: 261.63, start: 0.06, gain: 0.035 }); // Dó4 (terça menor)
    tone(ac, { type: 'sine', f: 55, dur: 0.7, gain: 0.22, attack: 0.05, filter: { type: 'lowpass', f: 120 } }); // sub
  },
  // v3.1 — áudio por tier de final.
  // Rank C/B (v3.1.1): fuga incompleta — quinta grave seca e sustentada, abafada por low-pass que se fecha.
  // Todas as notas nascem juntas (zero arpejo), 900 ms.
  endingLow: (ac) => {
    const cold = { type: 'triangle', dur: 0.9, attack: 0.02, filter: { type: 'lowpass', f: 420, f1: 150, q: 0.5 } };
    tone(ac, { ...cold, f: 73.42, gain: 0.14 }); // Ré2
    tone(ac, { ...cold, f: 110, gain: 0.08, detune: -4 }); // Lá2 (quinta vazia, sem terça)
    noise(ac, { dur: 0.22, gain: 0.05, filter: { type: 'lowpass', f: 500, f1: 120 } }); // baque abafado
  },
  // Rank A (v3.1.1): tensão de thriller — cluster grave menor + trítono sustentado, low-pass sombrio, 1,1 s.
  endingHigh: (ac) => {
    const pad = { type: 'sawtooth', dur: 1.1, attack: 0.04, filter: { type: 'lowpass', f: 560, f1: 170, q: 0.6 } };
    tone(ac, { ...pad, f: 98, gain: 0.07 }); // Sol2
    tone(ac, { ...pad, f: 116.54, gain: 0.05, detune: -5 }); // Sib2 (terça menor)
    tone(ac, { ...pad, f: 138.59, gain: 0.04, detune: 5 }); // Ré♭3 (trítono)
    tone(ac, { type: 'sine', f: 49, dur: 1.1, gain: 0.34, attack: 0.02, filter: { type: 'lowpass', f: 110 } }); // sub Sol1
    noise(ac, { dur: 0.3, gain: 0.06, filter: { type: 'lowpass', f: 700, f1: 120 } });
  },
  // Rank S: impacto sub-bass profundo + ressonância harmônica cristalina crescente (~850 ms).
  endingS: (ac) => {
    tone(ac, { type: 'sine', f: 62, f1: 30, dur: 0.5, gain: 0.85, attack: 0.003, filter: { type: 'lowpass', f: 150 } });
    noise(ac, { dur: 0.09, gain: 0.16, filter: { type: 'lowpass', f: 900, f1: 120 } });
    // Série harmônica de Lá entrando em escada: cada parcial nasce um pouco depois e mais agudo.
    [220, 330, 440, 660, 880, 1320].forEach((f, i) => {
      tone(ac, { type: 'sine', f, start: 0.12 + i * 0.07, dur: 0.85 - i * 0.07, gain: 0.05 - i * 0.006, attack: 0.08, detune: i % 2 ? 5 : -5 });
    });
    tone(ac, { type: 'triangle', f: 1760, f1: 2637, start: 0.4, dur: 0.45, gain: 0.012, attack: 0.15 });
  },
  // Limiar crítico: impacto grave seco (o pulso cardíaco vem logo depois, via "heartbeat").
  impact: (ac) => {
    tone(ac, { type: 'sine', f: 90, f1: 34, dur: 0.32, gain: 0.75, attack: 0.002, filter: { type: 'lowpass', f: 220 } });
    noise(ac, { dur: 0.16, gain: 0.18, filter: { type: 'lowpass', f: 1600, f1: 200 } });
  }
};

// Vibração (quando o aparelho suporta): toque seco no clique, rajada no dano, longa na morte.
const VIBRATION = { click: 12, unlock: 15, damage: [30, 40, 30], heartbeat: [30, 120, 30], death: [40, 60, 120], impact: [60, 40, 30], endingS: [20, 60, 20, 60, 80] };

export function play(name) {
  try {
    const ac = audio();
    if (ac && SOUNDS[name]) SOUNDS[name](ac);
  } catch { /* áudio nunca pode quebrar o jogo */ }
}

export function haptic(name) {
  try {
    // Sem um toque real do usuário, o navegador bloqueia (e reclama no console): nem tenta.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    if (typeof navigator.vibrate === 'function' && VIBRATION[name]) navigator.vibrate(VIBRATION[name]);
  } catch { /* ignora */ }
}

// Som + vibração juntos.
export function feedback(name) {
  play(name);
  haptic(name);
}
