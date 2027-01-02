// Peças iguais: reconhece a mesma forma em outra posição ou girada, para gravá-la uma vez só
/* ---------- formas iguais ---------- */
// Três pontos bem separados definem a posição e o giro
function quadro(P) {
  const n = P.length; let b = 0, d = 0, c = 0, e = 0; const X = P[0], Y = P[1], Z = P[2]; for (let i = 3; i < n; i += 3) { const x = P[i] - X, y = P[i + 1] - Y, z = P[i + 2] - Z, l = x * x + y * y + z * z; if (l > d) { d = l; b = i; } } if (!(d > 0)) return null;
  const ux = P[b] - X, uy = P[b + 1] - Y, uz = P[b + 2] - Z; for (let i = 3; i < n; i += 3) { const x = P[i] - X, y = P[i + 1] - Y, z = P[i + 2] - Z, l = (uy * z - uz * y) ** 2 + (uz * x - ux * z) ** 2 + (ux * y - uy * x) ** 2; if (l > e) { e = l; c = i; } } return e / (d * d) > 1e-5 ? [b, c] : null;
}
function eixos(P, [b, c]) { const un = v => { const l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], x = un([P[b] - P[0], P[b + 1] - P[1], P[b + 2] - P[2]]), z = un(cr(x, [P[c] - P[0], P[c + 1] - P[1], P[c + 2] - P[2]])); return [x, cr(z, x), z]; }
// Giro e deslocamento que levam a forma K à forma Q, ou null. Espelhos não passam
export function encaixa(K, Q, tol) {
  const P = K.P, n = P.length; if (Q.length !== n) return null; const dx = Q[0] - P[0], dy = Q[1] - P[1], dz = Q[2] - P[2]; let i = 0; for (; i < n; i += 3) if (!(Math.abs(Q[i] - P[i] - dx) <= tol && Math.abs(Q[i + 1] - P[i + 1] - dy) <= tol && Math.abs(Q[i + 2] - P[i + 2] - dz) <= tol)) break; if (i >= n) return { t: [dx, dy, dz], q: null };
  if (K.f === undefined) { K.f = quadro(P); K.e = K.f && eixos(P, K.f); } if (!K.f) return null; const A = K.e, B = eixos(Q, K.f), R = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) R.push(B[0][r] * A[0][c] + B[1][r] * A[1][c] + B[2][r] * A[2][c]); if (!R.every(Number.isFinite)) return null;
  const t = [0, 1, 2].map(r => Q[r] - R[r * 3] * P[0] - R[r * 3 + 1] * P[1] - R[r * 3 + 2] * P[2]);
  // O giro é refeito a partir do quatérnio que vai ser gravado, e é ele que tem de servir
  const q = quat(R), S = giro(q); for (let r = 0; r < 3; r++) t[r] = Q[r] - S[r * 3] * P[0] - S[r * 3 + 1] * P[1] - S[r * 3 + 2] * P[2];
  for (i = 0; i < n; i += 3) for (let r = 0; r < 3; r++) if (!(Math.abs(S[r * 3] * P[i] + S[r * 3 + 1] * P[i + 1] + S[r * 3 + 2] * P[i + 2] + t[r] - Q[i + r]) <= tol)) return null; return { t, q };
}
export function quat(m) { const T = m[0] + m[4] + m[8]; let q; if (T > 0) { const s = Math.sqrt(T + 1) * 2; q = [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, s / 4]; } else if (m[0] > m[4] && m[0] > m[8]) { const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; q = [s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s]; } else if (m[4] > m[8]) { const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; q = [(m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s, (m[2] - m[6]) / s]; } else { const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; q = [(m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4, (m[3] - m[1]) / s]; } const l = Math.hypot(...q); return q.map(x => x / l); }
export const giro = ([x, y, z, w]) => [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)];

// Giro b depois de a; null é "sem giro"
export const depois = (b, a) => { if (!a) return b; if (!b) return a; const [x, y, z, w] = a, [X, Y, Z, U] = b; return [U * x + X * w + Y * z - Z * y, U * y - X * z + Y * w + Z * x, U * z + X * y - Y * x + Z * w, U * w - X * x - Y * y - Z * z]; };
export const leva = (q, v) => { if (!q) return v; const S = giro(q); return [0, 1, 2].map(r => S[r * 3] * v[0] + S[r * 3 + 1] * v[1] + S[r * 3 + 2] * v[2]); };
// Formas já vistas, procuradas pela assinatura e pelo tamanho
export class Vistas {
  constructor(teto) { this.m = new Map(); this.teto = teto; this.n = 0; }
  acha(a, b, med, Q) {
    const g = med / 2e-3, g0 = Math.floor(g), k0 = a * 1048576 + (b & 1048575) + ':', tol = Math.min(1e-4, med * .01); this.k = k0 + g0;
    for (const x of [g0, g - g0 < .2 ? g0 - 1 : g - g0 > .8 ? g0 + 1 : -1]) for (const K of (x >= 0 && this.m.get(k0 + x)) || []) { const h = encaixa(K, Q, tol); if (h) { h.g = K.g; return h; } } return null;
  }
  poe(Q, g) { if (this.n > this.teto) return; const l = this.m.get(this.k), x = { P: Q, g }; if (!l) this.m.set(this.k, [x]); else if (l.length < 6) l.push(x); else return; this.n += Q.byteLength + 200; }
}
