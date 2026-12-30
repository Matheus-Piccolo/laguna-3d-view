// Reduz as cores de uma nuvem a poucas, por corte da mediana
export function paleta(blocos, max) {
  const H = new Map(); for (const b of blocos) for (let i = 0; i < b.n * 4; i += 4 * 7) { const k = b.cor[i] >> 3 << 10 | b.cor[i + 1] >> 3 << 5 | b.cor[i + 2] >> 3; H.set(k, (H.get(k) || 0) + 1); }
  const P = [...H].map(([k, n]) => ({ c: [k >> 10, k >> 5 & 31, k & 31], n })), faixa = l => [0, 1, 2].map(j => { let a = 31, z = 0; for (const p of l) { a = Math.min(a, p.c[j]); z = Math.max(z, p.c[j]); } return z - a; }), peso = l => l.reduce((s, p) => s + p.n, 0); let G = [P];
  while (G.length < max) { let q = -1, m = 0; G.forEach((l, i) => { const f = Math.max(...faixa(l)), v = f * Math.sqrt(peso(l)); if (l.length > 1 && f > 0 && v > m) { m = v; q = i; } }); if (q < 0) break; const l = G[q], f = faixa(l), j = f.indexOf(Math.max(...f)); l.sort((a, b) => a.c[j] - b.c[j]); let s = 0, i = 0; const t = peso(l) / 2; while (i < l.length - 1 && s < t) s += l[i++].n; i = Math.max(1, i); G.splice(q, 1, l.slice(0, i), l.slice(i)); }
  const media = G.filter(l => l.length).map(l => { const n = peso(l); return [0, 1, 2].map(j => Math.min(255, l.reduce((s, p) => s + (p.c[j] * 8 + 4) * p.n, 0) / n)); }), T = new Int16Array(32768).fill(-1);
  const de = (r, g, b) => { const k = r >> 3 << 10 | g >> 3 << 5 | b >> 3; if (T[k] < 0) { let m = Infinity; media.forEach((c, i) => { const d = 2 * (c[0] - r) ** 2 + 4 * (c[1] - g) ** 2 + 3 * (c[2] - b) ** 2; if (d < m) { m = d; T[k] = i; } }); } return T[k]; };
  return { lista: media.map(c => [...c.map(x => x / 255), 1]), de };
}
