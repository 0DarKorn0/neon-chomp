// NEON CHOMP — visual regression sweep (zero dependencies).
//
// Opens the real game in headless Chrome / Chromium through the DevTools
// Protocol at six desktop viewports (1024x768 up to 2560x1440) and checks
// that the menu, HUD and every v1.2 overlay stay inside the viewport without
// horizontal overflow or console errors. Screenshots land in e2e-shots/.
//
// Usage: npm run visual
//   CHROME_PATH=/path/to/chrome   override browser binary
//   VISUAL_HEADFUL=1              show the browser window
//   VISUAL_VIEWPORTS=1024x768,1920x1080  limit the sweep while iterating
//   VISUAL_OUT=/some/dir          screenshot directory (default: e2e-shots)
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStaticServer } from '../server.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = process.env.VISUAL_OUT ? path.resolve(process.env.VISUAL_OUT) : path.join(ROOT, 'e2e-shots');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const VIEWPORTS = [
  { name: '1024x768', width: 1024, height: 768 },
  { name: '1280x720', width: 1280, height: 720 },
  { name: '1440x900', width: 1440, height: 900 },
  { name: '1600x900', width: 1600, height: 900 },
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: '2560x1440', width: 2560, height: 1440 },
];

// ---------------------------------------------------------------------------
// Minimal RFC 6455 client (text frames + ping/pong/close) on node:net
// ---------------------------------------------------------------------------
class RawWebSocket {
  constructor(socket) {
    this.socket = socket;
    this.buffer = Buffer.alloc(0);
    this.fragments = [];
    this.handlers = { message: [], close: [] };
    this.closed = false;
    socket.on('data', (chunk) => this._onData(chunk));
    socket.on('close', () => this._emitClose());
    socket.on('error', () => this._emitClose());
  }

  on(event, cb) {
    this.handlers[event].push(cb);
    return this;
  }

  _emitClose() {
    if (this.closed) return;
    this.closed = true;
    for (const cb of this.handlers.close) cb();
  }

  _onData(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    for (;;) {
      if (this.buffer.length < 2) return;
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let offset = 2;
      if (len === 126) {
        if (this.buffer.length < 4) return;
        len = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (this.buffer.length < 10) return;
        len = Number(this.buffer.readBigUInt64BE(2));
        offset = 10;
      }
      let mask = null;
      if (masked) {
        if (this.buffer.length < offset + 4) return;
        mask = this.buffer.subarray(offset, offset + 4);
        offset += 4;
      }
      if (this.buffer.length < offset + len) return;
      const payload = Buffer.from(this.buffer.subarray(offset, offset + len));
      this.buffer = this.buffer.subarray(offset + len);
      if (mask) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
      if (opcode === 0x8) {
        this.close();
        return;
      }
      if (opcode === 0x9) {
        this._sendFrame(0xa, payload);
        continue;
      }
      if (opcode === 0xa) continue;
      if (opcode === 0x1 || opcode === 0x2 || opcode === 0x0) {
        this.fragments.push(payload);
        if (fin) {
          const full = Buffer.concat(this.fragments);
          this.fragments = [];
          const text = full.toString('utf8');
          for (const cb of this.handlers.message) cb(text);
        }
      }
    }
  }

  _sendFrame(opcode, payload) {
    if (this.closed) return;
    const len = payload.length;
    let header;
    if (len < 126) {
      header = Buffer.alloc(2);
      header[1] = 0x80 | len;
    } else if (len < 65536) {
      header = Buffer.alloc(4);
      header[1] = 0x80 | 126;
      header.writeUInt16BE(len, 2);
    } else {
      header = Buffer.alloc(10);
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(len), 2);
    }
    header[0] = 0x80 | opcode;
    const mask = crypto.randomBytes(4);
    const maskedPayload = Buffer.alloc(len);
    for (let i = 0; i < len; i++) maskedPayload[i] = payload[i] ^ mask[i % 4];
    this.socket.write(Buffer.concat([header, mask, maskedPayload]));
  }

  send(text) {
    this._sendFrame(0x1, Buffer.from(String(text), 'utf8'));
  }

  close() {
    if (this.closed) return;
    try {
      this._sendFrame(0x8, Buffer.alloc(0));
    } catch {
      // already gone
    }
    this.socket.end();
    this.socket.destroy();
    this._emitClose();
  }
}

function openWebSocket(urlStr) {
  const url = new URL(urlStr);
  const host = url.hostname;
  const port = Number(url.port) || 80;
  const key = crypto.randomBytes(16).toString('base64');
  const requestPath = url.pathname + url.search;
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, host);
    let headerBuf = Buffer.alloc(0);
    const fail = (err) => {
      socket.destroy();
      reject(err);
    };
    socket.once('error', fail);
    socket.once('connect', () => {
      socket.write(
        `GET ${requestPath} HTTP/1.1\r\n` +
          `Host: ${host}:${port}\r\n` +
          'Upgrade: websocket\r\n' +
          'Connection: Upgrade\r\n' +
          `Sec-WebSocket-Key: ${key}\r\n` +
          'Sec-WebSocket-Version: 13\r\n\r\n',
      );
    });
    const onData = (chunk) => {
      headerBuf = Buffer.concat([headerBuf, chunk]);
      const idx = headerBuf.indexOf('\r\n\r\n');
      if (idx < 0) {
        if (headerBuf.length > 32768) fail(new Error('WebSocket handshake response too large'));
        return;
      }
      const head = headerBuf.subarray(0, idx).toString('utf8');
      const rest = headerBuf.subarray(idx + 4);
      socket.removeListener('data', onData);
      socket.removeListener('error', fail);
      if (!/^HTTP\/1\.1 101\b/.test(head)) {
        socket.destroy();
        reject(new Error(`WebSocket upgrade rejected: ${head.split('\r\n')[0]}`));
        return;
      }
      const ws = new RawWebSocket(socket);
      if (rest.length) ws._onData(rest);
      resolve(ws);
    };
    socket.on('data', onData);
  });
}

// ---------------------------------------------------------------------------
// Small CDP client
// ---------------------------------------------------------------------------
class CdpClient {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.problems = [];
    this.consoleLog = [];
    this.requests = [];
    ws.on('message', (text) => this._onMessage(text));
    ws.on('close', () => {
      for (const entry of this.pending.values()) entry.reject(new Error(`CDP socket closed during ${entry.method}`));
      this.pending.clear();
    });
  }

  _onMessage(text) {
    let msg;
    try {
      msg = JSON.parse(text);
    } catch {
      return;
    }
    if (msg.id) {
      const entry = this.pending.get(msg.id);
      if (!entry) return;
      this.pending.delete(msg.id);
      if (msg.error) entry.reject(new Error(`${entry.method}: ${msg.error.message}`));
      else entry.resolve(msg.result);
      return;
    }
    this._onEvent(msg.method, msg.params || {});
  }

  _onEvent(method, params) {
    if (method === 'Runtime.consoleAPICalled') {
      const text = params.args.map((a) => a.value ?? a.description ?? a.type).join(' ');
      this.consoleLog.push({ type: params.type, text });
      if (params.type === 'error') this.problems.push(`console.error: ${text}`);
      if (params.type === 'assert') this.problems.push(`console.assert: ${text}`);
    } else if (method === 'Runtime.exceptionThrown') {
      const d = params.exceptionDetails || {};
      this.problems.push(`exception: ${d.exception?.description || d.text || 'unknown'}`);
    } else if (method === 'Log.entryAdded') {
      const e = params.entry || {};
      if (e.level === 'error') {
        this.problems.push(`log.${e.source || 'other'}: ${e.text}${e.url ? ` (${e.url})` : ''}`);
      }
    } else if (method === 'Network.requestWillBeSent') {
      if (params.request && params.request.url) this.requests.push(params.request.url);
    }
    const cbs = this.listeners.get(method);
    if (cbs) for (const cb of cbs) cb(params);
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      if (this.ws.closed) {
        reject(new Error(`CDP socket closed before ${method}`));
        return;
      }
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject, method });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  on(method, cb) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(cb);
  }

  async evaluate(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
      userGesture: true,
    });
    if (res.exceptionDetails) {
      const desc = res.exceptionDetails.exception?.description || res.exceptionDetails.text;
      throw new Error(`page evaluate failed: ${desc}`);
    }
    return res.result ? res.result.value : undefined;
  }

  async waitFor(expression, { timeout = 8000, interval = 60, label = expression } = {}) {
    const start = Date.now();
    let last;
    for (;;) {
      try {
        last = await this.evaluate(expression);
        if (last) return last;
      } catch (err) {
        last = err.message;
      }
      if (Date.now() - start > timeout) {
        throw new Error(`timed out waiting for ${label} (last: ${JSON.stringify(last)})`);
      }
      await sleep(interval);
    }
  }
}

// ---------------------------------------------------------------------------
// Browser / server helpers
// ---------------------------------------------------------------------------
function findChrome() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const candidates = [];
  if (process.platform === 'win32') {
    const pf = process.env['ProgramFiles'] || 'C:/Program Files';
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:/Program Files (x86)';
    const local = process.env['LOCALAPPDATA'] || '';
    candidates.push(
      path.join(pf, 'Google/Chrome/Application/chrome.exe'),
      path.join(pf86, 'Google/Chrome/Application/chrome.exe'),
      path.join(local, 'Google/Chrome/Application/chrome.exe'),
      path.join(pf, 'Microsoft/Edge/Application/msedge.exe'),
      path.join(pf86, 'Microsoft/Edge/Application/msedge.exe'),
    );
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    );
  } else {
    candidates.push(
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/snap/bin/chromium',
      '/usr/bin/microsoft-edge',
    );
    const which = spawnSync('sh', ['-c', 'command -v google-chrome || command -v chromium || command -v chromium-browser'], {
      encoding: 'utf8',
    });
    const found = (which.stdout || '').trim().split(/\r?\n/)[0];
    if (found) candidates.push(found);
  }
  for (const candidate of candidates) {
    if (candidate && existsSync(candidate)) return candidate;
  }
  return null;
}

async function launchChrome() {
  const chrome = findChrome();
  if (!chrome) {
    throw new Error('Chrome/Chromium not found. Set CHROME_PATH to the browser executable.');
  }
  const profile = mkdtempSync(path.join(os.tmpdir(), 'neon-chomp-e2e-'));
  const args = [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--disable-dev-shm-usage',
    '--no-sandbox',
    '--hide-scrollbars',
    '--mute-audio',
    '--window-size=1440,900',
    'about:blank',
  ];
  if (process.env.E2E_HEADFUL === '1') args.shift();
  const proc = spawn(chrome, args, { stdio: 'ignore' });
  const killChrome = () => {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      try {
        proc.kill('SIGKILL');
      } catch {
        // already gone
      }
    }
  };
  try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    let debugPort = 0;
    for (let i = 0; i < 120; i++) {
      if (existsSync(portFile)) {
        const first = readFileSync(portFile, 'utf8').split(/\r?\n/)[0].trim();
        if (first) {
          debugPort = Number(first);
          if (debugPort) break;
        }
      }
      if (proc.exitCode !== null) throw new Error(`Chrome exited early with code ${proc.exitCode}`);
      await sleep(100);
    }
    if (!debugPort) throw new Error('Chrome did not expose a DevTools port');

    let page = null;
    for (let i = 0; i < 60; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
        const targets = await res.json();
        page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) break;
      } catch {
        // endpoint not ready yet
      }
      await sleep(100);
    }
    if (!page) throw new Error('Chrome exposed no page target');

    const ws = await openWebSocket(page.webSocketDebuggerUrl);
    const cdp = new CdpClient(ws);

    const close = async () => {
      ws.close();
      await sleep(120);
      killChrome();
      await sleep(120);
      try {
        rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 });
      } catch {
        // Windows may keep a lock briefly; temp dir is harmless.
      }
    };

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    await cdp.send('Network.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    return { cdp, close, chrome };
  } catch (err) {
    killChrome();
    try {
      rmSync(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    } catch {
      // ignore
    }
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Visual sweep
// ---------------------------------------------------------------------------
const OVERLAY_STATES = [
  { id: 'helpOverlay', open: 'btnHow', close: 'btnCloseHelp', shot: 'help' },
  { id: 'settingsOverlay', open: 'btnSettings', close: 'btnCloseSettings', shot: 'settings' },
  { id: 'achievementsOverlay', open: 'btnAchievements', close: 'btnCloseAchievements', shot: 'achievements' },
  { id: 'statsOverlay', open: 'btnStats', close: 'btnCloseStats', shot: 'stats' },
  { id: 'cosmeticsOverlay', open: 'btnCosmetics', close: 'btnCloseCosmetics', shot: 'cosmetics' },
  { id: 'tutorialOverlay', open: 'btnTutorial', close: 'btnTutorialSkip', shot: 'tutorial' },
];

function pickViewports() {
  const filter = (process.env.VISUAL_VIEWPORTS || '').trim();
  if (!filter) return VIEWPORTS;
  const wanted = new Set(filter.split(',').map((s) => s.trim()).filter(Boolean));
  const picked = VIEWPORTS.filter((v) => wanted.has(v.name) || wanted.has(v.width + 'x' + v.height));
  if (!picked.length) throw new Error('VISUAL_VIEWPORTS matched nothing (' + filter + ')');
  return picked;
}

// Measures the active overlay inside the page: no horizontal scroll, card
// inside the viewport horizontally, vertically reachable (scrollable if tall).
const OVERLAY_METRICS_EXPR = `((id) => {
  const overlay = document.getElementById(id);
  const card = overlay ? overlay.querySelector('.dialog-card') : null;
  if (!overlay || !card) return { missing: true, id };
  const o = overlay.getBoundingClientRect();
  const c = card.getBoundingClientRect();
  const scrollableY = ['auto', 'scroll'].includes(getComputedStyle(overlay).overflowY);
  return {
    id,
    hidden: overlay.hidden,
    vw: window.innerWidth,
    vh: window.innerHeight,
    overflowX: document.documentElement.scrollWidth - window.innerWidth,
    overlay: { left: o.left, right: o.right, top: o.top, bottom: o.bottom, scrollW: overlay.scrollWidth, clientW: overlay.clientWidth, scrollH: overlay.scrollHeight, clientH: overlay.clientHeight, scrollableY },
    card: { left: c.left, right: c.right, top: c.top, bottom: c.bottom, width: c.width, height: c.height },
    activeTag: document.activeElement ? document.activeElement.tagName : '',
  };
})`;

function assertOverlayFits(m, label) {
  assert.ok(!m.missing, label + ': overlay and .dialog-card exist');
  assert.equal(m.hidden, false, label + ': overlay visible');
  assert.ok(m.overflowX <= 1, label + ': page has no horizontal overflow (got ' + m.overflowX + 'px)');
  assert.ok(m.overlay.scrollW <= m.overlay.clientW + 1, label + ': overlay has no horizontal scroll (' + m.overlay.scrollW + ' > ' + m.overlay.clientW + ')');
  assert.ok(m.card.left >= -1, label + ': card left edge inside viewport (' + m.card.left.toFixed(1) + ')');
  assert.ok(m.card.right <= m.vw + 1, label + ': card right edge inside viewport (' + m.card.right.toFixed(1) + ' > ' + m.vw + ')');
  assert.ok(m.card.top >= -1, label + ': card top edge inside viewport (' + m.card.top.toFixed(1) + ')');
  const reachable = m.card.bottom <= m.vh + 1 || (m.overlay.scrollableY && m.overlay.scrollH + 1 >= m.card.bottom);
  assert.ok(reachable, label + ': card bottom reachable (' + m.card.bottom.toFixed(1) + ' vs vh ' + m.vh + ')');
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const server = createStaticServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  const baseUrl = 'http://127.0.0.1:' + port + '/index.html?debug=1';
  const viewports = pickViewports();
  const failures = [];
  let browser = null;

  try {
    browser = await launchChrome();
    const { cdp } = browser;

    const shot = async (fileName) => {
      const res = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(path.join(OUT_DIR, fileName + '.png'), Buffer.from(res.data, 'base64'));
    };

    for (const vp of viewports) {
      const label = vp.name;
      const problemsBefore = cdp.problems.length;
      try {
        await cdp.send('Emulation.setDeviceMetricsOverride', {
          width: vp.width,
          height: vp.height,
          deviceScaleFactor: 1,
          mobile: false,
        });
        await cdp.send('Page.navigate', { url: baseUrl });
        await cdp.waitFor('!!(window.__NEON_CHOMP__ && window.__NEON_CHOMP__.game && window.__NEON_CHOMP__.game.state === "menu")', {
          timeout: 15000,
          label: 'game boot ' + label,
        });
        // Deterministic fresh save so menu copy, continue button and shop state match.
        await cdp.evaluate('(() => { try { localStorage.removeItem("neon-chomp-save-v1"); } catch {} return true; })()');
        await cdp.send('Page.reload', { ignoreCache: true });
        await cdp.waitFor('!!(window.__NEON_CHOMP__ && window.__NEON_CHOMP__.game && window.__NEON_CHOMP__.game.state === "menu" && !document.getElementById("menuOverlay").hidden)', {
          timeout: 15000,
          label: 'game reload ' + label,
        });
        // Wait for the menuIn animation to finish before geometry assertions.
        await sleep(700);

        // --- Menu ---------------------------------------------------------
        const menu = await cdp.evaluate(`(() => {
          const E = window.__NEON_CHOMP__;
          const overlay = document.getElementById('menuOverlay');
          const content = overlay.querySelector('.menu-content');
          const c = content.getBoundingClientRect();
          const start = document.getElementById('btnStart').getBoundingClientRect();
          const best = overlay.querySelector('.menu-best').getBoundingClientRect();
          const asc = document.getElementById('ascDesc').getBoundingClientRect();
          const actions = overlay.querySelector('.menu-actions').getBoundingClientRect();
          return {
            vw: window.innerWidth,
            vh: window.innerHeight,
            docW: document.documentElement.scrollWidth,
            docH: document.documentElement.scrollHeight,
            hidden: overlay.hidden,
            content: { left: c.left, right: c.right, top: c.top, bottom: c.bottom, height: c.height },
            start: { top: start.top, bottom: start.bottom },
            best: { top: best.top, bottom: best.bottom },
            asc: { top: asc.top, bottom: asc.bottom, height: asc.height },
            actions: { top: actions.top, bottom: actions.bottom },
            zoom: getComputedStyle(content).zoom || '1',
            pauseDisabled: document.getElementById('btnPause').disabled,
            continueHidden: document.getElementById('btnContinue').hidden,
            sparks: document.getElementById('uiMenuSparks').textContent.trim(),
            state: E.game.state,
          };
        })()`);
        assert.equal(menu.hidden, false, label + ': menu visible');
        assert.equal(menu.state, 'menu', label + ': game in menu state');
        assert.ok(menu.docW - menu.vw <= 1, label + ': menu has no horizontal overflow (got ' + (menu.docW - menu.vw) + 'px)');
        assert.ok(menu.content.left >= -1 && menu.content.right <= menu.vw + 1, label + ': menu content horizontally inside viewport');
        assert.ok(menu.content.top >= -1, label + ': menu content top inside viewport (' + menu.content.top.toFixed(1) + ')');
        assert.ok(menu.content.bottom <= menu.vh + 1, label + ': menu fits viewport vertically (' + menu.content.bottom.toFixed(1) + ' > ' + menu.vh + ')');
        assert.ok(menu.start.top >= 0 && menu.start.bottom <= menu.vh + 1, label + ': start button reachable without scrolling');
        assert.equal(menu.pauseDisabled, true, label + ': pause disabled in menu');
        assert.equal(menu.continueHidden, true, label + ': continue hidden without saved run');
        await shot('visual-' + label + '-menu');

        // Expanded descriptions (Ascension 5 "SHORT FUSE") must not push the
        // actions or the best-score footer out of the window, and the menu
        // must not shift or rescale while descriptions change.
        await cdp.evaluate('(() => { const b = document.querySelectorAll("#ascSelect button")[5]; if (b) b.click(); return true; })()');
        await sleep(90);
        const expanded = await cdp.evaluate(`(() => {
          const overlay = document.getElementById('menuOverlay');
          const content = overlay.querySelector('.menu-content');
          const c = content.getBoundingClientRect();
          const best = overlay.querySelector('.menu-best').getBoundingClientRect();
          const start = document.getElementById('btnStart').getBoundingClientRect();
          const asc = document.getElementById('ascDesc').getBoundingClientRect();
          const actions = overlay.querySelector('.menu-actions').getBoundingClientRect();
          const o = overlay.getBoundingClientRect();
          const cab = document.querySelector('.cabinet').getBoundingClientRect();
          return {
            vh: window.innerHeight,
            docW: document.documentElement.scrollWidth,
            vw: window.innerWidth,
            overlay: { top: o.top, bottom: o.bottom, left: o.left, right: o.right, position: getComputedStyle(overlay).position },
            cabinet: { top: cab.top, bottom: cab.bottom, left: cab.left, right: cab.right },
            content: { top: c.top, bottom: c.bottom },
            best: { top: best.top, bottom: best.bottom },
            start: { top: start.top, bottom: start.bottom },
            asc: { top: asc.top, bottom: asc.bottom, height: asc.height },
            actions: { top: actions.top, bottom: actions.bottom },
            zoom: getComputedStyle(content).zoom || '1',
            scrollH: overlay.scrollHeight,
            clientH: overlay.clientHeight,
          };
        })()`);
        assert.ok(expanded.docW - expanded.vw <= 1, label + ': expanded menu has no horizontal overflow');
        assert.ok(expanded.content.top >= -1, label + ': expanded menu top visible (' + expanded.content.top.toFixed(1) + ')');
        assert.ok(expanded.best.bottom <= expanded.vh + 1, label + ': expanded menu footer inside viewport (' + expanded.best.bottom.toFixed(1) + ' > ' + expanded.vh + ')');
        assert.ok(expanded.start.bottom <= expanded.vh + 1, label + ': expanded menu start button inside viewport');
        const shift = (a, b) => Math.abs(a - b);
        assert.ok(shift(menu.actions.top, expanded.actions.top) <= 1, label + ': actions do not move when Ascension description changes');
        assert.ok(shift(menu.start.top, expanded.start.top) <= 1, label + ': start button does not move when Ascension description changes');
        assert.ok(shift(menu.best.top, expanded.best.top) <= 1, label + ': footer does not move when Ascension description changes');
        assert.ok(shift(menu.asc.height, expanded.asc.height) <= 1, label + ': Ascension description slot keeps its height');
        assert.equal(menu.zoom, expanded.zoom, label + ': menu scale is constant while interacting');
        // Hovering/selecting another capsule also uses its fixed-height slot.
        await cdp.evaluate('(() => { const s = document.querySelector("#characterList .character-slot[data-character=\\"collector\\"]"); if (s) s.dispatchEvent(new MouseEvent("click", { bubbles: true })); return true; })()');
        await sleep(70);
        const afterCapsule = await cdp.evaluate(`(() => {
          const r = (s) => document.querySelector(s).getBoundingClientRect();
          const content = document.querySelector('#menuOverlay .menu-content');
          return { start: r('#btnStart').top, actions: r('.menu-actions').top, best: r('.menu-best').top, zoom: getComputedStyle(content).zoom || '1' };
        })()`);
        assert.ok(shift(menu.start.top, afterCapsule.start) <= 1, label + ': start button does not move when capsule description changes');
        assert.ok(shift(menu.actions.top, afterCapsule.actions) <= 1, label + ': actions do not move when capsule description changes');
        assert.ok(shift(menu.best.top, afterCapsule.best) <= 1, label + ': footer does not move when capsule description changes');
        assert.equal(menu.zoom, afterCapsule.zoom, label + ': menu scale is constant when capsule description changes');
        if (vp.width >= 1200) {
          assert.equal(expanded.overlay.position, 'absolute', label + ': menu stays inside the arcade cabinet');
          assert.ok(expanded.overlay.left >= expanded.cabinet.left - 1 && expanded.overlay.right <= expanded.cabinet.right + 1, label + ': menu overlay inside cabinet horizontally');
          assert.ok(expanded.overlay.top >= expanded.cabinet.top - 1 && expanded.overlay.bottom <= expanded.cabinet.bottom + 1, label + ': menu overlay inside cabinet vertically');
          assert.ok(expanded.best.bottom <= expanded.overlay.bottom + 1, label + ': expanded footer stays inside the CRT screen');
          assert.ok(expanded.content.bottom <= expanded.overlay.bottom + 1, label + ': expanded content stays inside the CRT screen');
        }
        if (expanded.scrollH <= expanded.clientH + 1) {
          assert.ok(expanded.content.bottom <= expanded.vh + 1, label + ': expanded menu content inside viewport');
        }
        await shot('visual-' + label + '-menu-expanded');
        await cdp.evaluate('(() => { const b = document.querySelectorAll("#ascSelect button")[0]; if (b) b.click(); const s = document.querySelector("#characterList .character-slot[data-character=\\"classic\\"]"); if (s) s.dispatchEvent(new MouseEvent("click", { bubbles: true })); return true; })()');
        await sleep(70);

        // --- Overlays -----------------------------------------------------
        for (const st of OVERLAY_STATES) {
          await cdp.evaluate('(() => {' +
            'if (' + JSON.stringify(st.shot) + ' === "cosmetics") {' +
            '  const E = window.__NEON_CHOMP__;' +
            '  E.save.sparks = Math.max(E.save.sparks || 0, 145);' +
            '  E.save.ownedCosmetics = Array.from(new Set([...(E.save.ownedCosmetics || []), "ember", "frame-gold"]));' +
            '  E.save.equipped = Object.assign({}, E.save.equipped, { palette: "ember", frame: "frame-gold" });' +
            '  E.applyCosmetics();' +
            '  E.refreshMenu();' +
            '}' +
            'document.getElementById(' + JSON.stringify(st.open) + ').click();' +
            'return true;' +
            '})()');
          await sleep(140);
          const metrics = await cdp.evaluate(OVERLAY_METRICS_EXPR + '(' + JSON.stringify(st.id) + ')');
          assertOverlayFits(metrics, label + ' ' + st.shot);
          const cardFit = metrics.card.bottom <= metrics.vh + 1 ? 'fits' : 'scrolls';
          await shot('visual-' + label + '-' + st.shot);
          await cdp.evaluate('document.getElementById(' + JSON.stringify(st.close) + ').click()');
          await sleep(80);
          const closed = await cdp.evaluate('document.getElementById(' + JSON.stringify(st.id) + ').hidden');
          assert.equal(closed, true, label + ' ' + st.shot + ': closes back to menu');
          console.log('  ' + label + ' ' + st.shot.padEnd(12) + ' card ' + metrics.card.width.toFixed(0) + 'x' + metrics.card.height.toFixed(0) + ' (' + cardFit + ')');
        }

        // --- Inter-wave event overlay (synthetic altar offer) -------------
        const eventRendered = await cdp.evaluate(`(() => {
          const E = window.__NEON_CHOMP__;
          const offer = {
            id: 'altar',
            name: 'Ołtarz Przekleństw',
            icon: 'i-flame',
            color: '#ff8a3d',
            desc: 'Neonowy ołtarz wibruje od tłumionej energii. Coś chce zawrzeć z tobą układ — pytanie tylko, czy zapłata jest warta mocy.',
            choices: [
              { id: 'touch', label: 'Dotknij ołtarza', desc: 'Otrzymaj przekleństwo, 3 żetony i +250 punktów.', effect: 'curse' },
              { id: 'offer', label: 'Złóż ofiarę', desc: 'Zapłać 2 żetony: +700 punktów, +25% ładunku zdolności i +15 Pulsu.', effect: 'offer', cost: { tokens: 2 } },
              { id: 'leave', label: 'Odejdź', desc: 'Bezpiecznie opuść ołtarz z +100 punktami.', effect: 'leave' },
            ],
          };
          E.game.eventOffer = offer;
          E.ui.draftInfo = Object.assign({}, E.ui.draftInfo, { level: 3, event: offer });
          E.renderEventOverlay();
          document.getElementById('menuOverlay').hidden = true;
          const overlay = document.getElementById('eventOverlay');
          overlay.hidden = false;
          overlay.setAttribute('aria-modal', 'true');
          E.ui.overlay = 'event';
          return true;
        })()`);
        assert.equal(eventRendered, true, label + ': synthetic event rendered');
        await sleep(120);
        const ev = await cdp.evaluate(OVERLAY_METRICS_EXPR + '("eventOverlay")');
        assertOverlayFits(ev, label + ' event');
        const evInfo = await cdp.evaluate(`(() => {
          const overlay = document.getElementById('eventOverlay');
          const buttons = [...overlay.querySelectorAll('.event-choice')];
          const rects = buttons.map((b) => b.getBoundingClientRect());
          return {
            count: buttons.length,
            overflow: rects.some((r) => r.right > window.innerWidth + 1 || r.left < -1),
            icon: document.getElementById('eventIconUse').getAttribute('href'),
            title: document.getElementById('eventTitle').textContent,
            kicker: document.getElementById('eventKicker').textContent,
          };
        })()`);
        assert.equal(evInfo.count, 3, label + ': event shows three choices');
        assert.equal(evInfo.overflow, false, label + ': event choices inside viewport');
        assert.equal(evInfo.icon, '#i-flame', label + ': event icon updates');
        assert.match(evInfo.kicker, /WAVE 3/, label + ': event kicker shows wave');
        await shot('visual-' + label + '-event');
        await cdp.evaluate(`(() => {
          document.getElementById('eventOverlay').hidden = true;
          document.getElementById('menuOverlay').hidden = false;
          const E = window.__NEON_CHOMP__;
          E.ui.overlay = 'menu';
          E.game.eventOffer = null;
          E.ui.draftInfo = { offers: [], level: 1, event: null };
          return true;
        })()`);

        // --- Live HUD / cabinet -------------------------------------------
        await cdp.evaluate('document.getElementById("btnStart").click()');
        await cdp.waitFor('!!(window.__NEON_CHOMP__ && ["ready","playing"].includes(window.__NEON_CHOMP__.game.state) && document.getElementById("menuOverlay").hidden)', {
          timeout: 10000,
          label: 'run starts ' + label,
        });
        await sleep(320);
        const hud = await cdp.evaluate(`(() => {
          const cabinet = document.getElementById('cabinet').getBoundingClientRect();
          const canvas = document.getElementById('gameCanvas').getBoundingClientRect();
          return {
            vw: window.innerWidth,
            vh: window.innerHeight,
            overflowX: document.documentElement.scrollWidth - window.innerWidth,
            cabinet: { left: cabinet.left, right: cabinet.right, top: cabinet.top, bottom: cabinet.bottom, width: cabinet.width, height: cabinet.height },
            canvas: { width: canvas.width, height: canvas.height },
            pauseDisabled: document.getElementById('btnPause').disabled,
            state: window.__NEON_CHOMP__.game.state,
          };
        })()`);
        assert.ok(hud.overflowX <= 1, label + ': HUD has no horizontal overflow (got ' + hud.overflowX + 'px)');
        assert.ok(hud.cabinet.left >= -1 && hud.cabinet.right <= hud.vw + 1, label + ': cabinet horizontally inside viewport');
        assert.ok(hud.cabinet.top >= -1, label + ': cabinet top inside viewport (' + hud.cabinet.top.toFixed(1) + ')');
        assert.ok(hud.cabinet.width > 240, label + ': cabinet has usable width (' + hud.cabinet.width.toFixed(0) + 'px)');
        assert.ok(hud.canvas.width > 200 && hud.canvas.height > 200, label + ': canvas rendered (' + hud.canvas.width.toFixed(0) + 'x' + hud.canvas.height.toFixed(0) + ')');
        assert.equal(hud.pauseDisabled, false, label + ': pause enabled during run');
        await shot('visual-' + label + '-hud');
        console.log('  ' + label + ' hud          cabinet ' + hud.cabinet.width.toFixed(0) + 'x' + hud.cabinet.height.toFixed(0) + ' canvas ' + hud.canvas.width.toFixed(0) + 'x' + hud.canvas.height.toFixed(0));

        const newProblems = cdp.problems.slice(problemsBefore);
        assert.deepEqual(newProblems, [], label + ': zero console errors');
        console.log('PASS ' + label + ' (menu, 6 overlays, event, hud)');
      } catch (err) {
        const newProblems = cdp.problems.slice(problemsBefore);
        failures.push({ label, message: err.message, problems: newProblems });
        console.log('FAIL ' + label + ': ' + err.message.split('\n')[0]);
        if (newProblems.length) console.log('     console: ' + newProblems.join(' | '));
        try {
          await shot('visual-' + label + '-failure');
        } catch {
          // best effort
        }
        // Try to get back to the menu for the next viewport.
        try {
          await cdp.evaluate('(() => { try { window.__NEON_CHOMP__.goToMenu(); } catch {} return true; })()');
        } catch {
          // ignore
        }
      }
    }
  } finally {
    if (browser) await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }

  console.log('');
  if (failures.length) {
    console.log('VISUAL FAIL: ' + failures.length + ' viewport(s) had issues');
    for (const f of failures) console.log(' - ' + f.label + ': ' + f.message.split('\n')[0]);
    process.exitCode = 1;
  } else {
    console.log('VISUAL PASS: ' + viewports.length + ' viewport(s), screenshots in ' + OUT_DIR);
  }
}

main().catch((err) => {
  console.error('VISUAL ERROR: ' + (err && err.stack ? err.stack : err));
  process.exitCode = 1;
});
