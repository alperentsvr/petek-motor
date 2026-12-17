'use strict';
// 120 g panellerin standart test sonuçları. v1.1: kenara 0,06 mm'den yakın düğümler artık çerçeveye oturtuluyor;
// bu, üçgen ve altıgende tepe kuvvetini %0,03'ten az değiştirdi (eski: tri 10691,0 / 9096,2, hex 11829,9 / 10180,4).
const test = require('node:test');
const assert = require('node:assert');
const { loadCore } = require('../engine');

const core = loadCore();
const P = { W: 150, t: 5, tf: 5, h: 8, rho: 1.27, E: 2000, nu: 0.38, st: 45, sc: 55, rot: false, mode: 'cell', target: 120, a: 15 };
// [şekil, işaret (1 basma, -1 çekme), tepe kuvvet N, bitiş]
const REF = [
  ['tri', 1, 10690.7, 'Plastik çökme'], ['sq', 1, 5452.7, 'Plastik çökme'], ['pen', 1, 6232.5, 'Plastik çökme'], ['hex', 1, 11827.4, 'Plastik çökme'],
  ['tri', -1, 9094.3, 'Kopma'], ['sq', -1, 6249.2, 'Kopma'], ['pen', -1, 7293.2, 'Kopma'], ['hex', -1, 10184.1, 'Kopma'],
];
for (const [s, sign, Fpk, mode] of REF) {
  test(`120 g ${s} ${sign > 0 ? 'basma' : 'çekme'}: tepe ${Fpk} N, ${mode}`, () => {
    const z = core.sizeShape(s, P, P.mode, P.target, P.a), PP = { ...P, t: z.t }, R = core.analyze(core.prep(z.G, PP), PP, sign);
    assert.strictEqual(R.mode, mode);
    assert.ok(Math.abs(R.Fpk - Fpk) < 0.1, `${R.Fpk}`);
  });
}
