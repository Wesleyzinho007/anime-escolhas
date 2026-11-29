// storage.js — coleção de finais desbloqueados, salva no localStorage por história (sem login).
import { CONFIG } from './config.js';

const keyFor = (storyId) => CONFIG.storagePrefix + storyId;

// Lê a lista de finais desbloqueados; devolve [] se o storage estiver bloqueado ou corrompido.
export function getUnlocked(storyId) {
  try {
    const value = JSON.parse(localStorage.getItem(keyFor(storyId)) || '[]');
    return Array.isArray(value) ? value.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

// Registra um final e devolve a lista atualizada (sem duplicar).
export function unlockEnding(storyId, endingId) {
  const list = getUnlocked(storyId);
  if (!list.includes(endingId)) list.push(endingId);
  try {
    localStorage.setItem(keyFor(storyId), JSON.stringify(list));
  } catch {
    // Navegação privada ou storage cheio: o jogo continua funcionando, só não persiste.
  }
  return list;
}
