// Prepara as malhas (as mesmas do STEP) para gravar em DWG: milímetros, uma malha por peça e cor; peças repetidas viram blocos
import init, { write_dwg } from '../dwg/cadwasm.js';
import { group, bodiesOf, need, Repeats } from './pecas.js';
/** O DWG é montado inteiro na memória. teto: triângulos por arquivo; ao passar dele, grava o que tem e parte(out) abre o arquivo seguinte */
export async function writeDwg(models, wasm, onProgress = () => {}, { teto = Infinity, parte = null } = {}) {
  await init({ module_or_path: wasm + 'cadwasm.wasm' });
  let items = [], ins = [], feitas = 0; const groups = models.map(group), R = await Repeats.scan(models, p => onProgress(.1 * p)), total = groups.reduce((s, by) => s + by.size, 0); let pos = new Float64Array(3e5), idx = new Uint32Array(3e5), np = 0, ni = 0, done = 0, blocks = 0;
  const grow = (a, n) => { if (n <= a.length) return a; const b = new a.constructor(Math.max(n, Math.ceil(a.length * 1.6))); b.set(a); return b; };
  const put = (b, c, x) => { // solda vértices a 0,02 mm
    const v0 = np / 3, i0 = ni, weld = new Map(), at = new Uint32Array(b.P.length / 3); pos = grow(pos, np + b.P.length); idx = grow(idx, ni + b.I.length);
    for (let i = 0; i < at.length; i++) { const p = [b.P[i * 3] - c[0], b.P[i * 3 + 1] - c[1], b.P[i * 3 + 2] - c[2]], h = p.map(a => Math.round(a * 50)).join(); let q = weld.get(h); if (q === undefined) { q = np / 3 - v0; pos.set(p, np); np += 3; weld.set(h, q); } at[i] = q; }
    for (let i = 0; i < b.I.length; i += 3) { const x = at[b.I[i]], y = at[b.I[i + 1]], z = at[b.I[i + 2]]; if (x !== y && y !== z && x !== z) { idx[ni++] = x; idx[ni++] = y; idx[ni++] = z; } }
    if (ni > i0) items.push({ ...x, c: b.col, v: [v0, np / 3 - v0], i: [i0, ni - i0] }); return ni > i0;
  };
  const fecha = () => { let out; try { out = write_dwg(JSON.stringify({ items, ins }), pos.subarray(0, np), idx.subarray(0, ni)); } catch (e) { if (/unreachable|memory|alloc|bounds/i.test(String(e))) throw new Error('o modelo é grande demais para um DWG só. Exporte em partes: isole um trecho e marque "Somente o que está visível".'); throw e; } feitas += items.length + ins.length; return out; };
  for (const [mi, m] of models.entries()) for (const [e, parts] of groups[mi]) {
    if (parte && ni / 3 > teto) { await parte(fecha()); items = []; ins = []; np = ni = blocks = 0; R.known = new Map(); R.size = 0; }
    await need(parts); const n = m.names[e] || '', l = m.layers[e] || m.name.replace(/\.\w+$/, ''), bodies = bodiesOf(m, parts), again = R.maybe(mi, e); let hit = again ? R.find(bodies) : null;
    if (again && !hit) { const b = ++blocks, c = [0, 1, 2].map(j => Math.round(bodies[0].P[j])), k = R.add(bodies, { b, c }); if (bodies.map(x => put(x, c, { b, n: '', l: '0' })).some(Boolean)) hit = [k || { b, c }, [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]]; }
    else if (!again) for (const b of bodies) put(b, [0, 0, 0], { n, l });
    if (hit) { const [k, D] = hit, t = [0, 1, 2].map(r => D[r * 3] * k.c[0] + D[r * 3 + 1] * k.c[1] + D[r * 3 + 2] * k.c[2] + D[9 + r]); ins.push({ b: k.b, n, l, c: bodies[0].col, m: [...D.slice(0, 9), ...t] }); }
    if (++done % 500 === 0) onProgress(.1 + .6 * done / total);
  }
  const out = fecha(); onProgress(1); return { out, rep: { parts: feitas } };
}
