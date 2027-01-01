// Lê um STEP com o OpenCASCADE (occt-import-js) e entrega no mesmo formato do leitor de IFC
import occt from 'occt-import-js';
import { plan } from './step-partes.js';
import { parse } from './juntar.js';
import { materiaisStep } from './step-material.js';
import { acharEm } from './achar.js';
import { MAX_VERTS, setEco, toLin, newChunk, finish } from './malha.js';

const post = (m, t) => self.postMessage(m, t || []);
const text = s => String(s || '').replace(/\\X2\\([0-9A-F]+)\\X0\\/gi, (_, h) => h.match(/.{4}/g).map(x => String.fromCharCode(parseInt(x, 16))).join('')).replace(/\\X\\([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
const GREY = [.45, .48, .52];
const info = new Map(), feito = new Map(), junto = s => text(s).replace(/\s+/g, ''); let mats = new Map(); // id -> material; nome do produto -> material

// Uma peça lida é colocada em cada posição da montagem
function moved(m, M, unit) {
  if (!M) return m; const P = m.attributes.position.array, N = m.attributes.normal && m.attributes.normal.array, p = new Float32Array(P.length), n = N && N.length === P.length ? new Float32Array(P.length) : null, [tx, ty, tz] = [M[3] * unit, M[7] * unit, M[11] * unit];
  for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; p[i] = M[0] * x + M[1] * y + M[2] * z + tx; p[i + 1] = M[4] * x + M[5] * y + M[6] * z + ty; p[i + 2] = M[8] * x + M[9] * y + M[10] * z + tz; if (n) { const a = N[i], b = N[i + 1], c = N[i + 2]; n[i] = M[0] * a + M[1] * b + M[2] * c; n[i + 1] = M[4] * a + M[5] * b + M[6] * c; n[i + 2] = M[8] * a + M[9] * b + M[10] * c; } }
  return { ...m, attributes: { position: { array: p }, normal: n && { array: n } } };
}
function build(r, unit) {
  const f0 = r.meshes.find(m => m.attributes.position.array.length), first = f0 && moved(f0, f0.M, unit); if (!first) throw new Error('o arquivo não tem geometria 3D para mostrar.');
  const origin = [...first.attributes.position.array.slice(0, 3)].map(Math.round), els = {}, NODE = 1e8; let c = newChunk(false), tris = 0, nodes = 0, count = 0;
  r.meshes.forEach((m0, i) => {
    const m = moved(m0, m0.M, unit);
    const P = m.attributes.position.array, N = m.attributes.normal && m.attributes.normal.array, I = m.index.array, nv = P.length / 3; if (!I.length) return;
    if (c.pos.n && c.pos.n / 3 + nv > MAX_VERTS) { finish(c, post); c = newChunk(false); }
    const base = c.pos.n / 3, id = i + 1; c.pos.need(nv * 3); c.nrm.need(nv * 4); c.col.need(nv * 4); c.idx.need(I.length);
    const nrm = N && N.length === P.length ? N : normals(P, I), b = [[1 / 0, 1 / 0, 1 / 0], [-1 / 0, -1 / 0, -1 / 0]];
    let p = c.pos.n, n = c.nrm.n; const n0 = n, col = (m.color || GREY).map(x => x * 255);
    for (let k = 0; k < P.length; k += 3) {
      for (let j = 0; j < 3; j++) { const x = P[k + j]; c.pos.a[p++] = x - origin[j]; if (x < b[0][j]) b[0][j] = x; if (x > b[1][j]) b[1][j] = x; c.col.a[n + j] = col[j]; c.nrm.a[n + j] = nrm[k + j] * 127; }
      c.col.a[n + 3] = 255; c.nrm.a[n + 3] = 0; n += 4;
    }
    for (const f of m.brep_faces || []) if (f.color) for (let t = f.first * 3; t <= f.last * 3 + 2; t++) for (let j = 0; j < 3; j++) c.col.a[n0 + I[t] * 4 + j] = f.color[j] * 255;
    const s = c.idx.n; for (let k = 0; k < I.length; k++) c.idx.a[s + k] = base + I[k];
    c.pos.n = p; c.nrm.n = c.col.n = n; c.idx.n = s + I.length; c.items.push(id, s, I.length); tris += I.length / 3; count++;
    els[id] = ['Peça', text(m.name), '', '']; const mt = mats.get(junto(m.name)); if (mt) feito.set(id, mt); info.set(id, b.map(x => x.slice()));
  });
  if (c.pos.n) finish(c, post);
  const node = x => {
    const own = text(x.name), mt = mats.get(junto(x.name)); if (mt) for (const i of x.meshes) if (els[i + 1]) feito.set(i + 1, mt); if (x.meshes.length > 1 && own) x.meshes.forEach((i, n) => { if (els[i + 1] && !text(r.meshes[i].name)) els[i + 1][1] = `${own} [${n + 1}]`; });
    const kids = x.meshes.filter(i => els[i + 1]).map(i => ({ id: i + 1, c: [] })), sub = x.children.map(node).filter(Boolean), nm = text(x.name);
    if (!kids.length && !sub.length) return null;
    if (kids.length === 1 && !sub.length) { if (nm) els[kids[0].id][1] = nm; return kids[0]; }
    const id = NODE + ++nodes; els[id] = ['Conjunto', nm, '', '']; return { id, c: [...kids, ...sub] };
  };
  const t = node(r.root), tree = t && t.c.length ? t : { id: 0, c: t ? [t] : [] };
  post({ t: 'done', origin, tris, count, tree, els, unit: 1, map: null, schema: 'STEP' });
}
function normals(P, I) {
  const N = new Float32Array(P.length);
  for (let k = 0; k < I.length; k += 3) {
    const [a, b, c] = [I[k] * 3, I[k + 1] * 3, I[k + 2] * 3], u = [0, 1, 2].map(j => P[b + j] - P[a + j]), v = [0, 1, 2].map(j => P[c + j] - P[a + j]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const q of [a, b, c]) for (let j = 0; j < 3; j++) N[q + j] += n[j];
  }
  for (let k = 0; k < N.length; k += 3) { const l = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1; N[k] /= l; N[k + 1] /= l; N[k + 2] /= l; }
  return N;
}
/* ---------- leitura em vários núcleos ---------- */
let lib = null;
async function part(d) {
  if (d.mod) { lib = await occt({ instantiateWasm: (imp, ok) => { WebAssembly.instantiate(d.mod, imp).then(i => ok(i, d.mod)); return {}; } }); post({ t: 'ready' }); return; }
  const r = lib.ReadStepFile(d.bytes, { linearUnit: 'meter', linearDeflectionType: 'absolute_value', linearDeflection: d.dev, angularDeflection: .4 }), out = [], tr = []; if (!r.success) throw new Error('parte');
  const go = x => { for (const i of x.meshes) { const m = r.meshes[i], P = Float32Array.from(m.attributes.position.array), N = m.attributes.normal ? Float32Array.from(m.attributes.normal.array) : null, I = Uint32Array.from(m.index.array); tr.push(P.buffer, I.buffer); if (N) tr.push(N.buffer); out.push({ name: m.name, color: m.color, brep_faces: (m.brep_faces || []).some(f => f.color) ? m.brep_faces : null, attributes: { position: { array: P }, normal: N && { array: N } }, index: { array: I } }); } x.children.forEach(go); }; go(r.root);
  post({ t: 'part', k: d.k, out }, tr);
}
// Fila de peças, das maiores para as menores; cada processo pega a próxima quando termina
async function parallel(p, wasm, cores, stage) {
  const mod = await WebAssembly.compileStreaming(fetch(wasm + 'occt-import-js.wasm')), order = p.jobs.map((_, i) => i).sort((a, b) => p.jobs[b].bytes.length - p.jobs[a].bytes.length), done = new Array(p.jobs.length), total = p.jobs.reduce((s, j) => s + j.bytes.length, 0), live = []; let next = 0, sum = 0, left = p.jobs.length;
  try {
    await new Promise((ok, no) => { for (let i = 0; i < Math.min(cores, p.jobs.length); i++) {
      const w = new Worker(self.location.href); live.push(w); let cur = 0; const feed = () => { if (next >= order.length) { w.terminate(); return; } const k = order[next++], b = p.jobs[k].bytes; cur = b.length; p.jobs[k].bytes = null; w.postMessage({ t: 'part', k, bytes: b, dev: Math.max(1e-6, p.size * .0008) }, [b.buffer]); };
      w.onerror = e => no(new Error(e.message || 'memory')); w.onmessage = ({ data: m }) => { if (m.t === 'error') return no(new Error(m.msg)); if (m.t === 'part') { done[m.k] = m.out; sum += cur; post({ t: 'progress', p: .08 + .82 * sum / total, stage }); if (!--left) ok(); } feed(); }; w.postMessage({ t: 'part', mod });
    } });
  } finally { live.forEach(w => w.terminate()); }
  const own = new Map([...p.parts].map(([pd, js]) => [pd, js.flatMap(k => done[k])])), meshes = [], mul = (A, B) => { const C = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) C.push(A[r * 4] * B[c] + A[r * 4 + 1] * B[4 + c] + A[r * 4 + 2] * B[8 + c] + (c === 3 ? A[r * 4 + 3] : 0)); return C; };
  const node = (t, M) => { M = mul(M, t.T); return { name: t.name, meshes: t.pd ? own.get(t.pd).map(m => meshes.push({ ...m, M }) - 1) : [], children: t.c.map(c => node(c, M)) }; }, I12 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; const kids = p.tree.map(t => node(t, I12));
  return { root: { name: '', meshes: [], children: kids }, meshes, unit: p.unit };
}
const props = (id, name) => { const b = info.get(id); return [{ sys: true, name: 'Identificação', rows: [['Classe', { k: b ? 'Peça STEP' : 'Conjunto STEP' }], ['Nome', name || '']] }, ...(b ? [{ sys: true, name: 'Dimensões gerais', rows: ['X', 'Y', 'Z'].map((a, j) => [`Em ${a}`, { m: b[1][j] - b[0][j] }]) }] : []), ...(feito.has(id) ? [{ sys: true, raw: true, name: 'Propriedades', rows: [['Material', feito.get(id)]] }] : [])]; };
self.onmessage = async ({ data: d }) => {
  try {
    if (d.t === 'part') await part(d);
    else if (d.t === 'load') { setEco(d.eco);
      const cores = Math.max(1, d.cores || 1), big = d.bytes.length > 5e6, stage = big ? 'lendo o STEP, pode levar mais de um minuto' : 'lendo o STEP'; post({ t: 'progress', p: .04, stage }); let r = null, f = null;
      if (!d.whole || !big) try { f = parse(d.bytes); mats = new Map([...materiaisStep(f)].map(([n, m]) => [junto(n), text(m).replace(/\s+/g, ' ')])); } catch { f = null; }
      if (!d.whole) try { const p = plan(d.bytes, cores, f || undefined); if (p && (p.inst > p.jobs.length || p.jobs.length > 1)) r = await parallel(p, d.wasm, cores, stage); } catch (e) { console.warn('STEP por partes:', e); }
      if (r) { post({ t: 'progress', p: .92, stage: 'montando a geometria' }); build(r, r.unit); return; }
      const lib = await occt({ locateFile: () => d.wasm + 'occt-import-js.wasm' });
      post({ t: 'progress', p: .15, stage }); r = lib.ReadStepFile(d.bytes, { linearUnit: 'meter', linearDeflectionType: 'bounding_box_ratio', linearDeflection: .001, angularDeflection: .4 });
      if (!r.success) throw new Error('o conteúdo não é de um arquivo {0} válido.\u0001STEP');
      post({ t: 'progress', p: .9, stage: 'montando a geometria' }); build(r, 1);
    } else if (d.t === 'props') post({ t: 'props', req: d.req, data: props(d.id, d.name) });
    else if (d.t === 'find') { post({ t: 'props', req: d.req, data: Object.fromEntries(d.ids.map(i => [i, acharEm(d.q, props(i, d.names[i]))]).filter(x => x[1].length)) }); }
    else if (d.t === 'table') post({ t: 'props', req: d.req, data: Object.fromEntries(d.ids.map(i => [i, props(i, d.names[i])])) });
  } catch (e) { post({ t: 'error', req: d.req, msg: String((e && e.message) || e) }); }
};
