// engine.js — lógica pura do motor (atributos + flags de memória).
// NÃO toca no DOM: recebe dados da história e do estado, devolve novos dados.

// Estado inicial: atributos com valor "initial", nenhuma flag, cena de partida.
export function createState(story) {
  const attrs = {};
  for (const [key, attr] of Object.entries(story.attributes || {})) {
    attrs[key] = Number(attr.initial) || 0;
  }
  return { scene: story.startScene, attrs, flags: [], path: [], usedRequires: false };
}

// Uma escolha com "requires" só vale se todos os mínimos de atributo e todas as flags forem atendidos.
export function meetsRequires(state, requires) {
  if (!requires) return true;
  for (const [key, min] of Object.entries(requires.minAttr || {})) {
    if ((state.attrs[key] ?? 0) < Number(min)) return false;
  }
  return (requires.flags || []).every((flag) => state.flags.includes(flag));
}

// Escolhas visíveis na cena atual. "gated" marca as rotas liberadas por requires (selo na UI).
export function availableChoices(story, state) {
  const scene = story.scenes[state.scene];
  if (!scene) return [];
  return (scene.choices || [])
    .filter((choice) => meetsRequires(state, choice.requires))
    .map((choice) => ({ choice, gated: Boolean(choice.requires) }));
}

// Aplica efeitos e flags, e resolve a transição: outra cena ou um final.
// "delta" descreve o que mudou (para micro-feedback na UI): atributos alterados e flags novas.
export function applyChoice(story, state, choice) {
  if (!meetsRequires(state, choice.requires)) throw new Error('Escolha bloqueada pelos requisitos');
  const attrs = { ...state.attrs };
  const changed = [];
  for (const [key, value] of Object.entries(choice.effects || {})) {
    const delta = Number(value) || 0;
    if (key in attrs && delta !== 0) { attrs[key] += delta; changed.push([key, delta]); }
  }
  const newFlags = (choice.setFlags || []).filter((flag) => !state.flags.includes(flag));
  const next = choice.next;
  const base = {
    ...state,
    attrs,
    flags: [...state.flags, ...new Set(newFlags)],
    path: [...state.path, state.scene],
    usedRequires: state.usedRequires || Boolean(choice.requires)
  };
  const delta = { attrs: changed, flags: newFlags };
  if (story.endings && story.endings[next]) return { state: { ...base, scene: null }, ending: next, delta };
  if (story.scenes[next]) return { state: { ...base, scene: next }, ending: null, delta };
  throw new Error(`"next" inexistente: ${next}`);
}

// Patente tática determinística da partida (S/A/B/C/F).
// priorDeaths = mortes anteriores nesta sessão do navegador (vem do storage, não do DOM).
export function computeRank(ending, { usedRequires = false, priorDeaths = 0, dominantValue = 0 } = {}) {
  if (!ending || ending.type === 'death') return 'F';
  if (ending.rarity === 'Secreto' || (usedRequires && priorDeaths === 0)) return 'S';
  if (ending.rarity === 'Raro' || usedRequires) return 'A';
  if (ending.rarity === 'Comum' && dominantValue >= 2) return 'B';
  return 'C';
}

// Atributo com maior valor; em empate vence o primeiro na ordem declarada no JSON.
export function dominantAttribute(story, state) {
  let best = null;
  for (const key of Object.keys(story.attributes || {})) {
    if (best === null || state.attrs[key] > state.attrs[best]) best = key;
  }
  return best;
}

// Diagnóstico final: cruza o atributo dominante (attributeProfiles) com as flags disparadas (flagInsights).
export function diagnose(story, state, endingId, priorDeaths = 0) {
  const ending = story.endings[endingId];
  const dominant = dominantAttribute(story, state);
  const insights = (story.flagInsights || [])
    .filter((item) => state.flags.includes(item.flag))
    .map((item) => item.text);
  const attrs = Object.entries(story.attributes || {}).map(([key, attr]) => ({
    key,
    label: attr.label,
    value: state.attrs[key] ?? 0
  }));
  const profile = (story.attributeProfiles && story.attributeProfiles[dominant]) || '';
  const rank = computeRank(ending, {
    usedRequires: state.usedRequires,
    priorDeaths,
    dominantValue: state.attrs[dominant] ?? 0
  });
  return { endingId, ending, dominant, profile, insights, attrs, rank };
}
