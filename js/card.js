// card.js — gera o card 9:16 (1080x1920) do final via Canvas API e compartilha (ou baixa o PNG).
import { CONFIG } from './config.js';

// Quebra texto em linhas que cabem em maxWidth; devolve o y após a última linha.
function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  let line = '';
  for (const word of String(text).split(/\s+/)) {
    const test = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(test).width > maxWidth) {
      ctx.fillText(line, x, y);
      y += lineHeight;
      line = word;
    } else {
      line = test;
    }
  }
  if (line) { ctx.fillText(line, x, y); y += lineHeight; }
  return y;
}

function pill(ctx, x, y, w, h) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, h / 2);
  else ctx.rect(x, y, w, h);
}

// Desenha o card com título do final, selo de raridade, arquétipo, barras dos atributos e URL.
export async function drawCard(story, diag, T) {
  const W = CONFIG.cardWidth;
  const H = CONFIG.cardHeight;
  const F = CONFIG.cardFont;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  try { await document.fonts.load(`700 40px "Chakra Petch"`); await document.fonts.ready; } catch { /* usa fonte do sistema */ }

  const accent = story.accentColor || '#e11d48';
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#141824');
  bg.addColorStop(1, '#05060a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Grade tática discreta.
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= W; x += 60) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y <= H; y += 60) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, W, 16);

  ctx.textBaseline = 'top';
  ctx.fillStyle = '#8a90a2';
  ctx.font = `600 38px ${F}`;
  ctx.fillText(String(story.title).toUpperCase(), 90, 130, W - 180 - 260); // maxWidth: não invade o selo

  // Selo de raridade.
  const rarityKey = diag.ending.rarity;
  const rarityText = (T.rarity[rarityKey] || rarityKey).toUpperCase();
  const rarityColor = CONFIG.rarityColors[rarityKey] || accent;
  ctx.font = `700 42px ${F}`;
  const pw = ctx.measureText(rarityText).width + 90;
  pill(ctx, 90, 230, pw, 86);
  ctx.lineWidth = 4;
  ctx.strokeStyle = rarityColor;
  ctx.stroke();
  ctx.fillStyle = rarityColor;
  ctx.fillText(rarityText, 135, 250);

  // v2: score e HP final (só histórias com vitals).
  if (diag.score != null && diag.vitals) {
    ctx.fillStyle = '#d5d8e2';
    ctx.font = `700 46px ${F}`;
    ctx.fillText(`${(T.score || 'Score').toUpperCase()} ${diag.score}  ·  ${story.vitals.hp.label} ${diag.vitals.hp}/${diag.vitals.maxHp}`, 90, 345, W - 180 - 260);
  }

  // Selo de patente (RANK S/A/B/C/F) no canto superior direito, fora da área do título.
  const rank = diag.rank || 'C';
  const rankColor = CONFIG.rankColors[rank] || accent;
  const sx = W - 90 - 230;
  const sy = 120;
  ctx.save();
  ctx.shadowColor = rankColor;
  ctx.shadowBlur = 40;
  ctx.fillStyle = 'rgba(10,12,18,0.92)';
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(sx, sy, 230, 250, 28); else ctx.rect(sx, sy, 230, 250);
  ctx.fill();
  ctx.restore();
  ctx.lineWidth = 6;
  ctx.strokeStyle = rankColor;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = rankColor;
  ctx.font = `700 40px ${F}`;
  ctx.fillText((T.rank || 'Rank').toUpperCase(), sx + 115, sy + 26);
  ctx.font = `700 170px ${F}`;
  ctx.fillText(rank, sx + 115, sy + 70);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#f1f3f8';
  ctx.font = `700 118px ${F}`;
  let y = wrapText(ctx, diag.ending.title, 90, 450, W - 180, 124);
  ctx.fillStyle = accent;
  ctx.font = `600 60px ${F}`;
  y = wrapText(ctx, diag.ending.archetype, 90, y + 30, W - 180, 70);

  // Barras dos atributos.
  const max = Math.max(CONFIG.barMin, ...diag.attrs.map((a) => a.value));
  y = Math.max(y + 120, 1060);
  for (const attr of diag.attrs) {
    ctx.font = `600 44px ${F}`;
    ctx.fillStyle = '#d5d8e2';
    ctx.fillText(attr.label.toUpperCase(), 90, y);
    ctx.textAlign = 'right';
    ctx.fillText(String(attr.value), W - 90, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(90, y + 62, W - 180, 26);
    ctx.fillStyle = attr.key === diag.dominant ? accent : '#5b6478';
    ctx.fillRect(90, y + 62, ((W - 180) * Math.max(0, attr.value)) / max, 26);
    y += 150;
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f1f3f8';
  ctx.font = `700 44px ${F}`;
  ctx.fillText(CONFIG.siteName.toUpperCase(), W / 2, H - 210);
  ctx.fillStyle = '#6b7286';
  ctx.font = `500 34px ${F}`;
  ctx.fillText(CONFIG.siteUrl.replace(/^https?:\/\//, ''), W / 2, H - 140);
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
