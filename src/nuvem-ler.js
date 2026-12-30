// Leitura de nuvens de pontos: LAS, LAZ, E57, PLY, PTS, PTX e XYZ. O arquivo chega aos pedaços, por fonte.ler(posição, tamanho)
const erro = (m, x) => new Error(x === undefined ? m : m + '\u0001' + x), LOTE = 1 << 24;
const invalido = t => erro('o conteúdo não é de um arquivo {0} válido.', t);
/* poe(escaneamento, n, X, Y, Z, cor, inten): X, Y e Z em Float64Array; cor em Uint8Array de 3 por ponto, ou null; inten em Float32Array, ou null.
   total(n) avisa quantos pontos o arquivo diz ter, antes do primeiro lote. */

/* ---------- LAS e LAZ ---------- */
export async function las(fonte, { poe, total, escaneamento, passo, laz }) {
  const h = await fonte.ler(0, 375), v = new DataView(h.buffer, h.byteOffset, h.byteLength); if (h.length < 227 || String.fromCharCode(...h.subarray(0, 4)) !== 'LASF') throw invalido('LAS');
  const ini = v.getUint32(96, true), f0 = v.getUint8(104), comp = (f0 & 0x80) !== 0, f = f0 & 0x3f, rec = v.getUint16(105, true), menor = v.getUint8(25); let n = v.getUint32(107, true); if (menor >= 4 && h.length >= 255) { const g = Number(v.getBigUint64(247, true)); if (g) n = g; }
  const E = [0, 1, 2].map(i => v.getFloat64(131 + 8 * i, true)), O = [0, 1, 2].map(i => v.getFloat64(155 + 8 * i, true)), oc = { 2: 20, 3: 28, 5: 28, 7: 30, 8: 30, 10: 30 }[f]; if (f > 10 || rec < 20 || !n) throw invalido('LAS'); total(n); escaneamento(1, '');
  // A cor pode vir em 8 ou em 16 bits; decide pelo primeiro lote
  let alto = null; const M = 200000, X = new Float64Array(M), Y = new Float64Array(M), Z = new Float64Array(M), C = oc ? new Uint8Array(M * 3) : null, I = new Float32Array(M);
  const lote = (d, base, k) => {
    if (C && alto === null) { let mx = 0; for (let i = 0; i < k; i++) for (let j = 0; j < 3; j++) mx = Math.max(mx, d.getUint16(base + i * rec + oc + 2 * j, true)); if (mx) alto = mx > 255; }
    for (let i = 0; i < k; i++) { const p = base + i * rec; X[i] = d.getInt32(p, true) * E[0] + O[0]; Y[i] = d.getInt32(p + 4, true) * E[1] + O[1]; Z[i] = d.getInt32(p + 8, true) * E[2] + O[2]; I[i] = d.getUint16(p + 12, true); if (C) for (let j = 0; j < 3; j++) { const c = d.getUint16(p + oc + 2 * j, true); C[i * 3 + j] = alto ? c >> 8 : c; } }
    poe(1, k, X, Y, Z, C && alto !== null ? C : null, I);
  };
  if (comp) {
    if (fonte.tam > 1.9e9) throw erro('este LAZ passa de 1,9 GB. Converta para LAS ou divida o arquivo.'); const L = await laz(), a = L._malloc(fonte.tam), q = L._malloc(rec * M), z = new L.LASZip();
    for (let o = 0; o < fonte.tam; o += LOTE) { L.HEAPU8.set(await fonte.ler(o, Math.min(LOTE, fonte.tam - o)), a + o); passo(.3 * o / fonte.tam); }
    try { z.open(a, fonte.tam); } catch { throw erro('este LAZ usa um tipo de compressão que ainda não é lido. Converta para LAS.'); } const c = Math.min(n, z.getCount()); for (let i = 0; i < c; i += M) { const k = Math.min(M, c - i); for (let j = 0; j < k; j++) z.getPoint(q + j * rec); lote(new DataView(L.HEAPU8.buffer), q, k); passo(.3 + .7 * i / c); }
    z.delete(); L._free(a); L._free(q); return;
  }
  for (let i = 0; i < n;) { const k0 = Math.min(Math.floor(LOTE / rec), n - i), b = await fonte.ler(ini + i * rec, k0 * rec), k = Math.floor(b.length / rec); if (!k) break; const d = new DataView(b.buffer, b.byteOffset, b.byteLength); for (let j = 0; j < k; j += M) lote(d, j * rec, Math.min(M, k - j)); i += k; passo(i / n); if (k < k0) break; }
}

/* ---------- E57 ---------- */
function xml(s) {
  const raiz = { n: '', a: {}, f: [], t: '' }, P = [raiz]; const ent = x => x.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&');
  for (const m of s.matchAll(/<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<\/([^>]+)>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g)) {
    const T = P.at(-1); if (m[1] !== undefined) T.t += m[1]; else if (m[2]) { if (P.length > 1) P.pop(); } else if (m[3]) { const x = { n: m[3].replace(/^.*:/, ''), a: {}, f: [], t: '' }; for (const q of m[4].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) x.a[q[1]] = ent(q[2] ?? q[3]); T.f.push(x); if (!m[5]) P.push(x); } else if (m[6]) T.t += ent(m[6]);
  } return raiz;
}
const filho = (x, ...c) => { for (const n of c) { x = x?.f.find(y => y.n === n); if (!x) return null; } return x; }, num = (x, d) => { if (!x) return d; const v = x.t.trim(); if (v !== '') return +v; return x.a.type === 'ScaledInteger' || x.a.type === 'Integer' || x.a.type === 'Float' ? 0 : d; };
// Um campo gravado como sequência própria: inteiros em poucos bits ou números de 4 ou 8 bytes
class Fluxo {
  constructor(p) {
    this.nome = p.n; const t = p.a.type, big = x => (x === undefined ? null : BigInt(x)); this.real = t === 'Float' ? (p.a.precision === 'single' ? 4 : 8) : 0; this.sobra = new Uint8Array(0); this.bit = 0;
    if (!this.real) { const a = big(p.a.minimum) ?? -(2n ** 63n), z = big(p.a.maximum) ?? 2n ** 63n - 1n; let r = z - a, w = 0; while (r > 0n) { w++; r >>= 1n; } this.w = w; this.min = Number(a); this.max = Number(z); this.k = t === 'ScaledInteger' ? +(p.a.scale ?? 1) : 1; this.o = t === 'ScaledInteger' ? +(p.a.offset ?? 0) : 0; } else { this.min = +(p.a.minimum ?? 0); this.max = +(p.a.maximum ?? 1); this.k = 1; this.o = 0; }
  }
  mais(b) { const i = this.bit >> 3, r = this.sobra.length - i, n = new Uint8Array(r + b.length); n.set(this.sobra.subarray(i)); n.set(b, r); this.sobra = n; this.bit &= 7; }
  tem() { return this.real ? Math.floor((this.sobra.length - (this.bit >> 3)) / this.real) : this.w ? Math.floor((this.sobra.length * 8 - this.bit) / this.w) : Infinity; }
  tira(n, o) {
    const b = this.sobra; if (this.real) { const v = new DataView(b.buffer, b.byteOffset, b.byteLength); let p = this.bit >> 3; if (this.real === 4) for (let i = 0; i < n; i++, p += 4) o[i] = v.getFloat32(p, true); else for (let i = 0; i < n; i++, p += 8) o[i] = v.getFloat64(p, true); this.bit = p * 8; return; }
    if (!this.w) { o.fill(this.min * this.k + this.o, 0, n); return; } let q = this.bit; const w = this.w;
    for (let i = 0; i < n; i++, q += w) { let p = q >>> 3, s = q & 7, r = 0, m = 1, f = w; while (f > 0) { const k = Math.min(8 - s, f); r += (b[p] >> s & (1 << k) - 1) * m; m *= 2 ** k; f -= k; s = 0; p++; } o[i] = (r + this.min) * this.k + this.o; } this.bit = q;
  }
}
export async function e57(fonte, { poe, total, escaneamento, passo }) {
  const h = await fonte.ler(0, 48), v = new DataView(h.buffer, h.byteOffset, h.byteLength); if (h.length < 48 || String.fromCharCode(...h.subarray(0, 8)) !== 'ASTM-E57') throw invalido('E57'); const pg = Number(v.getBigUint64(40, true)), util = pg - 4; if (pg < 64 || pg > 1 << 20) throw invalido('E57');
  // Cada página termina com 4 bytes de conferência, que não fazem parte dos dados
  const log = f => f - 4 * Math.floor(f / pg), ler = async (l, n) => { const a = Math.floor(l / util), z = Math.ceil((l + n) / util), b = await fonte.ler(a * pg, (z - a) * pg), o = new Uint8Array(n); let w = 0; for (let i = a; i < z && w < n; i++) { const s = i === a ? l - a * util : 0, t = b.subarray((i - a) * pg + s, (i - a) * pg + Math.min(util, s + n - w)); o.set(t, w); w += t.length; } return w === n ? o : o.subarray(0, w); };
  const doc = xml(new TextDecoder().decode(await ler(log(Number(v.getBigUint64(24, true))), Number(v.getBigUint64(32, true))))), scans = filho(doc, 'e57Root', 'data3D')?.f || [], conta = s => +(filho(s, 'points')?.a.recordCount || 0), T = scans.reduce((s, x) => s + conta(x), 0); if (!T) throw erro('o arquivo não tem pontos para mostrar.'); total(T); let feito = 0, ns = 0;
  for (const s of scans) {
    const pts = filho(s, 'points'), n = conta(s); if (!n) continue; const proto = filho(pts, 'prototype')?.f || [], F = proto.map(p => new Fluxo(p)), por = new Map(F.map((f, i) => [f.nome, i])), cart = por.has('cartesianX'), esf = !cart && por.has('sphericalRange'); if (!cart && !esf) continue; escaneamento(++ns, filho(s, 'name')?.t.trim() || '');
    const usa = (cart ? ['cartesianX', 'cartesianY', 'cartesianZ', 'cartesianInvalidState'] : ['sphericalRange', 'sphericalAzimuth', 'sphericalElevation', 'sphericalInvalidState']).concat('colorRed', 'colorGreen', 'colorBlue', 'intensity').map(k => por.get(k)), L = usa.filter(i => i !== undefined);
    const R = filho(s, 'pose', 'rotation'), t = filho(s, 'pose', 'translation'), [qw, qx, qy, qz] = ['w', 'x', 'y', 'z'].map((k, i) => num(filho(R || { f: [] }, k), i ? 0 : 1)), [tx, ty, tz] = ['x', 'y', 'z'].map(k => num(filho(t || { f: [] }, k), 0)), ql = Math.hypot(qw, qx, qy, qz) || 1, [w, x, y, z] = [qw / ql, qx / ql, qy / ql, qz / ql];
    const M = [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)];
    const lim = (g, k) => { const a = num(filho(s, g, k + 'Minimum')), b = num(filho(s, g, k + 'Maximum')); return b > a ? [a, b] : null; }, cl = ['colorRed', 'colorGreen', 'colorBlue'].map(k => { const f = F[por.get(k)]; return f && (lim('colorLimits', k) || (f.real ? [0, 1] : [f.min * f.k + f.o, f.max * f.k + f.o])); });
    const N = 65536, buf = L.map(() => new Float64Array(N)), de = i => (usa[i] === undefined ? null : buf[L.indexOf(usa[i])]), [A, B, C, inv, cr, cg, cb, it] = usa.map((_, i) => de(i)), X = new Float64Array(N), Y = new Float64Array(N), Z = new Float64Array(N), cor = cr && cg && cb ? new Uint8Array(N * 3) : null, inten = it ? new Float32Array(N) : null; let falta = n;
    const solta = () => {
      for (;;) {
        const k = Math.min(N, falta, ...L.map(i => F[i].tem())); if (k <= 0) return; L.forEach((i, j) => F[i].tira(k, buf[j])); falta -= k; let o = 0;
        for (let i = 0; i < k; i++) {
          if (inv && inv[i]) continue; let a = A[i], b = B[i], c = C[i]; if (esf) { const r = a, az = b, el = c; a = r * Math.cos(el) * Math.cos(az); b = r * Math.cos(el) * Math.sin(az); c = r * Math.sin(el); } if (!(a === a && b === b && c === c) || (a === 0 && b === 0 && c === 0)) continue;
          X[o] = M[0] * a + M[1] * b + M[2] * c + tx; Y[o] = M[3] * a + M[4] * b + M[5] * c + ty; Z[o] = M[6] * a + M[7] * b + M[8] * c + tz; if (cor) { const e = [cr, cg, cb]; for (let j = 0; j < 3; j++) cor[o * 3 + j] = Math.max(0, Math.min(255, Math.round((e[j][i] - cl[j][0]) / (cl[j][1] - cl[j][0] || 1) * 255))); } if (inten) inten[o] = it[i]; o++;
        } if (o) poe(ns, o, X, Y, Z, cor, inten);
      }
    };
    const s0 = log(+pts.a.fileOffset), sh = await ler(s0, 32), sv = new DataView(sh.buffer, sh.byteOffset, sh.byteLength); if (sh[0] !== 1) throw invalido('E57'); const fim = s0 + Number(sv.getBigUint64(8, true)); let p = log(Number(sv.getBigUint64(16, true))), b = new Uint8Array(0), b0 = p;
    while (p < fim && falta > 0) {
      if (p + 65540 > b0 + b.length && b0 + b.length < fim) { b = await ler(p, Math.min(LOTE, fim - p)); b0 = p; } const q = p - b0; if (q + 6 > b.length) break; const tipo = b[q], tam = (b[q + 2] | b[q + 3] << 8) + 1; if (tam < 4 || q + tam > b.length) throw invalido('E57');
      if (tipo === 1) { const c = b[q + 4] | b[q + 5] << 8; let r = q + 6 + 2 * c; for (let i = 0; i < c; i++) { const l = b[q + 6 + 2 * i] | b[q + 7 + 2 * i] << 8; if (F[i] && L.includes(i)) F[i].mais(b.subarray(r, r + l)); r += l; } solta(); passo((feito + n - falta) / T); } p += tam;
    } feito += n;
  }
}

/* ---------- PLY ---------- */
export async function ply(fonte, { poe, total, escaneamento, passo }) {
  const c = await fonte.ler(0, Math.min(65536, fonte.tam)), s = new TextDecoder('latin1').decode(c), i = s.indexOf('end_header'); if (!/^ply\s/.test(s) || i < 0) throw invalido('PLY'); const ini = s.indexOf('\n', i) + 1, fmt = /format\s+(\w+)/.exec(s)?.[1]; const els = []; for (const l of s.slice(0, i).split(/\r?\n/)) { const t = l.trim().split(/\s+/); if (t[0] === 'element') els.push({ n: t[1], c: +t[2], p: [] }); else if (t[0] === 'property' && els.length) els.at(-1).p.push(t[1] === 'list' ? { lista: t } : { t: t[1], n: t[2] }); }
  const V = els[0]; if (V?.n !== 'vertex' || V.p.some(p => p.lista) || !V.c) throw erro('o arquivo não tem pontos para mostrar.'); const TT = { char: ['Int8', 1], uchar: ['Uint8', 1], int8: ['Int8', 1], uint8: ['Uint8', 1], short: ['Int16', 2], ushort: ['Uint16', 2], int16: ['Int16', 2], uint16: ['Uint16', 2], int: ['Int32', 4], uint: ['Uint32', 4], int32: ['Int32', 4], uint32: ['Uint32', 4], float: ['Float32', 4], float32: ['Float32', 4], double: ['Float64', 8], float64: ['Float64', 8] };
  const at = (...k) => V.p.findIndex(p => k.includes(p.n.toLowerCase())), [ix, iy, iz] = [at('x'), at('y'), at('z')], rgb = [at('red', 'r', 'diffuse_red'), at('green', 'g', 'diffuse_green'), at('blue', 'b', 'diffuse_blue')], ii = at('intensity', 'scalar_intensity', 'reflectance'); if (Math.min(ix, iy, iz) < 0) throw invalido('PLY'); total(V.c); escaneamento(1, ''); const temC = Math.min(...rgb) >= 0;
  if (fmt === 'ascii') return texto(fonte, { poe, passo, ini, max: V.c, col: { x: ix, y: iy, z: iz, rgb: temC ? rgb : null, i: ii } });
  const le = fmt !== 'binary_big_endian', off = []; let rec = 0; for (const p of V.p) { const t = TT[p.t]; if (!t) throw invalido('PLY'); off.push(rec); rec += t[1]; } const M = 200000, X = new Float64Array(M), Y = new Float64Array(M), Z = new Float64Array(M), C = temC ? new Uint8Array(M * 3) : null, I = ii >= 0 ? new Float32Array(M) : null, g = j => { const f = 'get' + TT[V.p[j].t][0], o = off[j]; return (d, p) => d[f](p + o, le); }, k255 = j => (/^(float|double)/.test(V.p[j].t) ? 255 : /16|short/.test(V.p[j].t) ? 1 / 256 : 1);
  const G = [ix, iy, iz].map(g), GC = temC ? rgb.map(j => [g(j), k255(j)]) : null, GI = ii >= 0 ? g(ii) : null;
  for (let n = 0; n < V.c;) { const q = Math.min(Math.floor(LOTE / rec), V.c - n), b = await fonte.ler(ini + n * rec, q * rec), k = Math.floor(b.length / rec); if (!k) break; const d = new DataView(b.buffer, b.byteOffset, b.byteLength); for (let j = 0; j < k; j += M) { const m = Math.min(M, k - j); for (let i = 0; i < m; i++) { const p = (j + i) * rec; X[i] = G[0](d, p); Y[i] = G[1](d, p); Z[i] = G[2](d, p); if (GC) for (let u = 0; u < 3; u++) C[i * 3 + u] = GC[u][0](d, p) * GC[u][1]; if (GI) I[i] = GI(d, p); } poe(1, m, X, Y, Z, C, I); } n += k; passo(n / V.c); if (k < q) break; }
}

/* ---------- texto: PTS, PTX, XYZ, ASC ---------- */
// Lê números direto dos bytes, sem criar textos. linha(v, n): os n primeiros números da linha
async function numeros(fonte, ini, linha, passo) {
  const v = new Float64Array(16); let n = 0, m = 0, fr = 0, neg = false, dig = false, e = 0, eneg = false, est = 0, ruim = false, pare = false; // est: 0 fora, 1 inteiro, 2 fração, 3 expoente
  const fecha = () => { if (est) { if (dig && !ruim) { if (n < 16) { let x = m; const k = (eneg ? -e : e) - fr; if (k) x = k < 0 ? x / 10 ** -k : x * 10 ** k; v[n] = neg ? -x : x; } n++; } else if (n < 16) v[n++] = NaN; } est = m = fr = e = 0; neg = dig = eneg = ruim = false; };
  for (let o = ini; o < fonte.tam && !pare; o += LOTE) {
    const b = await fonte.ler(o, Math.min(LOTE, fonte.tam - o)); if (!b.length) break;
    for (let i = 0; i < b.length; i++) { const c = b[i];
      if (c >= 48 && c <= 57) { if (!est) est = 1; if (est === 3) e = e * 10 + c - 48; else { dig = true; if (m < 9e14) { m = m * 10 + c - 48; if (est === 2) fr++; } else if (est === 1) fr--; } }
      else if (c === 46) est = 2; else if (c === 45) { if (est === 3) eneg = true; else { neg = true; est ||= 1; } } else if (c === 43) est ||= 1; else if ((c === 101 || c === 69) && dig && est < 3) est = 3;
      else if (c === 32 || c === 9 || c === 44 || c === 59) fecha(); else if (c === 10 || c === 13) { fecha(); if (n) { if (linha(v, Math.min(n, 16)) === false) { pare = true; break; } n = 0; } } else { est ||= 1; ruim = true; } }
    passo((o + b.length) / fonte.tam);
  } fecha(); if (n && !pare) linha(v, Math.min(n, 16));
}
export async function texto(fonte, { poe, passo, ini = 0, max = Infinity, col, escaneamento, total }) {
  const M = 100000, X = new Float64Array(M), Y = new Float64Array(M), Z = new Float64Array(M), C = new Uint8Array(M * 3), I = new Float32Array(M); let k = 0, feito = 0, est = col; const solta = () => { if (k) poe(1, k, X, Y, Z, est.rgb ? C : null, est.i >= 0 ? I : null); k = 0; };
  if (!col) { // descobre as colunas pelas primeiras linhas
    const am = await fonte.ler(0, Math.min(1 << 18, fonte.tam)), L = []; await numeros({ tam: am.length, ler: async () => am }, 0, (v, n) => { if (n >= 3 && [0, 1, 2].every(i => v[i] === v[i])) L.push([...v.subarray(0, n)]); return L.length < 400; }, () => {}); if (L.length > 1 && am.length < fonte.tam) L.pop(); if (!L.length) throw erro('o arquivo não tem pontos para mostrar.');
    const cont = {}; for (const l of L) cont[l.length] = (cont[l.length] || 0) + 1; const n = +Object.entries(cont).sort((a, b) => b[1] - a[1])[0][0], S = L.filter(l => l.length === n), byte = i => S.every(l => l[i] >= 0 && l[i] <= 255 && Number.isInteger(l[i])), tri = i => i + 2 < n && byte(i) && byte(i + 1) && byte(i + 2);
    est = { x: 0, y: 1, z: 2, n, rgb: n >= 7 && tri(4) ? [4, 5, 6] : n >= 6 && tri(3) ? [3, 4, 5] : null, i: -1 }; est.i = n === 4 || n === 7 ? 3 : -1; if (est.i >= 0 && est.rgb?.includes(est.i)) est.i = -1; { let q = 0; for (const c of am) if (c === 10) q++; total(Math.max(1, Math.round(fonte.tam / am.length * Math.max(q, 1))), true); } escaneamento(1, '');
  }
  const min = Math.max(est.x, est.y, est.z) + 1; await numeros(fonte, ini, (v, n) => { if (n < min || (est.n && n !== est.n)) return feito < max; const x = v[est.x], y = v[est.y], z = v[est.z]; feito++; if (!(x === x && y === y && z === z)) return feito < max; X[k] = x; Y[k] = y; Z[k] = z; if (est.rgb) for (let j = 0; j < 3; j++) C[k * 3 + j] = v[est.rgb[j]]; if (est.i >= 0) I[k] = v[est.i]; if (++k === M) solta(); return feito < max; }, passo); solta();
}
export async function ptx(fonte, { poe, passo, escaneamento, total }) {
  const M = 100000, X = new Float64Array(M), Y = new Float64Array(M), Z = new Float64Array(M), C = new Uint8Array(M * 3), I = new Float32Array(M); let k = 0, ns = 0, est = 0, nl = 0, falta = 0, cor = false, T = []; total(Math.round(fonte.tam / 32), true); const solta = () => { if (k) poe(ns, k, X, Y, Z, cor ? C : null, cor ? null : I); k = 0; };
  await numeros(fonte, 0, (v, n) => {
    if (est === 0) { if (nl++ === 0) falta = v[0]; else { falta *= v[0]; nl = 0; est = 1; T = []; if (!(falta > 0) || !Number.isFinite(falta)) throw invalido('PTX'); } return; }
    if (est === 1) { if (++nl > 4) T.push([v[0], v[1], v[2]]); if (nl === 8) { est = 2; nl = 0; solta(); escaneamento(++ns, ''); cor = false; } return; }
    if (n >= 3 && (v[0] || v[1] || v[2])) { const [a, b, c] = v; for (const [o, j] of [[X, 0], [Y, 1], [Z, 2]]) o[k] = a * T[0][j] + b * T[1][j] + c * T[2][j] + T[3][j]; I[k] = v[3]; if (n >= 7) { cor = true; C[k * 3] = v[4]; C[k * 3 + 1] = v[5]; C[k * 3 + 2] = v[6]; } if (++k === M) solta(); } if (--falta <= 0) { solta(); est = 0; nl = 0; }
  }, passo); solta();
}
