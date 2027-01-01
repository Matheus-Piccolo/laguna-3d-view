// Volume e centro de volume de uma peça a partir da malha. P: triângulos soltos (9 números cada um), em metros
// Devolve { v, c: [x, y, z], aberta, aprox }: aberta quando a malha não fecha um sólido, e aí o volume não vale
import { semCopias } from './copias.js';
const cresce = n => { let c = 16; while (c < n * 2) c *= 2; return c; };
const raiz = (p, i) => { while (p[i] !== i) { p[i] = p[p[i]]; i = p[i]; } return i; }, une = (p, a, b) => { a = raiz(p, a); b = raiz(p, b); if (a !== b) p[a] = b; };
/** Volume com os contornos soltos tampados: soma direta mais um leque em cada contorno. Para corpos que se sabe serem sólidos */
function tampa(L, at, soma) { for (const g of L.values()) for (const [a, b] of g) soma(at(g[0][0]), at(b), at(a)); }
export function massa(P, nivel = 0) {
  const nt = P.length / 9; if (!nt) return { v: 0, c: [0, 0, 0], aberta: true }; const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < lo[k]) lo[k] = P[i]; if (P[i] > hi[k]) hi[k] = P[i]; }
  const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1e-9, tol = Math.max(2e-5, diag * 2e-6), O = lo, cap = cresce(nt * 3), slot = new Int32Array(cap), id = new Int32Array(nt * 3); let nv = 0;
  // Solda os cantos iguais
  const qx = new Int32Array(nt * 3), qy = new Int32Array(nt * 3), qz = new Int32Array(nt * 3), rep = new Int32Array(nt * 3);
  for (let i = 0; i < nt * 3; i++) {
    const x = Math.round((P[i * 3] - O[0]) / tol), y = Math.round((P[i * 3 + 1] - O[1]) / tol), z = Math.round((P[i * 3 + 2] - O[2]) / tol); let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (cap - 1);
    for (;;) { const s = slot[h]; if (!s) { slot[h] = nv + 1; qx[nv] = x; qy[nv] = y; qz[nv] = z; rep[nv] = i; id[i] = nv++; break; } if (qx[s - 1] === x && qy[s - 1] === y && qz[s - 1] === z) { id[i] = s - 1; break; } h = (h + 1) & (cap - 1); }
  }
  // Arestas: quantos triângulos usam cada uma e em que sentido
  const eslot = new Int32Array(cap), ea = new Int32Array(nt * 3), eb = new Int32Array(nt * 3), nus = new Int32Array(nt * 3), t1 = new Int32Array(nt * 3), t2 = new Int32Array(nt * 3), te = new Int32Array(nt * 3).fill(-1); let ne = 0;
  const vale = t => id[t * 3] !== id[t * 3 + 1] && id[t * 3 + 1] !== id[t * 3 + 2] && id[t * 3] !== id[t * 3 + 2];
  for (let t = 0; t < nt; t++) if (vale(t)) for (let j = 0; j < 3; j++) {
    const p = id[t * 3 + j], q = id[t * 3 + (j + 1) % 3], a = Math.min(p, q), b = Math.max(p, q); let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663)) & (cap - 1);
    for (;;) { const s = eslot[h]; if (!s) { eslot[h] = ne + 1; ea[ne] = a; eb[ne] = b; t1[ne] = t; t2[ne] = -1; nus[ne] = 1; te[t * 3 + j] = ne++; break; } if (ea[s - 1] === a && eb[s - 1] === b) { if (nus[s - 1]++ === 1) t2[s - 1] = t; te[t * 3 + j] = s - 1; break; } h = (h + 1) & (cap - 1); }
  }
  if (!nivel) for (let e = 0; e < ne; e++) if (nus[e] > 3) { const Q = semCopias(P); if (Q !== P) return massa(Q, 1); break; }
  const sent = (t, e) => { for (let j = 0; j < 3; j++) if (te[t * 3 + j] === e) return id[t * 3 + j] === ea[e] ? 1 : -1; return 0; };
  // Vira os triângulos que estão ao contrário dos vizinhos
  const vira = new Int8Array(nt), casca = new Int32Array(nt).map((_, i) => i); let trocou = false;
  for (let s = 0; s < nt; s++) { if (vira[s] || !vale(s)) continue; vira[s] = 1; const f = [s]; while (f.length) { const t = f.pop(); for (let j = 0; j < 3; j++) { const e = te[t * 3 + j]; if (nus[e] !== 2) continue; const o = t1[e] === t ? t2[e] : t1[e]; if (o < 0 || o === t || vira[o]) continue; const certo = sent(t, e) * vira[t] !== sent(o, e); vira[o] = certo ? 1 : -1; if (!certo) trocou = true; f.push(o); } } }
  for (let i = 0; i < nt * 3; i++) if (te[i] >= 0) une(casca, t1[te[i]], (i / 3) | 0); // inclusive onde mais de duas faces dividem a mesma aresta
  // Faces que não se ligam às vizinhas pelos cantos são pedaços do mesmo corpo: somam juntas, com o sentido que têm no arquivo
  // Bordas soltas: uma emenda mal dividida entre duas faces tem área zero; um buraco de verdade, não
  const bv = new Int32Array(nv).map((_, i) => i); let bordas = false, solta = -1; for (let e = 0; e < ne; e++) if (nus[e] & 1) { bordas = true; une(bv, ea[e], eb[e]); }
  let area = 0, furo = 0; const at = (i, k) => P[i * 3 + k] - O[k];
  if (bordas) {
    const A = new Map(); for (let e = 0; e < ne; e++) if (nus[e] & 1) {
      const r = raiz(bv, ea[e]), t = t1[e], s = sent(t, e) * vira[t]; if (solta < 0) solta = t; else une(casca, solta, t); let g = A.get(r); if (!g) A.set(r, (g = [0, 0, 0, rep[ea[e]]]));
      const a = s > 0 ? rep[ea[e]] : rep[eb[e]], b = s > 0 ? rep[eb[e]] : rep[ea[e]], o = g[3], u = [0, 1, 2].map(k => at(a, k) - at(o, k)), w = [0, 1, 2].map(k => at(b, k) - at(o, k)); g[0] += (u[1] * w[2] - u[2] * w[1]) / 2; g[1] += (u[2] * w[0] - u[0] * w[2]) / 2; g[2] += (u[0] * w[1] - u[1] * w[0]) / 2;
    }
    for (const g of A.values()) furo += Math.hypot(g[0], g[1], g[2]);
  }
  // Cada casca fechada tem o seu volume; a que está dentro de outra, com o lado de fora trocado, é um vazio
  const C = new Map();
  for (let t = 0; t < nt; t++) {
    if (!vale(t)) continue; const r = raiz(casca, t); let g = C.get(r); if (!g) C.set(r, (g = { v: 0, m: [0, 0, 0], lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] }));
    const a = [0, 1, 2].map(k => at(t * 3, k)), b = [0, 1, 2].map(k => at(t * 3 + 1, k)), c = [0, 1, 2].map(k => at(t * 3 + 2, k)), x = [b[1] * c[2] - b[2] * c[1], b[2] * c[0] - b[0] * c[2], b[0] * c[1] - b[1] * c[0]], v = (a[0] * x[0] + a[1] * x[1] + a[2] * x[2]) / 6 * vira[t];
    g.v += v; for (let k = 0; k < 3; k++) { g.m[k] += v * (a[k] + b[k] + c[k]) / 4; g.lo[k] = Math.min(g.lo[k], a[k], b[k], c[k]); g.hi[k] = Math.max(g.hi[k], a[k], b[k], c[k]); }
    const u = [0, 1, 2].map(k => b[k] - a[k]), w = [0, 1, 2].map(k => c[k] - a[k]); area += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2;
  }
  const L = [...C.values()].sort((a, b) => Math.abs(b.v) - Math.abs(a.v)); let V = 0; const M = [0, 0, 0];
  L.forEach((g, i) => {
    let s = Math.sign(g.v) || 1; const dono = L.slice(0, Math.min(i, 60)).find(o => [0, 1, 2].every(k => g.lo[k] >= o.lo[k] - tol && g.hi[k] <= o.hi[k] + tol)), vazio = dono && !trocou && Math.sign(dono.v) !== Math.sign(g.v); if (vazio) s = -s;
    V += g.v * s; for (let k = 0; k < 3; k++) M[k] += g.m[k] * s;
  });
  const aberta = !(V > 0) || furo > area * 2e-3; let vt = 0, ct = null;
  if (aberta) {
    // Superfície a mais, como a rosca cosmética: encosta numa aresta que já tem duas faces e termina solta. Sai da conta
    const ped = new Int32Array(nt).map((_, i) => i); for (let e = 0; e < ne; e++) if (nus[e] === 2 && t2[e] >= 0) une(ped, t1[e], t2[e]); const solto = new Set(), encosta = new Set(); for (let i = 0; i < nt * 3; i++) if (te[i] >= 0) { const k = raiz(ped, (i / 3) | 0); if (nus[te[i]] === 1) solto.add(k); else if (nus[te[i]] === 3) encosta.add(k); }
    const fora = [...solto].filter(k => encosta.has(k)); if (nivel < (nt > 6000 ? 2 : 6) && fora.length > 0 && solto.size + encosta.size > fora.length) { // cada tentativa refaz a peça inteira: numa malha grande, só umas poucas
      let m = null; for (const k of fora.slice(0, nivel ? 1 : nt > 6000 ? 2 : 4)) { const Q = []; for (let t = 0; t < nt; t++) if (raiz(ped, t) !== k) for (let j = 0; j < 9; j++) Q.push(P[t * 9 + j]); if (!Q.length) continue; const x = massa(new Float32Array(Q), nivel + 1), u = x.aberta ? x.vt : x.v; if (!m || u > m.u) m = { x, u }; }
      if (m?.u > 0) return m.x.aberta ? { ...m.x, area } : { ...m.x, aprox: true };
    }
    const G = new Map(); let W = 0; const K = [0, 0, 0], soma = (a, b, c) => { const v = (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; W += v; for (let k = 0; k < 3; k++) K[k] += v * (a[k] + b[k] + c[k]) / 4; }, q = i => [at(i, 0), at(i, 1), at(i, 2)], saldo = new Int32Array(ne);
    for (let t = 0; t < nt; t++) if (vale(t)) { const p = [q(t * 3), q(t * 3 + 1), q(t * 3 + 2)]; vira[t] > 0 ? soma(p[0], p[1], p[2]) : soma(p[0], p[2], p[1]); for (let j = 0; j < 3; j++) saldo[te[t * 3 + j]] += (id[t * 3 + j] === ea[te[t * 3 + j]] ? 1 : -1) * vira[t]; }
    for (let e = 0; e < ne; e++) if (nus[e] & 1 && saldo[e]) { const k = raiz(bv, ea[e]); if (!G.has(k)) G.set(k, []); G.get(k).push(saldo[e] > 0 ? [rep[ea[e]], rep[eb[e]]] : [rep[eb[e]], rep[ea[e]]]); }
    tampa(G, q, soma); vt = Math.abs(W); if (vt > 0) ct = K.map((x, k) => x / W + O[k]); if (vt > (hi[0] - lo[0]) * (hi[1] - lo[1]) * (hi[2] - lo[2]) * 1.0001 || (ct && ct.some((x, k) => x < lo[k] - tol || x > hi[k] + tol))) { vt = 0; ct = null; }
  }
  return { vt, ct, v: V > 0 ? V : 0, c: V > 0 ? M.map((x, k) => x / V + O[k]) : O.map((x, k) => (x + hi[k]) / 2), aberta, area, aprox: trocou || (bordas && !aberta) };
}
