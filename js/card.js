// card.js — card 9:16 (1080x1920) holográfico v3.0 via Canvas API; compartilha ou baixa o PNG.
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
    secret: v('--secret', '#fbbf24')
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

// Desenha o card: cabeçalho, selo gigante do Rank, raridade, título, arquétipo, score/HP e atributos.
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

  // Selo gigante do Rank em moldura chanfrada com brilho.
  const rank = diag.rank || 'C';
  const rankColor = { S: P.secret, A: P.accent, B: P.bright, C: '#94a3b8', F: P.alert }[rank] || P.accent;
  const sw = 400;
  const sh = 390;
  const sx = (W - sw) / 2;
  const sy = 280;
  ctx.save();
  ctx.shadowColor = rankColor;
  ctx.shadowBlur = 70;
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
  ctx.shadowBlur = 40;
  ctx.font = `700 280px ${F}`;
  ctx.fillText(rank, W / 2, sy + 96);
  ctx.restore();

  // Selo de raridade (chanfrado, centralizado).
  const rarityKey = diag.ending.rarity;
  const rarityText = (T.rarity[rarityKey] || rarityKey).toUpperCase();
  const rarityColor = { Comum: '#94a3b8', Raro: P.accent, Secreto: P.secret }[rarityKey] || P.accent;
  ctx.font = `700 36px ${F}`;
  spacing(ctx, 8);
  const pw = ctx.measureText(rarityText).width + 96;
  chamfer(ctx, (W - pw) / 2, 702, pw, 64, 16);
  ctx.lineWidth = 3;
  ctx.strokeStyle = rarityColor;
  ctx.stroke();
  ctx.fillStyle = rarityColor;
  ctx.fillText(rarityText, W / 2 + 4, 716);
  spacing(ctx, 0);

  // Título do final + arquétipo (tamanho se ajusta para nunca passar de 2 linhas).
  ctx.fillStyle = '#f1f5f9';
  let y = drawLines(ctx, fitText(ctx, diag.ending.title, { sizes: [104, 92, 80, 70], maxWidth: W - 2 * M, maxLines: 2 }), 808);
  ctx.fillStyle = P.accent;
  y = drawLines(ctx, fitText(ctx, diag.ending.archetype, { weight: 600, sizes: [50, 44, 38], maxWidth: W - 2 * M, maxLines: 2 }), y + 18, 1.16);

  // Painel de telemetria: SCORE FINAL e sinal vital (0 HP · SINAL PERDIDO nas mortes).
  if (diag.score != null && diag.vitals) {
    const py = y + 40;
    const ph = 176;
    ctx.fillStyle = 'rgba(8,12,22,0.86)';
    chamfer(ctx, M, py, W - 2 * M, ph, 26);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = rgba(P.accentRgb, 0.45);
    ctx.stroke();
    ctx.fillStyle = rgba(P.accentRgb, 0.3);
    ctx.fillRect(W / 2 - 1, py + 28, 2, ph - 56);
    const colW = (W - 2 * M) / 2 - 60;
    const lx = M + (W - 2 * M) / 4;
    const rx = W - M - (W - 2 * M) / 4;
    ctx.font = `700 28px ${F}`;
    spacing(ctx, 5);
    ctx.fillStyle = '#8a93a8';
    ctx.fillText((T.finalScore || T.score).toUpperCase(), lx, py + 28, colW);
    ctx.fillText((T.vital || 'HP').toUpperCase(), rx, py + 28, colW);
    spacing(ctx, 0);
    ctx.save();
    ctx.shadowColor = P.secret;
    ctx.shadowBlur = 24;
    ctx.fillStyle = P.secret;
    ctx.font = `700 84px ${F}`;
    ctx.fillText(Number(diag.score).toLocaleString(locale), lx, py + 72, colW);
    ctx.restore();
    const hpLabel = story.vitals.hp.label;
    const v = diag.vitals;
    ctx.fillStyle = diag.signalLost ? P.alert : P.bright;
    if (diag.signalLost) {
      ctx.font = `700 64px ${F}`;
      ctx.fillText(`0 ${hpLabel}`, rx, py + 66, colW);
      ctx.font = `700 30px ${F}`;
      spacing(ctx, 4);
      ctx.fillText(`· ${T.signalLost} ·`, rx, py + 134, colW);
      spacing(ctx, 0);
    } else {
      ctx.font = `700 72px ${F}`;
      ctx.fillText(`${hpLabel} ${v.hp}/${v.maxHp}`, rx, py + 76, colW);
    }
    y = py + ph;
  }

  // Barras dos atributos: o espaçamento encolhe se o texto acima ocupar mais linhas.
  const footerTop = H - 186;
  const attrs = diag.attrs;
  const max = Math.max(CONFIG.barMin, ...attrs.map((a) => a.value));
  const top = y + 50;
  const step = Math.min(96, (footerTop - 30 - top) / Math.max(1, attrs.length));
  ctx.textAlign = 'left';
  attrs.forEach((attr, i) => {
    const ry = top + i * step;
    const dominant = attr.key === diag.dominant;
    ctx.font = `600 34px ${F}`;
    spacing(ctx, 3);
    ctx.fillStyle = dominant ? P.bright : '#c4cad6';
    ctx.fillText(attr.label.toUpperCase(), M, ry);
    ctx.textAlign = 'right';
    ctx.fillText(String(attr.value), W - M, ry);
    ctx.textAlign = 'left';
    spacing(ctx, 0);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    chamfer(ctx, M, ry + 46, W - 2 * M, 16, 6);
    ctx.fill();
    const bw = ((W - 2 * M) * Math.max(0, attr.value)) / max;
    if (bw > 12) {
      ctx.save();
      ctx.fillStyle = dominant ? P.accent : '#5b6478';
      if (dominant) { ctx.shadowColor = P.accent; ctx.shadowBlur = 16; }
      chamfer(ctx, M, ry + 46, bw, 16, 6);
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
