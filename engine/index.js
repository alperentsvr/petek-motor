'use strict';
// Petek panel çözücü motoru: tarayıcıdaki çekirdeği (core/*.js) değiştirmeden yükler,
// üstüne düzgün bir API, girdi doğrulama, önbellek ve çözüm günlüğü koyar.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const V = require('./validate');

const CORE_FILES = ['geom.js', 'anal.js', 'force.js'];
const CORE_SRC = CORE_FILES.map(f => fs.readFileSync(path.join(__dirname, 'core', f), 'utf8')).join('\n');
const CORE_HASH = crypto.createHash('sha256').update(CORE_SRC).digest('hex').slice(0, 12);
const PKG = require('../package.json');

// Çekirdeği tarayıcıdaki Web Worker'ın gördüğü gibi tek bir betik olarak çalıştırır.
function loadCore(src = CORE_SRC) {
  const ctx = vm.createContext({ Math, console });
  vm.runInContext(src + '\n;globalThis.__api={SHAPES,latticeSegs,clip,clippedLattice,massOf,sizeFor,buildGeom,massRaster,sizeShape,prep,elK,bandFactor,bandSolve,bandMul,analyze,analyzeForce,analyzePlaten};', ctx, { filename: 'core.js' });
  return ctx.__api;
}

const now = () => Number(process.hrtime.bigint()) / 1e6;

// Sayfadaki geo() ile aynı: boyutlandırma + model; aynı girdi için önbellekten döner.
const geoCache = new Map();
const GEO_MAX = 24;
function geoKey(P, s) { return JSON.stringify([P.W, P.t, P.tf, P.h, P.rho, P.rot, P.mode, P.target, P.a, s, P.E, P.nu]); }

function createEngine(core = loadCore()) {
  const log = [];
  const LOG_MAX = 100;
  const push = entry => { log.push(entry); if (log.length > LOG_MAX) log.shift(); return entry; };

  // Serbestlik derecesi ve bant genişliği: çözücünün kurduğu sistemin boyutu (günlük için).
  function systemSize(M, fixedDof) {
    const nd = 3 * M.nodes.length, ridx = new Int32Array(nd).fill(-1);
    let nf = 0; for (let d = 0; d < nd; d++) if (!fixedDof(d)) ridx[d] = nf++;
    let bw = 0;
    for (const e of M.els) {
      const r = [3 * e.i, 3 * e.i + 1, 3 * e.i + 2, 3 * e.j, 3 * e.j + 1, 3 * e.j + 2].map(d => ridx[d]).filter(v => v >= 0);
      if (r.length) bw = Math.max(bw, Math.max(...r) - Math.min(...r));
    }
    return { dof: nd, freeDof: nf, bandwidth: bw };
  }
  const supportFixed = (M, sup) => d => {
    if (d % 3 === 2) return false;
    const [x, y] = M.nodes[(d - d % 3) / 3], e0 = 0.01, W = M.W;
    const b = y < e0, t = y > W - e0, l = x < e0, r = x > W - e0;
    return b || (sup !== 'alt' && t) || (sup === 'dort' && (l || r));
  };
  const testFixed = M => d => {
    if (d % 3 === 2) return false;
    const y = M.nodes[(d - d % 3) / 3][1];
    return y < 0.01 || y > M.W - 0.01;
  };

  function geo(P, s) {
    const key = geoKey(P, s);
    const hit = geoCache.get(key);
    if (hit) { geoCache.delete(key); geoCache.set(key, hit); return { ...hit, cached: true, ms: 0 }; }
    const t0 = now();
    const z = core.sizeShape(s, P, P.mode, P.target, P.a);
    const PP = { ...P, t: z.t };
    const M = core.prep(z.G, PP);
    const D = { a: z.a, t: z.t, mass: z.mass, clamp: z.clamp, nodes: M.nodes, els: M.els.map(e => ({ i: e.i, j: e.j, t: e.t, tg: e.tg, c: e.c, s: e.s, A: e.A, I: e.I, par: e.par })) };
    const val = { M, D };
    geoCache.set(key, val); if (geoCache.size > GEO_MAX) geoCache.delete(geoCache.keys().next().value);
    return { ...val, cached: false, ms: now() - t0 };
  }

  // Kuvvet laboratuvarı: tek şekil, noktasal yükler, yük kontrollü elastoplastik analiz.
  function lab(input) {
    const P0 = V.params(input && input.P);
    const s = V.shape(input.s), load = V.loadKind(input.load);
    const platen = load !== 'point';
    const sup = platen ? 'alt' : V.support(input.sup), loads = platen ? [] : V.loads(input.loads, P0.W), F = platen ? V.force(input.F) : 0;
    const P = P0;
    const t0 = now();
    const g = geo(P0, s);
    const t1 = now();
    const R = platen ? core.analyzePlaten(g.M, { ...P, t: g.D.t }, load === 'press' ? 1 : -1, F) : core.analyzeForce(g.M, { ...P, t: g.D.t }, sup, loads);
    const t2 = now();
    const entry = push({
      id: crypto.randomUUID(), kind: 'lab', at: new Date().toISOString(), shape: s, load, support: platen ? 'plaka' : sup, loads: platen ? 0 : loads.length, F: platen ? F : undefined,
      nodes: g.M.nodes.length, elements: g.M.els.length, ...systemSize(g.M, platen ? testFixed(g.M) : supportFixed(g.M, sup)),
      steps: R.snaps.length - 1, events: R.events.length, mode: R.mode, lambdaU: R.lamU,
      geometryCached: g.cached, ms: { geometry: +(g.ms).toFixed(1), solve: +(t2 - t1).toFixed(1), total: +(t2 - t0).toFixed(1) },
    });
    return { result: { kind: 'lab', s, D: g.D, R, P, load, F }, log: entry };
  }

  // Standart test: dört şekil, deplasman kontrollü basma/çekme testi. onPartial(shape) ilerleme bildirir.
  function test(input, onPartial) {
    const P0 = V.params(input && input.P, { needSign: true });
    const P = P0;
    const out = {}, perShape = [], t0 = now();
    for (const s of V.SHAPES) {
      const a = now();
      const z = core.sizeShape(s, P, P.mode, P.target, P.a);
      const PP = { ...P, t: z.t };
      const M = core.prep(z.G, PP);
      const b = now();
      const R = core.analyze(M, PP, P.sign);
      const c = now();
      out[s] = { a: z.a, t: z.t, mass: z.mass, clamp: z.clamp, nodes: M.nodes, els: M.els.map(e => ({ i: e.i, j: e.j, t: e.t, tg: e.tg, c: e.c, s: e.s, A: e.A, par: e.par })), R };
      perShape.push({ shape: s, mass: +z.mass.toFixed(3), nodes: M.nodes.length, elements: M.els.length, ...systemSize(M, testFixed(M)), steps: R.snaps.length - 1, events: R.events.length, mode: R.mode, peakN: +R.Fpk.toFixed(1), ms: { geometry: +(b - a).toFixed(1), solve: +(c - b).toFixed(1) } });
      if (onPartial) onPartial(s);
    }
    const entry = push({ id: crypto.randomUUID(), kind: 'test', at: new Date().toISOString(), sign: P.sign, shapes: perShape, ms: { total: +(now() - t0).toFixed(1) } });
    return { result: { kind: 'test', out, P }, log: entry };
  }

  return { lab, test, log: () => log.slice().reverse(), core };
}

// JSON'a güvenli çevirme: tipli diziler düz diziye, sonsuz/NaN değerler {"$n":"Infinity"} biçimine.
function pack(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : { $n: String(v) };
  if (v === null || typeof v !== 'object') return v;
  if (ArrayBuffer.isView(v)) return Array.from(v, pack);
  if (Array.isArray(v)) return v.map(pack);
  const o = {}; for (const k of Object.keys(v)) { const x = v[k]; if (x !== undefined && typeof x !== 'function') o[k] = pack(x); } return o;
}
const revive = (k, v) => (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 1 && typeof v.$n === 'string') ? Number(v.$n) : v;

const VERSION = { name: PKG.name, version: PKG.version, core: CORE_HASH, features: ['platen', 'geom-snap', 'tension-break'], coreFiles: CORE_FILES, node: process.version };

module.exports = { createEngine, loadCore, pack, revive, VERSION, CORE_SRC, InputError: V.InputError };
