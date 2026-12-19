'use strict';
/**
 * Paytm Munshi prototype server. Zero dependencies: Node 18+ only.
 *   node server.js   then open http://localhost:3000
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

loadEnv(path.join(__dirname, '.env'));

const { seedAll } = require('./src/data');
const engine = require('./src/engine');
const agent = require('./src/agent');
const llm = require('./src/llm');
const tts = require('./src/tts');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = path.join(__dirname, 'public');

let merchants = seedAll();

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    else val = val.replace(/\s+#.*$/, '');
    if (!(key in process.env)) process.env[key] = val;
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
};

function send(res, status, body, headers = {}) {
  const isObj = typeof body === 'object' && !Buffer.isBuffer(body);
  res.writeHead(status, {
    'content-type': isObj ? 'application/json; charset=utf-8' : headers['content-type'] || 'text/plain; charset=utf-8',
    'cache-control': 'no-store',
    ...headers,
  });
  res.end(isObj ? JSON.stringify(body) : body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 1e6) {
        reject(new Error('Request too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Request body is not valid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, pathname) {
  let rel = pathname === '/' ? '/index.html' : pathname;
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC)) return send(res, 403, 'Forbidden');
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      // Single-page app: unknown paths fall back to index.html.
      return fs.readFile(path.join(PUBLIC, 'index.html'), (e2, html) => (e2 ? send(res, 404, 'Not found') : send(res, 200, html, { 'content-type': MIME['.html'] })));
    }
    const type = MIME[path.extname(file)] || 'application/octet-stream';
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
}

function findMerchant(id) {
  const m = merchants.find((x) => x.id === id);
  if (!m) {
    const e = new Error('Merchant not found');
    e.status = 404;
    throw e;
  }
  return m;
}

const routes = [
  ['GET', /^\/api\/status$/, () => ({ ...llm.publicStatus(), languages: agent.LANGS, tts: tts.available() ? 'openai' : 'browser' })],
  [
    'POST',
    /^\/api\/tts$/,
    async (p, body) => {
      const text = String(body.text || '').trim().slice(0, 800);
      if (!text) throw Object.assign(new Error('Nothing to say.'), { status: 400 });
      const lang = agent.LANGS[body.lang] ? body.lang : 'hi';
      return tts.speech(text, agent.LANGS[lang].name);
    },
  ],
  ['GET', /^\/api\/merchants$/, () => merchants.map(engine.summary)],
  ['GET', /^\/api\/merchants\/(\w+)$/, (p) => engine.detail(findMerchant(p[1]))],
  ['GET', /^\/api\/portfolio$/, () => ({ ...engine.portfolio(merchants), merchants: merchants.map(engine.summary) })],
  [
    'POST',
    /^\/api\/merchants\/(\w+)\/chat$/,
    async (p, body) => {
      const m = findMerchant(p[1]);
      const message = String(body.message || '').trim().slice(0, 1000);
      if (!message) throw Object.assign(new Error('Say or type something for Munshi.'), { status: 400 });
      const result = await agent.chat(engine.detail(m), { message, lang: body.lang, history: body.history });
      return result;
    },
  ],
  ['POST', /^\/api\/merchants\/(\w+)\/briefing$/, async (p, body) => agent.briefing(engine.detail(findMerchant(p[1])), body.lang)],
  ['POST', /^\/api\/merchants\/(\w+)\/memo$/, async (p) => agent.riskMemo(engine.detail(findMerchant(p[1])))],
  ['POST', /^\/api\/merchants\/(\w+)\/quote$/, (p, body) => engine.quote(findMerchant(p[1]), Number(body.amount) || 0)],
  [
    'POST',
    /^\/api\/merchants\/(\w+)\/draw$/,
    (p, body) => {
      const m = findMerchant(p[1]);
      if (!/^\d{4}(\d{2})?$/.test(String(body.pin || ''))) throw Object.assign(new Error('Enter a 4- or 6-digit UPI PIN.'), { status: 400 });
      const d = engine.draw(m, { amount: body.amount, supplierId: body.supplierId });
      return { drawing: d, merchant: engine.detail(m) };
    },
  ],
  [
    'POST',
    /^\/api\/merchants\/(\w+)\/pause$/,
    (p) => {
      const m = findMerchant(p[1]);
      engine.pause(m);
      return { merchant: engine.detail(m) };
    },
  ],
  [
    'POST',
    /^\/api\/merchants\/(\w+)\/graduate$/,
    (p) => {
      const m = findMerchant(p[1]);
      engine.graduate(m);
      return { merchant: engine.detail(m) };
    },
  ],
  [
    'POST',
    /^\/api\/simulate\/advance$/,
    (p, body) => {
      const days = Math.max(1, Math.min(30, Number(body.days) || 1));
      for (let i = 0; i < days; i++) for (const m of merchants) engine.advanceDay(m, { autoDraw: m.id !== body.focusId });
      return { days, today: engine.summary(merchants[0]).today };
    },
  ],
  [
    'POST',
    /^\/api\/reset$/,
    () => {
      merchants = seedAll();
      return { ok: true };
    },
  ],
];

const server = http.createServer(async (req, res) => {
  let url, pathname;
  try {
    url = new URL(req.url, 'http://localhost');
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return send(res, 400, { error: 'Bad request URL' });
  }
  if (!pathname.startsWith('/api/')) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
    return serveStatic(req, res, pathname);
  }
  for (const [method, pattern, handler] of routes) {
    const match = url.pathname.match(pattern);
    if (match && req.method === method) {
      if (method === 'POST') {
        // Writes must be JSON from this app's own page, so other sites can't spend the API key.
        if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return send(res, 415, { error: 'Send the request body as JSON.' });
        const origin = req.headers.origin;
        if (origin && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`) return send(res, 403, { error: 'Requests from other sites are not allowed.' });
      }
      try {
        const body = method === 'POST' ? await readBody(req) : {};
        const result = await handler(match, body);
        if (Buffer.isBuffer(result)) return send(res, 200, result, { 'content-type': 'audio/mpeg' });
        return send(res, 200, result);
      } catch (e) {
        return send(res, e.status || 400, { error: e.message || 'Something went wrong' });
      }
    }
  }
  send(res, 404, { error: 'No such API route' });
});

// On Vercel, api/index.js passes requests to this server instead of listening on a port.
module.exports = server;
if (require.main === module) {
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') console.error(`\n  Port ${PORT} is already in use. Set PORT=3001 (or another free port) in .env and run npm start again.\n`);
  else console.error(e);
  process.exit(1);
});

server.listen(PORT, () => {
  const s = llm.publicStatus();
  const mode = s.mode === 'live' ? `Live AI: ${s.label} (${s.model})` : 'Demo mode (add an API key to .env for live AI)';
  console.log(`\n  Paytm Munshi is running at http://localhost:${PORT}\n  ${mode}\n`);
});
}
