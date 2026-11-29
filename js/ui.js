// ui.js — ponto de entrada: catálogo (index) e jogo (/pt e /en).
// Segurança: dados do JSON entram SOMENTE via textContent e document.createElement.
import { CONFIG } from './config.js';
import { createState, availableChoices, applyChoice, diagnose, isCritical, costOf } from './engine.js';
import { getUnlocked, unlockEnding, getDeaths, addDeath, resetDeaths, getLang, setLang } from './storage.js';
import { drawCard, shareCard } from './card.js';
import { runValidator } from './validator.js';
import { feedback, isSoundOn, setSound, unlockAudio } from './fx.js';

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

// HUD v2: barras de HP e recurso (só quando a história declara "vitals").
function meter(cls, label, value, max) {
  const fill = el('span', 'fill');
  fill.style.width = `${max ? (Math.max(0, value) / max) * 100 : 0}%`;
  return el('div', `meter ${cls}`, null, el('span', 'm-label', label), el('span', 'm-value', `${value}/${max}`), el('span', 'track', null, fill));
}

function hud(story, state) {
  if (!state.vitals) return null;
  const v = state.vitals;
  const crit = isCritical(story, state);
  const box = el('div', `hud${crit ? ' critical' : ''}`, null,
    meter('hp', story.vitals.hp.label, v.hp, v.maxHp),
    story.vitals.resource ? meter('res', story.vitals.resource.label, v.res, v.maxRes) : null,
    crit ? el('span', 'crit-tag', `⚠ ${T.critical}`) : null);
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'HUD');
  return box;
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
  const start = () => {
    unlockAudio();
    document.body.classList.add('in-game');
    soundBtn.hidden = false;
    state = createState(story);
    intro.hidden = true;
    renderScene();
  };

  // Pílulas rápidas: "+1 Estratégia", "◆ Memória gravada".
  function toasts(delta) {
    const pill = (v, label, extra = '') => el('span', `toast ${v > 0 ? 'pos' : 'neg'}`, `${v > 0 ? '+' : ''}${v} ${label}${extra}`);
    const items = delta.attrs.map(([key, v]) => pill(v, story.attributes[key].label));
    const vc = delta.vitals;
    if (vc) {
      const sv = story.vitals;
      if (vc.maxHp) items.push(pill(vc.maxHp, `${sv.hp.label} ${T.maxHp}`));
      if (vc.hp) items.push(pill(vc.hp, sv.hp.label, vc.blocked ? ` · ${vc.blocked} ${T.blocked}` : ''));
      if (vc.res && sv.resource) items.push(pill(vc.res, sv.resource.label));
    }
    if (delta.flags.length) items.push(el('span', 'toast mem', T.memory));
    if (!items.length) return null;
    items.forEach((item, i) => { item.style.animationDelay = `${i * 90}ms`; });
    const box = el('div', 'toasts', null, ...items);
    box.setAttribute('aria-live', 'polite');
    setTimeout(() => box.remove(), 2800);
    return box;
  }

  function renderScene(delta = null) {
    const scene = story.scenes[state.scene];
    const options = availableChoices(story, state);
    const hiddenRoute = options.some((o) => o.gated);
    setProgress((state.path.length + 1) / (Object.keys(story.scenes).length + 1));
    const resLabel = story.vitals?.resource?.label;
    const choices = options.map(({ choice, gated, affordable }) => {
      const btn = button(`choice${gated ? ' gated' : ''}${affordable ? '' : ' no-res'}`, null, () => {
        feedback(choice.requires ? 'unlock' : 'click');
        const result = applyChoice(story, state, choice);
        state = result.state;
        if (result.ending) renderEnding(result.ending); else renderScene(result.delta);
      });
      btn.append(el('span', null, choice.text));
      if (gated) btn.append(el('span', 'badge', T.unlockedRoute)); // selo discreto de rota desbloqueada
      if (costOf(choice) && resLabel) btn.append(el('span', 'cost', `◇ ${costOf(choice)} ${resLabel}${affordable ? '' : ` · ${T.noResource}`}`));
      btn.disabled = !affordable;
      return btn;
    });
    const states = `${actClass(story, state.scene, scene.tag)}${hiddenRoute ? ' bd-hidden' : ''}`;
    show(el('article', 'scene enter', null, delta && toasts(delta), visual(scene.image, states), hud(story, state),
      el('p', 'scene-tag', scene.tag), el('p', 'scene-text', scene.text), el('div', 'choices', null, ...choices)));
  }

  function renderEnding(endingId) {
    const d = diagnose(story, state, endingId, getDeaths(story.id));
    const isDeath = d.ending.type === 'death';
    if (isDeath) addDeath(story.id); else resetDeaths(story.id);
    feedback(isDeath ? 'death' : 'ending');
    setProgress(1);
    document.body.classList.remove('in-game'); // partida encerrada: troca de idioma volta ao cabeçalho
    const rarityKey = String(d.ending.rarity).toLowerCase();
    const seal = el('div', `rank-seal rank-${d.rank.toLowerCase()}`, null, el('span', null, T.rank.toUpperCase()), el('strong', null, d.rank));
    seal.setAttribute('aria-label', `${T.rank} ${d.rank}`);
    const head = el('div', 'ending-head', null, seal, el('div', null, null,
      el('span', `rarity rarity-${rarityKey}`, T.rarity[d.ending.rarity] || d.ending.rarity),
      el('h2', null, d.ending.title), el('p', 'archetype', d.ending.archetype)));
    const keyLine = isDeath ? d.ending.summary : (d.insights[d.insights.length - 1] || d.profile);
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
    // Acima da dobra: patente, arquétipo, barras, insight e botões.
    const art = el('article', `ending enter ${isDeath ? 'is-death' : 'is-final'}`, null,
      visual(d.ending.image, `slim ${isDeath ? 'bd-death' : `bd-ending rar-${rarityKey}`}`),
      el('p', 'scene-tag', isDeath ? T.deathTag : T.finalTag), head,
      d.score != null ? el('p', 'score-line', null, el('span', null, T.score), el('strong', null, d.score.toLocaleString(pageLang() === 'pt' ? 'pt-BR' : 'en-US')),
        el('span', null, `${story.vitals.hp.label} ${d.vitals.hp}/${d.vitals.maxHp}`)) : null,
      miniBars(d), el('p', 'key-line', keyLine),
      el('div', 'actions', null, button('btn primary', T.retry, start), shareBtn), status);
    // Abaixo da dobra: resumo, perfil e todas as memórias.
    if (!isDeath) {
      art.append(el('p', 'scene-text', d.ending.summary), el('h3', null, T.profile), el('p', 'profile', d.profile));
      if (d.insights.length) art.append(el('h3', null, T.insights), el('ul', 'insights', null, ...d.insights.map((t) => el('li', null, t))));
    }
    const collection = el('div', 'collection');
    renderCollection(collection, story, unlockEnding(story.id, endingId));
    art.append(collection);
    if (CONFIG.ADS_ENABLED) {
      const ad = el('div', 'ad-slot ad-inline'); // slot 2 (morte precoce) ou 3 (resultado final)
      ad.dataset.slot = isDeath ? 'death' : 'result';
      ad.setAttribute('aria-hidden', 'true');
      art.append(ad);
    }
    show(art);
    if (isDeath) {
      document.body.classList.remove('fx-death');
      void document.body.offsetWidth; // reinicia a animação se morrer duas vezes seguidas
      document.body.classList.add('fx-death');
      setTimeout(() => document.body.classList.remove('fx-death'), 900);
    }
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
