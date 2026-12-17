'use strict';
// Kapalı form çözümlerle doğrulama: çekirdeğin eleman rijitliği, bant çözücüsü,
// geometrik rijitlik (burkulma) ve plastik olay mantığı.
const test = require('node:test');
const assert = require('node:assert');
const { loadCore, createEngine } = require('../engine');

const core = loadCore();
const P = { E: 2000, nu: 0.38, h: 8, t: 5, st: 45, sc: 55 };
const A = P.h * P.t, I = P.h * P.t ** 3 / 12, G = P.E / (2 * (1 + P.nu)), kGA = 5 / 6 * G * A, EI = P.E * I;

// x ekseni boyunca n elemanlı düz kiriş; elemanlar sayfadaki prep() ile aynı alanlara sahip.
function beam(n, L) {
  return Array.from({ length: n }, (_, k) => ({ i: k, j: k + 1, L: L / n, e1: 0, e2: 0, A, I, t: P.t, c: 1, s: 0, hi: false, hj: false, ax: false, N: 0 }));
}
// Yoğun matrisi çekirdeğin bant biçimine koyup çekirdeğin Cholesky'siyle çözer.
function assemble(els, nn, fixed, withKg) {
  const nd = 3 * nn, ridx = new Int32Array(nd).fill(-1); let nf = 0;
  for (let d = 0; d < nd; d++) if (!fixed.has(d)) ridx[d] = nf++;
  const bw = 5, w = bw + 1, B = new Float64Array(nf * w), Gb = new Float64Array(nf * w);
  for (const e of els) {
    const k = core.elK(e, P, -1), dofs = [3 * e.i, 3 * e.i + 1, 3 * e.i + 2, 3 * e.j, 3 * e.j + 1, 3 * e.j + 2];
    for (let p = 0; p < 6; p++) { const ri = ridx[dofs[p]]; if (ri < 0) continue;
      for (let q = 0; q < 6; q++) { const rj = ridx[dofs[q]]; if (rj < 0 || rj > ri) continue; B[ri * w + ri - rj] += k.K[p][q]; Gb[ri * w + ri - rj] -= k.kg[p][q]; } }
  }
  return { B, Gb, nf, bw, ridx };
}
const rel = (a, b) => Math.abs(a - b) / Math.abs(b);

test('konsol kiriş uç sehimi = PL³/3EI + PL/κGA', () => {
  const L = 100, n = 8, F = 1;
  const { B, nf, bw, ridx } = assemble(beam(n, L), n + 1, new Set([0, 1, 2]));
  const f = new Float64Array(nf); f[ridx[3 * n + 1]] = F;
  assert.strictEqual(core.bandFactor(B, nf, bw), -1);
  const u = core.bandSolve(B, nf, bw, f);
  const exact = F * L ** 3 / (3 * EI) + F * L / kGA;
  assert.ok(rel(u[ridx[3 * n + 1]], exact) < 1e-9, `${u[ridx[3 * n + 1]]} vs ${exact}`);
});

test('iki ucu ankastre kiriş orta sehimi = PL³/192EI + PL/4κGA', () => {
  const L = 120, n = 10, F = 1;
  const { B, nf, bw, ridx } = assemble(beam(n, L), n + 1, new Set([0, 1, 2, 3 * n, 3 * n + 1, 3 * n + 2]));
  const f = new Float64Array(nf); f[ridx[3 * (n / 2) + 1]] = F;
  core.bandFactor(B, nf, bw);
  const u = core.bandSolve(B, nf, bw, f);
  const exact = F * L ** 3 / (192 * EI) + F * L / (4 * kGA);
  assert.ok(rel(u[ridx[3 * (n / 2) + 1]], exact) < 1e-9, `${u[ridx[3 * (n / 2) + 1]]} vs ${exact}`);
});

test('mafsallı kolon Euler burkulma yükü ≈ π²EI/L² (kayma düzeltmeli)', () => {
  const L = 200, n = 16;
  const { B, Gb, nf, bw } = assemble(beam(n, L), n + 1, new Set([0, 1, 3 * n + 1]));
  core.bandFactor(B, nf, bw);
  let v = new Float64Array(nf).map((_, i) => Math.sin(i + 1)), mu = 0;
  for (let it = 0; it < 200; it++) {
    const y = core.bandSolve(B, nf, bw, core.bandMul(Gb, nf, bw, v));
    let a = 0, b = 0; const gy = core.bandMul(Gb, nf, bw, y), gv = core.bandMul(Gb, nf, bw, v);
    for (let i = 0; i < nf; i++) { a += y[i] * gy[i]; b += y[i] * gv[i]; }
    mu = a / b; const nr = Math.hypot(...y); v = y.map(x => x / nr);
  }
  const Pe = Math.PI ** 2 * EI / L ** 2, Pcr = Pe / (1 + Pe / kGA);
  assert.ok(rel(1 / mu, Pcr) < 5e-3, `${1 / mu} vs ${Pcr}`);
});

test('çekmedeki çubukta ilk plastik olay tam eksenel akmada: λ = σt·A / F', () => {
  const W = 100, x = 75;
  const M = { W, nodes: [[x, 0], [x, 50], [x, 100]], els: [0, 1].map(k => ({ i: k, j: k + 1, L: 50, e1: 0, e2: 0, A, I, t: P.t, tg: 'w', c: 0, s: 1, par: 0, Lm: 100 })) };
  const F = 1000, R = core.analyzeForce(M, P, 'alt', [{ id: 1, x, y: 100, F, ang: 90 }]);
  assert.ok(R.events.length > 0);
  assert.ok(rel(R.events[0].lam, P.st * A / F) < 1e-9, `${R.events[0].lam}`);
});

// Saf eksenel çekmede N-M etkileşimi ile tam eksenel akma aynı anda dolar; eskiden olay
// "Plastik mafsal" diye kaydedilip çubuk kopmadan λ=80'e kadar gidiyordu. Artık tam akma = kopma.
const bar = () => ({ W: 100, nodes: [[75, 0], [75, 50], [75, 100]], els: [0, 1].map(k => ({ i: k, j: k + 1, L: 50, e1: 0, e2: 0, A, I, t: P.t, tg: 'w', c: 0, s: 1, par: 0, Lm: 100 })) });

test('kuvvet laboratuvarı: saf çekmedeki çubuk tam eksenel akmada kopar', () => {
  const F = 1000, R = core.analyzeForce(bar(), P, 'alt', [{ id: 1, x: 75, y: 100, F, ang: 90 }]);
  assert.strictEqual(R.mode, 'Kopma');
  assert.strictEqual(R.events.at(-1).type, 'Kopma');
  assert.ok(!R.events.some(e => e.type === 'Plastik mafsal'), R.events.map(e => e.type).join(','));
  assert.ok(rel(R.lamU, P.st * A / F) < 1e-9, `${R.lamU}`);
  for (const N of R.snaps.at(-1).N) assert.ok(N <= P.st * A * (1 + 1e-9), `N=${N}`);
});

test('standart test: saf çekmedeki çubuk tam eksenel akmada kopar', () => {
  const R = core.analyze(bar(), P, -1);
  assert.strictEqual(R.mode, 'Kopma');
  assert.strictEqual(R.events.at(-1).type, 'Akma (çekme)');
  assert.ok(rel(R.Fpk, P.st * A) < 1e-9, `${R.Fpk}`);
});

test('eğilme + çekme: önce plastik mafsal, sonra tam eksenel akmada kopma', () => {
  // Uçtan hem çekme hem yanal kuvvet: mafsal önce oluşur, çubuk yine N = σt·A'da kopar.
  const R = core.analyzeForce(bar(), P, 'alt', [{ id: 1, x: 75, y: 100, F: 1000, ang: 90 }, { id: 2, x: 75, y: 100, F: 20, ang: 0 }]);
  assert.strictEqual(R.mode, 'Kopma');
  assert.strictEqual(R.events[0].type, 'Plastik mafsal');
  const last = R.snaps.at(-1), q = R.events.at(-1).el;
  assert.ok(rel(last.N[q], P.st * A) < 1e-6, `${last.N[q]}`);
});
