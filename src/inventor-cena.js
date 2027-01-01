// Montagens do Inventor guardam a própria cena pronta (o que aparece ao abrir no modo expresso). Serve quando a peça não está ao lado, não pôde ser lida ou mudou depois
import { fluxo } from './ole.js';
import { bz2 } from './bz2.js';

const W = s => { const r = new Uint8Array(4 + s.length * 2); new DataView(r.buffer).setUint32(0, s.length, true); for (let i = 0; i < s.length; i++) r[4 + 2 * i] = s.charCodeAt(i); return r; };
/** Map(caminho da ocorrência, como '70:1:2' -> [{ M (4x4 por linhas, translação na última), pos, nrm, idx, cor, alfa }]), em centímetros; null quando não há cena */
export function cenaInventor(bytes, achar = fluxo) {
  const f = achar(bytes, ['CacheGraphics', 'OGSCache', 'OGS', 'DefaultScene', 'streams']); if (!f || f.length < 20) return null; const c = f[0] === 66 && f[1] === 90 ? bz2(f) : f;
  const dv = new DataView(c.buffer, c.byteOffset, c.byteLength), S = new Map(); for (let p = 0; p + 12 <= c.length;) { const n = dv.getUint32(p, true); if (p + 12 + n > c.length) break; let s = ''; for (let i = 0; i < n; i += 2) s += String.fromCharCode(dv.getUint16(p + 4 + i, true)); p += 4 + n; const t = dv.getUint32(p, true) + dv.getUint32(p + 4, true) * 4294967296; p += 8; if (p + t > c.length) break; S.set(s, [p, t]); p += t; }
  const w = S.get('world'); if (!w) return null; const malhas = []; for (const [n, x] of S) { const m = /^stream_mesh_(\d+)$/.exec(n); if (m) malhas[+m[1]] = x; }
  return le(new Uint8Array(c.buffer, c.byteOffset + w[0], w[1]), malhas.map(([o, t]) => new Uint8Array(c.buffer, c.byteOffset + o, t)));
}
const PRIM = { TRI: 4 };
function le(b, malhas) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), N = b.length, u = p => dv.getUint32(p, true), F = (p, n) => Array.from({ length: n }, (_, i) => dv.getFloat32(p + 4 * i, true));
  // Texto gravado: tamanho + letras de 16 bits
  const txt = p => { if (p + 4 > N) return null; const n = u(p); if (!n || n > 300 || p + 4 + 2 * n > N) return null; let s = ''; for (let i = 0; i < n; i++) { const k = b[p + 4 + 2 * i]; if (b[p + 5 + 2 * i] || k < 32 || k > 126) return null; s += String.fromCharCode(k); } return s; };
  const fim = (p, s) => p + 4 + 2 * s.length, PT = /^[0-9A-F]{16}$/, obj = (p, nome) => { const s = txt(p); if (s === null || (nome && s !== nome)) return null; p = fim(p, s); const r = txt(p); if (!r || !PT.test(r)) return null; return { s, r, p: fim(p, r) }; };
  const verts = new Map(), fmts = new Map(), inds = new Map(), cores = new Map(), geos = new Map(), grupos = new Map(), d = { nos: 0, malhas: 0, tri: 0, ruins: 0, semId: 0, fora: 0 };
  // Formato dos vértices: n, depois (tipo, uso, início em floats, 0, 0, 0) por campo; uso 1 posição, 2 cor?, 3 normal...
  const formato = p => { const o = obj(p, 'VertexFormat'); if (!o) return null; if (fmts.has(o.r)) return { f: fmts.get(o.r), p: o.p }; const n = u(o.p); if (n > 12) return null; let q = o.p + 4, t = 0; const L = []; for (let i = 0; i < n; i++, q += 24) { const x = [u(q), u(q + 4), u(q + 8), u(q + 12), u(q + 16), u(q + 20)]; L.push(x); } const f = { L }; fmts.set(o.r, f); return { f, p: q, novo: true }; };
  let id = null, parte = '', M = null; const ult = new Map();
  for (let p = 0; p < N - 8;) {
    // Procura a próxima palavra conhecida: tamanho plausível seguido de letra
    if (b[p + 1] || b[p + 2] || b[p + 3] || b[p] < 10 || b[p] > 40 || b[p + 5] || b[p + 4] < 65 || b[p + 4] > 122) { p++; continue; }
    const s = txt(p); if (!s) { p++; continue; } const q = fim(p, s);
    if (s === 'OGSInventorRenderNode') { const r = txt(q); let x = q + (r ? 4 + 2 * r.length : 0); d.nos++; x += 1 + 64 + 4; parte = ''; id = null; M = null;
      for (let k = 0; k < 2 && b[x]; k++) { const o = obj(x + 1, 'SMxCSNBIWrapper'); if (!o) break; x = o.p; if (!ult.has(o.r)) { ult.set(o.r, 1); x += 48; } } if (!b[x] && txt(x) === null) { /* sem caixa */ }
      for (let k = 0; k < 24 && !id; k++) { const t = txt(x + k); if (t && /^\d+(:\d+)*$/.test(t)) id = t; } if (!id) d.semId++; p = q; continue; }
    if (s === 'InvLODFacesStart') parte = 'F'; else if (s === 'InvLODEdgesStart') parte = 'E'; else if (s === 'InvLODNodeSrlEM' || s === 'InvSimLODNodeSrlEM') parte = '';
    else if (s === 'RenderItem') M = F(q, 16);
    else if (s === 'SimpleMesh') { const g = malha(q); if (g) { d.malhas++; if (g.prim === PRIM.TRI) { const k = `${parte || '-'}`; d[k] = (d[k] || 0) + 1; if (id !== null && g.v && g.i) { let l = grupos.get(id); if (!l) grupos.set(id, l = []); l.push({ M, g, parte }); } else d.fora++; } p = g.p; continue; } d.ruins++; }
    p = q;
  }
  function malha(p) {
    const r = txt(p); if (!r || !PT.test(r)) return null; p = fim(p, r); if (geos.has(r)) return { ...geos.get(r), p };
    const cx = F(p, 6); p += 24; if (b[p++] !== 1) return null; const f = formato(p); if (!f) return null; p = f.p; const prim = u(p); p += 4; if (b[p++] !== 1) return null;
    const v = obj(p, 'VertexBuffer'); if (!v) return null; p = v.p; if (!verts.has(v.r)) { if (b[p + 1] !== 1) return null; const g = formato(p + 2); if (!g) return null; p = g.p; verts.set(v.r, { f: g.f, n: u(p), s: u(p + 4), o: u(p + 8), t: u(p + 12) }); p += 16; }
    const tem = u(p); p += 4; let i = null; if (tem) { if (b[p] !== 1) return null; const x = obj(p + 1, 'AIndexBuffer'); if (!x) return null; p = x.p; if (!inds.has(x.r)) { inds.set(x.r, { k: b[p], s: u(p + 1), o: u(p + 5), t: u(p + 9), w: u(p + 13) }); p += 17; } i = inds.get(x.r); }
    let cor = null; if (b[p] === 1) { const e = obj(p + 1); if (e) { p = e.p; cor = cores.get(e.r); if (!cor) cores.set(e.r, cor = { nome: e.s, ...tinta(p) }); } }
    const g = { r, cx, prim, v: verts.get(v.r), i, cor, p }; geos.set(r, g); return g;
  }
  function tinta(p) { const o = {}; for (const lim = Math.min(N, p + 9000); p < lim;) { const s = b[p] >= 2 && b[p] <= 40 && !b[p + 1] && !b[p + 5] ? txt(p) : null; if (!s) { p++; continue; } const q = fim(p, s); if (/^(SimpleMesh|OGSInventorRenderNode|RenderItem)$/.test(s)) break; if (/Color$|Transparen|Opacity|Level$/.test(s) && !(s in o)) o[s] = [u(q), ...F(q + 8, 4)]; p = q; } return { par: o }; }
  // Entrega por ocorrência: faces em milímetros e matriz em metros, como as peças lidas do sólido
  const prontas = new Map(), geom = g => {
    if (prontas.has(g.r)) return prontas.get(g.r); let r = null; const L = g.v.f.L, campo = (uso, tipo) => L.find(x => x[1] === uso && x[0] === tipo), P = campo(0, 2), A = campo(1, 2), B = malhas[g.v.s], I = malhas[g.i.s], passo = L.reduce((m, x) => Math.max(m, x[2] + x[0] + 1), 0) * 4, nv = passo ? g.v.t / passo : 0, t = g.i.w === 1 ? 2 : 4, ni = g.i.t / t;
    if (P && B && I && Number.isInteger(nv) && nv && ni && ni % 3 === 0 && g.v.o + g.v.t <= B.length && g.i.o + g.i.t <= I.length) {
      const vb = new DataView(B.buffer, B.byteOffset + g.v.o, g.v.t), vi = new DataView(I.buffer, I.byteOffset + g.i.o, g.i.t), pos = new Float32Array(nv * 3), nrm = A ? new Float32Array(nv * 3) : null, idx = new Uint32Array(ni); let ok = true;
      for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) { const x = vb.getFloat32(i * passo + P[2] * 4 + k * 4, true); if (!Number.isFinite(x)) ok = false; pos[i * 3 + k] = x * 10; if (A) nrm[i * 3 + k] = vb.getFloat32(i * passo + A[2] * 4 + k * 4, true); }
      for (let i = 0; i < ni; i++) { const x = t === 2 ? vi.getUint16(i * 2, true) : vi.getUint32(i * 4, true); if (x >= nv) ok = false; idx[i] = x; }
      // A caixa gravada tem de bater com os pontos: confirma que o formato foi entendido
      if (ok) { const m = [1 / 0, 1 / 0, 1 / 0], n = [-1 / 0, -1 / 0, -1 / 0]; for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { const x = pos[i + k] / 10; if (x < m[k]) m[k] = x; if (x > n[k]) n[k] = x; } const tol = 1e-3 + 1e-3 * Math.hypot(...[0, 1, 2].map(k => n[k] - m[k])); ok = [0, 1, 2].every(k => Math.abs(m[k] - g.cx[k]) < tol && Math.abs(n[k] - g.cx[k + 3]) < tol); }
      if (ok) r = { pos, nrm, idx };
    }
    if (!r) d.semGeo = (d.semGeo || 0) + 1; prontas.set(g.r, r); return r;
  }, srgb = c => 255 * Math.min(1, Math.max(0, c)), cor = c => { const x = c?.par, k = x?.DiffuseColor, l = x?.DiffuseLevel?.[1] ?? 1, t = x?.TransparencyLevel?.[1] ?? 0; return { cor: k ? k.slice(1, 4).map(srgb) : [190, 196, 204], alfa: t > 0 && t <= 1 ? Math.max(.1, 1 - t) : 1, l }; };
  const saida = new Map(); for (const [k, l] of grupos) { const q = new Map(); const pintadas = l.some(x => x.parte === 'F' && x.g.cor?.par?.DiffuseColor); for (const { M, g, parte } of l) { if (parte !== 'F' || !M || (pintadas && !g.cor?.par?.DiffuseColor)) continue; // sem cor própria é a imagem de rosca, por cima da face de verdade
       const x = geom(g); if (!x) continue; const c = M.map(v => v.toFixed(6)).join(); let e = q.get(c); if (!e) q.set(c, e = { M: [...M.slice(0, 12), M[12] / 100, M[13] / 100, M[14] / 100, 1], faces: [] }); e.faces.push({ ...x, ...cor(g.cor) }); } if (q.size) saida.set(k, [...q.values()]); }
  return { partes: saida, d, grupos };
}
