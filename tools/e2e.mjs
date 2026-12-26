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
const PKG = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const CACHE_NAME = `neon-chomp-v${PKG.version}`;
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
    this.requestDetails = [];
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
      if (params.request && params.request.url) {
        this.requests.push(params.request.url);
        this.requestDetails.push({
          url: params.request.url,
          documentURL: params.documentURL || '',
          type: params.type || '',
          initiator: params.initiator?.type || '',
        });
      }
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
      assert.equal(info.tabs, 6);
      assert.equal(info.chars, 6);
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
        const filesKey = '${CACHE_NAME}-files';
        let versioned = [];
        if (keys.includes(filesKey)) {
          const filesCache = await caches.open(filesKey);
          versioned = (await filesCache.keys()).map((req) => new URL(req.url).pathname + new URL(req.url).search);
        }
        const match = await caches.match('./index.html');
        return {
          supported: true,
          ready: true,
          active: !!(reg.active),
          scope: reg.scope,
          keys,
          cached,
          versioned,
          hasIndex: !!match,
        };
      })()`);
      assert.equal(pwa.supported, true, 'service workers supported');
      assert.equal(pwa.ready, true, 'navigator.serviceWorker.ready resolved');
      assert.equal(pwa.active, true);
      assert.ok(pwa.keys.includes(CACHE_NAME), `cache name present (${pwa.keys.join(', ')})`);
      const count = pwa.cached[CACHE_NAME] || 0;
      assert.ok(count >= 50, `precache populated (${count} entries)`);
      assert.ok(pwa.keys.includes(`${CACHE_NAME}-files`), 'versioned per-file cache present');
      assert.equal(pwa.versioned.length, 68, 'per-file cache holds 68 content-hashed assets');
      assert.ok(
        pwa.versioned.every((u) => /\?v=[0-9a-f]{10}$/.test(u)),
        'every versioned cache entry ends with a content hash',
      );
      assert.ok(pwa.versioned.some((u) => u.startsWith('/src/engine.js?v=')), 'engine module is version-cached');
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
        const ascChips = [...document.querySelectorAll('#ascSelect .asc-chip')];
        const selectedChip = document.querySelector('#ascSelect .asc-chip[aria-checked="true"]');
        const lockedChips = ascChips.filter((c) => c.classList.contains('is-locked'));
        const lockedChip = lockedChips[0];
        if (lockedChip) lockedChip.click();
        const afterLockedClick = document.querySelector('#ascSelect .asc-chip[aria-checked="true"]');
        const widmoSlot = document.querySelector('.character-card[data-character="ghost"]')?.closest('.character-slot');
        const menuBeforeHover = document.documentElement.scrollHeight;
        if (widmoSlot) widmoSlot.dispatchEvent(new PointerEvent('pointerenter', { bubbles: false }));
        const menuAfterHover = document.documentElement.scrollHeight;
        return {
          classic,
          daily,
          bossrush,
          seedValue: seed.value,
          ascHidden: $('ascSelect').closest('.menu-field').hidden,
          ascValue: selectedChip ? selectedChip.dataset.level : null,
          ascChips: ascChips.length,
          ascLocked: lockedChips.length,
          ascLockedDisabled: lockedChips.every((c) => c.getAttribute('aria-disabled') === 'true'),
          ascStillSelected: afterLockedClick ? afterLockedClick.dataset.level : null,
          ascDesc: $('ascDesc').textContent.trim(),
          lockedCount: locked.length,
          lockedDisabled: beforeLocked.every(Boolean),
          selected: document.querySelector('.character-card.is-selected')?.dataset.character || null,
          cardCount: cards.length,
          menuBeforeHover,
          menuAfterHover,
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
      assert.equal(info.ascChips, 11, '11 ascension levels rendered as chips');
      assert.equal(info.ascLocked, 10, 'only ascension 0 is unlocked on a fresh save');
      assert.equal(info.ascLockedDisabled, true);
      assert.equal(info.ascStillSelected, '0', 'locked ascension chip cannot be selected');
      assert.ok(info.ascDesc.length > 10, 'ascension detail text is shown');
      assert.equal(info.cardCount, 6);
      assert.ok(info.lockedCount >= 1);
      assert.equal(info.lockedDisabled, true);
      assert.equal(info.selected, 'classic', 'locked capsule cannot be selected');
      assert.equal(info.menuAfterHover, info.menuBeforeHover, 'hovering Widmo must not shift menu height');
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
        defaultLang: document.getElementById('setLang').value,
        docLang: document.documentElement.lang,
        version: document.getElementById('settingsVersion').textContent.trim(),
      }))()`);
      assert.equal(settings.overlay, 'settings');
      assert.ok(settings.rows >= 3, `setting rows (${settings.rows})`);
      assert.ok(settings.ranges >= 1, 'volume sliders present');
      assert.ok(settings.checks >= 4, 'toggle checkboxes present');
      assert.equal(settings.remaps, 8, '8 remappable actions');
      assert.equal(settings.langOptions, 2, 'PL/EN language options');
      assert.equal(settings.defaultLang, 'en', 'English is the default language');
      assert.equal(settings.docLang, 'en', 'document language defaults to English');
      assert.equal(settings.version, `v${PKG.version}`, 'settings footer shows the current version');
      await cdp.evaluate(`document.getElementById('btnCloseSettings').click()`);
      await cdp.waitFor(`document.getElementById('settingsOverlay').hidden`, { label: 'settings closed' });

      // Achievements
      await cdp.evaluate(`document.getElementById('btnAchievements').click()`);
      await cdp.waitFor(overlayVisible('achievementsOverlay'), { label: 'achievements overlay' });
      const ach = await cdp.evaluate(`(() => ({
        overlay: window.__NEON_CHOMP__.ui.overlay,
        cards: document.querySelectorAll('#achievementsOverlay .achievement-card').length,
        icos: document.querySelectorAll('#achievementsOverlay .achievement-ico').length,
        sparks: document.getElementById('achievementsSparks').textContent.trim(),
      }))()`);
      assert.equal(ach.overlay, 'achievements');
      assert.equal(ach.cards, 24, '24 achievements listed');
      assert.equal(ach.icos, 24);
      assert.match(ach.sparks, /SPARKS/);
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
          emptyChips: document.querySelectorAll('.ability-chip.is-empty').length,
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
      assert.equal(info.chips, 2, 'two power slots are always visible under Frenzy dial');
      assert.equal(info.emptyChips, 2, 'both slots start empty on Wave 1');
      assert.equal(info.wave, '01');
      assert.ok(info.biome.length > 2);
      await cdp.waitFor(`window.__NEON_CHOMP__.game.state === 'playing'`, { timeout: 6000, label: 'playing' });
      await shot('e2e-02-run');
    });

    // --- 6. Active abilities (2-slot draftable 14-power system) ------------
    await step('2-slot draftable active powers equip and fire from Q / E shortcuts', async () => {
      await cdp.waitFor(`window.__NEON_CHOMP__.game.state === 'playing'`, { timeout: 6000, label: 'playing before powers' });
      await cdp.evaluate(`(() => {
        const E = window.__NEON_CHOMP__;
        E.game.equippedAbilities = [
          { id: 'dash', level: 1, charge: 100, activeTimer: 0 },
          { id: 'bomb', level: 1, charge: 100, activeTimer: 0 },
        ];
        E.game.abilities = { dash: 100, bomb: 100 };
        E.updateHUD();
      })()`);
      await cdp.waitFor(`document.querySelectorAll('.ability-chip.is-ready').length === 2`, {
        label: 'two equipped powers charged',
      });
      const inLeftPanel = await cdp.evaluate(
        `!!document.querySelector('.panel-left #abilitiesCard') && !document.getElementById('abilityRow').hidden`,
      );
      assert.equal(inLeftPanel, true, 'abilitiesCard lives under Frenzy dial in .panel-left');
      await pressKey(cdp, 'q');
      await cdp.waitFor(`window.__NEON_CHOMP__.game.runStats.abilitiesUsed >= 1`, { label: 'slot 1 dash used' });
      const afterDash = await cdp.evaluate(
        `(() => ({ used: window.__NEON_CHOMP__.game.runStats.abilitiesUsed, charge: window.__NEON_CHOMP__.game.equippedAbilities[0].charge }))()`,
      );
      assert.equal(afterDash.used, 1);
      assert.ok(afterDash.charge < 50, 'slot 1 charge consumed');
      await pressKey(cdp, 'e');
      await cdp.waitFor(`window.__NEON_CHOMP__.game.runStats.abilitiesUsed >= 2`, { label: 'slot 2 bomb used' });
      const afterBomb = await cdp.evaluate(
        `(() => ({ used: window.__NEON_CHOMP__.game.runStats.abilitiesUsed, charge: window.__NEON_CHOMP__.game.equippedAbilities[1].charge }))()`,
      );
      assert.equal(afterBomb.used, 2);
      assert.ok(afterBomb.charge < 50, 'slot 2 charge consumed');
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
      assert.equal(shop.items, 6);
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

    // --- 10. Mid-run save & resume -----------------------------------------
    await step('mid-run save survives exiting to menu and a full page reload', async () => {
      await cdp.waitFor(`window.__NEON_CHOMP__.game.state === 'playing'`, { timeout: 6000, label: 'wave 2 playing' });
      await sleep(500);
      await pressKey(cdp, 'p');
      await cdp.waitFor(
        `window.__NEON_CHOMP__.game.paused === true && ${overlayVisible('pauseOverlay')}`,
        { label: 'pause before exit' },
      );
      const paused = await cdp.evaluate(`(() => {
        const E = window.__NEON_CHOMP__;
        return {
          time: E.game.time,
          score: E.game.score,
          level: E.game.level,
          tokens: E.game.tokens,
          lives: E.game.lives,
          pacX: E.game.pac.x,
          pacY: E.game.pac.y,
          pellets: E.game.pelletsRemaining,
        };
      })()`);
      await cdp.evaluate(`document.getElementById('btnMenuPause').click()`);
      await cdp.waitFor(
        `window.__NEON_CHOMP__.ui.overlay === 'menu' && ${overlayVisible('menuOverlay')} && !document.getElementById('btnContinue').hidden`,
        { label: 'back in menu with continue' },
      );
      const menu = await cdp.evaluate(`(() => {
        const raw = JSON.parse(localStorage.getItem('neon-chomp-save-v1') || 'null');
        const active = raw && raw.activeRun;
        const btn = document.getElementById('btnContinue');
        return {
          state: window.__NEON_CHOMP__.game.state,
          btnDisabled: btn.disabled,
          btnText: btn.textContent.replace(/\\s+/g, ' ').trim(),
          active: active
            ? {
                v: active.v,
                mode: active.mode,
                seed: active.seed,
                state: active.state,
                level: active.level,
                time: active.time,
                score: active.score,
                tokens: active.tokens,
                lives: active.lives,
                pacX: active.pac.x,
                pacY: active.pac.y,
                pellets: active.pelletsRemaining,
              }
            : null,
        };
      })()`);
      assert.equal(menu.state, 'menu');
      assert.equal(menu.btnDisabled, false);
      assert.match(menu.btnText, /CONTINUE/);
      assert.match(menu.btnText, /wave 2/i, 'continue button shows the saved wave');
      assert.ok(menu.active, 'activeRun persisted in localStorage');
      assert.equal(menu.active.v, 1);
      assert.equal(menu.active.mode, 'roguelite');
      assert.equal(menu.active.seed, 'E2E42');
      assert.equal(menu.active.state, 'playing');
      assert.equal(menu.active.level, paused.level);
      assert.equal(menu.active.time, paused.time, 'snapshot stores the exact run clock');
      assert.equal(menu.active.score, paused.score);
      assert.equal(menu.active.tokens, paused.tokens);
      assert.equal(menu.active.lives, paused.lives);
      assert.equal(menu.active.pacX, paused.pacX, 'Pac-Man saved on the same tile');
      assert.equal(menu.active.pacY, paused.pacY);
      assert.equal(menu.active.pellets, paused.pellets);

      // Full browser reload: the snapshot must survive a localStorage round-trip.
      await cdp.send('Page.navigate', { url: baseUrl });
      await cdp.waitFor(bootExpr, { timeout: 12000, label: 'boot after reload' });
      await cdp.waitFor(
        `!document.getElementById('btnContinue').hidden && !document.getElementById('btnContinue').disabled`,
        { label: 'continue button after reload' },
      );
      await shot('e2e-04-continue-menu');
      await cdp.evaluate(`document.getElementById('btnContinue').click()`);
      await cdp.waitFor(
        `window.__NEON_CHOMP__.game.seed === 'E2E42' && window.__NEON_CHOMP__.game.state === 'playing' && window.__NEON_CHOMP__.game.level === 2`,
        { timeout: 6000, label: 'run resumed' },
      );
      const resumed = await cdp.evaluate(`(() => {
        const E = window.__NEON_CHOMP__;
        const raw = JSON.parse(localStorage.getItem('neon-chomp-save-v1') || 'null');
        const active = raw && raw.activeRun;
        return {
          overlay: E.ui.overlay,
          paused: E.game.paused,
          menuHidden: document.getElementById('menuOverlay').hidden,
          upgradeHidden: document.getElementById('upgradeOverlay').hidden,
          pausedOverlayHidden: document.getElementById('pauseOverlay').hidden,
          wave: document.getElementById('uiWave').textContent.trim(),
          time: E.game.time,
          score: E.game.score,
          lives: E.game.lives,
          tokens: E.game.tokens,
          achievements: raw ? raw.achievements : null,
          sparks: raw ? raw.sparks : 0,
          refreshed: active
            ? { time: active.time, score: active.score, level: active.level, pacX: active.pac.x, pacY: active.pac.y }
            : null,
        };
      })()`);
      assert.equal(resumed.overlay, null);
      assert.equal(resumed.paused, false);
      assert.equal(resumed.menuHidden, true);
      assert.equal(resumed.upgradeHidden, true);
      assert.equal(resumed.pausedOverlayHidden, true);
      assert.equal(resumed.wave, '02');
      assert.ok(resumed.time >= paused.time && resumed.time < paused.time + 2, 'run clock continues from the snapshot');
      assert.ok(resumed.score >= paused.score, 'score kept after resume');
      assert.equal(resumed.lives, paused.lives);
      assert.equal(resumed.tokens, paused.tokens);
      assert.ok(resumed.refreshed, 'resumed run re-saved to localStorage');
      assert.equal(resumed.refreshed.level, 2);
      assert.equal(resumed.refreshed.time, paused.time, 're-save matches the restored clock');
      assert.equal(resumed.refreshed.score, paused.score);
      assert.equal(resumed.refreshed.pacX, paused.pacX, 'resumed Pac-Man starts on the saved tile');
      assert.equal(resumed.refreshed.pacY, paused.pacY);
      assert.equal(resumed.achievements && resumed.achievements.resumeRun, 1, 'resumeRun achievement unlocked');
      assert.ok(resumed.sparks >= 15, 'resume paid achievement sparks');
      await shot('e2e-04-resumed');
    });

    // --- 11. Inter-wave event ------------------------------------------------
    await step('inter-wave event overlay resolves a choice before the augment draft', async () => {
      await cdp.evaluate(`(() => {
        const E = window.__NEON_CHOMP__;
        E.game.level = 3;
        E.game.prepareLevel();
        E.game.state = 'playing';
        E.game.paused = false;
        E.game.drainEvents();
        E.game.completeLevel();
        E.processEvents(E.game.drainEvents());
      })()`);
      await cdp.waitFor(
        `window.__NEON_CHOMP__.game.state === 'levelclear' && !!window.__NEON_CHOMP__.game.eventOffer && window.__NEON_CHOMP__.ui.overlay === 'event' && ${overlayVisible('eventOverlay')}`,
        { timeout: 6000, label: 'event overlay' },
      );
      const ev = await cdp.evaluate(`(() => {
        const E = window.__NEON_CHOMP__;
        const buttons = [...document.querySelectorAll('#eventChoices .event-choice')];
        return {
          offerId: E.game.eventOffer.id,
          offerName: E.game.eventOffer.name,
          offerChoices: E.game.eventOffer.choices.map((c) => c.id),
          title: document.getElementById('eventTitle').textContent.trim(),
          desc: document.getElementById('eventDesc').textContent.trim(),
          kicker: document.getElementById('eventKicker').textContent.trim(),
          choices: buttons.map((b) => ({
            id: b.dataset.eventChoice,
            disabled: b.disabled,
            label: b.querySelector('.event-choice-label')?.textContent.trim() || '',
            desc: b.querySelector('.event-choice-desc')?.textContent.trim() || '',
            hint: b.querySelector('.event-choice-hint')?.textContent.trim() || '',
          })),
          upgradeHidden: document.getElementById('upgradeOverlay').hidden,
          eventsResolved: E.game.runStats.eventsResolved,
          iconHref: document.getElementById('eventIconUse').getAttribute('href'),
        };
      })()`);
      assert.ok(
        ['altar', 'bet', 'shrine', 'forge', 'casino', 'rift', 'merchant'].includes(ev.offerId),
        `known event rolled (${ev.offerId})`,
      );
      const eventTitles = {
        altar: 'Altar of Curses',
        bet: 'Wager for Life',
        shrine: 'Shrine',
        forge: 'Neon Forge',
        casino: 'Spectre Casino',
        rift: 'Time Rift',
        merchant: 'Wandering Merchant',
      };
      assert.equal(ev.title, eventTitles[ev.offerId], 'event title is localised to English');
      assert.ok(ev.title.length > 3 && ev.desc.length > 20);
      assert.match(ev.kicker, /INTER-WAVE EVENT/);
      assert.equal(ev.choices.length, 3);
      assert.deepEqual(ev.choices.map((c) => c.id), ev.offerChoices);
      assert.ok(ev.choices.every((c) => c.label.length > 2 && c.desc.length > 4), 'every choice is labelled');
      assert.equal(ev.upgradeHidden, true, 'event comes before the draft');
      assert.equal(ev.eventsResolved, 0);
      assert.ok(ev.iconHref && ev.iconHref.startsWith('#i-'), 'event icon uses the allowed sprite set');
      await shot('e2e-05-event');

      // Pick a deterministic free choice for whichever event rolled.
      const choiceByEvent = {
        altar: 'leave',
        bet: 'leave',
        shrine: 'pray',
        forge: 'leave',
        casino: 'leave',
        rift: 'leave',
        merchant: 'leave',
      };
      const choiceId = choiceByEvent[ev.offerId];
      const before = await cdp.evaluate(`(() => {
        const E = window.__NEON_CHOMP__;
        return { score: E.game.score, shield: E.game.shield, frenzy: E.game.frenzyMeter, tokens: E.game.tokens };
      })()`);
      await cdp.evaluate(
        `document.querySelector('#eventChoices .event-choice[data-event-choice="${choiceId}"]').click()`,
      );
      await cdp.waitFor(
        `window.__NEON_CHOMP__.ui.overlay === 'upgrade' && ${overlayVisible('upgradeOverlay')} && window.__NEON_CHOMP__.game.eventOffer === null`,
        { timeout: 6000, label: 'draft after event' },
      );
      const after = await cdp.evaluate(`(() => {
        const E = window.__NEON_CHOMP__;
        return {
          eventsResolved: E.game.runStats.eventsResolved,
          score: E.game.score,
          shield: E.game.shield,
          frenzy: E.game.frenzyMeter,
          cards: document.querySelectorAll('#upgradeCards .upgrade-card').length,
          draftEvent: E.ui.draftInfo ? E.ui.draftInfo.event : 'no-draft',
          eventHidden: document.getElementById('eventOverlay').hidden,
          lastEventId: E.game.lastEventId,
        };
      })()`);
      assert.equal(after.eventsResolved, 1);
      assert.equal(after.eventHidden, true);
      assert.equal(after.cards, 3, 'augment draft follows the event');
      assert.equal(after.draftEvent, null);
      assert.equal(after.lastEventId, ev.offerId);
      if (ev.offerId === 'shrine') {
        assert.ok(after.shield >= before.shield + 1 || after.frenzy > before.frenzy, 'shrine prayer paid off');
      } else {
        assert.ok(after.score >= before.score + 100, 'leaving paid +100 score');
      }
      await shot('e2e-05-draft-after-event');

      // Pick a card to advance into wave 4 and keep the run live.
      await cdp.evaluate(`document.querySelector('#upgradeCards .upgrade-card').click()`);
      await cdp.waitFor(
        `window.__NEON_CHOMP__.game.level === 4 && window.__NEON_CHOMP__.game.state === 'playing'`,
        { timeout: 8000, label: 'wave 4 playing' },
      );
      await cdp.waitFor(`document.getElementById('uiWave').textContent.trim() === '04'`, {
        label: 'HUD wave 4 counter',
      });
    });

    // --- 12. Neon Wardrobe cosmetics -----------------------------------------
    await step('Neon Wardrobe sells, equips and persists spark cosmetics', async () => {
      await pressKey(cdp, 'p');
      await cdp.waitFor(
        `window.__NEON_CHOMP__.game.paused === true && ${overlayVisible('pauseOverlay')}`,
        { label: 'pause before wardrobe' },
      );
      await cdp.evaluate(`document.getElementById('btnMenuPause').click()`);
      await cdp.waitFor(
        `window.__NEON_CHOMP__.ui.overlay === 'menu' && ${overlayVisible('menuOverlay')}`,
        { label: 'menu before wardrobe' },
      );
      await cdp.evaluate(`(() => {
        const E = window.__NEON_CHOMP__;
        E.save.sparks = 500;
        E.save.ownedCosmetics = ['default', 'frame-default', 'theme-default', 'trail-classic'];
        E.save.equipped = { palette: 'default', frame: 'frame-default', theme: 'theme-default', trail: 'trail-classic' };
        E.applyCosmetics();
        document.getElementById('btnCosmetics').click();
      })()`);
      await cdp.waitFor(
        `window.__NEON_CHOMP__.ui.overlay === 'cosmetics' && ${overlayVisible('cosmeticsOverlay')}`,
        { label: 'cosmetics overlay' },
      );
      const shop = await cdp.evaluate(`(() => {
        const cards = [...document.querySelectorAll('#cosmeticsGrid [data-cosmetic-card]')];
        return {
          title: document.getElementById('cosmeticsTitle').textContent.trim(),
          sparks: document.getElementById('cosmeticsSparks').textContent.trim(),
          groups: document.querySelectorAll('#cosmeticsGrid .cosmetics-group').length,
          cards: cards.length,
          equipped: cards.filter((c) => c.classList.contains('is-equipped')).length,
          locked: cards.filter((c) => c.classList.contains('is-locked')).length,
          buyDisabled: document.querySelector('#cosmeticsGrid [data-cosmetic-card="ember"] button[data-cosmetic-action="buy"]')?.disabled,
        };
      })()`);
      assert.equal(shop.title, 'NEON WARDROBE');
      assert.match(shop.sparks, /500 SPARKS/);
      assert.equal(shop.groups, 4, 'palettes, frames, cabinet themes and trails');
      assert.equal(shop.cards, 18);
      assert.equal(shop.equipped, 4, 'one equipped item per category');
      assert.equal(shop.locked, 14);
      assert.equal(shop.buyDisabled, false, '500 sparks afford the cheapest palette');
      await shot('e2e-06-cosmetics');

      // Buy + equip one item in every category through the real buttons.
      const picks = [
        ['ember', 'palette', 'cosmeticPalette'],
        ['frame-gold', 'frame', 'cosmeticFrame'],
        ['theme-reactor', 'theme', 'cosmeticTheme'],
      ];
      for (const [id, , datasetKey] of picks) {
        await cdp.evaluate(
          `document.querySelector('#cosmeticsGrid button[data-cosmetic-id="${id}"][data-cosmetic-action="buy"]').click()`,
        );
        await cdp.waitFor(
          `!!document.querySelector('#cosmeticsGrid button[data-cosmetic-id="${id}"][data-cosmetic-action="equip"]') && !document.querySelector('#cosmeticsGrid button[data-cosmetic-id="${id}"][data-cosmetic-action="equip"]').disabled`,
          { label: `${id} bought` },
        );
        await cdp.evaluate(
          `document.querySelector('#cosmeticsGrid button[data-cosmetic-id="${id}"][data-cosmetic-action="equip"]').click()`,
        );
        await cdp.waitFor(`document.body.dataset.${datasetKey} === '${id}'`, { label: `${id} equipped` });
      }
      const after = await cdp.evaluate(`(() => {
        const E = window.__NEON_CHOMP__;
        const raw = JSON.parse(localStorage.getItem('neon-chomp-save-v1') || 'null');
        return {
          sparks: E.save.sparks,
          sparksLine: document.getElementById('cosmeticsSparks').textContent.trim(),
          sparksShort: [...document.querySelectorAll('#cosmeticsGrid button[data-cosmetic-action="buy"]')].filter((b) => b.disabled).length,
          owned: E.save.ownedCosmetics.slice().sort(),
          equipped: E.save.equipped,
          dataset: {
            palette: document.body.dataset.cosmeticPalette,
            frame: document.body.dataset.cosmeticFrame,
            theme: document.body.dataset.cosmeticTheme,
          },
          accent: getComputedStyle(document.documentElement).getPropertyValue('--cosmetic-accent').trim(),
          equippedCards: document.querySelectorAll('#cosmeticsGrid [data-cosmetic-card].is-equipped').length,
          stored: raw ? { sparks: raw.sparks, owned: raw.ownedCosmetics.slice().sort(), equipped: raw.equipped } : null,
        };
      })()`);
      assert.equal(after.sparks, 200, '500 - 60 - 80 - 160');
      assert.match(after.sparksLine, /200 SPARKS/);
      assert.deepEqual(after.owned, [
        'default',
        'ember',
        'frame-default',
        'frame-gold',
        'theme-default',
        'theme-reactor',
        'trail-classic',
      ]);
      assert.deepEqual(after.equipped, {
        palette: 'ember',
        frame: 'frame-gold',
        theme: 'theme-reactor',
        trail: 'trail-classic',
      });
      assert.deepEqual(after.dataset, { palette: 'ember', frame: 'frame-gold', theme: 'theme-reactor' });
      assert.equal(after.accent, '#ff8a3d');
      assert.equal(after.equippedCards, 4);
      assert.equal(after.stored && after.stored.sparks, 200);
      assert.deepEqual(after.stored, { sparks: 200, owned: after.owned, equipped: after.equipped });
      await shot('e2e-06-cosmetics-equipped');

      // Low balance: unowned items lock with a "missing sparks" label and refuse purchase.
      const poor = await cdp.evaluate(`(() => {
        const E = window.__NEON_CHOMP__;
        E.save.sparks = 20;
        E.renderCosmetics();
        const buys = [...document.querySelectorAll('#cosmeticsGrid button[data-cosmetic-action="buy"]')];
        const mint = document.querySelector('#cosmeticsGrid [data-cosmetic-card="mint"] button[data-cosmetic-action="buy"]');
        const rejected = E.buyCosmeticFromUI('mint');
        return {
          buyButtons: buys.length,
          disabled: buys.filter((b) => b.disabled).length,
          mintLabel: mint ? mint.textContent.trim() : '',
          mintDisabled: mint ? mint.disabled : null,
          rejectedOk: rejected.ok,
          rejectedReason: rejected.reason,
          rejectedMissing: rejected.missing,
          sparks: E.save.sparks,
          ownsMint: E.save.ownedCosmetics.includes('mint'),
        };
      })()`);
      assert.equal(poor.buyButtons, 11, 'all 14 paid items minus 3 bought still unowned');
      assert.equal(poor.disabled, 11, 'every remaining item is disabled at 20 sparks');
      assert.match(poor.mintLabel, /55.*SHORT/);
      assert.equal(poor.mintDisabled, true);
      assert.equal(poor.rejectedOk, false);
      assert.equal(poor.rejectedReason, 'sparks');
      assert.equal(poor.rejectedMissing, 55);
      assert.equal(poor.sparks, 20, 'failed purchase does not spend sparks');
      assert.equal(poor.ownsMint, false);
      // Restore the displayed balance (not persisted: the reload below reads 200 from localStorage).
      await cdp.evaluate(`(() => {
        const E = window.__NEON_CHOMP__;
        E.save.sparks = 200;
        E.renderCosmetics();
        E.refreshMenu();
      })()`);

      // Close + reload: cosmetics and sparks survive and are applied on boot.
      await cdp.evaluate(`document.getElementById('btnCloseCosmetics').click()`);
      await cdp.waitFor(
        `window.__NEON_CHOMP__.ui.overlay === 'menu' && document.getElementById('cosmeticsOverlay').hidden`,
        { label: 'cosmetics closed' },
      );
      await cdp.send('Page.navigate', { url: baseUrl });
      await cdp.waitFor(bootExpr, { timeout: 12000, label: 'boot after cosmetics reload' });
      const boot = await cdp.evaluate(`(() => {
        const raw = JSON.parse(localStorage.getItem('neon-chomp-save-v1') || 'null');
        return {
          palette: document.body.dataset.cosmeticPalette,
          frame: document.body.dataset.cosmeticFrame,
          theme: document.body.dataset.cosmeticTheme,
          accent: getComputedStyle(document.documentElement).getPropertyValue('--cosmetic-accent').trim(),
          menuSparks: document.getElementById('uiMenuSparks').textContent.trim(),
          sparks: raw ? raw.sparks : -1,
          equipped: raw ? raw.equipped : null,
          continueHidden: document.getElementById('btnContinue').hidden,
        };
      })()`);
      assert.equal(boot.palette, 'ember');
      assert.equal(boot.frame, 'frame-gold');
      assert.equal(boot.theme, 'theme-reactor');
      assert.equal(boot.accent, '#ff8a3d');
      assert.match(boot.menuSparks, /200/);
      assert.match(boot.menuSparks, /SPARKS/);
      assert.equal(boot.sparks, 200);
      assert.deepEqual(boot.equipped, {
        palette: 'ember',
        frame: 'frame-gold',
        theme: 'theme-reactor',
        trail: 'trail-classic',
      });
      assert.equal(boot.continueHidden, false, 'active run still resumable after reload');
    });

    // --- 13. Offline single-file build ------------------------------------
    await step('offline build runs from file:// with zero network requests', async () => {
      cdp.requests.length = 0;
      cdp.requestDetails.length = 0;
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
      assert.equal(info.tabs, 6);
      assert.equal(info.chars, 6);
      assert.equal(info.scripts, 0, 'single-file build has no external scripts');
      assert.equal(info.styles, 0, 'single-file build has no external stylesheets');
      assert.ok(info.overflowX <= 1);
      const external = cdp.requestDetails.filter(
        (r) => !/^(?:file|data|blob):/.test(r.url) && r.documentURL.startsWith('file:'),
      );
      assert.deepEqual(
        external,
        [],
        `offline page made no network requests (${external.slice(0, 5).map((r) => r.url).join(', ')})`,
      );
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
      assert.equal(play.chips, 2, 'offline run shows two empty power slots');
      assert.equal(play.menuHidden, true);
      assert.ok(play.seed && play.seed.length >= 4);
      assert.ok(play.canvasW > 100);
      await shot('e2e-04-offline-run');
    });

    // --- 14. Mobile viewport ----------------------------------------------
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
      assert.equal(menu.tabs, 6);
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

    // --- 15. Console health ------------------------------------------------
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
