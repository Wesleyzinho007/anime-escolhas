// engine.js — lógica pura do motor (atributos + flags de memória + vitals opcionais).
// NÃO toca no DOM: recebe dados da história e do estado, devolve novos dados.
// Determinístico: mesma história + mesmas escolhas = mesmo resultado (sem Math.random).

const num = (v) => Number(v) || 0;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

// Estado inicial: atributos com valor "initial", nenhuma flag, cena de partida.
// "vitals" só existe se a história declarar o bloco (retrocompatível: demos antigas ficam com null).
export function createState(story) {
  const attrs = {};
  for (const [key, attr] of Object.entries(story.attributes || {})) {
    attrs[key] = num(attr.initial);
  }
  const v = story.vitals;
  const vitals = v ? {
    hp: num(v.hp?.initial), maxHp: num(v.hp?.max),
    res: num(v.resource?.initial), maxRes: num(v.resource?.max),
    wasCritical: false
  } : null;
  // v3.1: multiplicador de risco (só com vitals). Começa em ×1.0 e sobe com escolhas de risco/pacto.
  return { scene: story.startScene, attrs, flags: [], path: [], usedRequires: false, vitals, mult: vitals ? 1 : null };
}

// Limiar crítico: HP vivo e igual ou abaixo de vitals.hp.critical.
// v3.1.1: padrão 35 (era 30): quem chegava ao Ato V com 31–35 HP ficava fora da rota secreta por poucos pontos.
export const DEFAULT_CRITICAL = 35;
export function isCritical(story, state) {
  const limit = story.vitals?.hp?.critical ?? DEFAULT_CRITICAL;
  return Boolean(state.vitals && limit != null && state.vitals.hp > 0 && state.vitals.hp <= num(limit));
}

// Uma escolha com "requires" só vale se todos os mínimos de atributo e todas as flags forem atendidos.
// v2: "critical: true" exige estar no limiar crítico (rota de desespero).
export function meetsRequires(state, requires, story = null) {
  if (!requires) return true;
  for (const [key, min] of Object.entries(requires.minAttr || {})) {
    if ((state.attrs[key] ?? 0) < Number(min)) return false;
  }
  if (requires.critical && !(story && isCritical(story, state))) return false;
  return (requires.flags || []).every((flag) => state.flags.includes(flag));
}

// Custo de recurso da escolha (0 quando ela não declara "vitals.cost").
export const costOf = (choice) => num(choice.vitals?.cost);

// Escolhas visíveis na cena atual. "gated" marca as rotas liberadas por requires (selo na UI);
// "affordable" é false quando falta recurso (a escolha aparece, porém travada).
// v2.5: escolha com "showWhenLocked" que NÃO atende requires aparece trancada (locked: true), nunca clicável.
export function availableChoices(story, state) {
  const scene = story.scenes[state.scene];
  if (!scene) return [];
  const out = [];
  for (const choice of scene.choices || []) {
    if (meetsRequires(state, choice.requires, story)) {
      out.push({ choice, gated: Boolean(choice.requires), affordable: !state.vitals || costOf(choice) <= state.vitals.res, locked: false });
    } else if (choice.showWhenLocked) {
      out.push({ choice, gated: false, affordable: false, locked: true });
    }
  }
  return out;
}

// Escolhas que o jogador realmente pode clicar agora.
export const playableChoices = (story, state) => availableChoices(story, state).filter((o) => !o.locked && o.affordable);

// Texto visível de uma escolha (2 camadas: title + subtitle; ou "text" nas histórias antigas).
export const choiceLabel = (choice) => [choice.title, choice.subtitle].filter(Boolean).join(' ') || choice.text || '';

// Conta palavras ignorando os marcadores de destaque **...**.
export function wordCount(str) {
  return String(str || '').replace(/\*\*/g, ' ').split(/\s+/).filter(Boolean).length;
}

// Timer de tensão v3 (só histórias com vitals). Devolve segundos ou null.
// Conta SÓ as palavras do corpo da cena (o texto dos botões não entra mais, evitando travar no teto).
//   cena normal:        clamp(ceil(palavras / 3.6) + 5, 13, 19)
//     (com 2.6, as cenas de 39–46 palavras batiam no teto de 19 s; 3.6 deixa os Atos I–III em 16–18 s)
//   cena "highTension": clamp(ceil(palavras / 3.0) + 3, 10, 13)
export const TIMER = Object.freeze({
  normal: { div: 3.6, add: 5, min: 13, max: 19 },
  tension: { div: 3.0, add: 3, min: 10, max: 13 }
});
export function sceneTimer(story, state) {
  if (!story.vitals || story.vitals.timer === false) return null;
  const scene = story.scenes[state.scene];
  if (!scene || scene.timer === false) return null;
  const p = scene.highTension ? TIMER.tension : TIMER.normal;
  return clamp(Math.ceil(wordCount(scene.text) / p.div) + p.add, p.min, p.max);
}

// Escolha aplicada quando o tempo esgota: a marcada "isTimeoutFallback" (se jogável) ou a primeira jogável.
export function timeoutChoice(story, state) {
  const playable = playableChoices(story, state);
  return (playable.find((o) => o.choice.isTimeoutFallback) || playable[0] || {}).choice || null;
}

// Mitigação: cada ponto do atributo configurado bloqueia "factor" de dano, até 60% do golpe.
export function mitigate(story, attrs, damage) {
  const m = story.vitals?.mitigation;
  if (!m || damage <= 0) return { taken: Math.max(0, damage), blocked: 0 };
  const blocked = Math.min(Math.floor(damage * 0.6), Math.max(0, num(attrs[m.attr])) * num(m.factor));
  return { taken: damage - blocked, blocked };
}

// Ordem fixa: paga o custo → ganho de recurso → sacrifício de HP máximo → cura → dano mitigado.
function applyVitals(story, vitals, attrs, spec = {}, hesitation = 0) {
  if (!vitals) return { vitals: null, change: null };
  const v = { ...vitals };
  v.res = clamp(v.res - num(spec.cost) + num(spec.gain), 0, v.maxRes);
  v.maxHp -= clamp(num(spec.sacrificeMax), 0, v.maxHp - 1); // nunca zera o HP máximo
  v.hp = clamp(v.hp + num(spec.heal), 0, v.maxHp);
  const hit = mitigate(story, attrs, num(spec.damage));
  v.hp = clamp(v.hp - hit.taken, 0, v.maxHp);
  v.hp = clamp(v.hp - Math.max(0, num(hesitation)), 0, v.maxHp); // dano de hesitação (tempo esgotado): sem mitigação
  const change = { hp: v.hp - vitals.hp, res: v.res - vitals.res, maxHp: v.maxHp - vitals.maxHp, blocked: hit.blocked };
  return { vitals: v, change };
}

// Multiplicador de risco v3.1: quanto cada escolha soma ao multiplicador da partida.
//   risco alto ("risk": "high") +0.2 · pacto (sacrifica HP máximo) +0.3 · rota do limiar crítico +0.3.
// Teto ×2.0. Escolha feita por tempo esgotado não soma nada (hesitar não é coragem).
export const MULT = Object.freeze({ risk: 0.2, pact: 0.3, critical: 0.3, max: 2, clean: 0.25, deathKeep: 0.4 });
export function riskBonus(choice) {
  let bonus = 0;
  if (choice.risk === 'high') bonus += MULT.risk;
  if (num(choice.vitals?.sacrificeMax) > 0) bonus += MULT.pact;
  if (choice.requires?.critical) bonus += MULT.critical;
  return bonus;
}
const round2 = (v) => Math.round(v * 100) / 100;

// Aplica efeitos, flags e vitals, e resolve a transição: outra cena ou um final.
// "delta" descreve o que mudou (para micro-feedback na UI).
// opts.timeout = true aplica o dano de hesitação (vitals.timeoutDamage, padrão 15).
export function applyChoice(story, state, choice, opts = {}) {
  if (!meetsRequires(state, choice.requires, story)) throw new Error('Escolha bloqueada pelos requisitos');
  if (state.vitals && costOf(choice) > state.vitals.res) throw new Error('Recurso insuficiente');
  const attrs = { ...state.attrs };
  const changed = [];
  for (const [key, value] of Object.entries(choice.effects || {})) {
    const delta = Number(value) || 0;
    if (key in attrs && delta !== 0) { attrs[key] += delta; changed.push([key, delta]); }
  }
  const newFlags = (choice.setFlags || []).filter((flag) => !state.flags.includes(flag));
  // A mitigação usa os atributos JÁ atualizados por esta escolha.
  const hesitation = opts.timeout && state.vitals ? num(story.vitals.timeoutDamage ?? 15) : 0;
  const vit = applyVitals(story, state.vitals, attrs, choice.vitals, hesitation);
  let next = choice.next;
  const base = {
    ...state,
    attrs,
    flags: [...state.flags, ...new Set(newFlags)],
    path: [...state.path, state.scene],
    usedRequires: state.usedRequires || Boolean(choice.requires),
    vitals: vit.vitals
  };
  const multGain = state.vitals && !opts.timeout ? riskBonus(choice) : 0;
  if (state.vitals) base.mult = round2(Math.min(MULT.max, num(state.mult || 1) + multGain));
  if (base.vitals) {
    base.vitals.wasCritical = state.vitals.wasCritical || isCritical(story, base);
    if (base.vitals.hp <= 0) next = story.vitals.deathEnding; // HP zerado força o final de morte
  }
  const delta = { attrs: changed, flags: newFlags, vitals: vit.change, feedback: choice.feedback || '', timeout: Boolean(opts.timeout), hesitation, mult: base.vitals ? round2(base.mult - num(state.mult || 1)) : 0 };
  if (story.endings && story.endings[next]) return { state: { ...base, scene: null }, ending: next, delta };
  if (story.scenes[next]) return { state: { ...base, scene: next }, ending: null, delta };
  throw new Error(`"next" inexistente: ${next}`);
}

// Patente tática determinística da partida (S/A/B/C/F).
// priorDeaths = mortes anteriores nesta sessão do navegador (vem do storage, não do DOM).
// Com vitals: S é exclusivo do final Secreto sem mortes; B exige sobrevivência sólida (HP ≥ 40).
// Sem vitals (demos antigas): regra original, intacta.
export const SOLID_HP = 40;
export function computeRank(ending, { usedRequires = false, priorDeaths = 0, dominantValue = 0, vitals = null } = {}) {
  if (!ending || ending.type === 'death') return 'F';
  if (vitals) {
    if (ending.rarity === 'Secreto') return priorDeaths === 0 ? 'S' : 'A';
    if (ending.rarity === 'Raro') return 'A';
    return vitals.hp >= SOLID_HP ? 'B' : 'C';
  }
  if (ending.rarity === 'Secreto' || (usedRequires && priorDeaths === 0)) return 'S';
  if (ending.rarity === 'Raro' || usedRequires) return 'A';
  if (ending.rarity === 'Comum' && dominantValue >= 2) return 'B';
  return 'C';
}

// Score parcial durante a partida (só sobe): atributos, memórias, rota liberada e estado crítico.
// O score final soma ainda HP, mana e bônus de raridade (computeScore).
export function liveScore(state) {
  if (!state.vitals) return null;
  const attrs = Object.values(state.attrs).reduce((sum, v) => sum + Math.max(0, v), 0);
  return attrs * 100 + state.flags.length * 150 + (state.usedRequires ? 300 : 0) + (state.vitals.wasCritical ? 1000 : 0);
}

// Score determinístico v3.1 (só histórias com vitals).
//   rawScore   = vitória: PTS da partida + HP×10 + Mana×5 + bônus de raridade;
//                morte: os PTS que o HUD mostrava no momento da morte.
//   finalScore = vitória: rawScore × (multiplicador de risco + 0.25 se não houve mortes na sessão);
//                morte: rawScore × 0.4 (penalidade de morte; o multiplicador não vale).
// Assim, no mesmo caminho, a run limpa (Rank S) sempre supera a com mortes prévias (Rank A).
export function scoreBreakdown(state, ending, priorDeaths = 0) {
  if (!state.vitals || !ending) return null;
  const multiplier = num(state.mult || 1);
  if (ending.type === 'death') {
    const rawScore = liveScore(state);
    return { rawScore, multiplier, cleanBonus: 0, penalty: true, finalScore: Math.round(rawScore * MULT.deathKeep) };
  }
  const rarity = { Comum: 0, Raro: 1500, Secreto: 3000 }[ending.rarity] || 0;
  const rawScore = liveScore(state) + state.vitals.hp * 10 + state.vitals.res * 5 + rarity;
  const cleanBonus = priorDeaths === 0 ? MULT.clean : 0;
  return { rawScore, multiplier, cleanBonus, penalty: false, finalScore: Math.round(rawScore * (multiplier + cleanBonus)) };
}
export function computeScore(state, ending, priorDeaths = 0) {
  return scoreBreakdown(state, ending, priorDeaths)?.finalScore ?? null;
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
    dominantValue: state.attrs[dominant] ?? 0,
    vitals: state.vitals
  });
  const sb = scoreBreakdown(state, ending, priorDeaths);
  const score = sb ? sb.finalScore : null;
  // Morte (instantânea ou por HP): o sinal vital zera na tela final e no card.
  // O score acima já foi calculado com o estado real, então o resultado continua determinístico.
  const signalLost = Boolean(state.vitals && ending?.type === 'death');
  const vitals = signalLost ? { ...state.vitals, hp: 0 } : state.vitals;
  return {
    endingId, ending, dominant, profile, insights, attrs, rank, vitals, signalLost, priorDeaths,
    score, finalScore: score, rawScore: sb ? sb.rawScore : null,
    multiplier: sb ? sb.multiplier : null, cleanBonus: sb ? sb.cleanBonus : 0, penalty: Boolean(sb?.penalty)
  };
}
