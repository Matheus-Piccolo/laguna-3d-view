// Motor 3D: modelos, câmera, seleção, encaixe, cortes e anotações. Eixos do IFC (Z para cima), em metros.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { T, loc } from './idioma.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Z = V(0, 0, 1), RAD = Math.PI / 180, FOV = 45;
const nf = (n, d = 3) => n.toLocaleString(loc(), { minimumFractionDigits: d, maximumFractionDigits: d });
// Unidade em que as medidas aparecem; por dentro tudo é metro
const UN = { m: [1, 3, 3], cm: [100, 1, 1], mm: [1000, 0, 1], pol: [1 / .0254, 3, 3], frac: [1 / .0254, 3, 3] };
export const unit = { k: 'm', get f() { return UN[this.k][0]; }, get s() { return this.k === 'pol' || this.k === 'frac' ? '"' : ' ' + this.k; }, get name() { return this.k === 'pol' || this.k === 'frac' ? T('pol') : this.k; } };
// Fração de polegada até 1/16, como em catálogo: 3/4, 1 1/2. O sinal ≈ avisa quando houve arredondamento
export function inchFraction(n) {
  const t = Math.round(Math.abs(n) * 16), near = Math.abs(Math.abs(n) * 16 - t) / 16 * 25.4 > .05 ? '≈ ' : '', w = Math.floor(t / 16);
  let a = t % 16, b = 16; while (a && a % 2 === 0) { a /= 2; b /= 2; }
  return near + (n < 0 && t ? '-' : '') + (a ? (w ? `${w} ` : '') + `${a}/${b}` : String(w));
}
export const fmtN = n => { const [f, a, b] = UN[unit.k]; return unit.k === 'frac' ? inchFraction(n * f) : (n * f).toLocaleString(loc(), { minimumFractionDigits: a, maximumFractionDigits: b }).replace(/^-(0(?:[.,]0+)?)$/, '$1'); };
export const fmtM = n => fmtN(n) + unit.s;

export class Viewer {
  constructor(host) {
    this.host = host;
    this.models = new Map();
    this.ref = null; // { origin:[x,y,z], map } : referencial comum, dado pelo primeiro modelo
    this.selection = new Map(); // modelo -> Set(ids)
    this.measures = []; this.planes = []; this.draft = []; this.snap = null; this.tool = 'select';
    this.ortho = false; this.viewH = 20; this.xray = false; this.box = null; // caixa de corte { min, max, on, grips }
    this.on = {};

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#e9edf1');
    this.persp = new THREE.PerspectiveCamera(FOV, 1, .1, 1000);
    this.orth = new THREE.OrthographicCamera(-1, 1, 1, -1, -1000, 1000);
    this.cam = this.persp;
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#9aa3ad', 2.1));
    this.sun = new THREE.DirectionalLight('#ffffff', 1.5);
    this.scene.add(this.sun, this.sun.target);
    const mat = o => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o });
    // Um pequeno recuo das faces deixa as arestas limpas por cima
    this.style = 'arestas'; this.tela = { value: new THREE.Vector2(1, 1) }; const back = { polygonOffset: true, polygonOffsetFactor: .4, polygonOffsetUnits: 2 }; this.paper = new THREE.MeshBasicMaterial({ color: '#f6f8fa', side: THREE.DoubleSide, ...back });
    this.lineMats = [this.lineMat('#1c2730', false), this.lineMat('#8b98a3', true)];
    this.mats = { solid: mat(back), glass: mat({ transparent: true, depthWrite: false }), ghost: mat({ transparent: true, opacity: .16, depthWrite: false }) };
    this.selMat = new THREE.MeshLambertMaterial({ color: '#0a84c6', emissive: '#0a4f86', emissiveIntensity: .6, side: THREE.DoubleSide, transparent: true, opacity: .85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.canvas = this.renderer.domElement;
    this.over = document.createElement('canvas'); this.over.className = 'over';
    host.append(this.canvas, this.over);
    this.pivot = V(); this.lookFrom(V(-1, 1.2, -.8));
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize(); this.bind();
  }
  /* ---------- arestas ---------- */
  // Aresta menor que um pixel: usa a profundidade da ponta, porque a interpolada sai errada e atravessa o que está na frente
  // Contorno de superfície curva: a aresta entre uma face de frente e outra de costas para a câmera
  lineMat(color, hidden) {
    const m = new THREE.LineBasicMaterial({ color, depthWrite: false, depthFunc: hidden ? THREE.GreaterDepth : THREE.LessEqualDepth });
    m.onBeforeCompile = s => {
      s.vertexShader = 'attribute vec4 na; attribute vec4 nb; varying float vHide; flat out vec2 vP; flat out float vD; uniform vec2 tela;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp = modelMatrix * vec4(position, 1.0); vec3 vd = isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : cameraPosition - wp.xyz; mat3 mm = mat3(modelMatrix);
        vHide = dot(na.xyz, na.xyz) > .1 && dot(mm * na.xyz, vd) * dot(mm * nb.xyz, vd) > 0.0 ? 1.0 : 0.0; vP = (gl_Position.xy / max(gl_Position.w, 1e-6) * .5 + .5) * tela; vD = gl_Position.z / max(gl_Position.w, 1e-6) * .5 + .5;`); s.uniforms.tela = this.tela;
      s.fragmentShader = 'varying float vHide; flat in vec2 vP; flat in float vD;\n' + s.fragmentShader.replace('void main() {', `void main() { if (vHide > .5) discard; float dP = distance(gl_FragCoord.xy, vP); gl_FragDepth = dP < 1.6 ? vD : gl_FragCoord.z; ${hidden ? 'if (mod(dP, 9.0) > 5.0) discard;' : ''}`);
    }; m.customProgramCacheKey = () => (hidden ? 'oculta' : 'visivel'); return m;
  }
  get lined() { return this.style === 'arestas' || this.style === 'visiveis' || this.style === 'ocultas'; }
  setStyle(s) { this.style = s; this.xray = s === 'raiox'; this.applyMats(); return this.makeEdges(); }
  // As arestas são calculadas só quando pedidas, em vários processos
  makeEdges() {
    if (!this.lined) return Promise.resolve(); const jobs = []; for (const m of this.models.values()) for (const c of m.chunks) if (!c.lines && !c.lining) { c.lining = true; jobs.push([m, c]); } if (!jobs.length) return Promise.resolve();
    this.emit('edges', jobs.length); const n = Math.min(jobs.length, this.cores || 2); return Promise.all(Array.from({ length: n }, () => new Promise(done => {
      const w = new Worker('worker-arestas.js'); let cur = null; const next = () => { cur = jobs.shift(); if (!cur) { w.terminate(); done(); return; } const { pos, idx, items } = cur[1]; w.postMessage({ k: 0, pos, idx, items }); };
      w.onerror = () => { cur[1].lining = false; w.terminate(); done(); }; w.onmessage = ({ data: d }) => { const [m, c] = cur; c.lining = false; if (!d.error && this.models.get(m.id) === m) this.addLines(m, c, d); next(); }; next();
    }))).then(() => { this.emit('edges', 0); this.redraw(); });
  }
  addLines(m, c, d) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(d.p, 3)); g.setAttribute('na', new THREE.BufferAttribute(d.a, 4, true)); g.setAttribute('nb', new THREE.BufferAttribute(d.b, 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(d.p.length / 3), 1)); g.boundingSphere = c.geo.boundingSphere;
    const [a, b] = this.lineMats.map((x, i) => { const l = new THREE.LineSegments(g, x); l.renderOrder = 1.5 - i * .1; m.group.add(l); return l; }); c.lines = { g, a, b, items: d.items }; this.lineIndex(m, c); this.lineVis(c); this.redraw();
  }
  lineIndex(m, c) { const { g, items } = c.lines, x = g.index.array; let k = 0; for (let i = 0; i < items.length; i += 3) if (!this.off(m, items[i])) for (let j = items[i + 1], e = j + items[i + 2]; j < e; j++) x[k++] = j; g.index.needsUpdate = true; g.setDrawRange(0, k); }
  lineVis(c) { if (!c.lines) return; const on = this.lined && !this.duo; c.lines.a.visible = on; c.lines.b.visible = on && this.style === 'ocultas'; }
  dropLines(c) { if (!c.lines) return; c.lines.a.removeFromParent(); c.lines.b.removeFromParent(); c.lines.g.dispose(); c.lines = null; }
  emit(n, ...a) { this.on[n] && this.on[n](...a); }
  redraw() { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.render(); }); }
  resize() {
    this.w = Math.max(1, this.host.clientWidth); this.h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(this.w, this.h);
    const r = this.renderer.getPixelRatio();
    this.tela?.value.set(this.w * r, this.h * r); this.over.width = this.w * r; this.over.height = this.h * r;
    this.over.style.width = this.w + 'px'; this.over.style.height = this.h + 'px';
    this.redraw();
  }

  /* ---------- modelos ---------- */
  addModel(id, name, chunks, d) {
    const first = !this.ref;
    if (first) this.ref = { origin: [...d.origin], map: d.map || null };
    // Com só STEP aberto, o primeiro IFC georreferenciado passa a definir as coordenadas reais
    if (!first && !this.ref.map && d.map && [...this.models.values()].every(x => x.step)) this.ref.map = d.map;
    const m = { step: /^(STEP|DWG|DXF|NWD|NWC)$/.test(d.schema), yup: false, id, name, origin: d.origin, map: d.map, chunks: [], items: new Map(), hidden: new Set(), deleted: new Set(), moves: new Map(), orig: new Map(), visible: true, off: [0, 0, 0], rot3: [0, 0, 0], group: new THREE.Group(), feats: new Map(), hasSel: false };
    for (const c of chunks) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(c.pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(c.nrm, 4, true));
      g.setAttribute('color', new THREE.BufferAttribute(c.col, 4, true));
      g.setIndex(new THREE.BufferAttribute(c.idx.slice(), 1));
      g.computeBoundingSphere(); g.computeBoundingBox();
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', g.attributes.position); pg.setIndex(new THREE.BufferAttribute(c.idx, 1));
      const n = c.items.length / 3, starts = new Uint32Array(n);
      const ch = { ...c, geo: g, n, starts, bvh: MeshBVH.deserialize(c.bvh, pg, { setIndex: false }) };
      for (let i = 0; i < n; i++) {
        const e = c.items[i * 3]; starts[i] = c.items[i * 3 + 1];
        const part = [ch, starts[i], c.items[i * 3 + 2]], a = m.items.get(e);
        a ? a.push(part) : m.items.set(e, [part]);
      }
      ch.mesh = new THREE.Mesh(g); ch.mesh.renderOrder = c.transp ? 1 : 0;
      ch.selGeo = new THREE.BufferGeometry();
      ch.selGeo.setAttribute('position', g.attributes.position); ch.selGeo.setAttribute('normal', g.attributes.normal);
      ch.selGeo.boundingSphere = g.boundingSphere;
      ch.sel = new THREE.Mesh(ch.selGeo, this.selMat); ch.sel.visible = false; ch.sel.renderOrder = 2;
      m.group.add(ch.mesh, ch.sel); m.chunks.push(ch);
    }
    const b0 = new THREE.Box3(); for (const c of m.chunks) b0.union(c.geo.boundingBox); m.c0 = b0.getCenter(V()); // centro de giro, sempre o do arquivo original
    this.models.set(id, m); this.scene.add(m.group);
    this.place(m); this.applyMats();
    m.far = !first && this.farAway(m); this.makeEdges();
    return m;
  }
  farAway(m) {
    const a = this.modelBox(m); let best = Infinity;
    for (const o of this.models.values()) if (o !== m) { const b = this.modelBox(o); if (!b.isEmpty()) best = Math.min(best, a.getCenter(V()).distanceTo(b.getCenter(V())) - a.getSize(V()).length() / 2 - b.getSize(V()).length() / 2); }
    return Number.isFinite(best) && best > 2000 ? best : 0;
  }
  // Diferença de georreferência entre o modelo e o referencial comum
  geoT(m) {
    const A = this.ref.map, B = m.map; if (!A || !B) return { ang: 0, t: [0, 0, 0] };
    const dx = B.e - A.e, dy = B.n - A.n, c = Math.cos(-A.ang), s = Math.sin(-A.ang);
    return { ang: B.ang - A.ang, t: [c * dx - s * dy, s * dx + c * dy, B.h - A.h] };
  }
  // Posição final = georreferência (se os dois têm) + eixo vertical + giro e deslocamento do usuário
  place(m) {
    const S = this.ref.origin, { ang, t } = this.geoT(m), q = new THREE.Quaternion().setFromAxisAngle(Z, ang), r = m.rot3 || [0, 0, 0];
    if (m.yup) q.multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2));
    m.geo = Math.abs(ang) > 1e-9 || Math.hypot(...t) > 1e-6;
    const p = V(...m.origin).applyQuaternion(q).add(V(...t)).sub(V(...S));
    m.group.quaternion.copy(q); m.group.position.copy(p); m.group.updateMatrixWorld(true);
    if (r.some(Boolean)) {
      const k = m.c0.clone().applyMatrix4(m.group.matrixWorld), u = new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * RAD, r[1] * RAD, r[2] * RAD, 'ZYX'));
      p.sub(k).applyQuaternion(u).add(k); m.group.quaternion.premultiply(u);
    }
    m.group.position.copy(p).add(V(...m.off)); m.group.updateMatrixWorld(true);
    m.inv = m.group.matrixWorld.clone().invert(); m.feats.clear(); this.selC = null;
    this.redraw();
  }
  // Transformação de cada modelo em relação ao referencial original do modelo base, para exportar: R por linhas, t em metros
  exportT(m, base) {
    const B = this.geoT(base), b = new THREE.Quaternion().setFromAxisAngle(Z, -B.ang), q = m.group.quaternion, clean = n => (Math.abs(n) < 1e-9 ? 0 : Math.abs(Math.abs(n) - 1) < 1e-9 ? Math.sign(n) : n);
    const t = m.group.position.clone().add(V(...this.ref.origin)).sub(V(...m.origin).applyQuaternion(q)).sub(V(...B.t)).applyQuaternion(b), e = new THREE.Matrix4().makeRotationFromQuaternion(b.multiply(q)).elements;
    return { R: [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]].map(clean), t: t.toArray().map(n => (Math.abs(n) < 1e-7 ? 0 : n)) };
  }

  /* ---------- peças movidas uma a uma ---------- */
  // m.moves guarda a transformação de cada peça no referencial do próprio arquivo; os vértices originais ficam em m.orig
  setMove(m, id, D) {
    const parts = m.items.get(id); if (!parts) return; let o = m.orig.get(id);
    if (!o) m.orig.set(id, (o = parts.map(([c, s, n]) => { const k = [...new Set(c.idx.subarray(s, s + n))].sort((a, b) => a - b); return { c, k, pos: Float32Array.from(k.flatMap(i => [c.pos[i * 3], c.pos[i * 3 + 1], c.pos[i * 3 + 2]])), nrm: Int8Array.from(k.flatMap(i => [c.nrm[i * 4], c.nrm[i * 4 + 1], c.nrm[i * 4 + 2]])) }; })));
    const e = (D || new THREE.Matrix4()).elements;
    for (const { c, k, pos, nrm } of o) {
      for (let i = 0; i < k.length; i++) for (let j = 0; j < 3; j++) { c.pos[k[i] * 3 + j] = e[j] * pos[i * 3] + e[4 + j] * pos[i * 3 + 1] + e[8 + j] * pos[i * 3 + 2] + e[12 + j]; c.nrm[k[i] * 4 + j] = Math.round(e[j] * nrm[i * 3] + e[4 + j] * nrm[i * 3 + 1] + e[8 + j] * nrm[i * 3 + 2]); }
      const a = k[0], n = k[k.length - 1] - a + 1; for (const [t, w] of [['position', 3], ['normal', 4]]) { const x = c.geo.attributes[t]; x.addUpdateRange(a * w, n * w); x.needsUpdate = true; } c.stale = true;
    }
    if (D) m.moves.set(id, D); else { m.moves.delete(id); m.orig.delete(id); } m.feats.delete(id);
  }
  // Modelo inteiro selecionado: anda como um bloco, pela posição do modelo, e não peça por peça
  whole(m, set) { if (!set || set.size < m.items.size - m.deleted.size || m.items.size === m.deleted.size) return false; for (const e of m.items.keys()) if (!set.has(e) && !m.deleted.has(e)) return false; return true; }
  moveModel(m, M) {
    const T = m.group.matrixWorld.clone().premultiply(M), p = V(), q = new THREE.Quaternion(); T.decompose(p, q, V()); const tidy = x => (Math.abs(x - Math.round(x * 1e4) / 1e4) < 1e-7 ? Math.round(x * 1e4) / 1e4 || 0 : x);
    m.off = [0, 0, 0]; m.rot3 = [0, 0, 0]; this.place(m); const e = new THREE.Euler().setFromQuaternion(q.multiply(m.group.quaternion.clone().invert()), 'ZYX');
    m.rot3 = [e.x, e.y, e.z].map(a => tidy(a / RAD)); this.place(m); m.off = p.sub(m.group.position).toArray().map(tidy); this.place(m);
  }
  // Aplica uma transformação da cena às peças selecionadas
  transform(sel, M) { const at = this.selC && this.selC.clone().applyMatrix4(M); for (const [id, set] of sel) { const m = this.models.get(id); if (this.whole(m, set)) { this.moveModel(m, M); continue; } const L = m.inv.clone().multiply(M).multiply(m.group.matrixWorld); for (const e of set) if (m.items.has(e)) this.setMove(m, e, L.clone().multiply(m.moves.get(e) || new THREE.Matrix4())); } this.selC = at; this.redraw(); }
  settle() { for (const m of this.models.values()) for (const c of m.chunks) if (c.stale) { c.stale = false; c.bvh.refit(); c.geo.computeBoundingBox(); c.geo.computeBoundingSphere(); c.selGeo.boundingSphere = c.geo.boundingSphere; this.dropLines(c); } this.makeEdges(); this.redraw(); }
  moveState(sel) { const o = []; for (const [id, set] of sel) { const m = this.models.get(id); if (this.whole(m, set)) { o.push([id, null, m.off.some(Boolean) || m.rot3.some(Boolean) ? { off: [...m.off], rot3: [...m.rot3] } : null]); continue; } for (const e of set) if (m.items.has(e)) o.push([id, e, m.moves.get(e)?.clone() || null]); } return o; }
  setMoveState(l) { for (const [id, e, D] of l) { const m = this.models.get(id); if (m && e === null) { m.off = D ? [...D.off] : [0, 0, 0]; m.rot3 = D ? [...D.rot3] : [0, 0, 0]; this.place(m); } else if (m) this.setMove(m, e, D); } this.selC = null; this.settle(); }
  selCenter() { if (!this.selC) { const b = new THREE.Box3(); for (const [id, s] of this.selection) this.itemsBox(this.models.get(id), s, b); this.selC = b.isEmpty() ? null : b.getCenter(V()); } return this.selC; }
  moveGrips() {
    if (this.tool !== 'mover' || !this.selection.size) return []; const c = this.selCenter(); if (!c || !this.front(c)) return [];
    const L = 78 * (this.ortho ? this.viewH : 2 * Math.max(.05, c.clone().sub(this.cam.position).dot(this.dir())) * Math.tan(FOV / 2 * RAD)) / this.h, out = [];
    for (let ax = 0; ax < 3; ax++) { const n = V().setComponent(ax, 1), look = this.ortho ? this.dir() : c.clone().sub(this.cam.position).normalize(); if (Math.abs(look.dot(n)) > .97) continue; const p = c.clone().addScaledVector(n, L), [x, y] = this.screen(p); out.push({ ax, side: 1, p, n, x, y, mv: true }); }
    return out;
  }

  // Malha de cada peça em coordenadas do próprio arquivo (STEP e DWG)
  parts(m, nameOf, propsOf, setsOf, skip = m.deleted) {
    const out = [], v = V(), hex = x => Math.round(255 * (x <= .0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - .055)).toString(16).padStart(2, '0');
    for (const [id, list] of m.items) {
      if (skip.has(id)) continue;
      const at = new Map(), pos = [], idx = []; let color = '#b0b0b0';
      for (const [c, s, n] of list) for (let i = s; i < s + n; i++) {
        const k = c.idx[i]; let q = at.get(k);
        if (q === undefined) { q = pos.length / 3; at.set(k, q); v.set(c.pos[k * 3] + m.origin[0], c.pos[k * 3 + 1] + m.origin[1], c.pos[k * 3 + 2] + m.origin[2]); pos.push(v.x, v.y, v.z); if (!q) color = '#' + [0, 1, 2].map(j => hex(c.col[k * 4 + j] / 255)).join(''); }
        idx.push(q);
      }
      out.push({ name: nameOf(id), props: propsOf && propsOf(id), sets: setsOf && setsOf(id), pos, idx, color });
    }
    return out;
  }
  removeModel(id) {
    const m = this.models.get(id); if (!m) return;
    for (const c of m.chunks) { this.dropLines(c); c.geo.dispose(); c.selGeo.dispose(); }
    this.clearClash(); this.setColor(m, null); this.scene.remove(m.group); this.models.delete(id); this.selection.delete(id);
    if (!this.models.size) { this.ref = null; this.measures = []; this.planes = []; this.box = null; this.draft = []; this.snap = null; this.applyPlanes(); }
    this.redraw();
  }
  modelBox(m) {
    const b = new THREE.Box3();
    for (const c of m.chunks) b.union(c.geo.boundingBox.clone().applyMatrix4(m.group.matrixWorld));
    return b;
  }
  itemsBox(m, ids, b = new THREE.Box3()) {
    const v = V();
    for (const e of ids) for (const [c, s, n] of m.items.get(e) || []) for (let i = s; i < s + n; i++) { const k = c.idx[i] * 3; b.expandByPoint(v.set(c.pos[k], c.pos[k + 1], c.pos[k + 2]).applyMatrix4(m.group.matrixWorld)); }
    return b;
  }
  applyMats() {
    for (const m of this.models.values()) { m.group.visible = m.visible; for (const c of m.chunks) { c.mesh.material = !this.duo && (this.style === 'visiveis' || this.style === 'ocultas') ? this.paper : (m.mats || this.mats)[this.xray || this.duo ? 'ghost' : c.transp ? 'glass' : 'solid']; this.lineVis(c); } }
    this.redraw();
  }
  // Uma cor única para o modelo inteiro; null volta às cores do IFC
  setColor(m, color) {
    const old = m.mats; m.color = color; m.mats = null;
    if (color) {
      const mk = o => new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, ...o });
      m.mats = { solid: mk({ polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }), glass: mk({ transparent: true, opacity: .4, depthWrite: false }), ghost: mk({ transparent: true, opacity: .28, depthWrite: false }) };
    }
    this.applyMats(); if (old) Object.values(old).forEach(x => x.dispose());
  }
  // Reescreve o índice de desenho só com o que está visível
  refreshHidden(m) {
    for (const c of m.chunks) {
      const a = c.geo.index.array; let k = 0;
      if (!m.hidden.size && !m.deleted.size) { a.set(c.idx); k = c.idx.length; } else {
        for (let i = 0; i < c.n; i++) if (!this.off(m, c.items[i * 3])) { const s = c.starts[i], n = c.items[i * 3 + 2]; a.set(c.idx.subarray(s, s + n), k); k += n; }
      }
      c.geo.index.needsUpdate = true; c.geo.setDrawRange(0, k); if (c.lines) this.lineIndex(m, c);
    }
    this.refreshSel(m); this.redraw();
  }
  off(m, e) { return m.hidden.has(e) || m.deleted.has(e); }
  // Apagar só tira do programa e das exportações; o arquivo original fica como está
  setDeleted(m, ids, del) {
    const s = this.selection.get(m.id);
    for (const e of ids) if (del) { m.deleted.add(e); s?.delete(e); } else m.deleted.delete(e);
    if (s && !s.size) this.selection.delete(m.id); this.refreshHidden(m);
  }
  outsideBox(m) {
    const out = []; if (!this.box) return out;
    for (const e of m.items.keys()) if (!m.deleted.has(e) && !this.itemsBox(m, [e]).intersectsBox(this.box)) out.push(e);
    return out;
  }
  setHidden(m, ids, hide) { for (const e of ids) if (m.items.has(e)) hide ? m.hidden.add(e) : m.hidden.delete(e); this.refreshHidden(m); }
  hideSelection() {
    for (const [id, set] of [...this.selection]) this.setHidden(this.models.get(id), set, true);
    this.select(null);
  }
  isolate(sel = this.selection) {
    for (const m of this.models.values()) {
      const keep = sel.get(m.id) || new Set();
      m.hidden = new Set([...m.items.keys()].filter(e => !keep.has(e)));
      this.refreshHidden(m);
    }
    this.emit('visibility');
  }
  showAll() { for (const m of this.models.values()) { if (m.hidden.size) { m.hidden.clear(); this.refreshHidden(m); } m.visible = true; } this.applyMats(); this.emit('visibility'); }

  /* ---------- seleção ---------- */
  select(id, ids = [], add = false) {
    if (!add) this.selection.clear();
    if (id != null) {
      const s = this.selection.get(id) || new Set();
      for (const e of ids) add && ids.length === 1 && s.has(e) ? s.delete(e) : s.add(e);
      s.size ? this.selection.set(id, s) : this.selection.delete(id);
    }
    this.selC = null; for (const m of this.models.values()) this.refreshSel(m);
    this.redraw(); this.emit('select');
  }
  setSelection(map) { this.selection = map; this.selC = null; for (const m of this.models.values()) this.refreshSel(m); this.redraw(); this.emit('select'); }
  refreshSel(m) {
    const set = this.selection.get(m.id);
    if (!set && !m.hasSel) return;
    const by = new Map();
    if (set) for (const e of set) if (!this.off(m, e)) for (const p of m.items.get(e) || []) { const a = by.get(p[0]); a ? a.push(p) : by.set(p[0], [p]); }
    m.hasSel = by.size > 0;
    for (const c of m.chunks) {
      const parts = by.get(c); c.sel.visible = !!parts; if (!parts) continue;
      const out = new Uint32Array(parts.reduce((s, p) => s + p[2], 0)); let k = 0;
      for (const [, s, n] of parts) { out.set(c.idx.subarray(s, s + n), k); k += n; }
      c.selGeo.dispose(); c.selGeo.setIndex(new THREE.BufferAttribute(out, 1));
    }
  }

  /* ---------- interferência em destaque ---------- */
  itemGeo(m, id) {
    const pos = [], nrm = []; for (const [c, s, n] of m.items.get(id) || []) for (let i = s; i < s + n; i++) { const k = c.idx[i]; pos.push(c.pos[k * 3], c.pos[k * 3 + 1], c.pos[k * 3 + 2]); nrm.push(c.nrm[k * 4] / 127, c.nrm[k * 4 + 1] / 127, c.nrm[k * 4 + 2] / 127); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); return g;
  }
  // As duas peças em cores fortes e o resto do modelo transparente
  showClash(list, p) {
    this.clearClash(); this.duo = []; this.clashP = p;
    list.forEach(([m, id], i) => { const o = new THREE.Mesh(this.itemGeo(m, id), new THREE.MeshLambertMaterial({ color: ['#d6322d', '#1f9d4d'][i], side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); o.renderOrder = 3; m.group.add(o); this.duo.push(o); });
    this.applyMats();
  }
  clearClash() { if (!this.duo) return; for (const o of this.duo) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); } this.duo = null; this.clashP = null; this.applyMats(); }
  // Aproxima no ponto, com contexto suficiente em volta
  lookAt(p, r) {
    const q = this.toScene(p), t = Math.tan(FOV / 2 * RAD); this.viewH = 2 * r; this.cam.position.copy(q).addScaledVector(this.dir(), -r / t); this.pivot.copy(q); this.redraw();
  }

  /* ---------- câmera ---------- */
  dir() { return V(0, 0, -1).applyQuaternion(this.cam.quaternion); }
  lookFrom(dir, up = Z) {
    dir = dir.clone().normalize();
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(V(), dir, up));
    this.persp.quaternion.copy(q); this.orth.quaternion.copy(q);
  }
  bounds() { const b = new THREE.Box3(); for (const m of this.models.values()) if (m.visible) b.union(this.modelBox(m)); return b; }
  visibleBox() {
    const b = new THREE.Box3();
    for (const m of this.models.values()) if (m.visible) m.hidden.size || m.deleted.size ? this.itemsBox(m, [...m.items.keys()].filter(e => !this.off(m, e)), b) : b.union(this.modelBox(m));
    if (this.box && this.box.on && !b.isEmpty()) { const k = b.clone().intersect(this.box); if (!k.isEmpty()) return k; }
    return b;
  }
  fit(selected = true) {
    let b = new THREE.Box3();
    if (selected) for (const [id, s] of this.selection) this.itemsBox(this.models.get(id), s, b);
    if (b.isEmpty()) b = this.visibleBox();
    if (b.isEmpty()) return;
    const c = b.getCenter(V()), inv = this.cam.quaternion.clone().invert(), t = Math.tan(FOV / 2 * RAD), asp = this.w / this.h;
    let dist = .5, half = .25;
    for (let i = 0; i < 8; i++) {
      const p = V(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).sub(c).applyQuaternion(inv);
      const r = Math.max(Math.abs(p.y), Math.abs(p.x) / asp) * 1.12;
      dist = Math.max(dist, r / t + p.z); half = Math.max(half, r);
    }
    this.viewH = half * 2; if (this.ortho) dist = Math.max(dist, half / t);
    this.cam.position.copy(c).addScaledVector(this.dir(), -dist); this.pivot.copy(c); this.redraw();
  }
  view(name) {
    const d = { cima: [0, 0, -1], baixo: [0, 0, 1], frente: [0, 1, 0], tras: [0, -1, 0], esquerda: [1, 0, 0], direita: [-1, 0, 0], iso: [-1, 1.2, -.8] }[name];
    this.lookFrom(V(...d), name === 'cima' ? V(0, 1, 0) : name === 'baixo' ? V(0, -1, 0) : Z);
    this.fit(false);
  }
  setOrtho(on) {
    if (on === this.ortho) return;
    const t = 2 * Math.tan(FOV / 2 * RAD), depth = Math.max(.2, this.pivot.clone().sub(this.cam.position).dot(this.dir()));
    const from = this.cam; this.ortho = on; this.cam = on ? this.orth : this.persp;
    this.cam.quaternion.copy(from.quaternion); this.cam.position.copy(from.position);
    if (on) this.viewH = depth * t; else this.cam.position.addScaledVector(this.dir(), depth - this.viewH / t);
    this.redraw();
  }
  camState() { const S = this.ref.origin, p = this.cam.position; return { p: [p.x + S[0], p.y + S[1], p.z + S[2]], q: this.cam.quaternion.toArray(), ortho: this.ortho, viewH: this.viewH }; }
  setCam(c) {
    const S = this.ref.origin; this.ortho = !!c.ortho; this.cam = c.ortho ? this.orth : this.persp;
    this.cam.quaternion.fromArray(c.q); this.cam.position.set(c.p[0] - S[0], c.p[1] - S[1], c.p[2] - S[2]); this.viewH = c.viewH || 20; this.redraw();
  }
  updateCam() {
    const b = this.bounds(), s = b.isEmpty() ? new THREE.Sphere(V(), 20) : b.getBoundingSphere(new THREE.Sphere());
    const d = s.center.clone().sub(this.cam.position).dot(this.dir()), r = s.radius * 1.02 + .1;
    if (this.ortho) {
      const h = this.viewH / 2, w = h * this.w / this.h;
      Object.assign(this.orth, { left: -w, right: w, top: h, bottom: -h, near: d - r, far: d + r });
    } else {
      this.persp.aspect = this.w / this.h; this.persp.far = Math.max(1, d + r);
      this.persp.near = Math.max(this.persp.far / 20000, .02, d - r);
    }
    this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld(true);
  }
  render() {
    this.updateCam();
    this.sun.position.copy(this.cam.position).add(V(.5, .9, .6).applyQuaternion(this.cam.quaternion).multiplyScalar(50));
    this.sun.target.position.copy(this.cam.position).add(this.dir()); this.sun.target.updateMatrixWorld();
    this.renderer.render(this.scene, this.cam); this.drawOver();
  }

  /* ---------- raio e encaixe ---------- */
  ray(x, y) {
    const nx = x / this.w * 2 - 1, ny = 1 - y / this.h * 2;
    const o = V(nx, ny, -1).unproject(this.cam);
    const d = this.ortho ? this.dir() : o.clone().sub(this.cam.position).normalize();
    return new THREE.Ray(o, d);
  }
  cut(p) { return this.boxPlanes().some(k => k.distanceToPoint(p) < -1e-6) || this.planes.some(k => k.on && k.plane.distanceToPoint(p) < -1e-6); }
  pick(x, y) {
    const ray = this.ray(x, y); let best = null;
    for (const m of this.models.values()) {
      if (!m.visible) continue;
      const r = ray.clone().applyMatrix4(m.inv);
      for (const c of m.chunks) {
        const test = h => {
          if (!h || (best && h.distance >= best.dist)) return false;
          const t = h.faceIndex * 3; let lo = 0, hi = c.n - 1;
          while (lo < hi) { const k = (lo + hi + 1) >> 1; c.starts[k] <= t ? lo = k : hi = k - 1; }
          const id = c.items[lo * 3]; if (this.off(m, id)) return false;
          const p = h.point.clone().applyMatrix4(m.group.matrixWorld); if (this.cut(p)) return false;
          const n = h.face.normal.clone().transformDirection(m.group.matrixWorld); if (n.dot(ray.direction) > 0) n.negate();
          best = { m, id, p, n, dist: h.distance }; return true;
        };
        const f = c.bvh.raycastFirst(r, THREE.DoubleSide);
        if (!f || test(f) || (best && f.distance >= best.dist)) continue;
        c.bvh.raycast(r, THREE.DoubleSide).sort((a, b) => a.distance - b.distance).some(test);
      }
    }
    return best;
  }
  screen(p) { const v = p.clone().project(this.cam); return [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h, v.z]; }
  // Arestas reais do elemento (ignora as diagonais da malha)
  features(m, id) {
    let f = m.feats.get(id); if (f) return f;
    const vs = [], key = new Map(), edges = new Map(), v = V(), a = V(), b = V(), c = V();
    let count = 0; for (const p of m.items.get(id)) count += p[2];
    if (count < 240000) for (const [ch, s, n] of m.items.get(id)) for (let i = s; i < s + n; i += 3) {
      const t = [0, 1, 2].map(j => {
        const k = ch.idx[i + j] * 3; v.set(ch.pos[k], ch.pos[k + 1], ch.pos[k + 2]);
        const h = `${Math.round(v.x * 5e3)},${Math.round(v.y * 5e3)},${Math.round(v.z * 5e3)}`;
        let q = key.get(h); if (q === undefined) { q = vs.length; vs.push(v.clone()); key.set(h, q); } return q;
      });
      if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue;
      const nrm = c.crossVectors(a.subVectors(vs[t[1]], vs[t[0]]), b.subVectors(vs[t[2]], vs[t[0]])).normalize().clone();
      for (let j = 0; j < 3; j++) {
        const p = Math.min(t[j], t[(j + 1) % 3]), q = Math.max(t[j], t[(j + 1) % 3]), h = p * 4194304 + q, e = edges.get(h);
        if (!e) edges.set(h, { p, q, n: nrm, hard: true }); else if (Math.abs(e.n.dot(nrm)) > .966) e.hard = false; else e.hard = true;
      }
    }
    const w = vs.map(p => p.applyMatrix4(m.group.matrixWorld));
    f = [...edges.values()].filter(e => e.hard).map(e => [w[e.p], w[e.q]]);
    if (m.feats.size > 60) m.feats.delete(m.feats.keys().next().value);
    m.feats.set(id, f); return f;
  }
  seen(p) {
    if (this.cut(p)) return false;
    const [x, y] = this.screen(p), h = this.pick(x, y); if (!h) return true;
    const d = p.clone().sub(this.ray(x, y).origin).length();
    return h.dist >= d - Math.max(.004, d * .0015);
  }
  snapAt(x, y) {
    let hit = this.pick(x, y);
    if (!hit) for (let i = 0; i < 8 && !hit; i++) hit = this.pick(x + 10 * Math.cos(i * Math.PI / 4), y + 10 * Math.sin(i * Math.PI / 4));
    if (!hit) return null;
    const pts = [], lines = [];
    for (const [a, b] of this.features(hit.m, hit.id)) {
      const A = this.screen(a), B = this.screen(b); if (Math.abs(A[2]) > 1 || Math.abs(B[2]) > 1) continue;
      const dx = B[0] - A[0], dy = B[1] - A[1], L = dx * dx + dy * dy;
      let t = L ? ((x - A[0]) * dx + (y - A[1]) * dy) / L : 0; t = Math.min(1, Math.max(0, t));
      const dl = Math.hypot(A[0] + t * dx - x, A[1] + t * dy - y); if (dl > 14) continue;
      const da = Math.hypot(A[0] - x, A[1] - y), db = Math.hypot(B[0] - x, B[1] - y);
      if (da < 14) pts.push([da, a, 'canto']); if (db < 14) pts.push([db, b, 'canto']);
      const mid = a.clone().lerp(b, .5), M = this.screen(mid), dm = Math.hypot(M[0] - x, M[1] - y);
      if (L > 3600 && dm < 10) pts.push([dm + 4, mid, 'meio']);
      if (dl < 8) {
        // ponto da aresta mais próximo do raio do cursor, exato também em perspectiva
        const q = V(); this.ray(x, y).distanceSqToSegment(a, b, null, q); lines.push([dl, q, 'aresta']);
      }
    }
    for (const L of [pts, lines]) { L.sort((a, b) => a[0] - b[0]); for (const c of L.slice(0, 6)) if (this.seen(c[1])) return { p: c[1].clone(), kind: c[2], hit }; }
    const direct = this.pick(x, y); return direct ? { p: direct.p, kind: 'face', hit: direct } : null;
  }

  /* ---------- cortes ---------- */
  addPlane(n, p) {
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n.clone().normalize(), p);
    this.planes.push({ plane, on: true }); this.applyPlanes(); return this.planes.length - 1;
  }
  applyPlanes() { this.renderer.clippingPlanes = [...this.planes.filter(p => p.on).map(p => p.plane), ...this.boxPlanes()]; this.redraw(); }
  boxPlanes() {
    const b = this.box; if (!b || !b.on) return [];
    const { min: a, max: c } = b;
    return [new THREE.Plane(V(1, 0, 0), -a.x), new THREE.Plane(V(-1, 0, 0), c.x), new THREE.Plane(V(0, 1, 0), -a.y), new THREE.Plane(V(0, -1, 0), c.y), new THREE.Plane(V(0, 0, 1), -a.z), new THREE.Plane(V(0, 0, -1), c.z)];
  }
  // Envolve a seleção (com folga) ou tudo o que está visível
  makeBox(selected) {
    let b = new THREE.Box3();
    if (selected) for (const [id, s] of this.selection) this.itemsBox(this.models.get(id), s, b);
    if (b.isEmpty()) { const k = this.box; this.box = null; b = this.visibleBox(); this.box = k; selected = false; }
    if (b.isEmpty()) return false;
    b.expandByScalar(selected ? .3 : .02);
    this.box = { min: b.min, max: b.max, on: true, grips: true }; this.applyPlanes(); return true;
  }
  moveFace(ax, side, val) {
    const b = this.box, gap = .02;
    if (side) b.max.setComponent(ax, Math.max(val, b.min.getComponent(ax) + gap)); else b.min.setComponent(ax, Math.min(val, b.max.getComponent(ax) - gap));
    this.applyPlanes();
  }
  // Alças no centro de cada face; somem quando o eixo aponta para a câmera, pois não haveria como arrastar
  grips() {
    const b = this.box; if (!b || !b.on || !b.grips || !['select', 'corte'].includes(this.tool)) return [];
    const out = [], mid = b.min.clone().add(b.max).multiplyScalar(.5);
    for (let ax = 0; ax < 3; ax++) for (const side of [0, 1]) {
      const p = mid.clone().setComponent(ax, (side ? b.max : b.min).getComponent(ax)), n = V().setComponent(ax, side ? 1 : -1);
      const look = this.ortho ? this.dir() : p.clone().sub(this.cam.position).normalize();
      if (!this.front(p) || Math.abs(look.dot(n)) > .985) continue;
      const [x, y] = this.screen(p); out.push({ ax, side, p, n, x, y });
    }
    return out;
  }
  gripAt(x, y) { return [...this.moveGrips(), ...this.grips()].map(g => ({ ...g, d: Math.hypot(g.x - x, g.y - y) })).filter(g => g.d < 13).sort((a, b) => a.d - b.d)[0]; }
  // Posição ao longo do eixo da face mais próxima do raio do cursor
  along(g, x, y) {
    const r = this.ray(x, y), u = V().setComponent(g.ax, 1), w = g.p.clone().sub(r.origin), b = u.dot(r.direction), den = 1 - b * b;
    return den < 1e-4 ? null : g.p.getComponent(g.ax) + (b * w.dot(r.direction) - w.dot(u)) / den;
  }
  planeRange(k) {
    const b = this.bounds(), n = k.plane.normal; let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < 8; i++) { const d = n.x * (i & 1 ? b.max.x : b.min.x) + n.y * (i & 2 ? b.max.y : b.min.y) + n.z * (i & 4 ? b.max.z : b.min.z); lo = Math.min(lo, d); hi = Math.max(hi, d); }
    return [lo - .05, hi + .05];
  }

  /* ---------- medidas ---------- */
  toWorld(p) { const S = this.ref.origin; return [p.x + S[0], p.y + S[1], p.z + S[2]]; }
  toScene(a) { const S = this.ref.origin; return V(a[0] - S[0], a[1] - S[1], a[2] - S[2]); }
  toGeo(a) { const g = this.ref && this.ref.map; if (!g) return null; const c = Math.cos(g.ang), s = Math.sin(g.ang); return [c * a[0] - s * a[1] + g.e, s * a[0] + c * a[1] + g.n, a[2] + g.h]; }
  static value(m) {
    const [a, b, c] = m.pts.map(p => V(...p));
    if (m.kind === 'dist') return a.distanceTo(b);
    if (m.kind === 'ang') return a.clone().sub(b).angleTo(c.clone().sub(b)) / RAD;
    return 0;
  }
  labels(m) {
    if (m.kind === 'dist') return [fmtM(Viewer.value(m))];
    if (m.kind === 'ang') return [`${nf(Viewer.value(m), 2)}°`];
    const g = this.toGeo(m.pts[0]), p = m.pts[0];
    return g ? [`E ${nf(g[0])} m`, `N ${nf(g[1])} m`, `${T('Cota')} ${nf(g[2])} m`] : [`X ${fmtM(p[0])}`, `Y ${fmtM(p[1])}`, `Z ${fmtM(p[2])}`];
  }
  segment(a, b) {
    // recorta no plano próximo para não inverter linhas atrás da câmera
    const n = this.dir(), o = this.cam.position, lim = this.ortho ? -Infinity : this.cam.near;
    const da = a.clone().sub(o).dot(n) - lim, db = b.clone().sub(o).dot(n) - lim;
    if (da < 0 && db < 0) return null;
    if (Number.isFinite(lim)) { if (da < 0) a = a.clone().lerp(b, da / (da - db) + 1e-6); else if (db < 0) b = b.clone().lerp(a, db / (db - da) + 1e-6); }
    return [this.screen(a), this.screen(b)];
  }
  front(p) { return this.ortho || p.clone().sub(this.cam.position).dot(this.dir()) > this.cam.near; }
  drawOver() {
    const g = this.over.getContext('2d'), r = this.renderer.getPixelRatio();
    g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, this.w, this.h);
    if (!this.ref) return;
    g.font = '600 12.5px "Segoe UI", system-ui, sans-serif'; g.textBaseline = 'middle'; g.lineCap = 'round';
    const line = (a, b, col, dash = []) => { const s = this.segment(a, b); if (!s) return; for (const [w, c] of [[4.5, '#ffffffd0'], [2, col]]) { g.setLineDash(c === col ? dash : []); g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.moveTo(s[0][0], s[0][1]); g.lineTo(s[1][0], s[1][1]); g.stroke(); } g.setLineDash([]); };
    const dot = (p, col) => { if (!this.front(p)) return; const [x, y] = this.screen(p); g.beginPath(); g.arc(x, y, 4, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke(); };
    const tag = (p, rows, col, dx = 0, dy = 0) => {
      if (!this.front(p)) return; const [x, y] = this.screen(p), w = Math.max(...rows.map(t => g.measureText(t).width)) + 14, h = rows.length * 16 + 6;
      const L = x + dx - (dx ? 0 : w / 2), T = y + dy - h / 2;
      g.fillStyle = col; g.beginPath(); g.roundRect(L, T, w, h, 4); g.fill(); g.fillStyle = '#fff'; rows.forEach((t, i) => g.fillText(t, L + 7, T + 11 + i * 16));
    };
    const draw = (m, col) => {
      const P = m.pts.map(p => this.toScene(p));
      for (let i = 1; i < P.length; i++) line(P[i - 1], P[i], col);
      P.forEach(p => dot(p, col));
      if (m.kind === 'coord') tag(P[0], this.labels(m), col, 12, -14);
      else if (m.kind === 'dist' && P[1]) tag(P[0].clone().lerp(P[1], .5), this.labels(m), col);
      else if (m.kind === 'ang' && P[2]) tag(P[1], this.labels(m), col, 12, -14);
    };
    this.measures.forEach(m => m.on !== false && draw(m, m.hot ? '#b3420b' : '#0b5f8f'));
    const pts = this.draft.map(p => this.toWorld(p));
    if (pts.length || this.snap) {
      if (this.snap && this.tool !== 'select') pts.push(this.toWorld(this.snap.p));
      const kind = this.tool;
      if (kind === 'dist' || kind === 'ang') draw({ kind, pts }, '#b3420b');
      else if ((kind === 'alinhar' || kind === 'moverp') && pts.length > 1) line(this.toScene(pts[0]), this.toScene(pts[1]), '#b3420b', [6, 5]);
    }
    if (this.clashP) { const P = this.toScene(this.clashP); if (this.front(P)) { const [x, y] = this.screen(P); for (const [w, c] of [[5, '#fff'], [2.4, '#b3420b']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.arc(x, y, 15, 0, 7); g.stroke(); } } }
    if (this.snap && this.tool !== 'select') {
      const [x, y] = this.screen(this.snap.p); g.strokeStyle = '#b3420b'; g.lineWidth = 2; g.beginPath();
      if (this.snap.kind === 'canto') g.rect(x - 6, y - 6, 12, 12);
      else if (this.snap.kind === 'meio') { g.moveTo(x, y - 7); g.lineTo(x + 7, y + 6); g.lineTo(x - 7, y + 6); g.closePath(); }
      else g.arc(x, y, this.snap.kind === 'aresta' ? 6 : 3, 0, 7);
      g.stroke();
    }
    if (this.box && this.box.on && this.box.grips) {
      const { min: a, max: b } = this.box, P = i => V(i & 1 ? b.x : a.x, i & 2 ? b.y : a.y, i & 4 ? b.z : a.z);
      g.strokeStyle = '#b3420b'; g.lineWidth = 1.3; g.beginPath();
      for (let i = 0; i < 8; i++) for (const k of [1, 2, 4]) if (!(i & k)) { const s = this.segment(P(i), P(i | k)); if (s) { g.moveTo(s[0][0], s[0][1]); g.lineTo(s[1][0], s[1][1]); } }
      g.stroke();
      for (const h of this.grips()) {
        const hot = this.hotGrip && this.hotGrip.ax === h.ax && this.hotGrip.side === h.side, col = ['#c0392b', '#23803c', '#1f5fbf'][h.ax];
        const q = this.screen(h.p.clone().addScaledVector(h.n, .01)), t = Math.atan2(q[1] - h.y, q[0] - h.x);
        g.save(); g.translate(h.x, h.y); g.beginPath(); g.arc(0, 0, hot ? 12 : 10, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke();
        g.rotate(t); g.beginPath(); g.moveTo(-5, 0); g.lineTo(5, 0); g.moveTo(-2, -3); g.lineTo(-5, 0); g.lineTo(-2, 3); g.moveTo(2, -3); g.lineTo(5, 0); g.lineTo(2, 3); g.lineWidth = 1.6; g.stroke(); g.restore();
      }
    }
    const mg = this.moveGrips(); if (mg.length) {
      const c = this.screen(this.selCenter());
      for (const h of mg) { const hot = this.hotGrip && this.hotGrip.mv && this.hotGrip.ax === h.ax, col = ['#c0392b', '#23803c', '#1f5fbf'][h.ax], a = Math.atan2(h.y - c[1], h.x - c[0]); for (const [w, k] of [[6, '#fff'], [hot ? 4 : 3, col]]) { g.lineWidth = w; g.strokeStyle = k; g.beginPath(); g.moveTo(c[0], c[1]); g.lineTo(h.x - 8 * Math.cos(a), h.y - 8 * Math.sin(a)); g.stroke(); }
        g.save(); g.translate(h.x, h.y); g.rotate(a); g.beginPath(); g.moveTo(9, 0); g.lineTo(-9, -8); g.lineTo(-9, 8); g.closePath(); g.fillStyle = col; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke(); g.restore(); g.fillStyle = col; g.fillText('XYZ'[h.ax], h.x + 15 * Math.cos(a) - 4, h.y + 15 * Math.sin(a)); }
      g.beginPath(); g.arc(c[0], c[1], 5, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#33414d'; g.stroke();
    }
    // eixos
    const c = [46, this.h - 46], q = this.cam.quaternion.clone().invert();
    [[V(1, 0, 0), '#c0392b', 'X'], [V(0, 1, 0), '#23803c', 'Y'], [V(0, 0, 1), '#1f5fbf', 'Z']].map(([v, col, t]) => [v.applyQuaternion(q), col, t]).sort((a, b) => a[0].z - b[0].z).forEach(([v, col, t]) => {
      g.strokeStyle = g.fillStyle = col; g.lineWidth = 2; g.beginPath(); g.moveTo(...c); g.lineTo(c[0] + v.x * 26, c[1] - v.y * 26); g.stroke(); g.fillText(t, c[0] + v.x * 35 - 4, c[1] - v.y * 35);
    });
  }
  setTool(t) { this.tool = t; this.draft = []; this.snap = null; this.host.dataset.tool = t; this.redraw(); this.emit('tool', t); }
  click(x, y, add) {
    if (!this.models.size) return;
    if (this.tool === 'select' || this.tool === 'mover') { const h = this.pick(x, y); if (h) this.select(h.m.id, [h.id], add); else if (!add) this.select(null); return; }
    if (this.tool === 'corte') { const h = this.pick(x, y); if (h) { this.addPlane(h.n.clone().negate(), h.p.clone().addScaledVector(h.n, -.001)); this.emit('planes'); this.setTool('select'); } return; }
    const s = this.snapAt(x, y); if (!s) return;
    if (this.tool === 'alinhar' && !this.draft.length) this.alignHit = s.hit.m;
    this.draft.push(s.p);
    const need = { dist: 2, ang: 3, coord: 1, alinhar: 2, moverp: 2 }[this.tool];
    if (this.draft.length === need) {
      const d = this.draft; this.draft = [];
      if (this.tool === 'moverp') { this.emit('movepts', d[1].clone().sub(d[0])); return; }
      if (this.tool === 'alinhar') { this.emit('align', this.alignHit, d[1].clone().sub(d[0])); return; }
      this.measures.push({ kind: this.tool, pts: d.map(p => this.toWorld(p)) }); this.emit('measures');
    }
    this.emit('draft'); this.redraw();
  }

  /* ---------- mouse ---------- */
  bind() {
    const el = this.canvas; let drag = null, hover = 0;
    const at = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('pointerdown', e => {
      if (drag) return;
      const [x, y] = at(e); el.setPointerCapture(e.pointerId);
      this.updateCam();
      const grip = e.button === 0 && !e.shiftKey && this.gripAt(x, y);
      if (grip && grip.mv) { drag = { grip, t0: this.along(grip, x, y), at: 0, was: this.moveState(this.selection), moved: true }; this.hotGrip = grip; return; }
      if (grip) { const t0 = this.along(grip, x, y); drag = { grip, off: grip.p.getComponent(grip.ax) - (t0 ?? grip.p.getComponent(grip.ax)), moved: true }; this.hotGrip = grip; return; }
      const h = this.pick(x, y);
      if (h) this.pivot.copy(h.p);
      else { const b = this.bounds(); if (!b.isEmpty() && !this.front(this.pivot)) this.pivot.copy(b.getCenter(V())); }
      drag = { b: e.button, pan: e.button !== 0 || e.shiftKey, x, y, sx: x, sy: y, moved: false };
    });
    el.addEventListener('pointermove', e => {
      const [x, y] = at(e);
      if (drag && drag.was) { const t = this.along(drag.grip, x, y); if (t != null && drag.t0 != null) { const d = t - drag.t0, s = d - drag.at; drag.at = d; const M = new THREE.Matrix4().makeTranslation(drag.grip.n.clone().multiplyScalar(s)); this.transform(this.selection, M); this.emit('moving', drag.grip.ax, d); } return; }
      if (drag && drag.grip) { const t = this.along(drag.grip, x, y); if (t != null) { this.moveFace(drag.grip.ax, drag.grip.side, t + drag.off); this.emit('box'); } return; }
      if (drag) {
        if (!drag.moved && Math.hypot(x - drag.sx, y - drag.sy) < 4) return;
        drag.moved = true; const dx = x - drag.x, dy = y - drag.y; drag.x = x; drag.y = y;
        drag.pan ? this.pan(dx, dy) : this.orbit(dx, dy); return;
      }
      if (hover) return;
      hover = requestAnimationFrame(() => {
        hover = 0; if (!this.models.size) return;
        const g = this.gripAt(x, y), was = this.hotGrip; this.hotGrip = g; el.style.cursor = g ? 'grab' : '';
        if (!!g !== !!was || (g && (g.ax !== was.ax || g.side !== was.side))) this.redraw();
        if (this.tool === 'select' || this.tool === 'corte' || this.tool === 'mover') { const h = this.pick(x, y); this.emit('hover', h && this.toWorld(h.p)); return; }
        this.snap = this.snapAt(x, y); this.emit('hover', this.snap && this.toWorld(this.snap.p), this.snap && this.snap.kind); this.redraw();
      });
    });
    const end = e => { const d = drag; drag = null; if (d && d.was) { this.settle(); this.emit('moved', d.was); return; } if (d && !d.moved && d.b === 0 && e.type === 'pointerup') this.click(d.sx, d.sy, e.ctrlKey || e.metaKey); };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('dblclick', () => { if ((this.tool === 'select' || this.tool === 'mover') && this.selection.size) this.fit(); });
    el.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = at(e); this.zoom(x, y, Math.sign(e.deltaY) * Math.min(1, Math.abs(e.deltaY) / 100 + .1)); }, { passive: false });
  }
  orbit(dx, dy) {
    const q = new THREE.Quaternion().setFromAxisAngle(Z, -dx * .006), right = V(1, 0, 0).applyQuaternion(this.cam.quaternion);
    const pitch = Math.asin(Math.max(-1, Math.min(1, this.dir().z))), np = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, pitch - dy * .006));
    q.multiply(new THREE.Quaternion().setFromAxisAngle(right, np - pitch));
    this.cam.position.sub(this.pivot).applyQuaternion(q).add(this.pivot); this.cam.quaternion.premultiply(q).normalize(); this.redraw();
  }
  pan(dx, dy) {
    const depth = Math.max(.5, this.pivot.clone().sub(this.cam.position).dot(this.dir()));
    const k = (this.ortho ? this.viewH : 2 * depth * Math.tan(FOV / 2 * RAD)) / this.h;
    this.cam.position.add(V(-dx * k, dy * k, 0).applyQuaternion(this.cam.quaternion)); this.redraw();
  }
  zoom(x, y, s) {
    if (!this.models.size) return;
    this.updateCam(); const f = Math.exp(s * .22), h = this.pick(x, y), ray = this.ray(x, y);
    if (this.ortho) {
      const nx = (x / this.w * 2 - 1) * this.w / this.h, ny = 1 - y / this.h * 2, k = this.viewH * (1 - f) / 2;
      this.viewH *= f; this.cam.position.add(V(nx * k, ny * k, 0).applyQuaternion(this.cam.quaternion));
    } else {
      const d = Math.max(1, h ? h.p.distanceTo(this.cam.position) : this.pivot.distanceTo(this.cam.position));
      this.cam.position.addScaledVector(ray.direction, d * (1 - f));
    }
    if (h) this.pivot.copy(h.p);
    this.redraw();
  }
  async image() {
    this.render(); const c = document.createElement('canvas'); c.width = this.canvas.width; c.height = this.canvas.height;
    const g = c.getContext('2d'); g.drawImage(this.canvas, 0, 0); g.drawImage(this.over, 0, 0);
    return new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer());
  }
}
