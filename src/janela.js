// Seleção por janela, como nos CADs: azul pega o que está inteiro dentro, verde pega tudo o que tocar.
// Tudo vira plano no espaço do modelo: os 4 lados do retângulo, a frente da câmera e os cortes ativos.
import * as THREE from 'three';
const RECT = 31; // bits dos 5 primeiros planos; os outros são cortes
function planesOf(v, m, r) {
  const M = new THREE.Matrix4().multiplyMatrices(v.cam.projectionMatrix, v.cam.matrixWorldInverse).multiply(m.group.matrixWorld).elements, row = i => [M[i], M[4 + i], M[8 + i], M[12 + i]], [X, Y, Zr, W] = [0, 1, 2, 3].map(row);
  const x0 = r.x0 / v.w * 2 - 1, x1 = r.x1 / v.w * 2 - 1, y0 = 1 - r.y1 / v.h * 2, y1 = 1 - r.y0 / v.h * 2, mix = (a, ka, b, kb) => a.map((k, i) => k * ka + b[i] * kb);
  const l = [mix(X, 1, W, -x0), mix(W, x1, X, -1), mix(Y, 1, W, -y0), mix(W, y1, Y, -1), mix(Zr, 1, W, 1)], G = m.group.matrixWorld.elements;
  for (const p of (v.renderer.clippingPlanes || []).slice(0, 26)) { const n = [p.normal.x, p.normal.y, p.normal.z, p.constant]; l.push([0, 1, 2, 3].map(c => n[0] * G[c * 4] + n[1] * G[c * 4 + 1] + n[2] * G[c * 4 + 2] + (c === 3 ? n[3] : 0))); }
  return l;
}
const codeOf = (P, x, y, z) => { let c = 0; for (let i = 0; i < P.length; i++) { const p = P[i]; if (p[0] * x + p[1] * y + p[2] * z + p[3] < 0) c |= 1 << i; } return c; };
// Caixa de 6 números: [todos os cantos fora de um mesmo plano, algum canto fora de algum]
function boxCode(P, a, k) { let all = -1, any = 0; for (let q = 0; q < 8; q++) { const c = codeOf(P, a[k + (q & 1 ? 3 : 0)], a[k + (q & 2 ? 4 : 1)], a[k + (q & 4 ? 5 : 2)]); all &= c; any |= c; } return [all, any]; }
// Sobra algo do triângulo depois de cortado por todos os planos que ele atravessa?
function touches(P, any, tri) {
  let poly = tri; for (let i = 0; i < P.length && poly.length; i++) if (any >> i & 1) {
    const p = P[i], d = poly.map(q => p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3]), out = [];
    for (let j = 0; j < poly.length; j++) { const n = (j + 1) % poly.length, a = d[j], b = d[n]; if (a >= 0) out.push(poly[j]); if (a >= 0 !== b >= 0) { const t = a / (a - b); out.push([0, 1, 2].map(c => poly[j][c] + (poly[n][c] - poly[j][c]) * t)); } } poly = out;
  } return poly.length > 0;
}
/** r: { x0, y0, x1, y1 } em pixels, já ordenado. Devolve Map modelo → Set de peças, ou null se foi trocada por outra */
export async function porJanela(v, r, cross, alive) {
  v.updateCam(); v.cam.updateMatrixWorld(); const jobs = [...v.models.values()].filter(m => m.visible).map(m => { m.group.updateMatrixWorld(true); return [m, planesOf(v, m, r)]; }), res = new Map(); let t0 = performance.now();
  for (const [m, P] of jobs) {
    const by = new Map(), yes = new Set(), no = new Set(); for (const [id, l] of m.items) if (!v.off(m, id) && !m.plan?.travadas.has(id)) for (const [c, s, n, i] of l) { const a = by.get(c), e = [id, s, n, i]; a ? a.push(e) : by.set(c, [e]); }
    for (const [c, parts] of by) {
      let rest = parts; const b = !c.eco && c.geo?.boundingBox;
      if (b && !b.isEmpty() && !m.moves?.size) { const [all] = boxCode(P, [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z], 0); if (all) { if (!cross && all & RECT) for (const e of parts) no.add(e[0]); continue; } }
      // No modo econômico as caixas estão na memória: só vem do disco o que a borda da janela atravessa
      if (c.eco && !c.pin) { rest = []; for (const e of parts) { const k = e[3] * 7; if (c.info[k] > c.info[k + 3]) continue; const [all, any] = boxCode(P, c.info, k); if (all) { if (!cross && all & RECT) no.add(e[0]); } else if (!any) yes.add(e[0]); else if (!(cross ? yes : no).has(e[0])) rest.push(e); } if (!rest.length) continue; if (!c.mem) await c.warm(); if (!alive()) return null; }
      const pos = c.pos, idx = c.idx, code = new Int32Array(pos.length / 3); let base = 0;
      if (rest.length === parts.length) for (let i = 0, k = 0; k < code.length; k++, i += 3) code[k] = codeOf(P, pos[i], pos[i + 1], pos[i + 2]); else { base = 1 << 31; code.fill(base); }
      const at = k => (base && code[k] === base ? (code[k] = codeOf(P, pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2])) : code[k]), pt = k => [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]];
      for (const [id, s, n] of rest) {
        if (cross ? yes.has(id) : no.has(id)) continue; let seen = false;
        for (let i = s; i < s + n; i += 3) {
          const A = at(idx[i]), B = at(idx[i + 1]), C = at(idx[i + 2]), any = A | B | C;
          if (cross) { if (A & B & C) continue; if (!any || touches(P, any, [pt(idx[i]), pt(idx[i + 1]), pt(idx[i + 2])])) { seen = true; break; } } else { if (any & RECT) { seen = false; no.add(id); break; } if (!(A & B & C)) seen = true; }
        }
        if (seen) yes.add(id);
      }
      if (performance.now() - t0 > 60) { await new Promise(q => setTimeout(q)); if (!alive()) return null; t0 = performance.now(); }
    }
    if (!cross) for (const id of no) yes.delete(id); if (yes.size) res.set(m.id, yes);
  }
  return res;
}
