import { merge } from './juntar.js';
import { writeIfcMeshes } from './ifc-malhas.js';
import { writeStep } from './step.js';
import { writeDwg } from './dwg.js';
import { writeNwc } from './nwc-gravar.js';
const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16) / 255), srgb = x => (x <= .0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - .055);
// Uma pasta por modelo, com a mesma árvore e as propriedades de cada peça
function nwcRoot(list) {
  const kids = list.map(l => {
    const by = new Map(), { R, t } = l.T, O = l.origin; for (const c of l.chunks) for (let i = 0; i < c.items.length; i += 3) { if (l.skip.has(c.items[i])) continue; const p = [c, c.items[i + 1], c.items[i + 2]], a = by.get(c.items[i]); a ? a.push(p) : by.set(c.items[i], [p]); }
    const mesh = id => { const cols = new Map(); for (const [c, s, n] of by.get(id) || []) for (let i = s; i < s + n; i += 3) { const k = c.idx[i] * 4, key = l.color || [0, 1, 2].map(j => c.col[k + j]).join() + ',' + c.col[k + 3]; let a = cols.get(key); if (!a) cols.set(key, (a = [])); a.push(c, i); }
      return [...cols].map(([key, a]) => { const pos = new Float64Array(a.length / 2 * 9); let w = 0; for (let h = 0; h < a.length; h += 2) for (let j = 0; j < 3; j++) { const c = a[h], k = c.idx[a[h + 1] + j] * 3, x = c.pos[k] + O[0], y = c.pos[k + 1] + O[1], z = c.pos[k + 2] + O[2]; for (let r = 0; r < 3; r++) pos[w++] = R[r * 3] * x + R[r * 3 + 1] * y + R[r * 3 + 2] * z + t[r]; } const q = key.split(',').map(Number); return { pos, color: l.color ? [...hex(l.color), 1] : [srgb(q[0] / 255), srgb(q[1] / 255), srgb(q[2] / 255), q[3] > 250 ? 1 : q[3] / 255] }; }); };
    const node = n => { const kids = n.c.map(node).filter(Boolean), meshes = by.has(n.id) ? mesh(n.id) : []; if (!kids.length && !meshes.length) return null; const e = l.els[n.id] || ['', '', '', '']; return { name: l.names[n.id] || e[1] || e[0] || l.name, type: e[0], cls: e[0] || 'Item', kids, meshes, tabs: (l.tabs && l.tabs[n.id]) || [] }; };
    const top = node(l.tree) || { kids: [], meshes: [] }; return { name: l.name, type: 'File', cls: 'LcOaPartition', kids: top.meshes.length ? [top] : top.kids, meshes: [], tabs: [] };
  }).filter(k => k.kids.length);
  return kids;
}
// Cada pedaço só é produzido depois que o anterior foi gravado no disco: a memória não acumula o arquivo inteiro
const waits = new Map(); let seq = 0; const ask = (msg, t = []) => new Promise(ok => { waits.set(++seq, ok); self.postMessage({ ...msg, k: seq }, t); }), emit = c => ask({ t: 'chunk', c }, [c.buffer]);
const same = { R: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] };
self.onmessage = async ({ data: d }) => {
  if (d.t === 'reply') { const f = waits.get(d.k); waits.delete(d.k); f?.(d.data); return; }
  try {
    for (const l of d.list) l.chunks?.forEach((c, i) => { if (!c.idx) c.load = () => ask({ t: 'geo', id: l.id, i: c.at ?? i }); });
    const onProgress = p => self.postMessage({ t: 'progress', p });
    if (d.fmt === 'nwc' || d.fmt === 'nwd') {
      const kids = nwcRoot(d.list), n = d.fileName.replace(/\.nw[cd]$/i, ''), root = kids.length === 1 ? { ...kids[0] } : { name: n, type: 'File', cls: 'LcOaPartition', kids };
      for (const c of writeNwc(root, root.name.replace(/[\\/]/g, '_'), onProgress, d.fmt === 'nwd')) await emit(c.slice()); self.postMessage({ t: 'done', rep: {} }); return;
    }
    if (d.fmt === 'step') { const rep = await writeStep(d.list, { fileName: d.fileName, emit, shift: d.shift, onProgress }); self.postMessage({ t: 'done', rep }); return; }
    if (d.fmt === 'dwg') { const { chunks, rep } = await writeDwg(d.list, d.wasm, onProgress); for (const c of chunks) for (let o = 0; o < c.length; o += 1 << 25) await emit(c.slice(o, o + (1 << 25))); self.postMessage({ t: 'done', rep }); return; }
    const setsOf = (m, ids) => (m.sets ? ask({ t: 'sets', id: m.id, ids }) : {});
    if (d.list.every(l => l.chunks)) { const rep = await writeIfcMeshes(d.list, { fam: d.fam, fileName: d.fileName, emit, setsOf, onProgress }); self.postMessage({ t: 'done', rep }); return; }
    // Junto com arquivos IFC: as malhas viram um IFC em memória e entram na junção
    for (const l of d.list) if (l.chunks) {
      const parts = []; await writeIfcMeshes([{ ...l, T: same }], { fam: d.fam, fileName: l.name, emit: async b => { parts.push(b); }, setsOf, empty: true }); l.chunks = null;
      l.bytes = new Uint8Array(parts.reduce((s, c) => s + c.length, 0)); let o = 0; for (const c of parts) { l.bytes.set(c, o); o += c.length; }
    }
    const { chunks, rep } = merge(d.list, { fileName: d.fileName, onProgress });
    for (const c of chunks) await emit(c);
    self.postMessage({ t: 'done', rep });
  } catch (e) { self.postMessage({ t: 'error', msg: String((e && e.message) || e) }); }
};
