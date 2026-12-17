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

/** Maze for a specific wave (grows with getMazeRings). */
export function createMazeForLevel(level) {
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
