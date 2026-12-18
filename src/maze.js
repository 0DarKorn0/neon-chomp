// The arcade board. The base board is 28 x 31 tiles, mirror-symmetric, with a
// wrap-around tunnel and a ghost house guarded by a two-tile gate ('-').
// Larger boards (up to 40 x 43) are produced by wrapping the previous board in
// an extra three-tile neon ring, keeping the same layout and metadata.
import {
  COLS,
  ROWS,
  GHOST_DEFS,
  GHOST_ROSTER,
  MAX_MAZE_RINGS,
  RING_TILES,
} from './constants.js';
import { mulberry32, hashString } from './modes.js';

export const MAZE = Object.freeze([
  '############################',
  '#............##............#',
  '#.####.#####.##.#####.####.#',
  '#o####.#####.##.#####.####o#',
  '#.####.#####.##.#####.####.#',
  '#..........................#',
  '#.####.##.########.##.####.#',
  '#.####.##.########.##.####.#',
  '#......##....##....##......#',
  '######.##### ## #####.######',
  '     #.##### ## #####.#     ',
  '     #.##          ##.#     ',
  '     #.## ###--### ##.#     ',
  '######.## #      # ##.######',
  '      .   #      #   .      ',
  '######.## #      # ##.######',
  '     #.## ######## ##.#     ',
  '     #.##          ##.#     ',
  '     #.## ######## ##.#     ',
  '######.## ######## ##.######',
  '#............##............#',
  '#.####.#####.##.#####.####.#',
  '#.####.#####.##.#####.####.#',
  '#o..##.......  .......##..o#',
  '###.##.##.########.##.##.###',
  '###.##.##.########.##.##.###',
  '#......##....##....##......#',
  '#.##########.##.##########.#',
  '#.##########.##.##########.#',
  '#..........................#',
  '############################',
]);

export const PAC_START = Object.freeze({ x: 13.5, y: 23 });
export const HOUSE_EXIT = Object.freeze({ x: 13, y: 11 });
export const DOOR_ROW = 12;
export const DOOR_COLS = [13, 14];
export const TUNNEL_ROW = 14;

// ---------------------------------------------------------------------------
// Dynamic dimensions
// ---------------------------------------------------------------------------
export function wrapCol(c, cols = COLS) {
  return ((c % cols) + cols) % cols;
}

export function cellAt(rows, c, r) {
  if (r < 0 || r >= rows.length) return '#';
  const cols = rows[0].length;
  return rows[r][wrapCol(c, cols)];
}

export function isPacWalkable(rows, c, r) {
  if (r < 0 || r >= rows.length) return false;
  const ch = rows[r][wrapCol(c, rows[0].length)];
  return ch !== '#' && ch !== '-';
}

// Normal / eaten ghost pathfinding never crosses the ghost-house gate: the
// house is entered and exited via scripted waypoints instead.
export function isGhostWalkable(rows, c, r) {
  if (r < 0 || r >= rows.length) return false;
  const ch = rows[r][wrapCol(c, rows[0].length)];
  return ch !== '#' && ch !== '-';
}

export function isTunnel(c, r, cols = COLS, tunnelRow = TUNNEL_ROW) {
  const margin = 6 + Math.round((cols - COLS) / 2);
  const cc = wrapCol(c, cols);
  return r === tunnelRow && (cc < margin || cc >= cols - margin);
}

/** Number of perimeter rings a wave uses. Base board for waves 1-8, +1 ring
 *  every two full biome cycles, up to MAX_MAZE_RINGS. */
export function getMazeRings(level) {
  const lv = Math.max(1, Math.floor(Number(level) || 1));
  return Math.min(MAX_MAZE_RINGS, Math.floor((lv - 1) / 8));
}

export function getMazeDimensions(rings = 0) {
  const r = Math.max(0, Math.min(MAX_MAZE_RINGS, Math.floor(rings)));
  const pad = r * RING_TILES;
  return { rings: r, cols: COLS + pad * 2, rowCount: ROWS + pad * 2, pad };
}

const rowsCache = new Map();

/** Expand the base board by `rings` extra neon rings. */
export function getMazeRows(rings = 0) {
  const r = Math.max(0, Math.min(MAX_MAZE_RINGS, Math.floor(rings)));
  if (r === 0) return MAZE;
  if (rowsCache.has(r)) return rowsCache.get(r);

  // Build iteratively: every new ring wraps the previous complete board.
  let prev = MAZE;
  for (let ring = 1; ring <= r; ring++) {
    const prevH = prev.length;
    const prevW = prev[0].length;
    const W = prevW + RING_TILES * 2;
    const H = prevH + RING_TILES * 2;
    const pad = RING_TILES;
    const g = Array.from({ length: H }, () => Array(W).fill('#'));

    // Copy the previous board into the middle.
    for (let y = 0; y < prevH; y++) {
      for (let x = 0; x < prevW; x++) {
        g[y + pad][x + pad] = prev[y][x];
      }
    }

    const setOpen = (x, y, ch = '.') => {
      if (y < 0 || y >= H || x < 0 || x >= W) return;
      if (x === 0 || x === W - 1 || y === 0 || y === H - 1) {
        // Outer wall: only the tunnel row may punch through it.
        if (ch === '.') return;
      }
      g[y][x] = ch;
    };

    // Outer corridor: top, bottom, left and right lanes.
    for (let x = 1; x <= W - 2; x++) {
      setOpen(x, 1, '.');
      setOpen(x, H - 2, '.');
    }
    for (let y = 1; y <= H - 2; y++) {
      setOpen(1, y, '.');
      setOpen(W - 2, y, '.');
    }

    // Tunnel row of the wrapped board.
    const tunnelRow = TUNNEL_ROW + pad * ring;
    setOpen(0, tunnelRow, ' ');
    setOpen(1, tunnelRow, '.');
    setOpen(2, tunnelRow, '.');
    setOpen(W - 1, tunnelRow, ' ');
    setOpen(W - 2, tunnelRow, '.');
    setOpen(W - 3, tunnelRow, '.');

    // Connectors from the new ring into the previous ring.
    const topCols = [pad + 6, W - 1 - pad - 6];
    for (const c of topCols) {
      setOpen(c, 2, '.');
      setOpen(c, 3, '.');
      setOpen(c, H - 3, '.');
      setOpen(c, H - 4, '.');
    }
    const sideRows = [tunnelRow - 9, tunnelRow + 9];
    for (const row of sideRows) {
      setOpen(2, row, '.');
      setOpen(3, row, '.');
      setOpen(W - 3, row, '.');
      setOpen(W - 4, row, '.');
    }

    prev = g.map((row) => row.join(''));
  }

  rowsCache.set(r, prev);
  return prev;
}

/** Metadata for any board size (also works for hand-authored boards). */
export function inferMazeMeta(rows) {
  const rowCount = rows.length;
  const cols = rows[0].length;
  const dx = Math.round((cols - COLS) / 2);
  const dy = Math.round((rowCount - ROWS) / 2);
  const tunnelRow = TUNNEL_ROW + dy;
  return {
    cols,
    rowCount,
    dx,
    dy,
    centerX: 13.5 + dx,
    houseRow: 14 + dy,
    houseExit: { x: 13 + dx, y: 11 + dy },
    houseCenter: { x: 13.5 + dx, y: 14 + dy },
    doorRow: DOOR_ROW + dy,
    doorCols: [13 + dx, 14 + dx],
    tunnelRow,
    pacStart: { x: 13.5 + dx, y: 23 + dy },
    fruitSpot: { x: 13.5 + dx, y: 17 + dy },
  };
}

/**
 * Build the pellet layer + metadata for a level.
 * @param {string[]} rows
 */
export function createMaze(rows = MAZE) {
  const meta = inferMazeMeta(rows);
  const { cols, rowCount } = meta;
  const grid = rows.map((row) => row.split(''));
  const pellets = [];
  const pelletGrid = Array.from({ length: rowCount }, () => Array(cols).fill(null));
  let totalDots = 0;
  let totalPower = 0;

  for (let r = 0; r < rowCount; r++) {
    for (let c = 0; c < cols; c++) {
      const ch = grid[r][c];
      if (ch === '.' || ch === 'o') {
        const type = ch === 'o' ? 'power' : 'dot';
        const pellet = { c, r, type, eaten: false, phase: ((c * 7 + r * 13) % 17) / 17 };
        pellets.push(pellet);
        pelletGrid[r][c] = pellet;
        if (type === 'power') totalPower++;
        else totalDots++;
      }
    }
  }

  return {
    rows,
    grid,
    cols,
    rowCount,
    pellets,
    pelletGrid,
    totalDots,
    totalPower,
    totalPellets: totalDots + totalPower,
    rings: Math.round((rowCount - ROWS) / (RING_TILES * 2)),
    ...meta,
  };
}

/**
 * Procedural, mirror-symmetric board for a given ring count and seed. A
 * seeded randomized spanning tree on a lattice of walkable nodes is braided
 * with extra loops and 1–2 open "plazas" (2×2 node squares); the ghost house
 * block (with its gate, frame and tunnel row) is stamped in the middle so the
 * metadata contract of `inferMazeMeta` always holds. Deterministic for a
 * given (rings, seedInt); every result passes `validateMaze`.
 */
export function buildProceduralRows(rings, seedInt) {
  const dims = getMazeDimensions(rings);
  const { cols, rowCount, pad } = dims;
  const dx = pad;
  const dy = pad;
  const rng = mulberry32(seedInt >>> 0);
  const half = cols / 2;
  const colPos = [];
  for (let c = 1; c < half; c += 4) colPos.push(c);
  if (colPos[colPos.length - 1] !== half - 1) colPos.push(half - 1);
  const rowPos = [];
  for (let r = 1; r <= rowCount - 3; r += 4) rowPos.push(r);
  const W = colPos.length;
  const H = rowPos.length;
  const exC0 = 9 + dx;
  const exC1 = 18 + dx;
  const exR0 = 11 + dy;
  const exR1 = 17 + dy;
  const inZone = (c, r) => c >= exC0 && c <= exC1 && r >= exR0 && r <= exR1;
  const mirrorC = (c) => cols - 1 - c;
  const g = Array.from({ length: rowCount }, () => Array(cols).fill('#'));

  const nodeOpen = Array.from({ length: H }, () => Array(W).fill(false));
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      if (!inZone(colPos[i], rowPos[j])) nodeOpen[j][i] = true;
    }
  }
  const openCell = (c, r, ch = '.') => {
    if (r <= 0 || r >= rowCount - 1) return;
    if (c <= 0 || c >= cols - 1) return;
    g[r][c] = ch;
  };
  const carveEdge = (i, j, ni, nj, ch = '.') => {
    const c1 = colPos[i];
    const r1 = rowPos[j];
    const c2 = colPos[ni];
    const r2 = rowPos[nj];
    if (c1 === c2) {
      for (let r = r1 + 1; r < r2; r++) {
        openCell(c1, r, ch);
        openCell(mirrorC(c1), r, ch);
      }
    } else {
      for (let c = c1 + 1; c < c2; c++) {
        openCell(c, r1, ch);
        openCell(mirrorC(c), r1, ch);
      }
    }
  };

  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      if (!nodeOpen[j][i]) continue;
      openCell(colPos[i], rowPos[j], '.');
      openCell(mirrorC(colPos[i]), rowPos[j], '.');
    }
  }

  const edges = [];
  const idx = (i, j) => j * W + i;
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      if (!nodeOpen[j][i]) continue;
      if (i + 1 < W && nodeOpen[j][i + 1]) edges.push({ i, j, ni: i + 1, nj: j });
      if (j + 1 < H && nodeOpen[j + 1][i]) edges.push({ i, j, ni: i, nj: j + 1 });
    }
  }
  const order = edges.map((e, k) => k);
  for (let k = order.length - 1; k > 0; k--) {
    const r = Math.floor(rng() * (k + 1));
    [order[k], order[r]] = [order[r], order[k]];
  }
  const par = Array.from({ length: W * H }, (_, k) => k);
  const find = (x) => {
    while (par[x] !== x) {
      par[x] = par[par[x]];
      x = par[x];
    }
    return x;
  };
  const union = (a, b) => {
    a = find(a);
    b = find(b);
    if (a === b) return false;
    par[a] = b;
    return true;
  };
  const carved = new Set();
  for (const k of order) {
    const e = edges[k];
    if (union(idx(e.i, e.j), idx(e.ni, e.nj))) {
      carved.add(k);
      carveEdge(e.i, e.j, e.ni, e.nj, '.');
    }
  }
  // Braid: open a few extra non-tree edges so the board has loops, not just
  // dead ends (about 7–22% of the remaining lattice edges).
  const openProb = 0.07 + rng() * 0.15;
  for (let k = 0; k < edges.length; k++) {
    if (carved.has(k)) continue;
    if (rng() < openProb) {
      const e = edges[k];
      carveEdge(e.i, e.j, e.ni, e.nj, '.');
    }
  }
  // Plazas: open 2×2 node squares (with the pillar between them removed).
  const plazaCandidates = [];
  for (let j = 0; j < H - 1; j++) {
    for (let i = 0; i < W - 2; i++) {
      if (!nodeOpen[j][i] || !nodeOpen[j][i + 1] || !nodeOpen[j + 1][i] || !nodeOpen[j + 1][i + 1]) continue;
      if (colPos[i + 1] - colPos[i] === 1) continue;
      const bc0 = colPos[i] - 1;
      const bc1 = colPos[i + 1] + 1;
      const br0 = rowPos[j] - 1;
      const br1 = rowPos[j + 1] + 1;
      if (bc0 <= exC1 + 1 && bc1 >= exC0 - 1 && br0 <= exR1 + 1 && br1 >= exR0 - 1) continue;
      plazaCandidates.push({ i, j });
    }
  }
  for (let k = plazaCandidates.length - 1; k > 0; k--) {
    const r = Math.floor(rng() * (k + 1));
    [plazaCandidates[k], plazaCandidates[r]] = [plazaCandidates[r], plazaCandidates[k]];
  }
  const plazas = Math.min(plazaCandidates.length, 1 + Math.floor(rng() * 2.3));
  for (let p = 0; p < plazas; p++) {
    const { i, j } = plazaCandidates[p];
    carveEdge(i, j, i + 1, j);
    carveEdge(i, j + 1, i + 1, j + 1);
    carveEdge(i, j, i, j + 1);
    carveEdge(i + 1, j, i + 1, j + 1);
    for (let c = colPos[i] + 1; c < colPos[i + 1]; c++) {
      for (let r = rowPos[j] + 1; r < rowPos[j + 1]; r++) {
        openCell(c, r, '.');
        openCell(mirrorC(c), r, '.');
      }
    }
  }

  // Stamp the ghost-house anchor zone (frame lanes + house + gate).
  const set = (c, r, ch) => {
    if (r >= 0 && r < rowCount && c >= 0 && c < cols) g[r][c] = ch;
  };
  for (let r = exR0; r <= exR1; r++) {
    set(exC0, r, ' ');
    set(exC1, r, ' ');
  }
  for (let c = exC0; c <= exC1; c++) {
    set(c, exR0, ' ');
    set(c, exR1, ' ');
  }
  for (let c = exC0 + 1; c <= exC1 - 1; c++) {
    set(c, exR0 + 1, '#');
    set(c, exR1 - 1, '#');
  }
  set(13 + dx, exR0 + 1, '-');
  set(14 + dx, exR0 + 1, '-');
  for (let r = exR0 + 2; r <= exR1 - 2; r++) {
    set(exC0 + 1, r, '#');
    set(exC1 - 1, r, '#');
    for (let c = exC0 + 2; c <= exC1 - 2; c++) set(c, r, ' ');
  }
  // Tunnel row.
  const tunnelRow = 14 + dy;
  set(0, tunnelRow, ' ');
  set(cols - 1, tunnelRow, ' ');
  for (let c = 1; c <= exC0 - 1; c++) set(c, tunnelRow, '.');
  for (let c = exC1 + 1; c <= cols - 2; c++) set(c, tunnelRow, '.');

  // Carve connectors from the house frame out to the outer lattice.
  const carve = (c, r, ch = '.') => {
    if (r <= 0 || r >= rowCount - 1 || c <= 0 || c >= cols - 1) return;
    if (g[r][c] === '#') g[r][c] = ch;
  };
  const isOpen = (c, r) => r > 0 && r < rowCount - 1 && c >= 0 && c < cols && g[r][c] !== '#';
  for (const rEdge of [exR0, exR1]) {
    const dir = rEdge === exR0 ? -1 : 1;
    for (let c = exC0; c <= exC1; c++) {
      for (let step = 1; step <= 4; step++) {
        const r = rEdge + dir * step;
        if (r <= 0 || r >= rowCount - 1) break;
        if (g[r][c] !== '#') {
          for (let k = 1; k < step; k++) carve(c, rEdge + dir * k, '.');
          break;
        }
      }
    }
  }
  for (const cEdge of [exC0, exC1]) {
    const dir = cEdge === exC0 ? -1 : 1;
    for (let r = exR0; r <= exR1; r++) {
      for (let step = 1; step <= 4; step++) {
        const c = cEdge + dir * step;
        if (c <= 0 || c >= cols - 1) break;
        if (g[r][c] !== '#') {
          for (let k = 1; k < step; k++) carve(cEdge + dir * k, r, '.');
          break;
        }
      }
    }
  }

  // Pac-Man start pair (13/14 + dx, 23 + dy) — always open and connected.
  const py = 23 + dy;
  const cc0 = 13 + dx;
  const cc1 = 14 + dx;
  carve(cc0, py, '.');
  carve(cc1, py, '.');
  for (const cc of [cc0, cc1]) {
    if (!isOpen(cc, py - 1)) {
      for (let step = 2; step <= 5; step++) {
        if (g[py - step] && isOpen(cc, py - step)) {
          for (let k = 1; k < step; k++) carve(cc, py - k, '.');
          break;
        }
      }
    } else if (!isOpen(cc, py + 1)) {
      for (let step = 2; step <= 5; step++) {
        if (g[py + step] && isOpen(cc, py + step)) {
          for (let k = 1; k < step; k++) carve(cc, py + k, '.');
          break;
        }
      }
    }
  }

  // Symmetric power pellets in the outer lanes (always on open '.' cells).
  const topChoices = [rowPos[1] || rowPos[0], rowPos[0], rowPos[2] || rowPos[0]];
  const bottomChoices = [rowPos[H - 2], rowPos[H - 1], rowPos[H - 3]];
  const topRow = topChoices[Math.floor(rng() * topChoices.length)];
  const botRow = bottomChoices[Math.floor(rng() * bottomChoices.length)];
  const setPower = (c, r) => {
    if (g[r] && g[r][c] === '.') g[r][c] = 'o';
  };
  setPower(1, topRow);
  setPower(cols - 2, topRow);
  setPower(1, botRow);
  setPower(cols - 2, botRow);

  return g.map((row) => row.join(''));
}

/** Procedural maze for a wave, deterministic from (seed, level). */
export function createProceduralMaze(level, seed) {
  const lv = Math.max(1, Math.floor(Number(level) || 1));
  const rings = getMazeRings(lv);
  const seedInt = hashString(`${seed === null || seed === undefined ? 'NEON' : seed}|${lv}`);
  return createMaze(buildProceduralRows(rings, seedInt));
}

/** Maze for a specific wave: legacy static layout without a seed, procedural
 *  seeded layout when a run seed is given (classic mode always stays static). */
export function createMazeForLevel(level, seed = null) {
  if (seed !== null && seed !== undefined && seed !== '') {
    return createProceduralMaze(level, seed);
  }
  return createMaze(getMazeRows(getMazeRings(level)));
}

/** Shift a base-board coordinate (where base centre is 13.5 / row 14) onto a maze. */
export function ghostHomeFor(def, maze) {
  return {
    x: def.home.x + (maze.centerX - 13.5),
    y: def.home.y + (maze.houseRow - 14),
  };
}

/**
 * Validate maze geometry. Returns an array of human-readable problems.
 */
export function validateMaze(rows = MAZE) {
  const issues = [];
  if (!Array.isArray(rows) || rows.length === 0) return ['Maze rows missing'];
  const meta = inferMazeMeta(rows);
  const { rowCount, cols } = meta;
  rows.forEach((row, i) => {
    if (row.length !== cols) issues.push(`Row ${i} has ${row.length} columns (expected ${cols})`);
  });
  if (issues.length) return issues;

  const start = { c: Math.floor(meta.pacStart.x), r: meta.pacStart.y };
  const seen = new Set();
  const queue = [start];
  seen.add(`${start.c},${start.r}`);
  while (queue.length) {
    const { c, r } = queue.shift();
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      let nc = c + dc;
      const nr = r + dr;
      if (nr < 0 || nr >= rowCount) continue;
      nc = wrapCol(nc, cols);
      if (!isPacWalkable(rows, nc, nr)) continue;
      const key = `${nc},${nr}`;
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ c: nc, r: nr });
    }
  }

  for (let r = 0; r < rowCount; r++) {
    for (let c = 0; c < cols; c++) {
      const ch = rows[r][c];
      if ((ch === '.' || ch === 'o') && !seen.has(`${c},${r}`)) {
        issues.push(`Pellet at (${c},${r}) is unreachable`);
      }
    }
  }
  const exitKey = `${meta.houseExit.x},${meta.houseExit.y}`;
  if (!seen.has(exitKey)) issues.push('Ghost house exit is unreachable');

  // Sanity: every ghost roster member references walkable cells.
  for (const id of GHOST_ROSTER) {
    const def = GHOST_DEFS[id];
    const home = ghostHomeFor(def, meta);
    const startCell = def.startsOutside ? meta.houseExit : home;
    if (!isGhostWalkable(rows, Math.round(startCell.x), startCell.y)) {
      issues.push(`Ghost ${id} start (${startCell.x},${startCell.y}) is not walkable`);
    }
    if (!isGhostWalkable(rows, Math.round(home.x), home.y)) {
      issues.push(`Ghost ${id} home (${def.home.x},${def.home.y}) is not walkable`);
    }
  }

  // Sanity: ghost gate cells.
  for (const c of meta.doorCols) {
    if (rows[meta.doorRow][c] !== '-') issues.push(`Expected gate at (${c},${meta.doorRow})`);
  }

  return issues;
}
