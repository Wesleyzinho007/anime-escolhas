// config.js — constantes centralizadas do site (nome, URL pública, textos de interface).
// A URL pública é usada no card 9:16 e deve apontar para o domínio .pages.dev real.

export const CONFIG = Object.freeze({
  siteName: 'Anime Escolhas',
  siteUrl: 'https://anime-escolhas.pages.dev',
  // Anúncios desligados: os 3 slots ficam ocultos e o rodapé não reserva espaço.
  // Troque para true quando o AdSense for aprovado (e libere os domínios do Google na CSP de _headers).
  ADS_ENABLED: false,
  storagePrefix: 'ase:endings:',
  langKey: 'ase:lang',
  soundKey: 'ase:sound',
  rankColors: { S: '#facc15', A: '#22d3ee', B: '#34d399', C: '#94a3b8', F: '#f43f5e' },
  cardWidth: 1080,
  cardHeight: 1920,
  cardFont: "'Rajdhani', 'Inter', system-ui, sans-serif",
  barMin: 5, // escala mínima das barras de atributo (evita barras "cheias" com valores baixos)
  rarityColors: { Comum: '#94a3b8', Raro: '#38bdf8', Secreto: '#f59e0b' },
  i18n: {
    pt: {
      loadError: 'Não foi possível carregar o conteúdo. Recarregue a página.',
      collection: 'Finais descobertos',
      lockedEnding: 'Final não descoberto',
      unlockedRoute: 'Rota desbloqueada',
      deathTag: 'FIM PRECOCE',
      finalTag: 'DESFECHO',
      profile: 'Perfil dominante',
      insights: 'Suas decisões revelaram',
      attributes: 'Atributos',
      retry: 'Tentar novamente',
      share: 'Compartilhar card',
      sharing: 'Gerando card…',
      shared: 'Card compartilhado!',
      downloaded: 'Card salvo como PNG.',
      shareError: 'Não foi possível gerar o card.',
      sound: 'Som',
      memory: '◆ Memória gravada',
      rank: 'Rank',
      endingsShort: 'finais',
      critical: 'Estado crítico',
      score: 'Score',
      blocked: 'bloqueado',
      maxHp: 'máx',
      noResource: 'insuficiente',
      rarity: { Comum: 'Comum', Raro: 'Raro', Secreto: 'Secreto' }
    },
    en: {
      loadError: 'Could not load the content. Please reload the page.',
      collection: 'Endings discovered',
      lockedEnding: 'Undiscovered ending',
      unlockedRoute: 'Route unlocked',
      deathTag: 'EARLY DEATH',
      finalTag: 'OUTCOME',
      profile: 'Dominant profile',
      insights: 'Your decisions revealed',
      attributes: 'Attributes',
      retry: 'Try again',
      share: 'Share card',
      sharing: 'Building card…',
      shared: 'Card shared!',
      downloaded: 'Card saved as PNG.',
      shareError: 'Could not build the card.',
      sound: 'Sound',
      memory: '◆ Memory saved',
      rank: 'Rank',
      endingsShort: 'endings',
      critical: 'Critical state',
      score: 'Score',
      blocked: 'blocked',
      maxHp: 'max',
      noResource: 'not enough',
      rarity: { Comum: 'Common', Raro: 'Rare', Secreto: 'Secret' }
    }
  }
});
