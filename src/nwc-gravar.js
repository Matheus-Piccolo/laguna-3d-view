// Grava arquivos do Navisworks (.nwc e .nwd). A parte do NWC foi portada do NwcIO, Copyright (c) 2026 mahach666, licença MIT.
import { zlibSync, unzlibSync } from 'fflate';
import { CENA } from './nwd-cena.js';
import { PI } from './nwc-pi.js';
const enc = new TextEncoder(), H1 = '#LcUStream-V1.1 binary double release C lichunk-008\n', H2 = '#LcUStream-V1.1 binary double release utf8 navisworks:448 lizlib\n\0\0\0\0\0\0\0', SRC = 'nwexportrevit', FT = 1 / .3048;
class W {
  constructor(n = 4096) { this.b = new Uint8Array(n); this.v = new DataView(this.b.buffer); this.n = 0; this.id = 100; }
  need(k) { if (this.n + k > this.b.length) { const b = new Uint8Array(Math.max(this.b.length * 2, this.n + k)); b.set(this.b.subarray(0, this.n)); this.b = b; this.v = new DataView(b.buffer); } }
  i(...a) { this.need(a.length * 4); for (const x of a) { this.v.setInt32(this.n, x, true); this.n += 4; } return this; }
  f(...a) { this.need(a.length * 4); for (const x of a) { this.v.setFloat32(this.n, x, true); this.n += 4; } return this; }
  align(k) { this.need(8); const e = Math.ceil(this.n / k) * k; this.b.fill(0, this.n, e); this.n = e; return this; }
  d(...a) { for (const x of a) { this.align(8); this.need(8); this.v.setFloat64(this.n, x, true); this.n += 8; } return this; }
  l(x) { this.align(8); this.need(8); this.v.setBigInt64(this.n, BigInt(x), true); this.n += 8; return this; }
  raw(b) { this.need(b.length); this.b.set(b, this.n); this.n += b.length; return this; }
  t(s) { if (s === null) return this.i(-1); const b = enc.encode(s); this.i(b.length).raw(b); return this.align(4); }
  obj(c) { const id = this.id++; this.i(id, c); return id; }
  name(a, b) { this.obj(52); return this.t(a).t(b); }
  end() { this.align(8); return this.b.slice(0, this.n); }
}
const pack = b => (b.length ? zlibSync(b, { level: 6 }) : new Uint8Array([0x78, 0x9c, 3, 0, 0, 0, 0, 1]));
function blowfish(key) {
  const T = new Uint32Array(PI.length / 8); for (let i = 0; i < T.length; i++) T[i] = parseInt(PI.substr(i * 8, 8), 16);
  const run = (l, r) => { for (let i = 0; i < 16; i++) { l = (l ^ T[i]) >>> 0; const f = (((T[18 + (l >>> 24)] + T[274 + (l >>> 16 & 255)] >>> 0 ^ T[530 + (l >>> 8 & 255)]) >>> 0) + T[786 + (l & 255)]) >>> 0; r = (r ^ f) >>> 0; [l, r] = [r, l]; } return [(r ^ T[17]) >>> 0, (l ^ T[16]) >>> 0]; };
  let p = 0; for (let i = 0; i < 18; i++) { let w = 0; for (let j = 0; j < 4; j++) { w = (w << 8 | key[p]) >>> 0; p = (p + 1) % key.length; } T[i] ^= w; }
  let l = 0, r = 0; for (let i = 0; i < T.length; i += 2) { [l, r] = run(l, r); T[i] = l; T[i + 1] = r; } return run;
}
const hexb = s => Uint8Array.from(s.match(/../g), x => parseInt(x, 16));
function container(segs) {
  const head = enc.encode(H1), dir = new W(), parts = [head]; dir.i(-1, segs.length); let off = head.length, a = 1, b = 0; const add = x => { for (const c of x) { a = (a + c) % 65521; b = (b + a) % 65521; } };
  for (const s of segs) {
    dir.t(s.name).i(s.flags ?? 1).l(off).l(s.data.length); dir.i(s.pre || 0, s.toc || 0); const f = new DataView(new ArrayBuffer(28)); f.setInt32(0, s.flags ?? 1, true); f.setBigInt64(4, BigInt(off), true); f.setBigInt64(12, BigInt(s.data.length), true); f.setInt32(20, s.pre || 0, true); f.setInt32(24, s.toc || 0, true);
    add(enc.encode(s.name)); add(new Uint8Array(f.buffer)); parts.push(s.data); off += s.data.length;
  }
  const sum = (b * 65536 + a) >>> 0, [l, r] = blowfish(hexb('5b515893711d22e3d04def350953a42550f01329064615cce3b758982927c4c1'))(sum, sum), tail = new DataView(new ArrayBuffer(16)); tail.setUint32(0, l, true); tail.setUint32(4, r, true); tail.setBigInt64(8, BigInt(off), true);
  parts.push(enc.encode(H2), pack(dir.end()), new Uint8Array(tail.buffer), head); return parts;
}
function meshRecord(tri) { // tri: Float32Array com 9 números por triângulo, em pés
  const nv = tri.length / 3, nt = nv / 3, w = new W(nv * 20 + 200); w.i(100, 94, 101, 60, nv, 3 * nv); w.need(tri.length * 4); for (let i = 0; i < tri.length; i++) { w.v.setFloat32(w.n, tri[i], true); w.n += 4; }
  w.i(0, 102, 100, -nv, nv); let hi = 0, half = false; const put = x => { const s = Math.round(x * 32767) & 0xffff; if (!half) hi = s; else w.i(hi << 16 | s); half = !half; };
  for (let i = 0; i < tri.length; i += 9) { const a = tri[i + 3] - tri[i], b = tri[i + 4] - tri[i + 1], c = tri[i + 5] - tri[i + 2], d = tri[i + 6] - tri[i], e = tri[i + 7] - tri[i + 1], f = tri[i + 8] - tri[i + 2], x = b * f - c * e, y = c * d - a * f, z = a * e - b * d, l = Math.hypot(x, y, z) || 1; for (let k = 0; k < 3; k++) { put(x / l); put(y / l); put(z / l); } }
  if (half) w.i(hi << 16); w.i(0, nt, 2, nt); for (let i = 0; i < Math.floor(nt / 16); i++) w.i(-1); if (nt % 16) w.i(-1 << (32 - 2 * (nt % 16))); w.i(0); return w.end();
}
/* ---------- registro de malha como o próprio NWD guarda: vértices reaproveitados, normais em 8 bits, listas compactadas ---------- */
// Cada valor é novo (na sequência), repetição do anterior, cópia de um ponto atrás ou literal; negativos são normais nos eixos
function tokens(w, val) {
  const at = new Map(), out = []; let next = 0, n = 0;
  while (n < val.length) {
    const v = val[n];
    if (v === next) { let k = 1; while (k < 64 && n + k < val.length && val[n + k] === next + k) k++; out.push(k - 1); for (let i = 0; i < k; i++) at.set(next + i, n + i); next += k; n += k; continue; }
    if (n && v === val[n - 1]) { let k = 1; while (k < 64 && n + k < val.length && val[n + k] === v) k++; out.push(0x7f + k); n += k; at.set(v, n - 1); continue; }
    if (v < 0) out.push(0xcf - v); else { const d = n - at.get(v); if (d === n || d > 4095) out.push(0xf0, v >> 8, v & 255); else if (d < 64) out.push(0x40 + d); else out.push(0xe0 | d >> 8, d & 255); } at.set(v, n); n++;
  }
  w.raw(Uint8Array.from(out)); w.align(4);
}
function packBits(w, vals, bits) { const o = new Uint32Array(Math.ceil(vals.length * bits / 32)); let b = 0; for (const v of vals) { const i = b >>> 5, room = 32 - (b & 31); if (bits <= room) o[i] = (o[i] | v << (room - bits)) >>> 0; else { o[i] = (o[i] | v >>> (bits - room)) >>> 0; o[i + 1] = (o[i + 1] | v << (32 - bits + room)) >>> 0; } b += bits; } w.raw(new Uint8Array(o.buffer)); }
const AXES = ['127,0,0', '-127,0,0', '0,127,0', '0,-127,0', '0,0,127', '0,0,-127'];
function meshRecord8(tri) {
  const P = new Map(), N = new Map(), R = new Map(), pos = [], pal = [], pi = [], ni = [], corner = [], nt = tri.length / 9, dv = new DataView(new ArrayBuffer(12));
  for (let i = 0; i < tri.length; i += 9) {
    const a = tri[i + 3] - tri[i], b = tri[i + 4] - tri[i + 1], c = tri[i + 5] - tri[i + 2], d = tri[i + 6] - tri[i], e = tri[i + 7] - tri[i + 1], f = tri[i + 8] - tri[i + 2], n = [b * f - c * e, c * d - a * f, a * e - b * d], l = Math.hypot(...n) || 1, q = n.map(x => Math.round(x / l * 127) || 0), k = q.join(), ax = AXES.indexOf(k); let m = ax >= 0 ? -ax - 1 : N.get(k); if (m === undefined) { N.set(k, (m = pal.length / 3)); pal.push(...q); }
    for (let j = 0; j < 3; j++) {
      const o = i + j * 3; dv.setFloat32(0, tri[o]); dv.setFloat32(4, tri[o + 1]); dv.setFloat32(8, tri[o + 2]); const h = dv.getUint32(0) + ',' + dv.getUint32(4) + ',' + dv.getUint32(8); let p = P.get(h); if (p === undefined) { P.set(h, (p = pos.length / 3)); pos.push(tri[o], tri[o + 1], tri[o + 2]); }
      const rk = p * 65536 + m + 6; let v = R.get(rk); if (v === undefined) { R.set(rk, (v = pi.length)); pi.push(p); ni.push(m); } corner.push(v);
    }
  }
  const w = new W(pos.length * 4 + corner.length * 2 + 400), p1 = pi.length; w.i(100, 94, 101, 60, p1, pos.length); w.f(...(pos.length < 5e4 ? pos : [])); if (pos.length >= 5e4) for (const x of pos) w.f(x); if (pos.length / 3 !== p1) tokens(w, pi);
  w.i(0, 102, 100, -p1, pal.length / 3); if (pal.length) packBits(w, pal.map(x => x & 255), 8); if (pal.length / 3 !== p1) tokens(w, ni); w.i(0, nt, 3, nt); packBits(w, new Array(nt).fill(3), 3); w.i(corner.length); tokens(w, corner); return w.end();
}
// Pontos (classe 96): só as posições, como o próprio Navisworks grava os escaneamentos
function pointRecord(p) { const n = p.length / 3, w = new W(p.length * 4 + 64); w.i(100, 96, 101, 60, n, p.length); w.need(p.length * 4); for (let i = 0; i < p.length; i++) { w.v.setFloat32(w.n, p[i], true); w.n += 4; } return w.i(0, 0, 0, 0).end(); }
// Até 1.356 triângulos por registro: assim nenhuma cópia fica a mais de 4.095 posições e o código F0, que o Navisworks recusa com valor diferente de zero, nunca é preciso
const MAX = 1356 * 9;
const ascii = s => String(s).normalize('NFD').replace(/[^\x21-\x7e]+/g, '') || 'x';

/* root: { name, type, cls, kids, tabs: [{ n, rows: [[k, v]] }], meshes: [{ pos: Float64Array por triângulo em metros, color: [r,g,b,a] }] } */
export function writeNwc(root, sourceName, progress = () => {}, nwd = false) {
  const H = new W(1 << 16), P = new W(1 << 16), F = new W(1 << 16), G = [new Uint8Array(4)], lens = [], chunks = [], looks = new Map(); new DataView(G[0].buffer).setInt32(0, 65536, true);
  const all = [1 / 0, 1 / 0, 1 / 0, -1 / 0, -1 / 0, -1 / 0]; let seq = 0, props = 0, meshes = 0, total = 0, pend = new Uint8Array(65536), used = 0; const lim = nwd ? MAX : 162000, count = n => { for (const m of n.meshes || []) total += Math.ceil(m.pos.length / lim); if (n.pts) total++; (n.kids || []).forEach(count); }; count(root); if (!total) throw new Error('o arquivo não tem geometria 3D para mostrar.');
  const flush = b => { const z = pack(b); chunks.push(z.length); G.push(z); }, feed = b => { for (let o = 0; o < b.length;) { const k = Math.min(b.length - o, 65536 - used); pend.set(b.subarray(o, o + k), used); used += k; o += k; if (used === 65536) { flush(pend); used = 0; } } };
  const head = (grp, n, tabs) => { H.obj(grp ? 53 : 22); H.t(n.name).name(n.type || n.name, 'lcvis_' + ascii(n.cls || 'Group')).i(0, 0, tabs); };
  const frag = (m, s) => {
    const p = m.pos, lo = [1 / 0, 1 / 0, 1 / 0], hi = [-1 / 0, -1 / 0, -1 / 0]; for (let i = 0; i < p.length; i++) { const j = i % 3; if (p[i] < lo[j]) lo[j] = p[i]; if (p[i] > hi[j]) hi[j] = p[i]; }
    const c = lo.map((x, j) => (x + hi[j]) / 2), t = new Float32Array(p.length); for (let i = 0; i < p.length; i++) t[i] = (p[i] - c[i % 3]) * FT; const mn = [1 / 0, 1 / 0, 1 / 0], mx = [-1 / 0, -1 / 0, -1 / 0]; for (let i = 0; i < t.length; i++) { const j = i % 3; if (t[i] < mn[j]) mn[j] = t[i]; if (t[i] > mx[j]) mx[j] = t[i]; }
    const rec = m.pontos ? pointRecord(t) : nwd ? meshRecord8(t) : meshRecord(t), hash = crypto.getRandomValues(new Int32Array(1))[0], T = c.map(x => x * FT); feed(rec); lens.push(rec.length);
    F.obj(13); F.d(1).i(...(m.pontos ? [p.length / 3, 16, 0x40000100] : [p.length / 9, 4, 0x2100]), s); F.obj(14); F.d(...T); const k = (m.pontos ? 'p' : '') + m.color.join(); if (looks.has(k)) F.i(1, looks.get(k)); else { looks.set(k, F.obj(55)); F.i(1); F.obj(54); const [r, g, b, a] = m.color; const q = m.pontos ? 1 : .2; F.f(q * r, q * g, q * b, r, g, b, 0, 0, 0, 0, 0, 0, 0, 1 - a); }
    F.obj(93); F.f(...mn, ...mx).d(...T).f(1).i(hash, lens.length); for (let j = 0; j < 3; j++) { all[j] = Math.min(all[j], lo[j]); all[j + 3] = Math.max(all[j + 3], hi[j]); }; if (++meshes % 500 === 0) progress(Math.min(1, meshes / total));
  };
  const node = n => {
    const mesh = n.meshes || [], kids = n.kids || [], tem = mesh.length || n.pts, grp = seq === 0 || !tem || kids.length, tabs = (n.tabs || []).filter(t => t.rows.length); let s = ++seq; head(grp, n, tabs.length);
    for (const t of tabs) { H.i(0); P.obj(86); P.t(null).name(t.n, 'lcvis_' + ascii(t.i || t.n)).i(0, t.rows.length); for (const [k, v] of t.rows) P.name(k, 'lcvis_' + ascii(t.n) + '_' + ascii(k)).i(4).t(v); props++; }
    if (grp) { H.i(kids.length + (tem ? 1 : 0)); if (tem) { s = ++seq; head(false, n, 0); } } for (const m of mesh) for (let o = 0; o < m.pos.length; o += lim) frag(m.pos.length > lim ? { ...m, pos: m.pos.subarray(o, o + lim) } : m, s); if (n.pts) for (const x of n.pts()) frag(x, s); kids.forEach(node);
  };
  H.i(1, 0, H.id++, 1); F.i(total); node(root); F.v.setInt32(0, meshes, true); H.i(1); H.v.setInt32(4, props, true); if (used) flush(pend.slice(0, used));
  const hier = H.end(), fr = F.end(), toc = new W(); toc.i(lens.length, chunks.length, ...[]); for (const x of chunks) toc.i(x); for (const x of lens) toc.i(x); const ct = pack(toc.end()); G.push(ct); const geo = new Uint8Array(G.reduce((s, b) => s + b.length, 0)); let o = 0; for (const b of G) { geo.set(b, o); o += b.length; }
  const src = new W(); src.l(7).t(sourceName).i(-1).l(Math.floor(Date.now() / 1000)).l(-1).t(SRC).t('Prosperus View');
  const part = new W(); part.obj(32); part.t('').t(nwd ? sourceName.replace(/\.\w+$/, '') + '.nwd' : sourceName).name('File', 'LcOaPartition').i(0, nwd ? 1 : 0, 1); part.obj(31); part.t(null).d(0, ...Array.from({ length: 14 }, (_, i) => (i < 6 ? 1 : 0))).i(2, 0).d(0, 0, 0).i(0).t(SRC).i(448, 3, 1).d(0, 0, 1, 0, 0, 0).i(0).t(null).i(1).t(sourceName).d(0, 0, 0, 1, 1, 0, 0).i(1, 0);
  const pd = pack(P.end()), pt = pack(new W().i(1, pd.length).end()), pp = new Uint8Array(4 + pd.length + pt.length); pp.set(pd, 4); pp.set(pt, 4 + pd.length);
  const sp = new W(); (function grp(a, n) { if (n <= 32) { sp.i(2, n); for (let i = 0; i < n; i++) sp.i(1, a + i); return; } const r = 1 + Math.floor((n - 1) / 7); sp.i(5, 1 + Math.floor((n - 1) / r)); for (let i = 0; i < n; i += r) grp(a + i, Math.min(r, n - i)); })(0, lens.length);
  const rnd = () => crypto.getRandomValues(new Uint8Array(16)), id1 = rnd(), id2 = rnd(), box = nwd ? sourceName : 'cache', C = box + '\\', inf = new W();
  inf.i(-1, 0).raw(id1).i(0, 1, 71).t(nwd ? sourceName : sourceName.replace(/\.\w+$/, '') + '.nwc').i(0).raw(id2).i(0).t(box).i(0, 0, -1, -1, -1).raw(id2).t(box).i(0).raw(nwd ? rnd() : id1).raw(nwd ? rnd() : new Uint8Array(16));
  const one = (name, w) => ({ name, data: pack(w instanceof W ? w.end() : w) }), zero = () => new Uint8Array(8);
  const core = [{ name: C + 'LcOpNwdGeometryCompress', data: hexb('002dc362d0a4cc400a62d4a4456a9111' + (nwd ? 'b7dea850e409ef68fd9fa7f9ce890e0c7159d8c3a8ff844b' : 'e0cc23dce955195e726cf7a057b89ed524c6a35076afac74')), flags: 3 }, { name: C + 'LcOpNwdGeometry', data: geo, pre: 4, toc: ct.length }, one(C + 'LcOpNwdSharedNodes', zero()), one(C + 'LcOpNwdPartition', part), { name: C + 'LcOaPartitionProps', data: pp, pre: 4, toc: pt.length }, one(C + 'LcOpNwdLogicalHierarchy', hier), one(C + 'LcOpNwdFragments', fr), one(C + 'LcOpNwdSpatialHierarchy', sp)];
  if (!nwd) return container([one('IOExtendNwcSource', src), ...core, one(C + 'LcOpGuidStore', new W().i(1, 0)), one('LcOpOdyFileInfoChunk', inf)]);
  /* o NWD acrescenta câmera, luz, fundo e a lista de referências externas */
  const cena = k => unzlibSync(Uint8Array.from(atob(CENA[k]), c => c.charCodeAt(0))), view = cena('view').slice(), vv = new DataView(view.buffer), nome = sourceName.replace(/\.\w+$/, '') + '.nwd';
  const ctr = [0, 1, 2].map(j => (all[j] + all[j + 3]) / 2 * FT), rad = Math.max(1e-3, Math.hypot(...[0, 1, 2].map(j => all[j + 3] - all[j])) / 2 * FT), dist = rad / Math.sin(.785398 / 2) * 1.05, q = [0, 1, 2, 3].map(j => vv.getFloat64(32 + j * 8, true)), dir = (([x, y, z, w]) => [-2 * (x * z + w * y), -2 * (y * z - w * x), -(1 - 2 * (x * x + y * y))])(q);
  ctr.forEach((c, j) => vv.setFloat64(8 + j * 8, c - dir[j] * dist, true)); vv.setFloat64(80, Math.max(dist - rad * 1.1, dist / 1000), true); vv.setFloat64(88, dist + rad * 1.1, true); vv.setFloat64(264, dist, true);
  const xref = JSON.stringify({ Type: 'XRefTable', Version: 1, SavedFilename: nome, Table: [] });
  return container([...core, one(C + 'LcOpGuidStore', new W().i(1, 1).raw(id2)), one(C + 'LcOpNwdStats', new W().t('\n' + sourceName + '\n\n').i(0)), one(C + 'LcOpOdyScenePropsChunk', new W().t(nome).raw(id2).i(0, 0)), one(C + 'LcOpCurrentViewElement', view), one(C + 'LcOpHeadlightElement', cena('head')), one(C + 'LcOpSpeedElement', cena('speed')), one(C + 'LcOpCullingElement', cena('cull')), one(C + 'LcOpBackgroundElement', cena('back')), one(C + 'LcOpSavedViewsElement', zero()), one(C + 'LcOpLightsElement', cena('light')), one('LcOpOdyFileInfoChunk', inf), one('LcOpCommonSchemas', zero()), one('LcOpXRefTable', new W().t(xref))]);
}
export const _g = { W, pack, container, meshRecord8 };
