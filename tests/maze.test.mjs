import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAZE,
  MAZE_ARCHETYPES,
  pickMazeArchetype,
  scoreProceduralMaze,
  createMaze,
  createMazeForLevel,
  createProceduralMaze,
  validateMaze,
  validateProceduralMaze,
  PROCEDURAL_PELLET_RANGES,
  PROCEDURAL_STARTER_PELLET_RANGE,
  isPacWalkable,
  isGhostWalkable,
  wrapCol,
  HOUSE_EXIT,
} from '../src/maze.js';
import { generateHazards } from '../src/hazards.js';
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

// ---------------------------------------------------------------------------
// v1.3 procedural seeded board generation
// ---------------------------------------------------------------------------
test('procedural mazes: valid, deterministic, varied and monotonic across rings', () => {
  const levels = [1, 9, 17];
  const seeds = ['NEON2026', 'ALPHA', 'BRAVO', 'CHARLIE', 'DELTA', 'ECHO', 'FOXTROT', 'GOLF', 'HOTEL', 'INDIA', 'JULIET', 'KILO'];
  let prevMaxPellets = 0;
  for (const level of levels) {
    const signatures = new Set();
    let minPellets = Infinity;
    let maxPellets = 0;
    for (const seed of seeds) {
      const maze = createProceduralMaze(level, seed);
      const rows = maze.rows;
      assert.deepEqual(validateMaze(rows), [], `${seed} lvl ${level} valid`);
      assert.equal(rows.length, maze.rowCount);
      assert.equal(maze.cols, maze.rowCount - 3, 'boards keep the classic height - 3 aspect');
      const power = maze.pellets.filter((p) => p.type === 'power');
      assert.equal(power.length, 4, `${seed} lvl ${level} has four power pellets`);
      minPellets = Math.min(minPellets, maze.totalPellets);
      maxPellets = Math.max(maxPellets, maze.totalPellets);
      assert.ok(isPacWalkable(rows, Math.floor(maze.pacStart.x), maze.pacStart.y));
      assert.ok(isGhostWalkable(rows, HOUSE_EXIT.x + maze.rings * 3, HOUSE_EXIT.y + maze.rings * 3));
      assert.ok(maze.fruitSpot && isPacWalkable(rows, Math.floor(maze.fruitSpot.x), maze.fruitSpot.y));
      signatures.add(rows.join('|'));
      // mirror symmetry of walls
      for (let r = 0; r < rows.length; r++) {
        for (let c = 0; c < maze.cols; c++) {
          assert.equal(rows[r][c] === '#', rows[r][maze.cols - 1 - c] === '#', `symmetry r${r} c${c}`);
        }
      }
    }
    assert.equal(signatures.size, seeds.length, 'every seed produces a distinct layout');
    assert.ok(minPellets > prevMaxPellets, `ring ${level} pellets exceed smaller boards`);
    prevMaxPellets = maxPellets;
  }
  // Same (seed, level) is stable; same seed on a different wave rolls a new board.
  const a = createProceduralMaze(1, 'NEON2026');
  const b = createProceduralMaze(1, 'NEON2026');
  const c = createProceduralMaze(2, 'NEON2026');
  assert.deepEqual(a.rows, b.rows);
  assert.notDeepEqual(a.rows, c.rows);
  assert.equal(a.rings, 0);
  assert.equal(createProceduralMaze(9, 'NEON2026').rings, 1);
  assert.equal(createProceduralMaze(17, 'NEON2026').rings, 2);
});

test('createMazeForLevel keeps the legacy static board unseeded and uses procedure when seeded', () => {
  const legacy = createMazeForLevel(1);
  assert.deepEqual(legacy.rows, MAZE);
  assert.equal(legacy.totalPellets, 244);
  const seeded = createMazeForLevel(1, 'NEON2026');
  assert.deepEqual(seeded.rows, createProceduralMaze(1, 'NEON2026').rows);
  assert.notDeepEqual(seeded.rows, MAZE);
  assert.equal(createMazeForLevel(9).rows.length, 37);
});

test('procedural mazes obey the strict rules: 1-wide corridors, one wrap tunnel, pellet budget', () => {
  const levels = [1, 9, 17, 25];
  const seeds = ['97D80W', 'NEON2026', 'ALPHA', 'BRAVO', 'CHARLIE', 'DELTA', 'ECHO', 'FOXTROT'];
  for (const level of levels) {
    for (const seed of seeds) {
      const maze = createProceduralMaze(level, seed);
      const rows = maze.rows;
      const { cols, rowCount } = maze;
      assert.deepEqual(validateProceduralMaze(rows), [], `${seed} lvl ${level} strict-valid`);
      // Pellet budget for this board size (grows with rings).
      const range = PROCEDURAL_PELLET_RANGES[maze.rings];
      assert.ok(maze.totalPellets >= range.min && maze.totalPellets <= range.max,
        `${seed} lvl ${level}: pellets ${maze.totalPellets} within ${range.min}-${range.max}`);
      assert.equal(maze.pellets.filter((p) => p.type === 'power').length, 4);
      // Exactly one wrap tunnel pair on the tunnel row; borders solid elsewhere.
      const tr = maze.tunnelRow;
      assert.ok(isPacWalkable(rows, 0, tr) && isPacWalkable(rows, cols - 1, tr), 'tunnel pair open');
      assert.ok(isPacWalkable(rows, 1, tr) && isPacWalkable(rows, cols - 2, tr), 'tunnel neighbours open');
      for (let c = 0; c < cols; c++) {
        assert.equal(rows[0][c], '#', `top border at ${c}`);
        assert.equal(rows[rowCount - 1][c], '#', `bottom border at ${c}`);
      }
      for (let r = 0; r < rowCount; r++) {
        if (r === tr) continue;
        assert.equal(rows[r][0], '#', `left border at row ${r}`);
        assert.equal(rows[r][cols - 1], '#', `right border at row ${r}`);
      }
      // No 2x2 all-walkable block outside the ghost-house interior.
      const dx = maze.dx;
      const dy = maze.dy;
      const inInterior = (c, r) => c >= 11 + dx && c <= 16 + dx && r >= 13 + dy && r <= 15 + dy;
      for (let r = 0; r < rowCount - 1; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const block = [
            [c, r],
            [c + 1, r],
            [c, r + 1],
            [c + 1, r + 1],
          ];
          if (block.every(([cc, rr]) => inInterior(cc, rr))) continue;
          const allOpen = block.every(([cc, rr]) => isPacWalkable(rows, cc, rr));
          assert.equal(allOpen, false, `${seed} lvl ${level}: 2x2 open block at (${c},${r})`);
        }
      }
    }
  }
  // Budgets are disjoint and grow with board size.
  for (let i = 1; i < PROCEDURAL_PELLET_RANGES.length; i++) {
    assert.ok(PROCEDURAL_PELLET_RANGES[i].min > PROCEDURAL_PELLET_RANGES[i - 1].max,
      `range ${i} starts above previous max`);
  }
});

test('validateProceduralMaze rejects widened corridors, closed tunnels and broken budgets', () => {
  const maze = createProceduralMaze(1, '97D80W');
  const rows = maze.rows.map((r) => r.split(''));

  // Widen a corridor: fill the one wall cell of a 3-open 2x2 block.
  let widened = false;
  outer: for (let r = 0; r < rows.length - 1; r++) {
    for (let c = 0; c < rows[0].length - 1; c++) {
      const cells = [
        [c, r],
        [c + 1, r],
        [c, r + 1],
        [c + 1, r + 1],
      ];
      const open = cells.filter(([cc, rr]) => isPacWalkable(maze.rows, cc, rr));
      const wall = cells.filter(([cc, rr]) => maze.rows[rr][cc] === '#');
      if (open.length === 3 && wall.length === 1) {
        const [wc, wr] = wall[0];
        // Keep the widened block outside the ghost-house interior.
        if (wc >= 11 && wc <= 16 && wr >= 13 && wr <= 15) continue;
        rows[wr][wc] = '.';
        widened = true;
        break outer;
      }
    }
  }
  assert.ok(widened, 'found a 3-open block to widen');
  const widenedRows = rows.map((r) => r.join(''));
  const widenIssues = validateProceduralMaze(widenedRows);
  assert.ok(widenIssues.some((i) => i.includes('wider than one tile')), `width issue reported: ${widenIssues}`);

  // Close the tunnel pair.
  const closed = maze.rows.slice();
  const tr = maze.tunnelRow;
  closed[tr] = '#' + closed[tr].slice(1);
  assert.ok(validateProceduralMaze(closed).some((i) => i.includes('Tunnel')), 'closed tunnel reported');

  // Blow the pellet budget by blanking most dots.
  const sparse = maze.rows.map((r) => r.replace(/\./g, ' '));
  assert.ok(validateProceduralMaze(sparse).some((i) => i.includes('Pellet count')), 'budget issue reported');
});

test('procedural mazes expose 5 deterministic archetypes and high arcade quality', () => {
  const archIds = Object.keys(MAZE_ARCHETYPES);
  assert.deepEqual(archIds.sort(), ['cathedral', 'classic', 'crossroads', 'loops', 'reactor']);

  // Archetype selection is deterministic and covers all 5 archetypes across seeds/waves.
  const seenArch = new Set();
  for (let lv = 1; lv <= 12; lv++) {
    for (const seed of ['ALPHA', 'BRAVO', 'CHARLIE', 'DELTA', 'ECHO', 'FOXTROT', 'GOLF', 'HOTEL']) {
      const a = pickMazeArchetype(lv, seed);
      const b = pickMazeArchetype(lv, seed);
      assert.equal(a, b, 'pickMazeArchetype is deterministic');
      assert.ok(MAZE_ARCHETYPES[a], `valid archetype ${a}`);
      seenArch.add(a);
    }
  }
  assert.equal(seenArch.size, 5, 'all 5 archetypes appear across waves/seeds');

  // Verify quality invariants on 28x31 boards across 12 seeds.
  const seeds = ['ALPHA', 'BRAVO', 'CHARLIE', 'DELTA', 'ECHO', 'FOXTROT', 'GOLF', 'HOTEL', 'INDIA', 'JULIET', 'KILO', 'LIMA'];
  for (const seed of seeds) {
    const maze = createProceduralMaze(1, seed);
    assert.ok(MAZE_ARCHETYPES[maze.archetype], 'maze carries valid archetype');
    assert.equal(typeof scoreProceduralMaze(maze.rows, { archetype: maze.archetype }), 'number');
    assert.deepEqual(validateProceduralMaze(maze.rows), [], `${seed} strict-valid`);

    const rows = maze.rows;
    const H = rows.length;
    const W = rows[0].length;
    const walk = (c, r) => r >= 0 && r < H && rows[r][wrapCol(c, W)] !== '#' && rows[r][wrapCol(c, W)] !== '-';
    const inInterior = (c, r) => c >= 11 && c <= 16 && r >= 13 && r <= 15;
    const inMargin = (c, r) => c >= 8 && c <= 19 && r >= 10 && r <= 18;

    let deadEnds = 0;
    let strayPillars = 0;
    let corners = 0;
    for (let r = 1; r < H - 1; r++) {
      for (let c = 1; c < W - 1; c++) {
        if (walk(c, r) && !inInterior(c, r)) {
          const l = walk(c - 1, r);
          const ri = walk(c + 1, r);
          const u = walk(c, r - 1);
          const d = walk(c, r + 1);
          const deg = (l ? 1 : 0) + (ri ? 1 : 0) + (u ? 1 : 0) + (d ? 1 : 0);
          if (deg <= 1) deadEnds++;
          else if (deg === 2 && !((l && ri) || (u && d))) corners++;
        } else if (rows[r][c] === '#' && !inMargin(c, r)) {
          if (walk(c - 1, r) && walk(c + 1, r) && walk(c, r - 1) && walk(c, r + 1)) strayPillars++;
        }
      }
    }
    assert.equal(deadEnds, 0, `${seed} L1 has zero dead ends`);
    assert.equal(strayPillars, 0, `${seed} L1 has zero stray 1x1 pillars`);
    assert.ok(corners >= 10, `${seed} L1 has dynamic corner rhythm (${corners})`);

    // Count thin 1-tile strips and non-rectangular (L/T/U/Z) polyomino islands.
    const vis = new Uint8Array(H * W);
    const bq = [];
    for (let r = 0; r < H; r++) {
      for (let c = 0; c < W; c++) {
        if ((r === 0 || r === H - 1 || c === 0 || c === W - 1) && rows[r][c] === '#') {
          vis[r * W + c] = 1;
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
        if (nc >= 0 && nc < W && nr >= 0 && nr < H && !vis[nr * W + nc] && rows[nr][nc] === '#') {
          vis[nr * W + nc] = 1;
          bq.push(nc, nr);
        }
      }
    }
    let thinStrips = 0;
    let polyIslands = 0;
    for (let r = 1; r < H - 1; r++) {
      for (let c = 1; c < W - 1; c++) {
        if (rows[r][c] !== '#' || vis[r * W + c]) continue;
        const q = [c, r];
        vis[r * W + c] = 1;
        let minC = c;
        let maxC = c;
        let minR = r;
        let maxR = r;
        let count = 0;
        let house = false;
        for (let i = 0; i < q.length; i += 2) {
          const cc = q[i];
          const rr = q[i + 1];
          count++;
          if (cc < minC) minC = cc;
          if (cc > maxC) maxC = cc;
          if (rr < minR) minR = rr;
          if (rr > maxR) maxR = rr;
          if (cc >= 9 && cc <= 18 && rr >= 11 && rr <= 17) house = true;
          for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nc = cc + dc;
            const nr = rr + dr;
            if (nc >= 0 && nc < W && nr >= 0 && nr < H && !vis[nr * W + nc] && rows[nr][nc] === '#') {
              vis[nr * W + nc] = 1;
              q.push(nc, nr);
            }
          }
        }
        if (house) continue;
        const w = maxC - minC + 1;
        const h = maxR - minR + 1;
        if (w === 1 || h === 1) thinStrips++;
        else if (count / (w * h) < 0.9) polyIslands++;
      }
    }
    assert.equal(thinStrips, 0, `${seed} L1 has zero thin 1-tile strips`);
    assert.ok(polyIslands >= 2, `${seed} L1 has polyomino L/T/U/Z islands (${polyIslands})`);
  }
});

test('topology-aware generateHazards avoids dead-end stubs and tunnel mouths', () => {
  const maze = createProceduralMaze(5, 'NEON2026');
  const hz = generateHazards(maze, 9); // lasers + belts
  const rows = maze.rows;
  const H = rows.length;
  const W = rows[0].length;
  const walk = (c, r) => r >= 0 && r < H && rows[r][wrapCol(c, W)] !== '#' && rows[r][wrapCol(c, W)] !== '-';
  const deg = (c, r) =>
    (walk(c - 1, r) ? 1 : 0) +
    (walk(c + 1, r) ? 1 : 0) +
    (walk(c, r - 1) ? 1 : 0) +
    (walk(c, r + 1) ? 1 : 0);

  const allCells = [
    ...hz.belts.flatMap((b) => b.cells),
    ...hz.lasers.flatMap((l) => l.cells),
  ];
  assert.ok(allCells.length > 0, 'hazards generated');
  for (const cell of allCells) {
    assert.ok(deg(cell.c, cell.r) >= 2, `hazard at (${cell.c},${cell.r}) not on dead-end stub`);
    const nearMouth = cell.r === maze.tunnelRow && (cell.c <= 4 || cell.c >= W - 5);
    assert.equal(nearMouth, false, `hazard at (${cell.c},${cell.r}) not on tunnel mouth`);
  }
});

test('starter 24x25 arena: 50 seeds valid, 0 dead ends, 0 pillars/thin strips, 155-215 pellets', () => {
  const seeds = Array.from({ length: 50 }, (_, i) => `STARTER_${i}`);
  for (const seed of seeds) {
    const maze = createProceduralMaze(1, seed, { starter: true });
    assert.equal(maze.cols, 24, `${seed} cols=24`);
    assert.equal(maze.rowCount, 25, `${seed} rows=25`);
    assert.equal(maze.starter, true, `${seed} flagged starter`);
    assert.ok(
      maze.totalPellets >= PROCEDURAL_STARTER_PELLET_RANGE.min &&
        maze.totalPellets <= PROCEDURAL_STARTER_PELLET_RANGE.max,
      `${seed} pellets ${maze.totalPellets} within ${PROCEDURAL_STARTER_PELLET_RANGE.min}-${PROCEDURAL_STARTER_PELLET_RANGE.max}`
    );
    assert.deepEqual(validateProceduralMaze(maze.rows), [], `${seed} strict-valid`);

    const rows = maze.rows;
    const H = rows.length;
    const W = rows[0].length;
    const walk = (c, r) => r >= 0 && r < H && rows[r][wrapCol(c, W)] !== '#' && rows[r][wrapCol(c, W)] !== '-';
    const inInterior = (c, r) => c >= 9 && c <= 14 && r >= 10 && r <= 12;
    const inMargin = (c, r) => c >= 6 && c <= 17 && r >= 7 && r <= 15;
    let deadEnds = 0;
    let strayPillars = 0;
    for (let r = 1; r < H - 1; r++) {
      for (let c = 1; c < W - 1; c++) {
        if (walk(c, r) && !inInterior(c, r)) {
          const deg =
            (walk(c - 1, r) ? 1 : 0) +
            (walk(c + 1, r) ? 1 : 0) +
            (walk(c, r - 1) ? 1 : 0) +
            (walk(c, r + 1) ? 1 : 0);
          if (deg <= 1) deadEnds++;
        } else if (rows[r][c] === '#' && !inMargin(c, r)) {
          if (walk(c - 1, r) && walk(c + 1, r) && walk(c, r - 1) && walk(c, r + 1)) strayPillars++;
        }
      }
    }
    assert.equal(deadEnds, 0, `${seed} starter has 0 dead ends`);
    assert.equal(strayPillars, 0, `${seed} starter has 0 stray 1x1 pillars`);
  }

  // Deterministic for same (level, seed, starter).
  const a = createProceduralMaze(1, 'NEON2026', { starter: true });
  const b = createProceduralMaze(1, 'NEON2026', { starter: true });
  assert.deepEqual(a.rows, b.rows);
});
