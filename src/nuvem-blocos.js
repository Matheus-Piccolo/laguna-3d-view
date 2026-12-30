// Divide uma nuvem em blocos de até 65 mil pontos vizinhos. Dentro de cada bloco a ordem é sorteada: desenhar só o começo dele já mostra o bloco inteiro, com menos pontos
const MAX = 65536;
/** partes: [{ pos: Float32Array, cor: Uint32Array, n }]; sai({ n, min, tam, pos: Uint16Array(4n), cor: Uint8Array(4n) }) */
export function blocos(partes, n, sai) {
  const inicio = []; { let a = 0; for (const u of partes) { inicio.push(a); a += u.n; } } const P = partes[0]?.cor.length || 1, idx = new Uint32Array(n), aux = new Uint32Array(n), cheia = partes.every((u, i) => i === partes.length - 1 || u.n === P); if (!cheia) throw new Error('blocos'); for (let i = 0; i < n; i++) idx[i] = i;
  const caixa = (a, z) => { const b = [1 / 0, 1 / 0, 1 / 0, -1 / 0, -1 / 0, -1 / 0]; for (let i = a; i < z; i++) { const k = idx[i], p = partes[k / P | 0].pos, o = k % P * 3; for (let j = 0; j < 3; j++) { const x = p[o + j]; if (x < b[j]) b[j] = x; if (x > b[j + 3]) b[j + 3] = x; } } return b; };
  const divide = (a, z, fundo) => {
    const b = caixa(a, z); if (z - a <= MAX || fundo > 40) { for (let i = a; i < z; i += MAX) grava(i, Math.min(z, i + MAX), fundo > 40 ? caixa(i, Math.min(z, i + MAX)) : b); return; }
    // Parte ao meio só os lados compridos: dá blocos quase cúbicos
    const t = [0, 1, 2].map(j => b[j + 3] - b[j]), m = Math.max(...t), L = [0, 1, 2].filter(j => t[j] > m * .55), C = L.map(j => (b[j] + b[j + 3]) / 2), q = 1 << L.length, c = new Uint32Array(q + 1); if (!(m > 0)) { for (let i = a; i < z; i += MAX) grava(i, Math.min(z, i + MAX), b); return; }
    const canto = k => { const p = partes[k / P | 0].pos, o = k % P * 3; let r = 0; for (let j = 0; j < L.length; j++) if (p[o + L[j]] > C[j]) r |= 1 << j; return r; };
    for (let i = a; i < z; i++) c[canto(idx[i]) + 1]++; for (let i = 0; i < q; i++) c[i + 1] += c[i]; const w = c.slice(0, q); for (let i = a; i < z; i++) { const k = idx[i]; aux[a + w[canto(k)]++] = k; } idx.set(aux.subarray(a, z), a);
    for (let i = 0; i < q; i++) if (c[i + 1] > c[i]) divide(a + c[i], a + c[i + 1], fundo + 1);
  };
  const grava = (a, z, b) => {
    const k = z - a, pos = new Uint16Array(k * 4), cor = new Uint8Array(k * 4), min = b.slice(0, 3), tam = [0, 1, 2].map(j => Math.max(b[j + 3] - b[j], 1e-6)); let s = a * 2654435761 >>> 0 || 1;
    for (let i = z - 1; i > a; i--) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; const j = a + s % (i - a + 1), t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
    for (let i = 0; i < k; i++) { const g = idx[a + i], u = partes[g / P | 0], o = g % P, c = u.cor[o]; for (let j = 0; j < 3; j++) pos[i * 4 + j] = Math.round((u.pos[o * 3 + j] - min[j]) / tam[j] * 65535); cor[i * 4] = c & 255; cor[i * 4 + 1] = c >> 8 & 255; cor[i * 4 + 2] = c >> 16 & 255; cor[i * 4 + 3] = 255; } sai({ n: k, min, tam, pos, cor });
  };
  if (n) divide(0, n, 0);
}
