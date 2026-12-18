import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAZE,
  createMaze,
  validateMaze,
  isPacWalkable,
  isGhostWalkable,
  wrapCol,
  HOUSE_EXIT,
} from '../src/maze.js';
import { traceWallLoops } from '../src/maze-geometry.js';
import { BIOMES, FRUIT_TIERS, getBiome, getCycle, getFruitTier } from '../src/biomes.js';
import { COLS, ROWS, FRUIT_VALUES, GHOST_DEFS, GHOST_ORDER } from '../src/constants.js';

test('maze is 28x31, valid, and mirror-symmetric', () => {
  assert.equal(MAZE.length, ROWS);
  for (const row of MAZE) assert.equal(row.length, COLS);
  assert.deepEqual(validateMaze(MAZE), []);

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const left = MAZE[r][c] === '#';
      const right = MAZE[r][COLS - 1 - c] === '#';
      assert.equal(left, right, `wall symmetry broken at row ${r}, col ${c}`);
    }
  }
});

test('maze contains 240 dots and 4 power pellets (244 total)', () => {
  const maze = createMaze();
  assert.equal(maze.totalDots, 240);
  assert.equal(maze.totalPower, 4);
  assert.equal(maze.totalPellets, 244);
  assert.equal(maze.pellets.length, 244);
  const power = maze.pellets.filter((p) => p.type === 'power').map((p) => `${p.c},${p.r}`);
  assert.deepEqual(power, ['1,3', '26,3', '1,23', '26,23']);
  for (const p of maze.pellets) {
    assert.equal(maze.pelletGrid[p.r][p.c], p);
    assert.equal(p.eaten, false);
  }
});

test('Pac-Man and ghost house positions are walkable', () => {
  const maze = createMaze();
  assert.ok(isPacWalkable(MAZE, 13, 23));
  assert.ok(isPacWalkable(MAZE, Math.round(maze.pacStart.x), maze.pacStart.y));
  assert.ok(isGhostWalkable(MAZE, HOUSE_EXIT.x, HOUSE_EXIT.y));
  assert.ok(isPacWalkable(MAZE, HOUSE_EXIT.x, HOUSE_EXIT.y));
  assert.equal(wrapCol(-1), COLS - 1);
  assert.equal(wrapCol(COLS + 2), 2);
  // Tunnel row wraps horizontally on both ends.
  assert.ok(isPacWalkable(MAZE, 0, 14));
  assert.ok(isPacWalkable(MAZE, COLS - 1, 14));
  // Gate tiles are closed for both Pac-Man and normal ghost pathfinding.
  assert.equal(isPacWalkable(MAZE, 13, 12), false);
  assert.equal(isGhostWalkable(MAZE, 13, 12), false);
});

test('ghost definitions fit the constants roster', () => {
  assert.equal(GHOST_ORDER.length, 4);
  for (const id of GHOST_ORDER) {
    const def = GHOST_DEFS[id];
    assert.ok(def && def.id === id);
    const homeCell = { x: Math.floor(def.home.x), y: def.home.y };
    assert.ok(isGhostWalkable(MAZE, homeCell.x, homeCell.y), `home of ${id} walkable`);
  }
});

test('traceWallLoops returns closed loops that cover every wall edge', () => {
  const loops = traceWallLoops(MAZE);
  assert.equal(loops.length, 22);
  let totalVertices = 0;
  for (const loop of loops) {
    assert.ok(Array.isArray(loop));
    assert.ok(loop.length >= 4);
    for (const v of loop) {
      assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y));
      assert.ok(v.x >= 0 && v.x <= COLS && v.y >= 0 && v.y <= ROWS);
    }
    // Consecutive vertices are always axis-aligned neighbours.
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i];
      const b = loop[(i + 1) % loop.length];
      const dist = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
      assert.equal(dist, 1, 'loop edges must be unit grid steps');
    }
    totalVertices += loop.length;
  }
  // Every boundary edge of a wall tile is used exactly once.
  let expectedEdges = 0;
  const isWall = (c, r) => r >= 0 && r < ROWS && c >= 0 && c < COLS && MAZE[r][c] === '#';
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!isWall(c, r)) continue;
      if (!isWall(c, r - 1)) expectedEdges++;
      if (!isWall(c + 1, r)) expectedEdges++;
      if (!isWall(c, r + 1)) expectedEdges++;
      if (!isWall(c - 1, r)) expectedEdges++;
    }
  }
  assert.equal(totalVertices, expectedEdges);
});

test('biomes rotate every six waves and taglines exist', () => {
  assert.equal(BIOMES.length, 6);
  assert.equal(getBiome(1).id, 'harbor');
  assert.equal(getBiome(2).id, 'sunset');
  assert.equal(getBiome(3).id, 'toxic');
  assert.equal(getBiome(4).id, 'void');
  assert.equal(getBiome(5).id, 'cathedral');
  assert.equal(getBiome(6).id, 'reactor');
  assert.equal(getBiome(7).id, 'harbor');
  assert.equal(getBiome(0).id, 'harbor');
  assert.equal(getBiome(9).id, 'toxic');
  assert.equal(getBiome(10).id, 'void');
  assert.equal(getBiome(11).id, 'cathedral');
  assert.equal(getBiome(12).id, 'reactor');
  assert.equal(new Set(BIOMES.map((b) => b.id)).size, 6);
  for (const biome of BIOMES) {
    assert.ok(biome.name && biome.tagline && biome.accent && biome.accentRgb && biome.wallCore);
  }
  assert.equal(BIOMES.find((b) => b.id === 'cathedral').hazards, true);
  assert.equal(BIOMES.find((b) => b.id === 'reactor').hazards, true);

  assert.equal(getCycle(1), 1);
  assert.equal(getCycle(4), 1);
  assert.equal(getCycle(6), 1);
  assert.equal(getCycle(7), 2);
  assert.equal(getCycle(9), 2);
  assert.equal(getCycle(12), 2);
  assert.equal(getCycle(13), 3);
});

test('fruit tiers match scoring table and carry distinct gems', () => {
  assert.equal(FRUIT_TIERS.length, FRUIT_VALUES.length);
  assert.equal(FRUIT_TIERS.length, 8);
  assert.equal(getFruitTier(1), FRUIT_TIERS[0]);
  assert.equal(getFruitTier(8), FRUIT_TIERS[7]);
  assert.equal(getFruitTier(50), FRUIT_TIERS[7]);
  assert.equal(new Set(FRUIT_TIERS.map((t) => t.name)).size, 8);
  for (const tier of FRUIT_TIERS) {
    assert.match(tier.color, /^#[0-9a-f]{6}$/i);
    assert.match(tier.color2, /^#[0-9a-f]{6}$/i);
    assert.ok(tier.name.length > 3);
  }
});
