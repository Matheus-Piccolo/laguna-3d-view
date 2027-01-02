// Grava arquivos do Navisworks (.nwc e .nwd). A parte do NWC foi portada do NwcIO, Copyright (c) 2026 mahach666, licença MIT.
import { zlibSync, unzlibSync } from 'fflate';
import { CENA } from './nwd-cena.js';
import { PI } from './nwc-pi.js';
import { W } from './nwc-base.js';
import { Vistas, depois, leva } from './nwc-igual.js';
const enc = new TextEncoder(), H1 = '#LcUStream-V1.1 binary double release C lichunk-008\n', H2 = '#LcUStream-V1.1 binary double release utf8 navisworks:448 lizlib\n\0\0\0\0\0\0\0', SRC = 'nwexportrevit', FT = 1 / .3048;
// Registro que cresce sem ficar na memória: cada trecho pronto vai para compressão em outro processo. Os primeiros `seg` bytes ficam à parte, sem compressão, porque os totais só são conhecidos no fim
export class WZ extends W {
  constructor(pool, seg = 0) { super(1 << 21); this.pool = pool; this.seg = seg; this.cab = null; this.z = []; this.falta = new Set(); }
  poe(b) { const p = this.pool.run({ t: 'parte', b }, [b.buffer]); this.falta.add(p); p.then(() => this.falta.delete(p), () => this.falta.delete(p)); this.z.push(p); }
  // Solta múltiplos de 8 bytes, para o alinhamento continuar valendo
  solta(tudo) { if (!tudo && this.n < 1 << 20) return; if (tudo) this.align(8); let k = this.n & ~7, o = 0; if (!this.cab) { o = Math.min(this.seg, k); this.cab = this.b.slice(0, o); } if (k > o) this.poe(this.b.slice(o, k)); this.b.copyWithin(0, k, this.n); this.n -= k; }
  // As respostas chegam fora de ordem: espera por qualquer uma das que ainda faltam
  async folga() { while (this.falta.size > 12) await Promise.race(this.falta); }
  async fecha() {
    this.solta(true); const Z = await Promise.all(this.z), C = this.cab, n = C.length, M = 65521; let a = 1, s = 0; for (const x of C) { a = (a + x) % M; s = (s + a) % M; } this.z = null;
    for (const p of Z) { s = (s + p.s + (a - 1 + M) % M * (p.n % M)) % M; a = (a + p.a - 1 + M) % M; }
    return [Uint8Array.of(0x78, 0x9c), ...(n ? [Uint8Array.of(0, n & 255, n >> 8, ~n & 255, ~n >> 8 & 255), C] : []), ...Z.map(p => p.z), Uint8Array.of(3, 0, s >> 8, s & 255, a >> 8, a & 255)];
  }
}
/** Processos auxiliares: run(mensagem) devolve a resposta; a fila espera um processo livre */
export class Equipe {
  constructor(n, novo) { this.fila = []; this.seq = 0; this.esp = new Map(); this.n = n; this.livres = Array.from({ length: n }, () => { const w = novo(); w.onmessage = ({ data: d }) => { const e = this.esp.get(d.k); this.esp.delete(d.k); this.livres.push(w); this.anda(); d.erro ? e[1](new Error(d.erro)) : e[0](d.r); }; w.onerror = e => { for (const x of this.esp.values()) x[1](new Error(e.message || 'memory')); this.esp.clear(); }; return w; }); this.todos = this.livres.slice(); }
  run(msg, tr = []) { return new Promise((ok, no) => { this.fila.push([msg, tr, ok, no]); this.anda(); }); }
  anda() { while (this.livres.length && this.fila.length) { const [msg, tr, ok, no] = this.fila.shift(), k = ++this.seq; this.esp.set(k, [ok, no]); this.livres.pop().postMessage({ ...msg, k }, tr); } }
  fim() { for (const w of this.todos) w.terminate(); }
}
const soma = l => l.reduce((a, b) => a + b.length, 0);
export const pack = b => (b.length ? zlibSync(b, { level: 6 }) : new Uint8Array([0x78, 0x9c, 3, 0, 0, 0, 0, 1]));
function blowfish(key) {
  const T = new Uint32Array(PI.length / 8); for (let i = 0; i < T.length; i++) T[i] = parseInt(PI.substr(i * 8, 8), 16);
  const run = (l, r) => { for (let i = 0; i < 16; i++) { l = (l ^ T[i]) >>> 0; const f = (((T[18 + (l >>> 24)] + T[274 + (l >>> 16 & 255)] >>> 0 ^ T[530 + (l >>> 8 & 255)]) >>> 0) + T[786 + (l & 255)]) >>> 0; r = (r ^ f) >>> 0; [l, r] = [r, l]; } return [(r ^ T[17]) >>> 0, (l ^ T[16]) >>> 0]; };
  let p = 0; for (let i = 0; i < 18; i++) { let w = 0; for (let j = 0; j < 4; j++) { w = (w << 8 | key[p]) >>> 0; p = (p + 1) % key.length; } T[i] ^= w; }
  let l = 0, r = 0; for (let i = 0; i < T.length; i += 2) { [l, r] = run(l, r); T[i] = l; T[i + 1] = r; } return run;
}
const hexb = s => Uint8Array.from(s.match(/../g), x => parseInt(x, 16));
// Grava os blocos na ordem em que chegam e, no fim, o índice. Cada bloco: { name, flags, pre, toc, data: [pedaços] } ou { ..., corre: gerador que devolve { length, toc } }
export async function* container(segs, head = enc.encode(H1), cab = enc.encode(H2)) {
  const dir = new W(), L = []; let off = head.length, a = 1, b = 0; yield head; const add = x => { for (const c of x) { a = (a + c) % 65521; b = (b + a) % 65521; } };
  for (let s of segs) {
    if (typeof s === 'function') s = s(); const q = { name: s.name, flags: s.flags ?? 1, pre: s.pre || 0, toc: s.toc || 0, off, len: 0 };
    if (s.corre) { const r = yield* s.corre(); q.len = r.length; q.toc = r.toc; } else for (const c of Array.isArray(s.data) ? s.data : [s.data]) { q.len += c.length; yield c; } off += q.len; L.push(q);
  }
  dir.i(-1, L.length); for (const q of L) {
    dir.t(q.name).i(q.flags).l(q.off).l(q.len); dir.i(q.pre, q.toc); const f = new DataView(new ArrayBuffer(28)); f.setInt32(0, q.flags, true); f.setBigInt64(4, BigInt(q.off), true); f.setBigInt64(12, BigInt(q.len), true); f.setInt32(20, q.pre, true); f.setInt32(24, q.toc, true); add(enc.encode(q.name)); add(new Uint8Array(f.buffer));
  }
  const sum = (b * 65536 + a) >>> 0, [l, r] = blowfish(hexb('5b515893711d22e3d04def350953a42550f01329064615cce3b758982927c4c1'))(sum, sum), tail = new DataView(new ArrayBuffer(16)); tail.setUint32(0, l, true); tail.setUint32(4, r, true); tail.setBigInt64(8, BigInt(off), true);
  yield cab; yield pack(dir.end()); yield new Uint8Array(tail.buffer); yield head;
}
/* ---------- registro de malha como o próprio NWD guarda: vértices reaproveitados, normais em 8 bits, listas compactadas ---------- */
// Pontos (classe 96): só as posições, como o próprio Navisworks grava os escaneamentos
function pointRecord(p) { const n = p.length / 3, w = new W(p.length * 4 + 64); w.i(100, 96, 101, 60, n, p.length); w.need(p.length * 4); for (let i = 0; i < p.length; i++) { w.v.setFloat32(w.n, p[i], true); w.n += 4; } return w.i(0, 0, 0, 0).end(); }
// Até 1.356 triângulos por registro: assim nenhuma cópia fica a mais de 4.095 posições e o código F0, que o Navisworks recusa com valor diferente de zero, nunca é preciso
export const MAX = 1356;
export const ascii = s => String(s).normalize('NFD').replace(/[^\x21-\x7e]+/g, '') || 'x';

// Coluna numérica que cresce; um objeto por malha não caberia num modelo enorme
class Col { constructor(T) { this.a = new T(4096); this.n = 0; } poe(...v) { if (this.n + v.length > this.a.length) { const b = new this.a.constructor(this.a.length * 2); b.set(this.a); this.a = b; } for (const x of v) this.a[this.n++] = x; } }
/* fonte: { name, type, cls, kids } com nós { m: modelo, id, q: ordem na lista do modelo, kids, tem, pts }; total: nós com geometria.
   trechos: [{ m, peca() -> mensagem para o processo de malhas }]; fichas(m, q) -> { nome, tipo, abas: [{ u, n, rows }] }; cores(m, rgba) -> [r, g, b, a].
   Três trabalhos andam juntos: as malhas, na ordem em que estão no disco; a árvore com as propriedades; e a compressão. Cada forma é gravada uma vez, e as peças iguais apontam para ela */
export async function* writeNwc(fonte, sourceName, progress = () => {}, nwd = false, { total, trechos, fichas, cores, pool, conta = {} }) {
  const H = new WZ(pool, 64), P = new WZ(pool), F = new WZ(pool, 64), lens = [], chunks = [], looks = new Map(), all = [1 / 0, 1 / 0, 1 / 0, -1 / 0, -1 / 0, -1 / 0];
  let seq = 0, props = 0, pend = new Uint8Array(65536), used = 0, cheios = []; if (!total) throw new Error('o arquivo não tem geometria 3D para mostrar.');
  const feed = b => { for (let o = 0; o < b.length;) { const k = Math.min(b.length - o, 65536 - used); pend.set(b.subarray(o, o + k), used); used += k; o += k; if (used === 65536) { cheios.push(pend); pend = new Uint8Array(65536); used = 0; } } };
  let pG = 0, pA = 0; const avisa = () => progress(Math.min(1, .7 * pG + .3 * pA));
  /* malhas */
  const fila = []; let acorda = null, fimG = false, falha = null; const sinal = () => { acorda?.(); acorda = null; }, despacha = () => { if (!cheios.length) return; const b = new Uint8Array(cheios.length * 65536); cheios.forEach((c, i) => b.set(c, i * 65536)); cheios = []; fila.push(pool.run({ t: 'zip', b }, [b.buffer])); fila.at(-1).catch(() => {}); sinal(); };
  // Por malha: cor, triângulos, forma, posição, giro, próxima da mesma peça. Por forma: caixa, número do registro e do objeto
  const fc = new Col(Uint32Array), fn = new Col(Uint32Array), ff = new Col(Uint32Array), ft = new Col(Float64Array), fq = new Col(Float64Array), fp = new Col(Int32Array), gc = new Col(Float32Array), gr = new Col(Uint32Array), cab = new Map(), vistas = new Vistas(4e8), formas = new Map(); let nf = 0;
  const chaveP = (m, id) => m * 1e13 + id, liga = (m, id, cor, nt, forma, t, q, tipo) => { const k = chaveP(m, id), a = cab.get(k); fp.poe(a === undefined ? -1 : a); cab.set(k, nf++); fc.poe(cor); fn.poe(tipo ? nt + 0x80000000 : nt); ff.poe(forma); ft.poe(...t); if (q) fq.poe(...q); giros.poe(q ? fq.n / 4 : 0); }, giros = new Col(Uint32Array);
  const nova = (r, cx) => { feed(r); lens.push(r.length); gr.poe(lens.length); gc.poe(...cx); return gr.n - 1; };
  const consome = (m, r) => {
    const N = r.num, D = r.dbl, daqui = formas.get(r.quem) || formas.set(r.quem, []).get(r.quem); let o = 0, p = 0; for (let i = 0, n = N.length / 7; i < n; i++) {
      const cor = N[i * 7], nt = N[i * 7 + 2], np = N[i * 7 + 3], len = N[i * 7 + 4], id = D[i * 12], c = [D[i * 12 + 1] * FT, D[i * 12 + 2] * FT, D[i * 12 + 3] * FT], cx = r.cx.subarray(i * 6, i * 6 + 6);
      for (let j = 0; j < 3; j++) { all[j] = Math.min(all[j], (c[j] + cx[j]) / FT); all[j + 3] = Math.max(all[j + 3], (c[j] + cx[j + 3]) / FT); }
      let h; if (len) { // primeira vez neste processo; outro pode ter visto a mesma forma
        const Q = r.pos.slice(p, p + np * 3); p += np * 3; h = vistas.acha(N[i * 7 + 5], N[i * 7 + 6], D[i * 12 + 4], Q); if (!h) { h = { g: nova(r.rec.subarray(o, o + len), cx), t: [0, 0, 0], q: null }; vistas.poe(Q, h.g); } o += len; daqui.push(h);
      } else { const K = daqui[N[i * 7 + 5]], q = D[i * 12 + 8] || D[i * 12 + 9] || D[i * 12 + 10] || D[i * 12 + 11] ? [D[i * 12 + 8], D[i * 12 + 9], D[i * 12 + 10], D[i * 12 + 11]] : null, v = leva(q, K.t); h = { g: K.g, t: [0, 1, 2].map(j => D[i * 12 + 5 + j] + v[j]), q: depois(q, K.q) }; }
      liga(m, id, cor, nt, h.g, c.map((x, j) => x + h.t[j]), h.q);
    }
  };
  const malhasTodas = async () => {
    let i = 0, n = 0; const pista = async () => { while (i < trechos.length && !falha) { const T = trechos[i++], [msg, tr] = await T.peca(), r = await pool.run(msg, tr); consome(T.m, r); despacha(); pG = ++n / trechos.length; avisa(); while (fila.length > pool.n * 3 && !falha) await new Promise(ok => { espera.push(ok); }); } };
    await Promise.all(Array.from({ length: pool.n + 1 }, pista));
    // Nuvens de pontos
    for (const no of comPts) for (const x of no.pts()) { const p = x.pos, lo = [1 / 0, 1 / 0, 1 / 0], hi = [-1 / 0, -1 / 0, -1 / 0]; for (let k = 0; k < p.length; k++) { const j = k % 3; if (p[k] < lo[j]) lo[j] = p[k]; if (p[k] > hi[j]) hi[j] = p[k]; } const c = lo.map((v, j) => (v + hi[j]) / 2), t = new Float32Array(p.length); for (let k = 0; k < p.length; k++) t[k] = (p[k] - c[k % 3]) * FT; for (let j = 0; j < 3; j++) { all[j] = Math.min(all[j], lo[j]); all[j + 3] = Math.max(all[j + 3], hi[j]); }
      const k = x.color.join(); if (!corP.has(k)) { corP.set(k, listaP.length); listaP.push(x.color); } liga(no.m, no.id, corP.get(k), p.length / 3, nova(pointRecord(t), [0, 1, 2].map(j => (lo[j] - c[j]) * FT).concat([0, 1, 2].map(j => (hi[j] - c[j]) * FT))), c.map(v => v * FT), null, true); if (cheios.length > 32) { despacha(); while (fila.length > pool.n * 3 && !falha) await new Promise(ok => { espera.push(ok); }); } }
    despacha(); if (used) { fila.push(pool.run({ t: 'zip', b: pend.slice(0, used) })); } fimG = true; sinal();
  }, espera = [], comPts = [], corP = new Map(), listaP = [];
  /* árvore e propriedades */
  const nomes = (w, M = new Map()) => (a, b) => { const k = a + '\u0000' + b, i = M.get(k); if (i) { w.i(1, i); return; } const id = w.id; w.name(a, b); if (M.size < 2e6) M.set(k, id); }, nH = nomes(H), nP = nomes(P), abas = new Map(), limpos = new Map(), asc = x => { let y = limpos.get(x); if (y === undefined) { y = ascii(x); if (limpos.size < 1e6) limpos.set(x, y); } return y; };
  const porAba = new Map(); let nAba = 0; const head = (grp, n, tabs, h = 0) => { H.obj(grp ? 53 : 22); H.t(n.nome); nH(n.tipo || n.nome, 'lcvis_' + asc(n.cls || n.tipo || 'Item')); H.i(h, 0, tabs); }, onde = new Col(Float64Array);
  const arvore = async () => {
    H.i(1, 0, H.id++, 1); const pilha = [fonte]; let feitos = 0;
    while (pilha.length) {
      const no = pilha.pop(), f = no.ficha || fichas(no.m, no.q), n = f.then ? await f : f, tem = no.tem || no.pts, grp = seq === 0 || !tem || no.kids.length; let s = ++seq; if (falha) return; head(grp, n, n.abas.length, no.h);
      for (const t of n.abas) { H.i(0); props++; const ja = t.u >= 0 ? abas.get(no.m * 1e13 + t.u) : 0; if (ja) { P.i(1, ja); continue; } const id = P.obj(86); if (t.u >= 0) abas.set(no.m * 1e13 + t.u, id); P.t(null); nP(t.n, 'lcvis_' + asc(t.n)); const r = t.rows; let G = porAba.get(t.n); if (!G) porAba.set(t.n, (G = new Map())); P.i(0, r.length / 2); for (let i = 0; i < r.length; i += 2) { const u = G.get(r[i]); if (u) P.i(1, u); else { if (nAba < 2e6) { nAba++; G.set(r[i], P.id); } P.name(r[i], `lcvis_${asc(t.n)}_${asc(r[i])}`); } P.i(4).t(r[i + 1]); } }
      if (grp) { H.i(no.kids.length + (tem ? 1 : 0)); if (tem) { s = ++seq; head(false, n, 0); } } if (tem) { onde.poe(chaveP(no.m, no.id), s); if (no.pts) comPts.push(no); if (++feitos % 500 === 0) { pA = feitos / total; avisa(); } }
      for (let i = no.kids.length - 1; i >= 0; i--) pilha.push(no.kids[i]); if (H.n > 1 << 20) { H.solta(); await H.folga(); } if (P.n > 1 << 20) { P.solta(); await P.folga(); }
    }
    H.i(1);
  };
  const fragmentos = async () => {
    const obj = new Uint32Array(gr.n); F.i(nf); centros = new Float32Array(nf * 4); let nc = 0;
    for (let o = 0; o < onde.n; o += 2) {
      const L = []; for (let i = cab.get(onde.a[o]) ?? -1; i >= 0; i = fp.a[i]) L.push(i); L.reverse();
      for (const i of L) {
        const pts = fn.a[i] >= 0x80000000, n = pts ? fn.a[i] - 0x80000000 : fn.a[i], g = ff.a[i], T = [ft.a[i * 3], ft.a[i * 3 + 1], ft.a[i * 3 + 2]], r = giros.a[i]; F.obj(13); F.d(1).i(...(pts ? [n, 16, 0x40000100] : [n, 4, 0x2100]), onde.a[o + 1]);
        if (r) { F.obj(15); F.d(...T, fq.a[r * 4 - 4], fq.a[r * 4 - 3], fq.a[r * 4 - 2], fq.a[r * 4 - 1]); } else { F.obj(14); F.d(...T); }
        const m = Math.floor(onde.a[o] / 1e13), k = pts ? 'p' + fc.a[i] : m + '|' + fc.a[i]; if (looks.has(k)) F.i(1, looks.get(k)); else { looks.set(k, F.obj(55)); F.i(1); F.obj(54); const [r, g, b, a] = pts ? listaP[fc.a[i]] : cores(m, fc.a[i]), q = pts ? 1 : .2; F.f(q * r, q * g, q * b, r, g, b, 0, 0, 0, 0, 0, 0, 0, 1 - a); }
        { const B = gc.a, h = g * 6; centros.set(T, nc); centros[nc + 3] = Math.max(B[h + 3] - B[h], B[h + 4] - B[h + 1], B[h + 5] - B[h + 2]); nc += 4; } if (obj[g]) F.i(1, obj[g]); else { obj[g] = F.obj(93); F.f(...gc.a.subarray(g * 6, g * 6 + 6)).d(...T).f(1).i(crypto.getRandomValues(new Int32Array(1))[0], gr.a[g]); }
      }
      if (F.n > 1 << 20) { F.solta(); await F.folga(); }
    }
  };
  const junta = l => { const o = new Uint8Array(soma(l)); let k = 0; for (const c of l) { o.set(c, k); k += c.length; } return o; };
  let pdz = null, hz = null, fz = null, centros = null; const geometria = async function* () {
    let n = 4; yield Uint8Array.of(0, 0, 1, 0); const cai = e => { falha ||= e; fimG = true; sinal(); for (const f of espera.splice(0)) f(); }, A = arvore(); A.catch(cai); (fonte.temPts ? A : Promise.resolve()).then(malhasTodas).catch(cai);
    let sai = [], ns = 0; while (!fimG || fila.length) { if (!fila.length) { await new Promise(ok => { acorda = ok; if (fimG || fila.length) ok(); }); continue; } const r = await fila.shift(); for (const f of espera.splice(0)) f(); if (falha) throw falha; for (const x of r.lens) chunks.push(x); sai.push(r.z); ns += r.z.length; if (ns > 4e6) { n += ns; yield junta(sai); sai = []; ns = 0; } }
    if (falha) throw falha; if (ns) { n += ns; yield junta(sai); }
    const toc = new W(1 << 20); toc.i(lens.length, chunks.length); for (const x of chunks) toc.i(x); for (const x of lens) toc.i(x); const ct = pack(toc.end()); yield ct;
    await A; pA = 1; avisa(); vistas.m.clear(); formas.clear(); await fragmentos(); conta.malhas = nf; conta.formas = gr.n; H.solta(true); F.solta(true); new DataView(H.cab.buffer).setInt32(4, props, true); [hz, fz, pdz] = await Promise.all([H.fecha(), F.fecha(), P.fecha()]); return { length: n + ct.length, toc: ct.length };
  };
  const src = new W(); src.l(7).t(sourceName).i(-1).l(Math.floor(Date.now() / 1000)).l(-1).t(SRC).t('Prosperus View');
  const part = new W(); part.obj(32); part.t('').t(nwd ? sourceName.replace(/\.\w+$/, '') + '.nwd' : sourceName).name('File', 'LcOaPartition').i(0, nwd ? 1 : 0, 1); part.obj(31); part.t(null).d(0, ...Array.from({ length: 14 }, (_, i) => (i < 6 ? 1 : 0))).i(2, 0).d(0, 0, 0).i(0).t(SRC).i(448, 3, 1).d(0, 0, 1, 0, 0, 0).i(0).t(null).i(1).t(sourceName).d(0, 0, 0, 1, 1, 0, 0).i(1, 0);
  // O Navisworks usa esta árvore para achar depressa o que aparece na tela: cada ramo tem de juntar peças vizinhas. As muito grandes ficam num ramo só delas, para não esticar os outros
  const espaco = () => {
    const sp = new W(nf * 9 + 1024), C = centros, lo = [1 / 0, 1 / 0, 1 / 0], hi = [-1 / 0, -1 / 0, -1 / 0]; for (let i = 0; i < nf; i++) for (let j = 0; j < 3; j++) { const x = C[i * 4 + j]; if (x < lo[j]) lo[j] = x; if (x > hi[j]) hi[j] = x; }
    const vao = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1, chave = new Float64Array(nf), abre = x => { x = (x | x << 16) & 0x30000ff; x = (x | x << 8) & 0x300f00f; x = (x | x << 4) & 0x30c30c3; return (x | x << 2) & 0x9249249; };
    for (let i = 0; i < nf; i++) { const q = j => abre(Math.min(1023, Math.max(0, Math.floor((C[i * 4 + j] - lo[j]) / vao * 1024)))); chave[i] = (C[i * 4 + 3] > vao / 24 ? 0 : 2 ** 30) + (q(0) * 4 + q(1) * 2 + q(2)); }
    const ord = new Uint32Array(nf).map((_, i) => i).sort((a, b) => chave[a] - chave[b] || a - b); let g = 0; while (g < nf && chave[ord[g]] < 2 ** 30) g++;
    const grp = (a, n) => { if (n <= 4) { sp.i(2, n); for (let i = 0; i < n; i++) sp.i(1, ord[a + i]); return; } const r = Math.max(4, Math.ceil(n / 7)); sp.i(5, Math.ceil(n / r)); for (let i = 0; i < n; i += r) grp(a + i, Math.min(r, n - i)); };
    if (g && g < nf) { sp.i(5, 2); grp(0, g); grp(g, nf - g); } else grp(0, nf); return sp;
  };
  const rnd = () => crypto.getRandomValues(new Uint8Array(16)), id1 = rnd(), id2 = rnd(), box = nwd ? sourceName : 'cache', C = box + '\\', inf = new W();
  inf.i(-1, 0).raw(id1).i(0, 1, 71).t(nwd ? sourceName : sourceName.replace(/\.\w+$/, '') + '.nwc').i(0).raw(id2).i(0).t(box).i(0, 0, -1, -1, -1).raw(id2).t(box).i(0).raw(nwd ? rnd() : id1).raw(nwd ? rnd() : new Uint8Array(16));
  const one = (name, w) => ({ name, data: pack(w instanceof W ? w.end() : w) }), zero = () => new Uint8Array(8);
  const core = [{ name: C + 'LcOpNwdGeometryCompress', data: hexb('002dc362d0a4cc400a62d4a4456a9111' + (nwd ? 'b7dea850e409ef68fd9fa7f9ce890e0c7159d8c3a8ff844b' : 'e0cc23dce955195e726cf7a057b89ed524c6a35076afac74')), flags: 3 }, { name: C + 'LcOpNwdGeometry', corre: geometria, pre: 4 }, one(C + 'LcOpNwdSharedNodes', zero()), one(C + 'LcOpNwdPartition', part), () => { const pt = pack(new W().i(1, soma(pdz)).end()); return { name: C + 'LcOaPartitionProps', data: [new Uint8Array(4), ...pdz, pt], pre: 4, toc: pt.length }; }, () => ({ name: C + 'LcOpNwdLogicalHierarchy', data: hz }), () => ({ name: C + 'LcOpNwdFragments', data: fz }), () => one(C + 'LcOpNwdSpatialHierarchy', espaco())];
  if (!nwd) { yield* container([one('IOExtendNwcSource', src), ...core, one(C + 'LcOpGuidStore', new W().i(1, 0)), one('LcOpOdyFileInfoChunk', inf)]); return; }
  /* o NWD acrescenta câmera, luz, fundo e a lista de referências externas */
  const cena = k => unzlibSync(Uint8Array.from(atob(CENA[k]), c => c.charCodeAt(0))), nome = sourceName.replace(/\.\w+$/, '') + '.nwd';
  const camera = () => { const view = cena('view').slice(), vv = new DataView(view.buffer);
  const ctr = [0, 1, 2].map(j => (all[j] + all[j + 3]) / 2 * FT), rad = Math.max(1e-3, Math.hypot(...[0, 1, 2].map(j => all[j + 3] - all[j])) / 2 * FT), dist = rad / Math.sin(.785398 / 2) * 1.05, q = [0, 1, 2, 3].map(j => vv.getFloat64(32 + j * 8, true)), dir = (([x, y, z, w]) => [-2 * (x * z + w * y), -2 * (y * z - w * x), -(1 - 2 * (x * x + y * y))])(q);
  ctr.forEach((c, j) => vv.setFloat64(8 + j * 8, c - dir[j] * dist, true)); vv.setFloat64(80, Math.max(dist - rad * 1.1, dist / 1000), true); vv.setFloat64(88, dist + rad * 1.1, true); vv.setFloat64(264, dist, true); return view; };
  const xref = JSON.stringify({ Type: 'XRefTable', Version: 1, SavedFilename: nome, Table: [] });
  yield* container([...core, one(C + 'LcOpGuidStore', new W().i(1, 1).raw(id2)), one(C + 'LcOpNwdStats', new W().t('\n' + sourceName + '\n\n').i(0)), one(C + 'LcOpOdyScenePropsChunk', new W().t(nome).raw(id2).i(0, 0)), () => one(C + 'LcOpCurrentViewElement', camera()), one(C + 'LcOpHeadlightElement', cena('head')), one(C + 'LcOpSpeedElement', cena('speed')), one(C + 'LcOpCullingElement', cena('cull')), one(C + 'LcOpBackgroundElement', cena('back')), one(C + 'LcOpSavedViewsElement', zero()), one(C + 'LcOpLightsElement', cena('light')), one('LcOpOdyFileInfoChunk', inf), one('LcOpCommonSchemas', zero()), one('LcOpXRefTable', new W().t(xref))]);
}
