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
import { getBiome } from './biomes.js';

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
 *    28x31 -> 270-365, 34x37 -> 400-530, 40x43 -> 555-735 (incl. 4 powers).
 *    Ranges are disjoint, so bigger boards always carry more pellets.
 *    Pellets fill every corridor cell; the count is steered by corridor
 *    length (padding edges when short), never by blanking dots.
 * 4. Exactly one wrap tunnel pair: the tunnel row punches through both
 *    borders (cols 0 / cols-1 open), every other border cell is a wall, and
 *    wrapping left from col 0 lands on the right-hand tunnel segment.
 * 5. Exactly four symmetric power pellets in the outer lanes, mirror
 *    symmetry of the wall pattern, a low dead-end count (braided loops
 *    plus a repair pass) and no oversized solid wall mass (every wall cell
 *    within two tiles of a corridor), so runs keep escape routes and the
 *    board reads like a hand-authored maze.
 *
 * Construction: corridor lines (columns/rows) are placed 2-4 tiles apart,
 * a randomized spanning tree over the intersection lattice (built on the
 * left-half quotient graph and mirrored) guarantees connectivity, extra
 * braided edges add loops, the house block and tunnel row are stamped in,
 * guarded connectors tie the house ring to the lattice, oversized wall
 * masses and dead ends are repaired, and short boards are padded with
 * extra loop edges until the pellet budget is met.
 */
export const PROCEDURAL_PELLET_RANGES = Object.freeze([
  Object.freeze({ min: 270, max: 365 }),
  Object.freeze({ min: 400, max: 530 }),
  Object.freeze({ min: 555, max: 735 }),
]);

/** Compact Wave 1 starter arena budget (24x25, roguelite Asc 0 only). */
export const PROCEDURAL_STARTER_PELLET_RANGE = Object.freeze({ min: 155, max: 215 });
const STARTER_COLS = 24;
const STARTER_ROWS = 25;

const PROCEDURAL_MAX_DEAD_ENDS = Object.freeze([0, 2, 2]);
const PROCEDURAL_MAX_WALL_SLAB = 10;
const PROCEDURAL_BEST_OF_N = 5;

export const MAZE_ARCHETYPES = Object.freeze({
  classic: Object.freeze({
    id: 'classic',
    name: 'Klasyczny',
    maxPieceSize: 3,
    targetMerges: [10, 14],
    hBias: 0.04,
    shapeBias: 0.85,
    centerT: 0.90,
    topCenterTooth: 0.90,
    botCenterTooth: 0.45,
    tunnelAlcove: 0.95,
    outerNotch: 0.65,
    targetExits: 6,
  }),
  loops: Object.freeze({
    id: 'loops',
    name: 'Pętle',
    maxPieceSize: 3,
    targetMerges: [8, 12],
    hBias: 0.0,
    shapeBias: 0.72,
    centerT: 0.70,
    topCenterTooth: 0.70,
    botCenterTooth: 0.55,
    tunnelAlcove: 0.85,
    outerNotch: 0.55,
    targetExits: 6,
  }),
  cathedral: Object.freeze({
    id: 'cathedral',
    name: 'Katedra',
    maxPieceSize: 4,
    targetMerges: [11, 15],
    hBias: -0.18,
    shapeBias: 0.78,
    centerT: 0.95,
    topCenterTooth: 0.95,
    botCenterTooth: 0.85,
    tunnelAlcove: 0.95,
    outerNotch: 0.75,
    targetExits: 4,
  }),
  reactor: Object.freeze({
    id: 'reactor',
    name: 'Reaktor',
    maxPieceSize: 3,
    targetMerges: [9, 13],
    hBias: 0.16,
    shapeBias: 0.82,
    centerT: 0.85,
    topCenterTooth: 0.75,
    botCenterTooth: 0.65,
    tunnelAlcove: 0.95,
    outerNotch: 0.80,
    targetExits: 6,
  }),
  crossroads: Object.freeze({
    id: 'crossroads',
    name: 'Rozdroża',
    maxPieceSize: 3,
    targetMerges: [8, 12],
    hBias: 0.0,
    shapeBias: 0.90,
    centerT: 0.80,
    topCenterTooth: 0.60,
    botCenterTooth: 0.50,
    tunnelAlcove: 0.80,
    outerNotch: 0.60,
    targetExits: 6,
  }),
});

const BIOME_ARCHETYPE_POOLS = Object.freeze({
  harbor: Object.freeze(['classic', 'classic', 'loops', 'crossroads', 'cathedral']),
  sunset: Object.freeze(['loops', 'loops', 'classic', 'crossroads', 'reactor']),
  toxic: Object.freeze(['crossroads', 'crossroads', 'loops', 'reactor', 'classic']),
  void: Object.freeze(['cathedral', 'reactor', 'loops', 'crossroads', 'classic']),
  cathedral: Object.freeze(['cathedral', 'cathedral', 'classic', 'reactor', 'loops']),
  reactor: Object.freeze(['reactor', 'reactor', 'crossroads', 'loops', 'cathedral']),
});

/** Deterministic biome-weighted archetype pick for (level, seed). */
export function pickMazeArchetype(level, seed) {
  const lv = Math.max(1, Math.floor(Number(level) || 1));
  const biome = getBiome(lv);
  const pool = BIOME_ARCHETYPE_POOLS[biome.id] || Object.keys(MAZE_ARCHETYPES);
  const h = hashString(`arch|${seed === null || seed === undefined ? 'NEON' : seed}|${lv}`);
  return pool[h % pool.length] || 'classic';
}

/** Pure aesthetic & tactical score for a candidate procedural board.
 *  Rewards non-rectangular L/T/U/Z polyomino islands, corners, junctions and
 *  loops; penalizes long straight freeways, dead ends, stray 1x1 pillars,
 *  thin strips and oversized wall slabs. */
export function scoreProceduralMaze(rows, layout = {}) {
  const rowCount = rows.length;
  const cols = rows[0].length;
  const dx = Math.round((cols - COLS) / 2);
  const dy = Math.round((rowCount - ROWS) / 2);
  const exC0 = 9 + dx;
  const exC1 = 18 + dx;
  const exR0 = 11 + dy;
  const exR1 = 17 + dy;
  const inInterior = (c, r) => c >= exC0 + 2 && c <= exC1 - 2 && r >= exR0 + 2 && r <= exR1 - 2;
  const inHouseArea = (c, r) => c >= exC0 && c <= exC1 && r >= exR0 && r <= exR1;
  const walk = (c, r) =>
    r >= 0 && r < rowCount && rows[r][wrapCol(c, cols)] !== '#' && rows[r][wrapCol(c, cols)] !== '-';
  const isWall = (c, r) => r >= 0 && r < rowCount && c >= 0 && c < cols && rows[r][c] === '#';

  let walkCount = 0;
  let deadEnds = 0;
  let corners = 0;
  let deg3 = 0;
  let deg4 = 0;
  let edges = 0;

  for (let r = 0; r < rowCount; r++) {
    for (let c = 0; c < cols; c++) {
      if (!walk(c, r) || inInterior(c, r)) continue;
      walkCount++;
      const l = walk(c - 1, r);
      const ri = walk(c + 1, r);
      const u = walk(c, r - 1);
      const d = walk(c, r + 1);
      const deg = (l ? 1 : 0) + (ri ? 1 : 0) + (u ? 1 : 0) + (d ? 1 : 0);
      if (deg <= 1) deadEnds++;
      else if (deg === 2 && !((l && ri) || (u && d))) corners++;
      else if (deg === 3) deg3++;
      else if (deg === 4) deg4++;
      if (walk(c + 1, r) && !inInterior(c + 1, r)) edges++;
      if (r + 1 < rowCount && walk(c, r + 1) && !inInterior(c, r + 1)) edges++;
    }
  }
  const loops = edges - walkCount + 1;
  const juncRatio = walkCount > 0 ? (deg3 + deg4) / walkCount : 0;

  // Max straight corridor runs (horizontal & vertical).
  let maxStraightH = 0;
  let maxStraightV = 0;
  let longCorridors = 0;
  for (let r = 1; r < rowCount - 1; r++) {
    let run = 0;
    for (let c = 1; c < cols - 1; c++) {
      if (walk(c, r) && !inInterior(c, r)) run++;
      else {
        if (run > maxStraightH) maxStraightH = run;
        if (run > 16) longCorridors++;
        run = 0;
      }
    }
    if (run > maxStraightH) maxStraightH = run;
    if (run > 16) longCorridors++;
  }
  for (let c = 1; c < cols - 1; c++) {
    let run = 0;
    for (let r = 1; r < rowCount - 1; r++) {
      if (walk(c, r) && !inInterior(c, r)) run++;
      else {
        if (run > maxStraightV) maxStraightV = run;
        if (run > 16) longCorridors++;
        run = 0;
      }
    }
    if (run > maxStraightV) maxStraightV = run;
    if (run > 16) longCorridors++;
  }

  // Interior wall-slab spans.
  let maxSlab = 0;
  let overSlabs = 0;
  for (let r = 1; r < rowCount - 1; r++) {
    let run = 0;
    for (let c = 1; c < cols - 1; c++) {
      if (isWall(c, r) && !inHouseArea(c, r)) run++;
      else {
        if (run > maxSlab) maxSlab = run;
        if (run > PROCEDURAL_MAX_WALL_SLAB) overSlabs++;
        run = 0;
      }
    }
    if (run > maxSlab) maxSlab = run;
    if (run > PROCEDURAL_MAX_WALL_SLAB) overSlabs++;
  }
  for (let c = 1; c < cols - 1; c++) {
    let run = 0;
    for (let r = 1; r < rowCount - 1; r++) {
      if (isWall(c, r) && !inHouseArea(c, r)) run++;
      else {
        if (run > maxSlab) maxSlab = run;
        if (run > PROCEDURAL_MAX_WALL_SLAB) overSlabs++;
        run = 0;
      }
    }
    if (run > maxSlab) maxSlab = run;
    if (run > PROCEDURAL_MAX_WALL_SLAB) overSlabs++;
  }

  // Wall island shape taxonomy (non-rectangular L/T/U/Z vs plain rectangles).
  const visited = new Uint8Array(rowCount * cols);
  const bq = [];
  for (let r = 0; r < rowCount; r++) {
    for (let c = 0; c < cols; c++) {
      if ((r === 0 || r === rowCount - 1 || c === 0 || c === cols - 1) && isWall(c, r)) {
        visited[r * cols + c] = 1;
        bq.push(c, r);
      }
    }
  }
  for (let i = 0; i < bq.length; i += 2) {
    const c = bq[i];
    const r = bq[i + 1];
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc >= 0 && nc < cols && nr >= 0 && nr < rowCount && !visited[nr * cols + nc] && isWall(nc, nr)) {
        visited[nr * cols + nc] = 1;
        bq.push(nc, nr);
      }
    }
  }
  let stray1 = 0;
  let thin1 = 0;
  let chunky = 0;
  let polyomino = 0;
  for (let r = 1; r < rowCount - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      if (!isWall(c, r) || visited[r * cols + c]) continue;
      const q = [c, r];
      visited[r * cols + c] = 1;
      let minC = c;
      let maxC = c;
      let minR = r;
      let maxR = r;
      let house = false;
      let count = 0;
      for (let i = 0; i < q.length; i += 2) {
        const cc = q[i];
        const rr = q[i + 1];
        count++;
        if (cc < minC) minC = cc;
        if (cc > maxC) maxC = cc;
        if (rr < minR) minR = rr;
        if (rr > maxR) maxR = rr;
        if (inHouseArea(cc, rr)) house = true;
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nc = cc + dc;
          const nr = rr + dr;
          if (nc >= 0 && nc < cols && nr >= 0 && nr < rowCount && !visited[nr * cols + nc] && isWall(nc, nr)) {
            visited[nr * cols + nc] = 1;
            q.push(nc, nr);
          }
        }
      }
      if (house) continue;
      const w = maxC - minC + 1;
      const h = maxR - minR + 1;
      const bbox = w * h;
      if (count === 1) stray1++;
      else if (w === 1 || h === 1) thin1++;
      else {
        chunky++;
        if (count / bbox < 0.9) polyomino++;
      }
    }
  }

  let score = 0;
  score += polyomino * 26;
  score += juncRatio * 620;
  score += corners * 6.5;
  score += loops * 2.8;
  score += chunky * 6;
  score -= deadEnds * 260;
  score -= stray1 * 320;
  score -= thin1 * 45;
  score -= overSlabs * 180;
  score -= Math.max(0, maxSlab - 9) * 18;
  score -= longCorridors * 32;
  score -= Math.max(0, maxStraightH - 16) * 8;
  score -= Math.max(0, maxStraightV - 16) * 8;

  const archId = layout && layout.archetype ? layout.archetype : null;
  if (archId === 'crossroads') score += deg4 * 6;
  else if (archId === 'loops') score += loops * 1.4;
  else if (archId === 'cathedral') score += polyomino * 6;

  return Math.round(score * 10) / 10;
}

/** Partition [lo .. hi] into contiguous wall intervals of length 2..4 separated
 *  by single-tile corridors. */
function partitionSpan(lo, hi, rng, allowFour = false) {
  const len = hi - lo + 1;
  if (len <= 0) return [];
  const results = [];
  const cur = [];
  const dfs = (pos) => {
    if (results.length >= 24) return;
    if (pos === hi + 1) {
      results.push(cur.slice());
      return;
    }
    const maxW = allowFour ? 4 : 3;
    for (let w = 2; w <= maxW; w++) {
      const end = pos + w - 1;
      if (end > hi) break;
      if (end === hi) {
        cur.push([pos, end]);
        dfs(hi + 1);
        cur.pop();
      } else if (end + 2 <= hi) {
        cur.push([pos, end]);
        dfs(end + 2);
        cur.pop();
      }
    }
  };
  dfs(lo);
  if (!results.length) return [[lo, hi]];
  return results[Math.floor(rng() * results.length)];
}

/**
 * Shaun LeBron-inspired Polyomino Wall-Island generator.
 * Starts from a coarse grid of >=2x2 wall blocks separated by 1-tile corridors,
 * then deterministically merges adjacent blocks into acyclic L/J/T/S/Z/U
 * polyominoes (plus symmetric center T-bars, tunnel side-alcoves and outer
 * edge teeth) while preserving 0 dead ends, full connectivity, 1-tile
 * corridors and disjoint pellet budgets across all three board sizes.
 */
function buildProceduralRowsOnce(rings, seedInt, attempt, archetypeId = 'classic', starter = false) {
  const arch = MAZE_ARCHETYPES[archetypeId] || MAZE_ARCHETYPES.classic;
  const dims = starter
    ? { rings: 0, cols: STARTER_COLS, rowCount: STARTER_ROWS, pad: 0 }
    : getMazeDimensions(rings);
  const { cols, rowCount } = dims;
  const dx = starter ? Math.round((STARTER_COLS - COLS) / 2) : dims.pad;
  const dy = starter ? Math.round((STARTER_ROWS - ROWS) / 2) : dims.pad;
  const rng = mulberry32(((seedInt >>> 0) ^ Math.imul(attempt + 1, 0x9e3779b1)) >>> 0);
  const mirrorC = (c) => cols - 1 - c;
  const midL = cols / 2 - 1;
  const midR = cols / 2;
  const exC0 = 9 + dx;
  const exC1 = 18 + dx;
  const exR0 = 11 + dy;
  const exR1 = 17 + dy;
  const tunnelRow = 14 + dy;
  const startRow = 23 + dy;
  const ringIdx = Math.max(0, Math.min(MAX_MAZE_RINGS, dims.rings));
  const range = starter ? PROCEDURAL_STARTER_PELLET_RANGE : PROCEDURAL_PELLET_RANGES[ringIdx];
  const inInterior = (c, r) => c >= exC0 + 2 && c <= exC1 - 2 && r >= exR0 + 2 && r <= exR1 - 2;
  const inHouseArea = (c, r) => c >= exC0 && c <= exC1 && r >= exR0 && r <= exR1;

  // 1) Build exact coarse column & row partitions (left half + center pair).
  //    Strictly 2..3-wide blocks so every size keeps dense vertical lanes
  //    (28x31: 4 cols/half, 34x37: 5 cols/half, 40x43: 6 cols/half).
  const leftColIntervals = partitionSpan(2, midL - 2, rng, false);
  const colIntervals = [...leftColIntervals, [midL, midR]]; // last index is center
  const nCols = colIntervals.length;
  const iCenter = nCols - 1;

  const topRows = partitionSpan(2, exR0 - 1, rng, false);
  const midRows = [
    [exR0 + 1, tunnelRow - 1],
    [tunnelRow + 1, exR1 - 1],
  ];
  const botUpper = partitionSpan(exR1 + 1, startRow - 1, rng, false);
  const botLower = partitionSpan(startRow + 1, rowCount - 3, rng, false);
  const rowIntervals = [...topRows, ...midRows, ...botUpper, ...botLower];
  const nRows = rowIntervals.length;
  const midRowStart = topRows.length;
  const midRowEnd = midRowStart + 1;

  // 2) Paint base board: corridors '.' everywhere inside border, solid '#' on
  //    every coarse wall cell, then stamp ghost house + tunnel row.
  const g = Array.from({ length: rowCount }, (_, r) =>
    Array.from({ length: cols }, (_, c) => (r === 0 || r === rowCount - 1 || c === 0 || c === cols - 1 ? '#' : '.'))
  );

  // Determine which coarse cells exist; in the middle band next to the ghost
  // house, end the rightmost side cell strictly at exC0 - 1 so the house apron
  // lane (exC0) is always 1 tile wide with zero 2x2 open rooms.
  const active = Array.from({ length: nRows }, () => Array(nCols).fill(false));
  const cellBounds = Array.from({ length: nRows }, () => Array(nCols).fill(null));
  for (let ry = 0; ry < nRows; ry++) {
    const [r0, r1] = rowIntervals[ry];
    const inMidBand = ry >= midRowStart && ry <= midRowEnd;
    if (inMidBand) {
      for (let cx = 0; cx < nCols; cx++) {
        const [origC0, origC1] = colIntervals[cx];
        if (origC0 >= exC0 - 1) continue;
        // Extend to exC0 - 1 if this is the last cell before the house apron.
        const nextStartsAtHouse = cx + 1 >= nCols || colIntervals[cx + 1][0] >= exC0 - 1;
        const c0 = origC0;
        const c1 = nextStartsAtHouse ? exC0 - 1 : origC1;
        if (c1 < c0) continue;
        active[ry][cx] = true;
        cellBounds[ry][cx] = [c0, c1, r0, r1];
        for (let r = r0; r <= r1; r++) {
          for (let c = c0; c <= c1; c++) {
            g[r][c] = '#';
            g[r][mirrorC(c)] = '#';
          }
        }
      }
      continue;
    }
    for (let cx = 0; cx < nCols; cx++) {
      const [c0, c1] = colIntervals[cx];
      active[ry][cx] = true;
      cellBounds[ry][cx] = [c0, c1, r0, r1];
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          g[r][c] = '#';
          g[r][mirrorC(c)] = '#';
        }
      }
    }
  }

  // Stamp ghost house apron, walls, gate, interior, and tunnel row.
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

  // Ensure the exact house-interior corridor apron stays clear of coarse blocks
  // (when a left-half column overlaps exC0, keep exC0 lane open and avoid 2x2).
  // Fast flat-array predicates & BFS.
  const isWalk = (c, r) =>
    r >= 0 && r < rowCount && g[r][wrapCol(c, cols)] !== '#' && g[r][wrapCol(c, cols)] !== '-';
  const isConnected = () => {
    const sc = 13 + dx;
    const sr = startRow;
    if (!isWalk(sc, sr)) return false;
    const seen = new Uint8Array(cols * rowCount);
    const q = new Int16Array(cols * rowCount * 2);
    let head = 0;
    let tail = 0;
    seen[sr * cols + sc] = 1;
    q[tail++] = sc;
    q[tail++] = sr;
    while (head < tail) {
      const c = q[head++];
      const r = q[head++];
      const rowOff = r * cols;
      const rc = c + 1 === cols ? 0 : c + 1;
      if (!seen[rowOff + rc] && g[r][rc] !== '#' && g[r][rc] !== '-') {
        seen[rowOff + rc] = 1;
        q[tail++] = rc;
        q[tail++] = r;
      }
      const lc = c === 0 ? cols - 1 : c - 1;
      if (!seen[rowOff + lc] && g[r][lc] !== '#' && g[r][lc] !== '-') {
        seen[rowOff + lc] = 1;
        q[tail++] = lc;
        q[tail++] = r;
      }
      if (r + 1 < rowCount) {
        const idx = rowOff + cols + c;
        if (!seen[idx] && g[r + 1][c] !== '#' && g[r + 1][c] !== '-') {
          seen[idx] = 1;
          q[tail++] = c;
          q[tail++] = r + 1;
        }
      }
      if (r - 1 >= 0) {
        const idx = rowOff - cols + c;
        if (!seen[idx] && g[r - 1][c] !== '#' && g[r - 1][c] !== '-') {
          seen[idx] = 1;
          q[tail++] = c;
          q[tail++] = r - 1;
        }
      }
    }
    for (let r = 0; r < rowCount; r++) {
      const rowOff = r * cols;
      for (let c = 0; c < cols; c++) {
        const ch = g[r][c];
        if (ch === '#' || ch === '-' || inInterior(c, r)) continue;
        if (!seen[rowOff + c]) return false;
      }
    }
    return true;
  };
  const degreeAt = (c, r) =>
    (isWalk(c + 1, r) ? 1 : 0) +
    (isWalk(c - 1, r) ? 1 : 0) +
    (isWalk(c, r + 1) ? 1 : 0) +
    (isWalk(c, r - 1) ? 1 : 0);
  const countPellets = () => {
    let n = 0;
    for (let r = 1; r < rowCount - 1; r++) {
      for (let c = 1; c < cols - 1; c++) if (g[r][c] === '.' || g[r][c] === 'o') n++;
    }
    return n;
  };
  const hasDeadEndNear = (cells) => {
    for (const [c, r] of cells) {
      for (const [dc, dr] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const nc = c + dc;
        const nr = r + dr;
        if (nr <= 0 || nr >= rowCount - 1 || nc <= 0 || nc >= cols - 1) continue;
        if (inInterior(nc, nr)) continue;
        if (isWalk(nc, nr) && degreeAt(nc, nr) <= 1) return true;
      }
    }
    return false;
  };
  const isAnchor = (c, r) =>
    (r === tunnelRow && (c <= 2 || c >= cols - 3)) ||
    (r === startRow && (c === midL || c === midR)) ||
    (r === exR0 && (c === midL || c === midR)) ||
    inHouseArea(c, r);

  const tryFillSeam = (cells, maxHRun = PROCEDURAL_MAX_WALL_SLAB) => {
    const saved = [];
    const seen = new Set();
    for (const [c0, r] of cells) {
      for (const c of [c0, mirrorC(c0)]) {
        if (r <= 0 || r >= rowCount - 1 || c <= 0 || c >= cols - 1) return false;
        const k = r * cols + c;
        if (seen.has(k)) continue;
        seen.add(k);
        if (isAnchor(c, r)) return false;
        if (g[r][c] !== '#') saved.push([c, r, g[r][c]]);
      }
    }
    if (!saved.length) return false;
    for (const [c, r] of saved) g[r][c] = '#';
    // Prevent interior horizontal/vertical wall slabs longer than maxHRun / PROCEDURAL_MAX_WALL_SLAB.
    let overSlab = false;
    for (const [c, r] of saved) {
      let hr = 1;
      for (let cc = c - 1; cc >= 1 && g[r][cc] === '#' && !inHouseArea(cc, r); cc--) hr++;
      for (let cc = c + 1; cc <= cols - 2 && g[r][cc] === '#' && !inHouseArea(cc, r); cc++) hr++;
      if (hr > maxHRun) {
        overSlab = true;
        break;
      }
      let vr = 1;
      for (let rr = r - 1; rr >= 1 && g[rr][c] === '#' && !inHouseArea(c, rr); rr--) vr++;
      for (let rr = r + 1; rr <= rowCount - 2 && g[rr][c] === '#' && !inHouseArea(c, rr); rr++) vr++;
      if (vr > PROCEDURAL_MAX_WALL_SLAB) {
        overSlab = true;
        break;
      }
    }
    if (overSlab || hasDeadEndNear(saved) || !isConnected()) {
      for (const [c, r, ch] of saved) g[r][c] = ch;
      return false;
    }
    return true;
  };

  // Union-Find over active coarse cells (acyclic merges = connected corridors!).
  const totalCells = nRows * nCols;
  const BORDER = totalCells;
  const par = Array.from({ length: totalCells + 1 }, (_, i) => i);
  const sz = Array(totalCells + 1).fill(1);
  sz[BORDER] = 1;
  const find = (x) => {
    while (par[x] !== x) {
      par[x] = par[par[x]];
      x = par[x];
    }
    return x;
  };
  const cid = (cx, ry) => ry * nCols + cx;
  const unionCells = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) return false;
    par[ra] = rb;
    sz[rb] += sz[ra];
    return true;
  };

  // 3) Iconic Pac-Man border merges: tunnel side-alcoves, top/bottom center
  //    teeth, and 1-2 outer vertical teeth so outer highways are broken up.
  let pellets = countPellets();
  const tryBorderMerge = (cx, ry, side) => {
    if (!active[ry] || !active[ry][cx]) return false;
    const ra = find(cid(cx, ry));
    const rb = find(BORDER);
    if (ra === rb) return false;
    const [c0, c1] = colIntervals[cx];
    const [r0, r1] = rowIntervals[ry];
    const cells = [];
    if (side === 'left') {
      for (let r = r0; r <= r1; r++) cells.push([1, r]);
    } else if (side === 'top') {
      for (let c = c0; c <= c1; c++) cells.push([c, 1]);
    } else if (side === 'bottom') {
      for (let c = c0; c <= c1; c++) cells.push([c, rowCount - 2]);
    }
    if (!tryFillSeam(cells)) return false;
    unionCells(cid(cx, ry), BORDER);
    pellets = countPellets();
    return true;
  };

  // Classic tunnel-side alcoves immediately above and below tunnelRow.
  if (rng() < arch.tunnelAlcove) {
    tryBorderMerge(0, midRowStart, 'left');
    tryBorderMerge(0, midRowEnd, 'left');
  }
  // Top and optional bottom center wall teeth (break top/bottom full-width freeways).
  if (rng() < arch.topCenterTooth) tryBorderMerge(iCenter, 0, 'top');
  if (rng() < arch.botCenterTooth) tryBorderMerge(iCenter, nRows - 1, 'bottom');
  // Optional outer-edge teeth to break vertical col 1 / col W-2 highways.
  if (rng() < arch.outerNotch) {
    const topChoices = [];
    for (let ry = 1; ry < midRowStart; ry++) topChoices.push(ry);
    const botChoices = [];
    for (let ry = midRowEnd + 1; ry < nRows - 1; ry++) botChoices.push(ry);
    if (topChoices.length) {
      const ry = topChoices[Math.floor(rng() * topChoices.length)];
      tryBorderMerge(0, ry, 'left');
    }
    if (botChoices.length && rng() < 0.7) {
      const ry = botChoices[Math.floor(rng() * botChoices.length)];
      tryBorderMerge(0, ry, 'left');
    }
  }

  // 4) Collect all internal 1-tile corridor seams between adjacent active cells.
  const seams = [];
  for (let ry = 0; ry < nRows; ry++) {
    const [r0, r1] = rowIntervals[ry];
    for (let cx = 0; cx < nCols - 1; cx++) {
      if (!active[ry][cx] || !active[ry][cx + 1]) continue;
      const bA = cellBounds[ry][cx];
      const bB = cellBounds[ry][cx + 1];
      const seamCol = bA[1] + 1;
      if (bB[0] !== seamCol + 1) continue;
      const cells = [];
      for (let r = r0; r <= r1; r++) cells.push([seamCol, r]);
      seams.push({
        a: cid(cx, ry),
        b: cid(cx + 1, ry),
        dir: 'h',
        center: cx + 1 === iCenter,
        cells,
      });
    }
  }
  for (let ry = 0; ry < nRows - 1; ry++) {
    const seamRow = rowIntervals[ry][1] + 1;
    for (let cx = 0; cx < nCols; cx++) {
      if (!active[ry][cx] || !active[ry + 1][cx]) continue;
      const bA = cellBounds[ry][cx];
      const bB = cellBounds[ry + 1][cx];
      const c0 = Math.max(bA[0], bB[0]);
      const c1 = Math.min(bA[1], bB[1]);
      if (c1 < c0) continue;
      const cells = [];
      for (let c = c0; c <= c1; c++) cells.push([c, seamRow]);
      seams.push({
        a: cid(cx, ry),
        b: cid(cx, ry + 1),
        dir: 'v',
        center: cx === iCenter,
        cells,
      });
    }
  }

  const shuffle = (arr) => {
    for (let k = arr.length - 1; k > 0; k--) {
      const r = Math.floor(rng() * (k + 1));
      [arr[k], arr[r]] = [arr[r], arr[k]];
    }
    return arr;
  };

  // Optional iconic symmetric center T-bar merges first.
  const centerHSeams = shuffle(seams.filter((s) => s.dir === 'h' && s.center));
  let centerMerges = 0;
  for (const s of centerHSeams) {
    if (centerMerges >= 2 || rng() > arch.centerT) continue;
    if (find(s.a) === find(s.b)) continue;
    if (pellets - s.cells.length * 2 < range.min) continue;
    if (tryFillSeam(s.cells)) {
      unionCells(s.a, s.b);
      s.used = true;
      pellets = countPellets();
      centerMerges++;
    }
  }

  // Main polyomino merging loop: builds L, J, T, S, Z, U chunky wall islands!
  const [mMin, mMax] = arch.targetMerges;
  const targetMerges = mMin + Math.floor(rng() * (mMax - mMin + 1));
  const mergeScale = starter ? 0.65 : ringIdx === 0 ? 1 : ringIdx === 1 ? 1.55 : 2.25;
  const goalMerges = Math.round(targetMerges * mergeScale);
  let mergesDone = centerMerges;

  // Track merge directions per cell component so we actively build L/J/T/S/Z/U
  // polyominoes instead of boring flat horizontal/vertical bars!
  const compDirs = Array.from({ length: totalCells + 1 }, () => 0); // bit 1 = h, bit 2 = v
  const unionWithDir = (a, b, dir) => {
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) return false;
    const bit = dir === 'h' ? 1 : 2;
    par[ra] = rb;
    sz[rb] += sz[ra];
    compDirs[rb] |= compDirs[ra] | bit;
    return true;
  };
  const tryMergePass = (maxSize, stopAtGoal, minPelletGuard) => {
    // Re-score dynamically as components grow: strongly prefer perpendicular
    // merges (creating L/T/Z shapes) and penalize collinear 3-in-a-row bars.
    const scoreSeam = (s) => {
      const ra = find(s.a);
      const rb = find(s.b);
      const bit = s.dir === 'h' ? 1 : 2;
      const perpBit = s.dir === 'h' ? 2 : 1;
      const mergedDirs = compDirs[ra] | compDirs[rb];
      let sc = (s.dir === 'h' ? arch.hBias : -arch.hBias) + (s.center ? 0.15 : 0);
      if ((mergedDirs & perpBit) && !(mergedDirs & bit)) sc += arch.shapeBias * 1.6;
      else if (sz[ra] + sz[rb] >= 3 && (mergedDirs & bit) && !(mergedDirs & perpBit)) sc -= 1.4;
      else if (sz[ra] === 1 && sz[rb] === 1) sc += 0.3;
      return sc;
    };
    const pool = shuffle(seams.filter((s) => !s.used));
    while (pool.length) {
      if (stopAtGoal && mergesDone >= goalMerges && pellets <= range.max) break;
      if (pellets <= minPelletGuard) break;
      // Pick the best seam from a small randomized window for speed + diversity.
      const window = Math.min(pool.length, 6);
      let bestIdx = 0;
      let bestScore = -Infinity;
      for (let i = 0; i < window; i++) {
        const sc = scoreSeam(pool[i]);
        if (sc > bestScore) {
          bestScore = sc;
          bestIdx = i;
        }
      }
      const s = pool.splice(bestIdx, 1)[0];
      const ra = find(s.a);
      const rb = find(s.b);
      if (ra === rb) continue;
      if (ra === find(BORDER) || rb === find(BORDER)) continue;
      if (sz[ra] + sz[rb] > maxSize) continue;
      if (pellets - s.cells.length * 2 < range.min) continue;
      const seamMaxH = s.dir === 'h' ? 6 : PROCEDURAL_MAX_WALL_SLAB;
      if (tryFillSeam(s.cells, seamMaxH)) {
        unionWithDir(s.a, s.b, s.dir);
        s.used = true;
        mergesDone++;
        pellets = countPellets();
      }
    }
  };

  tryMergePass(arch.maxPieceSize, true, range.min + 10);
  // If still over pellet max, merge additional safe seams (up to size 5)
  // to bring pellet count inside PROCEDURAL_PELLET_RANGES[ringIdx].
  if (pellets > range.max) {
    tryMergePass(Math.min(5, arch.maxPieceSize + 2), false, range.min);
  }
  // Last-resort over-max trim: close border-adjacent safe seams too.
  if (pellets > range.max) {
    for (const s of shuffle(seams.filter((x) => !x.used))) {
      if (pellets <= range.max) break;
      if (find(s.a) === find(s.b)) continue;
      if (pellets - s.cells.length * 2 < range.min) continue;
      if (tryFillSeam(s.cells)) {
        unionCells(s.a, s.b);
        s.used = true;
        pellets = countPellets();
      }
    }
  }

  // 5) Smart symmetric power pellets: tucked outer-quadrant corners or
  //    ambush junctions well-spaced from ghost house & Pac-Man start.
  const pickPowerSpot = (topHalf) => {
    const rMin = topHalf ? 2 : Math.max(exR1 + 1, tunnelRow + 3);
    const rMax = topHalf ? Math.min(exR0 - 1, tunnelRow - 3) : rowCount - 3;
    const candidates = [];
    for (let r = rMin; r <= rMax; r++) {
      for (let c = 1; c <= Math.min(6 + dx, Math.floor(cols / 2) - 2); c++) {
        if (g[r][c] !== '.' || g[r][mirrorC(c)] !== '.') continue;
        const deg = degreeAt(c, r);
        const distHouse = Math.abs(c - (13 + dx)) + Math.abs(r - exR0);
        const distStart = Math.abs(c - (13 + dx)) + Math.abs(r - startRow);
        if (distHouse < 6 || distStart < 6) continue;
        const l = isWalk(c - 1, r);
        const ri = isWalk(c + 1, r);
        const u = isWalk(c, r - 1);
        const d = isWalk(c, r + 1);
        let score = 0;
        if (deg === 2 && !((l && ri) || (u && d))) score += 30;
        else if (deg === 3) score += 22;
        else if (deg === 4) score += 6;
        score += Math.max(0, 6 - c) * 3;
        if (r === 1 || r === rowCount - 2) score -= 24;
        score += Math.min(12, distHouse) * 0.8 + rng() * 14;
        candidates.push({ c, r, score });
      }
    }
    if (!candidates.length) {
      for (let r = topHalf ? 1 : rowCount - 2; topHalf ? r < tunnelRow : r > tunnelRow; r += topHalf ? 1 : -1) {
        for (let c = 1; c < Math.floor(cols / 2); c++) {
          if (g[r][c] === '.' && g[r][mirrorC(c)] === '.') return [c, r];
        }
      }
      return [1, topHalf ? 1 : rowCount - 2];
    }
    candidates.sort((a, b) => b.score - a.score);
    return [candidates[0].c, candidates[0].r];
  };
  const [ptC, ptR] = pickPowerSpot(true);
  const [pbC, pbR] = pickPowerSpot(false);
  for (const [c, r] of [
    [ptC, ptR],
    [mirrorC(ptC), ptR],
    [pbC, pbR],
    [mirrorC(pbC), pbR],
  ]) {
    if (g[r] && g[r][c] === '.') g[r][c] = 'o';
  }

  return g.map((row) => row.join(''));
}

/** Build procedural rows with deterministic Best-of-N selection across valid
 *  candidates (deterministic for a given rings + seedInt + archetypeId). */
export function buildProceduralRows(rings, seedInt, archetypeId = 'classic', starter = false) {
  const norm = starter ? 0 : getMazeDimensions(rings).rings;
  let best = null;
  let bestScore = -Infinity;
  let validCount = 0;
  let last = null;
  for (let attempt = 0; attempt < 36; attempt++) {
    const candidate = buildProceduralRowsOnce(norm, seedInt, attempt, archetypeId, starter);
    last = candidate;
    if (validateProceduralMaze(candidate).length === 0) {
      const score = scoreProceduralMaze(candidate, { archetype: archetypeId });
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
      validCount++;
      if (validCount >= PROCEDURAL_BEST_OF_N) break;
    }
  }
  return best || last;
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
  const isStarter = cols === STARTER_COLS && rowCount === STARTER_ROWS;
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
  const range = isStarter ? PROCEDURAL_STARTER_PELLET_RANGE : PROCEDURAL_PELLET_RANGES[rings];
  if (dots + powers < range.min || dots + powers > range.max) {
    issues.push(`Pellet count ${dots + powers} outside ${range.min}-${range.max} for ${isStarter ? 'starter' : `rings=${rings}`}`);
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
  const maxDead = isStarter ? 0 : PROCEDURAL_MAX_DEAD_ENDS[rings];
  if (deadEnds > maxDead) issues.push(`Too many dead ends (${deadEnds} > ${maxDead})`);

  // No oversized solid wall mass: every interior wall cell must be within
  // two tiles (Manhattan) of a corridor, so the board never contains
  // lifeless inaccessible blocks. The house surround is exempt.
  {
    const mC0 = exC0 - 1;
    const mC1 = exC1 + 1;
    const mR0 = exR0 - 1;
    const mR1 = exR1 + 1;
    const inMarginRect = (c, r) => c >= mC0 && c <= mC1 && r >= mR0 && r <= mR1;
    const dist = Array.from({ length: rowCount }, () => Array(cols).fill(-1));
    const queue = [];
    for (let r = 0; r < rowCount; r++) {
      for (let c = 0; c < cols; c++) {
        if (walk(c, r)) {
          dist[r][c] = 0;
          queue.push([c, r]);
        }
      }
    }
    for (let head = 0; head < queue.length; head++) {
      const [c, r] = queue[head];
      for (const [dc, dr] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nc = c + dc;
        const nr = r + dr;
        if (nc < 0 || nc >= cols || nr < 0 || nr >= rowCount || dist[nr][nc] !== -1) continue;
        dist[nr][nc] = dist[r][c] + 1;
        queue.push([nc, nr]);
      }
    }
    let farWalls = 0;
    for (let r = 1; r < rowCount - 1; r++) {
      for (let c = 1; c < cols - 1; c++) {
        if (rows[r][c] !== '#' || inMarginRect(c, r)) continue;
        if (dist[r][c] > 2) farWalls++;
      }
    }
    if (farWalls > 0) issues.push(`Oversized solid wall mass (${farWalls} wall cells over 2 tiles from a corridor)`);
  }

  return issues;
}

/** Procedural maze for a wave, deterministic from (seed, level).
 *  Passing `{ starter: true }` generates the compact 24x25 Wave 1 arena. */
export function createProceduralMaze(level, seed, opts = {}) {
  const lv = Math.max(1, Math.floor(Number(level) || 1));
  const starter = Boolean(opts && opts.starter);
  const rings = starter ? 0 : getMazeRings(lv);
  const archetype = pickMazeArchetype(lv, seed);
  const seedInt = hashString(`${seed === null || seed === undefined ? 'NEON' : seed}|${lv}${starter ? '|starter' : ''}`);
  const maze = createMaze(buildProceduralRows(rings, seedInt, archetype, starter));
  maze.archetype = archetype;
  if (starter) {
    maze.starter = true;
    maze.rings = 0;
  }
  return maze;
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
