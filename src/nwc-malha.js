// Malhas de um trecho do modelo prontas para o NWD: solda os vértices, grava o registro e dá a cada forma uma assinatura que não muda quando a peça é girada ou movida
import { W, tokens, packBits, meshRecord } from './nwc-base.js';
const FT = 1 / .3048, GRADE = 65536; // pés; 1/65536 de pé são 0,005 mm: sobra precisão e o arquivo comprime melhor
class Cresce { constructor(T, n = 1 << 16) { this.a = new T(n); this.n = 0; } cabe(k) { if (this.n + k > this.a.length) { const b = new this.a.constructor(Math.max(this.a.length * 2, this.n + k)); b.set(this.a.subarray(0, this.n)); this.a = b; } return this.a; } fim() { return this.a.slice(0, this.n); } }
/** g: { pos, idx, col } do trecho; d: { items: [peça, início, quantidade]*, R, tr, O, lim (triângulos por registro), nwd, unica: uma cor só } */
export function malhas(g, d, vistas) {
  const { R, tr: t, O, lim, nwd } = d, { pos, idx } = g, nv = pos.length / 3, cb = g.col.byteOffset % 4 ? g.col.slice() : g.col, cor = d.unica ? new Uint32Array(nv) : new Uint32Array(cb.buffer, cb.byteOffset, nv);
  const rec = new Cresce(Uint8Array, 1 << 20), loc = new Cresce(Float32Array, 1 << 17), num = new Cresce(Uint32Array, 4096), dbl = new Cresce(Float64Array, 4096), cx = new Cresce(Float32Array, 4096);
  const de = new Int32Array(nv), marca = new Uint32Array(nv); let vez = 0, tab = new Int32Array(8192), P = new Float32Array(lim * 9), C = new Uint32Array(lim * 3), X = new Float64Array(lim * 9); const fb = new Uint32Array(P.buffer);
  const parte = (id, tri, a, b) => {
    let nt = b - a; vez++; let n = 0; const lo = [1 / 0, 1 / 0, 1 / 0], hi = [-1 / 0, -1 / 0, -1 / 0];
    for (let q = a, w = 0; q < b; q++) for (let j = 0; j < 3; j++) { const v = idx[tri[q] + j]; if (marca[v] !== vez) { marca[v] = vez; de[v] = n; const x = pos[v * 3] + O[0], y = pos[v * 3 + 1] + O[1], z = pos[v * 3 + 2] + O[2]; for (let r = 0; r < 3; r++) { const u = R[r * 3] * x + R[r * 3 + 1] * y + R[r * 3 + 2] * z + t[r]; X[n * 3 + r] = u; if (u < lo[r]) lo[r] = u; if (u > hi[r]) hi[r] = u; } n++; } C[w++] = de[v]; }
    const c = lo.map((x, j) => (x + hi[j]) / 2), mn = [1 / 0, 1 / 0, 1 / 0], mx = [-1 / 0, -1 / 0, -1 / 0], m = new Int32Array(n); let np = 0;
    // Solda pelos valores já arredondados
    let cap = 64; while (cap < n * 2) cap *= 2; if (tab.length < cap) tab = new Int32Array(cap); else tab.fill(0, 0, cap); const mask = cap - 1;
    for (let i = 0; i < n; i++) { const o = np * 3; for (let r = 0; r < 3; r++) P[o + r] = Math.round((X[i * 3 + r] - c[r]) * FT * GRADE) / GRADE + 0; const A = fb[o], B = fb[o + 1], D = fb[o + 2]; let h = Math.imul(A ^ Math.imul(B, 0x9e3779b1) ^ Math.imul(D, 0x85ebca6b), 0xc2b2ae35); h = (h ^ h >>> 15) & mask; for (let q; ; h = (h + 1) & mask) { q = tab[h]; if (!q) { tab[h] = ++np; m[i] = np - 1; break; } q--; if (fb[q * 3] === A && fb[q * 3 + 1] === B && fb[q * 3 + 2] === D) { m[i] = q; break; } } }
    for (let i = 0; i < np * 3; i += 3) for (let r = 0; r < 3; r++) { const x = P[i + r]; if (x < mn[r]) mn[r] = x; if (x > mx[r]) mx[r] = x; }
    // Triângulos sem área (dois cantos no mesmo ponto) ou com número inválido não vão para o arquivo
    { let w = 0; for (let i = 0; i < nt * 3; i += 3) { const x = m[C[i]], y = m[C[i + 1]], z = m[C[i + 2]]; if (x === y || y === z || x === z) continue; C[w++] = x; C[w++] = y; C[w++] = z; } if (w < nt * 3) { const nv2 = new Int32Array(np).fill(-1), Q = P.slice(0, np * 3); let k = 0; for (let i = 0; i < w; i++) { const v = C[i]; if (nv2[v] < 0) { nv2[v] = k; P[k * 3] = Q[v * 3]; P[k * 3 + 1] = Q[v * 3 + 1]; P[k * 3 + 2] = Q[v * 3 + 2]; k++; } C[i] = nv2[v]; } np = k; } nt = w / 3; if (!nt || !Number.isFinite(c[0] + c[1] + c[2] + mn[0] + mn[1] + mn[2] + mx[0] + mx[1] + mx[2])) return; }
    // Assinatura: quem liga com quem, e a distância média ao centro
    let s1 = nt, s2 = np; for (let i = 0; i < nt * 3; i++) { const v = C[i]; s1 = Math.imul(s1 ^ v, 16777619); s2 = Math.imul(s2 ^ v + i, 0x5bd1e995) + 1 | 0; }
    let gx = 0, gy = 0, gz = 0; for (let i = 0; i < np * 3; i += 3) { gx += P[i]; gy += P[i + 1]; gz += P[i + 2]; } gx /= np; gy /= np; gz /= np; let med = 0; for (let i = 0; i < np * 3; i += 3) med += Math.sqrt((P[i] - gx) ** 2 + (P[i + 1] - gy) ** 2 + (P[i + 2] - gz) ** 2); med /= np;
    // Forma que este processo já gravou: vai só a posição e o giro
    const Q = P.slice(0, np * 3), h = vistas.acha(s1 >>> 0, s2 >>> 0, med, Q); let len = 0;
    if (!h) { const r = nwd ? registro8(P, np, C, nt) : meshRecord(solto(P, C, nt)); len = r.length; rec.cabe(len).set(r, rec.n); rec.n += len; loc.cabe(np * 3).set(Q, loc.n); loc.n += np * 3; vistas.poe(Q, vistas.ult = (vistas.ult ?? -1) + 1); }
    num.cabe(7).set([id[0], id[1], nt, np, len, h ? h.g : s1 >>> 0, s2 >>> 0], num.n); num.n += 7; dbl.cabe(12).set([id[2], ...c, med, ...(h ? [...h.t, ...(h.q || [0, 0, 0, 0])] : [0, 0, 0, 0, 0, 0, 0])], dbl.n); dbl.n += 12; cx.cabe(6).set([...mn, ...mx], cx.n); cx.n += 6;
  };
  let tri = new Uint32Array(1024); for (let i = 0; i < d.items.length; i += 3) {
    const e = d.items[i], s = d.items[i + 1], q = d.items[i + 2], nt = q / 3; if (!nt) continue; if (tri.length < nt) tri = new Uint32Array(nt * 2);
    const k0 = cor[idx[s]]; let igual = true; for (let j = 0; j < nt; j++) { tri[j] = s + j * 3; if (cor[idx[s + j * 3]] !== k0) igual = false; }
    if (igual) for (let o = 0; o < nt; o += lim) parte([k0, 0, e], tri, o, Math.min(nt, o + lim));
    else { const by = new Map(); for (let j = 0; j < nt; j++) { const k = cor[idx[tri[j]]], a = by.get(k); a ? a.push(tri[j]) : by.set(k, [tri[j]]); } for (const [k, a] of by) for (let o = 0; o < a.length; o += lim) parte([k, 0, e], a, o, Math.min(a.length, o + lim)); }
  }
  return { rec: rec.fim(), pos: loc.fim(), num: num.fim(), dbl: dbl.fim(), cx: cx.fim() };
}
function solto(P, C, nt) { const o = new Float32Array(nt * 9); for (let i = 0; i < nt * 3; i++) for (let r = 0; r < 3; r++) o[i * 3 + r] = P[C[i] * 3 + r]; return o; }
const EIXO = new Map([[127, 0], [-127, 1], [127 * 256, 2], [-127 * 256, 3], [127 * 65536, 4], [-127 * 65536, 5]]);
// O mesmo registro de meshRecord8, a partir de vértices já soldados
export function registro8(P, np, C, nt) {
  const N = new Map(), T = new Map(), pal = [], pi = [], ni = [], canto = new Int32Array(nt * 3);
  for (let i = 0; i < nt; i++) {
    const A = C[i * 3] * 3, B = C[i * 3 + 1] * 3, D = C[i * 3 + 2] * 3, a = P[B] - P[A], b = P[B + 1] - P[A + 1], c = P[B + 2] - P[A + 2], d = P[D] - P[A], e = P[D + 1] - P[A + 1], f = P[D + 2] - P[A + 2], x = b * f - c * e, y = c * d - a * f, z = a * e - b * d, l = Math.sqrt(x * x + y * y + z * z), q = l ? Math.round(x / l * 127) | 0 : 0, r = l ? Math.round(y / l * 127) | 0 : 0, s = l ? Math.round(z / l * 127) | 0 : 127, k = q + r * 256 + s * 65536, ax = EIXO.get(k);
    let m = ax !== undefined ? -ax - 1 : N.get(k); if (m === undefined) { N.set(k, (m = pal.length / 3)); pal.push(q, r, s); }
    for (let j = 0; j < 3; j++) { const p = C[i * 3 + j], h = p * 65536 + m + 6; let v = T.get(h); if (v === undefined) { T.set(h, (v = pi.length)); pi.push(p); ni.push(m); } canto[i * 3 + j] = v; }
  }
  const w = new W(np * 12 + canto.length * 2 + 600), p1 = pi.length, n3 = np * 3; w.i(100, 94, 101, 60, p1, n3); w.need(n3 * 4); w.b.set(new Uint8Array(P.buffer, P.byteOffset, n3 * 4), w.n); w.n += n3 * 4; if (np !== p1) tokens(w, pi);
  w.i(0, 102, 100, -p1, pal.length / 3); if (pal.length) packBits(w, pal.map(x => x & 255), 8); if (pal.length / 3 !== p1) tokens(w, ni); w.i(0, nt, 3, nt); packBits(w, new Uint8Array(nt).fill(3), 3); w.i(canto.length); tokens(w, canto); return w.end();
}
