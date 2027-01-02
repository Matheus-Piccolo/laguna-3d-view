// Peças prontas para gravar: malhas por peça e cor, em milímetros, e reconhecimento de peças iguais em outra posição
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const hex = x => Math.round(255 * (x <= .0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - .055)).toString(16).padStart(2, '0');

// Agrupa os trechos de malha de cada elemento: Map(id -> [[bloco, início, quantidade]])
export function group(m) {
  const by = new Map(); for (const ch of m.chunks) for (let i = 0; i < ch.items.length; i += 3) { if (m.skip && m.skip.has(ch.items[i])) continue; const a = by.get(ch.items[i]), p = [ch, ch.items[i + 1], ch.items[i + 2]]; a ? a.push(p) : by.set(ch.items[i], [p]); } return by;
}
// Malhas de uma peça em milímetros. byColor junta os trechos da mesma cor num corpo só
export function bodiesOf(m, parts, shift = [0, 0, 0], byColor = true) {
  const R = m.T.R, O = m.origin, S = m.T.t.map((x, i) => x - shift[i]), sets = new Map(), out = [];
  parts.forEach((p, i) => { const k = p[0].idx[p[1]] * 4, key = byColor ? m.color || [0, 1, 2].map(b => p[0].col[k + b]).join() : i; sets.has(key) ? sets.get(key).push(p) : sets.set(key, [p]); });
  for (const set of sets.values()) {
    let n = 0, w = 0, nv = 0; for (const p of set) n += p[2]; const I = new Uint32Array(n); let P = new Float64Array(Math.min(n, 3000) * 3), col = m.color;
    for (const [ch, st, cnt] of set) {
      const at = new Map();
      for (let i = st; i < st + cnt; i++) {
        const k = ch.idx[i]; let j = at.get(k);
        if (j === undefined) {
          j = nv++; at.set(k, j); if (nv * 3 > P.length) { const b = new Float64Array(P.length * 2); b.set(P); P = b; } const x = ch.pos[k * 3] + O[0], y = ch.pos[k * 3 + 1] + O[1], z = ch.pos[k * 3 + 2] + O[2];
          for (let r = 0; r < 3; r++) P[j * 3 + r] = (R[r * 3] * x + R[r * 3 + 1] * y + R[r * 3 + 2] * z + S[r]) * 1000; if (!col) col = '#' + [0, 1, 2].map(b => hex(ch.col[k * 4 + b] / 255)).join('');
        }
        I[w++] = j;
      }
    }
    out.push({ P: P.slice(0, nv * 3), I, col, n });
  }
  return out;
}
// Os blocos chegam da tela só quando fazem falta; ficam na memória os últimos usados
const kept = new Set(), weigh = c => c.pos.byteLength + c.idx.byteLength + c.col.byteLength;
export async function need(parts) {
  const now = new Set(parts.map(p => p[0]));
  for (const c of now) { if (!c.load) continue; if (!c.idx) Object.assign(c, await c.load()); kept.delete(c); kept.add(c); }
  let sum = 0; for (const c of kept) sum += weigh(c); for (const c of kept) { if (sum < 2.5e8) break; if (!now.has(c)) { sum -= weigh(c); kept.delete(c); c.pos = c.idx = c.col = null; } }
}
// Três pontos bem separados definem a posição e o giro de uma peça
function frame(P) {
  const at = i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], n = P.length / 3, a = at(0); let b = 0, d = 0, c = 0, e = 0;
  for (let i = 1; i < n; i++) { const v = sub(at(i), a), l = dot(v, v); if (l > d) { d = l; b = i; } } if (d < 1e-4) return null; const u = sub(at(b), a);
  for (let i = 1; i < n; i++) { const v = cross(u, sub(at(i), a)), l = dot(v, v); if (l > e) { e = l; c = i; } } return e / d > 1e-4 ? [0, b, c] : null;
}
function axes(P, [i, j, k]) { const at = i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], a = at(i), un = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, x = un(sub(at(j), a)), z = un(cross(x, sub(at(k), a))), y = cross(z, x); return [a, x, y, z]; }
// Movimento que leva a peça conhecida à nova (R por linhas + t), ou null se não forem iguais. Espelhos não passam
function rigid(k, bodies) {
  const A = axes(k.P[0], k.f), B = axes(bodies[0].P, k.f), R = []; if (![...A.flat(), ...B.flat()].every(Number.isFinite)) return null;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) R.push(B[1][r] * A[1][c] + B[2][r] * A[2][c] + B[3][r] * A[3][c]); const t = [0, 1, 2].map(r => B[0][r] - R[r * 3] * A[0][0] - R[r * 3 + 1] * A[0][1] - R[r * 3 + 2] * A[0][2]);
  for (let b = 0; b < bodies.length; b++) { const P = k.P[b], Q = bodies[b].P, I = k.I[b], J = bodies[b].I; if (P.length !== Q.length || I.length !== J.length) return null; for (let i = 0; i < I.length; i++) if (I[i] !== J[i]) return null; for (let i = 0; i < P.length; i += 3) for (let r = 0; r < 3; r++) if (!(Math.abs(R[r * 3] * P[i] + R[r * 3 + 1] * P[i + 1] + R[r * 3 + 2] * P[i + 2] + t[r] - Q[i + r]) <= .02)) return null; }
  return [...R, ...t];
}
export class Repeats {
  // Assinatura barata de cada peça, para saber antes de gravar quais têm chance de se repetir
  static async scan(models, onP = () => {}) {
    const R = new Repeats(), all = models.reduce((s, m) => s + m.chunks.length, 0); R.seen = new Map(); R.known = new Map(); R.size = 0; let k = 0;
    R.sig = []; for (const m of models) { const S = new Map(); R.sig.push(S); for (const ch of m.chunks) { await need([[ch]]); for (let i = 0; i < ch.items.length; i += 3) { const e = ch.items[i], s = ch.items[i + 1], n = ch.items[i + 2]; let h = Math.imul((S.get(e) ?? 7) ^ n, 16777619); const b = ch.idx[s]; for (let j = 1; j < Math.min(n, 90); j++) h = Math.imul(h ^ (ch.idx[s + j] - b), 16777619); S.set(e, h); } onP(++k / all); }
      for (const [e, h] of S) if (!(m.skip && m.skip.has(e))) R.seen.set(h, (R.seen.get(h) || 0) + 1); }
    return R;
  }
  maybe(mi, e) { return this.seen.get(this.sig[mi].get(e)) > 1; }
  key(bodies) { return bodies.map(b => `${b.P.length}:${b.I.length}:${b.col}:${b.I.slice(0, 60)}`).join('|'); }
  find(bodies) { for (const k of this.known.get(this.key(bodies)) || []) { const D = rigid(k, bodies); if (D) return [k, D]; } return null; }
  add(bodies, x) { const f = frame(bodies[0].P), key = this.key(bodies), l = this.known.get(key) || []; if (!f || l.length > 40 || this.size > 2.5e8) return null; for (const b of bodies) this.size += b.P.byteLength + b.I.byteLength; const k = { ...x, f, P: bodies.map(b => b.P), I: bodies.map(b => b.I) }; l.push(k); this.known.set(key, l); return k; }
}
