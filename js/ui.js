// ui.js — ponto de entrada: catálogo (index) e jogo (/pt e /en).
// Segurança: dados do JSON entram SOMENTE via textContent e document.createElement.
import { CONFIG } from './config.js';
import { createState, availableChoices, applyChoice, diagnose } from './engine.js';
import { getUnlocked, unlockEnding } from './storage.js';
import { drawCard, shareCard } from './card.js';
import { runValidator } from './validator.js';

const T = CONFIG.i18n[document.documentElement.lang.startsWith('en') ? 'en' : 'pt'];

// Cria elemento com classe, texto e filhos opcionais.
function el(tag, cls, text, ...children) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  node.append(...children);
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

// Visual tático em CSS; com imagem válida, entra com overlay escuro. Se falhar, some sem ícone quebrado.
function visual(src, extra = '') {
  const box = el('div', `visual ${extra}`.trim());
  if (!src) return box;
  const img = el('img');
  img.alt = '';
  img.addEventListener('error', () => { img.remove(); box.classList.remove('has-img'); });
  img.src = src;
  box.classList.add('has-img');
  box.append(img);
  return box;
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

// Perfil dominante + insights das flags + barras dos atributos (só no final real).
function diagnosisBlock(d) {
  const max = Math.max(CONFIG.barMin, ...d.attrs.map((a) => a.value));
  const bars = el('div', 'bars', null, ...d.attrs.map((a) => {
    const fill = el('span', `fill${a.key === d.dominant ? ' dominant' : ''}`);
    fill.style.width = `${(Math.max(0, a.value) / max) * 100}%`;
    return el('div', 'bar', null, el('span', null, a.label), el('span', null, String(a.value)), el('span', 'track', null, fill));
  }));
  const nodes = [el('h3', null, T.profile), el('p', 'profile', d.profile)];
  if (d.insights.length) nodes.push(el('h3', null, T.insights), el('ul', 'insights', null, ...d.insights.map((t) => el('li', null, t))));
  return [...nodes, el('h3', null, T.attributes), bars];
}

async function renderCatalog(root) {
  try {
    const { stories } = await loadJSON(root.dataset.catalog);
    for (const s of stories) {
      const card = el('a', 'story-card', null, el('span', 'scene-tag', s.lang.toUpperCase()), el('h3', null, s.title),
        el('p', 'sub', s.subtitle), el('p', null, s.synopsis), el('span', 'cta', s.cta));
      card.href = s.page;
      card.style.setProperty('--accent', s.accentColor);
      document.getElementById(`catalog-${s.lang}`)?.append(card);
    }
  } catch {
    root.append(el('p', 'error', T.loadError));
  }
}

async function initGame(root) {
  const intro = document.getElementById('intro');
  const screen = document.getElementById('screen');
  const startBtn = document.getElementById('start-btn');
  let story;
  let state;

  const show = (node) => {
    screen.replaceChildren(node);
    screen.hidden = false;
    screen.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const start = () => { state = createState(story); intro.hidden = true; renderScene(); };

  function renderScene() {
    const scene = story.scenes[state.scene];
    const choices = availableChoices(story, state).map(({ choice, gated }) => {
      const btn = button(`choice${gated ? ' gated' : ''}`, null, () => {
        const result = applyChoice(story, state, choice);
        state = result.state;
        if (result.ending) renderEnding(result.ending); else renderScene();
      });
      btn.append(el('span', null, choice.text));
      if (gated) btn.append(el('span', 'badge', T.unlockedRoute)); // selo discreto de rota desbloqueada
      return btn;
    });
    show(el('article', 'scene enter', null, visual(scene.image), el('p', 'scene-tag', scene.tag),
      el('p', 'scene-text', scene.text), el('div', 'choices', null, ...choices)));
  }

  function renderEnding(endingId) {
    const d = diagnose(story, state, endingId);
    const isDeath = d.ending.type === 'death';
    const art = el('article', `ending enter ${isDeath ? 'is-death' : 'is-final'}`, null, visual(d.ending.image),
      el('span', `rarity rarity-${String(d.ending.rarity).toLowerCase()}`, T.rarity[d.ending.rarity] || d.ending.rarity),
      el('p', 'scene-tag', isDeath ? T.deathTag : T.finalTag), el('h2', null, d.ending.title),
      el('p', 'archetype', d.ending.archetype), el('p', 'scene-text', d.ending.summary));
    if (!isDeath) art.append(...diagnosisBlock(d));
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
    const collection = el('div', 'collection');
    renderCollection(collection, story, unlockEnding(story.id, endingId));
    const ad = el('div', 'ad-slot ad-inline'); // slot 2 (morte precoce) ou 3 (resultado final)
    ad.dataset.slot = isDeath ? 'death' : 'result';
    ad.setAttribute('aria-hidden', 'true');
    art.append(el('div', 'actions', null, button('btn primary', T.retry, start), shareBtn), status, collection, ad);
    show(art);
  }

  try {
    story = await loadJSON(root.dataset.story);
    document.documentElement.style.setProperty('--accent', story.accentColor);
    document.getElementById('cover')?.replaceWith(visual(story.cover, 'cover'));
    renderCollection(document.getElementById('collection'), story, getUnlocked(story.id));
    startBtn.disabled = false;
    startBtn.addEventListener('click', start);
    if (new URLSearchParams(location.search).get('validate') === '1') runValidator(story);
  } catch {
    intro.append(el('p', 'error', T.loadError));
  }
}

const catalogRoot = document.getElementById('catalog');
const gameRoot = document.getElementById('game');
if (catalogRoot) renderCatalog(catalogRoot);
else if (gameRoot) initGame(gameRoot);
