// ui.js — ponto de entrada: catálogo (index) e jogo (/pt e /en). v3.1 "Holographic Tactical HUD".
// Segurança: dados do JSON entram SOMENTE via textContent, createTextNode, createElement e createElementNS.
import { CONFIG } from './config.js';
import { createState, availableChoices, applyChoice, diagnose, isCritical, costOf, sceneTimer, timeoutChoice, liveScore } from './engine.js';
import { getUnlocked, unlockEnding, getDeaths, addDeath, resetDeaths, getLang, setLang, saveBest } from './storage.js';
import { drawCard, shareCard } from './card.js';
import { runValidator } from './validator.js';
import { feedback, play, isSoundOn, setSound, unlockAudio } from './fx.js';

const pageLang = () => (document.documentElement.lang.startsWith('en') ? 'en' : 'pt');
let T = CONFIG.i18n[pageLang()];
const SVG_NS = 'http://www.w3.org/2000/svg';
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

// Cria elemento com classe, texto e filhos (ignora filhos nulos).
function el(tag, cls, text, ...children) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  node.append(...children.filter(Boolean));
  return node;
}

function button(cls, text, onClick) {
  const btn = el('button', cls, text);
  btn.type = 'button';
  btn.addEventListener('click', onClick);
  return btn;
}

// Ícone SVG minimalista (traços fixos do próprio código, nunca do JSON).
const ICONS = {
  on: ['M4 9.5h3.5L12 5.5v13l-4.5-4H4z', 'M15.5 9a4.2 4.2 0 0 1 0 6', 'M18 6.5a7.8 7.8 0 0 1 0 11'],
  off: ['M4 9.5h3.5L12 5.5v13l-4.5-4H4z', 'M16 9.5l5 5', 'M21 9.5l-5 5']
};
function svgIcon(paths) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (const d of paths) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

async function loadJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
  return res.json();
}

// Tema visual da história ("theme" no JSON), com reserva no tema padrão.
const themeOf = (story) => (CONFIG.themes.includes(story?.theme) ? story.theme : CONFIG.defaultTheme);

// Backdrop tático em CSS (o estado vem nas classes). Imagem válida ganha overlay escuro; se falhar, some.
function visual(src, states = '') {
  const box = el('div', `visual ${states}`.trim());
  if (!src) return box;
  const img = el('img');
  img.alt = '';
  img.addEventListener('error', () => { img.remove(); box.classList.remove('has-img'); });
  img.src = src;
  box.classList.add('has-img');
  box.append(img);
  return box;
}

// Número do ato lido do "tag" (ATO II, ACT III...) ou, sem tag, do índice da cena.
function actNumber(story, sceneId, tag) {
  const roman = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6 };
  const match = String(tag || '').match(/\b(VI|IV|V|III|II|I)\b/);
  return Math.max(1, match ? roman[match[1]] : Object.keys(story.scenes).indexOf(sceneId) + 1);
}
const actClass = (story, sceneId, tag) => `act-${((actNumber(story, sceneId, tag) - 1) % 4) + 1}`;

function renderCollection(box, story, unlocked) {
  const ids = Object.keys(story.endings);
  const list = el('ul', 'collection-list', null, ...ids.map((id) => {
    const end = story.endings[id];
    return unlocked.includes(id)
      ? el('li', 'open', `${end.title} · ${T.rarity[end.rarity] || end.rarity}`)
      : el('li', 'locked', `🔒 ${T.lockedEnding}`);
  }));
  const found = unlocked.filter((id) => ids.includes(id)).length;
  box.replaceChildren(el('p', 'collection-count', `${T.collection}: ${found}/${ids.length}`), list);
}

// Mini-painel com as barras dos 4 atributos (o dominante usa a cor do tema).
function miniBars(d) {
  const max = Math.max(CONFIG.barMin, ...d.attrs.map((a) => a.value));
  return el('div', 'mini-bars', null, ...d.attrs.map((a) => {
    const fill = el('span', `fill${a.key === d.dominant ? ' dominant' : ''}`);
    fill.style.width = `${(Math.max(0, a.value) / max) * 100}%`;
    return el('div', 'bar', null, el('span', null, a.label), el('span', null, String(a.value)), el('span', 'track', null, fill));
  }));
}

// ---------- Catálogo (index) ----------
function applyLang(lang) {
  T = CONFIG.i18n[lang];
  document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en';
  document.querySelectorAll('[data-lang]').forEach((block) => { block.hidden = block.dataset.lang !== lang; });
  document.querySelectorAll('[data-set-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setLang === lang)));
  const active = document.querySelector(`[data-lang="${lang}"]`);
  if (active && active.dataset.title) document.title = active.dataset.title;
}

async function renderCatalog(root) {
  applyLang(getLang());
  document.querySelectorAll('[data-set-lang]').forEach((b) => b.addEventListener('click', () => {
    setLang(b.dataset.setLang);
    applyLang(b.dataset.setLang);
  }));
  try {
    const { stories } = await loadJSON(root.dataset.catalog);
    for (const s of stories) {
      const t = CONFIG.i18n[s.lang] || T;
      const total = await loadJSON(s.json).then((st) => Object.keys(st.endings || {}).length).catch(() => 0);
      const found = Math.min(getUnlocked(s.id).length, total);
      const meta = el('p', 'card-meta', null, el('span', null, `⏱ ${s.estimatedTime || '~2 min'}`),
        total ? el('span', `progress-badge${found ? ' has' : ''}`, `${found}/${total} ${t.endingsShort}`) : null);
      const card = el('a', 'story-card', null, visual(s.thumb || '', 'thumb act-1'),
        el('div', 'card-body', null, el('h3', null, s.title), el('p', 'sub', s.subtitle), el('p', null, s.synopsis), meta, el('span', 'cta', s.cta)));
      card.href = s.page;
      if (CONFIG.themes.includes(s.theme)) card.dataset.theme = s.theme; // cada card veste o tema da sua história
      else if (s.accentColor) card.style.setProperty('--accent', s.accentColor);
      document.getElementById(`catalog-${s.lang}`)?.append(card);
    }
  } catch {
    root.append(el('p', 'error', T.loadError));
  }
}

// ---------- Jogo ----------
const reducedMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const signed = (v) => `${v > 0 ? '+' : ''}${v}`;

// Destaque seguro: "**trecho**" vira <span class="hl">trecho</span>.
// Só split + createTextNode + span.textContent: nenhum HTML vindo do JSON é interpretado.
function renderFormattedText(node, str) {
  String(str ?? '').split('**').forEach((part, i) => {
    if (!part) return;
    if (i % 2) {
      const span = document.createElement('span');
      span.className = 'hl';
      span.textContent = part;
      node.append(span);
    } else {
      node.append(document.createTextNode(part));
    }
  });
  return node;
}

// v3.1: texto da cena em blocos curtos. Linha em branco no JSON vira um <p> por bloco (DOM seguro, sem HTML).
function renderParagraphs(cls, str) {
  const box = el('div', cls);
  for (const part of String(str ?? '').split(/\n\s*\n/)) {
    if (part.trim()) box.append(renderFormattedText(el('p'), part.trim()));
  }
  return box;
}

// v3.1: preload silencioso de todas as artes da história (capa, cenas e finais).
// As referências ficam guardadas para o navegador manter as imagens decodificadas na memória.
const imageCache = new Map();
function preloadImages(story) {
  const urls = [story.cover, ...Object.values(story.scenes || {}).map((sc) => sc.image), ...Object.values(story.endings || {}).map((e) => e.image)];
  for (const url of new Set(urls.filter((u) => typeof u === 'string' && u))) {
    if (imageCache.has(url)) continue;
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    img.decode?.().catch(() => {});
    imageCache.set(url, img);
  }
}

// v3.1: fundo contínuo da área de jogo (arte ativa desfocada + brasas em CSS).
// Duas camadas de imagem: a nova entra POR CIMA da antiga, que só sai depois — nunca há quadro preto.
function gameBackdrop() {
  const layers = [el('img', 'gbg-layer'), el('img', 'gbg-layer')];
  layers.forEach((img) => { img.alt = ''; img.decoding = 'async'; });
  const embers = el('div', 'embers', null, ...Array.from({ length: 9 }, () => el('span')));
  const box = el('div', 'game-bg', null, ...layers, embers);
  box.setAttribute('aria-hidden', 'true');
  let current = '';
  let front = 0;
  const set = (src) => {
    if (!src || src === current) return;
    current = src;
    const next = layers[1 - front];
    const prev = layers[front];
    const reveal = () => {
      if (current !== src) return;
      prev.classList.remove('on');
      prev.classList.add('prev');
      next.classList.remove('prev');
      next.classList.add('on');
      front = 1 - front;
      setTimeout(() => prev.classList.remove('prev'), 650);
    };
    next.onload = reveal;
    next.onerror = () => { if (current === src) current = ''; };
    next.src = src;
    if (next.complete && next.naturalWidth) reveal();
  };
  return { box, set };
}

// Contador "odômetro": anima o número de "from" até "to" (easing de saída).
function countUp(node, from, to, ms, fmt) {
  if (from === to || reducedMotion()) { node.textContent = fmt(to); return; }
  node.classList.add('rolling');
  const t0 = performance.now();
  const step = (now) => {
    // O 1º timestamp do requestAnimationFrame pode ser ANTERIOR ao t0: sem o max(0, ...) o placar
    // mostrava um número negativo (ex.: -103) no primeiro quadro.
    const k = Math.min(1, Math.max(0, (now - t0) / ms));
    node.textContent = fmt(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
    if (k < 1) requestAnimationFrame(step); else node.classList.remove('rolling');
  };
  requestAnimationFrame(step);
}

// Pílula de telemetria na pista ABAIXO do HUD (nunca cobre os números nem encosta no topo da tela).
function deltaPill(col, text, tone, i = 0) {
  const pill = el('span', `dpill ${tone}`, text);
  pill.style.animationDelay = `${i * 110}ms`;
  pill.addEventListener('animationend', () => pill.remove());
  setTimeout(() => pill.remove(), 2300 + i * 110); // garantia quando as animações estão desligadas
  col.append(pill);
}

// Micro-tilt 3D: o painel inclina até ±2,5° na direção do dedo/ponteiro e volta amortecido.
function bindTilt(area, target) {
  if (reducedMotion()) return;
  let raf = 0;
  let px = 0;
  let py = 0;
  const set = (rx, ry) => {
    target.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
    target.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
  };
  const apply = () => {
    raf = 0;
    const r = area.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const x = (px - r.left) / r.width - 0.5;
    const y = (py - r.top) / r.height - 0.5;
    set(clamp(-y * 5, -2.5, 2.5), clamp(x * 5, -2.5, 2.5));
  };
  const track = (e) => {
    px = e.clientX;
    py = e.clientY;
    if (!raf) raf = requestAnimationFrame(apply);
  };
  const reset = () => set(0, 0);
  area.addEventListener('pointermove', track, { passive: true });
  area.addEventListener('pointerdown', track, { passive: true });
  area.addEventListener('pointerleave', reset);
  area.addEventListener('pointercancel', reset);
  area.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') setTimeout(reset, 220); });
}

async function initGame(root) {
  const intro = document.getElementById('intro');
  const screen = document.getElementById('screen');
  const startBtn = document.getElementById('start-btn');
  const soundBtn = document.getElementById('sound-btn');
  const progress = el('div', 'progress', null, el('span'));
  progress.hidden = true;
  document.body.append(progress);
  let story;
  let state;
  let prefix = T.system; // [SISTEMA], [DOMÍNIO], [MISSÃO] ou [DOSSIÊ], conforme o tema
  let timer = null; // timer de tensão da cena atual
  let busy = false; // trava cliques duplos durante a transição de cena
  let critShown = false; // o alerta de limiar crítico aparece 1 vez por partida
  const backdrop = gameBackdrop();
  root.prepend(backdrop.box);
  const fmtNum = (n) => Number(n || 0).toLocaleString(pageLang() === 'pt' ? 'pt-BR' : 'en-US');

  const setProgress = (ratio) => {
    progress.hidden = false;
    progress.firstChild.style.width = `${Math.round(Math.min(1, ratio) * 100)}%`;
  };
  // Volta ao topo de verdade: desliga por um instante o scroll suave do <html>
  // (com "smooth", o navegador animava a rolagem e a tela final abria lá embaixo).
  const resetScroll = () => {
    const html = document.documentElement;
    const prev = html.style.scrollBehavior;
    html.style.scrollBehavior = 'auto';
    html.scrollTop = 0;
    document.body.scrollTop = 0;
    window.scrollTo(0, 0);
    html.style.scrollBehavior = prev;
  };
  // Zera a rolagem ANTES de trocar o DOM, logo depois e de novo nos 2 quadros seguintes.
  const show = (node) => {
    resetScroll();
    screen.replaceChildren(node);
    screen.hidden = false;
    resetScroll();
    requestAnimationFrame(() => { resetScroll(); requestAnimationFrame(resetScroll); });
  };
  const paintSound = () => {
    const on = isSoundOn();
    const label = `${T.sound}: ${on ? T.on : T.off}`;
    soundBtn.replaceChildren(svgIcon(on ? ICONS.on : ICONS.off));
    soundBtn.setAttribute('aria-label', label);
    soundBtn.setAttribute('aria-pressed', String(on));
    soundBtn.title = label;
  };
  // Altura real do cabeçalho: o HUD gruda logo abaixo dele.
  const syncTopbar = () => {
    const bar = document.querySelector('.topbar');
    if (bar) document.documentElement.style.setProperty('--topbar-h', `${bar.offsetHeight}px`);
  };
  const flash = (cls, ms) => {
    document.body.classList.remove(cls);
    void document.body.offsetWidth; // reinicia a animação se repetir em sequência
    document.body.classList.add(cls);
    setTimeout(() => document.body.classList.remove(cls), ms);
  };
  const start = () => {
    unlockAudio();
    stopTimer();
    // Sessão da história: o cabeçalho fica só com logo, "← Catálogo" e o ícone de som (cenas e final).
    document.body.classList.add('in-session');
    syncTopbar();
    requestAnimationFrame(syncTopbar);
    state = createState(story);
    critShown = false;
    root.classList.remove('end-s');
    intro.hidden = true;
    renderScene();
  };

  // ---------- Timer de tensão (pausa com a aba oculta; décimos e radar nos últimos 5 s) ----------
  function stopTimer() {
    if (timer) clearInterval(timer.id);
    timer = null;
  }
  function startTimer(sec, box, onEnd) {
    stopTimer();
    const bar = box.querySelector('.timer-fill');
    const label = box.querySelector('.timer-sec');
    const t = { total: sec * 1000, left: sec * 1000, last: performance.now(), id: 0, slot: '' };
    // setInterval (e não requestAnimationFrame): o tempo real conta mesmo com quadros limitados.
    const step = () => {
      if (timer !== t) return;
      const now = performance.now();
      // Aba oculta = tempo congelado. Saltos > 3 s (aba suspensa, celular bloqueado) também não contam.
      const gap = now - t.last;
      const dt = document.visibilityState === 'hidden' || gap > 3000 ? 0 : gap;
      t.last = now;
      t.left = Math.max(0, t.left - dt);
      const s = t.left / 1000;
      bar.style.transform = `scaleX(${t.left / t.total})`;
      let text = `${Math.ceil(s)}s`;
      if (s <= 5) {
        box.classList.add('urgent');
        text = `${s.toFixed(1).padStart(4, '0')}s`; // 04.7s
        // Radar: 1 pulso por segundo de 5 a 2 s; depois 2 por segundo e mais agudo.
        const slot = s > 2 ? `s${Math.ceil(s)}` : `h${Math.ceil(s * 2)}`;
        if (s > 0 && slot !== t.slot) { t.slot = slot; play(s > 2 ? 'tick' : 'tickHi'); }
      }
      if (label.textContent !== text) label.textContent = text;
      if (t.left <= 0) { stopTimer(); onEnd(); }
    };
    timer = t;
    t.id = setInterval(step, 100);
  }
  document.addEventListener('visibilitychange', () => { if (timer) timer.last = performance.now(); });

  // ---------- HUD de telemetria: HP e Mana segmentados com rastro de dano, PTS e timer ----------
  function meter(cls, label, value, max, prevValue) {
    const ratio = (v) => (max ? clamp(Math.max(0, v) / max, 0, 1) : 0);
    const from = ratio(prevValue ?? value);
    const to = ratio(value);
    const fill = el('span', 'fill');
    const ghost = el('span', 'ghost'); // rastro branco/carmesim que desliza 350 ms depois
    fill.style.transform = `scaleX(${from})`;
    ghost.style.transform = `scaleX(${from})`;
    const box = el('div', `meter ${cls}${to < from ? ' drop' : ''}`, null,
      el('span', 'm-label', label), el('span', 'm-value', `${value}/${max}`), el('span', 'track seg', null, ghost, fill));
    return { box, grow: () => { fill.style.transform = `scaleX(${to})`; ghost.style.transform = `scaleX(${to})`; } };
  }

  function buildHud(before, delta, timerSec) {
    const sv = story.vitals;
    const v = state.vitals;
    const prev = before?.vitals;
    const from = before ? liveScore(before) : liveScore(state);
    const to = liveScore(state);
    const hp = meter('hp', sv.hp.label, v.hp, v.maxHp, prev?.hp);
    const res = sv.resource ? meter('res', sv.resource.label, v.res, v.maxRes, prev?.res) : null;
    const ptsValue = el('strong', 'odo', fmtNum(from));
    // Pílula viva do multiplicador de risco, colada ao PTS (pisca quando sobe).
    const mult = el('span', `mult${delta?.mult > 0 ? ' bump' : ''}`, `×${Number(state.mult || 1).toFixed(1)}`);
    mult.setAttribute('aria-label', `${T.mult} ×${Number(state.mult || 1).toFixed(2)}`);
    const pts = el('div', 'pts', null, el('span', 'm-label', T.pts), mult, ptsValue);
    const timerBox = timerSec ? el('div', 'timer', null, el('span', 'timer-track', null, el('span', 'timer-fill')), el('span', 'timer-sec', `${timerSec}s`)) : null;
    if (timerBox) timerBox.setAttribute('aria-label', T.timer);
    // Pista de deltas em 3 colunas alinhadas ao HUD: HP/Bloq · Mana · PTS.
    const cols = [el('div', 'lane-col'), res ? el('div', 'lane-col') : null, el('div', 'lane-col pts-col')];
    const lane = el('div', 'hud-delta-lane', null, ...cols);
    lane.setAttribute('aria-hidden', 'true');
    const box = el('div', `hud${res ? '' : ' no-res'}`, null, hp.box, res && res.box, pts, timerBox, lane);
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'HUD');
    // Depois de montado: barras caem/sobem (com rastro), PTS gira e as pílulas aparecem na pista.
    const animate = () => {
      requestAnimationFrame(() => requestAnimationFrame(() => { hp.grow(); res?.grow(); }));
      countUp(ptsValue, from, to, 450, fmtNum);
      if (to > from) pts.classList.add('up');
      // v3.1.1: no máximo 3 pílulas, uma por coluna, numa única linha (nunca empilham nem cortam):
      //   coluna 1 = HP máx > HP > bloqueio · coluna 2 = Mana · coluna 3 = multiplicador > PTS.
      // Atributos e memórias NÃO aparecem durante o combate (continuam no motor e na tela final).
      const vc = delta?.vitals;
      if (vc) {
        const hpTag = sv.hp.label.toUpperCase();
        if (vc.maxHp) deltaPill(cols[0], `${signed(vc.maxHp)} ${hpTag} ${T.maxHp.toUpperCase()}`, 'neg', 0);
        else if (vc.hp) deltaPill(cols[0], `${signed(vc.hp)} ${hpTag}`, vc.hp > 0 ? 'pos' : 'neg', 0);
        else if (vc.blocked) deltaPill(cols[0], `${T.blockedShort} ${vc.blocked}`, 'info', 0);
        if (vc.res && cols[1]) deltaPill(cols[1], `${signed(vc.res)} ${sv.resource.label.toUpperCase()}`, vc.res > 0 ? 'mana' : 'neg', 1);
      }
      if (delta?.mult > 0) deltaPill(cols[2], `+${delta.mult.toFixed(1)}×`, 'gold', 2);
      else if (to > from) deltaPill(cols[2], `+${fmtNum(to - from)} ${T.pts}`, 'gold', 2);
    };
    return { box, animate, timerBox };
  }

  // Estímulos sonoros e visuais da transição: dano, entrada no estado crítico e pontos.
  function cues(before, delta) {
    if (!delta || !state.vitals) return;
    if (delta.vitals?.hp < 0) { feedback('damage'); flash('fx-hit', 600); }
    if (isCritical(story, state) && !(before && isCritical(story, before))) setTimeout(() => feedback('heartbeat'), 260);
    if (liveScore(state) > liveScore(before)) setTimeout(() => play('score'), 180);
  }

  // Linha de consequência [SISTEMA] > ... — texto inteiro no DOM; a entrada anima a linha toda.
  function beat(delta) {
    if (!delta || (!delta.feedback && !delta.timeout)) return null;
    const box = el('div', `beat${delta.timeout ? ' timeout' : ''}`, null, el('span', 'sys-label', prefix));
    if (delta.timeout) box.append(el('span', 'beat-alert', `[${T.timeout}]`));
    if (delta.feedback) box.append(renderFormattedText(el('span', 'beat-text', '> '), delta.feedback));
    return box;
  }

  function lockHint(req = {}) {
    if (req.critical) return `🔒 ${T.lockCritical} · ${story.vitals.hp.label} ≤ ${story.vitals.hp.critical}`;
    const attr = Object.entries(req.minAttr || {})[0];
    if (attr) return `🔒 ${T.lockAttr} ${story.attributes[attr[0]]?.label || attr[0]} ${attr[1]}`;
    return `🔒 ${T.lockFlags}`;
  }

  // Módulo tático de escolha: índice 01/02/03 + barra lateral por tipo
  // (padrão = tema, risco alto = alerta, rota liberada = dourado, travada = cinza tracejado).
  function choiceButton({ choice, gated, affordable, locked }, idx) {
    const kind = locked ? 'locked' : gated ? 'route' : choice.risk === 'high' ? 'risk' : 'std';
    const cls = ['choice', `k-${kind}`, choice.title ? 'two-layer' : '', !locked && !affordable ? 'no-res' : ''];
    const btn = button(cls.filter(Boolean).join(' '), null, () => {
      if (btn.disabled || busy) return;
      busy = true;
      stopTimer();
      feedback(choice.requires ? 'unlock' : 'click');
      btn.classList.add('fired'); // compressão + flash de borda + onda luminosa
      btn.parentElement?.classList.add('committed');
      if (reducedMotion()) proceed(choice);
      else setTimeout(() => proceed(choice), 150);
    });
    const badge = choice.badge ? el('span', 'c-badge', choice.badge) : null;
    const body = el('span', 'c-body');
    if (choice.title) {
      body.append(el('span', 'c-top', null, el('span', 'c-title', choice.title), badge));
      if (choice.subtitle) body.append(el('span', 'c-sub', choice.subtitle));
    } else {
      body.append(el('span', 'c-top', null, el('span', 'c-text', choice.text), badge));
    }
    const resLabel = story.vitals?.resource?.label;
    if (locked) {
      body.append(el('span', 'lock-hint', lockHint(choice.requires)));
    } else {
      if (gated) body.append(el('span', 'badge', T.unlockedRoute)); // selo discreto de rota desbloqueada
      if (costOf(choice) && resLabel) body.append(el('span', 'cost', `◇ ${costOf(choice)} ${resLabel}${affordable ? '' : ` · ${T.noResource}`}`));
    }
    btn.append(el('span', 'c-index', String(idx + 1).padStart(2, '0')), body);
    btn.disabled = locked || !affordable;
    return btn;
  }

  // Aplica a escolha (clique ou tempo esgotado) e decide a próxima tela.
  function proceed(choice, opts = {}) {
    stopTimer();
    const before = state;
    const result = applyChoice(story, state, choice, opts);
    state = result.state;
    if (result.ending) renderEnding(result.ending, result.delta, before);
    else renderScene(result.delta, before);
  }

  // Tempo esgotado: dano de hesitação + escolha de fallback. Nunca trava o jogo.
  function onTimeout() {
    const choice = timeoutChoice(story, state);
    if (!choice || busy) return;
    busy = true;
    flash('fx-timeout', 700);
    proceed(choice, { timeout: true });
  }

  // Janela do Sistema: painel de vidro chanfrado flutuando em 3D sobre a arte.
  function holoWindow(scene, delta, crit) {
    const act = String(actNumber(story, state.scene, scene.tag)).padStart(2, '0');
    const status = el('span', `tel-status${crit ? ' crit' : ''}`, crit ? T.critLink : T.live);
    const telemetry = el('p', 'sys-telemetry', null, el('span', 'tel-link', `SYS.LINK // ${T.act} ${act}`), status);
    telemetry.setAttribute('aria-hidden', 'true');
    const win = el('section', 'sys-window', null, telemetry,
      el('p', 'sys-head', null, el('span', 'sys-label', prefix), el('span', 'scene-tag', scene.tag)),
      beat(delta),
      renderParagraphs('scene-text', scene.text));
    return el('div', 'holo-tilt', null, el('div', 'holo', null, el('span', 'holo-flash'), win));
  }

  // Alerta de clímax (1ª entrada no limiar crítico): banner holográfico de 650 ms, sem bloquear cliques.
  function critAlert() {
    const banner = el('div', 'crit-banner', null, el('span', null, T.critBanner));
    banner.setAttribute('role', 'status');
    root.append(banner);
    feedback('impact');
    setTimeout(() => banner.remove(), reducedMotion() ? 1200 : 700);
  }

  function renderScene(delta = null, before = null) {
    busy = false;
    const scene = story.scenes[state.scene];
    const options = availableChoices(story, state);
    const hiddenRoute = options.some((o) => o.gated);
    const crit = isCritical(story, state);
    root.classList.toggle('state-critical', crit); // classe global: bordas, janela e telemetria em alerta
    setProgress((state.path.length + 1) / (Object.keys(story.scenes).length + 1));
    const timerSec = sceneTimer(story, state);
    const hudParts = state.vitals ? buildHud(before, delta, timerSec) : null;
    const states = `${actClass(story, state.scene, scene.tag)}${hiddenRoute ? ' bd-hidden' : ''}`;
    const tilt = holoWindow(scene, delta, crit);
    const stage = el('div', 'holo-stage', null, visual(scene.image, states), el('div', 'stage-fx'), tilt); // v3.1.1: sem pílulas de atributo/memória sobre a arte
    bindTilt(stage, tilt);
    // 1ª entrada no estado crítico: alerta antes de o botão dourado acender.
    const critEntry = crit && !critShown && Boolean(before) && !isCritical(story, before);
    if (critEntry) critShown = true;
    const dense = options.length >= 4; // 4+ opções: módulo compacto para caber em 360x740
    const art = el('article', `scene enter${scene.highTension ? ' tension' : ''}${dense ? ' dense' : ''}${critEntry ? ' crit-entry' : ''}`, null,
      hudParts && hudParts.box, stage, el('div', `choices${dense ? ' choices-dense' : ''}`, null, ...options.map(choiceButton)));
    backdrop.set(scene.image);
    show(art);
    if (critEntry) critAlert();
    hudParts?.animate();
    play('boot');
    cues(before, delta);
    if (timerSec && hudParts?.timerBox) startTimer(timerSec, hudParts.timerBox, onTimeout);
  }

  // Copia texto: Clipboard API e, sem ela, o caminho antigo com <textarea> temporário.
  async function copyText(text) {
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
    } catch { /* cai no plano B */ }
    const area = el('textarea', 'copy-buffer');
    area.value = text;
    area.setAttribute('readonly', '');
    document.body.append(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    area.remove();
    return ok;
  }

  // Linha de transparência abaixo do selo (por que este Rank?).
  function rankLine(d) {
    if (!story.vitals) return null;
    if (d.rank === 'S') return T.rankLineS;
    if (d.rank === 'A' && d.ending.rarity === 'Secreto' && d.priorDeaths > 0) return T.rankLineA;
    if (d.rank === 'F') return T.rankLineF;
    return null;
  }

  function renderEnding(endingId, delta = null, before = null) {
    stopTimer();
    busy = false;
    root.classList.remove('state-critical');
    const d = diagnose(story, state, endingId, getDeaths(story.id));
    const isDeath = d.ending.type === 'death';
    if (isDeath) addDeath(story.id); else resetDeaths(story.id);
    // Áudio por tier: morte · C/B fria e seca · A densa e sombria · S impacto + ressonância cristalina.
    feedback(isDeath ? 'death' : { S: 'endingS', A: 'endingHigh' }[d.rank] || 'endingLow');
    root.classList.toggle('end-s', d.rank === 'S');
    setProgress(1);
    const unlocked = unlockEnding(story.id, endingId);
    // Recorde pessoal: só vitórias contam (primeira vitória ou score acima do melhor anterior).
    const isRecord = !isDeath && d.score != null && saveBest(story.id, d.score);
    const rarityKey = String(d.ending.rarity).toLowerCase();
    const rk = d.rank.toLowerCase();
    const seal = el('div', `rank-seal rank-${rk}`, null, el('span', null, T.rank.toUpperCase()), el('strong', null, d.rank));
    seal.setAttribute('aria-label', `${T.rank} ${d.rank}`);
    const head = el('div', 'ending-head', null, el('div', `seal-wrap rank-${rk}`, null, seal), el('div', null, null,
      el('span', `rarity rarity-${rarityKey}`, T.rarity[d.ending.rarity] || d.ending.rarity),
      el('h2', null, d.ending.title), el('p', 'archetype', d.ending.archetype)));
    const line = rankLine(d);
    // Score final: o odômetro SEMPRE gira de 0 até o valor final (nunca conta para trás).
    const scoreValue = d.score != null ? el('strong', 'odo', fmtNum(0)) : null;
    const hpLabel = story.vitals?.hp?.label;
    let hpText = '';
    if (d.vitals) hpText = d.signalLost ? `${T.signalLost} · 0 ${hpLabel}` : `${hpLabel} ${d.vitals.hp}/${d.vitals.maxHp}`;
    const stats = scoreValue ? el('div', 'stat-row', null,
      el('p', `stat score${isRecord ? ' record' : ''}`, null, el('span', 'stat-label', T.finalScore), scoreValue,
        isRecord ? el('span', 'record-tag', T.newRecord) : null,
        d.penalty ? el('span', 'stat-note', T.deathPenalty) : null),
      el('p', `stat vital${d.signalLost ? ' lost' : ''}`, null, el('span', 'stat-label', T.vital),
        el('strong', 'stat-value', hpText))) : null;
    const status = el('p', 'share-status');
    status.setAttribute('aria-live', 'polite');
    const shareBtn = button('btn ghost', T.share, async () => {
      shareBtn.disabled = true;
      status.textContent = T.sharing;
      try {
        const canvas = await drawCard(story, d, T, { prefix, isRecord });
        const outcome = await shareCard(canvas, `${story.id}-${endingId}.png`, d.ending.title);
        status.textContent = { shared: T.shared, downloaded: T.downloaded, error: T.shareError }[outcome] || '';
      } catch {
        status.textContent = T.shareError;
      }
      shareBtn.disabled = false;
    });
    // Desafio pronto para colar em comentários: história, Rank, Score, HP e a URL limpa.
    const copyBtn = button('btn ghost compact', T.copy, async () => {
      const parts = [`RANK ${d.rank}`];
      if (d.score != null) parts.push(`${fmtNum(d.score)} PTS`);
      if (hpText) parts.push(hpText);
      // URL pública limpa (sem .html e sem parâmetros como ?rec=1), sempre no domínio oficial.
      const url = `${CONFIG.siteUrl}${location.pathname.replace(/\.html$/, '')}`;
      const ok = await copyText(`${story.title} · ${CONFIG.siteName} — ${parts.join(' · ')}. ${T.challengeAsk} ${url}`);
      copyBtn.textContent = ok ? T.copied : T.copy;
      copyBtn.classList.toggle('done', ok);
      if (!ok) status.textContent = T.copyError;
      setTimeout(() => { copyBtn.textContent = T.copy; copyBtn.classList.remove('done'); }, 2000);
    });
    // Dica de replay: com todos os finais descobertos, vira um selo discreto de conclusão.
    const endingIds = Object.keys(story.endings);
    const found = unlocked.filter((id) => endingIds.includes(id)).length;
    const secretId = endingIds.find((id) => story.endings[id].rarity === 'Secreto');
    const secretPending = story.replayHint && secretId && !unlocked.includes(secretId);
    let hintNode = null;
    if (found >= endingIds.length) hintNode = el('p', 'all-clear', T.allEndings.replace('{n}', String(endingIds.length)));
    else if (d.rank !== 'S') hintNode = el('p', 'replay-hint', secretPending ? story.replayHint : T.replayHint);
    const bd = isDeath ? 'bd-death' : `bd-ending rar-${rarityKey}`;
    const stage = el('div', 'stage slim', null, visual(d.ending.image, `slim ${bd}`), el('div', 'stage-fx'), beat(delta));
    // Acima da dobra: banner → Rank + título → linha do Rank → Score/sinal vital → desfecho → pista → botões.
    const art = el('article', `ending enter ${isDeath ? 'is-death' : 'is-final'}`, null,
      stage,
      el('p', 'scene-tag', isDeath ? T.deathTag : T.finalTag), head,
      line ? el('p', `rank-line rank-${rk}`, line) : null,
      stats,
      renderFormattedText(el('p', 'ending-text'), d.ending.summary),
      hintNode,
      el('div', 'actions', null, button('btn primary', T.retry, start), shareBtn, copyBtn), status,
      miniBars(d)); // abaixo da dobra: atributos, perfil e memórias
    if (!isDeath) {
      // Sem repetição: cada frase aparece uma única vez (linha-chave, perfil e lista de decisões).
      const norm = (t) => String(t || '').trim().toLowerCase();
      const shown = new Set([norm(d.ending.summary)]);
      const keyLine = d.insights[d.insights.length - 1];
      if (keyLine) { art.append(el('p', 'key-line', keyLine)); shown.add(norm(keyLine)); }
      if (d.profile && !shown.has(norm(d.profile))) {
        art.append(el('h3', null, T.profile), el('p', 'profile', d.profile));
        shown.add(norm(d.profile));
      }
      const rest = d.insights.filter((t) => {
        const k = norm(t);
        if (!k || shown.has(k)) return false;
        shown.add(k);
        return true;
      });
      if (rest.length) art.append(el('h3', null, T.insights), el('ul', 'insights', null, ...rest.map((t) => el('li', null, t))));
    }
    const collection = el('div', 'collection');
    renderCollection(collection, story, unlocked);
    art.append(collection);
    if (CONFIG.ADS_ENABLED) {
      const ad = el('div', 'ad-slot ad-inline'); // slot 2 (morte precoce) ou 3 (resultado final)
      ad.dataset.slot = isDeath ? 'death' : 'result';
      ad.setAttribute('aria-hidden', 'true');
      art.append(ad);
    }
    backdrop.set(d.ending.image);
    show(art); // show() zera a rolagem antes e depois: a tela final abre no topo exato (banner + Rank)
    if (scoreValue) countUp(scoreValue, 0, d.score, 900, fmtNum);
    if (isDeath) flash('fx-death', 900);
  }

  try {
    story = await loadJSON(root.dataset.story);
    setLang(pageLang());
    const theme = themeOf(story);
    document.body.dataset.theme = theme;
    prefix = T.themePrefix?.[theme] || T.system;
    preloadImages(story); // nenhuma troca de cena espera a imagem decodificar
    document.getElementById('cover')?.replaceWith(visual(story.cover, 'cover act-1'));
    renderCollection(document.getElementById('collection'), story, getUnlocked(story.id));
    paintSound();
    soundBtn.hidden = false;
    soundBtn.addEventListener('click', () => {
      setSound(!isSoundOn());
      paintSound();
      feedback('click');
    });
    syncTopbar();
    window.addEventListener('resize', syncTopbar);
    startBtn.disabled = false;
    startBtn.addEventListener('click', start);
    if (new URLSearchParams(location.search).get('validate') === '1') runValidator(story);
  } catch {
    intro.append(el('p', 'error', T.loadError));
  }
}

// Anúncios: só aparecem (e só reservam espaço) com ADS_ENABLED = true.
if (CONFIG.ADS_ENABLED) {
  document.body.classList.add('ads-on');
  document.querySelectorAll('.ad-slot').forEach((slot) => { slot.hidden = false; });
}

// Modo gravação (?rec=1): cada toque/clique acende um anel neon no ponto exato (para vídeos).
// Fora de ?rec=1 nada disso existe.
if (new URLSearchParams(location.search).get('rec') === '1') {
  document.body.classList.add('rec-mode');
  document.addEventListener('pointerdown', (e) => {
    const ring = el('span', 'tap-ring');
    ring.setAttribute('aria-hidden', 'true');
    ring.style.left = `${e.clientX}px`;
    ring.style.top = `${e.clientY}px`;
    ring.addEventListener('animationend', () => ring.remove());
    setTimeout(() => ring.remove(), 600);
    document.body.append(ring);
  }, { passive: true, capture: true });
}

const catalogRoot = document.getElementById('catalog');
const gameRoot = document.getElementById('game');
if (catalogRoot) renderCatalog(catalogRoot);
else if (gameRoot) initGame(gameRoot);
