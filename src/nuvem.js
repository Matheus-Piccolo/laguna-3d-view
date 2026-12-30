// Desenho e seleção de nuvens de pontos no visor. Cada bloco é desenhado só até a quantidade de pontos que a tela consegue mostrar
import * as THREE from 'three';
const TAM = [1.6, 2.2, 3, 4.2, 6]; // tamanhos do ponto, em pixels

export function iniciaNuvem(v) {
  const mats = new Map(); let orc = 4e6;
  const mat = (i, cor, sel) => { const k = `${i}|${cor || ''}|${sel}`; let m = mats.get(k); if (!m) { m = new THREE.PointsMaterial({ size: TAM[i] * v.renderer.getPixelRatio(), sizeAttenuation: false, vertexColors: !cor, color: sel ? '#2fa4e7' : cor || '#ffffff' }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )\nvColor.rgb = pow( vColor.rgb, vec3( 2.2 ) );\n#endif').replace('#include <logdepthbuf_vertex>', '#include <logdepthbuf_vertex>'); if (sel) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'vec3 azul = diffuseColor.rgb;\ndiffuseColor.rgb = vec3( 1.0 );\n#include <color_fragment>\ndiffuseColor.rgb = mix( diffuseColor.rgb, azul, 0.6 );'); }; m.customProgramCacheKey = () => 'nuvem' + sel; mats.set(k, m); } return m; };
  const M = new THREE.Matrix4(), S = new THREE.Sphere(), C = new THREE.Vector3(), sai = {};
  sai.poe = (m, b) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(b.pos, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(b.cor, 4, true)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(.5, .5, .5), .87); const o = new THREE.Points(g, mat(1, '', false)); o.frustumCulled = false; o.matrixAutoUpdate = false; o.raycast = () => {}; const x = { ...b, geo: g, obj: o, caixa: new THREE.Box3() }; (m.nuvens ||= []).push(x); if (!m.items.has(b.id)) m.items.set(b.id, []); sai.ajusta(m, x); m.group.add(o);
  };
  sai.ajusta = (m, x) => { x.obj.matrix.makeScale(...x.tam).setPosition(...x.min); const D = m.moves.get(x.id); if (D) x.obj.matrix.premultiply(D); x.obj.matrixWorldNeedsUpdate = true; x.caixa.set(new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 1, 1)).applyMatrix4(x.obj.matrix); };
  sai.escala = (m, k) => { for (const x of m.nuvens || []) { x.min = x.min.map(a => a * k); x.tam = x.tam.map(a => a * k); sai.ajusta(m, x); } };
  sai.tira = m => { for (const x of m.nuvens || []) { x.geo.dispose(); x.obj.removeFromParent(); } m.nuvens = null; };
  // Antes de cada quadro: quantos pontos de cada bloco valem a pena
  sai.quadro = () => {
    const L = []; let soma = 0; const F = new THREE.Frustum().setFromProjectionMatrix(M.multiplyMatrices(v.cam.projectionMatrix, v.cam.matrixWorldInverse)), K = v.cam.projectionMatrix.elements[5] * v.h / 2;
    for (const m of v.models.values()) for (const x of m.nuvens || []) { x.obj.visible = false; if (!m.visible || v.off(m, x.id)) continue; const b = x.caixa; b.getBoundingSphere(S).applyMatrix4(m.group.matrixWorld); if (!F.intersectsSphere(S)) continue; const d = v.ortho ? 1 : Math.max(v.cam.near, C.copy(S.center).sub(v.cam.position).length() - S.radius * .6), px = (v.ortho ? S.radius * 2 * v.h / v.viewH : S.radius * 2 * K / d); if (px < 1) continue; const q = Math.min(x.n, Math.max(24, px * px * .55)); L.push([m, x, q, px]); soma += q; }
    // Orçamento pela placa: em movimento desenha menos, para girar sem engasgar
    if (v.moving && v.pace) orc = Math.max(8e5, Math.min(12e6, orc * (v.pace > 40 ? .85 : v.pace < 22 ? 1.06 : 1))); const lim = v.moving ? orc : orc * 2.5, f = Math.min(1, lim / (soma || 1)); let n = 0;
    for (const [m, x, q, px] of L) { const k = Math.max(1, Math.round(q * f)), esp = px * 1.15 / Math.sqrt(k); let i = 0; while (i < TAM.length - 1 && TAM[i] < esp) i++; x.obj.visible = true; x.geo.setDrawRange(0, k); n += k; x.obj.material = mat(i, m.tintas.get(x.id) || m.color || '', !!v.selection.get(m.id)?.has(x.id)); }
    return n;
  };
  // Ponto da nuvem sob o ponteiro: o mais próximo da câmera entre os que estão a poucos pixels
  sai.pega = (ray, best, px = 4) => {
    const K = v.ortho ? px * v.viewH / v.h : px / (v.cam.projectionMatrix.elements[5] * v.h / 2), at = new THREE.Vector3(), L = [];
    for (const m of v.models.values()) if (m.visible && m.nuvens) { const r = ray.clone().applyMatrix4(m.inv); for (const x of m.nuvens) { if (v.off(m, x.id)) continue; const b = x.caixa.clone(), d0 = b.distanceToPoint(r.origin) + b.min.distanceTo(b.max); b.expandByScalar(v.ortho ? K : K * d0); const d = b.containsPoint(r.origin) ? 0 : r.intersectBox(b, at) ? at.distanceTo(r.origin) : -1; if (d >= 0) L.push([d, m, x, r]); } } L.sort((a, b) => a[0] - b[0]);
    for (const [d, m, x, r] of L) {
      if (best && d > best.dist) break; const e = x.obj.matrix.elements, P = x.pos, o = r.origin, u = r.direction, c = 1 / 65535; let bt = best ? best.dist : Infinity, bi = -1, bs = Infinity;
      for (let i = 0, k = 0; i < x.n; i++, k += 4) { const a = P[k] * c, b = P[k + 1] * c, z = P[k + 2] * c, X = e[0] * a + e[4] * b + e[8] * z + e[12] - o.x, Y = e[1] * a + e[5] * b + e[9] * z + e[13] - o.y, Z = e[2] * a + e[6] * b + e[10] * z + e[14] - o.z, t = X * u.x + Y * u.y + Z * u.z; if (t <= 0 || t >= bt * 1.02) continue; const l = v.ortho ? K : K * t, q = X * X + Y * Y + Z * Z - t * t; if (q > l * l) continue; const s = t * (1 + .015 * Math.sqrt(Math.max(0, q)) / l); if (s < bs) { const w = new THREE.Vector3(X + o.x, Y + o.y, Z + o.z).applyMatrix4(m.group.matrixWorld); if (v.cut(w)) continue; bs = s; bi = i; bt = Math.min(bt, t * 1.02); at.copy(w); } }
      if (bi >= 0 && (!best || bs < best.dist)) best = { m, id: x.id, p: at.clone(), n: ray.direction.clone().negate(), dist: bs, nuvem: true };
    } return best;
  };
  sai.caixa = (m, ids, b) => { for (const x of m.nuvens || []) if (!ids || ids.has(x.id)) b.union(x.caixa.clone().applyMatrix4(m.group.matrixWorld)); return b; };
  return sai;
}
