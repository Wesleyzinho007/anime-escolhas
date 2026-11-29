// config.js — constantes centralizadas do site (nome, URL pública, textos de interface).
// A URL pública é usada no card 9:16 e deve apontar para o domínio .pages.dev real.

export const CONFIG = Object.freeze({
  siteName: 'Shadow Protocol',
  siteUrl: 'https://anime-sim-engine.pages.dev',
  storagePrefix: 'ase:endings:',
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
      rarity: { Comum: 'Common', Raro: 'Rare', Secreto: 'Secret' }
    }
  }
});
