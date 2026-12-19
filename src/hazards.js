// Board hazards for the Crystal Cathedral era: conveyor belts, ice patches,
// linked portals and one-way doors. Placement is deterministic per wave and
// never uses the engine's gameplay RNG stream. Pure module.
import { mulberry32 } from './modes.js';

export const HAZARD_TYPES = Object.freeze({
  belt: { id: 'belt', name: 'Taśma', icon: 'i-right', color: '#ffb347', desc: 'Taśma przesuwa Cię w swoim kierunku.' },
  ice: { id: 'ice', name: 'Lód', icon: 'i-snow', color: '#9ff7ff', desc: 'Na lodzie skręcasz dopiero po minięciu kratki.' },
  portal: { id: 'portal', name: 'Portal', icon: 'i-orbit', color: '#c79bff', desc: 'Para portali teleportuje na drugi koniec.' },
  door: { id: 'door', name: 'Drzwi', icon: 'i-right', color: '#8dffdc', desc: 'Przejście tylko w kierunku strzałki.' },
  laser: { id: 'laser', name: 'Laser', icon: 'i-bolt', color: '#ff4f6d', desc: 'Pulsujące wiązki blokują wejście na kratkę, gdy świecą.' },
});

export const HAZARD_START_LEVEL = 5;
export const BELT_SPEED = 2.4;
export const LASER_PERIOD = 3.6;
export const LASER_ON = 2.0;

/** Deterministic laser gate state: on for the first 2.0 s of every 3.6 s cycle. */
export function isLaserActive(laser, time) {
  if (!laser) return false;
  const period = LASER_PERIOD;
  const raw = (Number(time) || 0) + (Number(laser.phase) || 0);
  const t = ((raw % period) + period) % period;
  return t < LASER_ON;
}

/** Hazard types active on a wave. Waves 1-4 are clean; from wave 9 two types overlap. */
export function hazardTypesForLevel(level) {
  const lv = Math.max(1, Math.floor(Number(level) || 1));
  if (lv < HAZARD_START_LEVEL) return [];
  const order = ['belt', 'ice', 'portal', 'door', 'laser'];
  const k = (lv - HAZARD_START_LEVEL) % order.length;
  const types = [order[k]];
  if (lv >= 9) {
    const second = order[(k + 1) % order.length];
    if (!types.includes(second)) types.push(second);
  }
  return types;
}

function hasDir(rows, c, r, dc, dr) {
  const cols = rows[0].length;
  const rr = r + dr;
  if (rr < 0 || rr >= rows.length) return false;
  const cc = ((c + dc) % cols + cols) % cols;
  const ch = rows[rr][cc];
  return ch !== '#' && ch !== '-' && ch !== ' ';
}

function isOpen(rows, c, r) {
  if (r < 0 || r >= rows.length) return false;
  const cols = rows[0].length;
  const ch = rows[r][((c % cols) + cols) % cols];
  return ch !== '#' && ch !== '-' && ch !== ' ';
}

/** BFS reachability from Pac-Man's start; one-way doors block forbidden entries. */
function doorsKeepBoardConnected(maze, doors) {
  const rows = maze.rows;
  const cols = maze.cols;
  const rowCount = maze.rowCount;
  const doorMap = new Map(doors.map((d) => [`${d.c},${d.r}`, d]));
  const start = { c: Math.floor(maze.pacStart.x), r: Math.round(maze.pacStart.y) };
  const seen = new Set([`${start.c},${start.r}`]);
  const queue = [start];
  const dirs = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
  ];
  while (queue.length) {
    const cur = queue.shift();
    for (const d of dirs) {
      let nc = cur.c + d.x;
      const nr = cur.r + d.y;
      if (nr < 0 || nr >= rowCount) continue;
      nc = ((nc % cols) + cols) % cols;
      if (!isOpen(rows, nc, nr)) continue;
      // Moving from cur to (nc,nr) uses direction d. A one-way door at cur
      // forces leaving along its arrow; a door at the target only accepts its arrow.
      const fromDoor = doorMap.get(`${cur.c},${cur.r}`);
      if (fromDoor && (fromDoor.dir.x !== d.x || fromDoor.dir.y !== d.y)) continue;
      const targetDoor = doorMap.get(`${nc},${nr}`);
      if (targetDoor && (targetDoor.dir.x !== d.x || targetDoor.dir.y !== d.y)) continue;
      const key = `${nc},${nr}`;
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ c: nc, r: nr });
    }
  }
  for (let r = 0; r < rowCount; r++) {
    for (let c = 0; c < cols; c++) {
      const ch = rows[r][c];
      if ((ch === '.' || ch === 'o') && !seen.has(`${c},${r}`)) return false;
    }
  }
  return true;
}

/** Generate hazards for a wave: deterministic, never on top of start/house/crystal. */
export function generateHazards(maze, level) {
  const types = hazardTypesForLevel(level);
  const result = { level, types, belts: [], ices: [], portals: [], doors: [], lasers: [] };
  if (!types.length) return result;

  const lv = Math.max(1, Math.floor(level));
  const rng = mulberry32((lv * 2654435761 + 97) >>> 0);
  const rows = maze.rows;
  const cols = maze.cols;
  const rowCount = maze.rowCount;
  const px = Math.floor(maze.pacStart.x);
  const py = Math.round(maze.pacStart.y);
  const hx = Math.round(maze.houseExit.x);
  const hy = Math.round(maze.houseExit.y);
  const used = new Set();

  const farFrom = (c, r, x, y, dist) => Math.abs(c - x) + Math.abs(r - y) >= dist;
  const nearTunnelMouth = (c, r) => r === maze.tunnelRow && (c <= 4 || c >= cols - 5);
  const cellTopology = (c, r) => {
    const l = hasDir(rows, c, r, -1, 0);
    const ri = hasDir(rows, c, r, 1, 0);
    const u = hasDir(rows, c, r, 0, -1);
    const d = hasDir(rows, c, r, 0, 1);
    const deg = (l ? 1 : 0) + (ri ? 1 : 0) + (u ? 1 : 0) + (d ? 1 : 0);
    const straight = deg === 2 && ((l && ri) || (u && d));
    const corner = deg === 2 && !straight;
    return { deg, straight, corner, horizontal: l && ri, vertical: u && d };
  };
  const candidates = [];
  for (const p of maze.pellets) {
    if (p.type !== 'dot') continue;
    const c = p.c;
    const r = p.r;
    if (!farFrom(c, r, px, py, 5)) continue;
    if (!farFrom(c, r, hx, hy, 4)) continue;
    if (!farFrom(c, r, Math.round(maze.fruitSpot.x), Math.round(maze.fruitSpot.y), 3)) continue;
    if (nearTunnelMouth(c, r)) continue;
    const topo = cellTopology(c, r);
    // Avoid dead-end stubs for all hazards.
    if (topo.deg <= 1) continue;
    candidates.push({ c, r, ...topo });
  }
  // Deterministic shuffle.
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = candidates[i];
    candidates[i] = candidates[j];
    candidates[j] = tmp;
  }
  const key = (c, r) => `${c},${r}`;
  const free = (c, r) => !used.has(key(c, r)) && isOpen(rows, c, r);

  const take = (predicate = null) => {
    if (predicate) {
      for (let i = 0; i < candidates.length; i++) {
        const pick = candidates[i];
        if (pick && free(pick.c, pick.r) && predicate(pick)) {
          candidates.splice(i, 1);
          return pick;
        }
      }
    }
    for (let tries = 0; tries < candidates.length; tries++) {
      const pick = candidates.splice(0, 1)[0];
      if (pick && free(pick.c, pick.r)) return pick;
    }
    return null;
  };

  for (const type of types) {
    if (type === 'belt') {
      for (let n = 0; n < 2; n++) {
        // Belts read and play best on straight deg-2 corridor runs.
        const start = take((cand) => cand.straight);
        if (!start) break;
        const horizontal = hasDir(rows, start.c, start.r, 1, 0) && hasDir(rows, start.c, start.r, -1, 0);
        const vertical = hasDir(rows, start.c, start.r, 0, 1) && hasDir(rows, start.c, start.r, 0, -1);
        let dir;
        let cells = [{ c: start.c, r: start.r }];
        if (horizontal || !vertical) {
          dir = n % 2 === 0 ? { x: 1, y: 0 } : { x: -1, y: 0 };
          if (!hasDir(rows, start.c, start.r, dir.x, 0)) dir = { x: -dir.x, y: 0 };
          for (let step = 1; step <= 2; step++) {
            const c = start.c + dir.x * step;
            if (
              !hasDir(rows, start.c + dir.x * (step - 1), start.r, dir.x, 0) ||
              !free(c, start.r) ||
              nearTunnelMouth(c, start.r)
            ) break;
            cells.push({ c, r: start.r });
          }
        } else {
          dir = n % 2 === 0 ? { x: 0, y: 1 } : { x: 0, y: -1 };
          if (!hasDir(rows, start.c, start.r, 0, dir.y)) dir = { x: 0, y: -dir.y };
          for (let step = 1; step <= 2; step++) {
            const r = start.r + dir.y * step;
            if (!hasDir(rows, start.c, start.r + dir.y * (step - 1), 0, dir.y) || !free(start.c, r)) break;
            cells.push({ c: start.c, r });
          }
        }
        for (const cell of cells) used.add(key(cell.c, cell.r));
        result.belts.push({ id: `belt${n}`, cells, dir });
      }
    } else if (type === 'ice') {
      for (let n = 0; n < 3; n++) {
        // Ice is most fun/tactical at corners and junctions where turning matters.
        const start = take((cand) => cand.corner || cand.deg >= 3);
        if (!start) break;
        const cells = [{ c: start.c, r: start.r }];
        used.add(key(start.c, start.r));
        for (const d of [
          { x: 1, y: 0 },
          { x: 0, y: 1 },
          { x: -1, y: 0 },
        ]) {
          const nc = start.c + d.x;
          const nr = start.r + d.y;
          if (isOpen(rows, nc, nr) && free(nc, nr) && rows[nr][((nc % cols) + cols) % cols] === '.') {
            cells.push({ c: nc, r: nr });
            used.add(key(nc, nr));
            break;
          }
        }
        result.ices.push({ id: `ice${n}`, cells });
      }
    } else if (type === 'portal') {
      // Portals feel rewarding when anchored at junctions or corners.
      const a = take((cand) => cand.deg >= 3 || cand.corner);
      if (!a) break;
      used.add(key(a.c, a.r));
      let b = null;
      for (let tries = 0; tries < 12; tries++) {
        const cand = take((c) => c.deg >= 3 || c.corner);
        if (!cand) break;
        const dx = Math.abs(cand.c - a.c);
        const dy = Math.abs(cand.r - a.r);
        if (dx + dy >= 8) {
          b = cand;
          break;
        }
      }
      if (b) {
        used.add(key(b.c, b.r));
        result.portals.push({ id: 'portal0', a, b });
      }
    } else if (type === 'door') {
      for (let n = 0; n < 2; n++) {
        // One-way doors work best on straight corridor segments, never stubs.
        const start = take((cand) => cand.straight);
        if (!start) break;
        const options = [];
        if (hasDir(rows, start.c, start.r, 1, 0)) options.push({ x: 1, y: 0 });
        if (hasDir(rows, start.c, start.r, -1, 0)) options.push({ x: -1, y: 0 });
        if (hasDir(rows, start.c, start.r, 0, 1)) options.push({ x: 0, y: 1 });
        if (hasDir(rows, start.c, start.r, 0, -1)) options.push({ x: 0, y: -1 });
        if (!options.length) continue;
        const dir = options[Math.floor(rng() * options.length) % options.length];
        const door = { id: `door${n}`, c: start.c, r: start.r, dir };
        const trial = [...result.doors, door];
        if (doorsKeepBoardConnected(maze, trial)) {
          result.doors.push(door);
          used.add(key(start.c, start.r));
        }
      }
    } else if (type === 'laser') {
      for (let n = 0; n < 2; n++) {
        // Laser gates belong on straight deg-2 choke points, never stubs/mouths.
        const start = take((cand) => cand.straight);
        if (!start) break;
        const cells = [{ c: start.c, r: start.r }];
        used.add(key(start.c, start.r));
        for (const d of [
          { x: 1, y: 0 },
          { x: 0, y: 1 },
          { x: -1, y: 0 },
          { x: 0, y: -1 },
        ]) {
          const nc = start.c + d.x;
          const nr = start.r + d.y;
          if (
            isOpen(rows, nc, nr) &&
            free(nc, nr) &&
            !nearTunnelMouth(nc, nr) &&
            rows[nr][((nc % cols) + cols) % cols] === '.'
          ) {
            cells.push({ c: nc, r: nr });
            used.add(key(nc, nr));
            break;
          }
        }
        const phase = (lv * 0.37 + n * 1.3) % LASER_PERIOD;
        result.lasers.push({ id: `laser${n}`, cells, phase });
      }
    }
  }
  return result;
}

/** Fast lookup tables used by the engine every frame. */
export function buildHazardField(hazards) {
  const field = {
    level: hazards ? hazards.level : 0,
    types: hazards ? [...hazards.types] : [],
    belts: hazards ? hazards.belts : [],
    ices: hazards ? hazards.ices : [],
    portals: hazards ? hazards.portals : [],
    doors: hazards ? hazards.doors : [],
    lasers: hazards && Array.isArray(hazards.lasers) ? hazards.lasers : [],
    belt: new Map(),
    ice: new Set(),
    portal: new Map(),
    door: new Map(),
    laser: new Map(),
  };
  if (!hazards) return field;
  for (const belt of hazards.belts) {
    for (const cell of belt.cells) field.belt.set(`${cell.c},${cell.r}`, belt.dir);
  }
  for (const patch of hazards.ices) {
    for (const cell of patch.cells) field.ice.add(`${cell.c},${cell.r}`);
  }
  for (const portal of hazards.portals) {
    field.portal.set(`${portal.a.c},${portal.a.r}`, portal.b);
    field.portal.set(`${portal.b.c},${portal.b.r}`, portal.a);
  }
  for (const door of hazards.doors) field.door.set(`${door.c},${door.r}`, door.dir);
  for (const laser of field.lasers) {
    for (const cell of laser.cells || []) field.laser.set(`${cell.c},${cell.r}`, laser);
  }
  return field;
}

/** Short labels for the HUD (e.g. "Taśma • Lód"). */
export function hazardSummary(types) {
  return (types || []).map((t) => HAZARD_TYPES[t]?.name || t).join(' • ');
}
