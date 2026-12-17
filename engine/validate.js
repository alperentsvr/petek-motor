'use strict';
// Girdi doğrulama: sayfanın gönderdiği parametre nesnesi (P), şekil, mesnet ve yükler.
const SHAPES = ['tri', 'sq', 'pen', 'hex'];
const SUPPORTS = ['alt', 'altust', 'dort'];
const MODES = ['cell', 'wall', 'off'];
// alan: [min, max]
const RANGES = {
  W: [20, 600], t: [0.2, 50], tf: [0.2, 50], h: [0.5, 200], rho: [0.1, 25],
  E: [1, 1e6], nu: [0, 0.499], st: [0.01, 1e5], sc: [0.01, 1e5], target: [0.1, 1e5], a: [1, 300],
};

class InputError extends Error {
  constructor(msg) { super(msg); this.name = 'InputError'; this.status = 400; }
}

function num(v, key) {
  const x = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  if (typeof x !== 'number' || !Number.isFinite(x)) throw new InputError(`P.${key} sayı olmalı`);
  const [lo, hi] = RANGES[key];
  if (x < lo || x > hi) throw new InputError(`P.${key} ${lo} ile ${hi} arasında olmalı (gelen ${x})`);
  return x;
}

function params(P, { needSign = false } = {}) {
  if (!P || typeof P !== 'object' || Array.isArray(P)) throw new InputError('P (parametre nesnesi) gerekli');
  const out = {};
  for (const k of Object.keys(RANGES)) out[k] = num(P[k], k);
  out.rot = P.rot === true || P.rot === 'true';
  if (!MODES.includes(P.mode)) throw new InputError(`P.mode şunlardan biri olmalı: ${MODES.join(', ')}`);
  out.mode = P.mode;
  if (needSign) {
    const s = Number(P.sign);
    if (s !== 1 && s !== -1) throw new InputError('P.sign 1 (basma) ya da -1 (çekme) olmalı');
    out.sign = s;
  }
  return out;
}

function shape(s) {
  if (!SHAPES.includes(s)) throw new InputError(`s şunlardan biri olmalı: ${SHAPES.join(', ')}`);
  return s;
}

function support(sup) {
  if (!SUPPORTS.includes(sup)) throw new InputError(`sup şunlardan biri olmalı: ${SUPPORTS.join(', ')}`);
  return sup;
}

function loads(list, W) {
  if (!Array.isArray(list)) throw new InputError('loads dizi olmalı');
  if (list.length > 50) throw new InputError('en fazla 50 yük');
  return list.map((L, i) => {
    if (!L || typeof L !== 'object') throw new InputError(`loads[${i}] nesne olmalı`);
    const o = {};
    for (const k of ['x', 'y', 'F', 'ang']) {
      const v = Number(L[k]);
      if (!Number.isFinite(v)) throw new InputError(`loads[${i}].${k} sayı olmalı`);
      o[k] = v;
    }
    if (o.F < 0 || o.F > 1e7) throw new InputError(`loads[${i}].F 0 ile 1e7 N arasında olmalı`);
    if (o.x < -W || o.x > 2 * W || o.y < -W || o.y > 2 * W) throw new InputError(`loads[${i}] panelin dışında`);
    o.id = L.id === undefined ? i + 1 : L.id;
    if (typeof o.id !== 'number' && typeof o.id !== 'string') throw new InputError(`loads[${i}].id geçersiz`);
    return o;
  });
}

// Yük tipi: point (noktasal kuvvetler), press (üstten pres), pull (çekme). Eski istemciler göndermez: point.
const LOADS = ['point', 'press', 'pull'];
function loadKind(k) {
  if (k === undefined || k === null) return 'point';
  if (!LOADS.includes(k)) throw new InputError(`load şunlardan biri olmalı: ${LOADS.join(', ')}`);
  return k;
}
function force(F) {
  const x = Number(F);
  if (!Number.isFinite(x) || x <= 0 || x > 1e7) throw new InputError('F 0 ile 1e7 N arasında olmalı');
  return x;
}

module.exports = { InputError, params, shape, support, loads, loadKind, force, LOADS, SHAPES, SUPPORTS, MODES };
