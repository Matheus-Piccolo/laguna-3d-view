// Lê DWG/DXF 3D com o acadrust (WebAssembly). Divide os sólidos entre processos e costura faces soltas em peças.
import init, { read_cad } from '../dwg/cadwasm.js';
import { acharEm } from './achar.js';
import { MAX_VERTS, setEco, toLin, newChunk, finish } from './malha.js';

const post = (m, t) => self.postMessage(m, t || []);
const props = new Map();
const clean = s => String(s || '').split('$0$').pop();

async function part(d) {
  await init({ module_or_path: d.wasm + 'cadwasm.wasm' });
  const c = read_cad(new Uint8Array(d.bytes), d.dxf, .5, d.part, d.parts); d.bytes = null;
  const meta = JSON.parse(c.meta()), pos = c.pos(), nrm = c.nrm(), idx = c.idx(); c.free();
  post({ t: 'part', meta, pos, nrm, idx }, [pos.buffer, nrm.buffer, idx.buffer]);
}
async function load(d, single) {
  const big = d.bytes.byteLength > 8e6, mem = navigator.deviceMemory || 8, parts = single ? 1 : d.parts || (big ? Math.max(1, d.cores || 1) : 1);
  post({ t: 'progress', p: .08, stage: big ? 'lendo o DWG, pode levar mais de um minuto' : 'lendo o DWG' });
  let done = 0; const src = [], live = [];
  const run = i => new Promise((ok, no) => {
    const w = new Worker(self.location.href), b = (parts === 1 ? d.bytes : d.bytes.slice()).buffer; live.push(w);
    w.onerror = e => { w.terminate(); no(new Error(e.message || 'memory')); };
    w.onmessage = ({ data: m }) => { w.terminate(); if (m.t === 'error') return no(new Error(m.msg)); src[i] = m; done++; post({ t: 'progress', p: .08 + .8 * done / parts, stage: 'lendo o DWG, pode levar mais de um minuto' }); ok(); };
    w.postMessage({ t: 'part', bytes: b, dxf: d.dxf, part: i, parts, wasm: d.wasm }, [b]);
  });
  try { await Promise.all(Array.from({ length: parts }, (_, i) => run(i))); }
  catch (e) { live.forEach(w => w.terminate()); if (parts === 1) throw e; return load(d, true); } // pouca memória: refaz com um processo só
  d.bytes = null;
  post({ t: 'progress', p: .9, stage: 'montando a geometria' }); build(src, d);
}

// Une pedaços que dividem ao menos uma aresta: um STEP explodido no AutoCAD volta a ter peças
// Peça nomeada por este programa ou malha sem bordas soltas já está completa
function whole(it) {
  if (it.n) return true; const S = it.s, at = new Map(), id = k => { const p = (it.v[0] + S.idx[it.i[0] + k]) * 3, h = `${Math.round(S.pos[p] * 1e5)},${Math.round(S.pos[p + 1] * 1e5)},${Math.round(S.pos[p + 2] * 1e5)}`; let q = at.get(h); if (q === undefined) at.set(h, q = at.size); return q; }, e = new Map();
  for (let k = 0; k < it.i[1]; k += 3) { const t = [id(k), id(k + 1), id(k + 2)]; for (let j = 0; j < 3; j++) { const a = t[j], b = t[(j + 1) % 3]; if (a !== b) { const h = Math.min(a, b) * 67108864 + Math.max(a, b); e.set(h, (e.get(h) || 0) + 1); } } }
  for (const n of e.values()) if (n === 1) return false; return true;
}
function sew(list) {
  const up = list.map((_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, at = new Map(), pair = new Map();
  list.forEach((it, i) => {
    const seen = new Set(), P = it.s.pos; for (let k = it.v[0] * 3, e = k + it.v[1] * 3; k < e; k += 3) {
      const h = `${Math.round(P[k] * 1e4)},${Math.round(P[k + 1] * 1e4)},${Math.round(P[k + 2] * 1e4)}`; if (seen.has(h)) continue; seen.add(h);
      const a = at.get(h); if (!a) { at.set(h, [i]); continue; }
      for (const j of a.length > 12 ? a.slice(0, 12) : a) { const q = j * 16777216 + i, n = (pair.get(q) || 0) + 1; pair.set(q, n); if (n === 2) up[root(i)] = root(j); }
      a.push(i);
    }
  });
  const out = new Map(); list.forEach((it, i) => { const r = root(i); out.has(r) ? out.get(r).push(it) : out.set(r, [it]); }); return [...out.values()];
}

function build(src, d) {
  const items = [], blocks = {}, lost = []; let known = true;
  for (const s of src) { Object.assign(blocks, s.meta.blocks); lost.push(...s.meta.lost); known = known && s.meta.known; for (const it of s.meta.items) { it.s = s; items.push(it); } }
  if (!items.length) throw new Error('o arquivo não tem geometria 3D para mostrar.');
  const groups = new Map(); for (const it of items) { const k = it.p.join('/') + '|' + it.l; groups.has(k) ? groups.get(k).push(it) : groups.set(k, [it]); }
  const f = items[0], origin = [0, 1, 2].map(j => Math.round(f.s.pos[f.v[0] * 3 + j])), els = {}, open = [newChunk(false), newChunk(true)];
  const tree = { id: 0, c: [] }, nodes = new Map([['', tree]]), byLayer = new Map(), leavesIn = new Map(); let id = 0, node = 1e8, tris = 0;
  const attr = (b, k) => (b.a.find(x => x[0] === k) || [])[1];
  const holder = path => { // um nó por bloco inserido
    const key = path.join('/'); let n = nodes.get(key); if (n) return n;
    const b = blocks[path[path.length - 1]] || { b: '?', a: [] }; n = { id: ++node, c: [] }; nodes.set(key, n);
    els[n.id] = ['Bloco', attr(b, 'NB') || clean(b.b), '', '']; props.set(n.id, { b }); holder(path.slice(0, -1)).c.push(n); return n;
  };
  const chv = {}; for (const [key, list] of groups) {
    for (const i of list) i.w = i.k === 'solid' || whole(i);
    const solid = list.filter(i => i.w).map(i => [i]), loose = list.filter(i => !i.w), sets = [...solid, ...(loose.length > 1 ? sew(loose) : loose.length ? [loose] : [])];
    const { p: path, l: layer } = list[0], h = holder(path); let ln = byLayer.get(key);
    if (!ln) { ln = { id: ++node, c: [] }; els[ln.id] = ['Camada', clean(layer), '', '']; byLayer.set(key, ln); h.c.push(ln); }
    leavesIn.set(h, (leavesIn.get(h) || 0) + sets.length);
    for (const set of sets) {
      const e = ++id, box = [[1 / 0, 1 / 0, 1 / 0], [-1 / 0, -1 / 0, -1 / 0]];
      for (const it of set) {
        const tr = it.o < .99 ? 1 : 0, S = it.s; let c = open[tr]; const nv = it.v[1], ni = it.i[1];
        if (c.pos.n && c.pos.n / 3 + nv > MAX_VERTS) { finish(c, post); c = open[tr] = newChunk(!!tr); }
        const base = c.pos.n / 3; c.pos.need(nv * 3); c.nrm.need(nv * 4); c.col.need(nv * 4); c.idx.need(ni);
        const col = [1, 3, 5].map(j => toLin(parseInt(it.c.slice(j, j + 2), 16) / 255) * 255); let p = c.pos.n, n = c.nrm.n;
        for (let k = it.v[0] * 3, z = k + nv * 3; k < z; k += 3) {
          for (let j = 0; j < 3; j++) { const x = S.pos[k + j]; if (x < box[0][j]) box[0][j] = x; if (x > box[1][j]) box[1][j] = x; c.pos.a[p++] = x - origin[j]; c.nrm.a[n + j] = S.nrm[k + j]; c.col.a[n + j] = col[j]; }
          c.nrm.a[n + 3] = 0; c.col.a[n + 3] = Math.max(60, it.o * 255); n += 4;
        }
        const s = c.idx.n; for (let k = 0; k < ni; k++) c.idx.a[s + k] = base + S.idx[it.i[0] + k];
        c.pos.n = p; c.nrm.n = c.col.n = n; c.idx.n = s + ni; c.items.push(e, s, ni); tris += ni / 3;
      }
      chv[e] = set[0].h + '|' + path.join('/'); els[e] = [set[0].k === 'solid' ? 'Sólido' : 'Malha', set[0].n || '', '', clean(layer)]; ln.c.push({ id: e, c: [] });
      props.set(e, { box, layer, b: blocks[path[path.length - 1]], kinds: [...new Set(set.map(i => i.t))], n: set.length, h: set[0].h });
    }
  }
  // Bloco com poucas peças é um componente: elas levam o nome dele
  for (const [key, ln] of byLayer) { const h = nodes.get(key.slice(0, key.lastIndexOf('|'))); if (h !== tree && leavesIn.get(h) <= 6) for (const l of ln.c) els[l.id][1] ||= els[h.id][1]; }
  const names = {}; for (const l of byLayer.values()) for (const c of l.c) names[c.id] = els[c.id][1] || els[l.id][1];
  open.forEach(c => c.pos.n && finish(c, post));
  const info = {}; for (const [k, v] of props) if (v.box) info[k] = [['Camada', clean(v.layer)], ...(v.b ? [['Bloco', clean(v.b.b)], ...v.b.a.filter(a => !/^PSOL/.test(a[0]))] : [])];
  post({ t: 'done', origin, tris, count: id, tree, els, unit: 1, map: null, schema: d.dxf ? 'DXF' : 'DWG', names, info, lost, known, chv });
}

function read(id, name) {
      const p = props.get(id) || {}, rows = [['Classe', { k: p.box ? 'Peça' : p.b ? 'Bloco' : 'Camada' }], ['Nome', name || '']], out = [{ sys: true, name: 'Identificação', rows }];
      if (p.box) { rows.push(['Camada', p.layer], ['Entidade', p.kinds.join(', ') + (p.n > 1 ? ` (${p.n})` : '')], ['Handle', p.h]); out.push({ sys: true, name: 'Dimensões gerais', rows: ['X', 'Y', 'Z'].map((a, j) => [`Em ${a}`, { m: p.box[1][j] - p.box[0][j] }]) }); }
      if (p.b) { rows.push(['Bloco', p.b.b]); if (p.b.a.length) out.push({ sys: true, name: 'Atributos do bloco', raw: true, rows: p.b.a.filter(a => !/^PSOL/.test(a[0])) }); }
      return out;
}
self.onmessage = async ({ data: d }) => {
  try {
    if (d.t === 'part') await part(d); else if (d.t === 'load') { setEco(d.eco); await load(d); }
    else if (d.t === 'props') post({ t: 'props', req: d.req, data: read(d.id, d.name) });
    else if (d.t === 'find') { post({ t: 'props', req: d.req, data: Object.fromEntries(d.ids.map(i => [i, acharEm(d.q, read(i, d.names[i]))]).filter(x => x[1].length)) }); }
    else if (d.t === 'table') post({ t: 'props', req: d.req, data: Object.fromEntries(d.ids.map(i => [i, read(i, d.names[i])])) });
  } catch (e) { post({ t: 'error', req: d.req, msg: String((e && e.message) || e) }); }
};
