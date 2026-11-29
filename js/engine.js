// engine.js — lógica pura do motor (atributos + flags de memória).
// NÃO toca no DOM: recebe dados da história e do estado, devolve novos dados.

// Estado inicial: atributos com valor "initial", nenhuma flag, cena de partida.
export function createState(story) {
  const attrs = {};
  for (const [key, attr] of Object.entries(story.attributes || {})) {
    attrs[key] = Number(attr.initial) || 0;
  }
  return { scene: story.startScene, attrs, flags: [], path: [] };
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
export function applyChoice(story, state, choice) {
  if (!meetsRequires(state, choice.requires)) throw new Error('Escolha bloqueada pelos requisitos');
  const attrs = { ...state.attrs };
  for (const [key, delta] of Object.entries(choice.effects || {})) {
    if (key in attrs) attrs[key] += Number(delta) || 0;
  }
  const flags = [...new Set([...state.flags, ...(choice.setFlags || [])])];
  const path = [...state.path, state.scene];
  const next = choice.next;
  if (story.endings && story.endings[next]) {
    return { state: { ...state, attrs, flags, path, scene: null }, ending: next };
  }
  if (story.scenes[next]) {
    return { state: { ...state, attrs, flags, path, scene: next }, ending: null };
  }
  throw new Error(`"next" inexistente: ${next}`);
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
export function diagnose(story, state, endingId) {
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
  return { endingId, ending, dominant, profile, insights, attrs };
}
