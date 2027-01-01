// Leitor mínimo de arquivos compostos do Windows (OLE): só o bastante para achar uma lista de propriedades gravada neles
const u16 = (b, p) => b[p] | b[p + 1] << 8, u32 = (b, p) => (b[p] | b[p + 1] << 8 | b[p + 2] << 16 | b[p + 3] << 24) >>> 0, FIM = 0xfffffff0;
/** Bytes do primeiro fluxo com esse nome, em qualquer pasta, ou null. Com uma lista de nomes, segue o caminho das pastas */
export function fluxo(b, nome) {
  if (b.length < 512 || u32(b, 0) !== 0xe011cfd0) return null; const tam = 1 << u16(b, 30), mini = 1 << u16(b, 32), corte = u32(b, 56), onde = i => (i + 1) * tam, fat = []; if (tam > 4096 || mini > 512) return null;
  const dif = []; for (let i = 0; i < 109; i++) { const x = u32(b, 76 + 4 * i); if (x < FIM) dif.push(x); } let d = u32(b, 68); for (let v = 0; d < FIM && v < 4000; v++) { const o = onde(d); for (let i = 0; i < tam / 4 - 1; i++) { const x = u32(b, o + 4 * i); if (x < FIM) dif.push(x); } d = u32(b, o + tam - 4); }
  for (const s of dif) { const o = onde(s); for (let i = 0; i < tam / 4; i++) fat.push(o + 4 * i + 4 <= b.length ? u32(b, o + 4 * i) : 0xffffffff); }
  const cadeia = (s, n = 1 / 0) => { const p = []; for (let v = 0; s < FIM && v < 1e6 && v * tam < n; v++) { p.push(s); s = fat[s] ?? 0xffffffff; } const r = new Uint8Array(p.length * tam); p.forEach((x, i) => r.set(b.subarray(onde(x), onde(x) + tam), i * tam)); return r; };
  const dir = cadeia(u32(b, 48)), caminho = Array.isArray(nome) ? nome : null; let raiz = null, e = null; if (caminho) nome = '\0';
  for (let o = 0; o + 128 <= dir.length; o += 128) { const n = u16(dir, o + 64), t = dir[o + 66]; if (t === 5) raiz = { s: u32(dir, o + 116), n: u32(dir, o + 120) }; if (t === 2 && !e && n === nome.length * 2 + 2) { let ok = true; for (let i = 0; i < nome.length && ok; i++) ok = u16(dir, o + 2 * i) === nome.charCodeAt(i); if (ok) e = { s: u32(dir, o + 116), n: u32(dir, o + 120) }; } }
  if (caminho) { // As pastas são árvores binárias: esquerda, direita e filho
    const nomeDe = i => { let t = ''; for (let k = 0, n = u16(dir, i * 128 + 64) / 2 - 1; k < n && k < 32; k++) t += String.fromCharCode(u16(dir, i * 128 + 2 * k)); return t; }, tot = dir.length / 128; let i = 0;
    for (const c of caminho) { const pilha = [u32(dir, i * 128 + 76)], ja = new Set(); let acha = -1; while (pilha.length && acha < 0) { const k = pilha.pop(); if (k >= tot || ja.has(k)) continue; ja.add(k); if (nomeDe(k) === c) acha = k; else pilha.push(u32(dir, k * 128 + 68), u32(dir, k * 128 + 72)); } if (acha < 0) return null; i = acha; }
    e = { s: u32(dir, i * 128 + 116), n: u32(dir, i * 128 + 120) };
  }
  if (!e || !raiz || e.n > (caminho ? 4e8 : 5e7)) return null; if (e.n >= corte) return cadeia(e.s, e.n).subarray(0, e.n);
  const mf = cadeia(u32(b, 60)), md = cadeia(raiz.s, raiz.n), r = new Uint8Array(e.n); let s = e.s; for (let k = 0; k < e.n && s < FIM; k += mini) { r.set(md.subarray(s * mini, s * mini + Math.min(mini, e.n - k)), k); s = u32(mf, s * 4); } return r;
}
/** Propriedades de um fluxo OLE: Map(número -> texto ou número) */
export function propriedadesOle(f) {
  const o = new Map(); if (!f || u16(f, 0) !== 0xfffe) return o; const ini = u32(f, 44), n = u32(f, ini + 4), dv = new DataView(f.buffer, f.byteOffset, f.byteLength); if (n > 500) return o;
  for (let i = 0; i < n; i++) try { const id = u32(f, ini + 8 + 8 * i), p = ini + u32(f, ini + 12 + 8 * i), t = u16(f, p), q = u32(f, p + 4); if (t === 31) o.set(id, new TextDecoder('utf-16le').decode(f.subarray(p + 8, p + 8 + 2 * q)).replace(/\0+$/, '')); else if (t === 30 || t === 8) o.set(id, new TextDecoder('windows-1252').decode(f.subarray(p + 8, p + 8 + q)).replace(/\0+$/, '')); else if (t === 5) o.set(id, dv.getFloat64(p + 4, true)); else if (t === 3 || t === 19) o.set(id, u32(f, p + 4)); } catch { /* propriedade ilegível */ }
  return o;
}
