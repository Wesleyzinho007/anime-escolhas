// validator.js — auditor embutido, ativado com ?validate=1 na URL.
// Checa: startScene, "next" quebrado, cenas órfãs, finais inalcançáveis, chaves de atributo e flags.

export function validateStory(story) {
  const errors = [];
  const scenes = story.scenes || {};
  const endings = story.endings || {};
  const attrKeys = Object.keys(story.attributes || {});
  const setFlags = new Set();
  const requiredFlags = [];

  if (!scenes[story.startScene]) errors.push(`startScene inexistente: "${story.startScene}"`);

  for (const [id, scene] of Object.entries(scenes)) {
    const choices = scene.choices || [];
    if (!choices.length) errors.push(`Cena "${id}" sem escolhas (beco sem saída)`);
    choices.forEach((choice, i) => {
      const where = `${id}.choices[${i}]`;
      if (!scenes[choice.next] && !endings[choice.next]) errors.push(`${where}: "next" inexistente "${choice.next}"`);
      const keys = [...Object.keys(choice.effects || {}), ...Object.keys(choice.requires?.minAttr || {})];
      for (const key of keys) if (!attrKeys.includes(key)) errors.push(`${where}: atributo desconhecido "${key}"`);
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
