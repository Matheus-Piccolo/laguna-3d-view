// Leitura de arquivos do Navisworks (.nwd e .nwc) sem o Navisworks.
// Portado para JavaScript a partir do NwcIO (https://github.com/IOExtend/NwcIO), Copyright (c) 2026 mahach666, licença MIT.
const te = new TextDecoder('utf-8');
const pad4 = n => (n + 3) & ~3;
export class Bad extends Error {}

/* ---------- textos e propriedades guardados uma vez só ---------- */
// Um NWD repete os mesmos nomes milhões de vezes. Cada texto diferente é guardado uma vez, e as propriedades ficam em
// colunas numéricas, fora da área de objetos do JavaScript, que o Chromium limita a 4 GB por processo.
class Texts {
  constructor() { this.list = []; this.len = 0; this.tab = new Uint32Array(1 << 12); this.hash = new Uint32Array(1 << 11); this.at = new Map(); }
  get(b, s, n) { // texto UTF-8 em b[s, s+n)
    let h = 2166136261 ^ n; for (let i = s; i < s + n; i++) h = Math.imul(h ^ b[i], 16777619); h = (h ^ h >>> 15) >>> 0; let m = this.tab.length - 1, k = h & m;
    for (let q; (q = this.tab[k]); k = (k + 1) & m) if (this.hash[q - 1] === h && this.same(this.list[q - 1], b, s, n)) return this.list[q - 1];
    const t = te.decode(b.subarray(s, s + n)); if (this.len === this.hash.length) { const x = new Uint32Array(this.len * 2); x.set(this.hash); this.hash = x; } this.list.push(t); this.hash[this.len++] = h; this.tab[k] = this.len;
    if (this.len * 2 > this.tab.length) { this.tab = new Uint32Array(this.tab.length * 2); m = this.tab.length - 1; for (let i = 0; i < this.len; i++) { k = this.hash[i] & m; while (this.tab[k]) k = (k + 1) & m; this.tab[k] = i + 1; } }
    return t;
  }
  same(t, b, s, n) { if (t.length === n) { for (let i = 0; i < n; i++) if (t.charCodeAt(i) !== b[s + i]) return false; return true; } if (t.length > n) return false; return te.decode(b.subarray(s, s + n)) === t; }
}
class Column { constructor(T) { this.a = new T(4096); this.n = 0; } push(x) { if (this.n === this.a.length) { const b = new this.a.constructor(this.n * 2); b.set(this.a); this.a = b; } this.a[this.n++] = x; } }
class Props {
  constructor() { this.ids = new Map(); this.vals = []; this.key = new Column(Uint32Array); this.cls = new Column(Uint32Array); this.type = new Column(Uint8Array); this.val = new Column(Float64Array); }
  id(v) { let i = this.ids.get(v); if (i === undefined) { this.ids.set(v, (i = this.vals.length)); this.vals.push(v); } return i; }
  add(k, t, v, c) { this.key.push(this.id(k)); this.cls.push(this.id(c)); if (v === null || v === undefined) { this.type.push(t | 128); this.val.push(0); } else if (typeof v === 'number') { this.type.push(t); this.val.push(v); } else { this.type.push(t | 64); let i; if (typeof v === 'string') i = this.id(v); else { i = this.vals.length; this.vals.push(v); } this.val.push(i); } }
  row(i) { const t = this.type.a[i], v = this.val.a[i]; return [this.vals[this.key.a[i]], t & 63, t & 128 ? null : t & 64 ? this.vals[v] : v, this.vals[this.cls.a[i]]]; }
}
export class Tab { // uma aba de propriedades; as linhas são montadas só quando alguém pede
  constructor(store, n, i, from, len) { this.store = store; this.n = n; this.i = i; this.from = from; this.len = len; }
  get p() { const o = new Array(this.len); for (let i = 0; i < this.len; i++) o[i] = this.store.row(this.from + i); return o; }
}

/* ---------- leitor de objetos serializados ---------- */
export class Reader {
  constructor(data, seg, pos = 0, first = 100, texts = null) { this.texts = texts; this.b = data; this.v = new DataView(data.buffer, data.byteOffset, data.byteLength); this.seg = seg; this.pos = pos; this.first = first; this.cls = []; this.body = []; this.depth = 0; }
  get next() { return this.first + this.cls.length; }
  fail(m) { return new Bad(`${this.seg} @${this.pos}: ${m}`); }
  save() { return [this.pos, this.cls.length, this.depth]; }
  restore([p, n, d]) { this.pos = p; this.cls.length = n; this.body.length = n; this.depth = d; }
  peek(o = 0) { if (this.b.length - this.pos - o < 4) throw this.fail('fim dos dados'); return this.v.getInt32(this.pos + o, true); }
  i32() { if (this.b.length - this.pos < 4) throw this.fail('fim dos dados'); const x = this.v.getInt32(this.pos, true); this.pos += 4; return x; }
  f32() { if (this.b.length - this.pos < 4) throw this.fail('fim dos dados'); const x = this.v.getFloat32(this.pos, true); this.pos += 4; return x; }
  align() { if (this.pos % 8 === 4 && this.i32() !== 0) throw this.fail('alinhamento'); }
  f64() { this.align(); if (this.b.length - this.pos < 8) throw this.fail('fim dos dados'); const x = this.v.getFloat64(this.pos, true); this.pos += 8; return x; }
  i64() { this.align(); if (this.b.length - this.pos < 8) throw this.fail('fim dos dados'); const x = this.v.getBigInt64(this.pos, true); this.pos += 8; return x; }
  skipPad(n) { if (n < 0 || pad4(n) > this.b.length - this.pos) throw this.fail('comprimento inválido'); for (let i = this.pos + n, e = this.pos + pad4(n); i < e; i++) if (this.b[i]) throw this.fail('preenchimento'); this.pos += pad4(n); }
  str() {
    const n = this.i32(); if (n === -1) return null; const s = this.pos; this.skipPad(n);
    if (this.texts) return this.texts.get(this.b, s, n);
    if (n < 40) { let o = ''; for (let i = s; i < s + n; i++) { const c = this.b[i]; if (c > 127) return te.decode(this.b.subarray(s, s + n)); o += String.fromCharCode(c); } return o; }
    return te.decode(this.b.subarray(s, s + n));
  }
  skipStr() { const n = this.i32(); if (n !== -1) this.skipPad(n); }
  count(min) { const n = this.i32(); if (n < 0 || n * min > this.b.length - this.pos) throw this.fail(`contagem ${n}`); return n; }
  doubles(n) { while (n--) this.f64(); }
  words(...w) { if (w.length * 4 > this.b.length - this.pos) return false; for (let i = 0; i < w.length; i++) if (this.v.getInt32(this.pos + i * 4, true) !== w[i]) return false; return true; }
  isPtr(c) {
    if (this.b.length - this.pos < 8) return false; const l = this.peek(), n = this.peek(4);
    if (l === this.next) return n === c; if (l !== 1 || n < this.first || n >= this.next) return false;
    return this.body[n - this.first] !== undefined && this.cls[n - this.first] === c;
  }
  ptr(allowed, read, nul = true) {
    const l = this.i32(); if (l === 0) { if (nul) return null; throw this.fail('ponteiro nulo'); }
    if (l === 1) { const k = this.i32() - this.first; if (k < 0 || k >= this.cls.length || this.body[k] === undefined || !allowed.includes(this.cls[k])) throw this.fail('referência inválida'); return this.body[k]; }
    if (l !== this.next) throw this.fail(`ponteiro ${l}, esperado ${this.next}`);
    const c = this.i32(); if (!allowed.includes(c)) throw this.fail(`classe ${c} fora do lugar`); if (this.depth >= 256) throw this.fail('aninhamento');
    const k = this.cls.length; this.cls.push(c); this.body.push(undefined); this.depth++; const g = this.reg; if (g) g.ini[k] = this.pos; const r = read(c); if (g) { g.fim[k] = this.pos; g.ate[k] = this.next; } this.depth--; this.body[k] = r; return r;
  }
  end(a = 8) { if (this.b.length !== Math.ceil(this.pos / a) * a) throw this.fail('sobram dados'); for (let i = this.pos; i < this.b.length; i++) if (this.b[i]) throw this.fail('sobram dados'); }
}

/* ---------- contêiner ---------- */
const MARK = [...'#LcUStream'].map(c => c.charCodeAt(0));
const isMark = (b, i) => MARK.every((c, k) => b[i + k] === c);
async function parseDirectory(b, at, inflate) {
  let p = at; while (p < b.length && b[p] !== 10) p++; const head = te.decode(b.subarray(at, p)); p++;
  for (let e = Math.min(b.length, p + 64); p < e && !(b[p] === 0x78 && [1, 0x5e, 0x9c, 0xda].includes(b[p + 1])); p++); const ini = p;
  let d; try { d = await inflate(b.subarray(p), true); } catch { return null; }
  if (d.length < 8) return null; const v = new DataView(d.buffer, d.byteOffset, d.byteLength), n = v.getInt32(4, true); if (v.getInt32(0, true) !== -1 || n < 0 || n > (d.length - 8) / 32) return null;
  const out = []; p = 8;
  for (let i = 0; i < n; i++) {
    const l = v.getInt32(p, true); p += 4; if (l < 0 || p + pad4(l) + 28 > d.length) return null; const name = te.decode(d.subarray(p, p + l)); p += pad4(l);
    const flags = v.getInt32(p, true); p += 4; if (p % 8 === 4) p += 4;
    out.push({ name, key: name.slice(name.lastIndexOf('\\') + 1), flags, off: Number(v.getBigInt64(p, true)), len: Number(v.getBigInt64(p + 8, true)), a: v.getInt32(p + 16, true), b: v.getInt32(p + 20, true) }); p += 24;
  }
  return { entries: out, cab: b.slice(at, ini), version: Number((/ [\w.]+:(\d+)/.exec(head) || [])[1]) || null };
}
// O índice fica no fim do arquivo, depois do penúltimo marcador
async function directory(b, inflate) {
  if (!isMark(b, 0)) throw new Bad('assinatura');
  for (let i = b.length - 10; i > 0; i--) if (b[i] === 35 && isMark(b, i)) { const d = await parseDirectory(b, i, inflate); if (d && d.entries.length) return d; }
  return null;
}
async function chunked(b, e, inflate, onChunk = () => {}) { // [prefixo de 4 bytes][blocos][tabela]
  const end = e.off + e.len, toc = await inflate(b.subarray(end - e.b, end)), v = new DataView(toc.buffer, toc.byteOffset, toc.byteLength), geo = e.key === 'LcOpNwdGeometry';
  const n = v.getInt32(geo ? 4 : 0, true), base = geo ? 8 : 4, parts = []; let p = e.off + e.a; if (n < 0 || base + n * 4 > toc.length) throw new Bad('tabela de blocos');
  for (let i = 0; i < n; i++) { const l = v.getInt32(base + i * 4, true); if (l <= 0 || p + l > end) throw new Bad('tabela de blocos'); parts.push(b.subarray(p, p + l)); p += l; }
  const out = new Array(n); let k = 0, done = 0;
  await Promise.all(Array.from({ length: 6 }, async () => { while (k < n) { const i = k++; out[i] = await inflate(parts[i]); onChunk(++done / n); } }));
  return { out, toc, v, n };
}

/* ---------- materiais ---------- */
const NONE = {}; // objeto lido e descartado
function materialJson(r) {
  r.skipStr(); r.skipStr(); const n = r.count(12);
  for (let i = 0; i < n; i++) { r.skipStr(); const e = r.i32(); if (e !== 0 && e !== 1) throw r.fail('material'); r.skipStr(); if (e) { r.skipStr(); r.skipPad(Number(r.i64())); } }
  return NONE;
}
function schema(r, read) { r.skipStr(); r.skipStr(); r.skipStr(); r.ptr([183], read); return NONE; }
function asset(r, read) {
  r.skipStr(); r.skipStr(); const n = r.count(24);
  for (let i = 0; i < n; i++) {
    const t = r.i32(); r.i32(); r.skipStr(); const ch = r.count(t === 9 || t === 15 ? 8 : 0); r.i32(); const cn = r.count(8); for (let j = 0; j < cn; j++) r.ptr([182], read, false);
    if (t === 2 || t === 6 || t === 16) r.i32(); else if (t === 4) r.doubles(4); else if (t === 8) r.f64(); else if (t === 9) r.doubles(ch); else if (t === 10 || t === 12) r.skipStr();
    else if (t === 15) { r.i32(); for (let j = 0; j < ch; j++) { r.i32(); r.skipStr(); } } else if (t !== 11) throw r.fail(`propriedade de material ${t}`);
  }
  r.ptr([183], read); r.skipPad(16); for (let k = 0; k < 3; k++) { const m = r.count(4); for (let i = 0; i < m; i++) r.skipStr(); } r.skipStr(); r.skipStr(); r.skipStr(); return NONE;
}
class Shared { // materiais compartilhados por índice
  constructor(d) { this.d = d; this.v = new DataView(d.buffer, d.byteOffset, d.byteLength); this.n = d.length >= 4 ? this.v.getInt32(0, true) : 0; }
  has(i) { return i >= 0 && i < this.n; }
  try(r) {
    const i = r.peek(); if (i < 1 || r.isPtr(185)) return false; if ((i === 1 || i >= 100) && !this.has(i)) return false; r.i32();
    if (!this.e) { const q = new Reader(this.d, 'SharedNodes'), n = q.count(4); this.e = []; for (let k = 0; k < n; k++) this.e.push(q.ptr([102, 185], c => { if (c === 185) { materialJson(q); return 185; } q.skipStr(); q.f64(); for (let j = 0; j < 4; j++) q.i32(); return 102; })); }
    if (i >= this.e.length || this.e[i] === 102) throw r.fail('material compartilhado'); return true;
  }
}

/* ---------- unidade ---------- */
const UNITS = [1, .01, .001, .3048, .0254, .9144, 1000, 1609.344, 1e-6, .0000254, 2.54e-8];
const loaderAt = (b, p) => { if (p + 4 > b.length) return null; const n = b[p] | b[p + 1] << 8 | b[p + 2] << 16 | b[p + 3] << 24; if (n < 6 || n > 64 || n > b.length - p - 4) return null; const s = te.decode(b.subarray(p + 4, p + 4 + n)); return /^(LcNwcLoaderPlugin:|lcodp|nwexport)\w+$/.test(s) ? s : null; };
function partitionUnit(d) {
  const found = new Set();
  for (let p = Math.max(0, (d.length - 65536 + 3) & ~3); p <= d.length - 12; p += 4) {
    if (!loaderAt(d, p)) continue;
    try { const r = new Reader(d, 'partição', p); r.str(); const ver = r.i32(), u = r.i32(), a = r.i32(); if (ver <= 0 || (a !== 0 && a !== 1)) continue; r.doubles(6); r.i32(); r.skipStr(); r.i32(); r.skipStr(); r.doubles(7); r.i32(); r.i32(); r.end(); found.add(u); } catch (e) { if (!(e instanceof Bad)) throw e; }
  }
  return found.size === 1 ? UNITS[[...found][0]] ?? null : null;
}

/* ---------- árvore e propriedades ---------- */
const TOP = [53, 32], TOP0 = [22, 53, 32], ATTR = [86, 31, 40, 41, 39, 79, 200, 66, 97], ROOTC = [86, 79, 66, 70, 76, 92, 97, 98, 180], KNOWN = [53, 22, 32, 52, 86, 31, 40, 41, 39, 79, 200, 185], ASSET = [182, 185], LIGHT = [27, 28, 29];
const DROP = { drop: 1 };
export class Tree {
  constructor(r, guids, props, shared, store = new Props(), names = new Map()) { this.store = store; this.names = names; this.r = r; this.guids = guids; this.props = props; this.shared = shared; this.read = c => this.body(c); this.units = []; this.cont = 'tail'; }
  stream() {
    const r = this.r; let k = 0; const flat = r.words(100) && r.peek(4) > 0 && r.peek(8) === 101 && r.peek(12) === 32 && !this.props?.length;
    if (!flat) { k = r.count(4); this.left = []; for (let i = 0; i < k; i++) this.left.push(r.count(0)); }
    this.k = k; this.si = 0; this.taken = 0; if (r.i32() !== r.next) throw r.fail('raiz'); r.cls.push(0); r.body.push(undefined);
    this.topC = k ? TOP : TOP0; const top = this.nodes(this.topC, true); if (r.i32() !== 1) throw r.fail('fim da árvore'); return top;
  }
  take() { // atributos guardados fora da árvore, na mesma ordem dos espaços nulos
    while (this.si < this.k && this.taken === this.left[this.si]) { this.si++; this.taken = 0; this.cur = null; }
    if (this.si >= this.k || !(this.cur || this.props?.[this.si])) throw this.r.fail('propriedade sem origem');
    if (!this.cur) { this.cur = new Tree(new Reader(this.props[this.si], 'propriedades', 0, 100, this.r.texts), 0, null, null, this.store, this.names); this.props[this.si] = null; if (this.notas) { this.cur.r.reg = { ini: [], fim: [], ate: [] }; this.notas.leit[this.si] = this.cur; } }
    if (this.notas) this.notas.raizes.push(this.si, this.cur.r.pos); this.taken++; return this.cur.r.ptr(ROOTC, this.cur.read, false);
  }
  body(c) {
    const r = this.r;
    switch (c) {
      case 53: case 22: case 32: return this.node(c);
      case 52: { const d = r.str(), i = r.str(); let m = this.names.get(d); if (!m) this.names.set(d, (m = new Map())); let o = m.get(i); if (!o) m.set(i, (o = { d, i })); return o; }
      case 86: return this.tab();
      case 31: { const m = { mat: r.str() || '' }; if (r.isPtr(52)) { this.user(); r.i32(); r.doubles(14); } else r.doubles(15); return m; }
      case 40: case 41: case 39: { const n = r.str(); if (n === null && r.isPtr(52)) this.user(); else r.i32(); r.i32(); r.doubles(c === 40 ? 3 : c === 41 ? 7 : 12); if (c === 39) r.i32(); return DROP; }
      case 79: { r.skipStr(); r.i32(); r.i32(); const n = r.count(16); for (let i = 0; i < n; i++) { r.skipStr(); r.skipStr(); r.ptr(this.props ? KNOWN : [52], this.read); r.doubles(3 * r.count(24)); } return DROP; }
      case 200: {
        r.skipStr(); const x = r.i32(), y = r.i32(); const z = x === 0 && y === 0 ? r.peek() : 9;
        if (x === 0 && y === 0 && (z === -1 || z === 0 || r.words(1, 0) || r.words(1, r.next, 53))) r.i32();
        else if (r.isPtr(182) || !this.shared?.try(r)) r.ptr(ASSET, this.read, false); return DROP;
      }
      case 182: return asset(r, this.read); case 183: return schema(r, this.read); case 185: return materialJson(r);
      case 66: { if (r.str() !== null) throw r.fail('identificador'); const k = this.user(); r.i32(); return { n: k.d || '', i: k.i, p: [[k.d || '', 4, String(r.i64()), k.i]] }; }
      case 70: { const s = r.str(), k = this.user(); r.i32(); return { n: k.d || '', i: k.i, p: [[k.d || '', 4, s, k.i]] }; }
      case 76: { const n = r.str(), k = this.user(); r.i32(); const s = r.str(), l = n ?? k.d ?? ''; return { n: l, i: k.i, p: [[l, 4, s, k.i]] }; }
      case 92: r.skipStr(); r.ptr([52], this.read); r.i32(); r.i32(); for (let i = 0; i < 4; i++) r.skipStr(); r.i64(); r.i64(); for (let i = 0; i < 4; i++) r.skipStr(); return DROP;
      case 97: { r.skipStr(); r.i32(); r.i32(); for (let l = 0; l < 5; l++) { const g = r.count(8); for (let i = 0; i < g; i++) { r.skipStr(); const f = r.count(12); for (let j = 0; j < f; j++) { r.skipStr(); const t = r.i32(); if (t === 3) r.f64(); else if (t === 7) r.doubles(3); else if (t === 10) r.skipStr(); else throw r.fail(`aparência ${t}`); } } } return DROP; }
      case 98: { r.str(); r.i32(); r.i32(); r.i32(); const n = r.str() || '', k = r.count(32), p = []; for (let i = 0; i < k; i++) { const f = r.str() || ''; r.i32(); p.push([f, 12, [r.f64(), r.f64(), r.f64()], null]); } return { n, i: null, p }; }
      case 180: r.skipStr(); for (let i = 0; i < 6; i++) r.i32(); return DROP;
      case 27: case 28: case 29: return this.light(c);
    }
    throw r.fail(`classe ${c}`);
  }
  user() { return this.r.ptr([52], this.read, false); }
  tab() {
    const r = this.r, n = r.str(), u = this.user(); r.i32(); const k = r.count(12), S = this.store, from = S.key.n;
    for (let i = 0; i < k; i++) { const key = this.user(), t = r.i32(); S.add(key.d || '', t, this.value(t), key.i); }
    return new Tab(S, n ?? u.d ?? '', u.i, from, k);
  }
  value(t) {
    const r = this.r;
    switch (t) {
      case 0: return null; case 1: case 6: case 7: case 10: case 11: return r.f64(); case 2: case 3: return r.i32(); case 4: case 9: return r.str(); case 5: return Number(r.i64());
      case 8: return this.user().d; case 12: return [r.f64(), r.f64(), r.f64()]; case 13: return [r.f64(), r.f64()]; case 15: return String(r.i64());
    }
    throw r.fail(`tipo de propriedade ${t}`);
  }
  nodes(allowed, top) {
    const r = this.r, n = r.count(8), out = [], was = this.cont;
    for (let i = 0; i < n; i++) { this.cont = top ? (i + 1 < n ? 'top' : 'tail') : i + 1 < n ? 'child' : 'parent'; this.naArvore = true; out.push(r.ptr(allowed, this.read, false)); }
    this.cont = was; return out;
  }
  node(c) {
    const r = this.r, pid = r.next - 1, N = this.notas && this.naArvore ? this.notas : null; this.naArvore = false; if (N) N.nos.push(pid); if (c === 32) r.skipStr();
    const name = r.str(), u = r.ptr([52], this.read, c === 53 && !!name), hid = (r.i32() & 1) !== 0, x = r.i32(), n = r.count(4); if (x < 0 || x > this.guids) throw r.fail('índice de elemento');
    let tabs = null, mat; const r0 = N && N.raizes.length / 2, no = N && N.nos.length - 1;
    for (let i = 0; i < n; i++) { const a = r.ptr(ATTR, this.read) || this.take(); if (a instanceof Tab || a.p) (tabs ||= []).push(a); else if (a.mat !== undefined) mat ??= a.mat; }
    if (N) { N.r0[no] = r0; N.r1[no] = N.raizes.length / 2; }
    const kids = c === 53 ? this.nodes([22, 53]) : c === 32 ? this.nodes(TOP0) : null; if (c === 32) this.trailer(pid);
    return { c, name: name || '', type: u?.d || '', cls: u?.i || '', hid, x, tabs, mat, kids };
  }
  /* luzes e metadados de cada arquivo anexado; o formato é ambíguo e pede tentativas */
  nextLight() { const r = this.r; return r.isPtr(27) || r.isPtr(28) || r.isPtr(29); }
  nextMeta() { return loaderAt(this.r.b, this.r.pos + 28) !== null; }
  light(c) {
    const r = this.r, id = r.next - 1, mk = r.i32();
    if (c === 27) {
      if (mk !== 1) throw r.fail('luz'); const p = r.peek(), has = p !== -1 && p !== 0 && p !== 1;
      if (!has) r.i32(); else if ((!this.useShared && r.isPtr(182)) || !this.shared?.try(r)) r.ptr(ASSET, this.read, false);
      r.doubles(12); if (!(this.more ? this.nextLight() : this.nextMeta())) r.f64(); return DROP;
    }
    if (mk !== 0 && mk !== 1) throw r.fail('luz'); if ((!this.useShared && r.isPtr(182)) || !this.shared?.try(r)) r.ptr(ASSET, this.read, false);
    let n = c === 28 ? 16 : 21; const max = n + 1; r.doubles(n);
    for (; !(this.more ? this.nextLight() || r.words(1, id) : this.nextMeta()); n++) { if (n === max) throw r.fail('luz'); r.f64(); } return DROP;
  }
  ambiguous() { const r = this.r, i = r.next; if (!this.shared || r.pos % 8 || !this.shared.has(i + 1)) return false; return r.words(i, 27, 1, i + 1, 182) || [28, 29].some(c => r.words(i, c, 0, i + 1, 182) || r.words(i, c, 1, i + 1, 182)); }
  atEnd(pid) {
    const r = this.r;
    if (this.cont === 'tail') { if (!r.words(1) || r.b.length !== Math.ceil((r.pos + 4) / 8) * 8) return false; for (let i = r.pos + 4; i < r.b.length; i++) if (r.b[i]) return false; return true; }
    if (this.cont === 'parent') { if (!r.words(2)) return false; const s = r.save(); r.i32(); let t = false; try { t = r.i32() === 0 || this.nextLight(); } catch { /* não é */ } r.restore(s); return t; }
    return r.words(1, pid) || (this.cont === 'child' ? TOP0 : this.topC).some(c => r.isPtr(c));
  }
  meta(pid) {
    const r = this.r; r.doubles(3); r.i32(); const ld = r.str(); r.i32(); const u = r.i32(); r.i32(); r.doubles(6); r.i32(); r.skipStr(); r.i32(); r.skipStr(); r.doubles(7);
    this.lastUnit = [ld, UNITS[u]]; if (r.i32() === 0 && this.atEnd(pid)) return; r.i32();
  }
  trailer(pid) {
    const r = this.r; if (r.i32() !== 2) throw r.fail('fim da partição'); const n = r.count(8), start = r.save(); let i = 0, first = false, retry = false, slots = 2 * n, alts = null, err = null;
    for (;;) {
      try {
        for (; i < n; i++) {
          slots--; const amb = this.ambiguous(); if (amb && !retry) (alts ||= []).push([i, r.save()]);
          this.useShared = amb && (retry ? !first : first); retry = false; this.more = i + 1 < n; r.ptr(LIGHT, this.read, false); if (this.useShared && this.more && !this.nextLight()) throw r.fail('luz');
        }
        this.meta(pid); if (alts && !this.atEnd(pid)) throw r.fail('metadados'); this.units.push(this.lastUnit); return;
      } catch (e) {
        if (!(e instanceof Bad) || !alts) throw e; err ||= e; if (!alts.length) throw err;
        if (slots <= 0) { if (first) throw err; first = true; slots = 2 * n; alts = []; i = 0; r.restore(start); continue; }
        const a = alts.pop(); i = a[0]; r.restore(a[1]); retry = true;
      }
    }
  }
}

/* ---------- fragmentos: onde e com que cor cada malha aparece ---------- */
export function lerFrag(r, shared, version, legacy) {
  const fin = x => { if (!Number.isFinite(x)) throw r.fail('número inválido'); return x; }, f = () => fin(r.f64()), g = () => fin(r.f32());
  const assetRef = () => { let inl = false; if (r.isPtr(182) || !shared?.try(r)) { inl = r.peek() === r.next; r.ptr(ASSET, read); } return inl; };
  const read = c => {
    switch (c) {
      case 13: { r.f64(); r.i32(); r.i32(); r.i32(); const seq = r.i32(), pose = r.ptr([14, 15, 16, 17], read), look = r.ptr([55], read, false), geo = r.ptr([93], read, false); return { seq, pose: pose || { t: geo.c }, look, rec: geo.rec - 1 }; }
      case 14: return { t: [f(), f(), f()] };
      case 15: case 16: { const t = [f(), f(), f()], q = [f(), f(), f(), f()], s = c === 16 ? f() : 1, l = Math.hypot(...q) || 1; return { t, q: q.map(x => x / l), s }; }
      case 17: { const m = []; for (let i = 0; i < 3; i++) { m.push(g(), g(), g()); r.f32(); } r.f32(); return { t: [f(), f(), f()], m }; }
      case 55: {
        const fl = r.i32();
        if (legacy) { const k = r.ptr([54], read, false); if (!(fl & 32)) return k; const inl = assetRef(); if (fl === 0x71) r.i32(); if ((fl === 0x61 && (r.peek() === 0 || r.words(1, r.next, 93))) || (inl && r.words(0, r.next, 93))) r.i32(); return k; }
        const k = fl & 1 ? r.ptr([54], read, false) : [.698, .7216, .749, 1]; if (fl & 32) assetRef(); for (const b of [64, 2, 4]) if (fl & b) r.i32(); if (fl & (version >= 405 ? 8 : 2)) r.i32(); return k;
      }
      case 54: { const v = []; for (let i = 0; i < 14; i++) v.push(g()); return [v[3], v[4], v[5], 1 - v[13]]; }
      case 93: { for (let i = 0; i < 6; i++) g(); const c0 = [f(), f(), f()]; r.f32(); r.i32(); return { c: c0, rec: r.i32() }; }
      case 182: return asset(r, read); case 183: return schema(r, read); case 185: return materialJson(r);
    }
  };
  return read;
}
function fragments(d, shared, version, legacy, notas) {
  const r = new Reader(d, 'fragmentos'); if (notas) { r.reg = { ini: [], fim: [], ate: [] }; notas.frag = { r, legacy }; } const read = lerFrag(r, shared, version, legacy);
  const n = r.count(52); if (d.length >= 16 && r.peek() === 0 && r.peek(4) === 100 && r.peek(8) === 13) r.i32();
  const out = new Array(n); for (let i = 0; i < n; i++) out[i] = r.ptr([13], read, false); return out;
}

/* ---------- geometria ---------- */
const AX = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
class Rec {
  constructor(b) { this.b = b; this.v = new DataView(b.buffer, b.byteOffset, b.byteLength); this.p = 0; }
  bad(m) { return new Bad(`${m} +${this.p}`); }
  i32() { if (this.b.length - this.p < 4) throw this.bad('fim'); const x = this.v.getInt32(this.p, true); this.p += 4; return x; }
  f32() { if (this.b.length - this.p < 4) throw this.bad('fim'); const x = this.v.getFloat32(this.p, true); this.p += 4; if (!Number.isFinite(x)) throw this.bad('número'); return x; }
  need(x) { if (this.i32() !== x) throw this.bad(`esperado ${x}`); }
  byte() { if (this.p >= this.b.length) throw this.bad('fim'); return this.b[this.p++]; }
  pad(a) { while (this.p % a) if (this.byte()) throw this.bad('preenchimento'); }
  skip(n) { if (n < 0 || n > this.b.length - this.p) throw this.bad('fim'); this.p += n; }
  end(a = 8) { this.pad(a); if (this.p !== this.b.length) throw this.bad('sobram dados'); }
  skipBits(n, w) { const bits = n * w, words = Math.ceil(bits / 32); if (words > (this.b.length - this.p) / 4) throw this.bad('fim'); const u = bits % 32; if (u && this.v.getUint32(this.p + 4 * (words - 1), true) & (0xffffffff >>> u)) throw this.bad('bits'); this.p += words * 4; }
  bits(base, bit, w) { // campo de até 32 bits, do mais alto para o mais baixo em palavras de 32
    if (!w) return 0; const at = base + (Math.floor(bit / 32)) * 4, sh = bit % 32, hi = this.v.getUint32(at, true), room = 32 - sh;
    if (w <= room) return w === 32 ? hi : (hi >>> (room - w)) & ((2 ** w - 1) >>> 0);
    const lo = this.v.getUint32(at + 4, true), k = w - room, top = hi & (2 ** room - 1); return (top >>> 0) * 2 ** k + (lo >>> (32 - k));
  }
  packed(n, w) { const s = this.p; this.skipBits(n, w); const o = new Uint32Array(n); for (let i = 0; i < n; i++) o[i] = this.bits(s, i * w, w); return o; }
  tokens(count, fresh, axes) {
    if (count < 0 || count > 64 * (this.b.length - this.p)) throw this.bad('códigos'); const o = new Int32Array(count); let n = 0, nx = 0; const back = d => { if (d < 1 || d > n) throw this.bad('distância'); return o[n - d]; };
    while (n < count) {
      const b = this.byte();
      if (b <= 0x3f) { if (n + b + 1 > count) throw this.bad('códigos'); for (let i = 0; i <= b; i++) o[n++] = nx++; } else if (b <= 0x7f) { o[n] = back(b - 0x40); n++; }
      else if (b <= 0xbf) { const k = b - 0x7f; if (!n || n + k > count) throw this.bad('códigos'); o.fill(o[n - 1], n, n + k); n += k; } else if (axes && b >= 0xd0 && b <= 0xd5) o[n++] = 0xcf - b;
      else if (b >= 0xe0 && b <= 0xef) { o[n] = back((b & 15) << 8 | this.byte()); n++; } else if (b === 0xf0) { const l = this.byte() << 8 | this.byte(); if (l >= nx) throw this.bad('código'); o[n++] = l; } else throw this.bad('código');
    }
    if (nx !== fresh) throw this.bad('códigos novos'); this.pad(4); return o;
  }
}
const expand = (src, map, k) => { const o = new Float32Array(map.length * k); for (let i = 0; i < map.length; i++) for (let j = 0; j < k; j++) o[i * k + j] = src[map[i] * k + j]; return o; };
function strips(corners, lens, n) {
  const o = new Uint32Array(3 * (corners.length - 2 * lens.length)); let s = 0, k = 0;
  for (const l of lens) { for (let i = 0; i + 2 < l; i++) { const a = corners[s + i], b = corners[s + i + 1]; o[k++] = i % 2 ? b : a; o[k++] = i % 2 ? a : b; o[k++] = corners[s + i + 2]; } s += l; }
  return o;
}
const iota = n => { const o = new Int32Array(n); for (let i = 0; i < n; i++) o[i] = i; return o; };
const checkLens = (r, l, min, total) => { let s = 0; for (const x of l) { if (x < min) throw r.bad('faixa curta'); s += x; } if (s !== total) throw r.bad('faixas'); };
function floatPos(r, p1, compact) {
  if (p1 <= 0 || p1 > r.b.length) throw r.bad('vértices'); const p2 = r.i32(); if (p2 <= 0 || p2 % 3 || p2 > (r.b.length - r.p) / 4) throw r.bad('posições'); const n = p2 / 3; if (p1 < n || (compact && p1 !== n)) throw r.bad('posições');
  const pos = new Float32Array(p2); for (let i = 0; i < p2; i++) pos[i] = r.f32(); return p1 === n ? pos : expand(pos, r.tokens(p1, n, false), 3);
}
function quantPos(r, p1) {
  if (p1 > r.b.length) throw r.bad('vértices'); const fr = Math.fround, prec = r.f32(), g = []; if (prec <= 0) throw r.bad('precisão'); for (let i = 0; i < 6; i++) g.push(r.f32()); const w = [], st = [], mx = []; let tot = 0;
  for (let a = 0; a < 3; a++) { const e = fr(g[a + 3] - g[a]); if (!(e >= 0)) throw r.bad('faixa'); w[a] = r.byte(); if (w[a] > 32) throw r.bad('bits'); tot += w[a]; mx[a] = w[a] === 0 ? 0 : w[a] === 1 ? 1 : e === 0 ? 0xffffffff : Math.trunc(fr(e / prec)); if (w[a] > 1 && e && !(mx[a] >= 1)) throw r.bad('precisão'); st[a] = mx[a] ? fr(e / mx[a]) : 0; }
  r.pad(4); const m = r.i32(); if (m <= 0 || m > p1) throw r.bad('posições'); const base = r.p; r.skipBits(m, tot); const pos = new Float32Array(m * 3); let bit = 0;
  for (let k = 0; k < m; k++) for (let a = 0; a < 3; a++) { const c = r.bits(base, bit, w[a]); bit += w[a]; if (c > mx[a]) throw r.bad('posição'); pos[k * 3 + a] = g[a] + fr(fr(c) * st[a]); }
  return m === p1 ? pos : expand(pos, r.tokens(p1, m, false), 3);
}
function round(r, side) { // disco (tampa) ou lateral de cilindro
  const fl = r.i32(), sub = fl & 0xffff; if (sub > 7 || fl !== (side ? sub << 16 | sub : sub)) throw r.bad('cilindro'); const vec = () => [r.f32(), r.f32(), r.f32()], a = vec(), b = side ? vec() : a, u = vec(); let v = vec(); const R = r.f32(); r.end();
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], ax = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; if (!fl || R <= 0 || (side && !dot(ax, ax))) return null;
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (side && dot(n, ax) < 0) v = v.map(x => -x);
  const S = (sub < 4 ? 4 : 2) << sub, nv = side ? 2 * S : S + 1, pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), idx = new Uint32Array(S * (side ? 6 : 3));
  for (let i = 0; i < S; i++) {
    const t = 2 * Math.PI * i / S, c = Math.cos(t), s = Math.sin(t), j = (i + 1) % S;
    for (let k = 0; k < 3; k++) { const d = u[k] * c + v[k] * s; pos[i * 3 + k] = a[k] + d * R; nrm[i * 3 + k] = side ? d : n[k]; if (side) { pos[(i + S) * 3 + k] = b[k] + d * R; nrm[(i + S) * 3 + k] = d; } }
    idx.set(side ? [i, j, i + S, j, j + S, i + S] : [S, i, j], i * (side ? 6 : 3));
  }
  if (!side) { pos.set(a, S * 3); nrm.set(n, S * 3); } return { pos, nrm, idx };
}
function raw(r, cls, ver) {
  r.need(101); r.need(60); const n = r.i32(); if (n <= 0 || n > (r.b.length - r.p) / 12) throw r.bad('vértices'); const pos = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) pos[i] = r.f32(); let id = 102, nrm = null;
  let s = r.i32(); if (s) { if (s !== id++) throw r.bad('ordem'); r.need(61); r.need(n); r.skip(8 * n); }
  s = r.i32(); if (s) { if (s !== id++) throw r.bad('ordem'); const k = r.i32(); if (k !== 100 && k !== 59) throw r.bad('normais'); r.need(n); nrm = new Float32Array(n * 3); const p = r.p; r.skip((k === 100 ? 6 : 12) * n); for (let i = 0; i < n * 3; i++) nrm[i] = k === 100 ? r.v.getInt16(p + i * 2, true) : r.v.getFloat32(p + i * 4, true); r.pad(4); }
  s = r.i32(); if (s) { if (s !== id) throw r.bad('ordem'); r.need(58); r.i32(); r.need(n); r.skip(4 * n); }
  if (cls !== 94) return { skip: cls, pts: cls === 96 ? pos : null }; if (!nrm) throw r.bad('sem normais');
  const plain = c => { const z = ver >= 75 ? 2 : 4; if (c > (r.b.length - r.p) / z) throw r.bad('fim'); const o = new Int32Array(c); for (let i = 0; i < c; i++) { o[i] = z === 2 ? r.v.getUint16(r.p + i * 2, true) : r.v.getInt32(r.p + i * 4, true); if (o[i] < 0) throw r.bad('índice'); } r.p += z * c; r.pad(4); return o; };
  const c = r.i32(); if (c <= 0) throw r.bad('faixas'); const l = plain(c), k = ver >= 20 ? r.i32() : 0; if (k < 0) throw r.bad('cantos'); const q = k ? plain(k) : iota(n); for (const x of q) if (x >= n) throw r.bad('índice'); checkLens(r, l, 3, q.length); r.end(); return { pos, nrm, idx: strips(q, l) };
}
// Devolve { pos, nrm, idx } em coordenadas locais, null (sem superfície) ou { skip } para linhas, pontos e textos
function record(b, bits, compact, isRaw, ver) {
  const r = new Rec(b); r.need(100); const cls = r.i32(); if (compact && cls !== 94) throw r.bad('classe'); if (cls === 103 || cls === 181) return { skip: cls }; if (cls === 104 || cls === 105) return round(r, cls === 105); if (cls < 94 || cls > 96) throw r.bad(`classe ${cls}`);
  if (isRaw) return raw(r, cls, ver); r.need(101); r.need(60); let p1 = r.i32(), pos;
  if (p1 < 0 && p1 !== -2147483648 && !compact) pos = quantPos(r, (p1 = -p1)); else pos = floatPos(r, p1, compact);
  let id = 102, s = r.i32(), nrm = null; const uv = s !== 0;
  if (uv) {
    if (s !== id++) throw r.bad('ordem'); r.need(61); const n = r.i32();
    if (n === p1) { const f = r.i32(); if (f <= 0 || f % 2) throw r.bad('textura'); r.skip(4 * f); if (f / 2 !== p1) r.tokens(p1, f / 2, false); }
    else if (n === -p1) { r.skip(16); const w = r.i32(), m = r.i32(); if (w >>> 16 || m <= 0 || m > p1) throw r.bad('textura'); r.skipBits(m, (w & 255) + (w >> 8)); if (m !== p1) r.tokens(p1, m, false); } else throw r.bad('textura');
  }
  s = r.i32();
  if (s) {
    if (s !== id++) throw r.bad('ordem'); r.need(100); r.need(-p1); const pal = r.i32(); if (pal < 0 || pal > r.b.length) throw r.bad('normais'); const q = r.packed(3 * pal, bits), half = 2 ** (bits - 1), pn = new Float32Array(3 * pal); for (let i = 0; i < 3 * pal; i++) pn[i] = (q[i] >= half ? q[i] - 2 * half : q[i]) / (half - 1);
    if (pal === p1) nrm = pn; else { const t = r.tokens(p1, pal, true); nrm = new Float32Array(3 * p1); for (let i = 0; i < p1; i++) for (let k = 0; k < 3; k++) nrm[i * 3 + k] = t[i] >= 0 ? pn[t[i] * 3 + k] : AX[-t[i] - 1][k]; }
  }
  s = r.i32(); const col = s !== 0; if (col) { if (s !== id) throw r.bad('ordem'); r.need(58); r.need(5634); r.need(-p1); const c = r.i32(); if (c <= 0) throw r.bad('cores'); r.skip(4 * c); if (c !== p1) r.tokens(p1, c, false); }
  if (cls !== 94) return { skip: cls, pts: cls === 96 ? pos : null }; if (compact ? uv || nrm || col : !nrm) throw r.bad('campos');
  const c = r.i32(), w = r.i32(); if (c <= 0 || w < 1 || w > 31) throw r.bad('faixas'); r.need(c); const l = r.packed(c, w), k = r.i32(); if (k < 0 || (!compact && k > 0 && k < p1) || k > 64 * r.b.length) throw r.bad('cantos'); let q;
  if (!k) q = iota(p1); else if (compact) { q = new Int32Array(k); for (let i = 0; i < k; i++) { if (r.byte() !== 0xf0) throw r.bad('canto'); q[i] = r.byte() << 8 | r.byte(); if (q[i] >= p1) throw r.bad('canto'); } r.pad(4); } else q = r.tokens(k, p1, false);
  checkLens(r, l, 3, q.length); r.end(compact ? 4 : 8); return { pos, nrm, idx: strips(q, l) };
}
function geometry(seg, version, canCompact, onProgress) {
  const { out, toc, v, n } = seg, N = v.getInt32(0, true), base = 8 + n * 4, lens = []; if (N < 0 || base + N * 4 > toc.length) throw new Bad('tabela de geometria'); for (let i = 0; i < N; i++) lens.push(v.getInt32(base + i * 4, true));
  let ci = 0, co = 0; const take = l => { while (co === out[ci]?.length) { out[ci++] = null; co = 0; } if (!out[ci]) throw new Bad('geometria'); if (l <= out[ci].length - co) { const s = out[ci].subarray(co, co + l); co += l; return s; } const o = new Uint8Array(l); let d = 0; while (d < l) { if (co === out[ci]?.length) { out[ci++] = null; co = 0; continue; } if (!out[ci]) throw new Bad('geometria'); const k = Math.min(l - d, out[ci].length - co); o.set(out[ci].subarray(co, co + k), d); d += k; co += k; } return o; };
  // Quatro variantes do formato: usa a que funcionou por último e só tenta as outras quando falha
  let modes = [[16, false, false], [8, false, false], ...(canCompact ? [[16, true, false]] : []), [16, false, true]]; const raws = new Array(N), g = { n: N, bad: 0, why: '', kind, get, free, cru: i => raws[i] };
  for (let i = 0; i < N; i++) { if (lens[i] <= 0) throw new Bad('tabela de geometria'); raws[i] = take(lens[i]); if (i % 2000 === 0) onProgress(i / N); }
  // As malhas ficam compactadas e são abertas uma a uma, na hora de montar a cena
  function kind(i) { const b = raws[i]; return b && b.length >= 8 ? b[4] | b[5] << 8 | b[6] << 16 | b[7] << 24 : 0; }
  function get(i) {
    const b = raws[i]; if (!b) return null; let e0;
    for (const m of modes) { try { const o = record(b, ...m, version ?? 1e9); if (m !== modes[0]) modes = [m, ...modes.filter(x => x !== m)]; return o; } catch (e) { if (!(e instanceof Bad) && !(e instanceof RangeError)) throw e; e0 ||= e; } }
    raws[i] = null; g.bad++; g.why ||= `${i}: ${e0.message}`; return null;
  }
  function free() { raws.length = 0; }
  return g;
}

/* ---------- vistas salvas ---------- */
function viewpoints(d) {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength), out = [], seen = new Set();
  for (let p = 0; p <= d.length - 100;) {
    if (v.getInt32(p, true) !== 517 || (v.getInt32(p + 4, true) & ~1)) { p += 4; continue; }
    const f = o => v.getFloat64(p + o, true), pos = [f(12), f(20), f(28)], q = [f(36), f(44), f(52), f(60)], n = q.reduce((s, x) => s + x * x, 0); if (!(Math.abs(n - 1) < .01) || !pos.every(Number.isFinite)) { p += 4; continue; }
    let name = ''; for (let i = p - 4; i >= Math.max(0, p - 350); i--) { const l = v.getInt32(i, true); if (l < 2 || l > 120 || i + 4 + l > p) continue; const s = te.decode(d.subarray(i + 4, i + 4 + l)).trim(); if (s.length > 1 && !/[\u0000-\u001f\ufffd]|^Lc|^http|^[. _-]+$/.test(s)) { name = s; break; } }
    const key = name + [...pos, ...q].map(x => x.toFixed(3)).join(); if (!seen.has(key)) { seen.add(key); out.push({ name, pos, q, ortho: v.getInt32(p + 4, true) === 1, focal: f(76) }); } p += 100;
  }
  return out;
}

/** notas: quando vem, guarda onde cada objeto está no arquivo, para o gravador copiar o original trocando só o que mudou */
export async function readNwc(b, inflate, onProgress = () => {}, notas = null) {
  const dir = await directory(b, inflate); if (!dir) throw new Bad('índice'); const one = k => dir.entries.find(e => e.key === k), plain = async e => (e ? inflate(b.subarray(e.off, e.off + e.len)) : null), warn = [];
  const eg = one('LcOpNwdGeometry'), ef = one('LcOpNwdFragments'), eh = one('LcOpNwdLogicalHierarchy'), ep = one('LcOaPartitionProps'); if (!eg || !ef) return { empty: true, entries: dir.entries.map(e => e.key) };
  const sd = await plain(one('LcOpNwdSharedNodes') || one('LcOpSharedNodes')), shared = sd && new Shared(sd), gs = await plain(one('LcOpGuidStore'));
  const guids = gs && gs.length >= 8 ? new DataView(gs.buffer, gs.byteOffset).getInt32(4, true) : 0; onProgress(.05);
  let top = null, treeError = null, units = [];
  if (eh) try { const props = ep ? (await chunked(b, ep, inflate)).out : null, t = new Tree(new Reader(await plain(eh), 'árvore', 0, 100, new Texts()), guids, props, shared); if (notas) { Object.assign(notas, { nos: [], r0: [], r1: [], raizes: [], leit: [], arvore: t }); t.notas = notas; t.r.reg = { ini: [], fim: [], ate: [] }; } top = t.stream(); units = t.units; } catch (e) { if (!(e instanceof Bad) && !(e instanceof RangeError)) throw e; treeError = e.message; top = null; }
  onProgress(.25); const fd = await plain(ef); let frags; try { frags = fragments(fd, shared, dir.version ?? 1e9, false, notas); } catch (e) { if (!(e instanceof Bad)) throw e; try { frags = fragments(fd, shared, dir.version ?? 1e9, true, notas); } catch { throw e; } }
  onProgress(.35); const geo = geometry(await chunked(b, eg, inflate, p => onProgress(.35 + .25 * p)), dir.version, !eh, p => onProgress(.6 + .2 * p));
  const parts = dir.entries.filter(e => e.key === 'LcOpNwdPartition'); let unit = null; if (parts.length === 1) try { unit = partitionUnit(await plain(parts[0])); } catch { /* sem unidade declarada */ }
  if (!unit) { const u = new Set(units.map(x => x && x[1]).filter(Boolean)); if (u.size === 1) unit = [...u][0]; }
  if (notas) { Object.assign(notas, { dir, shared, guids }); return { top, treeError, frags, geo, unit, version: dir.version }; }
  const views = [], KN = /Geometry|Fragments|Hierarchy|GuidStore|SharedNodes|PartitionProps|Shad|FileInfo|Partition/;
  for (const e of dir.entries) if (e.flags === 1 && e.len > 60 && e.len < 8e6 && !KN.test(e.key)) try { const d = await plain(e), v = new DataView(d.buffer, d.byteOffset, d.byteLength); for (let i = 0; i <= Math.min(d.length - 100, 512); i += 4) if (v.getInt32(i, true) === 517) { views.push(...viewpoints(d)); break; } } catch { /* vistas são opcionais */ }
  const over = await plain(one('LcOpShadOverridesElement')).catch(() => null), hidden = []; if (over && over.length >= 4) { const v = new DataView(over.buffer, over.byteOffset, over.byteLength), n = v.getInt32(0, true); if (n >= 0 && 4 + n * 8 <= over.length) for (let i = 0; i < n; i++) if (v.getInt32(8 + i * 8, true) === 0x101) hidden.push(v.getInt32(4 + i * 8, true)); }
  return { top, treeError, frags, geo, unit, units, views, hidden, version: dir.version, entries: dir.entries.map(e => e.key), warn };
}
export const _t = { record, Bad };
