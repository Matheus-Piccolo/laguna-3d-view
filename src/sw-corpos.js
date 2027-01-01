// Confere se as faces de cada corpo do SolidWorks fecham um sólido e, quando a contagem gravada na montagem está fora do lugar, realinha
const T = .02; // mm
const bordas = f => {
  const E = new Map(), k = i => Math.round(f.pos[i * 3] / T) + ',' + Math.round(f.pos[i * 3 + 1] / T) + ',' + Math.round(f.pos[i * 3 + 2] / T);
  for (let i = 0; i < f.idx.length; i += 3) { const a = k(f.idx[i]), b = k(f.idx[i + 1]), c = k(f.idx[i + 2]); if (a === b || b === c || a === c) continue; for (const [p, q] of [[a, b], [b, c], [c, a]]) { const e = p < q ? p + '|' + q : q + '|' + p; E.set(e, (E.get(e) || 0) + 1); } } return [...E].filter(x => x[1] & 1).map(x => x[0]);
};
/** faces: lista de { pos, idx }; ns: quantas faces cada corpo teria. Devolve os cortes [início, fim] de cada corpo */
export function reparte(faces, ns) {
  let p = 0; const direto = ns.map(n => [p, (p += n)]); if (ns.length < 2 || p !== faces.length || faces.length > 20000) return direto;
  const num = new Map(), B = faces.map(f => bordas(f).map(e => { let n = num.get(e); if (n === undefined) num.set(e, (n = num.size)); return n; })), memo = new Map(), vez = new Int32Array(num.size);
  const soltas = (a, z) => { const k = a * 65536 + z; let n = memo.get(k); if (n === undefined) { n = 0; for (let i = a; i < z; i++) for (const e of B[i]) n += (vez[e] ^= 1) ? 1 : -1; for (let i = a; i < z; i++) for (const e of B[i]) vez[e] = 0; memo.set(k, n); } return n; };
  const ruins = l => l.reduce((s, [a, z]) => s + (soltas(a, z) > 0), 0), r0 = ruins(direto); if (!r0) return direto;
  // Cortes possíveis: lugares da lista por onde não passa nenhuma ligação entre faces
  const lista = num.size && Array.from({ length: num.size }, () => []), N = faces.length, cruza = new Int32Array(N + 1); B.forEach((b, i) => b.forEach(e => lista[e].push(i))); for (const l of lista) if (l.length === 2) for (let k = l[0] + 1; k <= l[1]; k++) cruza[k]++;
  const J = 48, livres = []; for (let k = 0; k <= N; k++) if (!cruza[k]) livres.push(k); let antes = new Map([[0, { c: 0, v: null, k: 0 }]]);
  // Caminho mais barato: respeita a ordem e o tamanho dos corpos, e prefere os que fecham
  for (let j = 0; j < ns.length; j++) {
    const agora = new Map(), alvo = direto[j][1], ult = j === ns.length - 1; for (const k of livres) { if (ult ? k !== N : Math.abs(k - alvo) > J) continue; let m = null; for (const [a, s] of antes) { const n = k - a; if (n < 1 || n > ns[j] + J) continue; const c = s.c + Math.min(12, Math.abs(n - ns[j])) + (soltas(a, k) ? 8 : 0); if (!m || c < m.c) m = { c, v: s, k }; } if (m) agora.set(k, m); }
    if (!agora.size) return direto; antes = agora;
  }
  const f = antes.get(N); if (!f) return direto; const c = []; for (let s = f; s; s = s.v) c.unshift(s.k); const novo = ns.map((_, i) => [c[i], c[i + 1]]); return ruins(novo) < r0 ? novo : direto;
}
const caixa = f => { const b = [1 / 0, 1 / 0, 1 / 0, -1 / 0, -1 / 0, -1 / 0]; for (let i = 0; i < f.pos.length; i++) { const k = i % 3, x = f.pos[i]; if (x < b[k]) b[k] = x; if (x > b[k + 3]) b[k + 3] = x; } return b; };
const mesma = (a, b) => { const d = Math.hypot(a[3] - a[0], a[4] - a[1], a[5] - a[2]) || 1; return a.every((x, k) => Math.abs(x - b[k]) < d * .01); };
/** Faces repetidas de um corpo, como a rosca cosmética: encostam numa aresta que já tem as duas faces dela. Devolve os índices a tirar */
export function repetidas(faces) {
  if (faces.length < 3 || faces.length > 4000) return []; const B = faces.map(bordas), C = new Map(), fora = []; B.forEach(b => b.forEach(e => C.set(e, (C.get(e) || 0) + 1)));
  const cx = new Array(faces.length), cai = i => (cx[i] ||= caixa(faces[i])), toca = i => B[i].filter(e => C.get(e) > 2 && C.get(e) & 1);
  const tres = () => { let n = 0; for (const x of C.values()) if (x > 2 && x & 1) n++; return n; };
  for (let volta = 0; volta < 40; volta++) {
    const t = tres(); if (!t) break; let m = null; B.forEach((b, i) => { if (fora.includes(i) || !b.some(e => C.get(e) > 2 && C.get(e) & 1)) return; let d = 0; for (const e of b) d += C.get(e) & 1 ? -1 : 1; if (d < 0 && (!m || d < m.d)) { const es = new Set(toca(i)); if (B.some((c, j) => j !== i && !fora.includes(j) && c.some(e => es.has(e)) && mesma(cai(i), cai(j)))) m = { i, d }; } });
    if (!m) break; fora.push(m.i); for (const e of B[m.i]) C.set(e, C.get(e) - 1);
  }
  return fora;
}
