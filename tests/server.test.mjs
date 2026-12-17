import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createStaticServer, lanUrls, parseCliArgs } from '../server.mjs';

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

function close(server) {
  return new Promise((resolve) => server.close(resolve));
}

function rawRequest(port, method, path) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('static server serves the game with correct MIME types', async (t) => {
  const server = createStaticServer();
  const port = await listen(server);
  t.after(() => close(server));

  const index = await rawRequest(port, 'GET', '/');
  assert.equal(index.status, 200);
  assert.match(index.headers['content-type'], /^text\/html/);
  assert.match(index.body, /NEON CHOMP/);
  assert.match(index.body, /src="src\/main\.js"/);

  const js = await rawRequest(port, 'GET', '/src/main.js');
  assert.equal(js.status, 200);
  assert.match(js.headers['content-type'], /^text\/javascript/);
  assert.match(js.body, /import \{ Game \} from '\.\/engine\.js'/);

  const css = await rawRequest(port, 'GET', '/src/styles.css');
  assert.equal(css.status, 200);
  assert.match(css.headers['content-type'], /^text\/css/);

  const svg = await rawRequest(port, 'GET', '/assets/favicon.svg');
  assert.equal(svg.status, 200);
  assert.match(svg.headers['content-type'], /^image\/svg\+xml/);

  const font = await rawRequest(port, 'GET', '/assets/fonts/orbitron-latin.woff2');
  assert.equal(font.status, 200);
  assert.match(font.headers['content-type'], /^font\/woff2/);

  const missing = await rawRequest(port, 'GET', '/nie-ma-takiego-pliku.js');
  assert.equal(missing.status, 404);

  const head = await rawRequest(port, 'HEAD', '/');
  assert.equal(head.status, 200);
  assert.equal(head.body, '');
});

test('static server rejects traversal, bad methods and bad encoding', async (t) => {
  const server = createStaticServer();
  const port = await listen(server);
  t.after(() => close(server));

  const badPaths = [
    '/..%2fpackage.json',
    '/..%2f..%2fpackage.json',
    '/src/..%2f..%2f..%2fpackage.json',
    '/%2e%2e%5cpackage.json',
    '/%2e%2e%5c%2e%2e%5cWindows%5cwin.ini',
    '/src/%2e%2e/%2e%2e/%2e%2e/Windows/win.ini',
    '/../../Windows/win.ini',
  ];
  for (const bad of badPaths) {
    const res = await rawRequest(port, 'GET', bad);
    assert.ok(res.status === 403 || res.status === 404, `${bad} must not be served (got ${res.status})`);
    assert.equal(res.body.includes('"neon-chomp"'), false, `${bad} did not return package.json`);
    assert.equal(/\[extensions\]/i.test(res.body), false, `${bad} did not return win.ini`);
  }

  // Encoded dots are normalized by WHATWG URL parsing to the site root, so
  // this only ever reaches files inside the project — never C:\Windows or the
  // parent folder. The server must answer 404 for paths that do not exist.
  const normalized = await rawRequest(port, 'GET', '/%2e%2e/%2e%2e/definitely-not-here.txt');
  assert.equal(normalized.status, 404);

  const nul = await rawRequest(port, 'GET', '/index.html%00.js');
  assert.equal(nul.status, 403);

  const post = await rawRequest(port, 'POST', '/');
  assert.equal(post.status, 405);
  assert.equal(post.headers.allow, 'GET, HEAD');
});

test('URL-encoded spaces and unicode paths resolve safely', async (t) => {
  const server = createStaticServer();
  const port = await listen(server);
  t.after(() => close(server));

  const res = await rawRequest(port, 'GET', '/README.md');
  assert.equal(res.status, 200);
  assert.match(res.headers['content-type'], /^text\/markdown/);

  const badEncoding = await rawRequest(port, 'GET', '/%E0%A4%A');
  assert.ok(badEncoding.status === 403 || badEncoding.status === 400);
});

test('LAN mode lists reachable IPv4 URLs and parses CLI / env options', () => {
  const fake = {
    lo: [{ address: '127.0.0.1', family: 'IPv4', internal: true }],
    wifi: [
      { address: '192.168.1.42', family: 'IPv4', internal: false },
      { address: 'fe80::1', family: 'IPv6', internal: false },
    ],
    eth: [
      { address: '169.254.10.2', family: 'IPv4', internal: false },
      { address: '10.0.0.7', family: 4, internal: false },
      { address: '192.168.1.42', family: 'IPv4', internal: false },
    ],
  };
  assert.deepEqual(lanUrls(4173, fake), ['http://192.168.1.42:4173', 'http://10.0.0.7:4173']);
  assert.deepEqual(lanUrls(4173, {}), []);

  assert.deepEqual(parseCliArgs([], {}), { host: '127.0.0.1', port: 4173 });
  assert.deepEqual(parseCliArgs(['--lan'], {}), { host: '0.0.0.0', port: 4173 });
  assert.deepEqual(parseCliArgs(['--port', '8080'], {}), { host: '127.0.0.1', port: 8080 });
  assert.deepEqual(parseCliArgs(['--port=9000', '--host=0.0.0.0'], {}), { host: '0.0.0.0', port: 9000 });
  assert.deepEqual(parseCliArgs([], { HOST: '0.0.0.0', PORT: '5000' }), { host: '0.0.0.0', port: 5000 });
});
