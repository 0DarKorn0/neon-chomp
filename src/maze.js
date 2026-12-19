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
 * Procedural seeded boards follow strict rules (enforced by
 * `validateProceduralMaze`, which `buildProceduralRows` retries against):
 *
 * 1. Corridors are exactly one tile wide: no 2x2 all-walkable block anywhere
 *    outside the ghost-house interior. Parallel corridor lines are always at
 *    least two tiles apart, so a wall tile always separates parallel runs.
 * 2. The Pac-Man-accessible walkable network is a single connected component
 *    (BFS from the start tile, wrapping at the tunnel); every pellet, the
 *    house exit and the fruit spot are reachable. Only the ghost-house
 *    interior is separate, entered through the gate by scripted movement.
 * 3. Pellet budget scales with board size (PROCEDURAL_PELLET_RANGES):
 *    28x31 -> 265-325, 34x37 -> 395-465, 40x43 -> 545-635 (incl. 4 powers).
 *    Ranges are disjoint, so bigger boards always carry more pellets.
 * 4. Exactly one wrap tunnel pair: the tunnel row punches through both
 *    borders (cols 0 / cols-1 open), every other border cell is a wall, and
 *    wrapping left from col 0 lands on the right-hand tunnel segment.
 * 5. Exactly four symmetric power pellets in the outer lanes, mirror
 *    symmetry of the wall pattern, and a low dead-end count (braided loops
 *    plus a repair pass) so runs keep escape routes and replay value.
 *
 * Construction: corridor lines (columns/rows) are placed 2-4 tiles apart,
 * a randomized spanning tree over the intersection lattice (built on the
 * left-half quotient graph and mirrored) guarantees connectivity, extra
 * braided edges add loops, the house block and tunnel row are stamped in,
 * guarded connectors tie the house ring to the lattice, dead ends are
 * repaired, and the pellet budget is trimmed/padded deterministically.
 */
export const PROCEDURAL_PELLET_RANGES = Object.freeze([
  Object.freeze({ min: 265, max: 325 }),
  Object.freeze({ min: 395, max: 465 }),
  Object.freeze({ min: 545, max: 635 }),
]);

const PROCEDURAL_MAX_DEAD_ENDS = Object.freeze([10, 14, 18]);

function buildProceduralRowsOnce(rings, seedInt, attempt) {
  const dims = getMazeDimensions(rings);
  const { cols, rowCount, pad } = dims;
  const dx = pad;
  const dy = pad;
  const rng = mulberry32(((seedInt >>> 0) ^ Math.imul(attempt + 1, 0x9e3779b1)) >>> 0);
  const mirrorC = (c) => cols - 1 - c;
  const exC0 = 9 + dx;
  const exC1 = 18 + dx;
  const exR0 = 11 + dy;
  const exR1 = 17 + dy;
  const tunnelRow = 14 + dy;
  const startRow = 23 + dy;
  const mC0 = exC0 - 1;
  const mC1 = exC1 + 1;
  const mR0 = exR0 - 1;
  const mR1 = exR1 + 1;
  const inMargin = (c, r) => c >= mC0 && c <= mC1 && r >= mR0 && r <= mR1;
  const inInterior = (c, r) => c >= exC0 + 2 && c <= exC1 - 2 && r >= exR0 + 2 && r <= exR1 - 2;
  const ringIdx = Math.max(0, Math.min(MAX_MAZE_RINGS, dims.rings));

  // Corridor lines with 2-4 tile gaps (never adjacent parallel lines).
  // Larger gaps are favoured so the natural corridor length (and pellet
  // count) lands inside the budget instead of needing heavy trimming.
  const fillSegment = (a, b) => {
    const pts = [a];
    let cur = a;
    while (cur < b) {
      const remain = b - cur;
      let gap;
      if (remain <= 4) {
        gap = remain;
      } else {
        const roll = rng();
        gap = roll < 0.12 ? 2 : roll < 0.44 ? 3 : 4;
        if (remain - gap === 1) gap -= 1;
      }
      cur += gap;
      pts.push(cur);
    }
    return pts;
  };
  const fillLines = (required) => {
    const pts = [];
    for (let i = 0; i < required.length - 1; i++) {
      pts.push(...fillSegment(required[i], required[i + 1]).slice(0, -1));
    }
    pts.push(required[required.length - 1]);
    return pts;
  };
  const leftCentreCol = 12 + dx;
  const leftCols = fillSegment(1, leftCentreCol);
  const colPos = [...leftCols, ...leftCols.map(mirrorC).reverse()];
  const rowPos = fillLines([1, exR0 - 2, tunnelRow, exR1 + 2, startRow, rowCount - 2]);
  const W = colPos.length;
  const H = rowPos.length;
  const iCentre = leftCols.length - 1;

  const g = Array.from({ length: rowCount }, () => Array(cols).fill('#'));
  const openCell = (c, r, ch = '.') => {
    if (r <= 0 || r >= rowCount - 1 || c <= 0 || c >= cols - 1) return;
    g[r][c] = ch;
  };
  const nodeOpen = Array.from({ length: H }, () => Array(W).fill(false));
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      nodeOpen[j][i] = !inMargin(colPos[i], rowPos[j]);
      if (nodeOpen[j][i]) openCell(colPos[i], rowPos[j], '.');
    }
  }

  const shuffle = (arr) => {
    for (let k = arr.length - 1; k > 0; k--) {
      const r = Math.floor(rng() * (k + 1));
      [arr[k], arr[r]] = [arr[r], arr[k]];
    }
    return arr;
  };
  const carveEdge = (e) => {
    const c1 = colPos[e.i];
    const r1 = rowPos[e.j];
    const c2 = colPos[e.ni];
    const r2 = rowPos[e.nj];
    if (c1 === c2) {
      for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
        openCell(c1, r, '.');
        openCell(mirrorC(c1), r, '.');
      }
    } else {
      for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) {
        openCell(c, r1, '.');
        openCell(mirrorC(c), r1, '.');
      }
    }
  };

  // Quotient graph (left half) representative edges + centre-crossing edges.
  const reps = [];
  const repKey = (e) => `${e.i},${e.j}|${e.ni},${e.nj}`;
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < iCentre; i++) {
      if (nodeOpen[j][i] && nodeOpen[j][i + 1]) reps.push({ i, j, ni: i + 1, nj: j });
    }
  }
  for (let i = 0; i <= iCentre; i++) {
    for (let j = 0; j < H - 1; j++) {
      if (nodeOpen[j][i] && nodeOpen[j + 1][i]) reps.push({ i, j, ni: i, nj: j + 1 });
    }
  }
  const centreEdges = [];
  for (let j = 0; j < H; j++) {
    if (nodeOpen[j][iCentre] && nodeOpen[j][iCentre + 1]) {
      centreEdges.push({ i: iCentre, j, ni: iCentre + 1, nj: j, centre: true });
    }
  }

  const qid = (i, j) => j * (iCentre + 1) + i;
  const par = Array.from({ length: (iCentre + 1) * H }, (_, k) => k);
  const find = (x) => {
    while (par[x] !== x) {
      par[x] = par[par[x]];
      x = par[x];
    }
    return x;
  };
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) return false;
    par[ra] = rb;
    return true;
  };

  const carved = new Set();
  const carveRep = (e) => {
    carved.add(repKey(e));
    carveEdge(e);
  };
  // Forced perimeter (top/bottom rows, left column; mirrors cover the rest)
  // and forced centre crossings above/below the house and on the start row.
  for (const e of reps) {
    const onTop = e.j === 0 && e.nj === 0;
    const onBottom = e.j === H - 1 && e.nj === H - 1;
    const onLeft = e.i === 0 && e.ni === 0;
    if (onTop || onBottom || onLeft) {
      carveRep(e);
      union(qid(e.i, e.j), qid(e.ni, e.nj));
    }
  }
  const forcedCentreRows = new Set([1, exR0 - 2, exR1 + 2, startRow, rowCount - 2]);
  const carvedCentre = new Set();
  for (const e of centreEdges) {
    if (forcedCentreRows.has(rowPos[e.j])) {
      carvedCentre.add(e.j);
      carveEdge(e);
    }
  }
  // Randomized spanning tree (Kruskal) over the quotient graph.
  for (const e of shuffle(reps.slice())) {
    if (carved.has(repKey(e))) continue;
    if (union(qid(e.i, e.j), qid(e.ni, e.nj))) carveRep(e);
  }
  // Braid extra loops, mirrored by carveEdge.
  const braidP = 0.2 + rng() * 0.14;
  for (const e of reps) {
    if (!carved.has(repKey(e)) && rng() < braidP) carveRep(e);
  }
  for (const e of centreEdges) {
    if (!carvedCentre.has(e.j) && rng() < 0.3) {
      carvedCentre.add(e.j);
      carveEdge(e);
    }
  }

  // Stamp the ghost-house anchor zone (frame lanes + house + gate) and the
  // tunnel row, exactly as the metadata contract expects.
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
  set(0, tunnelRow, ' ');
  set(cols - 1, tunnelRow, ' ');
  for (let c = 1; c <= exC0 - 1; c++) set(c, tunnelRow, '.');
  for (let c = exC1 + 1; c <= cols - 2; c++) set(c, tunnelRow, '.');

  // Width-guarded carving: never create a 2x2 all-walkable block outside the
  // ghost-house interior.
  const isWalkCell = (c, r) =>
    r >= 0 && r < rowCount && g[r][wrapCol(c, cols)] !== '#' && g[r][wrapCol(c, cols)] !== '-';
  const wideBlockAfter = (cells) => {
    const added = new Set(cells.map(([c, r]) => `${wrapCol(c, cols)},${r}`));
    const openAfter = (c, r) => {
      if (r < 0 || r >= rowCount) return false;
      const k = `${wrapCol(c, cols)},${r}`;
      if (added.has(k)) return true;
      const ch = g[r][wrapCol(c, cols)];
      return ch !== '#' && ch !== '-';
    };
    for (const [c0, r0] of cells) {
      const c = wrapCol(c0, cols);
      for (const dc of [-1, 0]) {
        for (const dr of [-1, 0]) {
          const bc = c + dc;
          const br = r0 + dr;
          const blockCells = [
            [bc, br],
            [bc + 1, br],
            [bc, br + 1],
            [bc + 1, br + 1],
          ];
          if (blockCells.every(([cc, rr]) => inInterior(cc, rr))) continue;
          if (blockCells.every(([cc, rr]) => openAfter(cc, rr))) return true;
        }
      }
    }
    return false;
  };
  const withMirror = (cells) => {
    const seen = new Set();
    const out = [];
    for (const [c, r] of cells) {
      for (const cc of [c, mirrorC(c)]) {
        const k = `${cc},${r}`;
        if (!seen.has(k)) {
          seen.add(k);
          out.push([cc, r]);
        }
      }
    }
    return out;
  };
  const tryCarve = (cells, allowMargin = false) => {
    const list = [];
    for (const [c, r] of cells) {
      if (r <= 0 || r >= rowCount - 1 || c <= 0 || c >= cols - 1) return false;
      if (inInterior(c, r)) return false;
      if (!allowMargin && inMargin(c, r)) return false;
      list.push([c, r]);
    }
    if (wideBlockAfter(list)) return false;
    for (const [c, r] of list) {
      if (g[r][c] === '#') g[r][c] = '.';
    }
    return true;
  };

  // Guarded connectors tying the house ring to the lattice (top/bottom at
  // the frame columns, sides at the top/bottom frame rows). The tunnel row
  // already joins the ring on both sides.
  const connectStraight = (c0, r0, c1, r1) => {
    const cells = [];
    const dc = Math.sign(c1 - c0);
    const dr = Math.sign(r1 - r0);
    let c = c0;
    let r = r0;
    for (;;) {
      cells.push([c, r]);
      if (c === c1 && r === r1) break;
      c += dc;
      r += dr;
    }
    tryCarve(withMirror(cells), true);
  };
  for (const dir of [-1, 1]) {
    const edgeRow = dir < 0 ? exR0 : exR1;
    for (let step = 1; step <= 6; step++) {
      const r = edgeRow + dir * step;
      if (r <= 0 || r >= rowCount - 1) break;
      if (g[r][exC0] !== '#') {
        connectStraight(exC0, edgeRow, exC0, r);
        break;
      }
    }
  }
  for (const rEdge of [exR0, exR1]) {
    for (let step = 1; step <= 6; step++) {
      const c = exC0 - step;
      if (c <= 0) break;
      if (g[rEdge][c] !== '#') {
        connectStraight(exC0, rEdge, c, rEdge);
        break;
      }
    }
  }

  // Dead-end repair: carve a guarded straight stub from each dead-end cell
  // to the nearest open cell in a cardinal direction (mirrored too).
  const degreeAt = (c, r) => {
    let deg = 0;
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      if (isWalkCell(c + dc, r + dr)) deg++;
    }
    return deg;
  };
  const deadEndCells = () => {
    const out = [];
    for (let r = 1; r < rowCount - 1; r++) {
      for (let c = 1; c < cols - 1; c++) {
        if (g[r][c] === '#' || g[r][c] === '-') continue;
        if (inInterior(c, r)) continue;
        if (degreeAt(c, r) <= 1) out.push([c, r]);
      }
    }
    return out;
  };
  const maxDead = PROCEDURAL_MAX_DEAD_ENDS[ringIdx];
  for (let pass = 0; pass < 3; pass++) {
    const dead = shuffle(deadEndCells());
    if (dead.length <= maxDead) break;
    for (const [c, r] of dead) {
      if (degreeAt(c, r) > 1) continue;
      const dirs = shuffle([
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]);
      for (const [dc, dr] of dirs) {
        const path = [];
        let done = false;
        for (let step = 1; step <= 4; step++) {
          const nc = c + dc * step;
          const nr = r + dr * step;
          if (nr <= 0 || nr >= rowCount - 1 || nc <= 0 || nc >= cols - 1) break;
          if (isWalkCell(nc, nr)) {
            if (path.length > 0) tryCarve(withMirror(path));
            done = true;
            break;
          }
          if (g[nr][nc] !== '#') break;
          path.push([nc, nr]);
        }
        if (done) break;
      }
    }
  }

  // Power pellets: four symmetric outer-lane spots (protected from trimming).
  const topRow = rowPos[Math.floor(rng() * Math.min(2, H))];
  const botRow = rowPos[H - 1 - Math.floor(rng() * Math.min(2, H))];
  const powerCells = new Set([
    `1,${topRow}`,
    `${cols - 2},${topRow}`,
    `1,${botRow}`,
    `${cols - 2},${botRow}`,
  ]);
  const isProtected = (c, r) => {
    if (powerCells.has(`${c},${r}`)) return true;
    if (r === tunnelRow) return true;
    if (inMargin(c, r)) return true;
    if (r === startRow && (c === 13 + dx || c === 14 + dx)) return true;
    return false;
  };

  // Pellet budget: trim symmetric pairs to the max, pad with guarded extra
  // lattice edges up to the min. Spaces stay walkable, only dots are blanked.
  const range = PROCEDURAL_PELLET_RANGES[ringIdx];
  const countPellets = () => {
    let n = 0;
    for (let r = 1; r < rowCount - 1; r++) {
      for (let c = 1; c < cols - 1; c++) if (g[r][c] === '.' || g[r][c] === 'o') n++;
    }
    return n;
  };
  let pellets = countPellets();
  if (pellets > range.max) {
    const pairs = [];
    for (let r = 1; r < rowCount - 1; r++) {
      for (let c = 1; c < cols / 2; c++) {
        if (g[r][c] !== '.' || g[r][mirrorC(c)] !== '.') continue;
        if (isProtected(c, r) || isProtected(mirrorC(c), r)) continue;
        pairs.push([c, r]);
      }
    }
    shuffle(pairs);
    for (const [c, r] of pairs) {
      if (pellets <= range.max) break;
      if (pellets - 2 >= range.min) {
        g[r][c] = ' ';
        g[r][mirrorC(c)] = ' ';
        pellets -= 2;
      } else if (pellets - 1 >= range.min) {
        g[r][c] = ' ';
        pellets -= 1;
      }
    }
  }
  if (pellets < range.min) {
    const padEdges = shuffle([
      ...reps.filter((e) => !carved.has(repKey(e))),
      ...centreEdges.filter((e) => !carvedCentre.has(e.j)),
    ]);
    for (const e of padEdges) {
      if (pellets >= range.min) break;
      const cells = [];
      const c1 = colPos[e.i];
      const r1 = rowPos[e.j];
      const c2 = colPos[e.ni];
      const r2 = rowPos[e.nj];
      if (c1 === c2) {
        for (let r = Math.min(r1, r2) + 1; r < Math.max(r1, r2); r++) cells.push([c1, r]);
      } else {
        for (let c = Math.min(c1, c2) + 1; c < Math.max(c1, c2); c++) cells.push([c, r1]);
      }
      if (cells.length > 0 && tryCarve(withMirror(cells))) pellets = countPellets();
    }
  }

  for (const key of powerCells) {
    const [c, r] = key.split(',').map(Number);
    if (g[r] && g[r][c] === '.') g[r][c] = 'o';
  }
  return g.map((row) => row.join(''));
}

/** Build procedural rows, retrying with salted seeds until the strict
 *  procedural rules pass (deterministic for a given rings + seedInt). */
export function buildProceduralRows(rings, seedInt) {
  const norm = getMazeDimensions(rings).rings;
  let last = null;
  for (let attempt = 0; attempt < 24; attempt++) {
    last = buildProceduralRowsOnce(norm, seedInt, attempt);
    if (validateProceduralMaze(last).length === 0) return last;
  }
  return last;
}

/**
 * Strict validation for procedural boards: everything `validateMaze` checks
 * plus the procedural rules (1-wide corridors, single connected corridor
 * network, one wrap tunnel, pellet budget per board size, four powers,
 * dead-end cap, wall symmetry). Returns human-readable problems.
 */
export function validateProceduralMaze(rows = MAZE) {
  const issues = validateMaze(rows);
  if (issues.length) return issues;
  const meta = inferMazeMeta(rows);
  const { cols, rowCount } = meta;
  const dx = meta.dx;
  const dy = meta.dy;
  const rings = Math.max(0, Math.min(MAX_MAZE_RINGS, Math.round((rowCount - ROWS) / (RING_TILES * 2))));
  const exC0 = 9 + dx;
  const exC1 = 18 + dx;
  const exR0 = 11 + dy;
  const exR1 = 17 + dy;
  const tunnelRow = meta.tunnelRow;
  const walk = (c, r) =>
    r >= 0 && r < rowCount && rows[r][wrapCol(c, cols)] !== '#' && rows[r][wrapCol(c, cols)] !== '-';
  const inInterior = (c, r) => c >= exC0 + 2 && c <= exC1 - 2 && r >= exR0 + 2 && r <= exR1 - 2;

  // Border is solid except the single tunnel pair; tunnel neighbours open.
  for (let c = 0; c < cols; c++) {
    if (rows[0][c] !== '#') issues.push(`Top border open at (${c},0)`);
    if (rows[rowCount - 1][c] !== '#') issues.push(`Bottom border open at (${c},${rowCount - 1})`);
  }
  for (let r = 0; r < rowCount; r++) {
    if (r === tunnelRow) continue;
    if (rows[r][0] !== '#') issues.push(`Left border open at (0,${r})`);
    if (rows[r][cols - 1] !== '#') issues.push(`Right border open at (${cols - 1},${r})`);
  }
  if (!walk(0, tunnelRow) || !walk(cols - 1, tunnelRow)) {
    issues.push('Tunnel pair must be open on both borders');
  }
  if (!walk(1, tunnelRow) || !walk(cols - 2, tunnelRow)) {
    issues.push('Tunnel neighbours must be open');
  }

  // Wall symmetry.
  let asymReported = false;
  for (let r = 0; r < rowCount && !asymReported; r++) {
    for (let c = 0; c < cols; c++) {
      if ((rows[r][c] === '#') !== (rows[r][cols - 1 - c] === '#')) {
        issues.push(`Wall symmetry broken at (${c},${r})`);
        asymReported = true;
        break;
      }
    }
  }

  // No 2x2 all-walkable block outside the ghost-house interior.
  for (let r = 0; r < rowCount - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const cells = [
        [c, r],
        [c + 1, r],
        [c, r + 1],
        [c + 1, r + 1],
      ];
      if (cells.every(([cc, rr]) => inInterior(cc, rr))) continue;
      if (cells.every(([cc, rr]) => walk(cc, rr))) {
        issues.push(`Corridor wider than one tile at (${c},${r})`);
      }
    }
  }

  // Single connected corridor network (house interior excluded).
  const start = { c: Math.floor(meta.pacStart.x), r: meta.pacStart.y };
  if (!walk(start.c, start.r) || !walk(start.c + 1, start.r)) {
    issues.push('Pac-Man start pair is not walkable');
  }
  const seen = new Set();
  if (walk(start.c, start.r)) {
    const queue = [start];
    seen.add(`${start.c},${start.r}`);
    while (queue.length) {
      const cur = queue.shift();
      for (const [dc, dr] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nr = cur.r + dr;
        if (nr < 0 || nr >= rowCount) continue;
        const nc = wrapCol(cur.c + dc, cols);
        const key = `${nc},${nr}`;
        if (seen.has(key) || !walk(nc, nr)) continue;
        seen.add(key);
        queue.push({ c: nc, r: nr });
      }
    }
  }
  for (let r = 0; r < rowCount; r++) {
    for (let c = 0; c < cols; c++) {
      if (!walk(c, r) || inInterior(c, r)) continue;
      if (!seen.has(`${c},${r}`)) issues.push(`Corridor cell (${c},${r}) is disconnected`);
    }
  }

  // Pellet budget + exactly four power pellets.
  let dots = 0;
  let powers = 0;
  for (let r = 0; r < rowCount; r++) {
    for (let c = 0; c < cols; c++) {
      if (rows[r][c] === '.') dots++;
      else if (rows[r][c] === 'o') powers++;
    }
  }
  const range = PROCEDURAL_PELLET_RANGES[rings];
  if (dots + powers < range.min || dots + powers > range.max) {
    issues.push(`Pellet count ${dots + powers} outside ${range.min}-${range.max} for rings=${rings}`);
  }
  if (powers !== 4) issues.push(`Expected 4 power pellets, found ${powers}`);

  // Dead-end cap over the Pac-Man-accessible network.
  let deadEnds = 0;
  for (let r = 1; r < rowCount - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      if (!walk(c, r) || inInterior(c, r)) continue;
      let deg = 0;
      for (const [dc, dr] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        if (walk(c + dc, r + dr)) deg++;
      }
      if (deg <= 1) deadEnds++;
    }
  }
  const maxDead = PROCEDURAL_MAX_DEAD_ENDS[rings];
  if (deadEnds > maxDead) issues.push(`Too many dead ends (${deadEnds} > ${maxDead})`);

  return issues;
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
