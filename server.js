'use strict';
// HTTP servisi: motoru /api altında sunar, simülatör sayfasını / adresinde verir.
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { createEngine, pack, VERSION, InputError } = require('./engine');

const engine = createEngine();
const PORT = Number(process.env.PORT) || 10000;
const MAX_BODY = 256 * 1024;
const STARTED = new Date().toISOString();
const PAGE = path.join(__dirname, 'public', 'index.html');
let busy = 0;

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
  res.setHeader('Access-Control-Max-Age', '86400');
}

function send(req, res, status, body, type = 'application/json; charset=utf-8') {
  let buf = Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', 'no-store');
  if (buf.length > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    buf = zlib.gzipSync(buf, { level: 6 });
    res.setHeader('Content-Encoding', 'gzip');
  }
  res.setHeader('Content-Length', buf.length);
  res.writeHead(status);
  res.end(buf);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const parts = [];
    req.on('data', c => { size += c.length; if (size > MAX_BODY) { reject(new InputError('istek gövdesi çok büyük')); req.destroy(); } else parts.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(parts).toString('utf8') || '{}')); } catch { reject(new InputError('geçersiz JSON')); } });
    req.on('error', reject);
  });
}

function fail(req, res, err) {
  const status = err instanceof InputError ? 400 : 500;
  if (status === 500) console.error(err);
  send(req, res, status, { error: err.message, type: err.name });
}

const routes = {
  'GET /healthz': (req, res) => send(req, res, 200, { ok: true }),
  'GET /api/version': (req, res) => send(req, res, 200, { ...VERSION, startedAt: STARTED, busy }),
  'GET /api/log': (req, res) => send(req, res, 200, { entries: engine.log() }),
  'POST /api/lab': async (req, res) => {
    const input = await readJson(req);
    busy++;
    try {
      const { result, log } = engine.lab(input);
      console.log(`[lab] ${log.shape} ${log.load} ${log.support} yük=${log.loads} dof=${log.freeDof} bant=${log.bandwidth} adım=${log.steps} olay=${log.events} ${log.mode} ${log.ms.total}ms`);
      send(req, res, 200, { ...pack(result), log });
    } finally { busy--; }
  },
  'POST /api/test': async (req, res) => {
    const input = await readJson(req);
    const stream = /ndjson/.test(req.headers.accept || '') || /[?&]stream=1/.test(req.url);
    busy++;
    try {
      if (!stream) {
        const { result, log } = engine.test(input);
        send(req, res, 200, { ...pack(result), log });
        return;
      }
      // Akış: her şekil bitince {"partial":"tri"} satırı, en sonda sonuç satırı.
      let started = false;
      const start = () => { if (started) return; started = true; res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' }); };
      try {
        const V = require('./engine/validate'); V.params(input && input.P, { needSign: true });
      } catch (e) { return fail(req, res, e); }
      start();
      const { result, log } = engine.test(input, s => res.write(JSON.stringify({ partial: s }) + '\n'));
      console.log(`[test] işaret=${log.sign} ${log.shapes.map(x => `${x.shape}:${x.peakN}N/${x.ms.solve}ms`).join(' ')} toplam=${log.ms.total}ms`);
      res.end(JSON.stringify({ ...pack(result), log }) + '\n');
    } finally { busy--; }
  },
  'GET /': (req, res) => fs.readFile(PAGE, (err, html) => err ? send(req, res, 404, { error: 'sayfa yok' }) : send(req, res, 200, html.toString('utf8'), 'text/html; charset=utf-8')),
};

const server = http.createServer(async (req, res) => {
  cors(res);
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  const p = req.url.split('?')[0];
  const h = routes[`${req.method} ${p}`] || (req.method === 'GET' && p === '/index.html' ? routes['GET /'] : null);
  if (!h) return send(req, res, 404, { error: 'bulunamadı', routes: Object.keys(routes) });
  try { await h(req, res); } catch (e) { if (!res.headersSent) fail(req, res, e); else res.end(); }
});

if (require.main === module) {
  server.listen(PORT, () => console.log(`petek-motor ${VERSION.version} (çekirdek ${VERSION.core}) :${PORT}`));
}
module.exports = { server };
