import { merge } from './juntar.js';
import { writeIfcMeshes } from './ifc-malhas.js';
import { writeStep } from './step.js';
import { writeDwg } from './dwg.js';
import { writeNwc, Equipe, MAX } from './nwc-gravar.js';
import { copiaNwd } from './nwd-copia.js';
import { Bad } from './nwc.js';
import { unzlibSync } from 'fflate';
import { paleta } from './nuvem-cores.js';
const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16) / 255), srgb = x => (x <= .0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - .055);
// O que o gravador de NWD e NWC precisa: uma pasta por modelo com a mesma árvore, os trechos de geometria na ordem do disco e a ficha de cada item
function nwFonte(list, nwd) {
  let total = 0; const trechos = [], kids = list.map((l, m) => {
    const com = new Set(), { R, t } = l.T, O = l.origin;
    l.chunks.forEach((c, q) => { const I = []; for (let i = 0; i < c.items.length; i += 3) if (!l.skip.has(c.items[i])) { I.push(c.items[i], c.items[i + 1], c.items[i + 2]); com.add(c.items[i]); } c.items = null; if (!I.length) return;
      trechos.push({ m, async peca() { const msg = { t: 'geo', items: Float64Array.from(I), R, tr: t, O, lim: nwd ? MAX : 18000, nwd, unica: !!l.color }; if (c.url) return [{ ...msg, url: c.url, map: c.map }, []]; const g = await ask({ t: 'geo', id: l.id, i: c.at ?? q }); if (!g) throw new Error('memory'); return [{ ...msg, dados: g }, [...new Set([g.pos.buffer, g.idx.buffer, g.col.buffer])]]; } }); });
    // Nuvens: pontos da mesma cor e da mesma região vão juntos, porque no Navisworks a cor é de cada conjunto
    const nuv = new Map(); for (const b of l.nuvens || []) { if (l.skip.has(b.id)) continue; nuv.has(b.id) ? nuv.get(b.id).push(b) : nuv.set(b.id, [b]); }
    const pts = id => { const B = nuv.get(id); return B && function* () { const cor = l.color ? null : paleta(B, 64), LIM = 1400, bal = new Map(); for (const b of B) { const D = b.D; for (let i = 0, k = 0; i < b.n; i++, k += 4) { const c = cor ? cor.de(b.cor[k], b.cor[k + 1], b.cor[k + 2]) : 0; let a = bal.get(c); if (!a) bal.set(c, (a = { p: new Float64Array(LIM * 3), n: 0 })); let x = b.min[0] + b.pos[k] / 65535 * b.tam[0], y = b.min[1] + b.pos[k + 1] / 65535 * b.tam[1], z = b.min[2] + b.pos[k + 2] / 65535 * b.tam[2]; if (D) [x, y, z] = [D[0] * x + D[4] * y + D[8] * z + D[12], D[1] * x + D[5] * y + D[9] * z + D[13], D[2] * x + D[6] * y + D[10] * z + D[14]]; x += O[0]; y += O[1]; z += O[2]; for (let r = 0; r < 3; r++) a.p[a.n * 3 + r] = R[r * 3] * x + R[r * 3 + 1] * y + R[r * 3 + 2] * z + t[r]; if (++a.n === LIM) { yield { pos: a.p, color: l.color ? [...hex(l.color), 1] : cor.lista[c] }; a.p = new Float64Array(LIM * 3); a.n = 0; } } b.pos = b.cor = null; } for (const [c, a] of bal) if (a.n) yield { pos: a.p.subarray(0, a.n * 3), color: l.color ? [...hex(l.color), 1] : cor.lista[c] }; }; };
    // A árvore chega achatada: [número, quantos filhos] na ordem em que aparece. Ramos sem geometria ficam de fora
    const A = l.arv, nos = []; let p = 0; const sobe = () => { const q = p / 2, id = A[p], n = A[p + 1]; p += 2; const no = { m, id, q, kids: [], tem: com.has(id), pts: pts(id) }; for (let i = 0; i < n; i++) { const k = sobe(); if (k) no.kids.push(k); } return no.kids.length || no.tem || no.pts ? no : null; }, top = sobe() || { kids: [] };
    const arruma = no => { const q = no.q; no.q = nos.push(q) - 1; if (no.tem || no.pts) total++; no.kids.forEach(arruma); }, fora = top.tem || top.pts ? [top] : top.kids; fora.forEach(arruma);
    // Ocultos: marca o ramo mais alto que está todo oculto
    if (l.ocultas) { const todo = no => { let v = (no.tem || no.pts) && !l.ocultas.has(no.id) ? 1 : 0; for (const k of no.kids) v += todo(k); return (no.v = v); }, marca = no => { if (!no.v) no.h = 1; else no.kids.forEach(marca); }; fora.forEach(todo); fora.forEach(marca); }
    // As propriedades vêm em lotes, na ordem da gravação, e o lote seguinte é pedido enquanto este é gravado. Modelos do Navisworks respondem direto do processo deles, cada grupo uma vez só
    const S = 1500, pede = o => { const ids = nos.slice(o, o + S).map(q => A[q * 2]); if (!ids.length) return null; const r = l.porta ? direto(l, ids, !o) : ask({ t: 'fichas', id: l.id, ids }).then(x => x && x.map(g => g.map(s => ({ u: -1, n: s.n, rows: s.rows.flat() })))); r.catch(() => {}); return r; };
    let de = 0, lote = null, prox = null; l.ficha = q => { if (lote && q < de + lote.length) return um(q); const r = prox || pede(q); return r.then(x => { if (!x) throw new Error('memory'); de = q; lote = x; prox = pede(q + S); return um(q); }); };
    const um = q => { const n = nos[q], ab = lote[q - de]; lote[q - de] = null; return { nome: l.nomes[n] || l.name, tipo: l.tipos[l.tipo[n]], abas: ab }; };
    return { ficha: { nome: l.name, tipo: 'File', cls: 'LcOaPartition', abas: [] }, kids: fora, pontos: nuv.size > 0 };
  }).filter(k => k.kids.length), cor = new Map();
  const cores = (m, k) => { const l = list[m]; if (l.color) return [...hex(l.color), 1]; const a = k >>> 24; return [srgb((k & 255) / 255), srgb((k >> 8 & 255) / 255), srgb((k >> 16 & 255) / 255), a > 250 ? 1 : a / 255]; };
  return { kids, total, trechos, cores, fichas: (m, q) => list[m].ficha(q), temPts: kids.some(k => k.pontos) };
}
const native = async b => (b.length < 20000 ? unzlibSync(b) : new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()));
let nq = 0; const direto = (l, ids, novo) => new Promise((ok, no) => { const k = ++nq; (l.esp ||= new Map()).set(k, [ok, no]); l.porta.onmessage = ({ data: d }) => { const e = l.esp.get(d.k); l.esp.delete(d.k); if (d.erro) { e[1](new Error(d.erro)); return; } const T = new Map(d.novas.map(x => [x[0], x])); // edições feitas aqui entram por cima
    e[0](d.ids.map((id, i) => { let ab = d.abas[i].map(u => { const x = T.get(u); return { u, n: x?.[1], rows: x?.[2] }; }); const ed = l.edicoes?.get(id); if (ed) { ab = d.cheias[id].map(x => ({ u: -1, n: x[0], rows: x[1].slice() })); for (const [g, n, val] of ed) { let a = ab.find(x => x.n === g); if (!a) ab.push((a = { u: -1, n: g, rows: [] })); let w = 0; while (w < a.rows.length && a.rows[w] !== n) w += 2; if (val === '') a.rows.splice(w, 2); else { a.rows[w] = n; a.rows[w + 1] = val; } } ab = ab.filter(x => x.rows.length); } return ab; })); };
  l.porta.postMessage({ k, ids, novo, yn: l.yn, cheias: l.edicoes ? ids.filter(i => l.edicoes.has(i)) : [] }); });
// Cada pedaço só é produzido depois que o anterior foi gravado no disco: a memória não acumula o arquivo inteiro
const waits = new Map(); let seq = 0; const ask = (msg, t = []) => new Promise(ok => { waits.set(++seq, ok); self.postMessage({ ...msg, k: seq }, t); }), emit = c => ask({ t: 'chunk', c }, [c.buffer]);
const same = { R: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] };
self.onmessage = async ({ data: d }) => {
  if (d.t === 'reply') { const f = waits.get(d.k); waits.delete(d.k); f?.(d.data); return; }
  try {
    for (const l of d.list) l.chunks?.forEach((c, i) => { if (!c.idx) c.load = () => ask({ t: 'geo', id: l.id, i: c.at ?? i }); });
    const onProgress = p => self.postMessage({ t: 'progress', p });
    if (d.fmt === 'nwc' || d.fmt === 'nwd') {
      const pool = new Equipe(d.cpus || 2, () => new Worker('worker-nwpeca.js')), cru = d.list.length === 1 && d.list[0].cru; let junto = [], nj = 0; const solta = async () => { if (!nj) return; const o = new Uint8Array(nj); let k = 0; for (const c of junto) { o.set(c, k); k += c.length; } junto = []; nj = 0; await emit(o); }, grava = async g => { for await (const c of g) { junto.push(c); nj += c.length; if (nj > 4e6) await solta(); } await solta(); };
      if (cru) { let r = null, motivo = ''; try { r = await copiaNwd(cru, pool, native, onProgress); } catch (e) { if (!(e instanceof Bad) && !(e instanceof RangeError)) { pool.fim(); throw e; } motivo = e.message; self.postMessage({ t: 'nota', x: { semCopia: motivo } }); } d.list[0].cru = cru.bytes = null; if (r) { try { await grava(r.partes); } finally { pool.fim(); } self.postMessage({ t: 'done', rep: { perdidos: r.perdidos, nota: r.nota } }); return; } }
      const F = nwFonte(d.list, d.fmt === 'nwd'), { kids, total } = F, n = d.fileName.replace(/\.nw[cd]$/i, ''), root = kids.length === 1 ? kids[0] : { ficha: { nome: n, tipo: 'File', cls: 'LcOaPartition', abas: [] }, kids };
      if (!total) throw new Error('o arquivo não tem geometria 3D para mostrar.'); const conta = {}; root.temPts = F.temPts;
      try { await grava(writeNwc(root, root.ficha.nome.replace(/[\\/]/g, '_'), onProgress, d.fmt === 'nwd', { ...F, pool, conta })); } finally { pool.fim(); } self.postMessage({ t: 'done', rep: { conta } }); return;
    }
    if (d.fmt === 'step') { const rep = await writeStep(d.list, { fileName: d.fileName, emit, shift: d.shift, onProgress }); self.postMessage({ t: 'done', rep }); return; }
    if (d.fmt === 'dwg') { const poe = async c => { for (let o = 0; o < c.length; o += 1 << 25) await emit(c.slice(o, o + (1 << 25))); }, { out, rep } = await writeDwg(d.list, d.wasm, onProgress, d.teto ? { teto: d.teto, parte: async c => { await poe(c); await ask({ t: 'outro' }); } } : {}); await poe(out); self.postMessage({ t: 'done', rep }); return; }
    const setsOf = (m, ids) => (m.sets ? ask({ t: 'sets', id: m.id, ids }) : {});
    if (d.list.every(l => l.chunks)) { const rep = await writeIfcMeshes(d.list, { fam: d.fam, fileName: d.fileName, emit, setsOf, onProgress }); self.postMessage({ t: 'done', rep }); return; }
    // Junto com arquivos IFC: as malhas viram um IFC em memória e entram na junção
    for (const l of d.list) if (l.chunks) {
      const parts = []; await writeIfcMeshes([{ ...l, T: same }], { fam: d.fam, fileName: l.name, emit: async b => { parts.push(b); }, setsOf, empty: true }); l.chunks = null;
      l.bytes = new Uint8Array(parts.reduce((s, c) => s + c.length, 0)); let o = 0; for (const c of parts) { l.bytes.set(c, o); o += c.length; }
    }
    const { chunks, rep } = merge(d.list, { fileName: d.fileName, onProgress });
    for (let i = 0; i < chunks.length; i++) { const c = new Uint8Array(await chunks[i].arrayBuffer()); chunks[i] = null; await emit(c); }
    self.postMessage({ t: 'done', rep });
  } catch (e) { self.postMessage({ t: 'error', msg: String((e && e.message) || e) }); }
};
