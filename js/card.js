// card.js — card 9:16 (1080x1920) holográfico v3.1 via Canvas API; compartilha ou baixa o PNG.
// As cores vêm do tema ativo: lidas das variáveis CSS do <body> (data-theme), a mesma fonte do site.
import { CONFIG } from './config.js';

const W = CONFIG.cardWidth;
const H = CONFIG.cardHeight;
const F = CONFIG.cardFont;
const M = 96; // margem lateral do conteúdo

// Paleta do tema ativo (com reserva caso a página não tenha o CSS carregado).
function themePalette() {
  const cs = getComputedStyle(document.body);
  const v = (name, fallback) => cs.getPropertyValue(name).trim() || fallback;
  return {
    accent: v('--accent', '#38bdf8'),
    accentRgb: v('--accent-rgb', '56, 189, 248'),
    accent2: v('--accent-2', '#2563eb'),
    accent2Rgb: v('--accent-2-rgb', '37, 99, 235'),
    bright: v('--accent-bright', '#a5f3fc'),
    alert: v('--alert', '#ff2a55'),
    alertRgb: v('--alert-rgb', '255, 42, 85'),
    secret: v('--secret', '#fbbf24'),
    secretRgb: v('--secret-rgb', '251, 191, 36')
  };
}
const rgba = (rgb, a) => `rgba(${rgb}, ${a})`;

function spacing(ctx, px) {
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${px}px`;
}

// Quebra o texto em linhas que cabem em maxWidth (com a fonte já definida no ctx).
function wrapLines(ctx, text, maxWidth) {
  const lines = [];
  let line = '';
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    const test = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(test).width > maxWidth) { lines.push(line); line = word; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

// Escolhe o maior tamanho de fonte em que o texto cabe em maxLines linhas (reticências se não couber).
function fitText(ctx, text, { weight = 700, sizes, maxWidth, maxLines }) {
  for (const size of sizes) {
    ctx.font = `${weight} ${size}px ${F}`;
    const lines = wrapLines(ctx, text, maxWidth);
    if (lines.length <= maxLines) return { size, lines };
  }
  const size = sizes[sizes.length - 1];
  ctx.font = `${weight} ${size}px ${F}`;
  const lines = wrapLines(ctx, text, maxWidth).slice(0, maxLines);
  lines[maxLines - 1] = `${lines[maxLines - 1].replace(/\s*\S*$/, '')}…`;
  return { size, lines };
}

// Desenha linhas centralizadas a partir de y; devolve o y final.
function drawLines(ctx, { size, lines }, y, lh = 1.08) {
  lines.forEach((line, i) => ctx.fillText(line, W / 2, y + i * size * lh));
  return y + lines.length * size * lh;
}

// Caminho de retângulo com cantos chanfrados a 45°.
function chamfer(ctx, x, y, w, h, c) {
  ctx.beginPath();
  ctx.moveTo(x + c, y);
  ctx.lineTo(x + w - c, y);
  ctx.lineTo(x + w, y + c);
  ctx.lineTo(x + w, y + h - c);
  ctx.lineTo(x + w - c, y + h);
  ctx.lineTo(x + c, y + h);
  ctx.lineTo(x, y + h - c);
  ctx.lineTo(x, y + c);
  ctx.closePath();
}

// Colchetes de mira (L) nos 4 cantos de um retângulo, com brilho.
function brackets(ctx, x, y, w, h, len, color, width) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'square';
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x + w, y + h, -1, -1], [x, y + h, 1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + sy * len);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + sx * len, cy);
    ctx.stroke();
  }
  ctx.restore();
}

// Carrega a arte do final (mesma origem). Devolve null se falhar ou demorar mais de 2,5 s.
function loadArt(src) {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    const done = (ok) => { clearTimeout(timer); resolve(ok && img.naturalWidth ? img : null); };
    const timer = setTimeout(() => done(false), 2500);
    img.onload = () => done(true);
    img.onerror = () => done(false);
    img.src = src;
  });
}

// Desenha o card: arte de fundo, cabeçalho, bloco central (Rank + Score + recorde), raridade, título, HP e atributos.
export async function drawCard(story, diag, T, opts = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  try { await document.fonts.load(`700 40px "Chakra Petch"`); await document.fonts.ready; } catch { /* usa fonte do sistema */ }
  const P = themePalette();
  const locale = String(story.lang).startsWith('en') ? 'en-US' : 'pt-BR';
  const isDeath = diag.ending.type === 'death';

  // Fundo: gradiente escuro + halos do tema.
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0a1020');
  bg.addColorStop(1, '#03050a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // v3.1: arte do final (mesma origem 'self') ao fundo, escurecida para manter o contraste.
  // Se a imagem não carregar a tempo, o card segue só com o fundo escuro (fallback limpo).
  const art = await loadArt(diag.ending.image);
  if (art) {
    const scale = Math.max(W / art.naturalWidth, H / art.naturalHeight);
    const iw = art.naturalWidth * scale;
    const ih = art.naturalHeight * scale;
    ctx.globalAlpha = 0.5;
    ctx.drawImage(art, (W - iw) / 2, (H - ih) / 2, iw, ih);
    ctx.globalAlpha = 1;
    const shade = ctx.createLinearGradient(0, 0, 0, H);
    shade.addColorStop(0, 'rgba(3,5,10,0.72)');
    shade.addColorStop(0.35, 'rgba(3,5,10,0.45)');
    shade.addColorStop(0.62, 'rgba(3,5,10,0.62)');
    shade.addColorStop(1, 'rgba(3,5,10,0.92)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);
  }
  for (const [x, y, r, rgb, a] of [[W * 0.82, 320, 760, P.accentRgb, 0.2], [W * 0.1, H * 0.78, 820, P.accent2Rgb, 0.12]]) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(rgb, a));
    g.addColorStop(1, rgba(rgb, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // Grade holográfica sutil + micro scanlines.
  ctx.strokeStyle = rgba(P.accentRgb, 0.05);
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 60) { ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); ctx.stroke(); }
  for (let y = 0; y <= H; y += 60) { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,255,255,0.018)';
  for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 2);

  // Moldura dupla chanfrada + colchetes de mira nos 4 cantos.
  ctx.lineWidth = 3;
  ctx.strokeStyle = rgba(P.accentRgb, 0.38);
  chamfer(ctx, 48, 48, W - 96, H - 96, 44);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = rgba(P.accentRgb, 0.12);
  chamfer(ctx, 64, 64, W - 128, H - 128, 34);
  ctx.stroke();
  brackets(ctx, 30, 30, W - 60, H - 60, 120, P.accent, 8);

  // Cabeçalho: telemetria + prefixo do tema + nome da história.
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `700 30px ${F}`;
  spacing(ctx, 5);
  ctx.fillStyle = P.accent;
  ctx.fillText(`SYS.LINK // ${(T.report || 'Report').toUpperCase()}`, M, 112, W - 2 * M - 260);
  ctx.textAlign = 'right';
  ctx.fillStyle = P.bright;
  ctx.fillText(opts.prefix || T.system || '', W - M, 112);
  ctx.textAlign = 'left';
  spacing(ctx, 2);
  ctx.fillStyle = '#8a93a8';
  ctx.font = `600 38px ${F}`;
  ctx.fillText(String(story.title).toUpperCase(), M, 164, W - 2 * M);
  const divider = ctx.createLinearGradient(M, 0, W - M, 0);
  divider.addColorStop(0, rgba(P.accentRgb, 0.8));
  divider.addColorStop(1, rgba(P.accentRgb, 0));
  ctx.fillStyle = divider;
  ctx.fillRect(M, 230, W - 2 * M, 3);

  // Bloco central gigante: glow radial forte atrás do selo do Rank + SCORE FINAL (+ NOVO RECORDE).
  const rank = diag.rank || 'C';
  const rankColor = { S: P.secret, A: P.accent, B: P.bright, C: '#94a3b8', F: P.alert }[rank] || P.accent;
  const rankRgb = { S: P.secretRgb, F: P.alertRgb }[rank] || P.accentRgb;
  const hasScore = diag.score != null;
  const sw = 400;
  const sh = 390;
  const sx = (W - sw) / 2;
  const sy = 272;
  const glowY = hasScore ? 610 : sy + sh / 2;
  const glow = ctx.createRadialGradient(W / 2, glowY, 0, W / 2, glowY, 620);
  glow.addColorStop(0, rgba(rankRgb, 0.42));
  glow.addColorStop(0.45, rgba(rankRgb, 0.14));
  glow.addColorStop(1, rgba(rankRgb, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.shadowColor = rankColor;
  ctx.shadowBlur = 80;
  ctx.fillStyle = 'rgba(8,12,22,0.94)';
  chamfer(ctx, sx, sy, sw, sh, 52);
  ctx.fill();
  ctx.restore();
  ctx.lineWidth = 6;
  ctx.strokeStyle = rankColor;
  chamfer(ctx, sx, sy, sw, sh, 52);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.35;
  chamfer(ctx, sx + 16, sy + 16, sw - 32, sh - 32, 40);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.fillStyle = rankColor;
  ctx.font = `700 44px ${F}`;
  spacing(ctx, 14);
  ctx.fillText((T.rank || 'Rank').toUpperCase(), W / 2 + 7, sy + 40);
  spacing(ctx, 0);
  ctx.save();
  ctx.shadowColor = rankColor;
  ctx.shadowBlur = 44;
  ctx.font = `700 280px ${F}`;
  ctx.fillText(rank, W / 2, sy + 96);
  ctx.restore();

  let y = sy + sh + 34;
  if (hasScore) {
    ctx.font = `700 34px ${F}`;
    spacing(ctx, 10);
    ctx.fillStyle = '#c4cad6';
    ctx.fillText((T.finalScore || T.score).toUpperCase(), W / 2 + 5, y);
    spacing(ctx, 0);
    ctx.save();
    ctx.shadowColor = P.secret;
    ctx.shadowBlur = 40;
    ctx.fillStyle = P.secret;
    ctx.font = `700 150px ${F}`;
    ctx.fillText(Number(diag.score).toLocaleString(locale), W / 2, y + 44, W - 2 * M);
    ctx.restore();
    y += 44 + 150 + 18;
    if (opts.isRecord) {
      const label = T.newRecord || '★ NEW RECORD';
      ctx.font = `700 38px ${F}`;
      spacing(ctx, 8);
      const rw = ctx.measureText(label).width + 90;
      ctx.save();
      ctx.shadowColor = P.secret;
      ctx.shadowBlur = 30;
      ctx.fillStyle = P.secret;
      chamfer(ctx, (W - rw) / 2, y, rw, 70, 18);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#140d00';
      ctx.fillText(label, W / 2 + 4, y + 16);
      spacing(ctx, 0);
      y += 70 + 26;
    }
  }

  // Selo de raridade (chanfrado, centralizado).
  const rarityKey = diag.ending.rarity;
  const rarityText = (T.rarity[rarityKey] || rarityKey).toUpperCase();
  const rarityColor = { Comum: '#94a3b8', Raro: P.accent, Secreto: P.secret }[rarityKey] || P.accent;
  ctx.font = `700 34px ${F}`;
  spacing(ctx, 8);
  const pw = ctx.measureText(rarityText).width + 90;
  ctx.fillStyle = 'rgba(8,12,22,0.8)';
  chamfer(ctx, (W - pw) / 2, y, pw, 60, 16);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = rarityColor;
  ctx.stroke();
  ctx.fillStyle = rarityColor;
  ctx.fillText(rarityText, W / 2 + 4, y + 13);
  spacing(ctx, 0);
  y += 60 + 34;

  // Título do final + arquétipo (o tamanho se ajusta para nunca passar de 2 linhas).
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#f8fafc';
  y = drawLines(ctx, fitText(ctx, diag.ending.title, { sizes: [96, 84, 74, 64], maxWidth: W - 2 * M, maxLines: 2 }), y);
  ctx.fillStyle = P.accent;
  y = drawLines(ctx, fitText(ctx, diag.ending.archetype, { weight: 600, sizes: [46, 40, 36], maxWidth: W - 2 * M, maxLines: 2 }), y + 14, 1.16);
  ctx.restore();

  // Sinal vital numa linha: "0 HP · SINAL PERDIDO" (alerta) ou "SINAL VITAL · HP X/Y".
  if (diag.vitals && story.vitals) {
    const hpLabel = story.vitals.hp.label;
    const v = diag.vitals;
    const text = diag.signalLost ? `0 ${hpLabel} · ${T.signalLost}` : `${(T.vital || 'HP').toUpperCase()} · ${hpLabel} ${v.hp}/${v.maxHp}`;
    ctx.font = `700 40px ${F}`;
    spacing(ctx, 5);
    ctx.fillStyle = diag.signalLost ? P.alert : P.bright;
    ctx.fillText(text.toUpperCase(), W / 2 + 2, y + 28, W - 2 * M);
    spacing(ctx, 0);
    y += 28 + 40;
  }

  // Barras dos atributos: só entram se houver espaço de sobra (nunca espremidas sobre o texto).
  const footerTop = H - 186;
  const attrs = diag.attrs;
  const max = Math.max(CONFIG.barMin, ...attrs.map((a) => a.value));
  const top = y + 44;
  const step = Math.min(92, (footerTop - 30 - top) / Math.max(1, attrs.length));
  ctx.textAlign = 'left';
  if (step >= 66) attrs.forEach((attr, i) => {
    const ry = top + i * step;
    const dominant = attr.key === diag.dominant;
    ctx.font = `600 30px ${F}`;
    spacing(ctx, 3);
    ctx.fillStyle = dominant ? P.bright : '#c4cad6';
    ctx.fillText(attr.label.toUpperCase(), M, ry);
    ctx.textAlign = 'right';
    ctx.fillText(String(attr.value), W - M, ry);
    ctx.textAlign = 'left';
    spacing(ctx, 0);
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    chamfer(ctx, M, ry + 40, W - 2 * M, 14, 5);
    ctx.fill();
    const bw = ((W - 2 * M) * Math.max(0, attr.value)) / max;
    if (bw > 12) {
      ctx.save();
      ctx.fillStyle = dominant ? P.accent : '#5b6478';
      if (dominant) { ctx.shadowColor = P.accent; ctx.shadowBlur = 16; }
      chamfer(ctx, M, ry + 40, bw, 14, 5);
      ctx.fill();
      ctx.restore();
    }
  });

  // Rodapé: marca e endereço.
  ctx.fillStyle = rgba(P.accentRgb, 0.35);
  ctx.fillRect(M, footerTop, W - 2 * M, 2);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f1f5f9';
  ctx.font = `700 40px ${F}`;
  spacing(ctx, 8);
  ctx.fillText(CONFIG.siteName.toUpperCase(), W / 2 + 4, footerTop + 32);
  spacing(ctx, 2);
  ctx.fillStyle = '#6b7286';
  ctx.font = `500 30px ${F}`;
  ctx.fillText(CONFIG.siteUrl.replace(/^https?:\/\//, ''), W / 2, footerTop + 90);
  spacing(ctx, 0);
  ctx.fillStyle = isDeath ? P.alert : P.accent; // faixa superior: alerta nas mortes, tema nas vitórias
  ctx.fillRect(0, 0, W, 10);
  return canvas;
}

// Tenta navigator.share com arquivo PNG; se não houver suporte, baixa a imagem.
export async function shareCard(canvas, filename, title) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return 'error';
  const file = new File([blob], filename, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title, text: `${title} — ${CONFIG.siteUrl}` });
      return 'shared';
    } catch (err) {
      if (err && err.name === 'AbortError') return 'aborted';
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'downloaded';
}
