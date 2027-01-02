// Um dos processos que gravam NWD e NWC em paralelo: prepara as malhas de um trecho do modelo e comprime blocos
import { Deflate } from 'fflate';
import { malhas } from './nwc-malha.js';
const native = async b => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
const junta = l => { const o = new Uint8Array(l.reduce((s, c) => s + c.length, 0)); let k = 0; for (const c of l) { o.set(c, k); k += c.length; } return o; };
import { Vistas } from './nwc-igual.js';
const vistas = new Vistas(8e7), quem = Math.random();
self.onmessage = async ({ data: d }) => {
  try {
    if (d.t === 'geo') {
      let g = d.dados; if (!g) { const r = await fetch(d.url); if (!r.ok) throw new Error('leitura ' + r.status); const b = await r.arrayBuffer(), M = d.map, v = (T, k) => new T(b, M[k].o, M[k].n); g = { pos: v(Float32Array, 'pos'), idx: v(Uint32Array, 'idx'), col: v(Uint8Array, 'col') }; }
      const r = malhas(g, d, vistas); r.quem = quem; self.postMessage({ k: d.k, r }, [r.rec.buffer, r.pos.buffer, r.num.buffer, r.dbl.buffer, r.cx.buffer]);
    } else if (d.t === 'zip') { // blocos independentes de 64 KB
      const z = [], lens = []; for (let o = 0; o < d.b.length; o += 65536) { const c = await native(d.b.subarray(o, o + 65536)); z.push(c); lens.push(c.length); } const o = junta(z); self.postMessage({ k: d.k, r: { z: o, lens } }, [o.buffer]);
    } else if (d.t === 'parte') { // pedaço de um fluxo maior: termina num limite de byte, e os pedaços se emendam
      let a = 1, s = 0; for (let i = 0; i < d.b.length;) { const e = Math.min(d.b.length, i + 2654); for (; i < e; i++) { a += d.b[i]; s += a; } a %= 65521; s %= 65521; }
      const z = [], f = new Deflate({ level: 6 }, c => { if (c.length) z.push(c.slice()); }); f.push(d.b, false); f.flush(true); const o = junta(z); self.postMessage({ k: d.k, r: { z: o, a, s, n: d.b.length } }, [o.buffer]);
    }
  } catch (e) { self.postMessage({ k: d.k, erro: String((e && e.message) || e) }); }
};
