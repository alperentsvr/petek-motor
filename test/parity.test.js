'use strict';
// Sunucu çıktısı = tarayıcı çıktısı: sayfadaki <script id="core"> çekirdeği tarayıcıdaki
// Web Worker gibi çalıştırılır ve HTTP API'nin döndürdüğü JSON ile birebir karşılaştırılır.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { loadCore, pack, revive, CORE_SRC } = require('../engine');
const { server } = require('../server');

const html = fs.readFileSync(process.env.PAGE || path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
const pageCore = html.match(/<script type="text\/plain" id="core">\n?([\s\S]*?)<\/script>/)[1];
const browser = loadCore(pageCore);
const P = { W: 150, t: 5, tf: 5, h: 8, rho: 1.27, E: 2000, nu: 0.38, st: 45, sc: 55, rot: false, mode: 'cell', target: 120, a: 15 };
const loads = [{ id: 1, x: 75, y: 150, F: 1000, ang: 270 }, { id: 2, x: 40, y: 90, F: 300, ang: 0 }];

// Tarayıcıdaki worker'ın yaptığının aynısı (ui: startWorker).
function workerLab(Pp, s, sup, L, load = 'point', F = 0) {
  const z = browser.sizeShape(s, Pp, Pp.mode, Pp.target, Pp.a), PP = { ...Pp, t: z.t }, M = browser.prep(z.G, PP);
  const D = { a: z.a, t: z.t, mass: z.mass, clamp: z.clamp, nodes: M.nodes, els: M.els.map(e => ({ i: e.i, j: e.j, t: e.t, tg: e.tg, c: e.c, s: e.s, A: e.A, I: e.I, par: e.par })) };
  const pl = load !== 'point';
  const R = pl ? browser.analyzePlaten(M, { ...Pp, t: D.t }, load === 'press' ? 1 : -1, F) : browser.analyzeForce(M, { ...Pp, t: D.t }, sup, L);
  return { kind: 'lab', s, D, R, P: Pp, load, F: pl ? F : 0 };
}
function workerTest(Pp) {
  const out = {};
  for (const s of ['tri', 'sq', 'pen', 'hex']) { const z = browser.sizeShape(s, Pp, Pp.mode, Pp.target, Pp.a), PP = { ...Pp, t: z.t }, M = browser.prep(z.G, PP);
    out[s] = { a: z.a, t: z.t, mass: z.mass, clamp: z.clamp, nodes: M.nodes, els: M.els.map(e => ({ i: e.i, j: e.j, t: e.t, tg: e.tg, c: e.c, s: e.s, A: e.A, par: e.par })), R: browser.analyze(M, PP, Pp.sign) }; }
  return { kind: 'test', out, P: Pp };
}
const norm = v => JSON.parse(JSON.stringify(pack(v)), revive);

test('sayfadaki çekirdek, motorun çekirdeğiyle aynı kaynak', () => {
  const lines = x => x.split('\n').map(l => l.trimEnd()).filter(Boolean).join('\n');
  assert.strictEqual(lines(pageCore), lines(CORE_SRC));
});

test('API çıktısı tarayıcı çıktısıyla birebir aynı (lab ve test)', async () => {
  await new Promise(r => server.listen(0, r));
  const base = process.env.API || `http://127.0.0.1:${server.address().port}`;
  try {
    for (const sup of ['alt', 'dort']) {
      const r = await fetch(base + '/api/lab', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ P, s: 'hex', sup, loads }) });
      const j = JSON.parse(await r.text(), revive); delete j.log;
      assert.deepStrictEqual(j, norm(workerLab(P, 'hex', sup, loads)));
    }
    for (const [load, F] of [['press', 5000], ['pull', 3000]]) {
      const r = await fetch(base + '/api/lab', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ P, s: 'sq', load, F }) });
      const j = JSON.parse(await r.text(), revive); delete j.log;
      assert.deepStrictEqual(j, norm(workerLab(P, 'sq', 'alt', [], load, F)));
    }
    const r = await fetch(base + '/api/test', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson' }, body: JSON.stringify({ P: { ...P, sign: -1 } }) });
    const lines = (await r.text()).trim().split('\n').map(l => JSON.parse(l, revive));
    assert.deepStrictEqual(lines.slice(0, 4).map(x => x.partial), ['tri', 'sq', 'pen', 'hex']);
    const j = lines[4]; delete j.log;
    assert.deepStrictEqual(j, norm(workerTest({ ...P, sign: -1 })));
  } finally { server.close(); }
});
