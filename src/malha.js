// Blocos de malha enviados à tela, com índice espacial (BVH) já pronto
import { BufferGeometry, BufferAttribute } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

export let MAX_VERTS = 450000;
// No modo econômico os blocos são menores, para carregar e descarregar aos poucos
export const setEco = on => { MAX_VERTS = on || 450000; };
class Grow {
  constructor(T, n) { this.T = T; this.a = new T(n); this.n = 0; }
  need(k) {
    if (this.n + k <= this.a.length) return;
    const b = new this.T(Math.max(this.a.length * 2, this.n + k));
    b.set(this.a.subarray(0, this.n)); this.a = b;
  }
  done() { return this.a.slice(0, this.n); }
}
export const toLin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const newChunk = transp => ({
  transp, pos: new Grow(Float32Array, 65536), nrm: new Grow(Int8Array, 87384),
  col: new Grow(Uint8Array, 87384), idx: new Grow(Uint32Array, 65536), items: [],
});

export function finish(c, post) {
  const pos = c.pos.done(), nrm = c.nrm.done(), col = c.col.done(), idx = c.idx.done();
  // Caixa e área de cada peça do bloco, para não precisar reler a malha
  const info = new Float32Array(c.items.length / 3 * 7);
  for (let i = 0, w = 0; i < c.items.length; i += 3, w += 7) {
      const b = [1 / 0, 1 / 0, 1 / 0, -1 / 0, -1 / 0, -1 / 0]; let area = 0; for (let t = c.items[i + 1], e = t + c.items[i + 2]; t < e; t += 3) {
        const p = idx[t] * 3, q = idx[t + 1] * 3, r = idx[t + 2] * 3; for (const k of [p, q, r]) for (let j = 0; j < 3; j++) { const x = pos[k + j]; if (x < b[j]) b[j] = x; if (x > b[j + 3]) b[j + 3] = x; }
        const ux = pos[q] - pos[p], uy = pos[q + 1] - pos[p + 1], uz = pos[q + 2] - pos[p + 2], vx = pos[r] - pos[p], vy = pos[r + 1] - pos[p + 1], vz = pos[r + 2] - pos[p + 2]; area += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
      } info.set(b, w); info[w + 6] = area;
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setIndex(new BufferAttribute(idx, 1));
  const s = MeshBVH.serialize(new MeshBVH(g, { indirect: true }), { cloneBuffers: false });
  const bvh = { version: s.version, roots: s.roots, index: null, indirectBuffer: s.indirectBuffer };
  const t = new Set([pos.buffer, nrm.buffer, col.buffer, idx.buffer, ...s.roots]);
  if (s.indirectBuffer) t.add(s.indirectBuffer.buffer);
  post({ t: 'chunk', transp: c.transp, pos, nrm, col, idx, items: Uint32Array.from(c.items), info, bvh }, [...t]);
}

