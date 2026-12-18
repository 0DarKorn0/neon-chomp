// Share card ("karta wyniku PNG"): builds the payload and paints a poster on
// any 2D canvas context. Pure drawing code (no DOM lookups) so the layout can
// be tested with a mock context.

export const SHARECARD_WIDTH = 1200;
export const SHARECARD_HEIGHT = 1600;

export function buildShareCardData({ game, save, mode, seed, date, character } = {}) {
  const stats = (game && game.runStats) || {};
  const owned = [];
  if (game && game.upgradeCounts) {
    for (const [id, count] of Object.entries(game.upgradeCounts)) {
      if (count > 0) owned.push({ id, count });
    }
  }
  const augments = Array.isArray(game && game.augmentCatalog)
    ? game.augmentCatalog
    : null;
  void augments;
  return {
    title: 'NEON CHOMP',
    score: Math.max(0, Math.floor(Number(game && game.score) || 0)),
    level: Math.max(1, Math.floor(Number(game && game.level) || 1)),
    mode: mode || (game && game.mode) || 'roguelite',
    seed: seed || (game && game.seed) || '—',
    ascension: Math.max(0, Math.floor(Number(game && game.ascension) || 0)),
    character: character || (game && (game.characterId || game.character)) || 'classic',
    date: date || '',
    time: Number(stats.time) || 0,
    dots: Number(stats.dots) || 0,
    ghosts: Number(stats.ghosts) || 0,
    bossKills: Number(stats.bossKills) || 0,
    fruits: Number(stats.fruits) || 0,
    bestCombo: Number(stats.bestCombo) || 1,
    owned,
    bestScore: Math.max(0, Math.floor(Number(save && save.bestScore) || 0)),
    runs: Math.max(0, Math.floor(Number(save && save.runs) || 0)),
  };
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function formatClock(seconds) {
  const total = Math.max(0, Math.floor(seconds || 0));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function textWidth(ctx, text) {
  if (typeof ctx.measureText !== 'function') return null;
  const m = ctx.measureText(text);
  if (!m || !Number.isFinite(m.width)) return null;
  return m.width;
}

function fitCardText(ctx, text, maxWidth) {
  const full = textWidth(ctx, text);
  if (full === null) {
    // Minimal mock contexts cannot measure; fall back to a conservative cut.
    return text.length > 78 ? `${text.slice(0, 77).trimEnd()}…` : text;
  }
  if (full <= maxWidth) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const w = textWidth(ctx, `${text.slice(0, mid).trimEnd()}…`);
    if (w !== null && w <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return `${text.slice(0, Math.max(0, lo)).trimEnd()}…`;
}

function layoutCardNames(ctx, names, maxWidth, maxLines = 2) {
  const sep = '  •  ';
  const lines = [];
  let current = '';
  let index = 0;
  for (; index < names.length; index++) {
    const candidate = current ? current + sep + names[index] : names[index];
    const w = textWidth(ctx, candidate);
    const tooWide = w === null ? candidate.length > 84 : w > maxWidth;
    if (tooWide && current) {
      lines.push(current);
      if (lines.length >= maxLines) break;
      current = names[index];
    } else {
      current = candidate;
    }
  }
  if (lines.length < maxLines && current) lines.push(current);
  const truncated = index < names.length;
  if (lines.length && truncated) {
    const last = lines.length - 1;
    lines[last] = fitCardText(ctx, `${lines[last]}${sep}…`, maxWidth);
  }
  return lines;
}

/** Paint the score poster onto a CanvasRenderingContext2D-like target. */
export function drawShareCard(ctx, data) {
  const W = SHARECARD_WIDTH;
  const H = SHARECARD_HEIGHT;
  if (!ctx) return;

  // Background — ink navy with a warm sun disc and cyan grid.
  ctx.fillStyle = '#0b0a1f';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#14102e';
  ctx.fillRect(40, 40, W - 80, H - 80);
  ctx.fillStyle = 'rgba(255, 79, 109, 0.9)';
  ctx.beginPath();
  ctx.arc(W - 190, 250, 180, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(W - 190, 250, 120, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(63, 242, 255, 0.22)';
  ctx.lineWidth = 2;
  for (let y = 520; y < H - 80; y += 48) {
    ctx.beginPath();
    ctx.moveTo(40, y);
    ctx.lineTo(W - 40, y);
    ctx.stroke();
  }

  // Header.
  ctx.fillStyle = '#f4ecd8';
  ctx.font = '700 92px Bungee, Impact, sans-serif';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('NEON', 96, 190);
  ctx.fillStyle = '#ffe14a';
  ctx.fillText('CHOMP', 96, 290);
  ctx.fillStyle = '#3ff2ff';
  ctx.font = '700 30px "Space Mono", monospace';
  ctx.fillText('SCORE CARD // ARCADE ROGUELITE', 100, 344);

  // Mode + meta chips.
  ctx.fillStyle = '#f4ecd8';
  ctx.font = '700 34px "Saira Condensed", sans-serif';
  ctx.fillText(`${String(data.mode || 'roguelite').toUpperCase()}  •  ASCENSION ${data.ascension || 0}`, 100, 430);
  ctx.fillStyle = '#9ff4ff';
  ctx.font = '700 26px "Space Mono", monospace';
  ctx.fillText(`SEED ${data.seed || '—'}  •  CAPSULE ${String(data.character || 'classic').toUpperCase()}`, 100, 476);

  // Score paper card.
  ctx.fillStyle = '#07101c';
  roundRect(ctx, 86, 530, W - 172, 360, 26);
  ctx.fill();
  ctx.fillStyle = '#f4ecd8';
  roundRect(ctx, 96, 520, W - 192, 360, 24);
  ctx.fill();
  ctx.fillStyle = '#14102e';
  ctx.font = '700 30px "Saira Condensed", sans-serif';
  ctx.fillText('FINAL SCORE', 144, 588);
  ctx.font = '700 158px Bungee, Impact, sans-serif';
  ctx.fillStyle = '#14102e';
  ctx.fillText(String(data.score || 0), 140, 748);
  ctx.fillStyle = '#ff4f6d';
  ctx.fillRect(140, 786, W - 340, 8);
  ctx.fillStyle = '#14102e';
  ctx.font = '700 34px "Saira Condensed", sans-serif';
  ctx.fillText(`WAVE ${data.level || 1}  •  TIME ${formatClock(data.time)}  •  BEST ${data.bestScore || 0}`, 144, 846);

  // Stat tiles.
  const tiles = [
    ['DOTS', data.dots || 0],
    ['GHOSTS', data.ghosts || 0],
    ['BOSSES', data.bossKills || 0],
    ['CRYSTALS', data.fruits || 0],
    ['COMBO', `x${Math.round((data.bestCombo || 1) * 100) / 100}`],
    ['RUNS', data.runs || 0],
  ];
  const tileW = (W - 260) / 2;
  tiles.forEach(([label, value], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 100 + col * (tileW + 60);
    const y = 960 + row * 118;
    ctx.fillStyle = '#1d1747';
    roundRect(ctx, x, y, tileW, 96, 16);
    ctx.fill();
    ctx.strokeStyle = '#3ff2ff';
    ctx.lineWidth = 3;
    roundRect(ctx, x, y, tileW, 96, 16);
    ctx.stroke();
    ctx.fillStyle = '#9ff4ff';
    ctx.font = '700 24px "Space Mono", monospace';
    ctx.fillText(label, x + 26, y + 38);
    ctx.fillStyle = '#ffe14a';
    ctx.font = '700 42px Bungee, Impact, sans-serif';
    ctx.fillText(String(value), x + 26, y + 82);
  });

  // Augment count footer.
  const owned = Array.isArray(data.owned) ? data.owned : [];
  const totalStacks = owned.reduce((sum, entry) => sum + (entry.count || 0), 0);
  ctx.fillStyle = '#f4ecd8';
  ctx.font = '700 30px "Saira Condensed", sans-serif';
  const names = owned
    .slice(0, 12)
    .map((entry) => (entry.name || entry.id) + (entry.count > 1 ? ` x${entry.count}` : ''));
  ctx.fillText(`AUGMENTS (${owned.length} kinds / ${totalStacks} stacks)`, 100, 1372);
  if (names.length) {
    ctx.fillStyle = '#9ff4ff';
    ctx.font = '700 22px "Space Mono", monospace';
    const lines = layoutCardNames(ctx, names, W - 200, 2);
    lines.forEach((line, i) => ctx.fillText(line, 100, 1406 + i * 30));
  }

  // Footer stamp.
  ctx.fillStyle = '#ff4f6d';
  roundRect(ctx, 100, 1460, W - 200, 14, 7);
  ctx.fill();
  ctx.fillStyle = '#f4ecd8';
  ctx.font = '700 24px "Space Mono", monospace';
  ctx.fillText('NEON CHOMP v1.1  //  CHOMP. DASH. REPEAT.', 100, 1524);
  if (data.date) {
    ctx.fillStyle = '#7b86b8';
    ctx.fillText(data.date, W - 300, 1524);
  }
}
