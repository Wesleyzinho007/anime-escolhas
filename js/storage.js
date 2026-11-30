// storage.js — persistência local sem login:
// - localStorage: finais desbloqueados por história e idioma preferido;
// - sessionStorage: mortes da sessão atual (usadas no cálculo da patente).
import { CONFIG } from './config.js';

const keyFor = (storyId) => CONFIG.storagePrefix + storyId;
const deathsKey = (storyId) => `ase:deaths:${storyId}`;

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

// Mortes da sessão (zeram ao fechar a aba ou ao concluir um final de sobrevivência).
export function getDeaths(storyId) {
  try { return Number(sessionStorage.getItem(deathsKey(storyId))) || 0; } catch { return 0; }
}
export function addDeath(storyId) {
  try { sessionStorage.setItem(deathsKey(storyId), String(getDeaths(storyId) + 1)); } catch { /* ignora */ }
}
export function resetDeaths(storyId) {
  try { sessionStorage.removeItem(deathsKey(storyId)); } catch { /* ignora */ }
}

// Idioma preferido: salvo -> idioma do navegador -> inglês.
export function getLang() {
  try {
    const saved = localStorage.getItem(CONFIG.langKey);
    if (saved === 'pt' || saved === 'en') return saved;
  } catch { /* ignora */ }
  return (navigator.language || '').toLowerCase().startsWith('pt') ? 'pt' : 'en';
}
export function setLang(lang) {
  try { localStorage.setItem(CONFIG.langKey, lang); } catch { /* ignora */ }
}

// v3.1: melhor score por história (localStorage). Só vitórias contam para recorde.
const bestKey = (storyId) => `ase:best:${storyId}`;
export function getBest(storyId) {
  try { return Number(localStorage.getItem(bestKey(storyId))) || 0; } catch { return 0; }
}
// Grava o score se ele superar o recorde (ou se for o primeiro). Devolve true quando é recorde novo.
export function saveBest(storyId, score) {
  const value = Math.max(0, Math.round(Number(score) || 0));
  const prev = getBest(storyId);
  if (value <= 0 || value <= prev) return false;
  try { localStorage.setItem(bestKey(storyId), String(value)); } catch { /* storage bloqueado */ }
  return true;
}
