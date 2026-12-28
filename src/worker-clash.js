// Detecção de interferências: sobreposição (com tolerância), folga mínima e peças inteiramente dentro de outras
import { BufferGeometry, BufferAttribute, Line3, Matrix4, Ray, Vector3, DoubleSide } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const I = new Matrix4(), MAXR = 20000;
let M = [];
// Peça em coordenadas da cena, criada só quando precisa
function body(m, id) {
  const k = M[m]; let g = k.cache.get(id); if (g) { k.cache.delete(id); k.cache.set(id, g); return g; }
  const parts = k.items.get(id); let n = 0; for (const p of parts) n += p[2]; const pos = new Float32Array(n * 3), e = k.mat; let w = 0;
  for (const [c, s, l] of parts) { const P = k.chunks[c].pos, X = k.chunks[c].idx; for (let i = s; i < s + l; i++) { const q = X[i] * 3, x = P[q], y = P[q + 1], z = P[q + 2]; pos[w++] = e[0] * x + e[4] * y + e[8] * z + e[12]; pos[w++] = e[1] * x + e[5] * y + e[9] * z + e[13]; pos[w++] = e[2] * x + e[6] * y + e[10] * z + e[14]; } }
  const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(pos, 3)); g = { bvh: new MeshBVH(geo, { maxLeafTris: 6 }), geo, n };
  k.cache.set(id, g); k.size += n; while (k.size > 3e7 && k.cache.size > 2) { const [o, b] = k.cache.entries().next().value; k.cache.delete(o); k.size -= b.n; } return g;
}
function boxes(m, ids) {
  const k = M[m], e = k.mat, out = [];
  for (const id of ids) { const parts = k.items.get(id); if (!parts) continue; const b = [1 / 0, 1 / 0, 1 / 0, -1 / 0, -1 / 0, -1 / 0]; for (const [c, s, l] of parts) { const P = k.chunks[c].pos, X = k.chunks[c].idx; for (let i = s; i < s + l; i++) { const q = X[i] * 3, x = P[q], y = P[q + 1], z = P[q + 2]; for (let j = 0; j < 3; j++) { const v = e[j] * x + e[4 + j] * y + e[8 + j] * z + e[12 + j]; if (v < b[j]) b[j] = v; if (v > b[j + 3]) b[j + 3] = v; } } } out.push({ m, id, b }); }
  return out;
}
const n = new Vector3(), u = new Vector3(), w = new Vector3();
// Quanto o triângulo atravessa o plano do outro: o menor dos dois lados
function pierce(plane, t) {
  u.subVectors(plane.b, plane.a); w.subVectors(plane.c, plane.a); n.crossVectors(u, w); const l = n.length(); if (l < 1e-12) return 0; const d = n.dot(plane.a);
  let p = 0, q = 0; for (const v of [t.a, t.b, t.c]) { const s = (n.dot(v) - d) / l; if (s > p) p = s; if (-s > q) q = -s; } return Math.min(p, q);
}
const line = new Line3(), DIRS = [new Vector3(.5773, .5774, .5775), new Vector3(-.31, .62, .72), new Vector3(.21, -.44, .87)].map(d => d.normalize());
function hard(A, B, tol, ov) {
  let best = 0, hits = 0; const p = new Vector3(), lim = Math.min(ov[0], ov[1], ov[2]);
  A.bvh.bvhcast(B.bvh, I, { intersectsTriangles(a, b) {
    const d = Math.min(pierce(b, a), pierce(a, b)); if (d <= tol || d <= best) return false;
    if (a.intersectsTriangle(b, line, true)) { best = d; line.getCenter(p); if (++hits > 400) return true; } return best >= lim;
  } });
  return best > tol ? { d: -Math.min(best, lim), p: p.toArray() } : null;
}
const at = (g, i) => new Vector3().fromBufferAttribute(g.geo.attributes.position, i);
function inside(A, B, a, b) { // A toda dentro de B
  for (let j = 0; j < 3; j++) if (a[j] < b[j] - 1e-6 || a[j + 3] > b[j + 3] + 1e-6) return null; const p = at(A, 0).add(at(A, 1)).add(at(A, 2)).multiplyScalar(1 / 3); let odd = 0;
  for (const d of DIRS) { const h = B.bvh.raycast(new Ray(p, d), DoubleSide).map(x => x.distance).sort((x, y) => x - y).filter((x, i, l) => !i || x - l[i - 1] > 1e-5); if (h.length % 2) odd++; }
  return odd >= 2 ? { d: -Math.min(a[3] - a[0], a[4] - a[1], a[5] - a[2]), p: p.toArray(), in: true } : null;
}
function near(A, B, gap) { // menor distância entre as duas
  const [s, t] = A.n <= B.n ? [A, B] : [B, A], r = t.bvh.closestPointToGeometry(s.geo, I, {}, {}, 0, gap); if (!r || r.distance >= gap) return null; return { d: r.distance, p: r.point.toArray() };
}
self.onmessage = ({ data: d }) => {
  try {
    M = d.models.map(m => { const items = new Map(); m.chunks.forEach((c, ci) => { for (let i = 0; i < c.items.length; i += 3) { const p = [ci, c.items[i + 1], c.items[i + 2]], a = items.get(c.items[i]); a ? a.push(p) : items.set(c.items[i], [p]); } }); return { ...m, items, cache: new Map(), size: 0 }; });
    const gap = d.kind === 'folga' ? d.tol : 0, all = d.sets.map(s => s.flatMap(([m, ids]) => boxes(m, ids))), inB = new Set(all[1].map(x => x.m + ':' + x.id)), inA = new Set(all[0].map(x => x.m + ':' + x.id)), L = [];
    all[0].forEach(x => L.push([x, 1 | (inB.has(x.m + ':' + x.id) ? 2 : 0)])); all[1].forEach(x => { if (!inA.has(x.m + ':' + x.id)) L.push([x, 2]); });
    // Varredura no eixo mais espalhado
    const ext = [0, 1, 2].map(j => { let s = 0, q = 0; for (const [x] of L) { const c = x.b[j] + x.b[j + 3]; s += c; q += c * c; } return q / L.length - (s / L.length) ** 2; }), ax = ext.indexOf(Math.max(...ext)); L.sort((p, q) => p[0].b[ax] - q[0].b[ax]);
    const out = []; let live = [], tested = 0, last = 0;
    for (let i = 0; i < L.length && out.length < MAXR; i++) {
      const [x, fx] = L[i], a = x.b, keep = [];
      for (const q of live) {
        const [y, fy] = q, b = y.b; if (b[ax + 3] + gap < a[ax]) continue; keep.push(q); if (!((fx & 1 && fy & 2) || (fx & 2 && fy & 1)) || (d.other && x.m === y.m)) continue;
        const ov = [0, 1, 2].map(j => Math.min(a[j + 3], b[j + 3]) - Math.max(a[j], b[j])); if (ov.some(o => (gap ? o < -gap : o <= d.tol))) continue;
        tested++; const A = body(x.m, x.id), B = body(y.m, y.id); let r;
        if (gap) { r = near(A, B, gap); } else r = hard(A, B, d.tol, ov) || inside(A, B, a, b) || inside(B, A, b, a);
        if (r) { const sw = !(fx & 1 && fy & 2); out.push(sw ? { ...r, a: [y.m, y.id], b: [x.m, x.id] } : { ...r, a: [x.m, x.id], b: [y.m, y.id] }); }
        const t = performance.now(); if (t - last > 150) { last = t; self.postMessage({ t: 'progress', p: i / L.length, n: out.length }); }
      }
      keep.push(L[i]); live = keep;
    }
    self.postMessage({ t: 'done', out, tested, full: out.length >= MAXR });
  } catch (e) { self.postMessage({ t: 'error', msg: String((e && e.message) || e) }); }
};
