// Lightweight particle / juice layer. All coordinates are logical canvas
// pixels (see VIEW_W / VIEW_H). Glow sprites are pre-rendered per colour so
// hundreds of additive particles stay cheap.
import { VIEW_W, VIEW_H } from './constants.js';

function hexToRgb(hex) {
  if (typeof hex !== 'string') return [255, 255, 255];
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((ch) => ch + ch).join('');
  const num = parseInt(h, 16);
  if (Number.isNaN(num)) return [255, 255, 255];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

export class FX {
  constructor() {
    this.particles = [];
    this.tracers = [];
    this.rings = [];
    this.texts = [];
    this.afterimages = [];
    this.flash = null;
    this.shake = 0;
    this.time = 0;
    this.sprites = new Map();
    this._dragFactorCache = new Map();
  }

  clear() {
    this.particles.length = 0;
    this.tracers.length = 0;
    this.rings.length = 0;
    this.texts.length = 0;
    this.afterimages.length = 0;
    this.flash = null;
    this.shake = 0;
  }

  getSprite(color) {
    if (this.sprites.has(color)) return this.sprites.get(color);
    const size = 64;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    const [r, gr, b] = hexToRgb(color);
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.18, `rgba(${r},${gr},${b},1)`);
    grad.addColorStop(0.42, `rgba(${r},${gr},${b},0.55)`);
    grad.addColorStop(0.72, `rgba(${r},${gr},${b},0.15)`);
    grad.addColorStop(1, `rgba(${r},${gr},${b},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    this.sprites.set(color, c);
    return c;
  }

  addShake(amount) {
    this.shake = Math.min(26, Math.max(this.shake, amount));
  }

  setFlash(color = '#ffffff', alpha = 0.35, decay = 3.2) {
    this.flash = { color, alpha, decay };
  }

  addParticle(p) {
    if (this.particles.length > 720) this.particles.shift();
    this.particles.push(p);
  }

  burst(x, y, opts = {}) {
    const {
      count = 12,
      color = '#ffffff',
      colors = null,
      speed = [50, 180],
      size = [2, 5],
      life = [0.32, 0.68],
      gravity = 0,
      drag = 2.4,
      angle = null,
      spread = Math.PI * 2,
      shrink = true,
    } = opts;
    for (let i = 0; i < count; i++) {
      const a = angle === null ? Math.random() * Math.PI * 2 : angle + (Math.random() - 0.5) * spread;
      const sp = speed[0] + Math.random() * (speed[1] - speed[0]);
      const lf = life[0] + Math.random() * (life[1] - life[0]);
      const col = colors ? colors[Math.floor(Math.random() * colors.length)] : color;
      this.addParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: size[0] + Math.random() * (size[1] - size[0]),
        life: lf,
        maxLife: lf,
        color: col,
        gravity,
        drag,
        shrink,
      });
    }
  }

  sparkle(x, y, color = '#ffe14a', count = 6) {
    this.burst(x, y, {
      count,
      color,
      speed: [25, 95],
      size: [1.6, 3.6],
      life: [0.3, 0.6],
      drag: 3.2,
    });
  }

  tracer(sx, sy, ex, ey, opts = {}) {
    const { color = '#9ff4ff', life = 0.26, size = 3.4, width = 2.2 } = opts;
    if (this.tracers.length > 80) this.tracers.shift();
    this.tracers.push({ sx, sy, ex, ey, color, life, maxLife: life, size, width });
  }

  ring(x, y, opts = {}) {
    const { color = '#ffe14a', radius = 90, life = 0.5, width = 3.2, delay = 0 } = opts;
    if (this.rings.length > 48) this.rings.shift();
    this.rings.push({ x, y, color, radius, life, maxLife: life, width, delay });
  }

  text(x, y, text, opts = {}) {
    const {
      color = '#ffe14a',
      size = 18,
      life = 0.95,
      vy = -32,
      pop = true,
      weight = 800,
    } = opts;
    if (this.texts.length > 40) this.texts.shift();
    this.texts.push({ x, y, text, color, size, life, maxLife: life, vy, pop, weight });
  }

  afterimage(x, y, size, color = '#ffe14a', life = 0.24) {
    if (this.afterimages.length > 60) this.afterimages.shift();
    this.afterimages.push({ x, y, size, color, life, maxLife: life });
  }

  update(dt) {
    this.time += dt;

    if (this.shake > 0) {
      this.shake *= Math.exp(-dt * 6.5);
      if (this.shake < 0.06) this.shake = 0;
    }

    if (this.flash) {
      this.flash.alpha -= dt * this.flash.decay;
      if (this.flash.alpha <= 0) this.flash = null;
    }

    const dragFactorCache = this._dragFactorCache;
    if (this.particles.length > 0) dragFactorCache.clear();
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      let factor = dragFactorCache.get(p.drag);
      if (factor === undefined) {
        factor = Math.exp(-p.drag * dt);
        dragFactorCache.set(p.drag, factor);
      }
      p.vx *= factor;
      p.vy = p.vy * factor + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) this.tracers.splice(i, 1);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const ring = this.rings[i];
      if (ring.delay > 0) {
        ring.delay -= dt;
        continue;
      }
      ring.life -= dt;
      if (ring.life <= 0) this.rings.splice(i, 1);
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.texts.splice(i, 1);
        continue;
      }
      t.y += t.vy * dt;
      t.vy *= Math.exp(-dt * 1.8);
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const a = this.afterimages[i];
      a.life -= dt;
      if (a.life <= 0) this.afterimages.splice(i, 1);
    }
  }

  getShakeOffset() {
    if (this.shake <= 0) return { x: 0, y: 0 };
    const t = this.time * 73;
    return {
      x: Math.sin(t * 1.13) * this.shake * 0.65 + Math.sin(t * 2.31) * this.shake * 0.35,
      y: Math.cos(t * 1.71) * this.shake * 0.6 + Math.sin(t * 2.97) * this.shake * 0.3,
    };
  }

  draw(ctx) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // --- Afterimages (additive glow silhouettes) --------------------------
    ctx.globalCompositeOperation = 'lighter';
    for (const a of this.afterimages) {
      const k = clamp01(a.life / a.maxLife);
      const sprite = this.getSprite(a.color);
      const s = a.size * (2.4 + (1 - k) * 0.5);
      ctx.globalAlpha = k * 0.55;
      ctx.drawImage(sprite, a.x - s, a.y - s, s * 2, s * 2);
    }

    // --- Tracers -----------------------------------------------------------
    for (const tr of this.tracers) {
      const k = 1 - clamp01(tr.life / tr.maxLife);
      const eased = easeOutCubic(k);
      const x = tr.sx + (tr.ex - tr.sx) * eased;
      const y = tr.sy + (tr.ey - tr.sy) * eased;
      const tx = tr.sx + (tr.ex - tr.sx) * Math.max(0, eased - 0.3);
      const ty = tr.sy + (tr.ey - tr.sy) * Math.max(0, eased - 0.3);
      ctx.globalAlpha = Math.sin(Math.min(1, k * 1.15) * Math.PI) * 0.85;
      ctx.strokeStyle = tr.color;
      ctx.lineWidth = tr.width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(x, y);
      ctx.stroke();
      const sprite = this.getSprite(tr.color);
      const s = tr.size * 2.4;
      ctx.drawImage(sprite, x - s, y - s, s * 2, s * 2);
    }

    // --- Rings -------------------------------------------------------------
    for (const ring of this.rings) {
      if (ring.delay > 0) continue;
      const k = 1 - clamp01(ring.life / ring.maxLife);
      const eased = easeOutCubic(k);
      const radius = Math.max(1, ring.radius * eased);
      const fade = 1 - k;
      const alpha = fade * 0.95;
      const lw = Math.max(0.4, ring.width * (1 - k * 0.7));
      ctx.strokeStyle = ring.color;
      ctx.lineCap = 'round';
      // Two flat strokes fake the old shadowBlur halo without a blur pass:
      // a wide translucent ring plus the crisp core stroke.
      ctx.globalAlpha = alpha * 0.28;
      ctx.lineWidth = lw * 3.4;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = alpha;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // --- Particles ---------------------------------------------------------
    for (const p of this.particles) {
      const k = clamp01(p.life / p.maxLife);
      const sprite = this.getSprite(p.color);
      const size = p.shrink ? p.size * (0.35 + 0.65 * k) : p.size;
      const s = size * 2.6;
      ctx.globalAlpha = Math.min(1, k * 1.4);
      ctx.drawImage(sprite, p.x - s, p.y - s, s * 2, s * 2);
    }

    // --- Floating texts ----------------------------------------------------
    ctx.globalCompositeOperation = 'source-over';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(5, 3, 18, 0.9)';
    for (const t of this.texts) {
      const k = clamp01(t.life / t.maxLife);
      const age = 1 - k;
      const pop = t.pop ? 1 + 0.35 * Math.max(0, 1 - age / 0.18) : 1;
      const alpha = k < 0.32 ? k / 0.32 : 1;
      const fontStr = `400 ${t.size}px Bungee, "Saira Condensed", sans-serif`;
      if (t._cachedFont !== fontStr) {
        ctx.font = fontStr;
        t._cachedFont = fontStr;
        t._cachedWidth = ctx.measureText(t.text).width;
      } else {
        ctx.font = fontStr;
      }
      ctx.save();
      ctx.globalAlpha = alpha;
      // Keep floating labels inside the canvas even when Pac-Man hugs an edge
      // (e.g. eating a power pellet in the outer corridor).
      const halfW = (t._cachedWidth * pop) / 2 + 6;
      const tx = halfW * 2 >= VIEW_W ? VIEW_W / 2 : Math.max(halfW, Math.min(VIEW_W - halfW, t.x));
      const ty = Math.max(t.size * pop + 4, Math.min(VIEW_H - 8, t.y));
      ctx.translate(tx, ty);
      ctx.scale(pop, pop);
      ctx.lineWidth = Math.max(3, t.size * 0.22);
      // Crisp ink outline + flat colour fill (no shadowBlur pass per label).
      ctx.strokeText(t.text, 0, 0);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();

    // --- Full-screen flash --------------------------------------------------
    if (this.flash) {
      ctx.save();
      ctx.globalAlpha = clamp01(this.flash.alpha);
      ctx.fillStyle = this.flash.color;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.restore();
    }
  }
}
