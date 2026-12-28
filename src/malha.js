// Blocos de malha enviados à tela, com índice espacial (BVH) já pronto
import { BufferGeometry, BufferAttribute } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

export const MAX_VERTS = 900000;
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
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setIndex(new BufferAttribute(idx, 1));
  const s = MeshBVH.serialize(new MeshBVH(g, { indirect: true }), { cloneBuffers: false });
  const bvh = { version: s.version, roots: s.roots, index: null, indirectBuffer: s.indirectBuffer };
  const t = new Set([pos.buffer, nrm.buffer, col.buffer, idx.buffer, ...s.roots]);
  if (s.indirectBuffer) t.add(s.indirectBuffer.buffer);
  post({ t: 'chunk', transp: c.transp, pos, nrm, col, idx, items: Uint32Array.from(c.items), bvh }, [...t]);
}

