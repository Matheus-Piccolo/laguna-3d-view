// Modo econômico: a geometria fica num arquivo temporário no disco e volta à memória aos trechos, só quando faz falta
import { BufferGeometry, BufferAttribute } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
const LIMIT = 2.4e8, kept = new Set(); let held = 0; // trechos lidos há pouco, prontos para medir e selecionar
// Dois processos leem e gravam em paralelo com a tela
const jobs = new Map(); let pool = null, seq = 0, turn = 0;
function disk(msg, move) {
  pool ||= [0, 1].map(() => { const w = new Worker('worker-disco.js'); w.onmessage = ({ data: d }) => { const j = jobs.get(d.k); jobs.delete(d.k); d.error ? j.no(new Error(d.error)) : j.ok(d.b); }; w.onerror = e => { for (const [k, j] of jobs) { j.no(new Error(e.message || 'disco')); jobs.delete(k); } }; return w; });
  return new Promise((ok, no) => { const k = ++seq; jobs.set(k, { ok, no }); pool[turn++ % 2].postMessage({ k, ...msg }, move || []); });
}
const at = key => new URL('/_geo/' + key, location.href).href;
const TYPES = { pos: Float32Array, idx: Uint32Array, nrm: Int8Array, col: Uint8Array };

export class Paged {
  /** Grava o trecho e fica só com o resumo: peças, caixas e áreas */
  static async store(m, key, copy) {
    const c = new Paged(), parts = []; let o = 0; const put = (name, a, extra) => { const b = new Uint8Array(a.buffer || a, a.byteOffset || 0, a.byteLength); parts.push([o, b]); c.map[name] = { o, n: a.length ?? a.byteLength, ...extra }; o += (b.byteLength + 7) & ~7; };
    c.map = {}; for (const k in TYPES) put(k, m[k]); m.bvh.roots.forEach((r, i) => put('r' + i, r)); if (m.bvh.indirectBuffer) put('ind', m.bvh.indirectBuffer, { big: m.bvh.indirectBuffer.BYTES_PER_ELEMENT === 4 });
    c.size = o; c.roots = m.bvh.roots.length; c.ver = m.bvh.version;
    Object.assign(c, { key, transp: m.transp, items: m.items, info: m.info, ni: m.idx.length, bytes: m.pos.byteLength + m.nrm.byteLength + m.col.byteLength + m.idx.byteLength, eco: true, mem: null, pin: false, on: false });
    c.big = 0; for (let i = 0; i < m.info.length; i += 7) c.big = Math.max(c.big, Math.hypot(m.info[i + 3] - m.info[i], m.info[i + 4] - m.info[i + 1], m.info[i + 5] - m.info[i + 2]));
    m = null; await disk({ url: at(key), parts, size: o }, copy ? [] : [...new Set(parts.map(p => p[1].buffer))]); return c;
  }
  view(buf) { const b = buf.buffer || buf, at = buf.byteOffset || 0, o = { raw: b }; for (const k in TYPES) o[k] = new TYPES[k](b, at + this.map[k].o, this.map[k].n); o.at = at; return o; }
  async read() { return this.mem || this.view(await disk({ url: at(this.key) })); }
  /** Traz o trecho para a memória sem parar a tela */
  warm() { return this.warming ||= (this.mem ? Promise.resolve(this.mem) : this.read()).then(d => { if (!this.mem) { this.mem = d; this.keep(); } }).finally(() => { this.warming = null; }); }
  keep() { kept.add(this); held += this.size; for (const c of kept) { if (held <= LIMIT || c === this) break; c.drop(); } }
  page() {
    if (this.mem) { if (!this.pin) { kept.delete(this); kept.add(this); } return this.mem; }
    this.mem = this.view(window.pc.geoNow(this.key)); this.keep(); return this.mem;
  }
  drop() { if (kept.delete(this)) held -= this.size; if (!this.pin) this.mem = null; }
  /** Peça movida: o trecho passa a morar na memória, porque o disco guarda a posição original */
  fix() { this.page(); if (kept.delete(this)) held -= this.size; this.pin = true; }
  get pos() { return this.page().pos; } get nrm() { return this.page().nrm; } get col() { return this.page().col; } get idx() { return this.page().idx; }
  get bvh() {
    const m = this.page(); if (m.bvh) return m.bvh; const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(m.pos, 3)); g.setIndex(new BufferAttribute(m.idx, 1));
    const roots = Array.from({ length: this.roots }, (_, i) => { const r = this.map['r' + i]; return m.raw.slice(m.at + r.o, m.at + r.o + r.n); }), d = this.map.ind, ind = d ? new (d.big ? Uint32Array : Uint16Array)(m.raw.slice(m.at + d.o, m.at + d.o + d.n * (d.big ? 4 : 2))) : null;
    return (m.bvh = MeshBVH.deserialize({ version: this.ver, roots, index: null, indirectBuffer: ind }, g, { setIndex: false }));
  }
}
