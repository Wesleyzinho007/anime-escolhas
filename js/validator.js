// validator.js — auditor embutido, ativado com ?validate=1 na URL.
// Checa: startScene, "next" quebrado, cenas órfãs, finais inalcançáveis, chaves de atributo e flags.
import { CONFIG } from './config.js';

export function validateStory(story) {
  const errors = [];
  const scenes = story.scenes || {};
  const endings = story.endings || {};
  const attrKeys = Object.keys(story.attributes || {});
  const setFlags = new Set();
  const requiredFlags = [];

  if (!scenes[story.startScene]) errors.push(`startScene inexistente: "${story.startScene}"`);
  // v3.0 (opcional): tema visual conhecido.
  if (story.theme != null && !CONFIG.themes.includes(story.theme)) errors.push(`theme desconhecido: "${story.theme}" (use ${CONFIG.themes.join(', ')})`);

  // v2 (opcional): bloco vitals coerente.
  const vitals = story.vitals;
  const vitalKeys = ['damage', 'heal', 'cost', 'gain', 'sacrificeMax'];
  let usesDamage = false;
  if (vitals) {
    if (!(vitals.hp?.max > 0) || !(vitals.hp.initial > 0) || vitals.hp.initial > vitals.hp.max) errors.push('vitals.hp: initial/max inválidos');
    if (vitals.resource && (vitals.resource.initial < 0 || vitals.resource.initial > vitals.resource.max)) errors.push('vitals.resource: initial/max inválidos');
    if (vitals.mitigation && !attrKeys.includes(vitals.mitigation.attr)) errors.push(`vitals.mitigation: atributo desconhecido "${vitals.mitigation.attr}"`);
    if (endings[vitals.deathEnding]?.type !== 'death') errors.push(`vitals.deathEnding deve apontar para um final "death": "${vitals.deathEnding}"`);
  }

  for (const [id, scene] of Object.entries(scenes)) {
    const choices = scene.choices || [];
    if (!choices.length) errors.push(`Cena "${id}" sem escolhas (beco sem saída)`);
    if (choices.filter((c) => c.isTimeoutFallback).length > 1) errors.push(`Cena "${id}": mais de uma escolha com "isTimeoutFallback"`);
    choices.forEach((choice, i) => {
      const where = `${id}.choices[${i}]`;
      if (!scenes[choice.next] && !endings[choice.next]) errors.push(`${where}: "next" inexistente "${choice.next}"`);
      if (!choice.text && !choice.title) errors.push(`${where}: escolha sem "text" nem "title"`);
      if (choice.showWhenLocked && !choice.requires) errors.push(`${where}: "showWhenLocked" sem "requires"`);
      if (choice.isTimeoutFallback && choice.requires) errors.push(`${where}: "isTimeoutFallback" não pode ter "requires"`);
      if (choice.risk != null && choice.risk !== 'high') errors.push(`${where}: "risk" aceita apenas "high"`);
      const keys = [...Object.keys(choice.effects || {}), ...Object.keys(choice.requires?.minAttr || {})];
      for (const key of keys) if (!attrKeys.includes(key)) errors.push(`${where}: atributo desconhecido "${key}"`);
      if (choice.vitals || choice.requires?.critical) {
        if (!vitals) errors.push(`${where}: usa vitals/critical, mas a história não declara "vitals"`);
        for (const key of Object.keys(choice.vitals || {})) if (!vitalKeys.includes(key)) errors.push(`${where}: chave de vitals desconhecida "${key}"`);
        if (vitals && Number(choice.vitals?.cost) > Number(vitals.resource?.max ?? 0)) errors.push(`${where}: custo maior que o recurso máximo`);
        if (choice.requires?.critical && vitals?.hp?.critical == null) errors.push(`${where}: exige "critical" sem vitals.hp.critical`);
        if (Number(choice.vitals?.damage) > 0) usesDamage = true;
      }
      (choice.setFlags || []).forEach((flag) => setFlags.add(flag));
      (choice.requires?.flags || []).forEach((flag) => requiredFlags.push([where, flag]));
    });
  }

  for (const [where, flag] of requiredFlags) {
    if (!setFlags.has(flag)) errors.push(`${where}: exige flag "${flag}" que nunca é ativada`);
  }
  for (const item of story.flagInsights || []) {
    if (!setFlags.has(item.flag)) errors.push(`flagInsights: flag "${item.flag}" nunca é ativada`);
  }

  // Busca em largura a partir de startScene para achar cenas e finais alcançáveis.
  const seen = new Set();
  const reachedEndings = new Set();
  const queue = scenes[story.startScene] ? [story.startScene] : [];
  while (queue.length) {
    const id = queue.shift();
    if (seen.has(id)) continue;
    seen.add(id);
    for (const choice of scenes[id].choices || []) {
      if (endings[choice.next]) reachedEndings.add(choice.next);
      else if (scenes[choice.next]) queue.push(choice.next);
    }
  }
  // Dano pode zerar o HP a qualquer momento: o final de morte por HP conta como alcançável.
  if (usesDamage && endings[vitals.deathEnding]) reachedEndings.add(vitals.deathEnding);
  for (const id of Object.keys(scenes)) if (!seen.has(id)) errors.push(`Cena órfã (inalcançável): "${id}"`);
  for (const id of Object.keys(endings)) if (!reachedEndings.has(id)) errors.push(`Final inalcançável: "${id}"`);

  const types = [...reachedEndings].map((id) => endings[id].type);
  if (!types.includes('death')) errors.push('Nenhum final do tipo "death" alcançável');
  if (!types.includes('ending')) errors.push('Nenhum final do tipo "ending" alcançável');

  return {
    errors,
    stats: { scenes: Object.keys(scenes).length, reachable: seen.size, endings: Object.keys(endings).length, reachedEndings: reachedEndings.size }
  };
}

// Exibe um painel discreto (só createElement/textContent) com o resultado da auditoria.
export function runValidator(story, host = document.body) {
  const { errors, stats } = validateStory(story);
  const panel = document.createElement('aside');
  panel.className = `validator ${errors.length ? 'fail' : 'ok'}`;
  panel.setAttribute('role', 'status');

  const title = document.createElement('strong');
  title.textContent = errors.length ? `Auditor: ${errors.length} erro(s)` : 'Auditor: 0 erros ✓';
  const info = document.createElement('p');
  info.textContent = `${story.id} • cenas ${stats.reachable}/${stats.scenes} • finais ${stats.reachedEndings}/${stats.endings}`;
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = '×';
  close.setAttribute('aria-label', 'Fechar auditor');
  close.addEventListener('click', () => panel.remove());
  panel.append(close, title, info);

  if (errors.length) {
    const list = document.createElement('ul');
    for (const err of errors) {
      const li = document.createElement('li');
      li.textContent = err;
      list.append(li);
    }
    panel.append(list);
  }
  host.append(panel);
  console.info('[validator]', errors.length ? errors : '0 erros', stats);
  return errors;
}
