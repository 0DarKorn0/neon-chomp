// Pure geometric helper: extracts closed boundary loops around all wall
// tiles. Used by the renderer to draw smooth, rounded neon wall outlines.
const RIGHT = { dx: 1, dy: 0 };
const DOWN = { dx: 0, dy: 1 };
const LEFT_D = { dx: -1, dy: 0 };
const UP_D = { dx: 0, dy: -1 };

const edgeKey = (e) => `${e.x},${e.y},${e.dx},${e.dy}`;

function collectEdges(rows) {
  const H = rows.length;
  const W = rows[0].length;
  const isWall = (c, r) => r >= 0 && r < H && c >= 0 && c < W && rows[r][c] === '#';
  const edges = [];
  const push = (x, y, d) => edges.push({ x, y, dx: d.dx, dy: d.dy });

  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      if (!isWall(c, r)) continue;
      if (!isWall(c, r - 1)) push(c, r, RIGHT);
      if (!isWall(c + 1, r)) push(c + 1, r, DOWN);
      if (!isWall(c, r + 1)) push(c + 1, r + 1, LEFT_D);
      if (!isWall(c - 1, r)) push(c, r + 1, UP_D);
    }
  }
  return edges;
}

function turnPriority(inDx, inDy, dx, dy) {
  // In screen coordinates (y down), clockwise turns are (x,y)->(-y,x).
  if (dx === inDx && dy === inDy) return 0; // straight
  if (dx === -inDy && dy === inDx) return 1; // right turn
  return 2; // left turn
}

function chooseNextEdge(candidates, incoming) {
  let best = candidates[0];
  let bestScore = Infinity;
  for (const candidate of candidates) {
    const score = turnPriority(incoming.dx, incoming.dy, candidate.dx, candidate.dy);
    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return best;
}

/**
 * Trace the walls' boundaries. Returns an array of loops; each loop is an
 * array of grid vertices ({x,y} on the cols x rows lattice) in traversal order.
 * Works for any rectangular board size.
 */
export function traceWallLoops(rows) {
  const edges = collectEdges(rows);
  const outgoing = new Map();
  for (const edge of edges) {
    const key = `${edge.x},${edge.y}`;
    if (!outgoing.has(key)) outgoing.set(key, []);
    outgoing.get(key).push(edge);
  }

  const visited = new Set();
  const loops = [];

  for (const start of edges) {
    if (visited.has(edgeKey(start))) continue;
    const loop = [];
    let edge = start;
    let guard = 0;
    while (edge && !visited.has(edgeKey(edge)) && guard++ < 200000) {
      visited.add(edgeKey(edge));
      loop.push({ x: edge.x, y: edge.y });
      const nx = edge.x + edge.dx;
      const ny = edge.y + edge.dy;
      const options = (outgoing.get(`${nx},${ny}`) || []).filter((e) => !visited.has(edgeKey(e)));
      if (options.length === 0) break;
      edge = options.length === 1 ? options[0] : chooseNextEdge(options, edge);
    }
    if (loop.length >= 4) loops.push(loop);
  }

  return loops;
}
