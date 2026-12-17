'use strict';
// v1.1: üstten pres / çekme (rijit plaka) ve gramaj eşitlemedeki geometri düzeltmesi.
const test = require('node:test');
const assert = require('node:assert');
const { loadCore, createEngine } = require('../engine');

const core = loadCore();
const P = { W: 150, t: 5, tf: 5, h: 8, rho: 1.27, E: 2000, nu: 0.38, st: 45, sc: 55, rot: false, mode: 'cell', target: 120, a: 15 };
const model = (s, Pp = P) => { const z = core.sizeShape(s, Pp, Pp.mode, Pp.target, Pp.a), PP = { ...Pp, t: z.t }; return { z, PP, M: core.prep(z.G, PP) }; };

test('kenara çok yakın kafes düğümü çerçeve köşesini kaldırmıyor (eskiden model boş çıkıyordu)', () => {
  for (const [s, a] of [['tri', 86.59], ['tri', 17.32], ['hex', 5.41]]) {
    const G = core.buildGeom(s, a, P);
    assert.ok(G.els.length > 0, `${s} a=${a}`);
    assert.ok(G.nodes.some(([, y]) => y < 0.01), `${s} a=${a}: alt kenarda düğüm yok`);
  }
});

test('gramaj eşitleme 40–190 g aralığında dört şekilde de hedefe ulaşıyor', () => {
  for (const target of [40, 80, 160, 190]) for (const s of ['tri', 'sq', 'pen', 'hex']) {
    const z = core.sizeShape(s, P, 'cell', target, 15);
    assert.ok(z.G.els.length > 0, `${s} ${target} g: boş model`);
    assert.ok(Math.abs(z.mass - target) <= Math.max(0.5, 0.01 * target), `${s} ${target} g: ${z.mass}`);
    assert.ok(z.a >= 4, `${s} ${target} g: hücre ${z.a} mm`);
  }
});

test('pres ve çekme: standart testle aynı tepe kuvveti, tepkiler dengede, çekme kopmayla bitiyor', () => {
  for (const s of ['sq', 'hex']) for (const sign of [1, -1]) {
    const { PP, M } = model(s), T = core.analyze(M, PP, sign), F = 4000, R = core.analyzePlaten(M, PP, sign, F);
    assert.strictEqual(R.platen.Fpk, T.Fpk);
    assert.ok(Math.abs(R.lamU - T.Fpk / F) < 1e-12);
    assert.strictEqual(R.mode, sign === 1 ? 'Plastik çökme' : 'Kopma');
    for (const sn of R.snaps) {
      let top = 0, bot = 0;
      M.nodes.forEach(([, y], i) => { if (y < 0.01) bot += sn.R[3 * i + 1]; else if (y > P.W - 0.01) top += sn.R[3 * i + 1]; });
      assert.ok(Math.abs(top + bot) < 1e-6 * (1 + sn.F), 'alt ve üst tepki dengede');
      assert.ok(Math.abs(Math.abs(top) - sn.F) < 1e-6 * (1 + sn.F), 'üst tepki = plaka kuvveti');
      assert.ok(sign === 1 ? top <= 1e-9 : top >= -1e-9, 'yön');
    }
  }
});

test('API: load alanı doğrulanıyor, eski istemci (load yok) noktasal yükle çalışıyor', () => {
  const eng = createEngine(core);
  assert.throws(() => eng.lab({ P, s: 'hex', load: 'yan' }), /load/);
  assert.throws(() => eng.lab({ P, s: 'hex', load: 'press', F: 0 }), /F/);
  const r = eng.lab({ P, s: 'hex', sup: 'alt', loads: [{ x: 75, y: 150, F: 500, ang: 270 }] });
  assert.strictEqual(r.result.load, 'point');
  const p = eng.lab({ P, s: 'hex', load: 'press', F: 5000 });
  assert.ok(p.result.R.platen && p.result.R.lamU > 2);
});
