// ui.js — ponto de entrada: catálogo (index) e jogo (/pt e /en).
// Segurança: dados do JSON entram SOMENTE via textContent, createTextNode e document.createElement.
import { CONFIG } from './config.js';
import { createState, availableChoices, applyChoice, diagnose, isCritical, costOf, sceneTimer, timeoutChoice, liveScore } from './engine.js';
import { getUnlocked, unlockEnding, getDeaths, addDeath, resetDeaths, getLang, setLang } from './storage.js';
import { drawCard, shareCard } from './card.js';
import { runValidator } from './validator.js';
import { feedback, play, isSoundOn, setSound, unlockAudio } from './fx.js';

const pageLang = () => (document.documentElement.lang.startsWith('en') ? 'en' : 'pt');
let T = CONFIG.i18n[pageLang()];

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

async function loadJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
  return res.json();
}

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

// Variação do backdrop: número do ato lido do "tag" (ATO II, ACT III...) ou índice da cena.
function actClass(story, sceneId, tag) {
  const roman = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6 };
  const match = String(tag || '').match(/\b(VI|IV|V|III|II|I)\b/);
  const n = match ? roman[match[1]] : Object.keys(story.scenes).indexOf(sceneId) + 1;
  return `act-${((Math.max(n, 1) - 1) % 4) + 1}`;
}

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

// Mini-painel com as barras dos 4 atributos (o dominante usa a cor de destaque).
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
      card.style.setProperty('--accent', s.accentColor);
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

// Contador "odômetro": anima o número de "from" até "to" (easing de saída).
function countUp(node, from, to, ms, fmt) {
  if (from === to || reducedMotion()) { node.textContent = fmt(to); return; }
  node.classList.add('rolling');
  const t0 = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - t0) / ms);
    node.textContent = fmt(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
    if (k < 1) requestAnimationFrame(step); else node.classList.remove('rolling');
  };
  requestAnimationFrame(step);
}

// Número flutuante efêmero (-14 HP, BLOQ 12, +320 PTS) que sobe e some em 900 ms.
function floatNum(host, text, tone, i = 0) {
  const f = el('span', `float ${tone}`, text);
  f.style.animationDelay = `${i * 120}ms`;
  f.addEventListener('animationend', () => f.remove());
  setTimeout(() => f.remove(), 1400 + i * 120); // garantia quando as animações estão desligadas
  host.append(f);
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
  let timer = null; // timer de tensão da cena atual
  const fmtNum = (n) => Number(n || 0).toLocaleString(pageLang() === 'pt' ? 'pt-BR' : 'en-US');

  const setProgress = (ratio) => {
    progress.hidden = false;
    progress.firstChild.style.width = `${Math.round(Math.min(1, ratio) * 100)}%`;
  };
  // Sobe ao topo ANTES de trocar o DOM: evita o "flash" da parte de baixo na transição.
  const show = (node) => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    screen.replaceChildren(node);
    screen.hidden = false;
  };
  const paintSound = () => {
    const on = isSoundOn();
    soundBtn.textContent = `${on ? '🔊' : '🔇'} ${T.sound}: ${on ? 'On' : 'Off'}`;
    soundBtn.setAttribute('aria-pressed', String(on));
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
    document.body.classList.add('in-game');
    soundBtn.hidden = false;
    syncTopbar();
    state = createState(story);
    intro.hidden = true;
    renderScene();
  };

  // ---------- Timer de tensão (pausa com a aba oculta; tique-taque nos últimos 5 s) ----------
  function stopTimer() {
    if (timer) clearInterval(timer.id);
    timer = null;
  }
  function startTimer(sec, box, onEnd) {
    stopTimer();
    const bar = box.querySelector('.timer-fill');
    const label = box.querySelector('.timer-sec');
    const t = { total: sec * 1000, left: sec * 1000, last: performance.now(), id: 0, shown: null };
    // setInterval (e não requestAnimationFrame): o tempo real conta mesmo com quadros limitados.
    const step = () => {
      if (timer !== t) return;
      const now = performance.now();
      // Aba oculta = tempo congelado. Saltos > 3 s (aba suspensa, celular bloqueado) também não contam.
      const gap = now - t.last;
      const dt = document.visibilityState === 'hidden' || gap > 3000 ? 0 : gap;
      t.last = now;
      t.left -= dt;
      const secLeft = Math.max(0, Math.ceil(t.left / 1000));
      bar.style.transform = `scaleX(${Math.max(0, t.left / t.total)})`;
      if (secLeft !== t.shown) {
        t.shown = secLeft;
        label.textContent = `${secLeft}s`;
        if (secLeft <= 5 && secLeft > 0) { box.classList.add('urgent'); play('tick'); }
      }
      if (t.left <= 0) { stopTimer(); onEnd(); }
    };
    timer = t;
    t.id = setInterval(step, 100);
  }
  document.addEventListener('visibilitychange', () => { if (timer) timer.last = performance.now(); });

  // ---------- HUD fixo: HP, recurso, PTS e timer ----------
  function meter(cls, label, value, max, prevValue) {
    const fill = el('span', 'fill');
    const pct = (v) => `${max ? (Math.max(0, v) / max) * 100 : 0}%`;
    fill.style.width = pct(prevValue ?? value);
    const box = el('div', `meter ${cls}`, null, el('span', 'm-label', label), el('span', 'm-value', `${value}/${max}`), el('span', 'track', null, fill));
    return { box, grow: () => { fill.style.width = pct(value); } };
  }

  function buildHud(before, delta, timerSec) {
    const sv = story.vitals;
    const v = state.vitals;
    const prev = before?.vitals;
    const crit = isCritical(story, state);
    const from = before ? liveScore(before) : liveScore(state);
    const to = liveScore(state);
    const hp = meter('hp', sv.hp.label, v.hp, v.maxHp, prev?.hp);
    const res = sv.resource ? meter('res', sv.resource.label, v.res, v.maxRes, prev?.res) : null;
    const ptsValue = el('strong', 'odo', fmtNum(from));
    const pts = el('div', 'pts', null, el('span', 'm-label', T.pts), ptsValue);
    const timerBox = timerSec ? el('div', 'timer', null, el('span', 'timer-track', null, el('span', 'timer-fill')), el('span', 'timer-sec', `${timerSec}s`)) : null;
    if (timerBox) timerBox.setAttribute('aria-label', T.timer);
    const box = el('div', `hud${crit ? ' critical' : ''}`, null, hp.box, res && res.box, pts, timerBox);
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'HUD');
    // Depois de montado: barras deslizam, PTS gira e os números flutuam.
    const animate = () => {
      requestAnimationFrame(() => { hp.grow(); res?.grow(); });
      countUp(ptsValue, from, to, 350, fmtNum);
      const vc = delta?.vitals;
      let i = 0;
      if (vc) {
        const hpTag = sv.hp.label.toUpperCase();
        if (vc.blocked) floatNum(hp.box, `${T.blockedShort} ${vc.blocked}`, 'info', i++);
        if (vc.hp) floatNum(hp.box, `${signed(vc.hp)} ${hpTag}`, vc.hp > 0 ? 'pos' : 'neg', i++);
        if (vc.maxHp) floatNum(hp.box, `${signed(vc.maxHp)} ${hpTag} ${T.maxHp.toUpperCase()}`, 'neg', i++);
        if (vc.res && res) floatNum(res.box, `${signed(vc.res)} ${sv.resource.label.toUpperCase()}`, vc.res > 0 ? 'mana' : 'neg', 0);
      }
      if (to > from) floatNum(pts, `+${fmtNum(to - from)} ${T.pts}`, 'gold', 0);
    };
    return { box, animate, timerBox };
  }

  // Estímulos sonoros e visuais da transição: dano, entrada no estado crítico e pontos.
  function cues(before, delta) {
    if (!delta || !state.vitals) return;
    if (delta.vitals?.hp < 0) { feedback('damage'); flash('fx-hit', 600); }
    if (isCritical(story, state) && !(before && isCritical(story, before))) setTimeout(() => feedback('heartbeat'), 260);
    if (liveScore(state) > liveScore(before)) setTimeout(() => play('score'), 160);
  }

  // Linha de impacto [SISTEMA] no topo da janela (alerta de tempo + feedback da escolha).
  function beat(delta) {
    if (!delta || (!delta.feedback && !delta.timeout)) return null;
    const box = el('div', `beat${delta.timeout ? ' timeout' : ''}`, null, el('span', 'sys-label', T.system));
    if (delta.timeout) box.append(el('span', 'beat-alert', `[${T.timeout}]`));
    if (delta.feedback) box.append(renderFormattedText(el('span', 'beat-text', '> '), delta.feedback));
    return box;
  }

  // Pílulas de atributo e memória sobre a arte ("+1 Estratégia", "◆ Memória gravada").
  function toasts(delta) {
    const items = delta.attrs.map(([key, v]) => el('span', `toast ${v > 0 ? 'pos' : 'neg'}`, `${signed(v)} ${story.attributes[key].label}`));
    if (delta.flags.length) items.push(el('span', 'toast mem', T.memory));
    if (!items.length) return null;
    items.forEach((item, i) => { item.style.animationDelay = `${i * 90}ms`; });
    const box = el('div', 'toasts', null, ...items);
    box.setAttribute('aria-live', 'polite');
    setTimeout(() => box.remove(), 2800);
    return box;
  }

  function lockHint(req = {}) {
    if (req.critical) return `🔒 ${T.lockCritical} · ${story.vitals.hp.label} ≤ ${story.vitals.hp.critical}`;
    const attr = Object.entries(req.minAttr || {})[0];
    if (attr) return `🔒 ${T.lockAttr} ${story.attributes[attr[0]]?.label || attr[0]} ${attr[1]}`;
    return `🔒 ${T.lockFlags}`;
  }

  // Botão em 2 camadas (title + subtitle + badge) ou "text" simples nas histórias antigas.
  function choiceButton({ choice, gated, affordable, locked }) {
    const cls = ['choice', choice.title ? 'two-layer' : '', gated ? 'gated' : '', locked ? 'locked' : '', !locked && !affordable ? 'no-res' : ''];
    const btn = button(cls.filter(Boolean).join(' '), null, () => {
      if (btn.disabled) return;
      feedback(choice.requires ? 'unlock' : 'click');
      proceed(choice);
    });
    const badge = choice.badge ? el('span', 'c-badge', choice.badge) : null;
    if (choice.title) {
      btn.append(el('span', 'c-top', null, el('span', 'c-title', choice.title), badge));
      if (choice.subtitle) btn.append(el('span', 'c-sub', choice.subtitle));
    } else {
      btn.append(...[el('span', 'c-text', choice.text), badge].filter(Boolean)); // append(null) viraria o texto "null"
    }
    const resLabel = story.vitals?.resource?.label;
    if (locked) {
      btn.append(el('span', 'lock-hint', lockHint(choice.requires)));
    } else {
      if (gated) btn.append(el('span', 'badge', T.unlockedRoute)); // selo discreto de rota desbloqueada
      if (costOf(choice) && resLabel) btn.append(el('span', 'cost', `◇ ${costOf(choice)} ${resLabel}${affordable ? '' : ` · ${T.noResource}`}`));
    }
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
    if (!choice) return;
    flash('fx-timeout', 700);
    proceed(choice, { timeout: true });
  }

  function renderScene(delta = null, before = null) {
    const scene = story.scenes[state.scene];
    const options = availableChoices(story, state);
    const hiddenRoute = options.some((o) => o.gated);
    const crit = isCritical(story, state);
    setProgress((state.path.length + 1) / (Object.keys(story.scenes).length + 1));
    const timerSec = sceneTimer(story, state);
    const hudParts = state.vitals ? buildHud(before, delta, timerSec) : null;
    const states = `${actClass(story, state.scene, scene.tag)}${hiddenRoute ? ' bd-hidden' : ''}`;
    const stage = el('div', 'stage', null, visual(scene.image, states), delta && toasts(delta));
    const windowBox = el('section', 'sys-window', null,
      el('p', 'sys-head', null, el('span', 'sys-label', T.system), el('span', 'scene-tag', scene.tag)),
      beat(delta),
      renderFormattedText(el('p', 'scene-text'), scene.text));
    const art = el('article', `scene enter${crit ? ' critical' : ''}${scene.highTension ? ' tension' : ''}`, null,
      hudParts && hudParts.box, stage, windowBox, el('div', 'choices', null, ...options.map(choiceButton)));
    show(art);
    hudParts?.animate();
    cues(before, delta);
    if (timerSec && hudParts?.timerBox) startTimer(timerSec, hudParts.timerBox, onTimeout);
  }

  function renderEnding(endingId, delta = null, before = null) {
    stopTimer();
    const d = diagnose(story, state, endingId, getDeaths(story.id));
    const isDeath = d.ending.type === 'death';
    if (isDeath) addDeath(story.id); else resetDeaths(story.id);
    feedback(isDeath ? 'death' : 'ending');
    setProgress(1);
    document.body.classList.remove('in-game'); // partida encerrada: troca de idioma volta ao cabeçalho
    const unlocked = unlockEnding(story.id, endingId);
    const rarityKey = String(d.ending.rarity).toLowerCase();
    const seal = el('div', `rank-seal rank-${d.rank.toLowerCase()}`, null, el('span', null, T.rank.toUpperCase()), el('strong', null, d.rank));
    seal.setAttribute('aria-label', `${T.rank} ${d.rank}`);
    const head = el('div', 'ending-head', null, seal, el('div', null, null,
      el('span', `rarity rarity-${rarityKey}`, T.rarity[d.ending.rarity] || d.ending.rarity),
      el('h2', null, d.ending.title), el('p', 'archetype', d.ending.archetype)));
    const scoreFrom = (before && liveScore(before)) || 0;
    const scoreValue = d.score != null ? el('strong', 'odo', fmtNum(scoreFrom)) : null;
    const status = el('p', 'share-status');
    status.setAttribute('aria-live', 'polite');
    const shareBtn = button('btn ghost', T.share, async () => {
      shareBtn.disabled = true;
      status.textContent = T.sharing;
      try {
        const outcome = await shareCard(await drawCard(story, d, T), `${story.id}-${endingId}.png`, d.ending.title);
        status.textContent = { shared: T.shared, downloaded: T.downloaded, error: T.shareError }[outcome] || '';
      } catch {
        status.textContent = T.shareError;
      }
      shareBtn.disabled = false;
    });
    // Pista de replay (só sem Rank S): aponta o final secreto enquanto ele não foi descoberto.
    const secretId = Object.keys(story.endings).find((id) => story.endings[id].rarity === 'Secreto');
    const secretPending = story.replayHint && secretId && !unlocked.includes(secretId);
    const hint = d.rank !== 'S' ? (secretPending ? story.replayHint : T.replayHint) : null;
    const stage = el('div', 'stage slim', null, visual(d.ending.image, `slim ${isDeath ? 'bd-death' : `bd-ending rar-${rarityKey}`}`), beat(delta));
    // Acima da dobra: banner → Rank + Score + HP + título → desfecho curto → pista → botões.
    const art = el('article', `ending enter ${isDeath ? 'is-death' : 'is-final'}`, null,
      stage,
      el('p', 'scene-tag', isDeath ? T.deathTag : T.finalTag), head,
      scoreValue ? el('p', 'score-line', null, el('span', null, T.score), scoreValue,
        el('span', null, `${story.vitals.hp.label} ${d.vitals.hp}/${d.vitals.maxHp}`)) : null,
      renderFormattedText(el('p', 'ending-text'), d.ending.summary),
      hint ? el('p', 'replay-hint', hint) : null,
      el('div', 'actions', null, button('btn primary', T.retry, start), shareBtn), status,
      miniBars(d)); // abaixo da dobra: atributos, perfil e memórias
    if (!isDeath) {
      const keyLine = d.insights[d.insights.length - 1] || d.profile;
      if (keyLine) art.append(el('p', 'key-line', keyLine));
      art.append(el('h3', null, T.profile), el('p', 'profile', d.profile));
      if (d.insights.length) art.append(el('h3', null, T.insights), el('ul', 'insights', null, ...d.insights.map((t) => el('li', null, t))));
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
    show(art);
    if (scoreValue) countUp(scoreValue, scoreFrom, d.score, 700, fmtNum);
    if (isDeath) flash('fx-death', 900);
  }

  try {
    story = await loadJSON(root.dataset.story);
    setLang(pageLang());
    document.documentElement.style.setProperty('--accent', story.accentColor);
    document.getElementById('cover')?.replaceWith(visual(story.cover, 'cover act-1'));
    renderCollection(document.getElementById('collection'), story, getUnlocked(story.id));
    paintSound();
    soundBtn.addEventListener('click', () => {
      setSound(!isSoundOn());
      paintSound();
      feedback('click');
    });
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

const catalogRoot = document.getElementById('catalog');
const gameRoot = document.getElementById('game');
if (catalogRoot) renderCatalog(catalogRoot);
else if (gameRoot) initGame(gameRoot);
