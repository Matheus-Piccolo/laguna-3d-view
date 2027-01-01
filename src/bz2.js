// Descompacta bzip2 (formato público de Julian Seward), um ou mais arquivos emendados
export function bz2(b, max = 1.5e9) {
  let p = 0, bit = 0, tot = 0; const partes = [];
  const le = n => { let r = 0; while (n > 0) { const f = 8 - bit, k = n < f ? n : f; r = r * (1 << k) + (((b[p] ?? 0) >> (f - k)) & ((1 << k) - 1)); bit += k; n -= k; if (bit === 8) { bit = 0; if (++p > b.length + 4) throw new Error('bz2: fim'); } } return r; };
  const poe = x => { partes.push(x); tot += x.length; if (tot > max) throw new Error('bz2: tamanho'); };
  while (p + 4 < b.length && b[p] === 66 && b[p + 1] === 90 && b[p + 2] === 104) {
    const bloco = (b[p + 3] - 48) * 100000; if (!(bloco >= 100000 && bloco <= 900000)) throw new Error('bz2'); p += 4; bit = 0; const tt = new Uint32Array(bloco); let saida = new Uint8Array(bloco * 2), o = 0;
    for (;;) {
      const a = le(24), c = le(24); le(32); if (a === 0x177245 && c === 0x385090) break; if (a !== 0x314159 || c !== 0x265359 || le(1)) throw new Error('bz2: bloco');
      const orig = le(24), usa = le(16), simb = []; for (let i = 0; i < 16; i++) if (usa & (0x8000 >> i)) { const m = le(16); for (let j = 0; j < 16; j++) if (m & (0x8000 >> j)) simb.push(i * 16 + j); }
      const A = simb.length + 2, nT = le(3), nS = le(15), sel = new Uint8Array(nS), mt = [0, 1, 2, 3, 4, 5]; if (nT < 2 || nT > 6 || !nS) throw new Error('bz2: tabelas');
      for (let i = 0; i < nS; i++) { let j = 0; while (le(1)) if (++j >= nT) throw new Error('bz2: seletor'); const v = mt[j]; mt.splice(j, 1); mt.unshift(v); sel[i] = v; }
      const T = []; for (let t = 0; t < nT; t++) { const L = new Uint8Array(A); let l = le(5); for (let i = 0; i < A; i++) { for (;;) { if (l < 1 || l > 20) throw new Error('bz2: código'); if (!le(1)) break; l += le(1) ? -1 : 1; } L[i] = l; }
        // Tabela direta de 20 bits seria grande; usa a forma canônica com limites por comprimento
        const lim = new Int32Array(22), bas = new Int32Array(22), per = new Uint16Array(A), con = new Int32Array(22); let k = 0, cod = 0; for (let n = 1; n <= 20; n++) { for (let i = 0; i < A; i++) if (L[i] === n) { per[k++] = i; con[n]++; } } k = 0; for (let n = 1; n <= 20; n++) { bas[n] = k - cod; cod += con[n]; k += con[n]; lim[n] = con[n] ? cod - 1 : (cod ? cod - 1 : -1); cod <<= 1; }
        const rap = new Int32Array(1024); { let cd = 0, q = 0; for (let n = 1; n <= 10; n++) { for (let i = 0; i < con[n]; i++) { const s = per[q++], ini = cd << (10 - n); for (let z = 0; z < 1 << (10 - n); z++) rap[ini + z] = s << 5 | n; cd++; } cd <<= 1; } }
        T.push({ lim, bas, per, con, rap }); }
      const mtf = Uint8Array.from(simb), cnt = new Uint32Array(256); let n = 0, run = 0, pot = 1, g = -1, falta = 0, t = null;
      for (;;) {
        if (!falta) { if (++g >= nS) throw new Error('bz2: seletores'); falta = 50; t = T[sel[g]]; } falta--;
        // 10 bits à frente resolvem quase todos os símbolos de uma vez
        const w = (((b[p] ?? 0) << 16 | (b[p + 1] ?? 0) << 8 | (b[p + 2] ?? 0)) >> (14 - bit)) & 1023, r = t.rap[w]; let s;
        if (r) { s = r >> 5; bit += r & 31; p += bit >> 3; bit &= 7; } else { let c2 = le(10), k = 10; for (;;) { if (++k > 20) throw new Error('bz2: símbolo'); c2 = c2 << 1 | le(1); if (t.con[k] && c2 <= t.lim[k] && c2 + t.bas[k] >= 0) break; } s = t.per[c2 + t.bas[k]]; }
        if (s < 2) { run += pot << s; pot <<= 1; continue; }
        if (run) { const v = mtf[0]; if (n + run > bloco) throw new Error('bz2: cheio'); cnt[v] += run; tt.fill(v, n, n + run); n += run; run = 0; pot = 1; } if (s === A - 1) break;
        const i = s - 1, v = mtf[i]; mtf.copyWithin(1, 0, i); mtf[0] = v; if (n >= bloco) throw new Error('bz2: cheio'); tt[n++] = v; cnt[v]++; if (p > b.length) throw new Error('bz2: fim');
      }
      if (orig >= n) throw new Error('bz2: origem'); let s = 0; for (let i = 0; i < 256; i++) { const c3 = cnt[i]; cnt[i] = s; s += c3; } for (let i = 0; i < n; i++) tt[cnt[tt[i] & 255]++] |= i << 8;
      let q = tt[orig] >>> 8, ant = -1, rep = 0; for (let i = 0; i < n; i++) { const x = tt[q], v = x & 255; q = x >>> 8; if (o + 256 > saida.length) { const m = new Uint8Array(saida.length * 2); m.set(saida); saida = m; } if (rep === 4) { saida.fill(ant, o, o + v); o += v; rep = 0; ant = -1; continue; } if (v === ant) rep++; else { ant = v; rep = 1; } saida[o++] = v; if (tot + o > max) throw new Error('bz2: tamanho'); }
    }
    if (bit) { bit = 0; p++; } poe(saida.subarray(0, o));
  }
  if (partes.length === 1) return partes[0]; const r = new Uint8Array(tot); let o = 0; for (const x of partes) { r.set(x, o); o += x.length; } return r;
}
