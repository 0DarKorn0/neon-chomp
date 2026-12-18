// NEON CHOMP — browser e2e checks (zero dependencies).
//
// Drives the real game in headless Chrome / Chromium through the DevTools
// Protocol over a tiny built-in WebSocket client (works on Node 18+).
//
// Usage: npm run e2e
//   CHROME_PATH=/path/to/chrome   override browser binary
//   E2E_HEADFUL=1                 show the browser window
//
// Covers: menu modes / seed / character locks, panels, roguelite run,
// active abilities, pause/resume, level-clear draft + free reroll, token shop,
// upgrade pick, the single-file offline build (file://, zero network), PWA
// manifest + service worker precache over http, and the mobile viewport.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createStaticServer } from '../server.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'e2e-shots');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

const KEYS = {
  q: { key: 'q', code: 'KeyQ', vk: 81, text: 'q' },
  e: { key: 'e', code: 'KeyE', vk: 69, text: 'e' },
  r: { key: 'r', code: 'KeyR', vk: 82, text: 'r' },
  p: { key: 'p', code: 'KeyP', vk: 80, text: 'p' },
  h: { key: 'h', code: 'KeyH', vk: 72, text: 'h' },
  m: { key: 'm', code: 'KeyM', vk: 77, text: 'm' },
  '1': { key: '1', code: 'Digit1', vk: 49, text: '1' },
  '2': { key: '2', code: 'Digit2', vk: 50, text: '2' },
  '3': { key: '3', code: 'Digit3', vk: 51, text: '3' },
  Escape: { key: 'Escape', code: 'Escape', vk: 27 },
  ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', vk: 37 },
  ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', vk: 39 },
  ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', vk: 38 },
  ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', vk: 40 },
};

async function pressKey(cdp, name) {
  const info = KEYS[name];
  if (!info) throw new Error(`pressKey: unknown key ${name}`);
  const base = {
    key: info.key,
    code: info.code,
    windowsVirtualKeyCode: info.vk,
    nativeVirtualKeyCode: info.vk,
  };
  const isChar = info.text !== undefined;
  await cdp.send('Input.dispatchKeyEvent', {
    type: isChar ? 'keyDown' : 'rawKeyDown',
    ...base,
    ...(isChar ? { text: info.text, unmodifiedText: info.text } : {}),
  });
  await sleep(55);
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
  await sleep(55);
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------
async function main() {
  mkdirSync(SHOTS, { recursive: true });
  const server = createStaticServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const httpPort = server.address().port;
  const baseUrl = `http://127.0.0.1:${httpPort}/index.html?debug=1`;
  const offlineFile = path.join(ROOT, 'neon-chomp-offline.html');
  assert.ok(existsSync(offlineFile), 'neon-chomp-offline.html exists (run npm run offline)');
  const offlineUrl = `${pathToFileURL(offlineFile).href}?debug=1`;

  let browser = null;
  const results = [];
  let stepNo = 0;

  const bootExpr =
    '!!(window.__NEON_CHOMP__ && window.__NEON_CHOMP__.game && window.__NEON_CHOMP__.game.state === "menu")';
  const runLiveExpr =
    '!!(window.__NEON_CHOMP__ && ["ready","playing"].includes(window.__NEON_CHOMP__.game.state))';
  const overlayVisible = (id) => `!document.getElementById('${id}').hidden`;

  try {
    browser = await launchChrome();
    const { cdp } = browser;

    const shot = async (name) => {
      const res = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(path.join(SHOTS, `${name}.png`), Buffer.from(res.data, 'base64'));
    };

    const step = async (name, fn) => {
      stepNo++;
      const started = Date.now();
      try {
        await fn();
        results.push({ name, ok: true });
        console.log(`PASS ${String(stepNo).padStart(2, '0')} ${name} (${Date.now() - started} ms)`);
      } catch (err) {
        results.push({ name, ok: false, err });
        console.log(`FAIL ${String(stepNo).padStart(2, '0')} ${name}: ${err.message.split('\n')[0]}`);
        try {
          await shot(`failure-${String(stepNo).padStart(2, '0')}`);
        } catch {
          // screenshot is best-effort
        }
      }
    };

    // --- 1. HTTP boot + PWA head ------------------------------------------
    await step('boots over http in menu with manifest links and debug hook', async () => {
      await cdp.send('Page.navigate', { url: baseUrl });
      await cdp.waitFor(bootExpr, { timeout: 12000, label: 'game boot (http)' });
      const info = await cdp.evaluate(`(() => {
        const link = document.querySelector('link[rel="manifest"]');
        const touch = document.querySelector('link[rel="apple-touch-icon"]');
        return {
          protocol: location.protocol,
          title: document.title,
          tabs: document.querySelectorAll('.mode-tab').length,
          chars: document.querySelectorAll('.character-card').length,
          manifest: link ? link.getAttribute('href') : null,
          touch: touch ? touch.getAttribute('href') : null,
          overflowX: document.documentElement.scrollWidth - window.innerWidth,
          docH: document.documentElement.scrollHeight,
          vh: window.innerHeight,
          menuHidden: document.getElementById('menuOverlay').hidden,
          pauseDisabled: document.getElementById('btnPause').disabled,
        };
      })()`);
      assert.equal(info.protocol, 'http:');
      assert.match(info.title, /NEON CHOMP/);
      assert.equal(info.tabs, 4);
      assert.equal(info.chars, 4);
      assert.equal(info.manifest, './manifest.webmanifest');
      assert.equal(info.touch, './assets/icon-192.png');
      assert.ok(info.overflowX <= 1, `no horizontal overflow (got ${info.overflowX}px)`);
      assert.ok(info.docH <= info.vh + 1, `desktop menu fits viewport (${info.docH} <= ${info.vh})`);
      assert.equal(info.menuHidden, false);
      assert.equal(info.pauseDisabled, true);
      await shot('e2e-01-menu');
    });

    // --- 2. PWA ------------------------------------------------------------
    await step('service worker registers and precaches the offline app shell', async () => {
      const pwa = await cdp.evaluate(`(async () => {
        if (!('serviceWorker' in navigator)) return { supported: false };
        const reg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((resolve) => setTimeout(() => resolve(null), 8000)),
        ]);
        if (!reg) return { supported: true, ready: false };
        const keys = await caches.keys();
        const cached = {};
        for (const key of keys) {
          const cache = await caches.open(key);
          cached[key] = (await cache.keys()).length;
        }
        const match = await caches.match('./index.html');
        return {
          supported: true,
          ready: true,
          active: !!(reg.active),
          scope: reg.scope,
          keys,
          cached,
          hasIndex: !!match,
        };
      })()`);
      assert.equal(pwa.supported, true, 'service workers supported');
      assert.equal(pwa.ready, true, 'navigator.serviceWorker.ready resolved');
      assert.equal(pwa.active, true);
      assert.ok(pwa.keys.includes('neon-chomp-v1.1.1'), `cache name present (${pwa.keys.join(', ')})`);
      const count = pwa.cached['neon-chomp-v1.1.1'] || 0;
      assert.ok(count >= 50, `precache populated (${count} entries)`);
      assert.equal(pwa.hasIndex, true);
    });

    // --- 3. Menu setup -----------------------------------------------------
    await step('menu modes, seed normalisation, ascension field and character locks', async () => {
      const info = await cdp.evaluate(`(() => {
        const E = window.__NEON_CHOMP__;
        const $ = (id) => document.getElementById(id);
        const clickMode = (mode) => document.querySelector('.mode-tab[data-mode="' + mode + '"]').click();
        clickMode('classic');
        const classic = {
          mode: E.ui.mode,
          desc: $('menuModeDesc').textContent.trim(),
          ascHidden: $('ascSelect').closest('.menu-field').hidden,
          seedHidden: $('seedInput').closest('.menu-field').hidden,
          charHidden: $('characterList').closest('.menu-field').hidden,
        };
        clickMode('daily');
        const daily = {
          mode: E.ui.mode,
          seed: $('seedInput').value,
          seedDisabled: $('seedInput').disabled,
          ascHidden: $('ascSelect').closest('.menu-field').hidden,
          charHidden: $('characterList').closest('.menu-field').hidden,
        };
        clickMode('bossrush');
        const bossrush = {
          mode: E.ui.mode,
          desc: $('menuModeDesc').textContent.trim(),
          ascHidden: $('ascSelect').closest('.menu-field').hidden,
          seedHidden: $('seedInput').closest('.menu-field').hidden,
        };
        clickMode('roguelite');
        const seed = $('seedInput');
        seed.value = 'e2e-42!';
        seed.dispatchEvent(new Event('input', { bubbles: true }));
        const cards = [...document.querySelectorAll('.character-card')];
        const locked = cards.filter((c) => c.classList.contains('is-locked'));
        const beforeLocked = locked.map((c) => c.disabled);
        if (locked[0]) locked[0].click();
        return {
          classic,
          daily,
          bossrush,
          seedValue: seed.value,
          ascHidden: $('ascSelect').closest('.menu-field').hidden,
          ascValue: $('ascSelect').value,
          lockedCount: locked.length,
          lockedDisabled: beforeLocked.every(Boolean),
          selected: document.querySelector('.character-card.is-selected')?.dataset.character || null,
          cardCount: cards.length,
        };
      })()`);
      assert.equal(info.classic.mode, 'classic');
      assert.ok(info.classic.desc.length > 10);
      assert.equal(info.classic.ascHidden, true);
      assert.equal(info.classic.seedHidden, true);
      assert.equal(info.classic.charHidden, true);
      assert.equal(info.daily.mode, 'daily');
      assert.match(info.daily.seed, /^D\d{8}$/);
      assert.equal(info.daily.seedDisabled, true);
      assert.equal(info.daily.ascHidden, true);
      assert.equal(info.daily.charHidden, false);
      assert.equal(info.bossrush.mode, 'bossrush');
      assert.equal(info.bossrush.ascHidden, true);
      assert.equal(info.bossrush.seedHidden, false);
      assert.equal(info.seedValue, 'E2E42');
      assert.equal(info.ascHidden, false);
      assert.equal(info.ascValue, '0');
      assert.equal(info.cardCount, 4);
      assert.ok(info.lockedCount >= 1);
      assert.equal(info.lockedDisabled, true);
      assert.equal(info.selected, 'classic', 'locked capsule cannot be selected');
    });

    // --- 4. Menu panels ----------------------------------------------------
    await step('settings, achievements, stats, tutorial and help overlays open and close', async () => {
      // Settings
      await cdp.evaluate(`document.getElementById('btnSettings').click()`);
      await cdp.waitFor(overlayVisible('settingsOverlay'), { label: 'settings overlay' });
      const settings = await cdp.evaluate(`(() => ({
        overlay: window.__NEON_CHOMP__.ui.overlay,
        rows: document.querySelectorAll('.setting-row').length,
        remaps: document.querySelectorAll('.key-remap-row').length,
        ranges: document.querySelectorAll('#settingsOverlay input[type="range"]').length,
        checks: document.querySelectorAll('#settingsOverlay input[type="checkbox"]').length,
        langOptions: document.querySelectorAll('#setLang option').length,
      }))()`);
      assert.equal(settings.overlay, 'settings');
      assert.ok(settings.rows >= 3, `setting rows (${settings.rows})`);
      assert.ok(settings.ranges >= 1, 'volume sliders present');
      assert.ok(settings.checks >= 4, 'toggle checkboxes present');
      assert.equal(settings.remaps, 8, '8 remappable actions');
      assert.equal(settings.langOptions, 2, 'PL/EN language options');
      await cdp.evaluate(`document.getElementById('btnCloseSettings').click()`);
      await cdp.waitFor(`document.getElementById('settingsOverlay').hidden`, { label: 'settings closed' });

      // Achievements
      await cdp.evaluate(`document.getElementById('btnAchievements').click()`);
      await cdp.waitFor(overlayVisible('achievementsOverlay'), { label: 'achievements overlay' });
      const ach = await cdp.evaluate(`(() => ({
        overlay: window.__NEON_CHOMP__.ui.overlay,
        cards: document.querySelectorAll('#achievementsOverlay .achievement-card').length,
        icos: document.querySelectorAll('#achievementsOverlay .achievement-ico').length,
      }))()`);
      assert.equal(ach.overlay, 'achievements');
      assert.equal(ach.cards, 16, '16 achievements listed');
      assert.equal(ach.icos, 16);
      await cdp.evaluate(`document.getElementById('btnCloseAchievements').click()`);
      await cdp.waitFor(`document.getElementById('achievementsOverlay').hidden`, { label: 'achievements closed' });

      // Stats
      await cdp.evaluate(`document.getElementById('btnStats').click()`);
      await cdp.waitFor(overlayVisible('statsOverlay'), { label: 'stats overlay' });
      const stats = await cdp.evaluate(`(() => ({
        overlay: window.__NEON_CHOMP__.ui.overlay,
        cards: document.querySelectorAll('#statsOverlay .stat-card').length,
        text: document.getElementById('statsOverlay').textContent.length,
      }))()`);
      assert.equal(stats.overlay, 'stats');
      assert.ok(stats.cards >= 4, `stat cards (${stats.cards})`);
      assert.ok(stats.text > 100);
      await cdp.evaluate(`document.getElementById('btnCloseStats').click()`);
      await cdp.waitFor(`document.getElementById('statsOverlay').hidden`, { label: 'stats closed' });

      // Tutorial
      await cdp.evaluate(`document.getElementById('btnTutorial').click()`);
      await cdp.waitFor(overlayVisible('tutorialOverlay'), { label: 'tutorial overlay' });
      const tut1 = await cdp.evaluate(`(() => ({
        overlay: window.__NEON_CHOMP__.ui.overlay,
        step: document.getElementById('tutorialStep').textContent.trim(),
        title: document.getElementById('tutorialTitle').textContent.trim(),
        dots: document.querySelectorAll('#tutorialStep ~ * .tutorial-dot, #tutorialDots .tutorial-dot').length,
      }))()`);
      assert.equal(tut1.overlay, 'tutorial');
      assert.match(tut1.step, /^1 \//);
      assert.ok(tut1.title.length > 2);
      await cdp.evaluate(`document.getElementById('btnTutorialNext').click()`);
      await cdp.waitFor(`document.getElementById('tutorialStep').textContent.trim().startsWith('2')`, {
        label: 'tutorial step 2',
      });
      await cdp.evaluate(`document.getElementById('btnTutorialSkip').click()`);
      await cdp.waitFor(`document.getElementById('tutorialOverlay').hidden`, { label: 'tutorial closed' });

      // Help (also reachable with H)
      await cdp.evaluate(`document.getElementById('btnHelp').click()`);
      await cdp.waitFor(overlayVisible('helpOverlay'), { label: 'help overlay' });
      await cdp.evaluate(`document.getElementById('btnCloseHelp').click()`);
      await cdp.waitFor(`document.getElementById('helpOverlay').hidden`, { label: 'help closed' });
      assert.equal(await cdp.evaluate(`window.__NEON_CHOMP__.ui.overlay`), 'menu');
    });

    // --- 5. Start a seeded roguelite run -----------------------------------
    await step('seeded roguelite run starts from the menu', async () => {
      await cdp.evaluate(`document.getElementById('btnStart').click()`);
      await cdp.waitFor(runLiveExpr, { label: 'run started' });
      const info = await cdp.evaluate(`(() => {
        const E = window.__NEON_CHOMP__;
        return {
          state: E.game.state,
          mode: E.game.mode,
          seed: E.game.seed,
          level: E.game.level,
          lives: E.game.lives,
          menuHidden: document.getElementById('menuOverlay').hidden,
          overlay: E.ui.overlay,
          chips: document.querySelectorAll('.ability-chip').length,
          abilityRowHidden: document.getElementById('abilityRow').hidden,
          wave: document.getElementById('uiWave').textContent.trim(),
          biome: document.getElementById('uiBiome').textContent.trim(),
          contract: E.ui.draftInfo,
        };
      })()`);
      assert.ok(['ready', 'playing'].includes(info.state));
      assert.equal(info.mode, 'roguelite');
      assert.equal(info.seed, 'E2E42');
      assert.equal(info.level, 1);
      assert.equal(info.menuHidden, true);
      assert.equal(info.overlay, null);
      assert.equal(info.chips, 3);
      assert.equal(info.abilityRowHidden, false);
      assert.equal(info.wave, '01');
      assert.ok(info.biome.length > 2);
      await cdp.waitFor(`window.__NEON_CHOMP__.game.state === 'playing'`, { timeout: 6000, label: 'playing' });
      await shot('e2e-02-run');
    });

    // --- 6. Active abilities ----------------------------------------------
    await step('Dash / Bomb / Freeze abilities fire from keyboard shortcuts', async () => {
      await cdp.evaluate(`window.__NEON_CHOMP__.game.addAbilityCharge(100, 'e2e')`);
      await cdp.waitFor(`document.querySelectorAll('.ability-chip.is-ready').length === 3`, {
        label: 'three abilities charged',
      });
      await pressKey(cdp, 'q');
      await cdp.waitFor(`window.__NEON_CHOMP__.game.runStats.abilitiesUsed >= 1`, { label: 'dash used' });
      const afterDash = await cdp.evaluate(
        `(() => ({ used: window.__NEON_CHOMP__.game.runStats.abilitiesUsed, dash: window.__NEON_CHOMP__.game.dashTimer, charge: window.__NEON_CHOMP__.game.abilities.dash }))()`,
      );
      assert.equal(afterDash.used, 1);
      assert.ok(afterDash.charge < 50, 'dash charge consumed');
      await pressKey(cdp, 'e');
      await cdp.waitFor(`window.__NEON_CHOMP__.game.runStats.abilitiesUsed >= 2`, { label: 'bomb used' });
      await pressKey(cdp, 'r');
      await cdp.waitFor(`window.__NEON_CHOMP__.game.runStats.abilitiesUsed >= 3`, { label: 'freeze used' });
      const frozen = await cdp.evaluate(
        `(() => ({ freeze: window.__NEON_CHOMP__.game.freezeTimer, used: window.__NEON_CHOMP__.game.runStats.abilitiesUsed }))()`,
      );
      assert.ok(frozen.freeze > 0, 'freeze timer running');
      assert.ok(frozen.used >= 3);
    });

    // --- 7. Pause / resume -------------------------------------------------
    await step('pause via P shows the dialog and Resume returns to play', async () => {
      await pressKey(cdp, 'p');
      await cdp.waitFor(
        `window.__NEON_CHOMP__.game.paused === true && ${overlayVisible('pauseOverlay')}`,
        { label: 'pause overlay' },
      );
      const pause = await cdp.evaluate(`(() => ({
        overlay: window.__NEON_CHOMP__.ui.overlay,
        wave: document.getElementById('pauseWave').textContent.trim(),
        score: document.getElementById('pauseScore').textContent.trim(),
      }))()`);
      assert.equal(pause.overlay, 'pause');
      assert.equal(pause.wave, '1');
      await cdp.evaluate(`document.getElementById('btnResume').click()`);
      await cdp.waitFor(
        `window.__NEON_CHOMP__.game.paused === false && document.getElementById('pauseOverlay').hidden`,
        { label: 'resumed' },
      );
    });

    // --- 8. Level clear -> draft ------------------------------------------
    await step('level clear opens a readable 3-card draft with a free reroll', async () => {
      await cdp.evaluate(`(() => {
        const E = window.__NEON_CHOMP__;
        E.game.completeLevel();
        E.processEvents(E.game.drainEvents());
      })()`);
      await cdp.waitFor(`window.__NEON_CHOMP__.game.state === 'levelclear' && !!window.__NEON_CHOMP__.ui.draftInfo`, {
        label: 'levelclear state',
      });
      await cdp.waitFor(overlayVisible('upgradeOverlay'), { timeout: 5000, label: 'draft overlay' });
      const draft = await cdp.evaluate(`(() => {
        const cards = [...document.querySelectorAll('#upgradeCards .upgrade-card')];
        const descs = cards.map((c) => c.querySelector('.upgrade-desc'));
        return {
          offers: window.__NEON_CHOMP__.ui.draftInfo.offers.length,
          cards: cards.length,
          fontSizes: descs.map((d) => parseFloat(getComputedStyle(d).fontSize)),
          descColors: descs.map((d) => getComputedStyle(d).color),
          descTexts: descs.map((d) => d.textContent.trim()),
          title: document.getElementById('upgradeTitle').textContent.trim(),
          bonus: document.getElementById('upgradeBonus').textContent.trim(),
          rerollDisabled: document.getElementById('btnFreeReroll').disabled,
          shopDisabled: document.getElementById('btnShop').disabled,
        };
      })()`);
      assert.equal(draft.offers, 3);
      assert.equal(draft.cards, 3);
      assert.ok(draft.title.length > 3);
      assert.ok(draft.fontSizes.every((n) => n >= 16), `description size >= 16px (${draft.fontSizes.join(', ')})`);
      assert.ok(draft.descTexts.every((t) => t.length >= 6), 'descriptions are populated');
      assert.equal(draft.rerollDisabled, false);
      assert.equal(draft.shopDisabled, false);
      await shot('e2e-03-draft');

      const before = await cdp.evaluate(`window.__NEON_CHOMP__.game.offers.join(',')`);
      await cdp.evaluate(`document.getElementById('btnFreeReroll').click()`);
      await cdp.waitFor(`window.__NEON_CHOMP__.game.freeRerollUsed === true`, { label: 'free reroll used' });
      const rerolled = await cdp.evaluate(`(() => ({
        offers: window.__NEON_CHOMP__.game.offers,
        cards: document.querySelectorAll('#upgradeCards .upgrade-card').length,
        used: window.__NEON_CHOMP__.game.freeRerollUsed,
        disabled: document.getElementById('btnFreeReroll').disabled,
      }))()`);
      assert.equal(rerolled.offers.length, 3);
      assert.equal(rerolled.cards, 3);
      assert.equal(rerolled.disabled, true, 'reroll button locks after use');
      assert.notEqual(rerolled.offers.join(','), before, 'offers were rerolled');
    });

    // --- 9. Token shop + pick ----------------------------------------------
    await step('token shop sells items without leaving the draft and picking advances the wave', async () => {
      const before = await cdp.evaluate(`(() => {
        const E = window.__NEON_CHOMP__;
        E.game.addTokens(12, 'e2e');
        E.processEvents(E.game.drainEvents());
        E.refreshDraftUI();
        return E.game.tokens;
      })()`);
      await cdp.evaluate(`document.getElementById('btnShop').click()`);
      await cdp.waitFor(
        `window.__NEON_CHOMP__.ui.overlay === 'shop' && ${overlayVisible('shopOverlay')}`,
        { label: 'shop overlay' },
      );
      const shop = await cdp.evaluate(`(() => ({
        items: document.querySelectorAll('#shopItems .shop-item').length,
        enabled: document.querySelectorAll('#shopItems .shop-item:not(:disabled)').length,
        tokens: window.__NEON_CHOMP__.game.tokens,
        title: document.getElementById('shopTitle').textContent.trim(),
      }))()`);
      assert.equal(shop.items, 5);
      assert.ok(shop.enabled >= 2, `affordable shop items (${shop.enabled})`);
      assert.equal(shop.title.length > 2, true);

      await cdp.evaluate(`document.querySelector('#shopItems .shop-item[data-shop-id="reroll"]').click()`);
      await cdp.waitFor(`window.__NEON_CHOMP__.game.tokens < ${before}`, { label: 'tokens spent' });
      const afterBuy = await cdp.evaluate(`(() => {
        const E = window.__NEON_CHOMP__;
        return {
          tokens: E.game.tokens,
          overlay: E.ui.overlay,
          shopHidden: document.getElementById('shopOverlay').hidden,
          offers: E.game.offers.length,
          cards: document.querySelectorAll('#upgradeCards .upgrade-card').length,
          tokensText: document.getElementById('shopTokens').textContent.trim(),
        };
      })()`);
      assert.ok(afterBuy.tokens < before);
      assert.equal(afterBuy.overlay, 'shop');
      assert.equal(afterBuy.shopHidden, false);
      assert.equal(afterBuy.offers, 3);
      assert.equal(afterBuy.cards, 3);

      await cdp.evaluate(`document.getElementById('shopClose').click()`);
      await cdp.waitFor(
        `window.__NEON_CHOMP__.ui.overlay === 'upgrade' && ${overlayVisible('upgradeOverlay')}`,
        { label: 'back to draft' },
      );

      const pick = await cdp.evaluate(`(() => {
        const E = window.__NEON_CHOMP__;
        const ownedBefore = Object.keys(E.game.upgradeCounts).length;
        const id = E.game.offers[0];
        document.querySelector('#upgradeCards .upgrade-card').click();
        return { id, ownedBefore };
      })()`);
      await cdp.waitFor(
        `window.__NEON_CHOMP__.game.level === 2 && ['ready','playing'].includes(window.__NEON_CHOMP__.game.state)`,
        { timeout: 6000, label: 'wave 2 ready' },
      );
      await cdp.waitFor(`document.getElementById('uiWave').textContent.trim() === '02'`, {
        label: 'HUD wave counter updated',
      });
      const afterPick = await cdp.evaluate(`(() => {
        const E = window.__NEON_CHOMP__;
        return {
          level: E.game.level,
          upgradeOverlayHidden: document.getElementById('upgradeOverlay').hidden,
          owned: E.game.upgradeCounts,
          stacks: E.game.upgradeCounts[${JSON.stringify(pick.id)}] || 0,
          draftCleared: E.ui.draftInfo === null,
          wave: document.getElementById('uiWave').textContent.trim(),
        };
      })()`);
      assert.equal(afterPick.level, 2);
      assert.equal(afterPick.upgradeOverlayHidden, true);
      assert.ok(afterPick.stacks >= 1, 'chosen augment is owned');
      assert.equal(afterPick.draftCleared, true);
      assert.equal(afterPick.wave, '02');
    });

    // --- 10. Offline single-file build ------------------------------------
    await step('offline build runs from file:// with zero network requests', async () => {
      cdp.requests.length = 0;
      await cdp.send('Page.navigate', { url: offlineUrl });
      await cdp.waitFor(bootExpr, { timeout: 15000, label: 'game boot (file://)' });
      await sleep(500);
      const info = await cdp.evaluate(`(() => {
        const E = window.__NEON_CHOMP__;
        return {
          protocol: location.protocol,
          manifest: document.querySelector('link[rel="manifest"]'),
          touch: document.querySelector('link[rel="apple-touch-icon"]'),
          swController: !!(navigator.serviceWorker && navigator.serviceWorker.controller),
          tabs: document.querySelectorAll('.mode-tab').length,
          chars: document.querySelectorAll('.character-card').length,
          scripts: document.querySelectorAll('script[src]').length,
          styles: document.querySelectorAll('link[rel="stylesheet"]').length,
          overflowX: document.documentElement.scrollWidth - window.innerWidth,
          mode: E.ui.mode,
        };
      })()`);
      assert.equal(info.protocol, 'file:');
      assert.equal(info.manifest, null, 'no manifest link injected offline');
      assert.equal(info.touch, null, 'no apple-touch-icon injected offline');
      assert.equal(info.swController, false, 'no service worker controlling file://');
      assert.equal(info.tabs, 4);
      assert.equal(info.chars, 4);
      assert.equal(info.scripts, 0, 'single-file build has no external scripts');
      assert.equal(info.styles, 0, 'single-file build has no external stylesheets');
      assert.ok(info.overflowX <= 1);
      const external = cdp.requests.filter((u) => !/^(?:file|data|blob):/.test(u));
      assert.deepEqual(external, [], `offline page made no network requests (${external.slice(0, 5).join(', ')})`);
      assert.ok(cdp.requests.length >= 1, 'navigation request recorded');

      await cdp.evaluate(`document.getElementById('btnStart').click()`);
      await cdp.waitFor(runLiveExpr + ' && window.__NEON_CHOMP__.game.mode === "roguelite"', {
        label: 'offline run started',
      });
      await cdp.waitFor(`window.__NEON_CHOMP__.game.state === 'playing'`, { timeout: 6000, label: 'offline playing' });
      const play = await cdp.evaluate(`(() => ({
        chips: document.querySelectorAll('.ability-chip').length,
        menuHidden: document.getElementById('menuOverlay').hidden,
        seed: window.__NEON_CHOMP__.game.seed,
        canvasW: document.getElementById('gameCanvas').width,
      }))()`);
      assert.equal(play.chips, 3);
      assert.equal(play.menuHidden, true);
      assert.ok(play.seed && play.seed.length >= 4);
      assert.ok(play.canvasW > 100);
      await shot('e2e-04-offline-run');
    });

    // --- 11. Mobile viewport ----------------------------------------------
    await step('mobile viewport 390x844 lays out menu and run without horizontal overflow', async () => {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 390,
        height: 844,
        deviceScaleFactor: 2,
        mobile: true,
      });
      await cdp.send('Page.navigate', { url: baseUrl });
      await cdp.waitFor(bootExpr, { timeout: 12000, label: 'game boot (mobile)' });
      await sleep(250);
      const menu = await cdp.evaluate(`(() => {
        const start = document.getElementById('btnStart').getBoundingClientRect();
        const content = document.querySelector('.menu-content').getBoundingClientRect();
        const overlay = document.getElementById('menuOverlay');
        return {
          vw: window.innerWidth,
          overflowX: document.documentElement.scrollWidth - window.innerWidth,
          start: { w: start.width, h: start.height, top: start.top },
          contentW: content.width,
          overlayScrollable: overlay.scrollHeight > overlay.clientHeight + 1,
          overlayOverflowY: getComputedStyle(overlay).overflowY,
          tabs: document.querySelectorAll('.mode-tab').length,
        };
      })()`);
      assert.equal(menu.vw, 390);
      assert.ok(menu.overflowX <= 1, `mobile menu has no horizontal overflow (${menu.overflowX}px)`);
      assert.ok(menu.start.w >= 140 && menu.start.h >= 40, `start button is a comfortable touch target (${menu.start.w}x${menu.start.h})`);
      assert.ok(menu.contentW <= 390);
      assert.equal(menu.tabs, 4);
      await shot('e2e-05-mobile-menu');

      await cdp.evaluate(`document.getElementById('btnStart').click()`);
      await cdp.waitFor(runLiveExpr, { label: 'mobile run started' });
      await sleep(300);
      const run = await cdp.evaluate(`(() => {
        const E = window.__NEON_CHOMP__;
        const canvas = document.getElementById('gameCanvas').getBoundingClientRect();
        return {
          overflowX: document.documentElement.scrollWidth - window.innerWidth,
          overlay: E.ui.overlay,
          menuHidden: document.getElementById('menuOverlay').hidden,
          canvasW: canvas.width,
          canvasH: canvas.height,
          pauseDisabled: document.getElementById('btnPause').disabled,
          leftPanelVisible: document.querySelector('.panel-left').getBoundingClientRect().width > 0,
        };
      })()`);
      assert.ok(run.overflowX <= 1, `mobile run has no horizontal overflow (${run.overflowX}px)`);
      assert.equal(run.menuHidden, true);
      assert.ok(run.canvasW > 200 && run.canvasH > 200, `canvas sized (${run.canvasW}x${run.canvasH})`);
      assert.equal(run.pauseDisabled, false);
      assert.equal(run.leftPanelVisible, false, 'desktop side panels stay hidden on phones');
      await shot('e2e-06-mobile-run');
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 1440,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
    });

    // --- 12. Console health ------------------------------------------------
    await step('no console errors, exceptions or failed log entries during the whole run', async () => {
      const problems = cdp.problems.slice();
      assert.deepEqual(problems, [], `browser problems:\n${problems.join('\n')}`);
    });
  } finally {
    if (browser) await browser.close();
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }

  const failed = results.filter((r) => !r.ok);
  console.log('');
  console.log(`E2E: ${results.length - failed.length}/${results.length} passed, screenshots in ${path.relative(ROOT, SHOTS)}`);
  if (failed.length) {
    for (const f of failed) console.log(`  - ${f.name}: ${f.err?.message || f.err}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('E2E crashed:', err);
  process.exitCode = 1;
});
