// Canvas renderer for NEON CHOMP — riso-arcade print look: halftone screens,
// ink-navy rounds, cream key plates, spectra-coloured ghosts and juicy Pac-Man.
//
// Performance notes: everything that is static (background, halftone screens,
// maze walls, pellet print layer, glow sprites) is rendered once into cached
// offscreen canvases and blitted with a single drawImage per frame. Per-frame
// drawing avoids shadowBlur, per-entity gradients and full-screen alpha passes,
// which keeps the game at 60 fps even on integrated GPUs / high-DPR screens.
import {
  VIEW_W,
  VIEW_H,
  FRUIT_DURATION,
  isBossLevel,
  isMiniBossLevel,
  getBossInfo,
} from './constants.js';
import { getFruitTier, FRUIT_TIERS } from './biomes.js';
import { traceWallLoops } from './maze-geometry.js';
import { isLaserActive, LASER_PERIOD, LASER_ON } from './hazards.js';
import { ABILITY_DEFS } from './abilities.js';
import { COSMETIC_PALETTE_COLORS, TRAIL_STYLES, DEFAULT_EQUIPPED } from './cosmetics.js';
import { characterLookFor } from './meta.js';
import { localizedEntry } from './i18n.js';

const TAU = Math.PI * 2;
const DOT_SPRITE_SIZE = 48;
const BASE_TILE = 22;
const MAX_DPR = 1.5;
const GLOW_SPRITE_SIZE = 128;
const PANEL_SPRITE_SIZE = 64;

/** Default geometry mapping for the original 28×31 board (used by tests). */
export function w2s(x, y) {
  return { x: 18 + (x + 0.5) * BASE_TILE, y: 18 + (y + 0.5) * BASE_TILE };
}

function withAlpha(hex, alpha) {
  let h = String(hex || '#ffffff').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const num = parseInt(h, 16);
  if (Number.isNaN(num)) return `rgba(255,255,255,${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

/** Parse '#rgb' / '#rrggbb' / 'rgb()' / 'rgba()' into [r, g, b, alpha]. */
function parseColor(color) {
  if (typeof color !== 'string') return [255, 255, 255, 1];
  const s = color.trim();
  if (s[0] === '#') {
    let h = s.slice(1);
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const num = parseInt(h, 16);
    if (Number.isNaN(num)) return [255, 255, 255, 1];
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255, 1];
  }
  const m = s.match(/^rgba?\(([^)]+)\)$/i);
  if (m) {
    const parts = m[1].split(',').map((v) => Number(v.trim()));
    const a = parts.length > 3 && Number.isFinite(parts[3]) ? Math.max(0, Math.min(1, parts[3])) : 1;
    return [parts[0] | 0, parts[1] | 0, parts[2] | 0, a];
  }
  return [255, 255, 255, 1];
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundedRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

/** Bounded insert for layer caches (evicts the oldest entry first). */
function cacheSetLimited(map, key, value, limit) {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  while (map.size > limit) {
    const oldest = map.keys().next().value;
    map.delete(oldest);
  }
}

// A 10×10 riso halftone tile (two diagonal dots) used for the screen-print
// texture inside walls and at the corners of the playfield.
function makeHalftoneTile(color, alpha = 0.5, radius = 1.35, size = 10) {
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const g = tile.getContext('2d');
  g.fillStyle = withAlpha(color, alpha);
  g.beginPath();
  g.arc(size * 0.25, size * 0.25, radius, 0, TAU);
  g.arc(size * 0.75, size * 0.75, radius, 0, TAU);
  g.fill();
  return tile;
}

function dirAngle(dir) {
  if (dir.x > 0) return 0;
  if (dir.x < 0) return Math.PI;
  if (dir.y > 0) return Math.PI / 2;
  if (dir.y < 0) return -Math.PI / 2;
  return 0;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.dprCap = MAX_DPR;
    this.dpr = 1;
    this.time = 0;
    this.wallLayerCache = new Map();
    this.dotSpriteCache = new Map();
    this.bgLayerCache = new Map();
    this.bgBaseCache = new Map();
    this.staticLayerCache = new Map();
    this.glowSpriteCache = new Map();
    this.orbSpriteCache = new Map();
    this._pacGradCache = new Map();
    this._ghostGradCache = new Map();
    this._doorGradCache = new Map();
    this._fogGradCache = new Map();
    this.pelletLayer = null;
    this.trailAcc = 0;
    this.cosmeticPalette = COSMETIC_PALETTE_COLORS[DEFAULT_EQUIPPED.palette];
    this.trailStyle = TRAIL_STYLES[DEFAULT_EQUIPPED.trail];
    this.colorblindMode = 'off';
    this.stars = [];
    this.motes = [];
    this.cols = 28;
    this.rowCount = 31;
    this.mirrorActive = false;
    this.tile = BASE_TILE;
    this.padX = 18;
    this.padY = 18;
    this.geometryKey = '';
    this.resize();
    this.initBackground();
  }

  setColorblind(mode) {
    this.colorblindMode = ['off', 'deuteranopia', 'protanopia', 'tritanopia'].includes(mode) ? mode : 'off';
  }

  setCosmetics(equipped) {
    const eq = equipped && typeof equipped === 'object' ? equipped : DEFAULT_EQUIPPED;
    this.cosmeticPalette = COSMETIC_PALETTE_COLORS[eq.palette] || COSMETIC_PALETTE_COLORS.default;
    this.trailStyle = TRAIL_STYLES[eq.trail] || TRAIL_STYLES['trail-classic'];
  }

  updateGeometry(maze) {
    if (!maze) return;
    const cols = maze.cols || 28;
    const rowCount = maze.rowCount || maze.rows?.length || 31;
    if (cols === this.cols && rowCount === this.rowCount) return;
    this.cols = cols;
    this.rowCount = rowCount;
    const margin = 18;
    this.tile = Math.min((VIEW_W - margin * 2) / cols, (VIEW_H - margin * 2) / rowCount);
    this.padX = (VIEW_W - cols * this.tile) / 2;
    this.padY = (VIEW_H - rowCount * this.tile) / 2;
    this.geometryKey = `${cols}x${rowCount}`;
  }

  /** Cell coordinates → logical canvas pixels for the current board size. */
  w2s(x, y) {
    return {
      x: this.padX + (x + 0.5) * this.tile,
      y: this.padY + (y + 0.5) * this.tile,
    };
  }

  get scale() {
    return this.tile / BASE_TILE;
  }

  resize() {
    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, this.dprCap));
    this.dpr = dpr;
    this.canvas.width = Math.round(VIEW_W * dpr);
    this.canvas.height = Math.round(VIEW_H * dpr);
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = true;
    this.wallLayerCache.clear();
    this.bgLayerCache.clear();
    this.bgBaseCache.clear();
    this.staticLayerCache.clear();
    this._pacGradCache.clear();
    this._ghostGradCache.clear();
    this._doorGradCache.clear();
    this._fogGradCache.clear();
    this.pelletLayer = null;
  }

  /**
   * Adaptive quality hook: caps the backing-store resolution. Lowering the cap
   * triggers a resize (all device-pixel layers are rebuilt on the next frame).
   */
  setDprCap(cap) {
    const next = Math.max(1, Math.min(MAX_DPR, cap));
    if (Math.abs(next - this.dprCap) < 0.001) return false;
    this.dprCap = next;
    this.resize();
    return true;
  }

  initBackground() {
    const rand = mulberry32(20261217);
    this.stars = Array.from({ length: 72 }, () => ({
      x: rand() * VIEW_W,
      y: rand() * VIEW_H,
      r: 0.45 + rand() * 1.45,
      base: 0.16 + rand() * 0.45,
      tw: 0.6 + rand() * 2.6,
      phase: rand() * TAU,
      drift: 1.5 + rand() * 5.5,
    }));
    this.motes = Array.from({ length: 14 }, () => ({
      x: rand() * VIEW_W,
      y: rand() * VIEW_H,
      r: 12 + rand() * 34,
      speed: 4 + rand() * 9,
      sway: 14 + rand() * 28,
      phase: rand() * TAU,
      alpha: 0.05 + rand() * 0.08,
    }));
  }

  // -------------------------------------------------------------------------
  // Cached glow / orb sprites (cheap replacement for shadowBlur and per-frame
  // radial gradients).
  // -------------------------------------------------------------------------
  getGlowSprite(color) {
    const key = String(color);
    const cached = this.glowSpriteCache.get(key);
    if (cached) return cached;
    const s = GLOW_SPRITE_SIZE;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const g = c.getContext('2d');
    const [r, gr, b, a] = parseColor(color);
    const cx = s / 2;
    const grad = g.createRadialGradient(cx, cx, 0, cx, cx, cx);
    grad.addColorStop(0, `rgba(${r},${gr},${b},${a})`);
    grad.addColorStop(0.38, `rgba(${r},${gr},${b},${(a * 0.6).toFixed(3)})`);
    grad.addColorStop(0.72, `rgba(${r},${gr},${b},${(a * 0.2).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${r},${gr},${b},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    cacheSetLimited(this.glowSpriteCache, key, c, 32);
    return c;
  }

  /** Draw an additive (or source-over) radial glow sprite. */
  drawGlow(ctx, color, x, y, radius, alpha = 1, additive = true) {
    if (radius <= 0 || alpha <= 0) return;
    const sprite = this.getGlowSprite(color);
    ctx.save();
    if (additive) ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  /** Pre-rendered power-pellet core (white hot centre → biome colour rim). */
  getOrbSprite(biome) {
    const cached = this.orbSpriteCache.get(biome.id);
    if (cached) return cached;
    const s = PANEL_SPRITE_SIZE;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const g = c.getContext('2d');
    const cx = s / 2;
    const radius = 22;
    const core = g.createRadialGradient(cx - 6, cx - 6, 0, cx, cx, radius + 2);
    core.addColorStop(0, '#ffffff');
    core.addColorStop(0.45, '#ffffff');
    core.addColorStop(0.72, biome.power);
    core.addColorStop(1, withAlpha(biome.power, 0.2));
    g.fillStyle = core;
    g.beginPath();
    g.arc(cx, cx, radius, 0, TAU);
    g.fill();
    cacheSetLimited(this.orbSpriteCache, biome.id, c, 8);
    return c;
  }

  // -------------------------------------------------------------------------
  // Wall geometry
  // -------------------------------------------------------------------------
  buildWallPath(loops, tile = this.tile, px = this.padX, py = this.padY) {
    const path = new Path2D();
    const R = tile * 0.24;

    for (const loop of loops) {
      const n = loop.length;
      if (n < 3) continue;
      const pts = loop.map((p) => ({ x: px + p.x * tile, y: py + p.y * tile }));
      const data = [];
      for (let i = 0; i < n; i++) {
        const prev = pts[(i - 1 + n) % n];
        const cur = pts[i];
        const next = pts[(i + 1) % n];
        const inDx = Math.sign(cur.x - prev.x);
        const inDy = Math.sign(cur.y - prev.y);
        const outDx = Math.sign(next.x - cur.x);
        const outDy = Math.sign(next.y - cur.y);
        const corner = inDx !== outDx || inDy !== outDy;
        if (corner) {
          data.push({
            cur,
            corner: true,
            a: { x: cur.x - inDx * R, y: cur.y - inDy * R },
            b: { x: cur.x + outDx * R, y: cur.y + outDy * R },
          });
        } else {
          data.push({ cur, corner: false, a: cur, b: cur });
        }
      }

      path.moveTo(data[0].a.x, data[0].a.y);
      for (let i = 0; i < n; i++) {
        const d = data[i];
        if (d.corner) {
          path.quadraticCurveTo(d.cur.x, d.cur.y, d.b.x, d.b.y);
        }
        const nextD = data[(i + 1) % n];
        path.lineTo(nextD.a.x, nextD.a.y);
      }
      path.closePath();
    }
    return path;
  }

  getWallLayer(biome, mazeRows) {
    // The cache key must include the exact maze rows: procedural boards of
    // the same biome and size differ per seed/wave, and reusing a stale wall
    // layer would draw the previous board's walls under the current pellets
    // and actors (everything looks shifted into the walls).
    const layerKey = `${biome.id}:${this.cols}x${this.rowCount}:${this.dpr}`;
    const cached = this.wallLayerCache.get(layerKey);
    if (cached && cached.rows === mazeRows) {
      // Refresh LRU order.
      this.wallLayerCache.delete(layerKey);
      this.wallLayerCache.set(layerKey, cached);
      return cached.canvas;
    }
    const dpr = this.dpr;
    const tile = this.tile;
    const padX = this.padX;
    const padY = this.padY;
    const layer = document.createElement('canvas');
    layer.width = Math.round(VIEW_W * dpr);
    layer.height = Math.round(VIEW_H * dpr);
    const g = layer.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    const loops = traceWallLoops(mazeRows);
    const path = this.buildWallPath(loops, tile, padX, padY);

    // Deep ink fill.
    const fillGrad = g.createLinearGradient(0, padY, 0, VIEW_H - padY);
    fillGrad.addColorStop(0, biome.wallFillTop);
    fillGrad.addColorStop(0.55, biome.wallFillBottom);
    fillGrad.addColorStop(1, '#04060d');
    g.fillStyle = fillGrad;
    g.fill(path, 'evenodd');

    // Riso screen-print texture inside the walls: two interleaved dot screens.
    g.save();
    g.clip(path, 'evenodd');
    g.fillStyle = g.createPattern(makeHalftoneTile(biome.accent, 0.5, 1.35, 10), 'repeat');
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    g.save();
    g.translate(5, 5);
    g.fillStyle = g.createPattern(makeHalftoneTile(biome.accent2, 0.42, 1.25, 10), 'repeat');
    g.fillRect(-5, -5, VIEW_W + 10, VIEW_H + 10);
    g.restore();
    // Soft top sheen for a hint of glass over the print.
    const sheen = g.createLinearGradient(0, padY, 0, padY + this.rowCount * tile * 0.55);
    sheen.addColorStop(0, withAlpha(biome.accent, 0.1));
    sheen.addColorStop(1, withAlpha(biome.accent, 0));
    g.fillStyle = sheen;
    g.fillRect(0, padY, VIEW_W, VIEW_H);
    g.restore();

    // Screen-printed walls: soft bloom, offset colour plates (riso
    // misregistration), an ink keyline and a warm cream key plate on top.
    const lw = Math.max(0.72, tile / BASE_TILE);
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';

    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = biome.accent;
    g.shadowColor = biome.accent;
    g.shadowBlur = 22 * lw;
    g.globalAlpha = 0.22;
    g.lineWidth = 7 * lw;
    g.stroke(path);

    g.globalCompositeOperation = 'source-over';
    g.shadowBlur = 0;

    g.save();
    g.translate(3 * lw, 3 * lw);
    g.strokeStyle = biome.accent2;
    g.globalAlpha = 0.95;
    g.lineWidth = 2.4 * lw;
    g.stroke(path);
    g.restore();

    g.save();
    g.translate(-2.6 * lw, -2.6 * lw);
    g.strokeStyle = biome.accent;
    g.globalAlpha = 0.8;
    g.lineWidth = 1.6 * lw;
    g.stroke(path);
    g.restore();

    g.globalAlpha = 1;
    g.strokeStyle = '#05070f';
    g.lineWidth = 5 * lw;
    g.stroke(path);

    g.strokeStyle = biome.wallCore;
    g.lineWidth = 2.4 * lw;
    g.stroke(path);
    g.restore();

    cacheSetLimited(this.wallLayerCache, layerKey, { rows: mazeRows, canvas: layer }, 4);
    return layer;
  }

  getDotSprite(biome) {
    if (this.dotSpriteCache.has(biome.id)) return this.dotSpriteCache.get(biome.id);
    const s = DOT_SPRITE_SIZE;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const g = c.getContext('2d');
    const cx = s / 2;
    // Printed pellet: ink drop shadow, cream disc, warm core. No soft halo is
    // baked in — the pellet layer is cleared per eaten dot, so a wide glow
    // would get clipped on the neighbouring pellets.
    g.fillStyle = 'rgba(4, 6, 13, 0.85)';
    g.beginPath();
    g.arc(cx + 1.8, cx + 2.1, 6.1, 0, TAU);
    g.fill();
    const disc = g.createRadialGradient(cx - 1.8, cx - 2, 0.5, cx, cx, 6.1);
    disc.addColorStop(0, '#fffdf2');
    disc.addColorStop(0.6, '#ffe8ad');
    disc.addColorStop(1, biome.pellet);
    g.fillStyle = disc;
    g.beginPath();
    g.arc(cx, cx, 5.6, 0, TAU);
    g.fill();
    cacheSetLimited(this.dotSpriteCache, biome.id, c, 8);
    return c;
  }

  // Pre-rendered halftone corner screens behind the maze.
  getBgTexture(biome) {
    if (this.bgLayerCache.has(biome.id)) return this.bgLayerCache.get(biome.id);
    const dpr = this.dpr;
    const layer = document.createElement('canvas');
    layer.width = Math.round(VIEW_W * dpr);
    layer.height = Math.round(VIEW_H * dpr);
    const g = layer.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = g.createPattern(makeHalftoneTile(biome.accent, 0.55, 1.5, 11), 'repeat');
    g.globalAlpha = 0.32;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    g.save();
    g.translate(5.5, 5.5);
    g.fillStyle = g.createPattern(makeHalftoneTile(biome.accent2, 0.55, 1.4, 11), 'repeat');
    g.globalAlpha = 0.24;
    g.fillRect(-6, -6, VIEW_W + 12, VIEW_H + 12);
    g.restore();
    // Fade the screen out toward the middle so corridors stay readable.
    g.globalCompositeOperation = 'destination-out';
    const fade = g.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.14, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.64);
    fade.addColorStop(0, 'rgba(0,0,0,0.94)');
    fade.addColorStop(0.55, 'rgba(0,0,0,0.82)');
    fade.addColorStop(1, 'rgba(0,0,0,0.1)');
    g.fillStyle = fade;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    cacheSetLimited(this.bgLayerCache, biome.id, layer, 4);
    return layer;
  }

  // -------------------------------------------------------------------------
  // Background — one pre-rendered layer per biome + board size, blitted once.
  // -------------------------------------------------------------------------
  getBackgroundLayer(biome) {
    const key = `${biome.id}:${this.cols}x${this.rowCount}:${this.dpr}`;
    if (this.bgBaseCache.has(key)) {
      const cached = this.bgBaseCache.get(key);
      this.bgBaseCache.delete(key);
      this.bgBaseCache.set(key, cached);
      return cached;
    }
    const dpr = this.dpr;
    const layer = document.createElement('canvas');
    layer.width = Math.round(VIEW_W * dpr);
    layer.height = Math.round(VIEW_H * dpr);
    const g = layer.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    const grad = g.createLinearGradient(0, 0, VIEW_W, VIEW_H);
    grad.addColorStop(0, biome.bg[0]);
    grad.addColorStop(0.52, biome.bg[1]);
    grad.addColorStop(1, biome.bg[2]);
    g.fillStyle = grad;
    g.fillRect(0, 0, VIEW_W, VIEW_H);

    // Huge drifting colour orbs, baked at their resting positions.
    this.drawGlow(g, biome.orb1, VIEW_W * 0.22, VIEW_H * 0.18, 320, 1, false);
    this.drawGlow(g, biome.orb2, VIEW_W * 0.82, VIEW_H * 0.3, 300, 1, false);
    this.drawGlow(g, biome.orb3, VIEW_W * 0.46, VIEW_H * 0.86, 330, 1, false);

    // Printed halftone screens fading in from the corners.
    g.drawImage(this.getBgTexture(biome), 0, 0, VIEW_W, VIEW_H);

    // Cutting-mat crop marks instead of a synthwave grid.
    g.save();
    g.strokeStyle = withAlpha(biome.wallCore, 0.15);
    g.lineWidth = 1.1;
    const gs = 46;
    g.beginPath();
    for (let x = gs * 0.5; x < VIEW_W; x += gs) {
      for (let y = gs * 0.5; y < VIEW_H; y += gs) {
        const px = Math.round(x) + 0.5;
        const py = Math.round(y) + 0.5;
        g.moveTo(px - 4, py);
        g.lineTo(px + 4, py);
        g.moveTo(px, py - 4);
        g.lineTo(px, py + 4);
      }
    }
    g.stroke();
    g.restore();

    // Stars (baked star field; no per-frame twinkle pass).
    g.save();
    g.fillStyle = biome.wallCore;
    for (const star of this.stars) {
      const alpha = clamp01(star.base * (0.62 + 0.38 * Math.sin(star.phase)));
      g.globalAlpha = alpha;
      g.beginPath();
      g.arc(star.x, star.y, star.r, 0, TAU);
      g.fill();
    }
    g.restore();

    // Floating bokeh motes baked into the print.
    for (const m of this.motes) {
      this.drawGlow(g, biome.accent, m.x, m.y, m.r, m.alpha * 2.2, true);
    }

    // Darken the playfield so pellets & neon lines pop.
    roundedRectPath(
      g,
      this.padX - 4,
      this.padY - 4,
      this.cols * this.tile + 8,
      this.rowCount * this.tile + 8,
      16,
    );
    g.fillStyle = 'rgba(4, 3, 17, 0.44)';
    g.fill();

    cacheSetLimited(this.bgBaseCache, key, layer, 3);
    return layer;
  }

  drawBackground(ctx, biome) {
    const layer = this.getBackgroundLayer(biome);
    ctx.drawImage(layer, 0, 0, VIEW_W, VIEW_H);
  }

  // -------------------------------------------------------------------------
  // Maze contents
  // -------------------------------------------------------------------------
  /**
   * Static printed pellet layer: all regular dots are rendered once into an
   * offscreen canvas, then each eaten dot is simply cleared from that layer.
   * Per frame this is one drawImage instead of ~250 sprite blits.
   */
  getPelletLayer(game, biome) {
    const pellets = game.maze.pellets;
    const key = `${biome.id}:${this.cols}x${this.rowCount}:${this.dpr}`;
    let layer = this.pelletLayer;
    if (!layer || layer.key !== key || layer.pelletsRef !== pellets) {
      const dpr = this.dpr;
      const c = document.createElement('canvas');
      c.width = Math.round(VIEW_W * dpr);
      c.height = Math.round(VIEW_H * dpr);
      const g = c.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sprite = this.getDotSprite(biome);
      const k = this.scale;
      const size = 30 * k;
      const drawn = new Uint8Array(pellets.length);
      for (let i = 0; i < pellets.length; i++) {
        const p = pellets[i];
        if (p.type !== 'dot') continue;
        drawn[i] = 1;
        if (p.eaten) continue;
        const pos = this.w2s(p.c, p.r);
        g.drawImage(sprite, pos.x - size / 2, pos.y - size / 2, size, size);
      }
      layer = {
        key,
        pelletsRef: pellets,
        canvas: c,
        ctx: g,
        drawn,
        clearSize: size * 0.42,
        lastRemaining: game.pelletsRemaining,
      };
      this.pelletLayer = layer;
      return layer;
    }

    // Fast path: skip context lookup and pellet scan when no dot was eaten.
    if (layer.lastRemaining === game.pelletsRemaining) {
      return layer;
    }
    layer.lastRemaining = game.pelletsRemaining;

    // Remove any dots eaten since the last frame.
    const g = layer.ctx;
    const half = layer.clearSize / 2;
    for (let i = 0; i < pellets.length; i++) {
      const p = pellets[i];
      if (p.eaten && layer.drawn[i]) {
        layer.drawn[i] = 0;
        const pos = this.w2s(p.c, p.r);
        g.clearRect(pos.x - half, pos.y - half, layer.clearSize, layer.clearSize);
      }
    }
    return layer;
  }

  drawPellets(ctx, game, biome) {
    const layer = this.getPelletLayer(game, biome);
    ctx.drawImage(layer.canvas, 0, 0, VIEW_W, VIEW_H);

    // Power pellets on top with their own orbital rings.
    const pellets = game.maze.pellets;
    const k = this.scale;
    for (let i = 0; i < pellets.length; i++) {
      const p = pellets[i];
      if (p.eaten || p.type !== 'power') continue;
      const pos = this.w2s(p.c, p.r);
      this.drawPowerOrb(ctx, pos.x, pos.y, biome, i + p.phase * 4, k);
    }
  }

  drawPowerOrb(ctx, x, y, biome, phase, k = 1) {
    const t = this.time;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.6 + phase);
    const radius = (5.6 + pulse * 1.5) * k;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Halo from the cached glow sprite (kept inside the corridor tile so the
    // orb never spills over the surrounding walls).
    const haloR = (15 + pulse * 3) * k;
    ctx.globalAlpha = 0.75;
    ctx.drawImage(this.getGlowSprite(biome.power), x - haloR, y - haloR, haloR * 2, haloR * 2);
    ctx.globalAlpha = 1;

    // Counter-rotating orbit arcs.
    ctx.strokeStyle = withAlpha(biome.power, 0.8);
    ctx.lineWidth = 1.5 * k;
    ctx.lineCap = 'round';
    for (let j = 0; j < 2; j++) {
      const rot = t * (j === 0 ? 1.4 : -1.1) + phase + j * Math.PI;
      const r = (8.5 + pulse * 1.6 + j * 2.4) * k;
      ctx.beginPath();
      ctx.arc(x, y, r, rot, rot + Math.PI * 0.95);
      ctx.stroke();
    }

    // Four-point sparkle.
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(t * 0.7 + phase);
    ctx.fillStyle = withAlpha(biome.power, 0.55);
    ctx.beginPath();
    for (let j = 0; j < 8; j++) {
      const a = (j / 8) * TAU;
      const rr = (j % 2 === 0 ? 11 + pulse * 2 : 3.2) * k;
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (j === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Pre-rendered white-hot core (disc radius 22 of 64 in the sprite).
    const orb = this.getOrbSprite(biome);
    const os = radius * (PANEL_SPRITE_SIZE / 22);
    ctx.drawImage(orb, x - os / 2, y - os / 2, os, os);
    ctx.restore();
  }

  drawDoor(ctx, biome, maze) {
    const cols = maze?.doorCols || [13, 14];
    const doorRow = maze?.doorRow ?? 12;
    const span = Math.abs(cols[1] - cols[0]);
    const centerCol = (cols[0] + cols[1] + 1) / 2;
    const x = this.padX + centerCol * this.tile;
    const y = this.padY + (doorRow + 0.5) * this.tile;
    const w = Math.max(this.tile * 1.2, (span + 0.62) * this.tile);
    const h = Math.max(3, 5 * this.scale);
    const pulse = 0.75 + 0.25 * Math.sin(this.time * 4);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(x, y);
    const doorKey = Math.round(w);
    let g = this._doorGradCache.get(doorKey);
    if (!g) {
      g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
      g.addColorStop(0, 'rgba(255, 95, 220, 0.25)');
      g.addColorStop(0.5, '#ffe6fb');
      g.addColorStop(1, 'rgba(255, 95, 220, 0.25)');
      cacheSetLimited(this._doorGradCache, doorKey, g, 8);
    }
    ctx.fillStyle = g;
    ctx.globalAlpha = pulse;
    roundedRectPath(ctx, -w / 2, -h / 2, w, h, h / 2);
    ctx.fill();
    ctx.strokeStyle = withAlpha('#ff8fe6', 0.55);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // v1.1 board hazards, guardian barriers, fog & freeze overlays
  // -------------------------------------------------------------------------
  cellRect(c, r) {
    return { x: this.padX + c * this.tile, y: this.padY + r * this.tile };
  }

  drawArrowGlyph(ctx, cx, cy, angle, size, color, width) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-size * 0.42, -size * 0.56);
    ctx.lineTo(size * 0.42, 0);
    ctx.lineTo(-size * 0.42, size * 0.56);
    ctx.stroke();
    ctx.restore();
  }

  drawHazards(ctx, game) {
    const f = game.hazardField;
    const t = this.time;
    const k = this.scale;
    const tile = this.tile;
    if (!f) return;

    // Conveyor belts.
    for (const belt of f.belts || []) {
      const angle = Math.atan2(belt.dir.y, belt.dir.x);
      for (const cell of belt.cells) {
        const rect = this.cellRect(cell.c, cell.r);
        ctx.save();
        roundedRectPath(ctx, rect.x + 1.5, rect.y + 1.5, tile - 3, tile - 3, tile * 0.18);
        ctx.fillStyle = withAlpha('#ffb347', 0.15);
        ctx.fill();
        ctx.strokeStyle = withAlpha('#ffb347', 0.72);
        ctx.lineWidth = Math.max(1.2, 1.5 * k);
        ctx.stroke();
        // Animated chevrons sliding along the belt direction.
        const cx = rect.x + tile / 2;
        const cy = rect.y + tile / 2;
        for (let i = 0; i < 2; i++) {
          const phase = ((t * 1.1 + i * 0.5) % 1 + 1) % 1;
          const off = (phase - 0.5) * tile * 0.5;
          const px = cx + Math.cos(angle) * off;
          const py = cy + Math.sin(angle) * off;
          this.drawArrowGlyph(
            ctx,
            px,
            py,
            angle,
            tile * 0.34,
            withAlpha('#ffd79a', 0.9 - Math.abs(phase - 0.5) * 0.9),
            Math.max(1.4, 2 * k),
          );
        }
        ctx.restore();
      }
    }

    // Ice patches.
    for (const patch of f.ices || []) {
      for (const cell of patch.cells) {
        const rect = this.cellRect(cell.c, cell.r);
        ctx.save();
        roundedRectPath(ctx, rect.x + 1, rect.y + 1, tile - 2, tile - 2, tile * 0.2);
        ctx.fillStyle = withAlpha('#9ff7ff', 0.17);
        ctx.fill();
        ctx.strokeStyle = withAlpha('#9ff7ff', 0.62);
        ctx.lineWidth = Math.max(1, 1.3 * k);
        ctx.stroke();
        // Frost facets.
        const cx = rect.x + tile / 2;
        const cy = rect.y + tile / 2;
        ctx.strokeStyle = withAlpha('#e8fdff', 0.6);
        ctx.lineWidth = Math.max(0.9, 1.2 * k);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(rect.x + tile * 0.24, rect.y + tile * 0.68);
        ctx.lineTo(rect.x + tile * 0.5, rect.y + tile * 0.24);
        ctx.lineTo(rect.x + tile * 0.76, rect.y + tile * 0.68);
        ctx.moveTo(cx - tile * 0.14, cy + tile * 0.1);
        ctx.lineTo(cx + tile * 0.14, cy + tile * 0.1);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Linked portals (A purple, B pink so pairs are easy to read).
    for (const portal of f.portals || []) {
      const ends = [
        { cell: portal.a, color: '#c79bff' },
        { cell: portal.b, color: '#ff7be8' },
      ];
      for (const end of ends) {
        const rect = this.cellRect(end.cell.c, end.cell.r);
        const cx = rect.x + tile / 2;
        const cy = rect.y + tile / 2;
        const rr = tile * 0.36;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.6;
        const gs = rr * 4.2;
        ctx.drawImage(this.getGlowSprite(end.color), cx - gs / 2, cy - gs / 2, gs, gs);
        ctx.restore();
        ctx.save();
        ctx.strokeStyle = withAlpha(end.color, 0.92);
        ctx.lineWidth = Math.max(1.5, 1.9 * k);
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([tile * 0.16, tile * 0.14]);
        ctx.lineDashOffset = t * tile * 1.8;
        ctx.strokeStyle = withAlpha('#ffffff', 0.8);
        ctx.lineWidth = Math.max(1.1, 1.4 * k);
        ctx.beginPath();
        ctx.arc(cx, cy, rr * 0.62, 0, TAU);
        ctx.stroke();
        ctx.restore();
        // Inner swirl dot.
        ctx.save();
        ctx.fillStyle = withAlpha(end.color, 0.95);
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(1.8, tile * 0.09), 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    // One-way doors.
    for (const door of f.doors || []) {
      const rect = this.cellRect(door.c, door.r);
      const cx = rect.x + tile / 2;
      const cy = rect.y + tile / 2;
      const angle = Math.atan2(door.dir.y, door.dir.x);
      ctx.save();
      roundedRectPath(ctx, rect.x + 1.5, rect.y + 1.5, tile - 3, tile - 3, tile * 0.16);
      ctx.fillStyle = withAlpha('#8dffdc', 0.13);
      ctx.fill();
      ctx.strokeStyle = withAlpha('#8dffdc', 0.78);
      ctx.lineWidth = Math.max(1.2, 1.5 * k);
      ctx.setLineDash([tile * 0.16, tile * 0.1]);
      ctx.stroke();
      ctx.restore();
      const pulse = 0.75 + 0.25 * Math.sin(t * 4 + door.c + door.r);
      this.drawArrowGlyph(
        ctx,
        cx,
        cy,
        angle,
        tile * 0.44,
        withAlpha('#d9fff5', pulse),
        Math.max(1.8, 2.6 * k),
      );
    }

    // Pulsing laser gates (reactor world): bright when active, emitters when off.
    for (const laser of f.lasers || []) {
      const active = isLaserActive(laser, game.time || 0);
      const raw = (game.time || 0) + (Number(laser.phase) || 0);
      const cycleT = ((raw % LASER_PERIOD) + LASER_PERIOD) % LASER_PERIOD;
      const warn = !active && cycleT > LASER_PERIOD - 0.55;
      for (const cell of laser.cells || []) {
        const rect = this.cellRect(cell.c, cell.r);
        const cx = rect.x + tile / 2;
        const cy = rect.y + tile / 2;
        ctx.save();
        roundedRectPath(ctx, rect.x + 1.5, rect.y + 1.5, tile - 3, tile - 3, tile * 0.16);
        ctx.fillStyle = withAlpha('#ff4f6d', active ? 0.2 : warn ? 0.1 : 0.05);
        ctx.fill();
        ctx.strokeStyle = withAlpha('#ff8a5c', active ? 0.8 : warn ? 0.55 : 0.3);
        ctx.lineWidth = Math.max(1.1, 1.4 * k);
        if (!active) ctx.setLineDash([tile * 0.12, tile * 0.12]);
        ctx.stroke();
        ctx.restore();
        if (active) {
          ctx.save();
          // Hot beam along the gate's main axis with a pale core.
          const first = laser.cells[0];
          const horizontal = Math.abs(cell.r - first.r) === 0 && Math.abs(cell.c - first.c) > 0;
          ctx.lineCap = 'round';
          ctx.strokeStyle = withAlpha('#ff4f6d', 0.9);
          ctx.lineWidth = Math.max(4, tile * 0.3);
          ctx.beginPath();
          if (horizontal) {
            ctx.moveTo(rect.x + 2, cy);
            ctx.lineTo(rect.x + tile - 2, cy);
          } else {
            ctx.moveTo(cx, rect.y + 2);
            ctx.lineTo(cx, rect.y + tile - 2);
          }
          ctx.stroke();
          ctx.strokeStyle = withAlpha('#fff0d6', 0.95);
          ctx.lineWidth = Math.max(1.4, tile * 0.09);
          ctx.beginPath();
          if (horizontal) {
            ctx.moveTo(rect.x + 2, cy);
            ctx.lineTo(rect.x + tile - 2, cy);
          } else {
            ctx.moveTo(cx, rect.y + 2);
            ctx.lineTo(cx, rect.y + tile - 2);
          }
          ctx.stroke();
          ctx.restore();
        } else {
          // Emitter nodes at both tile edges.
          ctx.save();
          const em = Math.max(2, tile * 0.14);
          ctx.fillStyle = withAlpha('#ff8a5c', warn ? 0.9 : 0.6);
          ctx.beginPath();
          ctx.arc(rect.x + tile * 0.16, cy, em, 0, TAU);
          ctx.arc(rect.x + tile * 0.84, cy, em, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
      }
    }
  }

  drawGuardBlocks(ctx, game) {
    const blocks = game.guardBlocks;
    if (!blocks || blocks.length === 0) return;
    const k = this.scale;
    const tile = this.tile;
    const t = this.time;
    for (const block of blocks) {
      if (block.ttl <= 0) continue;
      const rect = this.cellRect(block.c, block.r);
      const fade = clamp01(block.ttl / 0.5);
      const pulse = 0.72 + 0.28 * Math.sin(t * 12 + block.c * 1.3 + block.r);
      ctx.save();
      roundedRectPath(ctx, rect.x + 2, rect.y + 2, tile - 4, tile - 4, tile * 0.2);
      ctx.fillStyle = withAlpha('#5fa8ff', 0.24 * fade * pulse);
      ctx.fill();
      ctx.strokeStyle = withAlpha('#bde6ff', 0.9 * fade);
      ctx.lineWidth = Math.max(1.4, 2 * k);
      ctx.stroke();
      // Energy hatching inside the barrier.
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = withAlpha('#9df2ff', 0.55 * fade);
      ctx.lineWidth = Math.max(1, 1.4 * k);
      ctx.beginPath();
      for (let o = -tile; o < tile * 2; o += Math.max(5, tile * 0.3)) {
        ctx.moveTo(rect.x + o, rect.y + tile);
        ctx.lineTo(rect.x + o + tile, rect.y);
      }
      ctx.stroke();
      ctx.restore();
      // Remaining time bar.
      const barH = Math.max(2, tile * 0.08);
      const barY = rect.y + tile - Math.max(4, tile * 0.2);
      const ratio = clamp01(block.ttl / 3.4);
      ctx.fillStyle = withAlpha('#0a0d18', 0.55 * fade);
      ctx.fillRect(rect.x + tile * 0.2, barY, tile * 0.6, barH);
      ctx.fillStyle = withAlpha('#9df2ff', 0.95 * fade);
      ctx.fillRect(rect.x + tile * 0.2, barY, tile * 0.6 * ratio, barH);
      ctx.restore();
    }
  }

  drawFog(ctx, game) {
    const mut = game.mutator ? game.mutator.mods : null;
    const radius = mut ? Number(mut.fogRadius) || 0 : 0;
    if (radius <= 0) return;
    const pos = this.w2s(game.pac.x, game.pac.y);
    const x = this.mirrorActive ? VIEW_W - pos.x : pos.x;
    const y = pos.y;
    const inner = radius * this.tile * 0.55;
    const outer = radius * this.tile * 1.18;
    const fogKey = `${Math.round(inner)}:${Math.round(outer)}`;
    let g = this._fogGradCache.get(fogKey);
    if (!g) {
      g = ctx.createRadialGradient(0, 0, inner, 0, 0, outer);
      g.addColorStop(0, 'rgba(4, 3, 17, 0)');
      g.addColorStop(0.55, 'rgba(4, 3, 17, 0.55)');
      g.addColorStop(1, 'rgba(4, 3, 17, 0.94)');
      cacheSetLimited(this._fogGradCache, fogKey, g, 8);
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = g;
    ctx.fillRect(-x, -y, VIEW_W, VIEW_H);
    ctx.restore();
  }

  drawFreezeFx(ctx, game) {
    const timer = game.freezeTimer || 0;
    if (timer <= 0) return;
    const a = clamp01(timer / 0.6);
    ctx.save();
    const top = ctx.createLinearGradient(0, 0, 0, 74);
    top.addColorStop(0, `rgba(159, 247, 255, ${0.3 * a})`);
    top.addColorStop(1, 'rgba(159, 247, 255, 0)');
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, VIEW_W, 74);
    const bot = ctx.createLinearGradient(0, VIEW_H - 74, 0, VIEW_H);
    bot.addColorStop(0, 'rgba(159, 247, 255, 0)');
    bot.addColorStop(1, `rgba(159, 247, 255, ${0.3 * a})`);
    ctx.fillStyle = bot;
    ctx.fillRect(0, VIEW_H - 74, VIEW_W, 74);
    // Frost corner crystals.
    ctx.strokeStyle = `rgba(232, 253, 255, ${0.75 * a})`;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    const corners = [
      [18, 18, 1, 1],
      [VIEW_W - 18, 18, -1, 1],
      [18, VIEW_H - 18, 1, -1],
      [VIEW_W - 18, VIEW_H - 18, -1, -1],
    ];
    for (const [cx, cy, sx, sy] of corners) {
      ctx.beginPath();
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [0.7, 0.7],
      ]) {
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + dx * sx * 22, cy + dy * sy * 22);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  drawGem(ctx, cx, cy, radius, tier, spin = 0, scale = 1) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // Halo from the cached glow sprite.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.55;
    const hr = radius * 3.6;
    ctx.drawImage(this.getGlowSprite(tier.color), -hr, -hr, hr * 2, hr * 2);
    ctx.restore();

    ctx.rotate(spin);
    const n = tier.shape;
    const inner = radius * (n >= 8 ? 0.7 : 0.58);

    const starPath = new Path2D();
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * TAU;
      const rr = i % 2 === 0 ? radius : inner;
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) starPath.moveTo(px, py);
      else starPath.lineTo(px, py);
    }
    starPath.closePath();

    const fill = ctx.createLinearGradient(-radius, -radius, radius, radius);
    fill.addColorStop(0, '#ffffff');
    fill.addColorStop(0.24, tier.color);
    fill.addColorStop(0.8, tier.color2);
    fill.addColorStop(1, '#1a0a3d');
    ctx.fillStyle = fill;
    ctx.fill(starPath);

    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.stroke(starPath);

    // Facets.
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.34)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Inner table.
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const rr = inner * 0.56;
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fill();

    ctx.restore();
  }

  drawFruit(ctx, game) {
    const fruit = game.fruit;
    if (!fruit || !fruit.active) return;
    const k = this.scale;
    const base = this.w2s(fruit.x, fruit.y);
    const bob = Math.sin(this.time * 3.2) * 2.4 * k;
    const x = base.x;
    const y = base.y + bob;
    const tier = FRUIT_TIERS[game.getFruitTierIndex()] || getFruitTier(game.level);

    // Soft spotlight behind the gem (cached glow sprite).
    this.drawGlow(ctx, tier.color, x, y, 34 * k, 0.3, true);

    // Countdown ring.
    const mut = game.mutator ? game.mutator.mods : {};
    const maxTimer = Math.max(
      1.5,
      FRUIT_DURATION + game.stats.fruitDurationBonus + (mut.crystalDuration || 0),
    );
    const ratio = clamp01(fruit.timer / maxTimer);
    ctx.save();
    ctx.strokeStyle = withAlpha(tier.color, 0.7);
    ctx.lineWidth = 1.8 * k;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(
      x,
      y,
      (17.5 + Math.sin(this.time * 4) * 0.8) * k,
      -Math.PI / 2,
      -Math.PI / 2 + TAU * ratio,
    );
    ctx.stroke();
    ctx.restore();

    const scale = 1 + Math.sin(this.time * 4.6) * 0.06;
    this.drawGem(ctx, x, y, 10.4 * k, tier, this.time * 0.7, scale);

    // Orbiting sparkles.
    ctx.save();
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 2; i++) {
      const a = this.time * 2.1 + i * Math.PI;
      const sx = x + Math.cos(a) * 19 * k;
      const sy = y + Math.sin(a) * 7 * k;
      ctx.beginPath();
      ctx.arc(sx, sy, 1.6 * k, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // Characters
  // -------------------------------------------------------------------------
  drawBossCrown(ctx, x, y, R, k, t = 0, scared = false, palette = null) {
    ctx.save();
    ctx.translate(x, y - R * 1.02);
    if (scared) ctx.rotate(Math.sin(t * 9) * 0.11 - 0.06);
    const cw = R * 0.8;
    const ch = R * 0.64;
    ctx.beginPath();
    ctx.moveTo(-cw, 2 * k);
    ctx.lineTo(-cw * 1.05, -ch * 0.62);
    ctx.lineTo(-cw * 0.48, -ch * 0.05);
    ctx.lineTo(0, -ch);
    ctx.lineTo(cw * 0.48, -ch * 0.05);
    ctx.lineTo(cw * 1.05, -ch * 0.62);
    ctx.lineTo(cw, 2 * k);
    ctx.closePath();
    // Dark offset print outline keeps the crown readable on any backdrop.
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, 3.4 * k);
    ctx.strokeStyle = palette ? palette.outline : '#1a0b26';
    ctx.stroke();
    ctx.fillStyle = palette ? palette.fill : '#ffd23f';
    ctx.fill();
    ctx.lineWidth = Math.max(1, 1.2 * k);
    ctx.strokeStyle = palette ? palette.hi : '#fff7c2';
    ctx.stroke();
    // Jewels on the crown band.
    ctx.fillStyle = palette ? palette.jewelA : '#ff3d7f';
    ctx.beginPath();
    ctx.arc(0, -ch * 0.16, Math.max(1.1, 1.5 * k), 0, TAU);
    ctx.fill();
    ctx.fillStyle = palette ? palette.jewelB : '#3ff2ff';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * cw * 0.56, -ch * 0.04, Math.max(0.9, 1.2 * k), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  bossCrownPalette(ghost) {
    if (!ghost) return null;
    switch (ghost.id) {
      case 'harbinger':
        return { fill: '#a9f4ff', hi: '#ffffff', outline: '#0d2c4a', jewelA: '#ffd23f', jewelB: '#ff7be8' };
      case 'ashlord':
        return { fill: '#ffa24a', hi: '#ffe3b8', outline: '#3a1006', jewelA: '#ffe14a', jewelB: '#3ff2ff' };
      case 'architect':
        return { fill: '#c9a6ff', hi: '#f2e6ff', outline: '#1c0d3f', jewelA: '#8dffdc', jewelB: '#ffd23f' };
      case 'gatekeeper':
        return { fill: '#8dffdc', hi: '#e6fff8', outline: '#073129', jewelA: '#ffd23f', jewelB: '#ff6fb5' };
      case 'twins':
        return { fill: '#ff8ac4', hi: '#ffe0f0', outline: '#3d0b25', jewelA: '#ffe14a', jewelB: '#3ff2ff' };
      default:
        return null;
    }
  }

  drawBossTag(ctx, x, y, R, k, label = 'BOSS') {
    const fs = Math.max(9, (label.length > 5 ? 8 : 9.5) * k);
    const w = Math.max(34, 38 * k, label.length * fs * 0.66 + 11);
    const h = Math.max(13, 14 * k);
    const bx = x - w / 2;
    const by = y + R * 1.18;
    ctx.save();
    ctx.fillStyle = '#110a24';
    roundedRectPath(ctx, bx, by, w, h, 4);
    ctx.fill();
    ctx.lineWidth = Math.max(1.2, 1.5 * k);
    ctx.strokeStyle = label === 'BOSS' ? '#ffd23f' : '#8dffdc';
    ctx.stroke();
    ctx.fillStyle = label === 'BOSS' ? '#ffe98a' : '#c9fff2';
    ctx.font = `400 ${fs}px Bungee, "Saira Condensed", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, by + h * 0.54);
    ctx.restore();
  }

  drawGhost(ctx, ghost, game) {
    const t = this.time;
    const k = this.scale;
    const pos = this.w2s(ghost.x, ghost.y);
    const x = pos.x;
    const y = pos.y;
    const isBoss = !!ghost.boss;
    const miniboss = !!ghost.miniboss;
    const R = (
      isBoss
        ? miniboss
          ? 11.6
          : 12.8
        : ghost.isSplitling
          ? 7.4
          : ghost.isMinion
            ? 8.4
            : 9.8
    ) * k;
    const eaten = ghost.state === 'eaten' || ghost.state === 'entering';
    const edible = game.isGhostEdible(ghost);
    const stunned = (ghost.stunTimer || 0) > 0 && !eaten;
    const flashing = edible && game.isPowerFlashing() && Math.floor(t * 11) % 2 === 0;
    const frenzy = edible && game.frenzyTimer > 0;
    const frozen = (game.freezeTimer || 0) > 0;

    // --- Mimik disguise: sits on the board pretending to be a pellet --------
    if (ghost.disguised && !eaten && ghost.state === 'normal') {
      const shimmer = 0.5 + 0.5 * Math.sin(t * 5.2 + ghost.index * 1.3);
      this.drawGlow(ctx, '#c8ff4f', x, y, (13 + shimmer * 4) * k, 0.42, true);
      ctx.save();
      ctx.fillStyle = '#fff6c8';
      ctx.beginPath();
      ctx.arc(x, y, (5.6 + shimmer * 0.8) * k, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = withAlpha('#c8ff4f', 0.85);
      ctx.lineWidth = Math.max(1.2, 1.6 * k);
      ctx.stroke();
      // Little lime leaf-spark so an attentive player can spot the trap.
      if (shimmer > 0.62) {
        ctx.fillStyle = '#c8ff4f';
        ctx.beginPath();
        ctx.moveTo(x + 2.6 * k, y - 7.4 * k);
        ctx.lineTo(x + 5.2 * k, y - 4.6 * k);
        ctx.lineTo(x + 1.6 * k, y - 4.2 * k);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    // --- Blinker jump-in flash ---------------------------------------------
    if (ghost.ai === 'blinker' && ghost.blinkFlash > 0 && !eaten) {
      const ratio = clamp01(ghost.blinkFlash / 0.4);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = withAlpha('#c9a6ff', ratio * 0.85);
      ctx.lineWidth = Math.max(1.4, 2.2 * k);
      ctx.beginPath();
      ctx.arc(x, y, R + (1 - ratio) * 20 * k, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // --- Minion tether ring (fades before it vanishes) ----------------------
    if (ghost.isMinion && !eaten) {
      const ttl = clamp01((ghost.ttl || 0) / 7.5);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = withAlpha('#c39bff', 0.5 + 0.25 * Math.sin(t * 8 + ghost.index));
      ctx.lineWidth = Math.max(1, 1.4 * k);
      ctx.setLineDash([3 * k, 3 * k]);
      ctx.lineDashOffset = t * 14;
      ctx.beginPath();
      ctx.arc(x, y, R + 3.4 * k, -Math.PI / 2, -Math.PI / 2 + TAU * ttl);
      ctx.stroke();
      ctx.restore();
    }

    // --- Eyes-only mode (eaten / returning home) --------------------------
    if (eaten) {
      const dx = ghost.dir?.x || 0;
      const dy = ghost.dir?.y || 0;
      this.drawGlow(ctx, isBoss ? '#ffcf3f' : '#9fefff', x, y, R * 1.45, 0.3, true);
      if (isBoss) {
        // Even as a disembodied pair of eyes the boss keeps its crown.
        ctx.save();
        ctx.globalAlpha = 0.92;
        this.drawBossCrown(ctx, x, y + R * 0.45, R * 0.85, k, t, false, this.bossCrownPalette(ghost));
        ctx.restore();
      }
      for (const side of [-1, 1]) {
        const ex = x + side * R * 0.36;
        const ey = y - R * 0.1;
        ctx.fillStyle = 'rgba(225, 250, 255, 0.95)';
        ctx.beginPath();
        ctx.ellipse(ex, ey, R * 0.27, R * 0.33, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#173476';
        ctx.beginPath();
        ctx.arc(ex + dx * R * 0.12, ey + dy * R * 0.14, R * 0.145, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(190, 248, 255, 0.9)';
        ctx.beginPath();
        ctx.arc(ex + dx * R * 0.12 - 1, ey + dy * R * 0.14 - 1, R * 0.05, 0, TAU);
        ctx.fill();
      }
      return;
    }

    // --- Palette ------------------------------------------------------------
    let topColor;
    let bottomColor;
    let glowColor;
    let faceColor = '#ffffff';
    if (stunned) {
      // Phase Dash ram: dazed grey-blue tint (same idea as reference "stunned" ghosts).
      topColor = '#8a93b5';
      bottomColor = '#56607f';
      glowColor = '#a9b6e6';
      faceColor = '#ffffff';
    } else if (edible) {
      if (isBoss) {
        // The frightened Overlord never turns into a regular blue ghost:
        // it keeps its royal gold/crimson livery, crown, ring and BOSS tag.
        if (flashing) {
          topColor = '#fffbe8';
          bottomColor = '#ffad3b';
          glowColor = '#ffd45c';
          faceColor = '#5c1238';
        } else {
          topColor = '#ffd45c';
          bottomColor = '#c2186b';
          glowColor = '#ff9a2e';
          faceColor = '#3a0b2e';
        }
      } else if (flashing) {
        topColor = '#ffffff';
        bottomColor = '#b7d9ff';
        glowColor = '#ffffff';
        faceColor = '#2948d8';
      } else {
        topColor = '#5a92ff';
        bottomColor = '#1f36c9';
        glowColor = '#3d75ff';
      }
    } else if (this.colorblindMode && this.colorblindMode !== 'off' && !isBoss) {
      // Okabe-Ito colorblind-safe distinct ghost colors
      const cbPalette = [
        ['#e69f00', '#996800', '#ffb833'],
        ['#56b4e9', '#1e6e9e', '#80ccff'],
        ['#cc79a7', '#7a3f62', '#e6a0c8'],
        ['#009e73', '#005c43', '#2fd4a5'],
      ];
      const entry = cbPalette[(ghost.index || 0) % cbPalette.length];
      topColor = entry[0];
      bottomColor = entry[1];
      glowColor = entry[2];
    } else {
      topColor = ghost.color;
      bottomColor = ghost.color2;
      glowColor = ghost.glow;
    }

    const footW = (2 * R) / 3;
    const localBaseY = R * 0.8;
    const traceBodyLocal = () => {
      ctx.beginPath();
      ctx.moveTo(-R, localBaseY);
      ctx.lineTo(-R, -R * 0.08);
      ctx.arc(0, -R * 0.08, R, Math.PI, 0, false);
      ctx.lineTo(R, localBaseY);
      for (let i = 0; i < 3; i++) {
        const xStart = R - i * footW;
        const xEnd = xStart - footW;
        const wobble = Math.sin(t * 8 + ghost.index * 1.9 + i * 1.3) * R * 0.07;
        const dip = R * 0.28 + wobble;
        ctx.quadraticCurveTo(xStart - footW * 0.22, localBaseY + dip, xStart - footW * 0.5, localBaseY + dip);
        ctx.quadraticCurveTo(xEnd + footW * 0.22, localBaseY + dip, xEnd, localBaseY);
      }
      ctx.closePath();
    };

    const glow = this.getGlowSprite(glowColor);

    // Single tuned additive glow blit (replaces double aura+bloom pass & shadowBlur).
    // Radius stays close to the body so the halo fits inside the corridor tile.
    const auraR = R * 1.5;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = frenzy ? 0.52 : 0.36;
    ctx.drawImage(glow, x - auraR, y - auraR, auraR * 2, auraR * 2);
    ctx.restore();

    // Body (local-coordinate gradient cached on topColor|bottomColor|R, zero Path2D alloc).
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = 1;
    const gradKey = `${topColor}|${bottomColor}|${Math.round(R * 2)}`;
    let bodyGrad = this._ghostGradCache.get(gradKey);
    if (!bodyGrad) {
      bodyGrad = ctx.createLinearGradient(0, -R, 0, R * 1.1);
      bodyGrad.addColorStop(0, topColor);
      bodyGrad.addColorStop(0.58, topColor);
      bodyGrad.addColorStop(1, bottomColor);
      cacheSetLimited(this._ghostGradCache, gradKey, bodyGrad, 48);
    }
    traceBodyLocal();
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Glossy top highlight (crisp print highlight instead of a gradient pass).
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.ellipse(-R * 0.26, -R * 0.46, R * 0.62, R * 0.34, -0.52, 0, TAU);
    ctx.fill();
    ctx.restore();

    traceBodyLocal();
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    // --- Archetype & elite ornaments ----------------------------------------
    if (!edible) {
      // Dasher speed streaks + boss charge trails.
      if ((ghost.ai === 'dasher' && ghost.dashing > 0) || ghost.charging > 0) {
        const dx = ghost.dir?.x || 0;
        const dy = ghost.dir?.y || 0;
        const charging = ghost.charging > 0;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = withAlpha(charging ? '#ff8f6b' : '#ffb347', charging ? 0.9 : 0.75);
        ctx.lineWidth = Math.max(1, (charging ? 2.4 : 1.8) * k);
        ctx.lineCap = 'round';
        for (let i = -1; i <= 1; i++) {
          const sx = x - dx * R * (1.3 + Math.abs(i) * 0.2) - dy * i * R * 0.6;
          const sy = y - dy * R * (1.3 + Math.abs(i) * 0.2) + dx * i * R * 0.6;
          const len = charging ? 2.4 : 1.1;
          const ex = sx - dx * R * (len + Math.sin(t * 24 + i) * 0.25);
          const ey = sy - dy * R * (len + Math.sin(t * 24 + i) * 0.25);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Wraith spectral wisps.
      if (ghost.ai === 'wraith') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = withAlpha('#c9a6ff', 0.55 + 0.2 * Math.sin(t * 5 + ghost.index));
        ctx.lineWidth = Math.max(1, 1.6 * k);
        ctx.lineCap = 'round';
        for (let i = 0; i < 3; i++) {
          const ox = (i - 1) * R * 0.55;
          const wob = Math.sin(t * 4.2 + i * 1.7 + ghost.index) * R * 0.18;
          ctx.beginPath();
          ctx.moveTo(x + ox, y - R * 0.95);
          ctx.quadraticCurveTo(x + ox + wob, y - R * 1.55, x + ox - wob * 0.5, y - R * 1.95);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Shade hood: a dark cowl over the top half.
      if (ghost.ai === 'shade') {
        ctx.save();
        ctx.translate(x, y);
        traceBodyLocal();
        ctx.clip();
        ctx.fillStyle = 'rgba(10, 5, 30, 0.84)';
        ctx.beginPath();
        ctx.ellipse(0, R * 0.36, R * 0.98, R * 0.72, 0, Math.PI, TAU);
        ctx.lineTo(R, R * 0.36);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = withAlpha('#ff5fd8', 0.55);
        ctx.lineWidth = Math.max(1, 1.4 * k);
        ctx.beginPath();
        ctx.ellipse(x, y + R * 0.36, R * 0.98, R * 0.72, 0, Math.PI * 1.06, Math.PI * 1.94);
        ctx.stroke();
        ctx.restore();
      }

      // Warden shield plating / Guardian barrier anchors / Gatekeeper plates.
      if (
        ghost.ai === 'warden' ||
        ghost.ai === 'guardian' ||
        ghost.bossStyle === 'gate' ||
        ghost.elite === 'armored'
      ) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = withAlpha(ghost.bossStyle === 'gate' ? '#8dffdc' : '#9df2ff', 0.65);
        ctx.lineWidth = Math.max(1, 1.6 * k);
        for (let i = 0; i < 3; i++) {
          const a = -Math.PI * 0.5 + (i - 1) * 0.7;
          ctx.beginPath();
          ctx.arc(x, y, R + 3.4 * k, a - 0.24, a + 0.24);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Elite badges: swift chevrons, gilded halo, armored shell.
      if (ghost.elite === 'swift') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = '#7dfcff';
        ctx.lineWidth = Math.max(1, 1.5 * k);
        ctx.lineCap = 'round';
        for (let i = 0; i < 2; i++) {
          const oy = y - R * (1.25 + i * 0.3);
          ctx.beginPath();
          ctx.moveTo(x - R * 0.34, oy + R * 0.16);
          ctx.lineTo(x, oy);
          ctx.lineTo(x + R * 0.34, oy + R * 0.16);
          ctx.stroke();
        }
        ctx.restore();
      } else if (ghost.elite === 'gilded') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = withAlpha('#ffd94a', 0.72);
        ctx.lineWidth = Math.max(1, 1.4 * k);
        ctx.setLineDash([3 * k, 3 * k]);
        ctx.beginPath();
        ctx.arc(x, y, R + 4.2 * k, t * 1.6, t * 1.6 + TAU);
        ctx.stroke();
        ctx.restore();
      }
    }

    // --- Freeze status: frosted shell over frozen ghosts ---------------------
    if (frozen && !edible) {
      const pulse = 0.3 + 0.12 * Math.sin(t * 6 + ghost.index);
      ctx.save();
      ctx.translate(x, y);
      traceBodyLocal();
      ctx.fillStyle = withAlpha('#9ff7ff', pulse);
      ctx.fill();
      ctx.strokeStyle = withAlpha('#e8fdff', 0.85);
      ctx.lineWidth = Math.max(1, 1.4 * k);
      ctx.stroke();
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = withAlpha('#ffffff', 0.7);
      ctx.lineWidth = Math.max(0.9, 1.1 * k);
      ctx.lineCap = 'round';
      for (const side of [-1, 1]) {
        const ix = x + side * R * 0.52;
        const iy = y - R * 0.32;
        ctx.beginPath();
        ctx.moveTo(ix - 2.6 * k, iy);
        ctx.lineTo(ix + 2.6 * k, iy);
        ctx.moveTo(ix, iy - 2.6 * k);
        ctx.lineTo(ix, iy + 2.6 * k);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Boss identity is NEVER hidden — not even while frightened/edible.
    if (isBoss) {
      const ringPulse = 0.86 + 0.14 * Math.sin(t * 6.5);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = withAlpha(edible ? '#ffe98a' : '#ffcf3f', 0.82);
      ctx.lineWidth = Math.max(1.4, 2 * k);
      ctx.beginPath();
      ctx.arc(x, y, (R + 5.6 * k) * ringPulse, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = withAlpha(miniboss ? '#8dffdc' : '#ff5f9e', 0.62);
      ctx.lineWidth = Math.max(1, 1.3 * k);
      ctx.setLineDash([4 * k, 4 * k]);
      ctx.lineDashOffset = -t * 22;
      ctx.beginPath();
      ctx.arc(x, y, R + 8.6 * k, 0, TAU);
      ctx.stroke();
      ctx.restore();

      this.drawBossCrown(ctx, x, y, R, k, t, edible, this.bossCrownPalette(ghost));
      this.drawBossTag(ctx, x, y, R, k, miniboss ? 'MINI-BOSS' : 'BOSS');

      // Boss armor pips (always visible even when edible)
      if (ghost.maxArmor > 0) {
        ctx.save();
        const pipW = Math.max(3, 4.5 * k);
        const gap = Math.max(1.5, 2.2 * k);
        const total = ghost.maxArmor * pipW + (ghost.maxArmor - 1) * gap;
        const startX = x - total / 2 + pipW / 2;
        const py = y - R * 1.9;
        for (let i = 0; i < ghost.maxArmor; i++) {
          ctx.fillStyle = i < ghost.armor ? '#ffd45c' : 'rgba(255,212,92,0.22)';
          ctx.strokeStyle = '#0b0a1f';
          ctx.lineWidth = 1 * k;
          ctx.beginPath();
          ctx.arc(startX + i * (pipW + gap), py, pipW * 0.5, 0, TAU);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }

      // Boss Phase 2 telegraph warning ring
      if ((ghost.telegraphTimer || 0) > 0) {
        const prog = clamp01(1 - ghost.telegraphTimer / 0.9);
        ctx.save();
        ctx.strokeStyle = withAlpha('#ff4f6d', 0.9 - prog * 0.45);
        ctx.lineWidth = Math.max(2.5, (4.5 - prog * 2) * k);
        ctx.beginPath();
        ctx.arc(x, y, R + (10 + prog * 26) * k, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Colorblind shape badge on regular ghosts
    if (this.colorblindMode && this.colorblindMode !== 'off' && !ghost.boss && !edible) {
      const shape = (ghost.index || 0) % 4;
      const sy = y + R * 1.28;
      const sr = 3.2 * k;
      ctx.save();
      ctx.fillStyle = topColor;
      ctx.strokeStyle = '#0b0a1f';
      ctx.lineWidth = 1 * k;
      ctx.beginPath();
      if (shape === 0) {
        ctx.moveTo(x, sy - sr);
        ctx.lineTo(x + sr, sy + sr);
        ctx.lineTo(x - sr, sy + sr);
        ctx.closePath();
      } else if (shape === 1) {
        ctx.rect(x - sr, sy - sr, sr * 2, sr * 2);
      } else if (shape === 2) {
        ctx.moveTo(x, sy - sr);
        ctx.lineTo(x + sr, sy);
        ctx.lineTo(x, sy + sr);
        ctx.lineTo(x - sr, sy);
        ctx.closePath();
      } else {
        ctx.arc(x, sy, sr, 0, TAU);
      }
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Armour pips (bosses show a dedicated HUD bar, regular armoured foes show pips).
    if (!edible && ghost.maxArmor > 0 && !ghost.boss) {
      ctx.save();
      const pipW = Math.max(2.5, 4 * k);
      const gap = Math.max(1.5, 2.2 * k);
      const total = ghost.maxArmor * pipW + (ghost.maxArmor - 1) * gap;
      const startX = x - total / 2 + pipW / 2;
      const py = y + R * 1.32;
      for (let i = 0; i < ghost.maxArmor; i++) {
        ctx.fillStyle = i < ghost.armor ? '#9df2ff' : 'rgba(157,242,255,0.22)';
        ctx.beginPath();
        ctx.arc(startX + i * (pipW + gap), py, pipW * 0.5, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    // Frenzy ring.
    if (frenzy) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(x, y);
      ctx.rotate(t * 2.4 + ghost.index);
      ctx.strokeStyle = withAlpha('#ffe14a', 0.7);
      ctx.lineWidth = 1.5 * k;
      ctx.setLineDash([4 * k, 5 * k]);
      ctx.beginPath();
      ctx.arc(0, 0, R + 4.2 * k, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // --- Face ---------------------------------------------------------------
    ctx.save();
    if (edible) {
      if (isBoss) {
        // Scared but still regal: wide eyes glancing around + worried royal scowl.
        const look = Math.sin(t * 6.5) * R * 0.055;
        for (const side of [-1, 1]) {
          const ex = x + side * R * 0.34;
          const ey = y - R * 0.14;
          ctx.fillStyle = flashing ? '#fffdf4' : '#ffffff';
          ctx.beginPath();
          ctx.ellipse(ex, ey, R * 0.25, R * 0.29, 0, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#1c0b2e';
          ctx.beginPath();
          ctx.arc(ex + look, ey + Math.sin(t * 9 + side) * R * 0.04, R * 0.105, 0, TAU);
          ctx.fill();
          // Worried eyebrows.
          ctx.strokeStyle = faceColor;
          ctx.lineWidth = Math.max(1.4, 1.9 * k);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(ex - side * R * 0.22, ey - R * 0.3);
          ctx.lineTo(ex + side * R * 0.2, ey - R * 0.42);
          ctx.stroke();
        }
        // Wavy mouth.
        ctx.strokeStyle = faceColor;
        ctx.lineWidth = Math.max(1.6, 2.1 * k);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        const mouthW = R * 1.12;
        const mouthX = x - mouthW / 2;
        const mouthY = y + R * 0.34;
        const segs = 6;
        const wiggle = Math.sin(t * 8 + ghost.index) * 1.2;
        for (let i = 0; i <= segs; i++) {
          const px = mouthX + (i / segs) * mouthW;
          const py = mouthY + (i % 2 === 0 ? -2 : 2) + (i === 3 ? wiggle : wiggle * 0.4 * (i % 2 === 0 ? 1 : -1));
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      } else {
        // Scared eyes.
        ctx.fillStyle = flashing ? '#2948d8' : '#ffffff';
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(x + side * R * 0.34, y - R * 0.14, R * 0.18, 0, TAU);
          ctx.fill();
        }
        // Wavy mouth.
        ctx.strokeStyle = faceColor;
        ctx.lineWidth = 1.9;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        const mouthW = R * 1.05;
        const mouthX = x - mouthW / 2;
        const mouthY = y + R * 0.3;
        const segs = 6;
        const wiggle = Math.sin(t * 7 + ghost.index) * 1.1;
        for (let i = 0; i <= segs; i++) {
          const px = mouthX + (i / segs) * mouthW;
          const py = mouthY + (i % 2 === 0 ? -1.8 : 1.8) + (i === 3 ? wiggle : wiggle * 0.4 * (i % 2 === 0 ? 1 : -1));
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    } else {
      const dx = ghost.dir?.x || 0;
      const dy = ghost.dir?.y || 0;
      for (const side of [-1, 1]) {
        const ex = x + side * R * 0.36;
        const ey = y - R * 0.12;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(ex, ey, R * 0.29, R * 0.35, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#171c6e';
        ctx.beginPath();
        ctx.arc(ex + dx * R * 0.14, ey + dy * R * 0.16, R * 0.17, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.beginPath();
        ctx.arc(ex + dx * R * 0.14 - 1.1, ey + dy * R * 0.16 - 1.2, R * 0.06, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();

    // Stunned (rammed by Phase Dash): spinning dazed stars above the ghost.
    if (stunned) {
      ctx.save();
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = Math.max(1.2, 1.6 * k);
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const a = t * 5 + (i * TAU) / 3 + (ghost.index || 0);
        const sx = x + Math.cos(a) * R * 1.05;
        const sy = y - R * 1.08 + Math.sin(a) * R * 0.32;
        const arm = 2.6 * k;
        ctx.beginPath();
        ctx.moveTo(sx - arm, sy);
        ctx.lineTo(sx + arm, sy);
        ctx.moveTo(sx, sy - arm);
        ctx.lineTo(sx, sy + arm);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawShield(ctx, x, y, game) {
    if (game.shield <= 0) return;
    const k = this.scale;
    const t = this.time;
    const active = game.invulnTimer > 0;
    const alpha = active ? 0.92 : 0.4;
    const R = (10.4 + 5.2 + Math.sin(t * 4) * 0.7) * k;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(x, y);
    ctx.rotate(t * (active ? 2.2 : 0.9));
    ctx.strokeStyle = withAlpha('#5cecff', alpha);
    ctx.lineWidth = (active ? 2.2 : 1.4) * k;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const px = Math.cos(a) * R;
      const py = Math.sin(a) * R;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    if (active) {
      ctx.fillStyle = withAlpha('#5cecff', 0.14);
      ctx.fill();
      ctx.rotate(-t * 4.4);
      ctx.strokeStyle = withAlpha('#ffffff', 0.55);
      ctx.lineWidth = 1.3 * k;
      ctx.beginPath();
      ctx.arc(0, 0, R - 3.2 * k, 0, Math.PI * 0.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, R - 3.2 * k, Math.PI, Math.PI * 1.8);
      ctx.stroke();
    }
    // Extra shield pips orbiting when multiple charges are stocked.
    if (game.shield > 1) {
      ctx.rotate(t * 1.4);
      ctx.fillStyle = '#bff8ff';
      const pips = Math.min(game.shield, 5);
      for (let i = 0; i < pips; i++) {
        const a = (i / pips) * TAU;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * (R + 4 * k), Math.sin(a) * (R + 4 * k), 1.6 * k, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // "Fałszywy Cień": stationary decoy left by every third Dash. Ghosts that
  // were pulled by it steer toward this spot for its short lifetime.
  drawFakeShadows(ctx, game) {
    const list = Array.isArray(game.fakeShadows) ? game.fakeShadows : [];
    if (!list.length) return;
    const k = this.scale;
    const t = this.time;
    for (const shadow of list) {
      const timer = Number(shadow.timer) || 0;
      if (timer <= 0) continue;
      const duration = Math.max(0.1, Number(shadow.duration) || 2);
      const ratio = clamp01(timer / duration);
      const pos = this.w2s(shadow.x, shadow.y);
      const x = pos.x;
      const y = pos.y;
      const pulse = 0.78 + 0.22 * Math.sin(t * 9 + shadow.id * 1.7);
      const R = 9.8 * k;
      this.drawGlow(ctx, '#9ff7ff', x, y, 18 * k, 0.28 * pulse, true);
      ctx.save();
      ctx.globalAlpha = (0.42 + 0.36 * ratio) * pulse;
      ctx.fillStyle = '#bff8ff';
      const mouth = 0.16 * Math.PI + 0.05 * Math.PI * Math.sin(t * 12 + shadow.id);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, R, mouth, TAU - mouth);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = withAlpha('#e9feff', 0.82);
      ctx.lineWidth = Math.max(1, 1.2 * k);
      ctx.stroke();
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = withAlpha('#9ff7ff', 0.85);
      ctx.lineWidth = Math.max(1.2, 1.7 * k);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(x, y, R + 5.5 * k, -Math.PI / 2, -Math.PI / 2 + TAU * ratio);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawPac(ctx, game) {
    const pac = game.pac;
    const k = this.scale;
    const pos = this.w2s(pac.x, pac.y);
    const x = pos.x;
    const y = pos.y;
    const R = 9.8 * k;
    const t = this.time;
    const powerActive = game.powerTimer > 0;
    const frenzy = game.frenzyTimer > 0;
    const pal = this.cosmeticPalette || COSMETIC_PALETTE_COLORS.default;
    const look = characterLookFor(game.character, pal);

    // Collapsing death animation.
    if (game.state === 'dying') {
      const elapsed = game.getDeathElapsed();
      const progress = clamp01(elapsed / 1.7);
      const half = Math.min(Math.PI, (0.14 + progress * 0.95) * Math.PI);
      const shrink = 1 - clamp01((progress - 0.52) / 0.44);
      if (half < Math.PI - 0.03 && shrink > 0.02) {
        const radius = R * (0.5 + 0.5 * shrink) * (1 + 0.35 * Math.sin(Math.min(1, progress * 1.3) * Math.PI));
        this.drawGlow(ctx, look.glow, x, y, radius * 1.8, 0.45, true);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(progress * 5.4 - Math.PI / 2);
        ctx.globalAlpha = clamp01(shrink * 1.6);
        const g = ctx.createRadialGradient(-radius * 0.3, -radius * 0.3, 0, 0, 0, radius);
        g.addColorStop(0, look.hi);
        g.addColorStop(0.55, look.pac);
        g.addColorStop(1, look.deep);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, radius, half, TAU - half);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      return;
    }

    if (game.state === 'gameover') return;

    const angle = dirAngle(pac.dir);
    const mouthMoving = game.state === 'playing' && pac.moving;
    const mouthK = look.motif === 'chomp' ? 1.15 : 1;
    const half = Math.min(
      Math.PI * 0.92,
      mouthK *
        (mouthMoving
          ? (0.045 + Math.abs(Math.sin(t * 13.5)) * 0.245) * Math.PI
          : (0.12 + Math.abs(Math.sin(t * 4.2)) * 0.09) * Math.PI),
    );

    // Aura during power / frenzy / dash.
    if (powerActive || frenzy || game.dashTimer > 0) {
      const auraColor = frenzy
        ? Math.floor(t * 9) % 2 === 0
          ? '#ffe14a'
          : '#ff5fe0'
        : game.dashTimer > 0
          ? '#3ff2ff'
          : '#4f8cff';
      const auraR = frenzy ? 34 + Math.sin(t * 12) * 4 : game.dashTimer > 0 ? 30 : 24 + Math.sin(t * 7) * 2;
      this.drawGlow(ctx, auraColor, x, y, auraR * 0.9, frenzy ? 0.36 : game.dashTimer > 0 ? 0.32 : 0.24, true);
    }

    // Pac body.
    ctx.save();
    let blink = 1;
    if (game.invulnTimer > 0) {
      blink = 0.5 + 0.5 * Math.abs(Math.sin(t * 17));
    }
    ctx.globalAlpha = blink;
    ctx.translate(x, y);
    ctx.rotate(angle);
    // Warm bloom behind the body (cached glow instead of shadowBlur).
    this.drawGlow(
      ctx,
      frenzy ? (Math.floor(t * 10) % 2 === 0 ? '#ffe14a' : '#ff6be6') : look.glow,
      0,
      0,
      R * 1.5,
      frenzy ? 0.5 : 0.36,
      true,
    );
    ctx.globalAlpha = blink * (look.motif === 'wisp' ? 0.8 : 1);

    const pacGradKey = `${look.motif}|${look.hi}|${look.pac}|${look.deep}|${look.rim}|${Math.round(R * 2)}`;
    let bodyGrad = this._pacGradCache.get(pacGradKey);
    if (!bodyGrad) {
      bodyGrad = ctx.createRadialGradient(-R * 0.32, -R * 0.38, 0, 0, 0, R * 1.06);
      bodyGrad.addColorStop(0, look.hi);
      bodyGrad.addColorStop(0.42, look.pac);
      bodyGrad.addColorStop(0.85, look.deep);
      bodyGrad.addColorStop(1, look.rim);
      cacheSetLimited(this._pacGradCache, pacGradKey, bodyGrad, 16);
    }
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, R, half, TAU - half);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Eye.
    ctx.fillStyle = '#1a1640';
    ctx.beginPath();
    ctx.arc(R * 0.18, -R * 0.47, R * 0.155, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.arc(R * 0.23, -R * 0.52, R * 0.052, 0, TAU);
    ctx.fill();
    ctx.restore();

    // Capsule motif: small flat shapes (no shadowBlur) that give each starter
    // character a recognisable silhouette on the board.
    this.drawPacMotif(ctx, look, x, y, R, angle, t, k);

    // Dash streaks: crisp cyan afterimage lines trailing behind Pac-Man.
    if (game.dashTimer > 0) {
      const back = angle + Math.PI;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        const off = back + i * 0.38;
        const r0 = (R + 3 + Math.abs(i) * 1.5) * k;
        const r1 = r0 + (16 + Math.sin(t * 30 + i) * 4) * k;
        ctx.strokeStyle = withAlpha(i === 0 ? '#eaffff' : '#3ff2ff', 0.78);
        ctx.lineWidth = Math.max(1.4, (i === 0 ? 3 : 2) * k);
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(off) * r0, y + Math.sin(off) * r0);
        ctx.lineTo(x + Math.cos(off) * r1, y + Math.sin(off) * r1);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Shield bubble on top.
    this.drawShield(ctx, x, y, game);

    // Aegis golden-cyan reflective shield ring when active.
    if ((game.aegisTimer || 0) > 0) {
      const aegisR = R + (game.shield > 0 ? 11.5 : 7.5) * k;
      ctx.save();
      ctx.strokeStyle = withAlpha('#ffd45c', 0.72 + 0.2 * Math.sin(t * 14));
      ctx.lineWidth = Math.max(2, 2.6 * k);
      ctx.beginPath();
      ctx.arc(x, y, aegisR, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = withAlpha('#3ff2ff', 0.55);
      ctx.lineWidth = Math.max(1, 1.3 * k);
      ctx.beginPath();
      ctx.arc(x, y, aegisR + 2.5 * k, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // Diegetic readiness ticks around Pac-Man for equipped active power slots (0-2, zero shadowBlur).
    if (game.mode !== 'classic' && game.state === 'playing') {
      const equipped = Array.isArray(game.equippedAbilities) ? game.equippedAbilities : [];
      const readyList = [];
      for (let idx = 0; idx < equipped.length && idx < 2; idx++) {
        const slot = equipped[idx];
        if (!slot) continue;
        const ready =
          slot.id === 'dash' && slot.charges !== undefined
            ? slot.charges > 0
            : (slot.charge || 0) >= 100;
        if (!ready) continue;
        const def = ABILITY_DEFS[slot.id];
        readyList.push({
          color: (def && def.color) || (idx === 0 ? '#3ff2ff' : '#ff8a3d'),
          start: idx === 0 ? -Math.PI * 0.82 : -Math.PI * 0.18,
        });
      }
      if (readyList.length) {
        const arcR = R + (game.shield > 0 ? 9.5 : 5.8) * k;
        const pulse = 0.55 + 0.3 * Math.sin(t * 7);
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(1.5, 2.1 * k);
        for (const item of readyList) {
          ctx.strokeStyle = item.color;
          ctx.beginPath();
          ctx.arc(x, y, arcR, item.start, item.start + 0.65);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Frenzy: orbiting sparks.
    if (frenzy) {
      const colors = ['#ffe14a', '#ff5fe0', '#3ff2ff'];
      for (let i = 0; i < 3; i++) {
        const a = t * 5.2 + (i / 3) * TAU;
        const rad = (17 + Math.sin(t * 8 + i) * 2.5) * k;
        const px = x + Math.cos(a) * rad;
        const py = y + Math.sin(a) * rad;
        const col = colors[(i + Math.floor(t * 6)) % 3];
        this.drawGlow(ctx, col, px, py, 9 * k, 0.75, true);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(px, py, 1.9 * k, 0, TAU);
        ctx.fill();
      }
    }

    // Crystal status auras: gold fever, time bubble, magnet field, haste.
    if (game.feverTimer > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = withAlpha('#ffd23f', 0.5 + 0.2 * Math.sin(t * 9));
      ctx.lineWidth = 1.4 * k;
      ctx.beginPath();
      ctx.arc(x, y, R + 5 * k + Math.sin(t * 7) * 1.2 * k, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    if (game.slowTimer > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const bubbleR = R + 8 * k;
      const bub = ctx.createRadialGradient(x, y, R, x, y, bubbleR + 4 * k);
      bub.addColorStop(0, 'rgba(90, 220, 255, 0)');
      bub.addColorStop(0.72, 'rgba(90, 220, 255, 0.16)');
      bub.addColorStop(1, 'rgba(180, 245, 255, 0)');
      ctx.fillStyle = bub;
      ctx.beginPath();
      ctx.arc(x, y, bubbleR + 4 * k, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = withAlpha('#9fefff', 0.65);
      ctx.lineWidth = 1.2 * k;
      ctx.beginPath();
      ctx.arc(x, y, bubbleR + Math.sin(t * 3.2) * 1.1 * k, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    const magnetRadius = game.getMagnetRadius();
    if (magnetRadius > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const rr = magnetRadius * this.tile;
      ctx.setLineDash([5 * k, 7 * k]);
      ctx.lineDashOffset = -t * 26;
      ctx.strokeStyle = withAlpha('#9f7dff', 0.38);
      ctx.lineWidth = 1.3 * k;
      ctx.beginPath();
      ctx.arc(x, y, rr, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    if (game.hasteTimer > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = withAlpha('#7dfcff', 0.6);
      ctx.lineWidth = 1.3 * k;
      ctx.lineCap = 'round';
      const back = Math.atan2(-pac.dir.y, -pac.dir.x || 1);
      for (let i = 0; i < 3; i++) {
        const off = (i - 1) * 0.32;
        const rad = (R + 6 + i * 3) * k;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(back + off) * rad, y + Math.sin(back + off) * rad);
        ctx.lineTo(x + Math.cos(back + off) * (rad + 7 * k), y + Math.sin(back + off) * (rad + 7 * k));
        ctx.stroke();
      }
      ctx.restore();
    }
    // "Ostatni Kęs": shrinking grace window after the final pellet.
    if ((game.lastBiteTimer || 0) > 0) {
      const ratio = clamp01(game.lastBiteTimer / 3);
      ctx.save();
      ctx.strokeStyle = withAlpha('#ff7a3d', 0.85);
      ctx.lineWidth = 2 * k;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(x, y, R + 8.5 * k, -Math.PI / 2, -Math.PI / 2 + TAU * ratio);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawPacMotif(ctx, look, x, y, R, angle, t, k) {
    if (!look || !look.motif || look.motif === 'classic' || look.motif === 'chomp') return;
    ctx.save();
    ctx.translate(x, y);
    if (look.motif === 'antenna') {
      ctx.rotate(angle);
      const baseX = -R * 0.14;
      const tipX = -R * 0.3;
      const tipY = -R * 1.42;
      ctx.strokeStyle = 'rgba(255,255,255,0.78)';
      ctx.lineWidth = Math.max(1.4, 1.8 * k);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(baseX, -R * 0.86);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      ctx.fillStyle = look.accent;
      ctx.beginPath();
      ctx.arc(tipX, tipY, R * 0.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(tipX - R * 0.05, tipY - R * 0.05, R * 0.06, 0, TAU);
      ctx.fill();
    } else if (look.motif === 'wisp') {
      ctx.rotate(angle);
      for (let i = 0; i < 3; i++) {
        const drift = Math.sin(t * 4.2 + i * 1.9);
        const wx = -R * (1.05 + i * 0.42) - drift * R * 0.14;
        const wy = Math.sin(t * 3.1 + i * 1.5) * R * (0.34 + i * 0.14);
        const wr = Math.max(1, R * (0.2 - i * 0.035));
        ctx.fillStyle = withAlpha(i === 1 ? look.accent : look.pac, 0.5 - i * 0.12);
        ctx.beginPath();
        ctx.arc(wx, wy, wr, 0, TAU);
        ctx.fill();
      }
    } else if (look.motif === 'orbit') {
      for (let i = 0; i < 3; i++) {
        const a = t * 2.1 + (i / 3) * TAU;
        const rad = R * 1.42;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        const s = R * 0.22;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(a + Math.PI / 2);
        ctx.fillStyle = i === 0 ? look.accent : withAlpha(look.accent, i === 1 ? 0.85 : 0.68);
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.72, 0);
        ctx.lineTo(0, s);
        ctx.lineTo(-s * 0.72, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    } else if (look.motif === 'prism') {
      for (let i = 0; i < 3; i++) {
        const a = -t * 1.7 + (i / 3) * TAU + 0.35;
        const rad = R * (1.34 + (i % 2) * 0.16);
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        const s = R * (0.24 - i * 0.04);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(t * 2.6 + i * 1.3);
        ctx.fillStyle = i === 0 ? look.accent : i === 1 ? look.hi : look.pac;
        ctx.globalAlpha = i === 0 ? 0.95 : 0.75;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.9, s * 0.72);
        ctx.lineTo(-s * 0.9, s * 0.72);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  updateTrail(dt, game, fx) {
    if (game.paused || game.state !== 'playing') return;
    const style = this.trailStyle || TRAIL_STYLES['trail-classic'];
    const isCustomTrail = style.kind !== 'glow';
    const active = game.frenzyTimer > 0 || (isCustomTrail && game.pac.moving);
    if (!active || !game.pac.moving) {
      this.trailAcc = 0;
      return;
    }
    this.trailAcc += dt;
    const pal = this.cosmeticPalette || COSMETIC_PALETTE_COLORS.default;
    const look = characterLookFor(game.character, pal);
    const colors = style.colors
      ? style.colors
      : game.frenzyTimer > 0
        ? ['#ffe14a', '#ff8a3d', '#ff5fe0', '#7c6bff', '#3ff2ff']
        : [look.trail, look.glow, look.accent];
    const step = game.frenzyTimer > 0 ? Math.min(style.interval, 0.04) : Math.max(style.interval, 0.028);
    const k = this.scale;
    while (this.trailAcc >= step) {
      this.trailAcc -= step;
      const pos = this.w2s(game.pac.x, game.pac.y);
      const color = colors[Math.floor(this.time * 10 + this.trailAcc * 100) % colors.length];
      if (style.kind === 'spark') {
        fx.burst(pos.x, pos.y, {
          count: style.count || 2,
          color,
          colors,
          speed: [18 * k, 64 * k],
          size: [1.5 * k, (style.size || 2.6) * k],
          life: [0.22, style.life || 0.36],
          drag: 2.8,
        });
      } else {
        fx.afterimage(pos.x, pos.y, (style.size || 10.8) * k, color, style.life || 0.28);
        if (style.kind === 'comet' || game.frenzyTimer > 0) {
          if (Math.random() < (style.kind === 'comet' ? 0.75 : 0.6)) {
            fx.burst(pos.x, pos.y, {
              count: 1,
              color,
              colors,
              speed: [12 * k, 46 * k],
              size: [1.4 * k, 2.8 * k],
              life: [0.22, 0.48],
              drag: 2.6,
            });
          }
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // In-canvas announcements (transient: ready banner, level clear, START!)
  // -------------------------------------------------------------------------
  drawPowerZones(ctx, game) {
    const zones = game && Array.isArray(game.powerZones) ? game.powerZones : [];
    if (!zones.length) return;
    const t = this.time;
    const k = this.scale;
    ctx.save();
    for (const z of zones) {
      if (!z) continue;
      const p = this.w2s(z.x, z.y);
      const radiusPx = Math.max(14, (z.r || 2) * this.tile);
      const ratio = z.maxTimer > 0 ? clamp01(z.timer / z.maxTimer) : 1;
      if (z.kind === 'decoy') {
        const pulse = 0.88 + 0.12 * Math.sin(t * 9);
        ctx.globalAlpha = 0.35 + 0.35 * ratio;
        ctx.strokeStyle = '#3ff2ff';
        ctx.lineWidth = 2 * k;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radiusPx * 0.65 * pulse, 0, TAU);
        ctx.stroke();
        // Hologram Pac-Man silhouette outline
        ctx.fillStyle = withAlpha('#3ff2ff', 0.24 * ratio);
        ctx.strokeStyle = withAlpha('#9ff7ff', 0.85 * ratio);
        ctx.lineWidth = 1.6 * k;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.arc(p.x, p.y, 9.5 * k, 0.35, TAU - 0.35);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (z.kind === 'gravity') {
        ctx.globalAlpha = 0.25 + 0.4 * ratio;
        ctx.strokeStyle = '#b58cff';
        ctx.lineWidth = 2 * k;
        ctx.setLineDash([7 * k, 6 * k]);
        ctx.lineDashOffset = -t * 42;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radiusPx, 0, TAU);
        ctx.stroke();
        ctx.strokeStyle = '#ff4fd8';
        ctx.lineWidth = 1.6 * k;
        ctx.lineDashOffset = t * 56;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radiusPx * 0.58, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.restore();
  }

  drawActiveBeam(ctx, game) {
    const beam = game && game.activeBeam;
    if (!beam || (beam.timer || 0) <= 0) return;
    const ratio = beam.maxTimer > 0 ? clamp01(beam.timer / beam.maxTimer) : 1;
    const p0 = this.w2s(beam.x0, beam.y0);
    const p1 = this.w2s(beam.x1, beam.y1);
    const col = beam.color || '#ff6b3d';
    const k = this.scale;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    // Outer translucent glow stroke (flat, zero shadowBlur)
    ctx.globalAlpha = ratio * 0.42;
    ctx.strokeStyle = col;
    ctx.lineWidth = (14 + ratio * 6) * k;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
    // Crisp hot core
    ctx.globalAlpha = ratio * 0.92;
    ctx.strokeStyle = '#fff9d6';
    ctx.lineWidth = (4 + ratio * 3) * k;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
    ctx.restore();
  }

  drawBanner(ctx, game, biome) {
    const t = this.time;
    const mode = game.mode || 'roguelite';
    const lng = this.lang === 'pl' ? 'pl' : 'en';
    const L = (pl, en) => (lng === 'pl' ? pl : en);
    const loc = (kind, entry, field) => localizedEntry(lng, kind, entry, field);
    const biomeName = loc('biomes', biome, 'name');
    const biomeTag = loc('biomes', biome, 'tagline');
    if (game.state === 'ready') {
      const phaseA = game.readyTimer > 1.05;
      const mutator = game.mutator;
      const meta = typeof game.getLevelMeta === 'function' ? game.getLevelMeta() : null;
      const bossKind = meta
        ? meta.bossKind
        : isBossLevel(game.level)
          ? 'boss'
          : isMiniBossLevel(game.level)
            ? 'miniboss'
            : null;
      const isBossFight = mode === 'bossrush' || !!bossKind;
      const bossLabel = bossKind === 'miniboss' ? 'MINI-BOSS' : 'BOSS';
      const bossName = meta && meta.bossName
        ? loc('ghosts', { id: (meta && meta.bossId) || '', name: meta.bossName }, 'name')
        : null;
      const ghostCount = game.ghostCount || game.ghosts.length;
      let kicker;
      if (mode === 'bossrush') {
        const stage = (meta && meta.bossrushStage) || game.bossrushStage || 1;
        kicker = `BOSS RUSH  •  ${L('ETAP', 'STAGE')} ${stage}  •  ${biomeName}  •  BOSS`;
      } else if (mode === 'classic') {
        kicker = `${L('KLASYK', 'CLASSIC')}  •  ${L('PLANSZA', 'BOARD')} ${game.level}  •  ${biomeName}`;
      } else {
        kicker = `${L('FALA', 'WAVE')} ${game.level}  •  ${biomeName}  •  ${L('CYKL', 'CYCLE')} ${game.cycle || 1}${isBossFight ? `  •  ${bossLabel}` : ''}`;
      }
      const title = phaseA ? biomeName : L('GOTOWY?', 'READY?');
      const sub = phaseA
        ? mode === 'bossrush' && bossName
          ? L(`${bossName} — boss etapu  •  ${ghostCount} wrogów`, `${bossName} — stage boss  •  ${ghostCount} enemies`)
          : isBossFight && bossName
            ? L(`${bossName} — ${bossLabel.toLowerCase()}  •  ${ghostCount} duchów`, `${bossName} — ${bossLabel.toLowerCase()}  •  ${ghostCount} ghosts`)
            : L(`${biomeTag}  •  ${ghostCount} duchów`, `${biomeTag}  •  ${ghostCount} ghosts`)
        : mode === 'classic'
          ? L('Zbierz wszystkie kropki i przetrwaj falę', 'Eat every dot and survive the wave')
          : mode === 'bossrush'
            ? L('Pokonaj bossa, aby przejść do kolejnego etapu', 'Defeat the boss to advance to the next stage')
            : isBossFight
              ? bossKind === 'miniboss'
                ? L('Mini-boss strzeże tej fali — uważaj na jego sztuczki', 'A mini-boss guards this wave — watch out for its tricks')
                : L('Boss strzeże tej fali — zdejmij pancerz w Mocy lub Szałie', 'A boss guards this wave — strip its armour during Power or Frenzy')
              : mutator
                ? L(`Zakłócenie: ${loc('mutators', mutator, 'name')} — ${loc('mutators', mutator, 'desc')}`, `Mutator: ${loc('mutators', mutator, 'name')} — ${loc('mutators', mutator, 'desc')}`)
                : L('Zbierz kropki i przetrwaj falę', 'Eat dots and survive the wave');
      const accent = phaseA
        ? biome.accent
        : isBossFight
          ? bossKind === 'miniboss' || mode === 'bossrush'
            ? '#ff9f6a'
            : '#ff5f7a'
          : '#ffe14a';
      const pulse = phaseA ? 1 : 0.92 + 0.08 * Math.abs(Math.sin(t * 7.5));

      const w = Math.min(452, VIEW_W - 70);
      const h = 128;
      const x = (VIEW_W - w) / 2;
      const y = VIEW_H * 0.435 - h / 2;

      ctx.save();
      // Backdrop pane (flat ink with accent border; no blur pass).
      roundedRectPath(ctx, x, y, w, h, 22);
      const bg = ctx.createLinearGradient(x, y, x + w, y + h);
      bg.addColorStop(0, 'rgba(12, 8, 36, 0.94)');
      bg.addColorStop(1, 'rgba(4, 4, 18, 0.9)');
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.strokeStyle = withAlpha(accent, 0.62);
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Corner accents.
      ctx.strokeStyle = withAlpha(accent, 0.95);
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      const bk = 18;
      for (const [sx, sy, dx, dy] of [
        [x + 12, y + 12, 1, 1],
        [x + w - 12, y + 12, -1, 1],
        [x + 12, y + h - 12, 1, -1],
        [x + w - 12, y + h - 12, -1, -1],
      ]) {
        ctx.beginPath();
        ctx.moveTo(sx + dx * bk, sy);
        ctx.lineTo(sx, sy);
        ctx.lineTo(sx, sy + dy * bk);
        ctx.stroke();
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Kicker.
      ctx.save();
      ctx.font = '700 11px "Space Mono", ui-monospace, monospace';
      if ('letterSpacing' in ctx) ctx.letterSpacing = '2.6px';
      ctx.fillStyle = withAlpha(accent, 0.95);
      ctx.fillText(kicker, VIEW_W / 2, y + 28);
      ctx.restore();

      // Title: printed offset shadow + gradient fill.
      ctx.save();
      ctx.translate(VIEW_W / 2, y + 66);
      ctx.scale(pulse, pulse);
      ctx.font = '400 28px Bungee, "Saira Condensed", sans-serif';
      const titleGrad = ctx.createLinearGradient(-160, -18, 160, 18);
      titleGrad.addColorStop(0, '#ffffff');
      titleGrad.addColorStop(0.45, biome.wallCore);
      titleGrad.addColorStop(1, accent);
      ctx.fillStyle = 'rgba(4, 6, 16, 0.85)';
      ctx.fillText(title, 2.5, 3);
      ctx.fillStyle = titleGrad;
      ctx.fillText(title, 0, 0);
      ctx.restore();

      // Subtitle (fall back to a compact font for longer mutator copy).
      const subSize = sub.length > 54 ? 11.5 : 14;
      ctx.font = `700 ${subSize}px "Saira Condensed", "Segoe UI", sans-serif`;
      ctx.fillStyle = mutator && !phaseA ? '#ffd6f6' : 'rgba(232, 238, 255, 0.78)';
      ctx.fillText(sub, VIEW_W / 2, y + 98, w - 44);

      // Countdown bar.
      const ratio = clamp01(game.readyTimer / 1.9);
      const barW = w - 72;
      const barX = x + 36;
      const barY = y + h - 13;
      roundedRectPath(ctx, barX, barY, barW, 3, 1.5);
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fill();
      roundedRectPath(ctx, barX, barY, Math.max(3, barW * ratio), 3, 1.5);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.restore();
      return;
    }

    if (game.state === 'levelclear') {
      const hasDraft = mode !== 'classic' && mode !== 'bossrush';
      const bonus = Math.round((500 + game.level * 150) * (game.stats.levelBonusMult || 1));
      const cycleBonus = hasDraft && game.level % 6 === 0 ? 1000 + (game.cycle || 1) * 250 : 0;
      const pulse = 0.95 + 0.05 * Math.abs(Math.sin(t * 6));
      const accent = '#ffe14a';
      const accent2 = '#ff5fd8';
      const clearTitle = mode === 'bossrush'
        ? L('BOSS POKONANY!', 'BOSS DEFEATED!')
        : L('PLANSZA CZYSTA!', 'BOARD CLEAR!');

      const w = Math.min(460, VIEW_W - 70);
      const h = 132;
      const x = (VIEW_W - w) / 2;
      const y = VIEW_H * 0.435 - h / 2;

      ctx.save();
      // Backdrop pane.
      roundedRectPath(ctx, x, y, w, h, 22);
      const bg = ctx.createLinearGradient(x, y, x + w, y + h);
      bg.addColorStop(0, 'rgba(26, 14, 44, 0.95)');
      bg.addColorStop(1, 'rgba(7, 5, 22, 0.92)');
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.strokeStyle = withAlpha(accent, 0.65);
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Corner accents.
      const bk = 18;
      for (const [sx, sy, dx, dy, col] of [
        [x + 12, y + 12, 1, 1, accent],
        [x + w - 12, y + 12, -1, 1, accent2],
        [x + 12, y + h - 12, 1, -1, accent2],
        [x + w - 12, y + h - 12, -1, -1, accent],
      ]) {
        ctx.strokeStyle = withAlpha(col, 0.95);
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx + dx * bk, sy);
        ctx.lineTo(sx, sy);
        ctx.lineTo(sx, sy + dy * bk);
        ctx.stroke();
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Kicker.
      ctx.save();
      ctx.font = '700 11px "Space Mono", ui-monospace, monospace';
      if ('letterSpacing' in ctx) ctx.letterSpacing = '2.8px';
      ctx.fillStyle = withAlpha('#ffd6f6', 0.95);
      ctx.fillText(L(`FALA ${game.level} UKOŃCZONA  •  ${biomeName}`, `WAVE ${game.level} CLEARED  •  ${biomeName}`), VIEW_W / 2, y + 28);
      ctx.restore();

      // Title: printed offset shadow + gradient fill.
      ctx.save();
      ctx.translate(VIEW_W / 2, y + 64);
      ctx.scale(pulse, pulse);
      ctx.font = '400 27px Bungee, "Saira Condensed", sans-serif';
      const titleGrad = ctx.createLinearGradient(-190, -16, 190, 16);
      titleGrad.addColorStop(0, '#fffbd0');
      titleGrad.addColorStop(0.45, '#ffe14a');
      titleGrad.addColorStop(1, '#ff7be8');
      ctx.fillStyle = 'rgba(4, 6, 16, 0.85)';
      ctx.fillText(clearTitle, 2.5, 3);
      ctx.fillStyle = titleGrad;
      ctx.fillText(clearTitle, 0, 0);
      ctx.restore();

      // Bonus pill.
      ctx.font = '700 14px "Saira Condensed", "Segoe UI", sans-serif';
      ctx.fillStyle = '#8dffdc';
      let bonusLine;
      if (!hasDraft) {
        bonusLine = L(`+${bonus} PKT BONUSU`, `+${bonus} PTS BONUS`);
        if (mode === 'bossrush') {
          const stage = game.bossrushStage || 1;
          bonusLine += `  •  ${L('ETAP', 'STAGE')} ${stage}  •  ${biomeName}`;
        }
      } else if (cycleBonus > 0) {
        bonusLine = L(`+${bonus} PKT  •  CYKL +${cycleBonus}  •  WYBIERZ AUGMENT`, `+${bonus} PTS  •  CYCLE +${cycleBonus}  •  CHOOSE AN AUGMENT`);
      } else {
        bonusLine = L(`+${bonus} PKT BONUSU  •  WYBIERZ AUGMENT`, `+${bonus} PTS BONUS  •  CHOOSE AN AUGMENT`);
      }
      ctx.fillText(bonusLine, VIEW_W / 2, y + 97, w - 36);

      // Decorative energy bar.
      const barW = w - 72;
      const barX = x + 36;
      const barY = y + h - 13;
      roundedRectPath(ctx, barX, barY, barW, 3, 1.5);
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fill();
      const sweep = (t * 0.85) % 1.6;
      const segStart = clamp01(sweep - 0.35);
      const segEnd = clamp01(sweep);
      if (segEnd > 0) {
        const segGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
        segGrad.addColorStop(0, accent);
        segGrad.addColorStop(1, accent2);
        ctx.fillStyle = segGrad;
        roundedRectPath(
          ctx,
          barX + barW * segStart,
          barY,
          Math.max(3, barW * (segEnd - segStart)),
          3,
          1.5,
        );
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    if (game.state === 'playing' && game.playTime < 0.62) {
      const k = clamp01(game.playTime / 0.62);
      const alpha = k < 0.25 ? k / 0.25 : 1 - (k - 0.25) / 0.75;
      const scale = 1.18 - 0.18 * easeOutCubic(k);
      ctx.save();
      ctx.globalAlpha = clamp01(alpha);
      ctx.translate(VIEW_W / 2, VIEW_H * 0.44);
      ctx.scale(scale, scale);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '400 42px Bungee, "Saira Condensed", sans-serif';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(5, 3, 18, 0.85)';
      ctx.strokeText('START!', 0, 0);
      ctx.fillStyle = '#ffe14a';
      ctx.fillText('START!', 0, 0);
      ctx.restore();
    }
  }

  /**
   * Single pre-baked background + wall layer per biome, board size and exact
   * maze rows. Cuts full-screen offscreen blits from 2 to 1 per frame on every
   * non-shaking, non-mirrored frame.
   */
  getStaticLayer(biome, mazeRows) {
    const key = `${biome.id}:${this.cols}x${this.rowCount}:${this.dpr}`;
    const cached = this.staticLayerCache.get(key);
    if (cached && cached.rows === mazeRows) {
      this.staticLayerCache.delete(key);
      this.staticLayerCache.set(key, cached);
      return cached.canvas;
    }
    const dpr = this.dpr;
    const layer = document.createElement('canvas');
    layer.width = Math.round(VIEW_W * dpr);
    layer.height = Math.round(VIEW_H * dpr);
    const g = layer.getContext('2d', { alpha: false });
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.getBackgroundLayer(biome), 0, 0);
    g.drawImage(this.getWallLayer(biome, mazeRows), 0, 0);
    this.bakeBiomeAccents(g, biome, mazeRows, dpr);
    cacheSetLimited(this.staticLayerCache, key, { rows: mazeRows, canvas: layer }, 4);
    return layer;
  }

  bakeBiomeAccents(g, biome, mazeRows, dpr) {
    if (!biome || !Array.isArray(mazeRows)) return;
    g.save();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const col = withAlpha(biome.accent || '#3ff2ff', 0.24);
    g.fillStyle = col;
    g.strokeStyle = col;
    g.lineWidth = 1;
    const rows = mazeRows.length;
    const cols = mazeRows[0] ? mazeRows[0].length : 0;
    for (let r = 0; r < rows; r += 3) {
      const row = mazeRows[r];
      for (let c = 0; c < cols; c += 3) {
        if (row[c] !== '#') continue;
        const px = this.padX + (c + 0.5) * this.tile;
        const py = this.padY + (r + 0.5) * this.tile;
        if (biome.id === 'cathedral') {
          g.beginPath();
          g.moveTo(px, py - 2.4);
          g.lineTo(px + 2.4, py);
          g.lineTo(px, py + 2.4);
          g.lineTo(px - 2.4, py);
          g.closePath();
          g.fill();
        } else if (biome.id === 'reactor') {
          g.fillRect(px - 2.6, py - 0.8, 5.2, 1.6);
        } else if (biome.id === 'void') {
          g.beginPath();
          g.moveTo(px - 2.5, py);
          g.lineTo(px + 2.5, py);
          g.moveTo(px, py - 2.5);
          g.lineTo(px, py + 2.5);
          g.stroke();
        } else {
          g.beginPath();
          g.arc(px, py, 1.4, 0, TAU);
          g.fill();
        }
      }
    }
    g.restore();
  }

  drawOverchargeZone(ctx, game) {
    const z = game && game.overchargeZone;
    if (!z || (z.timer || 0) <= 0) return;
    const p = this.w2s(z.cx, z.cy);
    const half = (z.r || 3.5) * this.tile;
    const br = Math.min(18, half * 0.35);
    const pulse = 0.6 + 0.3 * Math.sin(this.time * 8);
    ctx.save();
    ctx.fillStyle = withAlpha('#ffd45c', 0.08);
    ctx.fillRect(p.x - half, p.y - half, half * 2, half * 2);
    ctx.strokeStyle = withAlpha('#ffd45c', pulse);
    ctx.lineWidth = 2.4 * this.scale;
    ctx.beginPath();
    // 4 crisp corner brackets
    ctx.moveTo(p.x - half, p.y - half + br);
    ctx.lineTo(p.x - half, p.y - half);
    ctx.lineTo(p.x - half + br, p.y - half);
    ctx.moveTo(p.x + half - br, p.y - half);
    ctx.lineTo(p.x + half, p.y - half);
    ctx.lineTo(p.x + half, p.y - half + br);
    ctx.moveTo(p.x + half, p.y + half - br);
    ctx.lineTo(p.x + half, p.y + half);
    ctx.lineTo(p.x + half - br, p.y + half);
    ctx.moveTo(p.x - half + br, p.y + half);
    ctx.lineTo(p.x - half, p.y + half);
    ctx.lineTo(p.x - half, p.y + half - br);
    ctx.stroke();
    ctx.font = `700 ${Math.round(12 * this.scale)}px "Space Mono", monospace`;
    ctx.fillStyle = '#ffe14a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('2×', p.x, p.y - half + 4);
    ctx.restore();
  }

  drawGoldCourier(ctx, game) {
    const c = game && game.goldCourier;
    if (!c || (c.timer || 0) <= 0) return;
    const p = this.w2s(c.x, c.y);
    const k = this.scale;
    const pulse = 0.85 + 0.15 * Math.sin(this.time * 12);
    ctx.save();
    ctx.strokeStyle = withAlpha('#ffd45c', 0.65);
    ctx.lineWidth = 1.8 * k;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 12.5 * k * pulse, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#ffd45c';
    ctx.strokeStyle = '#0b0a1f';
    ctx.lineWidth = 1.6 * k;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 8 * k);
    ctx.lineTo(p.x + 8 * k, p.y);
    ctx.lineTo(p.x, p.y + 8 * k);
    ctx.lineTo(p.x - 8 * k, p.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fffde2';
    ctx.beginPath();
    ctx.arc(p.x - 2 * k, p.y - 2 * k, 2.2 * k, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // Frame
  // -------------------------------------------------------------------------
  render(game, fx, dt = 0) {
    this.time += dt;
    this.updateTrail(dt, game, fx);

    const ctx = this.ctx;
    const biome = game.getBiome();
    this.updateGeometry(game.maze);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowBlur = 0;

    const mirror = !!(game.mutator && game.mutator.mods && game.mutator.mods.mirrorBoard);
    this.mirrorActive = mirror;
    const shake = fx.getShakeOffset();
    const flatStatic = !mirror && shake.x === 0 && shake.y === 0;

    if (flatStatic) {
      ctx.drawImage(this.getStaticLayer(biome, game.maze.rows), 0, 0, VIEW_W, VIEW_H);
    } else {
      this.drawBackground(ctx, biome);
    }

    ctx.save();
    if (!flatStatic) {
      ctx.translate(shake.x, shake.y);
      // "Lustrzany Labirynt": the whole scene is drawn mirrored; controls stay
      // screen-relative because main.js flips left/right before the engine.
      if (mirror) {
        ctx.translate(VIEW_W, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(this.getWallLayer(biome, game.maze.rows), 0, 0, VIEW_W, VIEW_H);
    }

    this.drawHazards(ctx, game);
    this.drawOverchargeZone(ctx, game);
    this.drawPellets(ctx, game, biome);
    this.drawFruit(ctx, game);
    this.drawGoldCourier(ctx, game);
    this.drawFakeShadows(ctx, game);
    this.drawPowerZones(ctx, game);
    this.drawActiveBeam(ctx, game);

    for (const ghost of game.ghosts) {
      this.drawGhost(ctx, ghost, game);
    }

    this.drawGuardBlocks(ctx, game);
    this.drawDoor(ctx, biome, game.maze);
    this.drawPac(ctx, game);
    fx.draw(ctx);
    ctx.restore();

    this.drawFog(ctx, game);
    this.drawFreezeFx(ctx, game);
    this.drawBanner(ctx, game, biome);
  }
}
