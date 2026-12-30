// Nuvem de pontos (escaneamento 3D): lê, distribui em blocos pequenos e manda para a tela
import { createLazPerf } from 'laz-perf';
import { las, e57, ply, texto, ptx } from './nuvem-ler.js';
import { blocos } from './nuvem-blocos.js';
import { acharEm } from './achar.js';

const post = (m, t) => self.postMessage(m, t || []), pedidos = new Map(), info = new Map(); let nPed = 0;
const ler = (o, n) => new Promise((ok, no) => { const k = ++nPed; pedidos.set(k, [ok, no]); post({ t: 'trecho', k, o, n }); });
class Lista { // cresce em partes, sem copiar tudo a cada vez
  constructor() { this.p = []; this.n = 0; } // cada parte: { pos: Float32Array(3N), cor: Uint32Array(N) }
  vaga() { let u = this.p.at(-1); if (!u || u.n === u.cor.length) this.p.push((u = { pos: new Float32Array(3 << 20), cor: new Uint32Array(1 << 20), n: 0 })); return u; }
}
async function carrega(d) {
  const f = { tam: d.tam, ler }, K = d.unit || 1, teto = d.teto, S = new Map(); let passa = 1, conta = 0, lidos = 0, origem = d.origem || null, imin = Infinity, imax = -Infinity, temCor = false, temI = false, ult = 0; const fl = new Float32Array(1), ui = new Uint32Array(fl.buffer);
  const o = {
    total: (n, estimado) => { passa = Math.max(1, Math.ceil(n * (estimado ? .8 : 1) / teto)); },
    escaneamento: (id, nome) => { S.set(id, { id, nome, L: new Lista(), cor: null }); },
    poe: (id, n, X, Y, Z, C, I) => {
      const s = S.get(id); s.cor ??= !!C; if (s.cor) temCor = true; else if (I) temI = true; origem ||= [X[0], Y[0], Z[0]].map(x => Math.round(x * K)); lidos += n; let u = s.L.vaga();
      for (let i = 0; i < n; i++) {
        if (conta++ % passa) continue; if (u.n === u.cor.length) u = s.L.vaga(); const q = u.n++; u.pos[q * 3] = X[i] * K - origem[0]; u.pos[q * 3 + 1] = Y[i] * K - origem[1]; u.pos[q * 3 + 2] = Z[i] * K - origem[2]; s.L.n++;
        if (s.cor) u.cor[q] = C ? C[i * 3] | C[i * 3 + 1] << 8 | C[i * 3 + 2] << 16 : 0xb0b0b0; else { const x = I ? I[i] : 0; if (x < imin) imin = x; if (x > imax) imax = x; fl[0] = x; u.cor[q] = ui[0]; }
      }
      // Contagem maior que a anunciada: passa a guardar menos pontos
      if (s.L.n > teto * 1.3 && passa < 1e6) passa *= 2;
    },
    passo: p => { const t = Date.now(); if (t - ult > 120) { ult = t; post({ t: 'progress', p: .02 + .7 * p, stage: 'lendo a nuvem de pontos' }); } },
    laz: () => createLazPerf({ locateFile: () => d.wasm + 'laz-perf.wasm' }),
  };
  await ({ las, laz: las, e57, ply, ptx }[d.ext] || texto)(f, o); const T = [...S.values()].filter(s => s.L.n); if (!T.length) throw new Error('o arquivo não tem pontos para mostrar.');
  // Sem cor: tons de cinza pela intensidade ou, sem ela, pela altura
  let zmin = Infinity, zmax = -Infinity; for (const s of T) for (const u of s.L.p) for (let i = 2; i < u.n * 3; i += 3) { const z = u.pos[i]; if (z < zmin) zmin = z; if (z > zmax) zmax = z; }
  // A intensidade costuma ter poucos valores muito altos: a escala vai de 1% a 99%
  const usaI = temI && imax > imin; let ia = imin, iz = imax; if (usaI) { const H = new Uint32Array(1024); let n = 0; for (const s of T) if (!s.cor) for (const u of s.L.p) { const v = new Float32Array(u.cor.buffer); for (let i = 0; i < u.n; i += 7) { H[Math.min(1023, Math.floor((v[i] - imin) / (imax - imin) * 1024))]++; n++; } } let a = 0, i = 0; for (; i < 1024 && a < n * .01; i++) a += H[i]; ia = imin + Math.max(0, i - 1) / 1024 * (imax - imin); a = 0; for (i = 1023; i > 0 && a < n * .01; i--) a += H[i]; iz = Math.max(ia + (imax - imin) / 1024, imin + (i + 2) / 1024 * (imax - imin)); }
  const cinza = t => { const g = Math.round(35 + 215 * Math.max(0, Math.min(1, t))); return g | g << 8 | g << 16; }, arco = t => { const a = [[38, 84, 190], [30, 165, 190], [90, 185, 80], [238, 205, 60], [214, 70, 50]], k = Math.max(0, Math.min(3.999, t * 4)), i = Math.floor(k), w = k - i; return [0, 1, 2].reduce((s, j) => s | Math.round(a[i][j] + (a[i + 1][j] - a[i][j]) * w) << 8 * j, 0); };
  let feitos = 0, nb = 0; const total = T.reduce((s, x) => s + x.L.n, 0), els = {}, caixa = [[1 / 0, 1 / 0, 1 / 0], [-1 / 0, -1 / 0, -1 / 0]];
  T.forEach((s, i) => {
    if (!s.cor) for (const u of s.L.p) { const v = new Float32Array(u.cor.buffer.slice(0)); for (let j = 0; j < u.n; j++) u.cor[j] = usaI ? cinza((v[j] - ia) / (iz - ia)) : arco((u.pos[j * 3 + 2] - zmin) / (zmax - zmin || 1)); }
    const nome = s.nome || (T.length > 1 ? `${d.nome.replace(/\.\w+$/, '')} [${i + 1}]` : d.nome.replace(/\.\w+$/, '')), b = [[1 / 0, 1 / 0, 1 / 0], [-1 / 0, -1 / 0, -1 / 0]]; els[s.id] = ['Escaneamento', nome, '', '']; const n = s.L.n;
    blocos(s.L.p, n, x => { x.id = s.id; nb++; for (let j = 0; j < 3; j++) { b[0][j] = Math.min(b[0][j], x.min[j]); b[1][j] = Math.max(b[1][j], x.min[j] + x.tam[j]); caixa[0][j] = Math.min(caixa[0][j], b[0][j]); caixa[1][j] = Math.max(caixa[1][j], b[1][j]); } feitos += x.n; if (nb % 10 === 0) post({ t: 'progress', p: .72 + .27 * feitos / total, stage: 'montando a nuvem de pontos' }); post({ t: 'nuvem', b: x }, [x.pos.buffer, x.cor.buffer]); }); s.L = null; info.set(s.id, { b, n });
  });
  post({ t: 'done', origin: origem, tris: 0, count: T.length, tree: { id: 0, c: T.map(s => ({ id: s.id, c: [] })) }, els, unit: 1, map: null, pontos: total, lidos, passa, semCor: !temCor, srcUnit: { 1: 'm', .001: 'mm', .01: 'cm', .3048: 'ft', .0254: 'in' }[K] || 'm', schema: `${d.ext.toUpperCase()}` });
}
const props = (id, name) => { const x = info.get(id); return [{ sys: true, name: 'Identificação', rows: [['Nome', name || ''], ...(x ? [['Pontos', String(x.n)]] : [])] }, ...(x ? [{ sys: true, name: 'Dimensões gerais', rows: ['X', 'Y', 'Z'].map((a, j) => [`Em ${a}`, { m: x.b[1][j] - x.b[0][j] }]) }] : [])]; };
self.onmessage = async ({ data: d }) => {
  try {
    if (d.t === 'load') await carrega(d);
    else if (d.t === 'trecho') { const p = pedidos.get(d.k); pedidos.delete(d.k); d.erro ? p[1](new Error(d.erro)) : p[0](d.b); }
    else if (d.t === 'props') post({ t: 'props', req: d.req, data: props(d.id, d.name) });
    else if (d.t === 'find') post({ t: 'props', req: d.req, data: Object.fromEntries(d.ids.map(i => [i, acharEm(d.q, props(i, d.names[i]))]).filter(x => x[1].length)) });
    else if (d.t === 'table') post({ t: 'props', req: d.req, data: Object.fromEntries(d.ids.map(i => [i, props(i, d.names[i])])) });
  } catch (e) { post({ t: 'error', req: d.req, msg: String((e && e.message) || e) }); }
};
