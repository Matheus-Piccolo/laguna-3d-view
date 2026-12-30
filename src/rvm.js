// Lê RVM (AVEVA PDMS, E3D e Marine) e o arquivo de atributos (ATT). Formato e cores a partir do projeto rvmparser (MIT, Christopher Dyken)
import { ShapeUtils, Vector2 } from 'three';

export const erro = m => new Error(m);
// Cores padrão do AVEVA: 1 a 32 (33 a 64 repetem) e 206 a 255
const BAIXO = '000000cc0000ed9900cccc0000cc0000eded0000ccdd00ddcc2b2bfffffff97f70bfbfbfa8a8a88c668cf4f4f48e236b00ff7ff4ddb2edc9334775ffede8aaed1189238e23ffa500edede0ed75214782b5ffffff2d2d4f00007fcc919ecc5b44', ALTO = '000000fffffff4f4f4edede0a8a8a8bfbfbf518c8c2d4f4fcc0000ff0000cc5b44ff63478c668ced1189cc919ef97f70ed9900ffa500ff7f008e236bcccc00edc933ededd1ede8aa99cc3300ff7f00cc00238e232d4f2d00eded00bfcc75edc60000cc4775ff00007fafe0e52d2d4f4782b5330066660099ed82eddd00ddf4f4dbf4ddb2db9370f4a55ecc2b2b9e9e5eed75218c4414';
const hex = (s, i) => [0, 2, 4].map(k => parseInt(s.slice(i * 6 + k, i * 6 + k + 2), 16));
const CINZA = [120, 120, 120], corDe = (n, proprias) => proprias.get(n) || (n >= 1 && n <= 64 ? hex(BAIXO, (n - 1) % 32) : n >= 206 && n <= 255 ? hex(ALTO, n - 206) : null);

/** { grupos: [{ nome, cor, alfa, formas, filhos }], obstrucoes, ruins } ; cada forma: { tipo, M, v } */
export function ler(u8, progresso = () => {}) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), N = u8.length; let p = 0, enc = 'utf-8', dec;
  if (/^\s*HEAD\s*[\r\n]/.test(new TextDecoder('latin1').decode(u8.subarray(0, 40)))) throw erro('este RVM foi exportado em texto. No AVEVA, exporte em formato binário.');
  const u32 = () => { const x = dv.getUint32(p); p += 4; return x; }, f32 = () => { const x = dv.getFloat32(p); p += 4; return x; }, fs = n => Array.from({ length: n }, f32);
  const str = () => { const n = u32() * 4; if (p + n > N) throw erro('o conteúdo não é de um arquivo {0} válido.\u0001RVM'); let e = p; while (e < p + n && u8[e]) e++; const s = (dec ||= new TextDecoder(enc)).decode(u8.subarray(p, e)); p += n; return s; };
  const cabeca = () => { if (p + 24 > N) return null; let id = ''; for (let i = 0; i < 4; i++) id += String.fromCharCode(u32()); const prox = u32(); p += 4; return { id, prox }; };
  let h = cabeca(); if (h?.id !== 'HEAD') throw erro('o conteúdo não é de um arquivo {0} válido.\u0001RVM');
  const vh = u32(); str(); str(); str(); str(); if (vh >= 2) { const e = str(); if (e && !/UTF-?8/i.test(e)) { enc = /1252|8859|latin/i.test(e) ? 'windows-1252' : /shift|jis|932/i.test(e) ? 'shift_jis' : /936|gb/i.test(e) ? 'gb18030' : 'windows-1252'; } } dec = null; p = h.prox;
  const raiz = { nome: '', cor: null, alfa: 1, formas: [], filhos: [] }, pilha = [raiz], proprias = new Map(); let obstrucoes = 0, ruins = 0, k = 0, modelo = '';
  while ((h = cabeca()) && h.id !== 'END:') {
    const topo = pilha.at(-1), fim = h.prox; if (fim && (fim < p || fim > N)) throw erro('o conteúdo não é de um arquivo {0} válido.\u0001RVM');
    if (h.id === 'MODL') { u32(); str(); modelo = str(); }
    else if (h.id === 'CNTB') { const v = u32(), nome = str(); p += 12; const mat = u32(), t = v > 2 ? u8[p] : 0; const g = { nome, cor: corDe(mat, proprias) || topo.cor, mat, alfa: v > 2 ? 1 - Math.min(100, t) / 100 : topo.alfa, formas: [], filhos: [] }; topo.filhos.push(g); pilha.push(g); }
    else if (h.id === 'CNTE') { if (pilha.length > 1) pilha.pop(); u32(); }
    else if (h.id === 'COLR') { u32(); const n = u32(); proprias.set(n, [u8[p], u8[p + 1], u8[p + 2]]); }
    else if (h.id === 'PRIM' || h.id === 'INSU' || h.id === 'OBST') {
      u32(); const tipo = u32(), m = fs(12); p += 24; let alfa = topo.alfa; if (h.id !== 'PRIM') { alfa = 1 - Math.min(100, u8[p]) / 100; p += 4; }
      const n = { 1: 7, 2: 3, 3: 4, 4: 3, 5: 2, 6: 2, 7: 9, 8: 2, 9: 1, 10: 2 }[tipo]; let v = null;
      if (tipo === 11) { v = []; for (let a = u32(); a--;) { const q = []; for (let b = u32(); b--;) { const c = u32(); if (p + c * 24 > N) throw erro('o conteúdo não é de um arquivo {0} válido.\u0001RVM'); q.push(fs(c * 6)); } v.push(q); } } else if (n) v = fs(n);
      // Volumes de obstrução só servem para cálculo de interferência no AVEVA
      if (h.id === 'OBST') obstrucoes++; else if (!v || !m.every(Number.isFinite) || (tipo !== 11 && !v.every(Number.isFinite))) ruins++; else if (tipo !== 10) topo.formas.push({ tipo, v, alfa, M: [m[0] * 1000, m[1] * 1000, m[2] * 1000, 0, m[3] * 1000, m[4] * 1000, m[5] * 1000, 0, m[6] * 1000, m[7] * 1000, m[8] * 1000, 0, m[9], m[10], m[11], 1] });
      if (++k % 5000 === 0) progresso(p / N);
    } else ruins++;
    if (fim) p = fim;
  }
  // As cores do arquivo podem vir depois dos grupos que as usam
  if (proprias.size) { const re = (g, pai) => { g.cor = (g.mat !== undefined && corDe(g.mat, proprias)) || pai; g.filhos.forEach(x => re(x, g.cor)); }; raiz.filhos.forEach(g => re(g, null)); }
  const cinza = g => { g.cor ||= CINZA; g.filhos.forEach(cinza); }; raiz.filhos.forEach(cinza);
  return { grupos: raiz.filhos, modelo, obstrucoes, ruins };
}

/* ---------- formas ---------- */
const PI2 = 2 * Math.PI, TOL = .5; // mm, a unidade em que as formas vêm gravadas
const voltas = (arco, raio) => { const m = Math.max(2, Math.ceil(12 * arco / PI2)), M = Math.max(3, Math.ceil(48 * arco / PI2)); return Math.min(M, Math.max(m, Math.ceil(arco / Math.acos(Math.max(-1, 1 - Math.min(1, TOL / Math.max(raio, 1e-6))))) || m)); };
class Malha { constructor() { this.P = []; this.N = []; this.I = []; } v(x, y, z, a, b, c) { this.P.push(x, y, z); this.N.push(a, b, c); return this.P.length / 3 - 1; } t(a, b, c) { this.I.push(a, b, c); } q(a, b, c, d) { this.I.push(a, b, c, c, d, a); }
  face(l, n) { const k = l.map(p => this.v(...p, ...n)); for (let i = 1; i + 1 < k.length; i++) this.t(k[0], k[i], k[i + 1]); }
  pronta() { return { pos: Float32Array.from(this.P), nrm: Float32Array.from(this.N), idx: Uint32Array.from(this.I) }; } }
const normal = (a, b, c) => { const u = b.map((x, i) => x - a[i]), w = c.map((x, i) => x - a[i]); return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; };
function caixa(m, base, topo) { // base e topo: 4 cantos em sentido anti-horário visto de cima
  m.face([base[3], base[2], base[1], base[0]], [0, 0, -1]); m.face(topo, [0, 0, 1]); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, l = [base[i], base[j], topo[j], topo[i]]; let n = normal(l[0], l[1], l[2]); if (Math.hypot(...n) < 1e-12) n = normal(l[0], l[2], l[3]); m.face(l, n); }
}
const reto = (a, b, h, ox = 0, oy = 0) => [[-a / 2 + ox, -b / 2 + oy, h], [a / 2 + ox, -b / 2 + oy, h], [a / 2 + ox, b / 2 + oy, h], [-a / 2 + ox, b / 2 + oy, h]];
function tronco(m, rb, rt, h, off = [0, 0], bs = [0, 0], ts = [0, 0]) {
  const n = voltas(PI2, Math.max(rb, rt)), B = [], T = [], ox = off[0] / 2, oy = off[1] / 2, mb = bs.map(Math.tan), mt = ts.map(Math.tan), k = [];
  for (let i = 0; i < n; i++) { const c = Math.cos(PI2 * i / n), s = Math.sin(PI2 * i / n), nz = h ? -(rt - rb + off[0] * c + off[1] * s) / h : 0; B.push([rb * c - ox, rb * s - oy, -h / 2 + mb[0] * rb * c + mb[1] * rb * s]); T.push([rt * c + ox, rt * s + oy, h / 2 + mt[0] * rt * c + mt[1] * rt * s]); k.push([m.v(...B[i], c, s, nz), m.v(...T[i], c, s, nz)]); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; m.q(k[i][0], k[j][0], k[j][1], k[i][1]); }
  if (rb > 1e-6) m.face(B.slice().reverse(), [Math.sin(bs[0]) * Math.cos(bs[1]), Math.sin(bs[1]), -Math.cos(bs[0]) * Math.cos(bs[1])]); if (rt > 1e-6) m.face(T, [-Math.sin(ts[0]) * Math.cos(ts[1]), -Math.sin(ts[1]), Math.cos(ts[0]) * Math.cos(ts[1])]);
}
function esfera(m, r, arco, z0, ez) {
  const n = voltas(PI2, r), a = Math.max(2, Math.ceil(n * arco / PI2)), g = []; if (!Number.isFinite(ez)) ez = 0;
  for (let i = 0; i <= a; i++) { const t = arco * i / a, w = Math.sin(t), c = Math.cos(t), l = []; for (let j = 0; j < n; j++) { const x = w * Math.cos(PI2 * j / n), y = w * Math.sin(PI2 * j / n); l.push(m.v(r * x, r * y, r * ez * c + z0, x, y, ez ? c / ez : 1)); } g.push(l); }
  for (let i = 0; i < a; i++) for (let j = 0; j < n; j++) { const k = (j + 1) % n; if (i) m.t(g[i][j], g[i + 1][k], g[i][k]); if (i < a - 1 || arco < Math.PI - 1e-3) m.t(g[i][j], g[i + 1][j], g[i + 1][k]); }
}
function facetas(m, pols) {
  for (const pol of pols) {
    const cs = pol.filter(c => c.length >= 18 && c.every(Number.isFinite)); if (!cs.length) continue; const V = cs.map(c => { const l = []; for (let i = 0; i < c.length; i += 6) l.push(c.slice(i, i + 6)); return l; });
    if (V.length === 1 && V[0].length === 3) { const k = V[0].map(x => m.v(...x)); m.t(...k); continue; }
    // Plano do contorno de fora (Newell) e corte em triângulos, com furos
    const nw = l => { const n = [0, 0, 0]; l.forEach((a, i) => { const b = l[(i + 1) % l.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); }); return n; };
    const ns = V.map(nw), tam = ns.map(n => Math.hypot(...n)), fora = tam.indexOf(Math.max(...tam)), n = ns[fora]; if (tam[fora] < 1e-14) continue; const ax = n.map(Math.abs), e = ax[2] >= ax[0] && ax[2] >= ax[1] ? [0, 1, n[2] < 0] : ax[1] >= ax[0] ? [2, 0, n[1] < 0] : [1, 2, n[0] < 0], p2 = x => new Vector2(e[2] ? -x[e[0]] : x[e[0]], x[e[1]]);
    const ord = [V[fora], ...V.filter((_, i) => i !== fora)], tri = ShapeUtils.triangulateShape(ord[0].map(p2), ord.slice(1).map(l => l.map(p2))), k = ord.flat().map(x => m.v(...x)); for (const t of tri) m.t(k[t[0]], k[t[1]], k[t[2]]);
  }
}
/** Uma forma vira { pos, nrm, idx } no próprio sistema dela */
export function malha({ tipo, v }) {
  const m = new Malha();
  if (tipo === 1) caixa(m, reto(v[0], v[1], -v[6] / 2, -v[4] / 2, -v[5] / 2), reto(v[2], v[3], v[6] / 2, v[4] / 2, v[5] / 2));
  else if (tipo === 2) caixa(m, reto(v[0], v[1], -v[2] / 2), reto(v[0], v[1], v[2] / 2));
  else if (tipo === 3) {
    const [ri, re, h, arco] = v, n = voltas(arco, re), S = [[re, -h / 2], [re, h / 2], [ri, h / 2], [ri, -h / 2]], at = (i, k) => { const t = arco * i / n; return [S[k][0] * Math.cos(t), S[k][0] * Math.sin(t), S[k][1]]; };
    for (let k = 0; k < 4; k++) { const q = (k + 1) % 4, nn = i => { const t = arco * i / n; return [[Math.cos(t), Math.sin(t), 0], [0, 0, 1], [-Math.cos(t), -Math.sin(t), 0], [0, 0, -1]][k]; }; let a = null; for (let i = 0; i <= n; i++) { const b = [m.v(...at(i, k), ...nn(i)), m.v(...at(i, q), ...nn(i))]; if (a) m.q(a[0], b[0], b[1], a[1]); a = b; } }
    if (arco < PI2 - 1e-4) { m.face([0, 1, 2, 3].map(k => at(0, k)), [0, -1, 0]); m.face([3, 2, 1, 0].map(k => at(n, k)), [-Math.sin(arco), Math.cos(arco), 0]); }
  } else if (tipo === 4) {
    const [R, r, arco] = v, n = voltas(arco, R + r), s = voltas(PI2, r), g = [], at = (t, f) => [(R + r * Math.cos(f)) * Math.cos(t), (R + r * Math.cos(f)) * Math.sin(t), r * Math.sin(f)];
    for (let i = 0; i <= n; i++) { const t = arco * i / n; g.push(Array.from({ length: s }, (_, j) => { const f = PI2 * j / s; return m.v(...at(t, f), Math.cos(f) * Math.cos(t), Math.cos(f) * Math.sin(t), Math.sin(f)); })); }
    for (let i = 0; i < n; i++) for (let j = 0; j < s; j++) { const k = (j + 1) % s; m.q(g[i][j], g[i + 1][j], g[i + 1][k], g[i][k]); }
    if (arco < PI2 - 1e-4) { const c = t => Array.from({ length: s }, (_, j) => at(t, PI2 * j / s)); m.face(c(0), [0, -1, 0]); m.face(c(arco).reverse(), [-Math.sin(arco), Math.cos(arco), 0]); }
  } else if (tipo === 5) esfera(m, v[0], Math.PI / 2, 0, v[1] / v[0]);
  else if (tipo === 6) { const [c, h] = v, r = (c * c + h * h) / (2 * h); let a = Math.asin(Math.min(1, c / r)); if (h > c) a = Math.PI - a; esfera(m, r, a, h - r, 1); }
  else if (tipo === 7) tronco(m, v[0], v[1], v[2], [v[3], v[4]], [v[5], v[6]], [v[7], v[8]]);
  else if (tipo === 8) tronco(m, v[0], v[0], v[1]); else if (tipo === 9) esfera(m, v[0] / 2, Math.PI, 0, 1); else if (tipo === 11) facetas(m, v);
  return m.pronta();
}

/** Atributos (ATT ou TXT exportado junto): Map do caminho dos nomes -> [[nome, valor]] */
export function atributos(u8) {
  const s = new TextDecoder(u8[0] === 0xff && u8[1] === 0xfe ? 'utf-16le' : 'utf-8').decode(u8), o = new Map(), pilha = [], prim = /^\ufeff?.*?start\s*:/.test(s.slice(0, 300)); if (!prim && !/^\s*NEW\s/m.test(s.slice(0, 4000))) return o;
  let i = s.indexOf('\n') + 1; while (i > 0 && i < s.length) {
    let f = s.indexOf('\n', i); if (f < 0) f = s.length; const l = s.slice(i, f).trim(); i = f + 1; if (!l) continue;
    if (/^NEW\s/.test(l)) { const nome = l.slice(4).trim(), pai = pilha.at(-1), c = (pai ? pai.c + '\n' : '') + nome, x = { c, l: nome === 'Header Information' && !pai ? [] : o.get(c) || [] }; if (nome !== 'Header Information' || pai) o.set(c, x.l); pilha.push(x); } else if (/^END\b/.test(l) && !l.includes(':=')) pilha.pop();
    else { const x = pilha.at(-1); if (x) for (const a of l.split('&end&')) { const k = a.indexOf(':='); if (k < 1) continue; let v = a.slice(k + 2).trim(); if (v.length > 1 && v[0] === "'" && v.at(-1) === "'") v = v.slice(1, -1); x.l.push([a.slice(0, k).trim(), v]); } }
  }
  return o;
}
