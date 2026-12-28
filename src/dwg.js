// Prepara as malhas (as mesmas do STEP) para gravar em DWG: milímetros, uma malha por peça e cor
import init, { write_dwg } from '../dwg/cadwasm.js';
const hex = x => Math.round(255 * (x <= .0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - .055)).toString(16).padStart(2, '0');
export async function writeDwg(models, wasm, onProgress = () => {}) {
  await init({ module_or_path: wasm + 'cadwasm.wasm' });
  const meta = [], total = models.reduce((s, m) => s + m.chunks.reduce((a, c) => a + c.idx.length, 0), 0), idx = new Uint32Array(total); let pos = new Float64Array(3e5), np = 0, ni = 0, last = 0;
  for (const m of models) {
    const by = new Map(), R = m.T.R, O = m.origin, S = m.T.t;
    for (const ch of m.chunks) for (let i = 0; i < ch.items.length; i += 3) { if (m.skip && m.skip.has(ch.items[i])) continue; const a = by.get(ch.items[i]), p = [ch, ch.items[i + 1], ch.items[i + 2]]; a ? a.push(p) : by.set(ch.items[i], [p]); }
    for (const [e, parts] of by) {
      const cols = new Map(); for (const p of parts) { const k = p[0].idx[p[1]] * 4, c = m.color || '#' + [0, 1, 2].map(b => hex(p[0].col[k + b] / 255)).join(''); cols.has(c) ? cols.get(c).push(p) : cols.set(c, [p]); }
      for (const [c, list] of cols) {
        const v0 = np / 3, i0 = ni, weld = new Map();
        for (const [ch, s, n] of list) {
          const at = new Map();
          for (let i = s; i < s + n; i += 3) {
            const t = [0, 1, 2].map(j => {
              const k = ch.idx[i + j]; let q = at.get(k); if (q !== undefined) return q;
              const x = ch.pos[k * 3] + O[0], y = ch.pos[k * 3 + 1] + O[1], z = ch.pos[k * 3 + 2] + O[2];
              const w = [0, 3, 6].map((r, j) => (R[r] * x + R[r + 1] * y + R[r + 2] * z + S[j]) * 1000), h = w.map(a => Math.round(a * 50)).join();
              q = weld.get(h); if (q === undefined) { if (np + 3 > pos.length) { const b = new Float64Array(pos.length * 2); b.set(pos); pos = b; } q = np / 3 - v0; pos.set(w, np); np += 3; weld.set(h, q); } at.set(k, q); return q;
            });
            if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) { idx.set(t, ni); ni += 3; }
          }
        }
        if (ni > i0) meta.push({ n: m.names[e] || '', l: m.layers[e] || m.name.replace(/\.\w+$/, ''), c, v: [v0, np / 3 - v0], i: [i0, ni - i0] });
      }
      if (ni - last > 60000) { last = ni; onProgress(.7 * ni / total); }
    }
  }
  const out = write_dwg(JSON.stringify(meta), pos.subarray(0, np), idx.subarray(0, ni)); onProgress(1); return { chunks: [out], rep: { parts: meta.length } };
}
