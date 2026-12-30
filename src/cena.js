// Monta a cena a partir de faces soltas (SolidWorks e AVEVA): transforma, pinta e divide em blocos
import { MAX_VERTS, toLin, newChunk, finish } from './malha.js';

const post = (m, t) => self.postMessage(m, t || []);
export const novaCena = () => ({ abertos: [], origem: null, tris: 0 }), fecha = cena => { for (const c of cena.abertos) if (c?.pos.n) finish(c, post); };
/** Transforma e grava um corpo; M leva do espaço da peça para o da montagem (vetor linha, translação em metros) */
export function corpo(cena, id, faces, M) {
  const det = M ? M[0] * (M[5] * M[10] - M[6] * M[9]) - M[1] * (M[4] * M[10] - M[6] * M[8]) + M[2] * (M[4] * M[9] - M[5] * M[8]) : 1, b = [[1 / 0, 1 / 0, 1 / 0], [-1 / 0, -1 / 0, -1 / 0]], e = M && M[15] && M[15] !== 1 ? M[15] : 1; let tri = 0;
  for (const f of faces) {
    if (!f.idx.length) continue; const tr = f.alfa < .995, nv = f.pos.length / 3; let c = cena.abertos[+tr] ||= newChunk(tr); if (c.pos.n && c.pos.n / 3 + nv > MAX_VERTS) { finish(c, post); c = cena.abertos[+tr] = newChunk(tr); }
    c.pos.need(nv * 3); c.nrm.need(nv * 4); c.col.need(nv * 4); c.idx.need(f.idx.length); const P = c.pos.a, N = c.nrm.a, C = c.col.a, I = c.idx.a, v0 = c.pos.n / 3, [r, g, z] = f.cor.map(x => toLin(x / 255) * 255), a = Math.max(.08, f.alfa) * 255; let p = c.pos.n, n = c.nrm.n;
    const nrm = f.nrm || normais(f.pos, f.idx);
    for (let k = 0; k < f.pos.length; k += 3) {
      let x = f.pos[k] / 1000, y = f.pos[k + 1] / 1000, w = f.pos[k + 2] / 1000, nx = nrm[k], ny = nrm[k + 1], nz = nrm[k + 2];
      if (M) { [x, y, w] = [x * M[0] + y * M[4] + w * M[8], x * M[1] + y * M[5] + w * M[9], x * M[2] + y * M[6] + w * M[10]]; x = x * e + M[12]; y = y * e + M[13]; w = w * e + M[14]; [nx, ny, nz] = [nx * M[0] + ny * M[4] + nz * M[8], nx * M[1] + ny * M[5] + nz * M[9], nx * M[2] + ny * M[6] + nz * M[10]]; }
      const o = cena.origem ||= [x, y, w].map(Math.round), l = 127 / (Math.hypot(nx, ny, nz) || 1); P[p++] = x - o[0]; P[p++] = y - o[1]; P[p++] = w - o[2];
      if (x < b[0][0]) b[0][0] = x; if (x > b[1][0]) b[1][0] = x; if (y < b[0][1]) b[0][1] = y; if (y > b[1][1]) b[1][1] = y; if (w < b[0][2]) b[0][2] = w; if (w > b[1][2]) b[1][2] = w;
      C[n] = r; N[n++] = nx * l; C[n] = g; N[n++] = ny * l; C[n] = z; N[n++] = nz * l; C[n] = a; N[n++] = 0;
    }
    let q = c.idx.n; const L = c.items.length, junto = L && c.items[L - 3] === id && c.items[L - 2] + c.items[L - 1] === q; if (junto) c.items[L - 1] += f.idx.length; else c.items.push(id, q, f.idx.length);
    for (let k = 0; k < f.idx.length; k += 3) { I[q++] = v0 + f.idx[k]; I[q++] = v0 + f.idx[k + (det < 0 ? 2 : 1)]; I[q++] = v0 + f.idx[k + (det < 0 ? 1 : 2)]; }
    if (cena.chapas) for (let k = 0; k < f.idx.length; k += 3) { const [a, d, e] = [0, 1, 2].map(j => (v0 + f.idx[k + j]) * 3), ux = P[d] - P[a], uy = P[d + 1] - P[a + 1], uz = P[d + 2] - P[a + 2], vx = P[e] - P[a], vy = P[e + 1] - P[a + 1], vz = P[e + 2] - P[a + 2], n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx].map(Math.abs), l = Math.hypot(...n); for (let j = 0; j < 3; j++) if (n[j] > l * .9999) cena.chapas[j] += l / 2; }
    c.pos.n = p; c.nrm.n = c.col.n = n; c.idx.n = q; tri += f.idx.length / 3;
  }
  cena.tris += tri; return tri ? b : null;
}
function normais(P, I) {
  const N = new Float32Array(P.length); for (let k = 0; k < I.length; k += 3) { const [a, b, c] = [I[k] * 3, I[k + 1] * 3, I[k + 2] * 3], u = [0, 1, 2].map(j => P[b + j] - P[a + j]), v = [0, 1, 2].map(j => P[c + j] - P[a + j]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const q of [a, b, c]) for (let j = 0; j < 3; j++) N[q + j] += n[j]; }
  return N;
}
