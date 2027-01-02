// Abre arquivos do Navisworks (.nwd e .nwc): geometria, cores, árvore, propriedades e vistas salvas
import { blocos } from './nuvem-blocos.js';
import { unzlibSync } from 'fflate';
import { readNwc, Bad } from './nwc.js';
import { pecasNav } from './nwc-pecas.js';
import { combina } from './achar.js';
import { MAX_VERTS, setEco, toLin, newChunk, finish } from './malha.js';

const post = (m, t) => self.postMessage(m, t || []);
let nodes = [], unit = 1, boxes = new Map(), naTela = new Set();
const native = async b => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
const inflate = (b, loose) => (loose || b.length < 20000 ? unzlibSync(b) : native(b));
const uname = { 1: 'm', .001: 'mm', .01: 'cm', .3048: 'ft', .0254: 'in' };

function lift(P, u) { // pose do fragmento como matriz 3x4 já em metros
  if (P.m) return { m: [P.m[0], P.m[3], P.m[6], P.m[1], P.m[4], P.m[7], P.m[2], P.m[5], P.m[8]].map(k => k * u), t: P.t.map(k => k * u) };
  const [x, y, z, w] = P.q || [0, 0, 0, 1], s = (P.s ?? 1) * u;
  return { m: [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)].map(k => k * s), t: P.t.map(k => k * u) };
}
async function load(d) {
  post({ t: 'progress', p: .03, stage: 'lendo o arquivo do Navisworks' });
  let r; try { r = await readNwc(d.bytes, inflate, p => post({ t: 'progress', p: .03 + .82 * p, stage: 'lendo o arquivo do Navisworks' })); } catch (e) { if (e instanceof Bad || /unzlib|zlib|invalid|Decompress|corrupt/i.test(String(e))) { console.error(e); throw new Error('não reconheci a estrutura deste arquivo do Navisworks. Ele pode ter senha ou ser de uma versão antiga.'); } throw e; }
  d.bytes = null; if (r.empty) throw new Error('o arquivo não tem geometria 3D para mostrar.');
  unit = d.unit || r.unit || 1; const known = !!(d.unit || r.unit);
  /* árvore: cada peça selecionável é o elemento do projeto, ou a folha quando não há elemento */
  const { list, tops, leafOf, solid } = pecasNav(r.top, r.frags, r.geo), geo = r.geo, hid0 = new Set(r.hidden), els = {}, tree = { id: 0, c: [] }; nodes = list;
  const label = k => { for (let q = k; q; q = q.up) if (q.n.name) return q.n.name; return k.n.type; };
  const fileOf = k => { let last = ''; for (let q = k; q; q = q.up) if (q.n.c === 32) return q.n.name || last; else last = q.n.name; return last; };
  const layerOf = k => { for (let q = k; q; q = q.up) if (/layer/i.test(q.n.cls) && q.n.name) return q.n.name; return ''; };
  /* malhas */
  let g0 = null; const first = r.frags.find(f => solid(f) && ((g0 = geo.get(f.rec))?.idx?.length || g0?.pts?.length)); if (!first && geo.bad) throw new Error('geometria: ' + geo.why); if (!first) throw new Error('o arquivo não tem geometria 3D para mostrar.');
  const p0 = lift(first.pose, unit), q0 = g0.pts || g0.pos, origin = [0, 1, 2].map(j => Math.round(p0.m[j * 3] * q0[0] + p0.m[j * 3 + 1] * q0[1] + p0.m[j * 3 + 2] * q0[2] + p0.t[j]) || 0);
  const by = new Map(); let skipped = 0; for (const f of r.frags) { if (!solid(f)) { skipped += geo.kind(f.rec) ? 1 : 0; continue; } const k = leafOf.get(f.seq), id = k ? k.id : f.seq + 1e8; by.has(id) ? by.get(id).push(f) : by.set(id, [f]); }
  if (by.size > 300) order(by, geo, origin);
  // Nuvens de pontos dentro do NWD: juntadas por peça e divididas em blocos no fim
  const nuv = new Map(), PT = 1 << 18; let npts = 0; const pontos = (e, P, f, box) => {
    let L = nuv.get(e); if (!L) nuv.set(e, (L = [])); const { m, t } = lift(f.pose, unit), T = t.map((x, j) => x - origin[j]), c = f.look.slice(0, 3).reduce((s, x, j) => s | Math.round(255 * Math.min(1, Math.max(0, x))) << 8 * j, 0); let u = L.at(-1);
    for (let i = 0; i < P.length; i += 3) { if (!u || u.n === PT) L.push((u = { pos: new Float32Array(PT * 3), cor: new Uint32Array(PT), n: 0 })); const q = u.n++; u.cor[q] = c; for (let j = 0; j < 3; j++) { const w = m[j * 3] * P[i] + m[j * 3 + 1] * P[i + 1] + m[j * 3 + 2] * P[i + 2] + T[j]; u.pos[q * 3 + j] = w; if (w < box[j]) box[j] = w; if (w > box[j + 3]) box[j + 3] = w; } npts++; }
  };
  let lastRec = -1, lastGeo = null; const open = [newChunk(false), newChunk(true)], names = {}; let tris = 0, done = 0;
  for (const [e, fs] of by) {
    const box = [1 / 0, 1 / 0, 1 / 0, -1 / 0, -1 / 0, -1 / 0], runs = new Map();
    for (const f of fs) {
      const g = f.rec === lastRec ? lastGeo : (lastGeo = geo.get((lastRec = f.rec))); if (g?.pts) { pontos(e, g.pts, f, box); continue; } if (!g?.idx?.length) continue; const nv = g.pos.length / 3, ni = g.idx.length, a = f.look[3], tr = a < .99 ? 1 : 0; let c = open[tr];
      if (c.pos.n && c.pos.n / 3 + nv > MAX_VERTS) { for (const [q, s] of runs) if (q === c) { c.items.push(e, s, c.idx.n - s); runs.delete(q); } finish(c, post); c = open[tr] = newChunk(!!tr); }
      if (!runs.has(c)) runs.set(c, c.idx.n);
      const base = c.pos.n / 3; c.pos.need(nv * 3); c.nrm.need(nv * 4); c.col.need(nv * 4); c.idx.need(ni); const { m, t } = lift(f.pose, unit), T = t.map((x, j) => x - origin[j]);
      const col = f.look.slice(0, 3).map(x => toLin(Math.min(1, Math.max(0, x))) * 255 + .5), al = Math.max(60, a * 255), flip = m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]) < 0;
      let p = c.pos.n, n = c.nrm.n; const P = g.pos, N = g.nrm;
      for (let i = 0; i < nv * 3; i += 3) {
        const x = P[i], y = P[i + 1], z = P[i + 2]; let nx = 0, ny = 0, nz = 1, l = 1; if (N) { nx = m[0] * N[i] + m[1] * N[i + 1] + m[2] * N[i + 2]; ny = m[3] * N[i] + m[4] * N[i + 1] + m[5] * N[i + 2]; nz = m[6] * N[i] + m[7] * N[i + 1] + m[8] * N[i + 2]; l = Math.hypot(nx, ny, nz) || 1; }
        for (let j = 0; j < 3; j++) { const w = m[j * 3] * x + m[j * 3 + 1] * y + m[j * 3 + 2] * z + T[j]; c.pos.a[p++] = w; if (w < box[j]) box[j] = w; if (w > box[j + 3]) box[j + 3] = w; c.col.a[n + j] = col[j]; }
        c.nrm.a[n] = nx / l * 127; c.nrm.a[n + 1] = ny / l * 127; c.nrm.a[n + 2] = nz / l * 127; c.nrm.a[n + 3] = 0; c.col.a[n + 3] = al; n += 4;
      }
      const s = c.idx.n; for (let i = 0; i < ni; i += 3) { c.idx.a[s + i] = base + g.idx[i]; c.idx.a[s + i + 1] = base + g.idx[i + (flip ? 2 : 1)]; c.idx.a[s + i + 2] = base + g.idx[i + (flip ? 1 : 2)]; }
      c.pos.n = p; c.nrm.n = c.col.n = n; c.idx.n = s + ni; tris += ni / 3;
    }
    if (!runs.size && box[0] === 1 / 0) by.delete(e); else { for (const [c, s] of runs) c.items.push(e, s, c.idx.n - s); boxes.set(e, box); }
    if (++done % 2000 === 0) post({ t: 'progress', p: .85 + .1 * done / by.size, stage: 'montando a geometria' });
  }
  geo.free(); r.frags = null; open.forEach(c => c.pos.n && finish(c, post)); for (const [e, L] of nuv) blocos(L, L.reduce((s, u) => s + u.n, 0), x => { x.id = e; post({ t: 'nuvem', b: x }, [x.pos.buffer, x.cor.buffer]); });
  /* árvore para a tela: só ramos com geometria, peças viram folhas */
  const hidden = []; const show = (k, h) => {
    h = h || k.n.hid || hid0.has(k.id); if (by.has(k.id)) { els[k.id] = [k.n.type || 'Item', label(k), '', layerOf(k) || fileOf(k)]; names[k.id] = label(k); if (h) hidden.push(k.id); return { id: k.id, c: k.kids.map(c => show(c, h)).filter(Boolean) }; }
    const c = k.kids.map(q => show(q, h)).filter(Boolean); if (!c.length) return null; els[k.id] = [k.n.type || 'Item', k.n.name || k.n.type, '', '']; return { id: k.id, c };
  };
  for (const k of tops) { const q = show(k, false); if (q) tree.c.push(q); }
  for (const id of by.keys()) if (id >= 1e8) { els[id] = ['Item', `Item ${id - 1e8}`, '', '']; tree.c.push({ id, c: [] }); }
  naTela = new Set(Object.keys(els).map(Number));
  const views = r.views.map(w => ({ name: w.name, p: w.pos.map(x => x * unit), q: w.q, ortho: w.ortho, h: (w.focal > 0 ? w.focal * unit : 20) }));
  post({ t: 'done', origin, tris, count: by.size, tree, els, unit: 1, map: null, schema: d.kind, names, hidden, views, badParts: geo.bad, noTree: !!r.treeError || !r.top, unitKnown: known, srcUnit: uname[unit] || null, skipped, pontos: npts, navVersion: r.version });
  if (r.treeError || geo.bad) console.warn('Navisworks', r.version, r.treeError, geo.bad, geo.why, r.entries);
}

// Junta no mesmo bloco peças de tamanho parecido e vizinhas, para desenhar e carregar só o que aparece
function order(by, geo, origin) {
  const local = new Map(), list = []; let lo = [1 / 0, 1 / 0, 1 / 0], hi = [-1 / 0, -1 / 0, -1 / 0]; const recs = new Set(); for (const fs of by.values()) for (const f of fs) recs.add(f.rec);
  for (const r of [...recs].sort((a, b) => a - b)) { const P = geo.get(r)?.pos; if (!P?.length) continue; const b = [1 / 0, 1 / 0, 1 / 0, -1 / 0, -1 / 0, -1 / 0]; for (let i = 0; i < P.length; i++) { const j = i % 3; if (P[i] < b[j]) b[j] = P[i]; if (P[i] > b[j + 3]) b[j + 3] = P[i]; } local.set(r, b); }
  for (const [e, fs] of by) {
    const b = [1 / 0, 1 / 0, 1 / 0, -1 / 0, -1 / 0, -1 / 0]; for (const f of fs) { const l = local.get(f.rec); if (!l) continue; const { m, t } = lift(f.pose, unit); for (let k = 0; k < 8; k++) for (let j = 0; j < 3; j++) { const x = m[j * 3] * l[k & 1 ? 3 : 0] + m[j * 3 + 1] * l[k & 2 ? 4 : 1] + m[j * 3 + 2] * l[k & 4 ? 5 : 2] + t[j] - origin[j]; if (x < b[j]) b[j] = x; if (x > b[j + 3]) b[j + 3] = x; } }
    const ok = b[0] <= b[3], c = ok ? [0, 1, 2].map(j => (b[j] + b[j + 3]) / 2) : [0, 0, 0]; if (ok) for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], c[j]); hi[j] = Math.max(hi[j], c[j]); }
    list.push({ e, fs, c, s: ok ? Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) : 0 });
  }
  const span = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1; // curva de Morton: vizinhos no espaço ficam vizinhos na lista
  for (const x of list) { let k = 0; const q = x.c.map((v, j) => Math.min(1023, Math.max(0, Math.floor((v - lo[j]) / span * 1024)))); for (let b = 9; b >= 0; b--) for (let j = 0; j < 3; j++) k = k * 2 + ((q[j] >> b) & 1); x.k = k; x.z = x.s > 3 ? 0 : x.s > .6 ? 1 : x.s > .12 ? 2 : 3; }
  list.sort((a, b) => a.z - b.z || a.k - b.k); by.clear(); for (const x of list) by.set(x.e, x.fs);
}

/* ---------- propriedades ---------- */
const fmts = new Map(), n = (x, d, loc) => { const k = loc + d; let f = fmts.get(k); if (!f) fmts.set(k, (f = new Intl.NumberFormat(loc, { maximumFractionDigits: d, useGrouping: loc !== 'en-US' }))); return f.format(x); };
function val([, t, v], loc, yn) {
  if (v === null || v === undefined) return '';
  switch (t) {
    case 1: return n(v, 6, loc); case 3: return yn ? yn[v ? 0 : 1] : String(!!v); case 5: { const d = new Date(v * 1000); return isNaN(d) ? String(v) : d.toLocaleString(loc, { timeZone: 'UTC' }); }
    case 6: return yn ? { m: v * unit } : n(v * unit, 6, loc) + ' m'; case 7: return n(v * 180 / Math.PI, 4, loc) + '°'; case 10: return n(v * unit ** 2, 4, loc) + ' m²'; case 11: return n(v * unit ** 3, 6, loc) + ' m³';
    case 12: case 13: return v.map(x => n(x, 4, loc)).join('; ');
  }
  return String(v);
}
// Tudo que vale para a peça: o que é dela, o das partes e o dos níveis acima
function tabsOf(id) {
  const k = nodes[id]; if (!k) return []; const out = [], seen = new Set(), add = (q, from) => { for (const t of q.n.tabs || []) if ((t.len ?? t.p?.length) && !seen.has(t)) { seen.add(t); out.push({ t, from }); } };
  add(k, ''); let one = k; while (one.kids.length === 1) { one = one.kids[0]; add(one, ''); } for (let q = k.up; q; q = q.up) add(q, q.n.name || q.n.type); return out;
}
function props(d) {
  const k = nodes[d.id], box = boxes.get(d.id), out = [], rows = [['Nome', d.name || k?.n.name || '']]; if (k) rows.unshift(['Classe', k.n.type || k.n.cls]);
  if (k) { const path = []; for (let q = k.up; q; q = q.up) path.unshift(q.n.name || q.n.type); if (path.length) rows.push(['Local na árvore', path.join(' › ')]); } out.push({ sys: true, name: 'Identificação', rows });
  if (box) out.push({ sys: true, name: 'Dimensões gerais', rows: ['X', 'Y', 'Z'].map((a, j) => [`Em ${a}`, { m: box[j + 3] - box[j] }]) });
  for (const { t, from } of tabsOf(d.id)) out.push({ name: t.n + (from ? ` (${from})` : ''), rows: t.p.map(p => [p[0], val(p, d.loc, d.yn)]) }); return out;
}
// As propriedades dos níveis de cima são as mesmas para muitas peças: cada grupo é lido uma vez por busca
let memoQ = '', memo = new Map();
function find(d) {
  const key = JSON.stringify(d.q) + d.loc; if (key !== memoQ) { memoQ = key; memo = new Map(); } const out = {};
  for (const id of d.ids) { const r = []; for (const { t, from } of tabsOf(id)) { let h = memo.get(t); if (!h) { h = []; combina(d.q, t.n, t.p.map(p => [p[0], val(p, d.loc, d.yn)]), h); memo.set(t, h); } for (const x of h) if (r.length < 6) r.push(from ? [`${x[0]} (${from})`, x[1], x[2]] : x); } if (r.length) out[id] = r; } return out;
}
// Para gravar outro NWD: só o que é do próprio item, porque os níveis acima também vão na árvore. Cada grupo de propriedades sai uma vez, com um número, mesmo que muitos itens o usem
let uids = new Map(), ditas = new Set();
function proprias({ k: req, ids, novo, yn, cheias }) {
  if (novo) { uids = new Map(); ditas = new Set(); } const novas = [], out = {}, so = new Set(cheias), plano = t => { const r = []; for (const p of t.p) { const x = val(p, 'en-US', yn), s = x && x.m !== undefined ? +x.m.toFixed(6) + ' m' : String(x ?? ''); if (p[0] && s) r.push(p[0], s); } return r; };
  const abas = ids.map(id => { const q = nodes[id], r = [], tem = new Set(); if (!q) return r; const add = k => { for (const t of k.n.tabs || []) if ((t.len ?? t.p?.length) && !tem.has(t)) tem.add(t); }; add(q); let one = q; while (one.kids.length === 1 && !naTela.has(one.kids[0].id)) { one = one.kids[0]; add(one); }
    if (so.has(id)) { out[id] = [...tem].map(t => [t.n, plano(t)]); return r; } for (const t of tem) { let u = uids.get(t); if (u === undefined) uids.set(t, (u = uids.size)); if (!ditas.has(u)) { ditas.add(u); novas.push([u, t.n, plano(t)]); } r.push(u); } return r; });
  return { k: req, ids, abas, novas, cheias: out };
}
self.onmessage = async ({ data: d }) => {
  if (d.t === 'canal') { d.porta.onmessage = ({ data: q }) => { try { d.porta.postMessage(proprias(q)); } catch (e) { d.porta.postMessage({ k: q.k, erro: String((e && e.message) || e) }); } }; return; }
  try {
    if (d.t === 'load') { setEco(d.eco); await load(d); } else if (d.t === 'props') post({ t: 'props', req: d.req, data: props(d) });
    else if (d.t === 'find') post({ t: 'props', req: d.req, data: find(d) });
    else if (d.t === 'table') post({ t: 'props', req: d.req, data: Object.fromEntries(d.ids.map(i => [i, props({ id: i, name: d.names[i], loc: 'en-US', yn: d.yn })])) });
  } catch (e) { post({ t: 'error', req: d.req, msg: String((e && e.message) || e) }); }
};
