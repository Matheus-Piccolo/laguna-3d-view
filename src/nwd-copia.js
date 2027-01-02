// Grava um NWD a partir do próprio arquivo original, mudando só o que a pessoa mudou. Malhas, cores, transparência, materiais, luzes, fundo e câmera passam como estão, campo a campo
import { readNwc, Reader, Tree, lerFrag, Bad } from './nwc.js';
import { WZ, container, pack, ascii } from './nwc-gravar.js';
import { pecasNav } from './nwc-pecas.js';
import { quat, giro, depois } from './nwc-igual.js';

// Lê do original e escreve no novo ao mesmo tempo. Os números dos objetos mudam quando algo sai; quem aponta para um objeto que ainda não saiu leva o objeto inteiro
class Copiador extends Reader {
  constructor(orig, w) { super(orig.b, orig.seg, 0, orig.first, null); this.cls = orig.cls; this.body = orig.body; this.pos0 = orig.reg; this.w = w; this.nx = orig.first; this.novo = new Uint32Array(orig.cls.length); this.seq = []; }
  get next() { return this.nx; }
  i32() { const x = super.i32(); this.w.i(x); return x; }
  cru() { return super.i32(); }
  f32() { const x = super.f32(); this.w.f(x); return x; }
  align() { if (this.pos % 8 === 4) this.pos += 4; }
  f64() { const x = super.f64(); this.w.d(x); return x; }
  i64() { const x = super.i64(); this.w.l(x); return x; }
  skipPad(n) { const s = this.pos; super.skipPad(n); this.w.raw(this.b.subarray(s, s + n)).align(4); }
  // As luzes são lidas por tentativa: o que foi escrito volta atrás junto com a leitura
  save() { return [this.pos, this.nx, this.w.n, this.w.id, this.seq.length]; }
  restore([p, n, k, id, q]) { this.pos = p; this.nx = n; this.w.n = k; this.w.id = id; while (this.seq.length > q) this.novo[this.seq.pop()] = 0; }
  registra(k) { const id = this.w.id++; this.novo[k] = id; this.seq.push(k); return id; }
  pula(k) { this.pos = this.pos0.fim[k]; this.nx = this.pos0.ate[k]; }
  ptr(allowed, read, nul = true) {
    const l = this.cru(); if (l === 0) { if (!nul) throw this.fail('ponteiro nulo'); this.w.i(0); return null; }
    const def = l !== 1, k = (def ? l : this.cru()) - this.first; if (k < 0 || k >= this.cls.length) throw this.fail('referência inválida'); if (def) { if (l !== this.nx) throw this.fail(`ponteiro ${l}, esperado ${this.nx}`); this.cru(); }
    const c = this.cls[k]; if (!allowed.includes(c)) throw this.fail(`classe ${c} fora do lugar`);
    if (this.novo[k]) { this.w.i(1, this.novo[k]); if (def) this.pula(k); return this.body[k]; }
    this.w.i(this.registra(k), c); if (def) { this.nx = l + 1; read(c); } else { const p = this.pos, n = this.nx; this.pos = this.pos0.ini[k]; this.nx = k + this.first + 1; read(c); this.pos = p; this.nx = n; } return this.body[k];
  }
  // Salta um ponteiro sem escrever e diz para qual objeto ele aponta
  salta() { const l = this.cru(); if (l === 0) return -1; if (l === 1) return this.cru() - this.first; const k = l - this.first; this.pula(k); return k; }
}
// Um item pode aparecer em vários lugares da árvore, gravado uma vez só. Onde um deles mudou, aquele lugar ganha a sua própria cópia
class CopiaArvore extends Tree {
  constructor(orig, r, plano) { super(r, orig.guids, null, orig.shared, orig.store); this.P = plano; this.oc = null; }
  node(c) {
    const r = this.r, P = this.P, pid = r.nx - 1, oc = this.oc, d = P.def.get(pid); this.oc = null; if (c === 32) r.skipStr(); r.str(); r.ptr([52], this.read); const f = r.cru(); r.w.i(oc && P.oculto ? f & ~1 | P.oculto[oc.id] : f); r.i32();
    const n = r.cru(), ed = oc && P.edita.get(oc.id), nov = ed ? ed.novas : []; r.w.i(n + nov.length); let q = d === undefined ? -1 : P.r0[d];
    for (let i = 0; i < n; i++) { const l = r.peek(); if (!l) { r.i32(); if (q < 0) throw r.fail('propriedade sem origem'); P.raiz(q++, ed); continue; } const k = (l === 1 ? r.peek(4) : l) - r.first, t = ed && ed.troca.get(r.body[k]); if (t) { r.salta(); aba(r.w, t); } else r.ptr([86, 31, 40, 41, 39, 79, 200, 66, 97], this.read); }
    for (const t of nov) aba(r.w, t); if (c === 53) this.nodes([22, 53], false, oc); else if (c === 32) { this.nodes([22, 53, 32], false, oc); this.trailer(pid); }
  }
  nodes(allowed, top, oc) {
    const r = this.r, P = this.P, n = r.cru(), was = this.cont, K = top ? P.tops : oc ? oc.kids : null; if (K && K.length !== n) throw r.fail('itens'); let fica = n; if (K) for (const k of K) fica -= P.fora[k.id]; r.w.i(fica);
    for (let i = 0; i < n; i++) {
      this.cont = top ? (i + 1 < n ? 'top' : 'tail') : i + 1 < n ? 'child' : 'parent'; const k = K && K[i]; this.oc = k; if (!k || !(P.fora[k.id] || P.muda[k.id])) r.ptr(allowed, this.read, false);
      else { const l = r.peek(); if (P.fora[k.id]) r.salta(); else { const o = r.salta(), p = r.pos, x = r.nx; r.w.i(r.w.id++, r.cls[o]); r.pos = r.pos0.ini[o]; r.nx = o + r.first + 1; this.read(r.cls[o]); r.pos = p; r.nx = x; } } if (r.w.n > 1 << 20 && (top || this.cont === 'child')) this.livre || r.w.solta();
    } this.cont = was; return [];
  }
}
// Uma aba de propriedades nova ou alterada: { n, i, rows: [nome, tipo, valor, nome interno] }
function aba(w, t) {
  w.obj(86); w.t(t.n); w.name(t.n, t.i || 'lcvis_' + ascii(t.n)); w.i(0, t.rows.length);
  for (const [n, tp, v, i] of t.rows) {
    w.name(n, i || `lcvis_${ascii(t.n)}_${ascii(n)}`); if (v === null || v === undefined) { w.i(0); continue; } w.i(tp);
    switch (tp) { case 1: case 6: case 7: case 10: case 11: w.d(v); break; case 2: case 3: w.i(v); break; case 5: case 15: w.l(v); break; case 8: w.name(v, 'lcvis_' + ascii(v)); break; case 12: case 13: w.d(...v); break; default: w.t(String(v)); }
  }
}
const M3 = (A, B) => { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o.push(A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]); return o; }, mv = (A, v) => [0, 1, 2].map(r => A[r * 3] * v[0] + A[r * 3 + 1] * v[1] + A[r * 3 + 2] * v[2]);

/** d: { bytes, gone: peças que saem, limpa: tira também itens sem geometria, ocultas: peças ocultas ou null (como no arquivo), edicoes, moves, tintas, cor, vidros, unit, T, origin } */
export async function copiaNwd(d, pool, inflate, progress) {
  const N = {}, b = d.bytes, r = await readNwc(b, inflate, p => progress(.35 * p), N); if (!r.top || r.treeError || !N.nos.length) throw new Bad('sem árvore');
  const { list, tops, leafOf, used } = pecasNav(r.top, r.frags, r.geo), nn = list.length, { gone } = d, peca = s => { const k = leafOf.get(s); return k ? k.id : s + 1e8; };
  /* o que sai */
  const fora = new Uint8Array(nn), viva = new Int32Array(nn), morta = new Int32Array(nn); for (const s of used) (gone.has(peca(s)) ? morta : viva)[s]++;
  for (let i = nn - 1; i > 0; i--) { const u = list[i].up; if (!viva[i] && (morta[i] || d.limpa)) fora[i] = 1; if (u) { viva[u.id] += viva[i]; morta[u.id] += morta[i]; } } if (!viva[1] && !tops.some(k => viva[k.id])) throw new Error('o arquivo não tem geometria 3D para mostrar.');
  for (let i = 1; i < nn; i++) { const u = list[i].up; if (u && fora[u.id]) fora[i] = 1; } let podas = false; const nova = new Int32Array(nn); for (let i = 1, k = 0; i < nn; i++) { if (fora[i]) podas = true; else nova[i] = ++k; }
  /* ocultos: marca o ramo mais alto que está todo oculto */
  let oculto = null; if (d.ocultas) { oculto = new Uint8Array(nn); const v = new Int32Array(nn), t = new Int32Array(nn); for (const s of used) { t[s]++; if (!d.ocultas.has(peca(s))) v[s]++; } for (let i = nn - 1; i > 0; i--) { const u = list[i].up; if (u) { v[u.id] += v[i]; t[u.id] += t[i]; } } for (let i = 1; i < nn; i++) { const u = list[i].up; if (t[i] && !v[i] && !(u && !v[u.id] && t[u.id])) oculto[i] = 1; } }
  /* propriedades mudadas */
  const edita = new Map(); for (const [e, l] of d.edicoes || []) {
    const k = list[e]; if (!k || fora[e]) continue; const troca = new Map(), novas = [], ach = n => (k.n.tabs || []).find(t => t.n === n), linhas = new Map();
    for (const [g, n, val] of l) { const t = ach(g); let x = linhas.get(g); if (!x) { x = { n: g, i: t?.i, rows: t ? t.p.slice() : [] }; linhas.set(g, x); if (t && t.len !== undefined) troca.set(t, x); else novas.push(x); } const i = x.rows.findIndex(p => p[0] === n); if (val === '') { if (i >= 0) x.rows.splice(i, 1); } else if (i >= 0) x.rows[i] = [n, 4, String(val), x.rows[i][3]]; else x.rows.push([n, 4, String(val), null]); }
    edita.set(e, { troca, novas: novas.filter(x => x.rows.length) });
  }
  const muda = new Uint8Array(nn); for (let i = nn - 1; i > 0; i--) { const u = list[i].up; if (!fora[i] && (edita.has(i) || (oculto && oculto[i] !== (list[i].n.hid ? 1 : 0)))) muda[i] = 1; if (u && (fora[i] || muda[i])) muda[u.id] = 1; }
  const def = new Map(); N.nos.forEach((pid, i) => def.set(pid, i)); const seg = k => N.dir.entries.find(e => e.key === k);
  /* propriedades guardadas fora da árvore: uma sequência por arquivo anexado, na ordem em que os itens são gravados */
  const resta = (N.arvore.left || []).map(() => 0), Pw = resta.map(() => null), cps = new Map(); let atual = 0;
  const raiz = (q, ed) => {
    const si = N.raizes[q * 2], cur = N.leit[si]; atual = Math.max(atual, si); const w = (Pw[atual] ||= new WZ(pool)), ch = si * 65536 + atual; let C = cps.get(ch); if (!C) { const c = new Copiador(cur.r, w); cps.set(ch, (C = { c, t: new CopiaArvore({ guids: 0, shared: null, store: cur.store }, c, { def: new Map(), fora, muda, edita }) })); }
    const c = C.c; c.pos = N.raizes[q * 2 + 1]; const l = c.peek(), k = (l === 1 ? c.peek(4) : l) - c.first, t = ed && ed.troca.get(c.body[k]); if (l !== 1) c.nx = l; if (t) aba(w, t); else c.ptr([86, 79, 66, 70, 76, 92, 97, 98, 180], C.t.read, false); resta[atual]++; if (w.n > 1 << 20) w.solta();
  };
  progress(.4);
  /* árvore */
  const plano = { fora, muda, oculto, edita, def, raiz, r0: N.r0, tops }, ra = N.arvore.r, nk = N.arvore.k, plana = !N.arvore.left, H = new WZ(pool, plana ? 0 : Math.ceil((1 + nk) / 2) * 8), c = new Copiador(ra, H), A = new CopiaArvore(N.arvore, c, plano); if (!plana) for (let i = 0; i <= nk; i++) c.i32();
  const rz = c.cru(); H.i(c.registra(rz - c.first)); c.nx = rz + 1; A.nodes(N.arvore.topC, true, null); H.i(1); H.solta(true); if (!plana) { const v = new DataView(H.cab.buffer, H.cab.byteOffset); resta.forEach((x, i) => v.setInt32(4 + i * 4, x, true)); } progress(.55);
  /* fragmentos */
  const F = new WZ(pool), rf = N.frag.r, f = new Copiador(rf, F), ver = N.dir.version ?? 1e9, read = lerFrag(f, N.shared, ver, N.frag.legacy), nf = f.cru(), fica = []; r.frags.forEach((x, i) => { if (!(fora[x.seq] || gone.has(peca(x.seq)))) fica.push(i); }); F.i(fica.length); if (f.b.length >= 16 && f.peek() === 0 && f.peek(4) === 100 && f.peek(8) === 13) { f.cru(); F.i(0); }
  const rec = new Int32Array(r.geo.n + 1), ordem = []; for (const i of fica) rec[r.frags[i].rec] = 1; for (let i = 0; i < r.geo.n; i++) if (rec[i]) rec[i] = ordem.push(i);
  const le = k => (k === 93 ? (() => { for (let i = 0; i < 6; i++) f.f32(); for (let i = 0; i < 3; i++) f.f64(); f.f32(); f.i32(); F.i(rec[f.cru() - 1]); })() : read(k)), U = d.unit || r.unit || 1, O = d.origin, { R, t } = d.T, igual = R.every((x, i) => Math.abs(x - (i % 4 ? 0 : 1)) < 1e-9) && t.every(x => Math.abs(x) < 1e-6), nf2 = new Int32Array(nf).fill(-1), looks = new Map(); fica.forEach((i, j) => { nf2[i] = j; });
  // Movimento da peça em metros, na coordenada da tela, levado para a unidade do arquivo
  const afim = new Map(), leva = e => { let x = afim.get(e); if (x !== undefined) return x; const D = d.moves.get(e); if (!D && igual) x = null; else { const A3 = D ? [D[0], D[4], D[8], D[1], D[5], D[9], D[2], D[6], D[10]] : [1, 0, 0, 0, 1, 0, 0, 0, 1], dt = D ? [D[12], D[13], D[14]] : [0, 0, 0], ao = mv(A3, O), m = mv(R, O.map((o, j) => o - ao[j] + dt[j])); x = { A: M3(R, A3), b: m.map((v, j) => (v + t[j]) / U) }; } afim.set(e, x); return x; };
  const pose = (x, L, ini) => {
    if (x.m) { const m = x.m, B = M3(L.A, [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]), w = [0, 1, 2, 3].map(i => f.v.getFloat32(ini + (i < 3 ? i * 16 + 12 : 48), true)); F.obj(17); for (let j = 0; j < 3; j++) F.f(B[j], B[3 + j], B[6 + j], w[j]); F.f(w[3]).d(...mv(L.A, x.t).map((v, j) => v + L.b[j])); return; }
    const A3 = L.A, s = Math.cbrt(Math.abs(A3[0] * (A3[4] * A3[8] - A3[5] * A3[7]) - A3[1] * (A3[3] * A3[8] - A3[5] * A3[6]) + A3[2] * (A3[3] * A3[7] - A3[4] * A3[6]))) || 1, q = depois(quat(A3.map(v => v / s)), x.q || null), p = mv(A3, x.t).map((v, j) => v + L.b[j]), S = s * (x.s ?? 1); if (Math.abs(S - 1) < 1e-9) { F.obj(15); F.d(...p, ...q); } else { F.obj(16); F.d(...p, ...q, S); }
  };
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  for (let i = 0; i < nf; i++) {
    const l = f.peek(), k = l - f.first; if (nf2[i] < 0) { f.cru(); f.cru(); f.pula(k); continue; } const x = r.frags[i], e = peca(x.seq); f.cru(); f.cru(); f.nx = l + 1; F.i(f.registra(k), 13); f.f64(); f.i32(); f.i32(); f.i32(); f.cru(); F.i(nova[x.seq]);
    const L = leva(e); if (L) { const q = f.salta(); pose(x.pose, L, q >= 0 ? f.pos0.ini[q] : 0); } else f.ptr([14, 15, 16, 17], read);
    const h = d.tintas?.get(e) || d.cor, vid = d.vidros?.get(e); if (h || vid) { f.salta(); const a = vid ? vid * (x.look[3] < .99 ? x.look[3] : 1) : x.look[3], cor = h ? hex(h) : x.look.slice(0, 3), ch = [...cor, a].join(); if (looks.has(ch)) F.i(1, looks.get(ch)); else { looks.set(ch, F.obj(55)); F.i(1); F.obj(54); F.f(...cor.map(v => v * .2), ...cor, 0, 0, 0, 0, 0, 0, 0, 1 - a); } } else f.ptr([55], read, false);
    f.ptr([93], le, false); f.nx = f.pos0.ate[k]; if (F.n > 1 << 20) { F.solta(); await F.folga(); }
  }
  progress(.6);
  /* árvore espacial e itens ocultos */
  const cruDe = e => b.subarray(e.off, e.off + e.len), plain = e => inflate(cruDe(e)); let Sb = null; if (seg('LcOpNwdSpatialHierarchy') && fica.length !== nf) {
    const s = await plain(seg('LcOpNwdSpatialHierarchy')), v = new DataView(s.buffer, s.byteOffset, s.byteLength), w = new WZ(pool); let p = 0; const g = () => { const q = v.getInt32(p, true); p += 4; return q; };
    const no = () => { const tp = g(), n = g(), o = []; if (tp === 2) for (let i = 0; i < n; i++) { if (g() !== 1) throw new Bad('espacial'); const q = g(); if (!(q >= 0 && q < nf)) throw new Bad('espacial'); if (nf2[q] >= 0) o.push(nf2[q]); } else if (tp === 5) for (let i = 0; i < n; i++) { const q = no(); if (q) o.push(q); } else throw new Bad('espacial'); return !o.length ? null : tp === 5 && o.length === 1 ? o[0] : [tp, o]; };
    const poe = ([tp, o]) => { w.i(tp, o.length); for (const q of o) if (tp === 2) w.i(1, q); else poe(q); }; poe(no()); Sb = w;
  }
  const nota = {}; let So = null; const eo = N.dir.entries.find(e => e.key === 'LcOpShadOverridesElement'); if (eo && (podas || d.ocultas)) {
    const s = await plain(eo), v = new DataView(s.buffer, s.byteOffset, s.byteLength), n = s.length >= 4 ? v.getInt32(0, true) : 0, w = new WZ(pool), L = []; const cod = {}, cabe = n >= 0 && 4 + n * 8 <= s.length, resto = cabe ? s.subarray(4 + n * 8) : s, sobra = resto.some(x => x); for (let i = 0; cabe && i < n; i++) { const q = v.getInt32(4 + i * 8, true), x = v.getInt32(8 + i * 8, true); cod[x] = (cod[x] || 0) + 1; if (!(q > 0 && q < nn) || fora[q] || (d.ocultas && x === 0x101)) continue; L.push(nova[q], x); }
    // Uma parte que não sei ler não pode ir com a numeração antiga dos itens: fica de fora, com aviso
    nota.sobrep = { bytes: s.length, n, cod, resto: sobra ? [...resto.subarray(0, 48)].map(x => x.toString(16).padStart(2, '0')).join('') : '' }; if (sobra) nota.perdeSobrep = true; w.i(L.length / 2); for (const x of L) w.i(x); So = w;
  }
  const junta = async w => { const l = await w.fecha(); return l; }, hz = await junta(H), fz = await junta(F), sz = Sb && await junta(Sb), oz = So && await junta(So), pz = []; for (const w of Pw) pz.push(w ? await junta(w) : [pack(new Uint8Array(0))]); progress(.7);
  const ep = seg('LcOaPartitionProps'), soma = l => l.reduce((a, x) => a + x.length, 0), livre = new Set(['LcOpNwdGeometryCompress', 'LcOpNwdSharedNodes', 'LcOpNwdPartition', 'LcOpGuidStore', 'LcOpNwdStats', 'LcOpOdyScenePropsChunk', 'LcOpCurrentViewElement', 'LcOpHeadlightElement', 'LcOpSpeedElement', 'LcOpCullingElement', 'LcOpBackgroundElement', 'LcOpLightsElement', 'LcOpOdyFileInfoChunk', 'LcOpCommonSchemas', 'LcOpXRefTable']);
  const perdidos = [], segs = []; const geom = async function* (e) {
    yield b.slice(e.off, e.off + e.a); const lens = ordem.map(i => r.geo.cru(i).length), chunks = []; let n = e.a, i = 0, o = 0; const fila = [], prox = () => { const q = new Uint8Array(1 << 21); let k = 0; while (k < q.length && i < ordem.length) { const g = r.geo.cru(ordem[i]), m = Math.min(q.length - k, g.length - o); q.set(g.subarray(o, o + m), k); k += m; o += m; if (o === g.length) { i++; o = 0; } } if (!k) return false; const z = k === q.length ? q : q.slice(0, k); fila.push(pool.run({ t: 'zip', b: z }, [z.buffer])); return true; };
    for (let fim = false; ;) { while (!fim && fila.length < pool.n * 2) fim = !prox(); if (!fila.length) break; const x = await fila.shift(); for (const q of x.lens) chunks.push(q); n += x.z.length; progress(.7 + .29 * i / (ordem.length || 1)); yield x.z; }
    const v = new DataView(new ArrayBuffer(8 + Math.ceil((chunks.length + lens.length) / 2) * 8)); [lens.length, chunks.length].forEach((x, j) => v.setInt32(j * 4, x, true)); chunks.forEach((x, j) => v.setInt32(8 + j * 4, x, true)); lens.forEach((x, j) => v.setInt32(8 + (chunks.length + j) * 4, x, true)); const ct = pack(new Uint8Array(v.buffer)); yield ct; return { length: n + ct.length, toc: ct.length };
  };
  for (const e of N.dir.entries) {
    const base = { name: e.name, flags: e.flags, pre: e.a, toc: e.b }, k = e.key;
    if (k === 'LcOpNwdGeometry') segs.push({ ...base, corre: () => geom(e) }); else if (k === 'LcOpNwdLogicalHierarchy') segs.push({ ...base, data: hz }); else if (k === 'LcOpNwdFragments') segs.push({ ...base, data: fz }); else if (k === 'LcOpNwdSpatialHierarchy' && sz) segs.push({ ...base, data: sz }); else if (k === 'LcOpShadOverridesElement' && oz) segs.push({ ...base, data: oz });
    else if (e === ep) { const toc = new DataView(new ArrayBuffer(Math.ceil((4 + pz.length * 4) / 8) * 8)); toc.setInt32(0, pz.length, true); pz.forEach((l, i) => toc.setInt32(4 + i * 4, soma(l), true)); const ct = pack(new Uint8Array(toc.buffer)); segs.push({ ...base, data: [b.slice(e.off, e.off + e.a), ...pz.flat(), ct], toc: ct.length }); }
    else if (podas && !livre.has(k) && k !== 'LcOpNwdSpatialHierarchy') { if (k !== 'LcOpSavedViewsElement' || e.len > 20) perdidos.push(k); if (k === 'LcOpSavedViewsElement') segs.push({ ...base, data: pack(new Uint8Array(8)) }); } else segs.push({ ...base, data: cruDe(e) });
  }
  const ini = Math.min(...N.dir.entries.map(e => e.off)); return { partes: container(segs, b.slice(0, ini), N.dir.cab), perdidos, nota, pecas: fica.length, de: nf };
}
