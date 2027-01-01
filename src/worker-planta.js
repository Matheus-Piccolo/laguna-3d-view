// Desenhos 2D (DWG e DXF): planta no modelo 3D e folhas em PDF
import init, { Desenho, penas, paleta, converter, Gravador, soltar, guardar_fonte } from '../dwg/cadwasm.js';
import { acharEm } from './achar.js';
import { newChunk, finish } from './malha.js';
import { claro, escuro } from './cores2d.js';
import { folhasNoModelo } from './legenda.js';
import { conteudo, emSvg, caixa, pagina, tinta, PENAS, indice } from './plotar-pdf.js';
const post = (m, t) => self.postMessage(m, t || []), props = new Map(); let up = null, chegou = null;
let mem = null; const wasm = async d => { mem = (await (up ||= init({ module_or_path: d.mod || d.wasm + 'cadwasm.wasm' }))).memory; }, larga = () => { soltar(); up = mem = null; };
const TIPO = { LINE: 'Linha', LWPOLYLINE: 'Polilinha', POLYLINE: 'Polilinha', POLYLINE2D: 'Polilinha', POLYLINE3D: 'Polilinha', ARC: 'Arco', CIRCLE: 'Círculo', ELLIPSE: 'Elipse', SPLINE: 'Spline', TEXT: 'Texto', MTEXT: 'Texto', DIMENSION: 'Cota', HATCH: 'Hachura', INSERT: 'Bloco', SOLID: 'Preenchimento', LEADER: 'Chamada', MULTILEADER: 'Chamada', ATTDEF: 'Texto', ATTRIB: 'Texto', POINT: 'Ponto', MINSERT: 'Bloco', IMAGE: 'Imagem', ACAD_TABLE: 'Tabela', MLINE: 'Polilinha', XLINE: 'Linha', RAY: 'Linha' }, tipoDe = t => TIPO[t] || (/DIMENSION/.test(t) ? 'Cota' : t);
const plain = s => String(s || '').replace(/\\P/g, ' ').replace(/\\[A-Za-z][^;\\]*;/g, '').replace(/[{}]/g, '').replace(/%%[cC]/g, 'Ø').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±').replace(/\s+/g, ' ').trim().slice(0, 80);
const abre = d => { try { return new Desenho(new Uint8Array(d.bytes), d.dxf); } catch (e) { throw new Error(/unreachable|memory|alloc|bounds/i.test(String(e)) ? 'faltou memória ou o arquivo está danificado.' : String(e?.message || e)); } };
function folha(D, name, plot) { const f = D.sheet(name, plot), r = { ...JSON.parse(f.meta()), pts: f.pts(), rows: f.rows(), rgba: f.rgba() }; f.free(); return r; }

// Transforma os caminhos do desenho em peças do visualizador, numeradas a partir de 1
function constroi(f, K, origin, desl, emite) {
  const { pts, rows, styles, ents } = f;
  const by = new Map(); for (let i = 0; i < rows.length; i += 6) { if (styles[rows[i + 1]][6]) continue; const a = by.get(rows[i + 2]); a ? a.push(i) : by.set(rows[i + 2], [i]); }
  const cor = styles.map(s => claro(s, s[3])), escura = styles.map(s => escuro(s, s[3])), cen = [], imgs = [], alcas = [], fixos = [], alheios = [], pecaDe = new Map(), retas = [];
  const novo = () => { const c = newChunk(false); c.col2 = new (c.col.constructor)(Uint8Array, 65536); return c; }; const lines = novo(), fills = novo(); const chunk = { 0: lines, 1: fills }, els = {}, fichas = {}; let id = 0, tris = 0; const out = (c, w) => { const col2 = c.col2.done(); finish(c, (m, t) => emite({ ...m, plan: w, col2 }, [...t, col2.buffer])); }; const MAX = 400000;
  const marcos = [], grupo = new Map(), oculto = [];
  for (const [e, list] of [...by].sort((a, b) => a[0] - b[0])) {
    const [h, type, layer, block, text, ins, daqui, propria] = ents[e], n = ++id; let len = 0, raio = null; const box = [1 / 0, 1 / 0, -1 / 0, -1 / 0];
    for (const k of [0, 1]) {
      let c = chunk[k]; if (c.pos.n / 3 > MAX) { out(c, k ? 'fill' : 'wire'); c = chunk[k] = novo(); } const s0 = c.idx.n;
      for (const i of list) {
        const kind = rows[i]; if ((kind === 0 ? 0 : 1) !== k || kind > 1) continue; const a = rows[i + 3], m = rows[i + 4], ponto = kind === 0 && m === 1, base = c.pos.n / 3, C = cor[rows[i + 1]], C2 = escura[rows[i + 1]]; c.col2.need(m * 4); c.pos.need(m * 3); c.nrm.need(m * 4); c.col.need(m * 4); c.idx.need((m + 1) * 3);
        for (let j = 0; j < m; j++) { const x = pts[(a + j) * 2] * K, y = pts[(a + j) * 2 + 1] * K; if (x < box[0]) box[0] = x; if (x > box[2]) box[2] = x; if (y < box[1]) box[1] = y; if (y > box[3]) box[3] = y; c.pos.a.set([x - origin[0], y - origin[1], 0], c.pos.n); c.pos.n += 3; c.nrm.a.set([0, 0, 127, 0], c.nrm.n); c.nrm.n += 4; c.col.a.set([...C, 255], c.col.n); c.col.n += 4; c.col2.a.set([...C2, 255], c.col2.n); c.col2.n += 4; }
        // Círculos e arcos: centro e raio, para encaixe e propriedades
        if (kind === 0 && m >= 6) { const g = j => [pts[(a + j) * 2] * K, pts[(a + j) * 2 + 1] * K], A = g(0), B = g(Math.floor(m / 3)), Q = g(Math.floor(m * 2 / 3)), D2 = 2 * (A[0] * (B[1] - Q[1]) + B[0] * (Q[1] - A[1]) + Q[0] * (A[1] - B[1])), s2 = q => q[0] * q[0] + q[1] * q[1]; if (Math.abs(D2) > 1e-14) { const x = (s2(A) * (B[1] - Q[1]) + s2(B) * (Q[1] - A[1]) + s2(Q) * (A[1] - B[1])) / D2, y = (s2(A) * (Q[0] - B[0]) + s2(B) * (A[0] - Q[0]) + s2(Q) * (B[0] - A[0])) / D2, R = Math.hypot(A[0] - x, A[1] - y); let ok = R < 1e5; for (let j = 0; j < m && ok; j++) { const q = g(j); ok = Math.abs(Math.hypot(q[0] - x, q[1] - y) - R) < R * 1e-3 + 1e-9; } if (ok && cen.length < 8e5) { cen.push(x - origin[0], y - origin[1], R, n); raio = raio === null ? R : -1; } } }
        const tri = (p, q, r) => { c.idx.a[c.idx.n++] = p; c.idx.a[c.idx.n++] = q; c.idx.a[c.idx.n++] = r; };
        if (kind === 1) for (let j = 0; j + 2 < m; j += 3) tri(base + j, base + j + 1, base + j + 2); else if (ponto) tri(base, base, base); else { for (let j = 0; j < m - 1; j++) { tri(base + j, base + j + 1, base + j + 1); const u = (a + j) * 2; len += Math.hypot(pts[u + 2] - pts[u], pts[u + 3] - pts[u + 1]) * K; } if (rows[i + 5] && m > 2) { tri(base + m - 1, base, base); const u = (a + m - 1) * 2; len += Math.hypot(pts[u] - pts[a * 2], pts[u + 1] - pts[a * 2 + 1]) * K; } }
      }
      // Imagem ganha um contorno fino, para poder ser selecionada
      if (k === 0 && c.idx.n === s0) for (const i of list) { if (rows[i] !== 3) continue; const g = f.pics[rows[i + 5]], q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => [(g[7] + g[3] * a + g[5] * b) * K, (g[8] + g[4] * a + g[6] * b) * K]), base = c.pos.n / 3; c.pos.need(12); c.nrm.need(16); c.col.need(16); c.col2.need(16); c.idx.need(12); q.forEach(([x, y], j) => { box[0] = Math.min(box[0], x); box[2] = Math.max(box[2], x); box[1] = Math.min(box[1], y); box[3] = Math.max(box[3], y); c.pos.a.set([x - origin[0], y - origin[1], 0], c.pos.n); c.pos.n += 3; c.nrm.a.set([0, 0, 127, 0], c.nrm.n); c.nrm.n += 4; c.col.a.set([150, 160, 168, 255], c.col.n); c.col.n += 4; c.col2.a.set([60, 70, 78, 255], c.col2.n); c.col2.n += 4; c.idx.a.set([base + j, base + (j + 1) % 4, base + (j + 1) % 4], c.idx.n); c.idx.n += 3; }); }
      const ni = c.idx.n - s0; if (ni) { c.items.push(n, s0, ni); tris += ni / 3; }
    }
    if (box[0] > box[2]) { id--; continue; } alcas.push(h); pecaDe.set(e, n);
    // Linha tracejada chega em pedaços: guarda as pontas verdadeiras, para o encaixe
    if (type === 'LINE' && list.length > 1) { let p = null, q = null, u = null, lo = 0, hi = 0; for (const i of list) if (rows[i] === 0) for (const j of [rows[i + 3], rows[i + 3] + rows[i + 4] - 1]) { const x = pts[j * 2], y = pts[j * 2 + 1]; if (!p) { p = q = [x, y]; continue; } if (!u) { const L = Math.hypot(x - p[0], y - p[1]); if (!L) continue; u = [(x - p[0]) / L, (y - p[1]) / L, p]; } const t = (x - u[2][0]) * u[0] + (y - u[2][1]) * u[1]; if (t < lo) { lo = t; p = [x, y]; } if (t > hi) { hi = t; q = [x, y]; } } if (u) retas.push(n, p[0] * K - origin[0], p[1] * K - origin[1], q[0] * K - origin[0], q[1] * K - origin[1]); } if (!daqui) fixos.push(n); if (!propria) alheios.push(n); if (ins) marcos.push(ins[0] * K - origin[0], ins[1] * K - origin[1], type === 'POINT' ? 1 : 0, n); const gr = grupo.get(h); gr ? gr.push(n) : grupo.set(h, [n]); const L = layer || '0'; if (desl.has(L)) oculto.push(n); const kindN = tipoDe(type);
    els[n] = [kindN, plain(text) || (block && !/^\*/.test(block[0]) ? block[0] : '') || '', '', L]; fichas[n] = { h, type, L, block, raio: ['ARC', 'CIRCLE'].includes(type) && raio > 0 ? raio : 0, len: ['Linha', 'Polilinha', 'Arco', 'Círculo', 'Elipse', 'Spline'].includes(kindN) ? len : 0, box };
  }
  f.pics.forEach((g, q) => { const i = Array.from({ length: rows.length / 6 }, (_, j) => j * 6).find(j => rows[j] === 3 && rows[j + 5] === q); if (i === undefined) return; const [w, h, at, ux, uy, vx, vy, x, y] = g, a = rows[i + 3], m = rows[i + 4], pos = new Float32Array(m * 3), uv = new Float32Array(m * 2), det = ux * vy - uy * vx; for (let j = 0; j < m; j++) { const X = pts[(a + j) * 2], Y = pts[(a + j) * 2 + 1]; pos.set([X * K - origin[0], Y * K - origin[1], 0], j * 3); uv.set([((X - x) * vy - (Y - y) * vx) / det, ((Y - y) * ux - (X - x) * uy) / det], j * 2); } imgs.push({ w, h, rgba: f.rgba.slice(at, at + w * h * 4), pos, uv, op: styles[rows[i + 1]][4], id: pecaDe.get(rows[i + 2]) }); });
  for (const k of [0, 1]) if (chunk[k].items.length) out(chunk[k], k ? 'fill' : 'wire');
  return { els, fichas, tris, n: id, cen, marcos, imgs, alcas, fixos, alheios, oculto, retas, irmaos: [...grupo.values()].filter(g => g.length > 1) };
}
let sess = null; // o que é preciso para refazer pedaços do desenho durante a edição
async function load(d) {
  const extra = { fonts: [], xrefs: [] };
  post({ t: 'progress', p: .1, stage: 'lendo o desenho 2D' }); await wasm(d); const D = abre(d); d.bytes = null; const info = JSON.parse(D.info()), space = info.sheets.some(s => s.name === d.space) ? d.space : 'Model'; post({ t: 'progress', p: .5, stage: 'montando a geometria' });
  const onde = info.sheets.find(s => s.name === space)?.model ? 'Model' : space; let f = folha(D, onde, false);
  // No ambiente 2D o desenho aparece com as fontes, imagens e referências de verdade
  if (d.res && (f.fonts.length || info.xrefs.length || info.images.length)) { const r = await new Promise(ok => { chegou = ok; post({ t: 'precisa', fonts: f.fonts, xrefs: info.xrefs.map(x => x[1]), images: info.images }); }), n = [r.fonts, r.images].flatMap(x => Object.entries(x || {})), x = Object.entries(r.xrefs || {}); extra.fonts = n; extra.xrefs = x; if (n.length || x.length) { n.forEach(q => D.font(...q)); x.forEach(q => D.xref(...q)); f = folha(D, onde, false); } }
  D.free(); if (!f.rows.length) throw new Error(info.solids && onde === 'Model' ? 'este DWG só tem sólidos 3D. Abra-o no Ambiente 3D.' : 'o desenho está vazio nesse espaço.');
  sess = { onde, dxf: d.dxf, extra: d.res ? extra : null, wasm: d.wasm, D: null };
  const sheet = info.sheets.find(s => s.name === space), K = sheet && !sheet.model ? (sheet.inch ? .0254 : .001) : info.k, b = caixa(f.pts, f.rows, f.styles), origin = [Math.round((b[0] + b[2]) / 2 * K), Math.round((b[1] + b[3]) / 2 * K), 0];
  const r = constroi(f, K, origin, new Set(info.layers.filter(l => l[1]).map(l => l[0])), post), { els } = r, names = {}, layers = new Map(), tree = { id: 0, c: [] }, chv = {}; let node = 1e8; sess.K = K; sess.origin = origin; larga();
  for (let n = 1; n <= r.n; n++) { const L = els[n][3]; let ln = layers.get(L); if (!ln) { ln = { id: ++node, c: [] }; layers.set(L, ln); els[ln.id] = ['Camada', L, '', '']; tree.c.push(ln); } ln.c.push({ id: n, c: [] }); names[n] = els[n][1]; props.set(n, r.fichas[n]); chv[n] = r.fichas[n].h; }
  tree.c.sort((a, b) => els[a.id][1].localeCompare(els[b.id][1]));
  post({ t: 'done', cut: f.cut, origin, tris: r.tris, count: r.n, tree, els, names, chv, unit: 1, map: null, schema: d.dxf ? 'DXF 2D' : 'DWG 2D', lost: [], known: info.known || !sheet?.model, plan: { space, k: K, spaces: info.sheets.filter(s => s.model || s.n > 0).map(s => s.name), solids: info.solids, xrefs: info.xrefs.length, paper: !!(sheet && !sheet.model) }, centers: Float32Array.from(r.cen), marcos: Float32Array.from(r.marcos), irmaos: r.irmaos, hidden: r.oculto, alcas: r.alcas.join(','), fixos: r.fixos, alheios: r.alheios, retas: r.retas, camadas: info.layers, imgs: r.imgs });
}
// Edição: o desenho só volta para a memória quando é preciso refazer alguma peça
async function sessao(d) { if (sess.D) return sess.D; if (!d.bytes) return null; await wasm(sess); const D = abre({ bytes: d.bytes, dxf: sess.dxf }); d.bytes = null; for (const [n, b] of sess.extra?.fonts || []) D.font(n, b); for (const [n, b] of sess.extra?.xrefs || []) D.xref(n, b); return (sess.D = D); }
async function edita(d) {
  if (d.pede === 'solta' && !sess.D) return true;
  const D = await sessao(d); if (!D) return { precisa: true }; for (const x of d.fontes || []) D.fonte(x.nome, x.bytes, x.dxf); const cam = JSON.stringify(d.camadas || []), seq = JSON.stringify(d.seq || []);
  if (d.pede === 'solta') { D.free(); sess.D = null; larga(); return true; }
  if (d.pede === 'textos') return JSON.parse(D.textos(sess.onde, cam, seq, d.alvo)); if (d.pede === 'estilos') return JSON.parse(D.estilos());
  const g = D.previa(sess.onde, cam, seq, JSON.stringify(d.alvos)), f = { ...JSON.parse(g.meta()), pts: g.pts(), rows: g.rows(), rgba: g.rgba() }; g.free(); const chunks = [], tok = new Map(f.alvos.map(([n, h]) => [h, n])), r = constroi(f, sess.K, sess.origin, new Set(), m => chunks.push(m)); return { chunks, faltam: d.alvos.filter(a => !f.alvos.some(x => x[0] === a)), els: r.els, fichas: r.fichas, n: r.n, cen: r.cen, marcos: r.marcos, imgs: r.imgs, alheios: r.alheios, retas: r.retas, alcas: r.alcas.map(h => tok.get(h) || h) };
}
function read(id, name) {
  { const q = props.get(id); if (q && q.k && q.k !== 1) { const z = { ...q, k: 1, len: q.len * q.k, raio: q.raio * q.k, box: q.box.map(x => x * q.k) }; props.set(id, z); try { return read(id, name); } finally { props.set(id, q); } } }
  const p = props.get(id); if (!p) return [{ sys: true, name: 'Identificação', rows: [['Classe', { k: 'Camada' }], ['Nome', name || '']] }];
  const rows = [['Classe', { k: tipoDe(p.type) }], ['Nome', name || ''], ['Camada', p.L], ['Handle', p.h]], out = [{ sys: true, name: 'Identificação', rows }]; if (p.len) rows.push(['Comprimento', { m: p.len }]); if (p.raio) rows.push(['Raio', { m: p.raio }], ['Diâmetro', { m: p.raio * 2 }]); if (p.block) { rows.push(['Bloco', p.block[0]]); if (p.block[1].length) out.push({ sys: true, name: 'Atributos do bloco', raw: true, rows: p.block[1] }); }
  out.push({ sys: true, name: 'Dimensões gerais', rows: [['Em X', { m: p.box[2] - p.box[0] }], ['Em Y', { m: p.box[3] - p.box[1] }]] }); return out;
}

/* ---------- PDF em lote ---------- */
let cur = null; // só um desenho aberto por vez, para lotes grandes caberem na memória
const fecha = () => { cur?.D.free(); cur = null; };
async function abrir(d) { await wasm(d); fecha(); const D = abre(d); cur = { D, key: d.key, info: JSON.parse(D.info()), cache: new Map() }; }
const nome = s => (cur.info.sheets.find(x => x.name === s)?.model ? 'Model' : s);
function pega(s) { let f = cur.cache.get(s); if (!f) { f = folha(cur.D, nome(s), true); f.box = caixa(f.pts, f.rows, f.styles); cur.cache.clear(); cur.cache.set(s, f); } return f; }
const linha = t => String(t || '').replace(/\\P/g, ' ').replace(/\\[A-Za-z][^;\\]*;/g, '').replace(/[{}]/g, '').replace(/%%[uUoO]/g, '').replace(/%%[cC]/g, 'Ø').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±').replace(/\s+/g, ' ').trim().slice(0, 160);
// Atributos e textos de uma folha; posição em mm a partir do canto inferior direito, onde fica o carimbo
function campos(f, L) {
  const attrs = {}, texts = [], [x0, y0, x1, y1] = L.rect; for (const [tag, val, b] of f.texts) { const x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2; if (!(x >= x0 && x <= x1 && y >= y0 && y <= y1)) continue; const v = linha(val); if (!v) continue; if (tag && !(tag in attrs)) attrs[tag] = v; if (texts.length < 4000) texts.push([v, +(L.dx + (x - x0) * L.k - L.papel[0]).toFixed(1), +(L.dy + (y - y0) * L.k).toFixed(1)]); }
  return { attrs, texts };
}
const papelCampos = (r, s, f) => pagina(r, s, f.box, cur.info.k * 1000, {});
async function lista(d) {
  await abrir(d); const I = cur.info, out = [], falta = new Set(); const put = (r, s, f) => { const L = papelCampos(r, s, f); const c = campos(f, L); for (const [v, rot] of Object.values(r.leg || {})) if (rot && !(rot in c.attrs)) c.attrs[rot] = v; out.push({ ...r, papel: L.papel, ...c }); };
  for (const s of I.sheets.filter(s => !s.model && s.n > 0)) { const f = pega(s.name); f.fonts.forEach(x => falta.add(x)); if (f.box) put({ kind: 'layout', space: s.name, name: s.name, ctb: s.pens ? s.ctb : '', n: s.n, tab: s.tab }, s, f); }
  const M = I.sheets.find(s => s.model); if (M) { const f = pega(M.name); f.fonts.forEach(x => falta.add(x)); if (f.box) { folhasNoModelo(f, I.k * 1000, I, d.todas).forEach((m, i) => put({ kind: 'moldura', space: M.name, name: '', i: i + 1, tab: 1000 + i, ...m, ctb: '' }, M, f)); put({ kind: 'modelo', space: M.name, name: '', tab: 5000, ctb: M.pens ? M.ctb : '' }, M, f); } }
  return { sheets: out, fonts: [...falta], known: I.known, solids: I.solids, xrefs: I.xrefs, images: I.images, props: I.props, version: I.version, vista: I.vista };
}
let IDX = null; const tabelas = new Map();
function monta(j) {
  const s = cur.info.sheets.find(x => x.name === j.space); let f = pega(j.space); if (j.sem?.length) { const no = new Set(j.sem), out = []; for (let i = 0; i < f.rows.length; i += 6) if (!no.has(f.ents[f.rows[i + 2]][2])) for (let k = 0; k < 6; k++) out.push(f.rows[i + k]); f = { ...f, rows: Uint32Array.from(out) }; } if (!f.box) throw new Error('o desenho está vazio nesse espaço.'); const L = pagina(j, s, f.box, cur.info.k * 1000, j.cfg); IDX ||= indice(paleta()); const c = j.cfg || {};
  // Quanto a folha foi reduzida em relação ao tamanho para o qual foi desenhada
  const mm = cur.info.k * 1000, red = !c.lwe ? 1 : L.k / (j.kind === 'layout' ? (s.inch ? 25.4 : 1) : mm) * (j.kind === 'moldura' && j.sug ? j.sug[1] : 1);
  return { f, L, o: { inv: !!c.inv, carimbo: j.carimbo || '', penas: j.pen ? PENAS[j.pen] || tabelas.get(j.pen) || null : null, idx: IDX, lw: c.lw === '' || c.lw === undefined ? s.model || s.lw !== false : !!c.lw, lwk: (c.lwk || 1) * Math.max(.02, Math.min(50, red)), transp: c.transp !== false } };
}
self.onmessage = async ({ data: d }) => {
  const ok = (data, t) => post({ t: 'props', req: d.req, data, mem: mem?.buffer.byteLength }, t);
  try {
    if (d.t === 'load') await load(d);
    else if (d.t === 'res') chegou?.(d);
    else if (d.t === 'props') ok(read(d.id, d.name));
    else if (d.t === 'find') ok(Object.fromEntries(d.ids.map(i => [i, acharEm(d.q, read(i, d.names[i] || props.get(i)?.block?.[0]))]).filter(x => x[1].length)));
    else if (d.t === 'table') ok(Object.fromEntries(d.ids.map(i => [i, read(i, d.names[i])])));
    else if (d.t === 'lista') ok(await lista(d));
    else if (d.t === 'abrir') { await abrir(d); for (const [n, k, b] of d.fonts || []) { if (b) guardar_fonte(k, b); cur.D.usa(n, k); } for (const [n, b] of Object.entries(d.images || {})) cur.D.font(n, b); for (const [n, b] of Object.entries(d.xrefs || {})) cur.D.xref(n, b); ok(true); }
    else if (d.t === 'pena') { await wasm(d); const p = JSON.parse(penas(d.name, d.bytes)); if (p.stb) throw new Error('tabelas STB não são aceitas, só CTB.'); tabelas.set(d.key, p.pens); ok(true); }
    else if (d.t === 'previa') { const { f, L, o } = monta(d.job); ok({ pts: f.pts, rows: f.rows, fundo: f.styles.map(s => s[6]), alpha: f.styles.map(s => (o.transp ? s[4] : 1)), ink: f.styles.map(s => tinta(s, o.penas, o.idx)), lw: o.lw, lwk: o.lwk, L, inv: o.inv, carimbo: o.carimbo, lost: f.lost, pics: f.pics, rgba: f.rgba }); }
    else if (d.t === 'pagina') { const { f, L, o } = monta(d.job), c = conteudo(f, L, o); ok({ c, papel: L.papel, lost: f.lost, cut: f.cut }, [c.z.buffer]); }
    else if (d.t === 'imprime') { const { f, L, o } = monta(d.job), c = conteudo(f, L, { ...o, cru: true }), pngs = []; for (const n of c.imgs) { const [w, h, at] = f.pics[n], q = new OffscreenCanvas(w, h); q.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(f.rgba.slice(at, at + w * h * 4)), w, h), 0, 0); const b = new Uint8Array(await (await q.convertToBlob({ type: 'image/png' })).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); pngs.push('data:image/png;base64,' + btoa(s)); } ok({ svg: emSvg(c, L.papel, pngs), papel: L.papel, lost: f.lost, cut: f.cut }); }
    else if (d.t === 'converter') { await wasm(d); fecha(); const r = converter(new Uint8Array(d.bytes), d.dxf, d.v, d.toDxf, d.fix), b = r.bytes(), rel = JSON.parse(r.rel()); r.free(); ok({ rel, bytes: b }, [b.buffer]); }
    else if (d.t === 'gravar') { await wasm(d); const G = new Gravador(); for (const x of d.fontes || []) G.fonte(x.nome, x.bytes, x.dxf); const r = G.gravar(new Uint8Array(d.bytes), d.dxf, d.v, d.toDxf, d.ops), b = r.bytes(), rel = JSON.parse(r.rel()); r.free(); ok({ rel, bytes: b }, [b.buffer]); }
    else if (d.t === 'edita') { const r = await edita(d); ok(r); }
    else if (d.t === 'mudou') { for (const [i, p] of d.novas || []) props.set(i, p); for (const p of props.values()) { if (p.L0) p.L = p.L0; p.k = 1; } for (const [i, l] of d.L) { const p = props.get(i); if (p) { p.L0 ??= p.L; p.L = l; } } for (const [i, k] of d.k) if (props.has(i)) props.get(i).k = k; }
    else if (d.t === 'fechar') { fecha(); ok(true); }
  } catch (e) { const s = String((e && e.message) || e); post({ t: 'error', req: d.req, msg: /unreachable|out of memory|alloc|bounds|recursive/i.test(s) ? 'faltou memória ou o arquivo está danificado.' : s, dead: /unreachable|memory|bounds/i.test(s) }); }
};
