// Peças comuns aos gravadores de NWC e NWD. Portado em parte do NwcIO, Copyright (c) 2026 mahach666, licença MIT.
const enc = new TextEncoder();
export class W {
  constructor(n = 4096) { this.b = new Uint8Array(n); this.v = new DataView(this.b.buffer); this.n = 0; this.id = 100; }
  need(k) { if (this.n + k > this.b.length) { const b = new Uint8Array(Math.max(this.b.length * 2, this.n + k)); b.set(this.b.subarray(0, this.n)); this.b = b; this.v = new DataView(b.buffer); } }
  i(...a) { this.need(a.length * 4); for (const x of a) { this.v.setInt32(this.n, x, true); this.n += 4; } return this; }
  f(...a) { this.need(a.length * 4); for (const x of a) { this.v.setFloat32(this.n, x, true); this.n += 4; } return this; }
  align(k) { this.need(8); while (this.n % k) this.b[this.n++] = 0; return this; }
  d(...a) { for (const x of a) { this.align(8); this.need(8); this.v.setFloat64(this.n, x, true); this.n += 8; } return this; }
  l(x) { this.align(8); this.need(8); this.v.setBigInt64(this.n, BigInt(x), true); this.n += 8; return this; }
  raw(b) { this.need(b.length); this.b.set(b, this.n); this.n += b.length; return this; }
  t(s) { if (s === null) return this.i(-1); this.need(s.length * 3 + 8); if (s.length < 48) { const b = this.b, o = this.n + 4; let i = 0; for (; i < s.length; i++) { const c = s.charCodeAt(i); if (c > 127) break; b[o + i] = c; } if (i === s.length) { this.v.setInt32(this.n, i, true); this.n += 4 + i; return this.align(4); } } const k = enc.encodeInto(s, this.b.subarray(this.n + 4)).written; this.v.setInt32(this.n, k, true); this.n += 4 + k; return this.align(4); }
  obj(c) { const id = this.id++; this.i(id, c); return id; }
  name(a, b) { this.obj(52); return this.t(a).t(b); }
  end() { this.align(8); return this.b.slice(0, this.n); }
}
export function meshRecord(tri) { // tri: Float32Array com 9 números por triângulo, em pés
  const nv = tri.length / 3, nt = nv / 3, w = new W(nv * 20 + 200); w.i(100, 94, 101, 60, nv, 3 * nv); w.need(tri.length * 4); for (let i = 0; i < tri.length; i++) { w.v.setFloat32(w.n, tri[i], true); w.n += 4; }
  w.i(0, 102, 100, -nv, nv); let hi = 0, half = false; const put = x => { const s = Math.round(x * 32767) & 0xffff; if (!half) hi = s; else w.i(hi << 16 | s); half = !half; };
  for (let i = 0; i < tri.length; i += 9) { const a = tri[i + 3] - tri[i], b = tri[i + 4] - tri[i + 1], c = tri[i + 5] - tri[i + 2], d = tri[i + 6] - tri[i], e = tri[i + 7] - tri[i + 1], f = tri[i + 8] - tri[i + 2], x = b * f - c * e, y = c * d - a * f, z = a * e - b * d, l = Math.hypot(x, y, z) || 1; for (let k = 0; k < 3; k++) { put(x / l); put(y / l); put(z / l); } }
  if (half) w.i(hi << 16); w.i(0, nt, 2, nt); for (let i = 0; i < Math.floor(nt / 16); i++) w.i(-1); if (nt % 16) w.i(-1 << (32 - 2 * (nt % 16))); w.i(0); return w.end();
}
// Cada valor é novo (na sequência), repetição do anterior, cópia de um ponto atrás ou literal; negativos são normais nos eixos
export function tokens(w, val) {
  const at = new Map(), out = []; let next = 0, n = 0;
  while (n < val.length) {
    const v = val[n];
    if (v === next) { let k = 1; while (k < 64 && n + k < val.length && val[n + k] === next + k) k++; out.push(k - 1); for (let i = 0; i < k; i++) at.set(next + i, n + i); next += k; n += k; continue; }
    if (n && v === val[n - 1]) { let k = 1; while (k < 64 && n + k < val.length && val[n + k] === v) k++; out.push(0x7f + k); n += k; at.set(v, n - 1); continue; }
    if (v < 0) out.push(0xcf - v); else { const d = n - at.get(v); if (!(d > 0)) throw new Error('índice de malha fora de ordem'); if (d === n || d > 4095) out.push(0xf0, v >> 8, v & 255); else if (d < 64) out.push(0x40 + d); else out.push(0xe0 | d >> 8, d & 255); } at.set(v, n); n++;
  }
  w.raw(Uint8Array.from(out)); w.align(4);
}
export function packBits(w, vals, bits) { const o = new Uint32Array(Math.ceil(vals.length * bits / 32)); let b = 0; for (const v of vals) { const i = b >>> 5, room = 32 - (b & 31); if (bits <= room) o[i] = (o[i] | v << (room - bits)) >>> 0; else { o[i] = (o[i] | v >>> (bits - room)) >>> 0; o[i + 1] = (o[i + 1] | v << (32 - bits + room)) >>> 0; } b += bits; } w.raw(new Uint8Array(o.buffer)); }
