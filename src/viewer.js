// Motor 3D: modelos, câmera, seleção, encaixe, cortes e anotações. Eixos do IFC (Z para cima), em metros.
import { VERT, letra, sinal, corDe, mostrado } from './eixos.js';
import { newChunk, finish, MAX_VERTS } from './malha.js';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { T, loc } from './idioma.js';
import { TIPOS } from './revisao.js';
import { porJanela } from './janela.js';
import { iniciaNuvem } from './nuvem.js';

const FANT = 0x40000000;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Z = V(0, 0, 1), RAD = Math.PI / 180, FOV = 45;
const nf = (n, d = 3) => n.toLocaleString(loc(), { minimumFractionDigits: d, maximumFractionDigits: d });
// Unidade em que as medidas aparecem; por dentro tudo é metro
const UN = { m: [1, 3, 3], cm: [100, 1, 1], mm: [1000, 0, 1], pol: [1 / .0254, 3, 3], frac: [1 / .0254, 3, 3], pe: [1 / .3048, 2, 3], pefrac: [1 / .3048, 3, 3] };
export const unit = { k: 'm', get f() { return UN[this.k][0]; }, get s() { return { pol: '"', frac: '"', pe: ' ft', pefrac: '' }[this.k] ?? ' ' + this.k; }, get name() { return { pol: T('pol'), frac: T('pol'), pe: 'ft', pefrac: 'ft' }[this.k] || this.k; }, get imp() { return /^(pol|frac|pe|pefrac)$/.test(this.k); } };
// Fração de polegada até 1/16, como em catálogo: 3/4, 1 1/2. O sinal ≈ avisa quando houve arredondamento
export function inchFraction(n) {
  const t = Math.round(Math.abs(n) * 16), near = Math.abs(Math.abs(n) * 16 - t) / 16 * 25.4 > .05 ? '≈ ' : '', w = Math.floor(t / 16);
  let a = t % 16, b = 16; while (a && a % 2 === 0) { a /= 2; b /= 2; }
  return near + (n < 0 && t ? '-' : '') + (a ? (w ? `${w} ` : '') + `${a}/${b}` : String(w));
}
// Pés e polegadas, como nas plantas americanas: 5'-3 3/4". Arredonda a 1/16 de polegada; ≈ avisa quando houve arredondamento
export function peFracao(n) {
  const p = Math.abs(n) * 12, t = Math.round(p * 16), near = Math.abs(p * 16 - t) / 16 * 25.4 > .05 ? '≈ ' : '', w = Math.floor(t / 192);
  return near + (n < 0 && t ? '-' : '') + (w ? `${w}'-${t % 192 && t % 192 < 16 ? '0 ' : ''}` : '') + inchFraction(t % 192 / 16) + '"';
}
export const fmtN = n => { const [f, a, b] = UN[unit.k]; return unit.k === 'frac' ? inchFraction(n * f) : unit.k === 'pefrac' ? peFracao(n * f) : (n * f).toLocaleString(loc(), { minimumFractionDigits: a, maximumFractionDigits: b }).replace(/^-(0(?:[.,]0+)?)$/, '$1'); };
export const fmtM = n => fmtN(n) + unit.s;
// Área: m² nas unidades métricas (mm² quando é muito pequena) e pés ou polegadas quadradas nas outras
export const fmtV = a => (unit.imp ? (a / .028316846592).toLocaleString(loc(), { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + ' ft³' : a.toLocaleString(loc(), { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + ' m³');
export const fmtA = a => { const f = (n, d) => n.toLocaleString(loc(), { minimumFractionDigits: d, maximumFractionDigits: d }); if (a < 0) return '-' + fmtA(-a); if (unit.imp) return a > .0929 ? f(a / .09290304, 2) + ' ft²' : f(a / .00064516, 2) + ' in²'; return a >= .01 ? f(a, a < 10 ? 4 : 2) + ' m²' : f(a * 1e6, 1) + ' mm²'; };

const COLD = Symbol('no disco');
const retasDe = l => { const o = new Map(); for (let i = 0; i < (l || []).length; i += 5) o.set(l[i], l.slice(i + 1, i + 5)); return o; };
const EIXO = ['#c0392b', '#1e7a37', '#1f5fbf'];
const GUIA = /^(eixo|dist|poli|area|menos|volume|moverp|edref|edlinha|ednotas)$/;
// Cruzamento de duas retas no plano: ponto e posição em cada uma
function cruza({ a, b }, { a: c, b: d }) { const ux = b.x - a.x, uy = b.y - a.y, wx = d.x - c.x, wy = d.y - c.y, D = ux * wy - uy * wx; if (Math.abs(D) < 1e-9 * Math.hypot(ux, uy) * Math.hypot(wx, wy) || !D) return null; const t = ((c.x - a.x) * wy - (c.y - a.y) * wx) / D, u = ((c.x - a.x) * uy - (c.y - a.y) * ux) / D; return { t, u, p: a.clone().lerp(b, t) }; }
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
    this.mats = { solid: mat(back), glass: mat({ transparent: true, depthWrite: false }), ghost: mat({ transparent: true, opacity: .16, depthWrite: false }), veu: mat({ transparent: true, depthWrite: false, ...back }) };
    this.selMat = new THREE.MeshLambertMaterial({ color: '#0a84c6', emissive: '#0a4f86', emissiveIntensity: .6, side: THREE.DoubleSide, transparent: true, opacity: .85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.canvas = this.renderer.domElement;
    this.over = document.createElement('canvas'); this.over.className = 'over';
    host.append(this.canvas, this.over);
    this.deltas = true; this.marks = []; this.notes = []; this.budget = 6e8; this.used = 0; this.loads = 0; this.arrived = []; this.canvas.addEventListener('webglcontextrestored', () => { this.occ = null; for (const m of this.models.values()) for (const c of m.chunks) { c.q = c.probe = null; c.ask = c.occ = false; } for (const [m, c] of this.ecos()) this.unload(m, c); this.redraw(); });
    this.nuvem = iniciaNuvem(this); this.pivot = V(); this.lookFrom(V(-1, 1.2, -.8));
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
  // Resto do modelo transparente, para o que está selecionado aparecer através de tudo
  setDim(on) { if (!!this.dim === !!on) return; this.dim = !!on; this.applyMats(); }
  setStyle(s) { this.leve = false; this.style = s; this.xray = s === 'raiox'; this.applyMats(); return this.makeEdges(); }
  // As arestas são calculadas só quando pedidas, em vários processos
  // Arestas ligadas por padrão, menos em modelos enormes, onde só entram a pedido. O limite vem da memória e da placa de vídeo (tetoArestas, em triângulos)
  okLines() { let n = 0, eco = false; for (const m of this.models.values()) for (const c of m.chunks) { n += (c.eco ? c.ni : c.idx.length) / 3; eco ||= c.eco; } this.tris = n; return this.wantLines || n <= (this.tetoArestas || (eco ? 6e6 : 12e6)); }
  // Se a imagem engasga num modelo grande, as arestas somem enquanto a câmera anda e voltam quando ela para
  get semLinhas() { return !!(this.leve && this.moving && this.style === 'arestas'); }
  makeEdges() {
    if (!this.lined) return Promise.resolve(); const jobs = [];
    // Em modelos enormes as arestas gastariam gigabytes: só são calculadas se a pessoa pedir
    if (!this.okLines()) { this.emit('heavy', this.tris); return Promise.resolve(); } for (const m of this.models.values()) for (const c of m.chunks) if (!c.lines && !c.lining && !c.noLines && (!c.eco || c.on)) { c.lining = true; jobs.push([m, c]); } if (!jobs.length) return Promise.resolve();
    this.emit('edges', jobs.length); const n = Math.min(jobs.length, this.cores || 2); return Promise.all(Array.from({ length: n }, () => new Promise(done => {
      const w = new Worker('worker-arestas.js'); let cur = null; const next = async () => {
        cur = jobs.shift(); if (!cur) { w.terminate(); done(); return; } const [m, c] = cur, gone = () => this.models.get(m.id) !== m || !m.chunks.includes(c) || (c.eco && !c.on); if (gone()) { c.lining = false; next(); return; }
        // No modo econômico a malha vem do disco em segundo plano; o modelo pode ser fechado enquanto isso
        let d = c; if (c.eco) try { d = await c.read(); } catch { c.lining = false; next(); return; } if (gone()) { c.lining = false; next(); return; } w.postMessage({ k: 0, pos: d.pos, idx: d.idx, items: c.items });
      };
      w.onerror = () => { cur[1].lining = false; cur[1].noLines = true; w.terminate(); done(); }; w.onmessage = ({ data: d }) => { const [m, c] = cur; c.lining = false; if (d.error) c.noLines = true; if (!d.error && this.models.get(m.id) === m && m.chunks.includes(c) && (!c.eco || c.on)) this.addLines(m, c, d); next(); }; next();
    }))).then(() => { this.emit('edges', 0); this.redraw(); });
  }
  addLines(m, c, d) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(d.p, 3)); g.setAttribute('na', new THREE.BufferAttribute(d.a, 4, true)); g.setAttribute('nb', new THREE.BufferAttribute(d.b, 4, true)); g.boundingSphere = c.geo.boundingSphere; if (c.eco) for (const k of ['position', 'na', 'nb']) g.attributes[k].onUpload(function () { this.array = null; });
    const [a, b] = this.lineMats.map((x, i) => { const l = new THREE.LineSegments(g, x); l.renderOrder = 1.5 - i * .1; m.group.add(l); return l; }); c.lines = { g, a, b, items: d.items }; this.lineIndex(m, c); this.lineVis(c); this.redraw();
  }
  lineIndex(m, c) {
    const { g, items } = c.lines; if (!g.index) { if (!this.algumOff(m)) return; g.setIndex(new THREE.BufferAttribute(new Uint32Array(g.attributes.position.count), 1)); } const x = g.index.array; let k = 0; for (let i = 0; i < items.length; i += 3) if (!this.off(m, items[i])) for (let j = items[i + 1], e = j + items[i + 2]; j < e; j++) x[k++] = j; g.index.needsUpdate = true; g.setDrawRange(0, k);
  }
  lineVis(c, on = true) { if (!c.lines) return; on = on && this.lined && !this.duo && !this.dim && !this.semLinhas; c.lines.a.visible = on; c.lines.b.visible = on && this.style === 'ocultas'; }
  dropLines(c) { if (!c.lines) return; c.lines.a.removeFromParent(); c.lines.b.removeFromParent(); c.lines.g.dispose(); c.lines = null; }
  emit(n, ...a) { this.on[n] && this.on[n](...a); }
  redraw() { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.render(); }); }
  // Em movimento: se os quadros ficam lentos, as peças que aparecem muito pequenas voltam só quando a câmera para
  motion() {
    const t = performance.now(); if (this.moving && this.beat) { const d = t - this.beat; if (d < 400) this.pace = (this.pace || 16) * .8 + d * .2; } this.beat = t; this.moving = true; if (this.pace > 45 && this.tris > 5e6) this.leve = true;
    this.minPx = this.pace > 45 ? 14 : this.pace > 30 ? 7 : this.pace > 24 ? 3 : 0; clearTimeout(this.rest); this.rest = setTimeout(() => { this.moving = false; this.minPx = 0; this.beat = 0; this.redraw(); }, 160);
  }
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
    const m = { step: /^(STEP|DWG|DXF|NWD|NWC|SolidWorks|Inventor)( 2D| \d+)?$/.test(d.schema) || !!d.boneco || !!d.malha, boneco: !!d.boneco, plan: d.plan ? { alpha: 1, top: false, ...d.plan, centers: d.centers, marcos: d.marcos, irmaos: new Map((d.irmaos || []).flatMap(g => g.map(i => [i, g]))), travadas: new Set(), retas: retasDe(d.retas), desl: new Set(d.hidden || []) } : null, extras: [], yup: false, id, name, origin: d.origin, map: d.map, chunks: [], items: new Map(), hidden: new Set(), deleted: new Set(), supr: new Set(), tintas: new Map(), vidros: new Map(), moves: new Map(), orig: new Map(), scale: 1, visible: true, off: [0, 0, 0], rot3: [0, 0, 0], group: new THREE.Group(), feats: new Map(), hasSel: false };
    for (const c of chunks) {
      if (c.eco) { this.addPaged(m, c); continue; }
      this.addPlain(m, c);
    }
    for (const b of d.nuvens || []) this.nuvem.poe(m, b);
    const b0 = new THREE.Box3(); for (const c of m.chunks) b0.union(c.geo.boundingBox); for (const x of m.nuvens || []) b0.union(x.caixa); m.c0 = b0.getCenter(V()); // centro de giro, sempre o do arquivo original
    for (const i of d.imgs || []) this.imagem(m, i);
    this.models.set(id, m); this.scene.add(m.group); if (m.plan && this.dark) this.tint(m);
    this.place(m); this.applyMats();
    m.far = !first && this.farAway(m); this.leve = false; this.makeEdges();
    return m;
  }
  imagem(m, i) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(i.pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(i.uv, 2)); const t = new THREE.DataTexture(i.rgba, i.w, i.h); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; const x = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: i.op, depthWrite: false, side: THREE.DoubleSide })); x.renderOrder = 1.5; x.userData.ent = i.id; m.group.add(x); m.extras.push(x);  return x; }
  // Fundo escuro do ambiente 2D: cada planta tem as cores para os dois fundos
  tint(m) { for (const c of m.chunks) if (c.col2) c.geo.setAttribute('color', new THREE.BufferAttribute(this.dark ? c.col2 : c.col, 4, true)); }
  // Cores da planta por peça. fn devolve null (como no arquivo), { para } (tudo) ou { de, para } (só o que tinha aquela cor); pares para fundo claro e escuro
  recolor(m, fn) {
    const T = (m.tocados ||= new Set()); let mexeu = false;
    for (const c of m.chunks) {
      if (!c.col2) continue; for (let i = 0; i < c.n; i++) {
        const id = c.items[i * 3], f = fn(id); if (!f && !T.has(id)) continue; mexeu = true; const A = (c.colo ||= c.col.slice()), B = (c.col2o ||= c.col2.slice());
        for (let j = c.starts[i], e = j + c.items[i * 3 + 2]; j < e; j++) { const q = c.idx[j] * 4, muda = f && (!f.de || (A[q] === f.de[0][0] && A[q + 1] === f.de[0][1] && A[q + 2] === f.de[0][2])); for (let k = 0; k < 3; k++) { c.col[q + k] = muda ? f.para[0][k] : A[q + k]; c.col2[q + k] = muda ? f.para[1][k] : B[q + k]; } }
      }
    } if (mexeu) { T.clear(); for (const id of m.items.keys()) if (fn(id)) T.add(id); this.tint(m); this.redraw(); }
  }
  setDark(on) { this.dark = on; this.scene.background = new THREE.Color(on ? (this.flat ? '#000000' : '#1d242b') : this.flat ? '#f7f9fa' : '#e9edf1'); for (const m of this.models.values()) if (m.plan) this.tint(m); this.redraw(); }
  // Tamanho do modelo em relação ao arquivo original. keep: 'base' mantém o centro da base no lugar; 'origem', a origem do arquivo
  async setScale(m, scale, keep, store, onP) {
    const k = scale / m.scale; if (!(k > 0) || Math.abs(k - 1) < 1e-12) return; const foot = () => { const b = this.modelBox(m), c = b.getCenter(V()); return V(c.x, c.y, b.min.z); }, was = foot(), old = m.eco ? m.chunks.map(c => c.key) : [];
    await this.convert(m, !!m.eco, store, onP, k); if (this.models.get(m.id) !== m) return; old.forEach(x => window.pc.geoDrop(x));
    m.scale = scale; m.origin = m.origin.map(x => x * k); m.c0.multiplyScalar(k); for (const D of m.moves.values()) for (const j of [12, 13, 14]) D.elements[j] *= k; this.place(m);
    if (keep === 'base') { const d = was.sub(foot()); m.off = [m.off[0] + d.x, m.off[1] + d.y, m.off[2] + d.z].map(x => (Math.abs(x) < 1e-9 ? 0 : x)); this.place(m); }
    this.clearClash?.(); this.refreshSel(m); this.redraw();
  }
  addPlain(m, c) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(c.pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(c.nrm, 4, true));
      g.setAttribute('color', new THREE.BufferAttribute(c.col, 4, true));
      g.setIndex(new THREE.BufferAttribute(c.idx, 1)); // só vira uma cópia quando algo é ocultado
      g.computeBoundingSphere(); g.computeBoundingBox();
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', g.attributes.position); pg.setIndex(new THREE.BufferAttribute(c.idx, 1));
      const n = c.items.length / 3, starts = new Uint32Array(n);
      let big = 0; for (let i = 0; i < c.info.length; i += 7) big = Math.max(big, Math.hypot(c.info[i + 3] - c.info[i], c.info[i + 4] - c.info[i + 1], c.info[i + 5] - c.info[i + 2]));
      const ch = { ...c, big, geo: g, n, starts, bvh: c.bvh instanceof MeshBVH ? c.bvh : MeshBVH.deserialize(c.bvh, pg, { setIndex: false }) };
      for (let i = 0; i < n; i++) {
        const e = c.items[i * 3]; starts[i] = c.items[i * 3 + 1];
        const part = [ch, starts[i], c.items[i * 3 + 2]], a = m.items.get(e);
        a ? a.push(part) : m.items.set(e, [part]);
      }
      if (ch.plan) ch.noLines = true;
      ch.mesh = new THREE.Mesh(g); ch.mesh.renderOrder = c.transp ? 1 : 0;
      ch.selGeo = new THREE.BufferGeometry();
      ch.selGeo.setAttribute('position', g.attributes.position); ch.selGeo.setAttribute('normal', g.attributes.normal);
      ch.selGeo.boundingSphere = g.boundingSphere;
      ch.sel = new THREE.Mesh(ch.selGeo, ch.plan === 'wire' ? (this.selWire ||= new THREE.MeshBasicMaterial({ color: '#0a84c6', wireframe: true, depthTest: false, transparent: true })) : this.selMat); ch.sel.visible = false; ch.sel.renderOrder = 2;
      m.group.add(ch.mesh, ch.sel); m.chunks.push(ch); if (m.tintas.size || m.vidros.size) this.tinge(m, ch); return ch;
  }

  /* ---------- modo econômico ---------- */
  // Troca o modo de um modelo já aberto, sem reler o arquivo. store(bloco, n) grava um bloco e devolve o resumo
  // k: também multiplica o tamanho do modelo em relação à origem do arquivo
  async convert(m, eco, store, onP = () => {}, k = 1) {
    const ocos = !!m.fant?.size; if (ocos) this.desvaza(m);
    const old = m.chunks, next = [], pair = new Map(), moved = new Set(m.moves.keys());
    for (let i = 0; i < old.length; i++) {
      const c = old[i]; if (this.models.get(m.id) !== m) return; const info = c.info.slice();
      if (moved.size) for (let k = 0; k < c.items.length / 3; k++) if (moved.has(c.items[k * 3])) { const b = new THREE.Box3(), s = c.items[k * 3 + 1]; for (let j = s, e = s + c.items[k * 3 + 2]; j < e; j++) { const q = c.idx[j] * 3; b.expandByPoint(V(c.pos[q], c.pos[q + 1], c.pos[q + 2])); } info.set([...b.min.toArray(), ...b.max.toArray()], k * 7); }
      if (k !== 1) {
        const S = c.eco ? c.mem || await c.read() : c, pos = Float32Array.from(S.pos, x => x * k), had = !c.eco || !!c.mem; if (!had) c.mem = S; const x = MeshBVH.serialize(c.bvh, { cloneBuffers: true }); if (!had) c.mem = null;
        for (let q = 0; q < info.length; q++) info[q] *= q % 7 === 6 ? k * k : k; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(S.idx, 1)); const t = MeshBVH.deserialize({ ...x, index: null }, g, { setIndex: false }); t.refit();
        const r = { transp: c.transp, plan: c.plan, col2: c.col2, items: c.items, info, pos, nrm: S.nrm, col: S.col, idx: S.idx, bvh: t }; if (eco) { const y = MeshBVH.serialize(t, { cloneBuffers: false }); r.bvh = { version: y.version, roots: y.roots, indirectBuffer: y.indirectBuffer }; }
        const n = eco ? await store(r, i) : r; next.push(n); pair.set(c, n); onP((i + 1) / old.length); if (!eco && !(i & 3)) await new Promise(q => setTimeout(q)); continue;
      }
      let n; if (eco) { const x = MeshBVH.serialize(c.bvh, { cloneBuffers: false }); n = await store({ transp: c.transp, items: c.items, info, pos: c.pos, nrm: c.nrm, col: c.col, idx: c.idx, bvh: { version: x.version, roots: x.roots, indirectBuffer: x.indirectBuffer } }, i); }
      else { const d = await c.read(); if (!c.mem) c.mem = d; n = { transp: c.transp, items: c.items, info, pos: d.pos, nrm: d.nrm, col: d.col, idx: d.idx, bvh: c.bvh }; if (!c.pin) { c.drop(); c.mem = null; } }
      next.push(n); pair.set(c, n); onP((i + 1) / old.length);
    }
    for (const c of old) { this.freeQuery(c); this.dropLines(c); if (c.eco) { c.pin = false; this.unload(m, c); c.drop(); c.mem = null; } c.mesh.removeFromParent(); c.sel.removeFromParent(); c.geo.dispose(); c.selGeo.dispose(); }
    if (k !== 1) this.nuvem.escala(m, k); m.chunks = []; m.items = new Map((m.nuvens || []).map(x => [x.id, []])); m.eco = false; for (const n of next) { const ch = eco ? (this.addPaged(m, n), n) : this.addPlain(m, n); pair.set(n, ch); }
    for (const l of m.orig.values()) for (const o of l) { o.c = pair.get(pair.get(o.c)) || o.c; if (k !== 1) o.pos = Float32Array.from(o.pos, x => x * k); }
    m.hasSel = true; m.feats.clear(); this.refreshHidden(m); this.applyMats(); this.makeEdges(); this.redraw(); if (ocos) this.emit('revaza', m);
  }
  addPaged(m, c) {
    const g = (c.geo = new THREE.BufferGeometry()), b = new THREE.Box3(), n = (c.n = c.items.length / 3); m.eco = true; c.starts = new Uint32Array(n);
    for (let i = 0; i < n; i++) { const e = c.items[i * 3], k = i * 7; c.starts[i] = c.items[i * 3 + 1]; const part = [c, c.starts[i], c.items[i * 3 + 2], i], a = m.items.get(e); a ? a.push(part) : m.items.set(e, [part]); if (c.info[k] <= c.info[k + 3]) { b.expandByPoint(V(c.info[k], c.info[k + 1], c.info[k + 2])); b.expandByPoint(V(c.info[k + 3], c.info[k + 4], c.info[k + 5])); } }
    g.boundingBox = b; g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); c.mesh = new THREE.Mesh(g); c.mesh.renderOrder = c.transp ? 1 : 0; c.mesh.visible = false;
    c.selGeo = new THREE.BufferGeometry(); c.selGeo.boundingSphere = g.boundingSphere; c.sel = new THREE.Mesh(c.selGeo, this.selMat); c.sel.visible = false; c.sel.renderOrder = 2; m.group.add(c.mesh, c.sel); m.chunks.push(c);
  }
  *ecos() { for (const m of this.models.values()) if (m.eco) for (const c of m.chunks) if (c.eco) yield [m, c]; }
  // A malha de seleção usa os mesmos dados da principal: solta antes de descartar
  freeSel(c) { const g = c.selGeo; g.deleteAttribute('position'); g.deleteAttribute('normal'); if (g.index === c.geo.index) g.setIndex(null); g.dispose(); }
  fill(m, c, d) {
    const g = c.geo, keep = c.pin; this.freeSel(c); g.dispose(); const free = a => (keep ? a : a.onUpload(function () { this.array = null; })); if (!c.on) this.used += c.bytes;
    g.setAttribute('position', free(new THREE.BufferAttribute(d.pos, 3))); g.setAttribute('normal', free(new THREE.BufferAttribute(d.nrm, 4, true))); g.setAttribute('color', free(new THREE.BufferAttribute(this.pintado(m, c, d.col, d.idx), 4, true)));
    let x = d.idx, k = x.length; const veu = this.temVeu(m, c); let kc = 0; c.full = !veu && (!this.algumOff(m) || this.offs(m, c) === 0); if (!c.full) { x = new Uint32Array(k); [kc, k] = this.ordena(m, c, d.idx, x); x = k ? x.slice(0, k) : x.slice(0, 3); } else if (keep) x = x.slice();
    g.setIndex(free(new THREE.BufferAttribute(x, 1))); g.setDrawRange(0, k); this.grupos(m, c, veu, kc, k); c.on = true; c.redo = false; c.mesh.visible = true; this.rev = (this.rev || 0) + 1; this.selPaged(m, c, d.idx);
  }
  unload(m, c) { if (!c.on || c.pin) return; this.dropLines(c); this.freeSel(c); c.geo.dispose(); for (const k of ['position', 'normal', 'color']) c.geo.deleteAttribute(k); c.geo.setIndex(null); c.on = c.mesh.visible = c.sel.visible = false; this.used -= c.bytes; }
  offs(m, c) { let n = 0; for (let i = 0; i < c.n; i++) if (this.off(m, c.items[i * 3])) n++; return n; }
  selPaged(m, c, idx) {
    const set = this.selection.get(m.id); this.freeSel(c); c.sel.visible = false; if (!set || !c.on) return; const l = []; let n = 0; for (let i = 0; i < c.n; i++) { const e = c.items[i * 3]; if (set.has(e) && !this.off(m, e)) { l.push(i); n += c.items[i * 3 + 2]; } } if (!l.length) return;
    c.selGeo.setAttribute('position', c.geo.attributes.position); c.selGeo.setAttribute('normal', c.geo.attributes.normal);
    if (l.length === c.n && c.full) c.selGeo.setIndex(c.geo.index); else { if (!idx && !c.mem) { c.warm().then(() => { if (c.on && this.models.get(m.id) === m) { this.selPaged(m, c); this.redraw(); } }, () => {}); m.hasSel = true; return; } idx ||= c.idx; const x = new Uint32Array(n); let k = 0; for (const i of l) { const s = c.starts[i], q = c.items[i * 3 + 2]; x.set(idx.subarray(s, s + q), k); k += q; } c.selGeo.setIndex(new THREE.BufferAttribute(x, 1)); }
    c.sel.visible = m.hasSel = true;
  }
  pinChunk(m, c) { if (c.pin) return; c.fix(); this.fill(m, c, c.mem); }
  // Escolhe o que merece estar carregado: o que está à vista, começando pelas peças que aparecem maiores
  stream() {
    const all = [], F = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse)), S = new THREE.Sphere(), K = this.h / (2 * Math.tan(FOV / 2 * RAD)); let sum = 0, small = 0;
    for (const [m, c] of this.ecos()) {
      S.copy(c.geo.boundingSphere).applyMatrix4(m.group.matrixWorld); const d = Math.max(this.slack(.01), S.center.distanceTo(this.cam.position) - S.radius), px = this.ortho ? c.big * this.h / this.viewH : c.big * K / d;
      if (c.seen !== m.vis || c.seen === undefined) { c.dead = this.offs(m, c) === c.n; c.seen = m.vis; }
      c.cand = m.visible && !c.dead && px >= 1.2 && F.intersectsSphere(S); if (c.on) { c.mesh.visible = m.visible && !c.occ && (!this.minPx || px >= this.minPx); this.lineVis(c, c.mesh.visible); }
      c.pri = c.pin ? 1e12 : !m.visible || c.dead || c.occ || !F.intersectsSphere(S) ? 0 : px; c.want = false; all.push([m, c]);
    }
    if (!all.length) return 0; all.sort((a, b) => b[1].pri - a[1].pri);
    for (const [, c] of all) { if (!c.pri) break; if (c.pri >= 1.2 && sum + c.bytes <= this.budget) { c.want = true; sum += c.bytes; } else if (!c.on) small++; }
    // Trechos que já chegaram do disco entram poucos por quadro, para o movimento não engasgar
    let room = this.hurry ? 1e9 : this.moving ? 2e6 : 9e6; while (this.arrived.length && room > 0) {
      const [m, c, d] = this.arrived.shift(); this.loads--; c.busy = false; if (this.models.get(m.id) !== m || !m.chunks.includes(c) || (c.on && !c.redo) || !c.want) continue; room -= c.bytes;
      if (!c.on && this.used + c.bytes > this.budget) for (const [q, x] of all.filter(y => y[1].on && !y[1].want).reverse()) { this.unload(q, x); if (this.used + c.bytes <= this.budget) break; }
      this.fill(m, c, d); if (c.lines) this.lineIndex(m, c);
    }
    if (this.arrived.length) this.redraw();
    const miss = all.filter(([, c]) => c.want && (!c.on || c.redo) && !c.busy), now = performance.now(); let idle = false;
    // O que saiu da vista ou ficou tapado deixa a memória depois de alguns segundos
    for (const [m, c] of all) { if (c.redo && !c.want) this.unload(m, c); if (c.want || !c.on || c.pin) { c.out = 0; continue; } if (!c.out) c.out = now; if (now - c.out > 8000 && !this.moving && !(this.folga && this.used < this.budget * .85)) this.unload(m, c); else idle = true; } clearTimeout(this.away); if (idle) this.away = setTimeout(() => this.redraw(), 8200);
    for (const [m, c] of miss) {
      if (this.loads >= 4) break; this.loads++; c.busy = true;
      c.read().then(d => { this.arrived.push([m, c, d]); }, e => { this.loads--; c.bad = (c.bad || 0) + 1; if (c.bad > 2) console.error(e); else c.busy = false; }).then(() => this.redraw());
    }
    const left = miss.length + 0; if (!left && !this.loads && this.lined && all.some(([, c]) => c.on && !c.lines && !c.lining && !c.noLines) && this.okLines()) this.makeEdges();
    const say = (left || this.loads ? 1 : 0) + ':' + (small ? 1 : 0); if (say !== this.said) { this.said = say; this.emit('stream', left || this.loads, small); } return left + this.loads;
  }
  async settled() { this.hurry = true; this.minPx = 0; this.moving = false; try { await this.calm(); } finally { this.hurry = false; } }
  async calm() { for (let i = 0, same = 0, rev = -1; i < 600; i++) { this.updateCam(); same = !this.stream() && rev === this.rev ? same + 1 : 0; rev = this.rev; if (same > 5) return; await new Promise(r => setTimeout(r, 25)); this.render(); } }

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
    m.group.quaternion.copy(q); m.group.position.copy(p); m.group.updateMatrixWorld(true); for (const x of m.extras || []) x.scale.setScalar(m.scale);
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
  // Peças criadas ou refeitas na edição 2D ficam em blocos próprios, trocados por inteiro a cada mudança
  sobrepoe(m, d) {
    for (const c of m.feitos || []) { this.freeQuery(c); this.dropLines(c); m.group.remove(c.mesh, c.sel); c.geo.dispose(); c.selGeo.dispose(); m.chunks.splice(m.chunks.indexOf(c), 1); for (let i = 0; i < c.n; i++) { m.items.delete(c.items[i * 3]); m.orig.delete(c.items[i * 3]); } }
    m.feitos = d.chunks.map(c => this.addPlain(m, c)); m.subst = d.subst; for (const x of (m.extras || []).filter(x => x.userData.feito)) { x.removeFromParent(); x.geometry.dispose(); x.material.map.dispose(); x.material.dispose(); m.extras.splice(m.extras.indexOf(x), 1); } for (const i of d.imgs) { this.imagem(m, i).userData.feito = true; }
    const P = m.plan, C = (P.cBase ||= P.c0 || P.centers.slice()), M = (P.mBase ||= P.m0 || (P.marcos || new Float32Array()).slice()), junta = (a, b) => { const o = new Float32Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; }; P.c0 = junta(C, d.cen); P.m0 = junta(M, d.marcos);
    for (const [i, q] of retasDe(d.retas)) P.retas.set(i, q); for (const g of [m.moves, m.deleted, m.hidden]) for (const k of [...g.keys()]) if (!m.items.has(k)) g.delete(k); const s = this.selection.get(m.id); if (s) { for (const k of [...s]) if (!m.items.has(k) || m.subst.has(k)) s.delete(k); if (!s.size) this.selection.delete(m.id); }
    for (const c of m.feitos) for (let i = 0; i < c.n; i++) { const e = c.items[i * 3], D = m.moves.get(e); if (D) this.setMove(m, e, D); } this.tint(m); this.place(m); this.applyMats(); this.settle(); this.refreshHidden(m);
  }
  // Centros e pontos notáveis da planta acompanham as peças movidas
  segue(m) { const P = m.plan; if (!P?.centers) return; const C0 = (P.c0 ||= P.centers.slice()), M0 = (P.m0 ||= (P.marcos || new Float32Array()).slice()), k = m.scale; P.centers = C0.slice(); P.marcos = M0.slice(); if (m.moves.size) for (const [A, raio] of [[P.centers, true], [P.marcos, false]]) for (let i = 0; i < A.length; i += 4) { const D = m.moves.get(A[i + 3]); if (!D) continue; const e = D.elements, x = A[i] * k, y = A[i + 1] * k; A[i] = (e[0] * x + e[4] * y + e[12]) / k; A[i + 1] = (e[1] * x + e[5] * y + e[13]) / k; if (raio) A[i + 2] *= Math.hypot(e[0], e[1]); } for (const x of m.extras || []) { const D = m.moves.get(x.userData.ent); x.matrixAutoUpdate = !D; if (D) { x.matrix.copy(D).multiply(new THREE.Matrix4().makeScale(k, k, k)); x.matrixWorldNeedsUpdate = true; } } }
  setMove(m, id, D) {
    const parts = m.items.get(id); if (!parts) return; for (const p of parts) if (p[0].eco) this.pinChunk(m, p[0]); let o = m.orig.get(id);
    if (!o) m.orig.set(id, (o = parts.map(([c, s, n]) => { const k = [...new Set(c.idx.subarray(s, s + n))].sort((a, b) => a - b); return { c, k, pos: Float32Array.from(k.flatMap(i => [c.pos[i * 3], c.pos[i * 3 + 1], c.pos[i * 3 + 2]])), nrm: Int8Array.from(k.flatMap(i => [c.nrm[i * 4], c.nrm[i * 4 + 1], c.nrm[i * 4 + 2]])) }; })));
    const e = (D || new THREE.Matrix4()).elements, q = Math.hypot(e[0], e[1], e[2]) || 1; // q: peça escalada; a normal continua com tamanho 1
    for (const { c, k, pos, nrm } of o) {
      for (let i = 0; i < k.length; i++) for (let j = 0; j < 3; j++) { c.pos[k[i] * 3 + j] = e[j] * pos[i * 3] + e[4 + j] * pos[i * 3 + 1] + e[8 + j] * pos[i * 3 + 2] + e[12 + j]; c.nrm[k[i] * 4 + j] = Math.round((e[j] * nrm[i * 3] + e[4 + j] * nrm[i * 3 + 1] + e[8 + j] * nrm[i * 3 + 2]) / q); }
      const a = k[0], n = k[k.length - 1] - a + 1; for (const [t, w] of [['position', 3], ['normal', 4]]) { const x = c.geo.attributes[t]; x.addUpdateRange(a * w, n * w); x.needsUpdate = true; } c.stale = true;
    }
    if (D) m.moves.set(id, D); else { m.moves.delete(id); m.orig.delete(id); } m.feats.delete(id); for (const x of m.nuvens || []) if (x.id === id) this.nuvem.ajusta(m, x);
  }
  // Modelo inteiro selecionado: anda como um bloco, pela posição do modelo, e não peça por peça
  whole(m, set) { if ((m.plan && this.flat) || !set || set.size < m.items.size - m.deleted.size || m.items.size === m.deleted.size) return false; for (const e of m.items.keys()) if (!set.has(e) && !m.deleted.has(e)) return false; return true; }
  moveModel(m, M) {
    const T = m.group.matrixWorld.clone().premultiply(M), p = V(), q = new THREE.Quaternion(); T.decompose(p, q, V()); const tidy = x => (Math.abs(x - Math.round(x * 1e4) / 1e4) < 1e-7 ? Math.round(x * 1e4) / 1e4 || 0 : x);
    m.off = [0, 0, 0]; m.rot3 = [0, 0, 0]; this.place(m); const e = new THREE.Euler().setFromQuaternion(q.multiply(m.group.quaternion.clone().invert()), 'ZYX');
    m.rot3 = [e.x, e.y, e.z].map(a => tidy(a / RAD)); this.place(m); m.off = p.sub(m.group.position).toArray().map(tidy); this.place(m);
  }
  // Aplica uma transformação da cena às peças selecionadas
  transform(sel, M) { const at = this.selC && this.selC.clone().applyMatrix4(M); for (const [id, set] of sel) { const m = this.models.get(id); if (this.whole(m, set)) { this.moveModel(m, M); continue; } const L = m.inv.clone().multiply(M).multiply(m.group.matrixWorld); for (const e of set) if (m.items.has(e)) this.setMove(m, e, L.clone().multiply(m.moves.get(e) || new THREE.Matrix4())); } this.selC = at; this.redraw(); }
  // Escala só as peças selecionadas em volta de um ponto da cena. Devolve como estavam, para desfazer
  escalaSel(sel, f, c) {
    const M = new THREE.Matrix4().makeTranslation(c).multiply(new THREE.Matrix4().makeScale(f, f, f)).multiply(new THREE.Matrix4().makeTranslation(c.clone().negate())), was = [];
    for (const [id, set] of sel) { const m = this.models.get(id), L = m.inv.clone().multiply(M).multiply(m.group.matrixWorld); for (const e of set) if (m.items.has(e)) { const D = m.moves.get(e); was.push([id, e, D?.clone() || null]); this.setMove(m, e, L.clone().multiply(D || new THREE.Matrix4())); } }
    this.selC = null; this.settle(); return was;
  }
  // O IFC não guarda escala por peça: lá ela sai no tamanho original, no mesmo centro
  rigida(m, e, D) {
    const k = D.elements, q = Math.hypot(k[0], k[1], k[2]); if (Math.abs(q - 1) < 1e-4) return [k.slice(), false]; const b = new THREE.Box3(), p = V(); for (const { pos } of m.orig.get(e) || []) for (let i = 0; i < pos.length; i += 3) b.expandByPoint(p.set(pos[i], pos[i + 1], pos[i + 2]));
    const c = b.isEmpty() ? V() : b.getCenter(V()), R = D.clone(); for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) R.elements[i] /= q; R.setPosition(0, 0, 0); const t = c.clone().applyMatrix4(D).sub(c.clone().applyMatrix4(R)); return [R.setPosition(t).elements.slice(), true];
  }
  settle() { for (const m of this.models.values()) if (m.plan) this.segue(m); for (const m of this.models.values()) for (const c of m.chunks) if (c.stale) { c.stale = false; c.bvh.refit(); c.geo.computeBoundingBox(); c.geo.computeBoundingSphere(); c.selGeo.boundingSphere = c.geo.boundingSphere; this.dropLines(c); } this.makeEdges(); this.redraw(); }
  moveState(sel) { const o = []; for (const [id, set] of sel) { const m = this.models.get(id); if (this.whole(m, set)) { o.push([id, null, m.off.some(Boolean) || m.rot3.some(Boolean) ? { off: [...m.off], rot3: [...m.rot3] } : null]); continue; } for (const e of set) if (m.items.has(e)) o.push([id, e, m.moves.get(e)?.clone() || null]); } return o; }
  setMoveState(l) { for (const [id, e, D] of l) { const m = this.models.get(id); if (m && e === null) { m.off = D ? [...D.off] : [0, 0, 0]; m.rot3 = D ? [...D.rot3] : [0, 0, 0]; this.place(m); } else if (m) this.setMove(m, e, D); } this.selC = null; this.settle(); }
  selCenter() { if (!this.selC) { const b = new THREE.Box3(); for (const [id, s] of this.selection) this.itemsBox(this.models.get(id), s, b); this.selC = b.isEmpty() ? null : b.getCenter(V()); } return this.selC; }
  moveGrips() {
    if (this.tool !== 'mover' || !this.selection.size) return []; const c = this.selCenter(); if (!c || !this.front(c)) return [];
    const L = 78 * (this.ortho ? this.viewH : 2 * Math.max(this.slack(.05), c.clone().sub(this.cam.position).dot(this.dir())) * Math.tan(FOV / 2 * RAD)) / this.h, out = [];
    for (let ax = 0; ax < 3; ax++) { const n = V().setComponent(ax, 1), look = this.ortho ? this.dir() : c.clone().sub(this.cam.position).normalize(); if (Math.abs(look.dot(n)) > .97) continue; const p = c.clone().addScaledVector(n, L), [x, y] = this.screen(p); out.push({ ax, side: 1, p, n, x, y, mv: true }); }
    return out;
  }

  /* ---------- tubos vazados ---------- */
  // Troca a malha de algumas peças. A original fica no bloco, com um número de fantasma que nunca é desenhado, para poder voltar
  // novos: Map(peça -> { pos, nrm, idx, col: [r, g, b, a] })
  vaza(m, novos) {
    m.fant ||= new Set(); m.trocas ||= new Map(); const mexe = new Set(), movidas = [], por = [newChunk(false), newChunk(true)], feitos = [];
    const poe = (c, transp) => { if (c.items.length) finish(c, d => { const { t, ...x } = d; feitos.push(x); }); por[transp ? 1 : 0] = newChunk(transp); };
    for (const [id, g] of novos) {
      if (m.trocas.has(id) || !m.items.has(id)) continue; const D = m.moves.get(id); if (D) { movidas.push([id, D.clone()]); this.setMove(m, id, null); const I = D.clone().invert(), R = new THREE.Matrix3().setFromMatrix4(I), q = V(); for (let i = 0; i < g.pos.length; i += 3) { q.set(g.pos[i], g.pos[i + 1], g.pos[i + 2]).applyMatrix4(I).toArray(g.pos, i); q.set(g.nrm[i], g.nrm[i + 1], g.nrm[i + 2]).applyMatrix3(R).toArray(g.nrm, i); } } const l = [], partes = m.items.get(id); let transp = false;
      for (const [c, s] of partes) { transp ||= c.transp; let i = c.starts.indexOf(s); while (i >= 0 && c.items[i * 3] !== id) i = c.starts.indexOf(s, i + 1); if (i < 0) continue; c.items[i * 3] = id + FANT; m.fant.add(id + FANT); l.push([c, i]); mexe.add(c); }
      m.trocas.set(id, { l, partes }); m.items.set(id, []); /* fica no mesmo lugar da lista; a parte nova entra em addPlain */ m.feats.delete(id); m.pesoC?.delete(id);
      let c = por[transp ? 1 : 0]; const nv = g.pos.length / 3; if (c.pos.n / 3 + nv > MAX_VERTS) { poe(c, transp); c = por[transp ? 1 : 0]; } const b = c.pos.n / 3, s = c.idx.n; c.pos.need(nv * 3); c.nrm.need(nv * 4); c.col.need(nv * 4); c.idx.need(g.idx.length);
      c.pos.a.set(g.pos, b * 3); for (let i = 0; i < nv; i++) { for (let k = 0; k < 3; k++) c.nrm.a[(b + i) * 4 + k] = g.nrm[i * 3 + k]; c.nrm.a[(b + i) * 4 + 3] = 0; c.col.a.set(g.col, (b + i) * 4); } for (let i = 0; i < g.idx.length; i++) c.idx.a[s + i] = g.idx[i] + b; c.pos.n += nv * 3; c.nrm.n += nv * 4; c.col.n += nv * 4; c.idx.n += g.idx.length; c.items.push(id, s, g.idx.length);
    }
    por.forEach((c, i) => poe(c, !!i)); m.ocos = [...(m.ocos || []), ...feitos.map(c => this.addPlain(m, c))]; this.refaz(m, mexe, movidas);
  }
  // Volta as peças pedidas, ou todas, ao que veio no arquivo
  desvaza(m) {
    if (!m.trocas?.size) return; const mexe = new Set(), movidas = [];
    for (const id of m.trocas.keys()) { const D = m.moves.get(id); if (D) { movidas.push([id, D.clone()]); this.setMove(m, id, null); } }
    for (const c of m.ocos || []) { this.freeQuery(c); this.dropLines(c); c.mesh.removeFromParent(); c.sel.removeFromParent(); c.geo.dispose(); c.selGeo.dispose(); m.chunks.splice(m.chunks.indexOf(c), 1); }
    for (const [id, { l, partes }] of m.trocas) { for (const [c, i] of l) { c.items[i * 3] = id; mexe.add(c); } m.items.set(id, partes); m.feats.delete(id); m.pesoC?.delete(id); } m.ocos = []; m.trocas.clear(); m.fant.clear(); this.refaz(m, mexe, movidas);
  }
  refaz(m, mexe, movidas) { for (const c of mexe) this.dropLines(c); for (const [id, D] of movidas) this.setMove(m, id, D); m.compC = null; m.hasSel = true; if (movidas.length) this.settle(); this.refreshHidden(m); this.applyMats(); this.makeEdges(); this.emit('malhas', m); this.redraw(); }
  // Malha de cada peça em coordenadas do próprio arquivo (STEP e DWG)
  removeModel(id) {
    const m = this.models.get(id); if (!m) return;
    for (const c of m.chunks) { this.freeQuery(c); if (c.eco) { c.pin = false; this.unload(m, c); c.drop(); c.mem = null; } this.dropLines(c); c.geo.dispose(); c.selGeo.dispose(); } if (m.eco) window.pc.geoDrop(m.id);
    this.clearClash(); this.setColor(m, null); m.pm?.wire.dispose(); m.pm?.fill.dispose(); for (const x of m.extras || []) { x.geometry.dispose(); x.material.map.dispose(); x.material.dispose(); } this.nuvem.tira(m); this.scene.remove(m.group); this.models.delete(id); this.selection.delete(id);
    if (!this.models.size) { this.ref = null; this.measures = []; this.planes = []; this.box = null; this.draft = []; this.snap = null; this.applyPlanes(); }
    this.redraw();
  }
  modelBox(m) {
    const b = new THREE.Box3();
    for (const c of m.chunks) b.union(c.geo.boundingBox.clone().applyMatrix4(m.group.matrixWorld));
    return m.nuvens ? this.nuvem.caixa(m, null, b) : b;
  }
  // Maior medida da peça. Peça inclinada: a diagonal da caixa enganaria, então procura a direção mais comprida pelos vértices
  tamanho(m, e) {
    const P = m.items.get(e) || []; let n = 0; for (const p of P) n += p[2]; if (!n) return 0; const dado = c => (c.eco && !c.pin ? c.mem : c);
    // Bloco que está só no disco: vale a caixa da peça
    if (P.some(p => !dado(p[0]))) { const b = new THREE.Box3(); for (const [c, , , i] of P) if (c.eco && !c.pin) { const a = c.info, k = i * 7; b.expandByPoint(V(a[k], a[k + 1], a[k + 2])).expandByPoint(V(a[k + 3], a[k + 4], a[k + 5])); } return Math.max(...b.getSize(V()).toArray()) * m.scale; }
    const passo = Math.max(1, Math.floor(n / 3000)), pt = []; for (const [c, s, q] of P) { const d = dado(c); for (let i = s; i < s + q; i += passo) { const k = d.idx[i] * 3; pt.push(d.pos[k], d.pos[k + 1], d.pos[k + 2]); } }
    const longe = a => { let r = a, L = -1; for (let i = 0; i < pt.length; i += 3) { const d = (pt[i] - pt[a]) ** 2 + (pt[i + 1] - pt[a + 1]) ** 2 + (pt[i + 2] - pt[a + 2]) ** 2; if (d > L) { L = d; r = i; } } return [r, L]; }, [a] = longe(0), [b] = longe(a), u = [0, 1, 2].map(k => pt[b + k] - pt[a + k]), l = Math.hypot(...u) || 1;
    // A diagonal liga cantos opostos: projeta nas arestas do sentido do comprimento, que são as mais longas quase paralelas a ela
    let melhor = 0, dir = u.map(x => x / l); for (const [c, s, q] of P) { const d = dado(c); for (let i = s, t = 0; i + 2 < s + q && t < 6000; i += 3, t++) for (let j = 0; j < 3; j++) { const x = d.idx[i + j] * 3, y = d.idx[i + (j + 1) % 3] * 3, w = [d.pos[y] - d.pos[x], d.pos[y + 1] - d.pos[x + 1], d.pos[y + 2] - d.pos[x + 2]], L = Math.hypot(...w), co = Math.abs(w[0] * u[0] + w[1] * u[1] + w[2] * u[2]) / (L * l || 1); if (co > .8) { const [lo, hi] = [Infinity, -Infinity], nota = L * co * co * co; if (nota > melhor) { melhor = nota; dir = w.map(z => z / L); } } } }
    let lo = Infinity, hi = -Infinity; for (let i = 0; i < pt.length; i += 3) { const h = pt[i] * dir[0] + pt[i + 1] * dir[1] + pt[i + 2] * dir[2]; if (h < lo) lo = h; if (h > hi) hi = h; } return (hi - lo) * m.scale;
  }
  itemsBox(m, ids, b = new THREE.Box3()) {
    const v = V(), M = m.group.matrixWorld;
    for (const e of ids) for (const [c, s, n, i] of m.items.get(e) || []) if (c.eco && !c.pin) { const a = c.info, k = i * 7; if (a[k] <= a[k + 3]) for (let q = 0; q < 8; q++) b.expandByPoint(v.set(a[k + (q & 1 ? 3 : 0)], a[k + (q & 2 ? 4 : 1)], a[k + (q & 4 ? 5 : 2)]).applyMatrix4(M)); } else for (let i = s; i < s + n; i++) { const k = c.idx[i] * 3; b.expandByPoint(v.set(c.pos[k], c.pos[k + 1], c.pos[k + 2]).applyMatrix4(m.group.matrixWorld)); }
    return m.nuvens ? this.nuvem.caixa(m, ids instanceof Set ? ids : new Set(ids), b) : b;
  }
  // Linhas e preenchimentos da planta 2D, sem luz: cor do arquivo ou uma cor só
  planMat(m, kind) {
    const a = m.plan.alpha * (this.duo || this.dim ? .2 : 1), key = [m.color, a, m.plan.top, m.plan.mult].join(); if (m.pm?.key !== key) {
      m.pm?.wire.dispose(); m.pm?.fill.dispose(); const o = { color: m.color || '#ffffff', vertexColors: !m.color, transparent: a < 1 || m.plan.top, opacity: a, depthTest: !m.plan.top, side: THREE.DoubleSide, ...(m.plan.mult ? { blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true } : {}) };
      m.pm = { key, wire: new THREE.MeshBasicMaterial({ ...o, wireframe: true }), fill: new THREE.MeshBasicMaterial({ ...o, opacity: a * .85, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }) };
    } return m.pm[kind];
  }
  // Trechos da planta a até px pixels do ponteiro, do mais perto ao mais longe: { d, a, b, id } em coordenadas da cena
  planNear(m, x, y, px, livre) {
    const ray = this.ray(x, y).applyMatrix4(m.inv), k = -ray.origin.z / ray.direction.z; if (!(k > 0) || !Number.isFinite(k) || Math.abs(ray.direction.z) < 1e-3) return []; const p = ray.origin.clone().addScaledVector(ray.direction, k), w = p.clone().applyMatrix4(m.group.matrixWorld), un = this.ortho ? this.viewH / this.h : 2 * Math.max(1e-6, w.clone().sub(this.cam.position).dot(this.dir())) * Math.tan(FOV / 2 * RAD) / this.h, r = un * px / Math.max(.15, Math.abs(ray.direction.z)), out = [];
    for (const c of m.chunks) if (c.plan === 'wire') c.bvh.shapecast({ intersectsBounds: b => b.min.x <= p.x + r && b.max.x >= p.x - r && b.min.y <= p.y + r && b.max.y >= p.y - r, intersectsTriangle: (t, i) => {
      const dx = t.b.x - t.a.x, dy = t.b.y - t.a.y, L = dx * dx + dy * dy, u = L ? Math.max(0, Math.min(1, ((p.x - t.a.x) * dx + (p.y - t.a.y) * dy) / L)) : 0, d = Math.hypot(t.a.x + u * dx - p.x, t.a.y + u * dy - p.y); if (d > r || out.length > 4000) return false; let lo = 0, hi = c.n - 1; const q = i * 3; while (lo < hi) { const z = (lo + hi + 1) >> 1; c.starts[z] <= q ? lo = z : hi = z - 1; } const id = c.items[lo * 3]; if (this.off(m, id) || (livre && m.plan.travadas.has(id))) return false;
      out.push({ d, id, c, i, a: t.a.clone().applyMatrix4(m.group.matrixWorld), b: t.b.clone().applyMatrix4(m.group.matrixWorld), p: new THREE.Vector3(t.a.x + u * dx, t.a.y + u * dy, t.a.z).applyMatrix4(m.group.matrixWorld) }); return false;
    } });
    return out.sort((a, b) => a.d - b.d);
  }
  applyMats() {
    for (const m of this.models.values()) { m.group.visible = m.visible; if (m.plan) { for (const c of m.chunks) { c.mesh.material = this.planMat(m, c.plan); c.mesh.renderOrder = (m.plan.top ? 5 : 1.6) + (c.plan === 'wire' ? .2 : 0); } continue; } for (const c of m.chunks) { this.veste(m, c); this.lineVis(c); } }
    this.redraw();
  }
  // Uma cor única para o modelo inteiro; null volta às cores do IFC
  setColor(m, color) {
    const old = m.mats; m.color = color; m.mats = null; const peca = m.tintas.size || m.vidros.size; if (peca) for (const c of m.chunks) this.tinge(m, c);
    if (color && !peca) {
      const mk = o => new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, ...o });
      m.mats = { solid: mk({ polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }), glass: mk({ transparent: true, opacity: .4, depthWrite: false }), ghost: mk({ transparent: true, opacity: .28, depthWrite: false }) };
    }
    this.applyMats(); if (old) Object.values(old).forEach(x => x.dispose());
  }
  // Cores por peça: m.tintas guarda { peça: '#rrggbb' }. As cores do arquivo (c.col) não mudam; o que se desenha é uma cópia pintada
  pintado(m, c, col, idx) {
    if (!m.tintas.size && !m.vidros.size) return col; let o = null; const rgb = new Map(), lin = h => { let k = rgb.get(h); if (!k) { const x = new THREE.Color(h); rgb.set(h, (k = [x.r, x.g, x.b].map(y => Math.round(y * 255)))); } return k; };
    for (let i = 0; i < c.n; i++) { const h = m.tintas.get(c.items[i * 3]) || m.color, a = m.vidros.get(c.items[i * 3]); if (!h && !a) continue; o ||= col.slice(); const k = h && lin(h); for (let j = c.starts[i], e = j + c.items[i * 3 + 2]; j < e; j++) { const q = idx[j] * 4; if (k) { o[q] = k[0]; o[q + 1] = k[1]; o[q + 2] = k[2]; } if (a) o[q + 3] = Math.round(a * (c.transp ? col[q + 3] : 255)); } }
    return o || col;
  }
  tinge(m, c) {
    if (c.eco) { if (!c.on) return; if (c.mem) { this.fill(m, c, c.mem); if (c.lines) this.lineIndex(m, c); } else c.redo = true; return; }
    const o = this.pintado(m, c, c.col, c.idx), a = c.geo.attributes.color; if (a.array === o) return;
    if (a.array !== c.col) { a.array.set(o); a.needsUpdate = true; } else c.geo.setAttribute('color', new THREE.BufferAttribute(o, 4, true));
  }
  // Pinta algumas peças; null devolve a cor de antes
  setTintas(m, pares) {
    const had = m.tintas.size > 0, mexe = new Set(); for (const [e, h] of pares) { if (!m.items.has(e)) continue; h ? m.tintas.set(e, h) : m.tintas.delete(e); for (const p of m.items.get(e)) mexe.add(p[0]); }
    if (m.color && had !== m.tintas.size > 0) this.setColor(m, m.color); if (m.color) for (const c of m.chunks) mexe.add(c); for (const c of mexe) this.tinge(m, c); this.redraw();
  }
  // Bytes de geometria que estão na placa agora
  naPlaca() { let n = this.used; for (const m of this.models.values()) for (const c of m.chunks) if (!c.eco && !c.freed) n += c.pos.byteLength + c.nrm.byteLength + c.col.byteLength + c.idx.byteLength; return n; }
  // Reescreve o índice de desenho só com o que está visível
  refreshHidden(m) {
    for (const x of m.extras || []) if (x.userData.ent) x.visible = !this.off(m, x.userData.ent);
    m.vis = (m.vis || 0) + 1;
    for (const c of m.chunks) {
      if (c.eco) { if (!c.on) continue; const n = this.offs(m, c); if (n === c.n && !c.pin) this.unload(m, c); else if (n || !c.full) { if (c.mem) { this.fill(m, c, c.mem); if (c.lines) this.lineIndex(m, c); } else c.redo = true; } continue; }
      const veu = this.temVeu(m, c), none = !veu && !this.algumOff(m) && !m.subst?.size; if (none && c.geo.index.array === c.idx) { if (c.lines) this.lineIndex(m, c); continue; }
      if (c.geo.index.array === c.idx) c.geo.index.array = c.idx.slice(); const a = c.geo.index.array; let k = 0, kc = 0;
      if (none) { a.set(c.idx); k = c.idx.length; } else {
        [kc, k] = this.ordena(m, c, c.idx, a);
      }
      this.grupos(m, c, veu, kc, k); c.geo.index.needsUpdate = true; c.geo.setDrawRange(0, k); if (c.lines) this.lineIndex(m, c);
    }
    this.refreshSel(m); this.redraw();
  }
  /* ---------- transparência por peça ---------- */
  // m.vidros guarda { peça: opacidade de 0 a 1 }. No bloco, as peças opacas vêm primeiro e as transparentes depois, cada parte com o seu material
  temVeu(m, c) { if (m.vidros.size) for (let i = 0; i < c.n; i++) if (m.vidros.has(c.items[i * 3])) return true; return false; }
  ordena(m, c, idx, out) {
    let k = 0, kc = 0; for (const veu of [false, true]) { if (veu) { kc = k; if (!m.vidros.size) break; } for (let i = 0; i < c.n; i++) { const e = c.items[i * 3]; if (m.vidros.has(e) !== veu || this.off(m, e)) continue; const s = c.starts[i], n = c.items[i * 3 + 2]; out.set(idx.subarray(s, s + n), k); k += n; } } return [kc, k];
  }
  grupos(m, c, veu, kc, k) { c.geo.clearGroups(); c.veu = veu; if (veu) { if (kc) c.geo.addGroup(0, kc, 0); if (k > kc) c.geo.addGroup(kc, k - kc, 1); } this.veste(m, c); }
  // Material do bloco conforme o modo visual
  veste(m, c) {
    if (m.plan) return; const papel = !this.duo && (this.style === 'visiveis' || this.style === 'ocultas'), fantasma = this.xray || this.duo || this.dim, M = m.mats || this.mats, x = papel ? this.paper : M[fantasma ? 'ghost' : c.transp ? 'glass' : 'solid'];
    c.mesh.material = c.veu ? [x, papel || fantasma ? x : this.mats.veu] : x;
  }
  // Muda a opacidade de algumas peças; 1 ou null volta ao normal
  setVidros(m, pares) {
    const had = m.vidros.size > 0, mexe = new Set(); for (const [e, a] of pares) { if (!m.items.has(e)) continue; a > 0 && a < 1 ? m.vidros.set(e, a) : m.vidros.delete(e); for (const p of m.items.get(e)) if (p[0].mesh) mexe.add(p[0]); }
    if (m.color && had !== m.vidros.size > 0) { this.setColor(m, m.color); for (const c of m.chunks) mexe.add(c); }
    for (const c of mexe) this.tinge(m, c); this.refreshHidden(m); this.applyMats();
  }
  algumOff(m) { return m.fant?.size > 0 || m.hidden.size > 0 || m.deleted.size > 0 || m.supr.size > 0; }
  // Suprimida: continua na árvore, mas fora da vista, do peso, das interferências e das exportações até ser reativada
  fora(m, e) { return m.deleted.has(e) || m.supr.has(e); }
  setSupr(m, ids, on) {
    const s = this.selection.get(m.id); for (const e of ids) if (m.items.has(e)) { if (on) { m.supr.add(e); s?.delete(e); } else m.supr.delete(e); }
    if (s && !s.size) this.selection.delete(m.id); this.refreshHidden(m);
  }
  // Peça oculta embaixo do ponteiro: por um instante, só as ocultas contam
  pickOculta(x, y) { this.soOcultas = true; try { return this.pick(x, y); } finally { this.soOcultas = false; } }
  off(m, e) { if (this.soOcultas) return !m.hidden.has(e) || m.deleted.has(e) || m.supr.has(e) || !!m.fant?.has(e); return (m.fant !== undefined && m.fant.has(e)) || m.hidden.has(e) || m.deleted.has(e) || m.supr.has(e) || (m.subst !== undefined && m.subst.has(e)); }
  // Apagar só tira do programa e das exportações; o arquivo original fica como está
  setDeleted(m, ids, del) {
    const s = this.selection.get(m.id);
    for (const e of ids) if (del) { m.deleted.add(e); s?.delete(e); } else m.deleted.delete(e);
    if (s && !s.size) this.selection.delete(m.id); this.refreshHidden(m);
  }
  outsideBox(m) {
    const out = []; if (!this.box) return out;
    for (const e of m.items.keys()) if (!this.fora(m, e) && !this.itemsBox(m, [e]).intersectsBox(this.box)) out.push(e);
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
  showAll() { for (const m of this.models.values()) { if (m.hidden.size) { m.hidden = new Set(this.flat && m.plan ? m.plan.desl : []); this.refreshHidden(m); } m.visible = true; } this.applyMats(); this.emit('visibility'); }

  /* ---------- seleção ---------- */
  select(id, ids = [], add = false) {
    const pl = id != null && this.models.get(id)?.plan; if (pl) { if (ids.length === 1 && pl.irmaos.has(ids[0])) { const g = pl.irmaos.get(ids[0]), was = add && this.selection.get(id)?.has(ids[0]); if (was) { const s = this.selection.get(id); g.forEach(i => s.delete(i)); if (!s.size) this.selection.delete(id); ids = []; } else ids = g; } }
    if (!add) this.selection.clear();
    if (id != null) {
      const s = this.selection.get(id) || new Set();
      for (const e of ids) add && ids.length === 1 && s.has(e) ? s.delete(e) : s.add(e);
      s.size ? this.selection.set(id, s) : this.selection.delete(id);
    }
    this.selC = null; for (const m of this.models.values()) this.refreshSel(m);
    this.redraw(); this.emit('select');
  }
  setSelection(map) { for (const [id, s] of map) { const p = this.models.get(id)?.plan; if (p?.irmaos.size && s.size < 2e5) for (const i of [...s]) for (const k of p.irmaos.get(i) || []) s.add(k); } this.selection = map; this.selC = null; for (const m of this.models.values()) this.refreshSel(m); this.redraw(); this.emit('select'); }
  refreshSel(m) {
    const set = this.selection.get(m.id);
    if (!set && !m.hasSel) return;
    const by = new Map();
    if (set) for (const e of set) if (!this.off(m, e)) for (const p of m.items.get(e) || []) { const a = by.get(p[0]); a ? a.push(p) : by.set(p[0], [p]); }
    m.hasSel = by.size > 0;
    for (const c of m.chunks) {
      if (c.eco) { this.selPaged(m, c); continue; }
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
    for (const m of this.models.values()) if (m.visible) this.algumOff(m) || m.subst?.size ? this.itemsBox(m, [...m.items.keys()].filter(e => !this.off(m, e)), b) : b.union(this.modelBox(m));
    if (this.box && this.box.on && !b.isEmpty()) { const k = b.clone().intersect(this.box); if (!k.isEmpty()) return k; }
    return b;
  }
  fit(selected = true) {
    let b = new THREE.Box3();
    if (selected) for (const [id, s] of this.selection) this.itemsBox(this.models.get(id), s, b);
    if (b.isEmpty()) b = this.visibleBox();
    if (b.isEmpty()) return;
    const c = b.getCenter(V()), inv = this.cam.quaternion.clone().invert(), t = Math.tan(FOV / 2 * RAD), side = this.w > 640 ? this.padR || 0 : 0, asp = (this.w - side) / this.h; // padR: faixa da direita coberta por um painel
    let dist = .002, half = .001;
    for (let i = 0; i < 8; i++) {
      const p = V(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).sub(c).applyQuaternion(inv);
      const r = Math.max(Math.abs(p.y), Math.abs(p.x) / asp) * 1.12;
      dist = Math.max(dist, r / t + p.z); half = Math.max(half, r);
    }
    this.viewH = half * 2; if (this.ortho) dist = Math.max(dist, half / t);
    this.cam.position.copy(c).addScaledVector(this.dir(), -dist); this.pivot.copy(c); if (side) this.pan(-side / 2, 0); this.redraw();
  }
  view(name) {
    const d = { cima: [0, 0, -1], baixo: [0, 0, 1], frente: [0, 1, 0], tras: [0, -1, 0], esquerda: [1, 0, 0], direita: [-1, 0, 0], iso: [-1, 1.2, -.8] }[name];
    this.lookFrom(V(...d), name === 'cima' ? V(0, 1, 0) : name === 'baixo' ? V(0, -1, 0) : Z);
    this.fit(false);
  }
  setOrtho(on) {
    if (on === this.ortho) return;
    const t = 2 * Math.tan(FOV / 2 * RAD), depth = Math.max(this.slack(.2), this.pivot.clone().sub(this.cam.position).dot(this.dir()));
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
    const d = s.center.clone().sub(this.cam.position).dot(this.dir()), r = s.radius * 1.02 + Math.min(.1, s.radius * .1 + 1e-4); this.radius = s.radius;
    if (this.ortho) {
      const h = this.viewH / 2, w = h * this.w / this.h;
      Object.assign(this.orth, { left: -w, right: w, top: h, bottom: -h, near: d - r, far: d + r });
    } else {
      this.persp.aspect = this.w / this.h; this.persp.far = Math.max(1e-3, r * .1, d + r);
      this.persp.near = Math.max(this.persp.far / 20000, Math.min(.02, r * .01), d - r);
    }
    this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld(true);
  }
  render() {
    this.updateCam();
    this.sun.position.copy(this.cam.position).add(V(.5, .9, .6).applyQuaternion(this.cam.quaternion).multiplyScalar(50));
    this.sun.target.position.copy(this.cam.position).add(this.dir()); this.sun.target.updateMatrixWorld();
    this.cull(); this.stream(); this.nuvem.quadro(); this.renderer.render(this.scene, this.cam); this.occlusion(); this.drawOver();
  }
  // Pergunta à placa de vídeo quais blocos estão inteiros atrás de outros: desenha a caixa de cada um, sem pintar nada, e vê se algum pixel passa
  occlusion() {
    const t = performance.now(); if (!this.hurry && t - (this.occAt || 0) < 110) { this.occLate ||= setTimeout(() => { this.occLate = 0; this.redraw(); }, 120); return; } this.occAt = t;
    const gl = this.renderer.getContext(), off = this.xray || this.duo || this.dim || this.style === 'ocultas'; if (off) { for (const m of this.models.values()) for (const c of m.chunks) if (c.occ) { c.occ = false; this.redraw(); } return; }
    if (!this.occ) { const g = new THREE.BoxGeometry(1, 1, 1); g.deleteAttribute('normal'); g.deleteAttribute('uv'); this.occ = { g, scene: new THREE.Scene(), mat: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }) }; this.occ.scene.matrixWorldAutoUpdate = false; }
    const { g, scene, mat } = this.occ, use = [], p = V(), s = V(), near = this.ortho ? 0 : this.cam.near * 2 + this.slack(.02);
    for (const m of this.models.values()) if (m.visible && m.chunks.length > 2) for (const c of m.chunks) {
      if (!c.cand) { if (!c.ask) c.occ = false; continue; } if (c.ask) continue; const b = c.geo.boundingBox; b.getCenter(p); b.getSize(s); const e = this.slack(.004) + s.length() * 5e-4; s.addScalar(e * 2);
      // Câmera dentro da caixa: sempre visível
      const q = this.cam.position.clone().applyMatrix4(m.inv); if (!this.ortho && Math.abs(q.x - p.x) < s.x / 2 + near && Math.abs(q.y - p.y) < s.y / 2 + near && Math.abs(q.z - p.z) < s.z / 2 + near) { if (c.occ) { c.occ = false; this.redraw(); } continue; }
      if (!c.probe) { c.probe = new THREE.Mesh(g, mat); c.probe.frustumCulled = c.probe.matrixAutoUpdate = false; c.probe.onBeforeRender = () => { c.q ||= gl.createQuery(); gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, c.q); }; c.probe.onAfterRender = () => { gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE); c.ask = true; }; }
      c.probe.matrixWorld.makeScale(s.x, s.y, s.z).setPosition(p).premultiply(m.group.matrixWorld); use.push(c);
    }
    if (use.length) { scene.children = use.map(c => c.probe); const r = this.renderer, a = r.autoClear; r.autoClear = false; r.render(scene, this.cam); r.autoClear = a; scene.children = []; gl.flush(); }
    clearTimeout(this.poll); this.poll = setTimeout(() => this.answers(), 16);
  }
  answers() {
    const gl = this.renderer.getContext(); let wait = 0, change = false;
    for (const m of this.models.values()) for (const c of m.chunks) if (c.ask) { if (!gl.getQueryParameter(c.q, gl.QUERY_RESULT_AVAILABLE)) { wait++; continue; } c.ask = false; const hid = !gl.getQueryParameter(c.q, gl.QUERY_RESULT); if (hid !== !!c.occ) { c.occ = hid; change = true; } }
    if (change) { this.rev = (this.rev || 0) + 1; this.redraw(); } if (wait) this.poll = setTimeout(() => this.answers(), 16);
  }
  freeQuery(c) { if (c.q) this.renderer.getContext().deleteQuery(c.q); c.q = null; c.ask = false; }
  // Modo rápido: não desenha blocos fora da vista ou menores que um pixel, e devolve a memória de vídeo dos que não aparecem há algum tempo
  cull() {
    const F = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse)), S = new THREE.Sphere(), K = this.h / (2 * Math.tan(FOV / 2 * RAD)), now = performance.now();
    for (const m of this.models.values()) for (const c of m.chunks) {
      if (c.eco) continue; S.copy(c.geo.boundingSphere).applyMatrix4(m.group.matrixWorld); const d = Math.max(this.slack(.01), S.center.distanceTo(this.cam.position) - S.radius), px = this.ortho ? c.big * this.h / this.viewH : c.big * K / d;
      c.cand = m.visible && px >= .8 && c.geo.drawRange.count > 0 && F.intersectsSphere(S); const on = c.cand && !c.occ && (!this.minPx || px >= this.minPx); c.mesh.visible = on; this.lineVis(c, on); if (on || c.sel.visible) c.last = now;
      else if (!c.freed && c.last && now - c.last > 15000) { c.geo.dispose(); c.selGeo.dispose(); c.lines?.g.dispose(); c.freed = true; } if (on) c.freed = false;
    }
    clearTimeout(this.tidy); if ([...this.models.values()].some(m => m.chunks.some(c => !c.eco && !c.mesh.visible && !c.freed && c.last))) this.tidy = setTimeout(() => this.redraw(), 16000);
  }

  /* ---------- raio e encaixe ---------- */
  ray(x, y) {
    const nx = x / this.w * 2 - 1, ny = 1 - y / this.h * 2;
    const o = V(nx, ny, -1).unproject(this.cam);
    const d = this.ortho ? this.dir() : o.clone().sub(this.cam.position).normalize();
    return new THREE.Ray(o, d);
  }
  cut(p) { return this.boxPlanes().some(k => k.distanceToPoint(p) < -1e-6) || this.planes.some(k => k.on && k.plane.distanceToPoint(p) < -1e-6); }
  pick(x, y, reto) {
    const ray = reto || this.ray(x, y), list = [], at = V(); let best = null;
    for (const m of this.models.values()) {
      if (!m.visible) continue;
      const r = ray.clone().applyMatrix4(m.inv); for (const c of m.chunks) if (!c.eco || c.on) { const b = c.geo.boundingBox, near = b.containsPoint(r.origin) ? 0 : r.intersectBox(b, at) ? at.distanceTo(r.origin) : -1; if (near >= 0 || !c.eco) list.push([Math.max(0, near), m, r, c]); }
    }
    list.sort((a, b) => a[0] - b[0]); // do mais perto para o mais longe, para ler o mínimo do disco
    {
      for (const [near, m, r, c] of list) {
        if (best && near > best.dist) break;
        const test = h => {
          if (!h || (best && h.distance >= best.dist)) return false;
          const t = h.faceIndex * 3; let lo = 0, hi = c.n - 1;
          while (lo < hi) { const k = (lo + hi + 1) >> 1; c.starts[k] <= t ? lo = k : hi = k - 1; }
          const id = c.items[lo * 3]; if (this.off(m, id)) return false;
          const p = h.point.clone().applyMatrix4(m.group.matrixWorld); if (this.cut(p)) return false;
          const n = h.face.normal.clone().transformDirection(m.group.matrixWorld); if (n.dot(ray.direction) > 0) n.negate();
          best = { m, id, p, n, dist: h.distance }; return true;
        };
        if (this.soft && c.eco && !c.mem) { if (++this.cold <= 4) this.heat(c); continue; }
        const f = c.bvh.raycastFirst(r, THREE.DoubleSide);
        if (!f || test(f) || (best && f.distance >= best.dist)) continue;
        c.bvh.raycast(r, THREE.DoubleSide).sort((a, b) => a.distance - b.distance).some(test);
      }
    }
    best = this.nuvem.pega(ray, best); return reto ? best : this.pickPlan(x, y, best);
  }
  // A planta não tem faces para o raio bater: vale a linha mais próxima do ponteiro
  pickPlan(x, y, best) {
    if (this.tool === 'nivel') return best;
    const ray = this.ray(x, y); for (const m of this.models.values()) if (m.plan && m.visible) { const h = this.planNear(m, x, y, 7, this.tool === 'select' || this.tool === 'janela')[0]; if (!h || this.cut(h.p)) continue; const dist = h.p.distanceTo(ray.origin); if (best && !m.plan.top && dist > best.dist * 1.002 + this.slack(.02)) continue; best = { m, id: h.id, p: h.p, n: V(0, 0, 1).transformDirection(m.group.matrixWorld), dist: best && m.plan.top ? Math.min(dist, best.dist) : dist, plan: true }; } return best;
  }
  // Traz do disco, em segundo plano, o que o ponteiro precisa; quando chega, refaz a leitura
  heat(c) { this.heating ||= new Set(); if (this.heating.has(c)) return; this.heating.add(c); c.warm().catch(() => {}).then(() => { this.heating.delete(c); if (!this.heating.size) { const l = this.waiting || []; this.waiting = []; l.forEach(f => f()); this.rehover?.(); } }); }
  // Executa f sem ler o disco na hora. Se faltar algo, devolve COLD e then é chamado quando chegar
  gently(f, then) { this.soft = true; this.cold = 0; let r; try { r = f(); } finally { this.soft = false; } if (!this.cold || !this.heating?.size) return r; if (then) (this.waiting ||= []).push(then); return COLD; }
  // Ponto aproximado sob o cursor pelas caixas das peças, que estão sempre na memória
  rough(x, y) {
    const ray = this.ray(x, y); let best = Infinity;
    for (const m of this.models.values()) if (m.visible) { const { origin: o, direction: d } = ray.clone().applyMatrix4(m.inv), O = o.toArray(), D = d.toArray(); for (const c of m.chunks) if (c.info && (!c.eco || c.on) && !c.occ) for (let i = 0; i < c.n; i++) {
      const k = i * 7, a = c.info; let lo = 0, hi = best; for (let j = 0; j < 3 && lo <= hi; j++) { let p = (a[k + j] - O[j]) / D[j], q = (a[k + 3 + j] - O[j]) / D[j]; if (p > q) [p, q] = [q, p]; if (p > lo) lo = p; if (q < hi) hi = q; } if (lo > 0 && lo <= hi && lo < best && !this.off(m, c.items[i * 3])) best = lo;
    } }
    return best < Infinity ? { p: ray.at(best, V()) } : null;
  }
  near(x, y) { const h = this.gently(() => this.pick(x, y)); return h === COLD ? this.rough(x, y) : h; }
  screen(p) { const v = p.clone().project(this.cam); return [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h, v.z]; }
  // Arestas reais do elemento (ignora as diagonais da malha)
  features(m, id) {
    let f = m.feats.get(id); if (f) return f; if (this.soft) { const l = m.items.get(id).filter(p => p[0].eco && !p[0].mem); if (l.length) { l.forEach(p => { this.cold++; this.heat(p[0]); }); return []; } }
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
    return h.dist >= d - Math.max(this.slack(.004), d * .0015);
  }
  // Ponto da cena no plano da planta sob o ponteiro
  planPoint(m, x, y) { const ray = this.ray(x, y).applyMatrix4(m.inv), k = -ray.origin.z / ray.direction.z; return Number.isFinite(k) && k > 0 ? ray.origin.clone().addScaledVector(ray.direction, k) : null; }
  centerAt(x, y) {
    let best = null; for (const m of this.models.values()) if (m.plan?.centers?.length && m.visible) { const p = this.planPoint(m, x, y), q = p && this.planPoint(m, x + 1, y); if (!q) continue; const un = p.distanceTo(q), C = m.plan.centers, k = m.scale; for (let i = 0; i < C.length; i += 4) { const d = Math.hypot(C[i] * k - p.x, C[i + 1] * k - p.y) / un; if (d < 8 && (!best || d < best.d) && C[i + 2] * k / un > 5 && !this.off(m, C[i + 3])) best = { d, m, id: C[i + 3], p: V(C[i] * k, C[i + 1] * k, 0).applyMatrix4(m.group.matrixWorld) }; } } return best && { p: best.p, kind: 'centro', hit: { m: best.m, id: best.id, p: best.p, plan: true } };
  }
  // Encaixes do ambiente 2D, cada um ligado ou desligado pela pessoa
  snap2(x, y) {
    const O = this.osnap, on = k => O.has(k), d = p => { const [a, b] = this.screen(p); return Math.hypot(a - x, b - y); }, L = [], put = (p, kind, lim, peso = 0) => { const q = d(p); if (q < lim) L.push([q + peso, p, kind]); }; let livre = null, hit = null;
    for (const m of this.models.values()) {
      if (!m.plan || !m.visible) continue; const p = this.planPoint(m, x, y), q1 = p && this.planPoint(m, x + 1, y); if (!q1) continue; const un = p.distanceTo(q1), W = v => v.applyMatrix4(m.group.matrixWorld), k = m.scale, S = this.inteiras(m, this.planNear(m, x, y, 14).slice(0, 80)), C = m.plan.centers || [], ini = this.draft.at(-1), ref = { m, p: W(p.clone()), plan: true }; livre ||= ref.p; const n0 = L.length;
      if (S.length) { hit ||= { m, id: S[0].id, p: S[0].p, plan: true }; const H = (this.linhasVistas ||= []), s = S[0], cur = this.round(m, s.id, s.a, s.b); if (!cur && d(s.p) < 6) { const i = H.findIndex(h => h.a.distanceTo(s.a) < 1e-9 && h.b.distanceTo(s.b) < 1e-9); if (i >= 0) H.splice(i, 1); H.unshift({ a: s.a, b: s.b }); if (H.length > 4) H.pop(); } if (on('geo') && !cur && this.geoDe !== s.c && d(s.p) < 6) { const o = this.outline(m, s); if (o.closed && o.pts.length > 2 && o.pts.length < 5000) { let A = 0, X = 0, Y = 0; const z = o.pts, b = z[0]; for (let i = 0; i < z.length; i++) { const u = z[i], v = z[(i + 1) % z.length], c = (u[0] - b[0]) * (v[1] - b[1]) - (v[0] - b[0]) * (u[1] - b[1]); A += c; X += (u[0] + v[0] - 2 * b[0]) * c; Y += (u[1] + v[1] - 2 * b[1]) * c; } if (Math.abs(A) > 1e-15) this.geoP = this.toScene([b[0] + X / (3 * A), b[1] + Y / (3 * A), b[2]]); } } }
      if (S.length && (on('extremo') || on('meio'))) {
        const ends = new Map(), kk = (id, e) => id + ':' + e.x.toFixed(5) + ',' + e.y.toFixed(5); if (S.length < 80) for (const q of this.inteiras(m, this.planNear(m, x, y, 40).slice(0, 600))) for (const e of [q.a, q.b]) ends.set(kk(q.id, e), (ends.get(kk(q.id, e)) || 0) + 1);
        for (const s of S) { const cur = this.round(m, s.id, s.a, s.b); for (const e of [s.a, s.b]) if (on('extremo') && (!cur || ends.get(kk(s.id, e)) === 1)) put(e, 'canto', 14); if (on('meio') && !cur) { const A = this.screen(s.a), B = this.screen(s.b); if (Math.hypot(A[0] - B[0], A[1] - B[1]) > 24) put(s.a.clone().lerp(s.b, .5), 'meio', 12, 3); } }
      }
      if (on('cruz')) for (let i = 0; i < Math.min(26, S.length); i++) for (let j = i + 1; j < Math.min(26, S.length); j++) { const z = cruza(S[i], S[j]); if (z && z.t > .001 && z.t < .999 && z.u > .001 && z.u < .999) put(z.p, 'cruz', 12, 1); }
      for (let i = 0; i < C.length; i += 4) {
        const cx = C[i] * k, cy = C[i + 1] * k, R = C[i + 2] * k, dc = Math.hypot(cx - p.x, cy - p.y); if (R / un < 5 || (dc > R + 14 * un && dc > 14 * un) || this.off(m, C[i + 3])) continue; const borda = Math.abs(dc - R) < 12 * un;
        if (on('centro')) { if (dc < 9 * un) put(W(new THREE.Vector3(cx, cy, 0)), 'centro', 10); else if (Math.abs(dc - R) < 5 * un) L.push([13.5, W(new THREE.Vector3(cx, cy, 0)), 'centro']); }
        if (borda && on('quad')) for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { const q = W(new THREE.Vector3(cx + a * R, cy + b * R, 0)); if (this.planNear(m, ...this.screen(q).slice(0, 2), 3).some(s => s.id === C[i + 3])) put(q, 'quad', 12, 1); }
        if (borda && ini && (on('tan') || on('perp'))) { const o = ini.clone().applyMatrix4(m.inv), D = Math.hypot(o.x - cx, o.y - cy), g = Math.atan2(o.y - cy, o.x - cx); if (on('tan') && D > R) { const e = Math.acos(R / D); for (const q of [g + e, g - e]) put(W(new THREE.Vector3(cx + R * Math.cos(q), cy + R * Math.sin(q), 0)), 'tan', 14, 1); } if (on('perp') && D > 1e-9) for (const q of [g, g + Math.PI]) put(W(new THREE.Vector3(cx + R * Math.cos(q), cy + R * Math.sin(q), 0)), 'perp', 12, 2); }
      }
      const M = m.plan.marcos || []; for (let i = 0; i < M.length; i += 4) { const no = M[i + 2] === 1; if (!on(no ? 'no' : 'ins')) continue; if (Math.abs(M[i] * k - p.x) < 12 * un && Math.abs(M[i + 1] * k - p.y) < 12 * un && !this.off(m, M[i + 3])) put(W(new THREE.Vector3(M[i] * k, M[i + 1] * k, 0)), no ? 'no' : 'ins', 12, 1); }
      if (on('perp') && ini) for (const s of S.slice(0, 20)) if (!this.round(m, s.id, s.a, s.b)) { const u = s.b.clone().sub(s.a), t = ini.clone().sub(s.a).dot(u) / u.lengthSq(), f = s.a.clone().addScaledVector(u, t); if (t >= -1e-6 && t <= 1 + 1e-6) put(f, 'perp', 14, 1); }
      if (L.length > n0) hit = { m, id: S[0]?.id, p: L.at(-1)[1], plan: true };
    }
    if (on('geo') && this.geoP) put(this.geoP.clone(), 'geo', 12, 1); L.sort((a, b) => a[0] - b[0]); if (L.length) return { p: L[0][1].clone(), kind: L[0][2], hit: hit || { p: L[0][1], plan: true, m: [...this.models.values()].find(q => q.visible) } }; if (!livre) return null; const H = this.linhasVistas || [], sai = (p, kind) => ({ p: p.clone(), kind, hit: hit || { m: [...this.models.values()].find(q => q.visible), p, plan: true } });
    const de = this.draft.at(-1); if (de && (this.orto || this.polar) && GUIA.test(this.tool)) { const u = livre.clone().sub(de), R = Math.hypot(u.x, u.y); if (R > 0) { if (this.orto) return sai(Math.abs(u.x) >= Math.abs(u.y) ? new THREE.Vector3(livre.x, de.y, livre.z) : new THREE.Vector3(de.x, livre.y, livre.z), 'orto'); const q = this.polar * RAD, a = Math.round(Math.atan2(u.y, u.x) / q) * q, f = de.clone().add(new THREE.Vector3(Math.cos(a), Math.sin(a), 0).multiplyScalar(u.x * Math.cos(a) + u.y * Math.sin(a))); if (d(f) < 9) return sai(f, 'polar'); } }
    if (on('ext2')) for (let i = 0; i < H.length; i++) for (let j = i + 1; j < H.length; j++) { const z = cruza(H[i], H[j]); if (z && d(z.p) < 10) return sai(z.p, 'ext2'); }
    if (on('perto')) for (const m of this.models.values()) if (m.plan && m.visible) { const s = this.planNear(m, x, y, 9)[0]; if (s) return sai(s.p, 'aresta'); }
    const ini = this.draft.at(-1), h = H[0]; if (h) { const u = h.b.clone().sub(h.a), l2 = u.lengthSq(); if (on('ext')) for (const g of H.slice(0, 2)) { const v = g.b.clone().sub(g.a), t = livre.clone().sub(g.a).dot(v) / v.lengthSq(), f = g.a.clone().addScaledVector(v, t); if ((t < 0 || t > 1) && d(f) < 6) return sai(f, 'ext'); } if (on('par') && ini && l2) { const w = livre.clone().sub(ini), f = ini.clone().addScaledVector(u, w.dot(u) / l2); if (w.length() > 0 && d(f) < 9 && f.distanceTo(ini) > w.length() * .5) return sai(f, 'par'); } }
    return sai(livre, 'livre');
  }
  // Troca os pedaços de uma linha tracejada pela linha inteira
  inteiras(m, S) { const R = m.plan.retas; if (!R?.size) return S; const vi = new Set(), o = []; for (const s of S) { const q = R.get(s.id); if (!q) { o.push(s); continue; } if (vi.has(s.id)) continue; vi.add(s.id); const D = m.moves.get(s.id), f = (x, y) => { const p = V(x * m.scale, y * m.scale, 0); if (D) p.applyMatrix4(D); return p.applyMatrix4(m.group.matrixWorld); }; o.push({ ...s, a: f(q[0], q[1]), b: f(q[2], q[3]) }); } return o; }
  // Além dos encaixes do modelo: cruzamento de linhas infinitas e, para criá-las, o plano horizontal quando não há peça sob o ponteiro
  // Baricentro que está na tela também serve de ponto de medida. Ele fica dentro da peça ou no vazio, então não depende de acertar uma face
  snapCG(x, y) { let b = null; for (const k of this.cgs || []) { const p = this.toScene(k.p); if (!this.front(p)) continue; const [X, Y] = this.screen(p), d = Math.hypot(X - x, Y - y); if (d < (k.g ? 14 : 9) && (!b || d < b.d)) b = { d, p }; } return b; }
  snapAt(x, y) {
    const s = this.snapE(x, y), b = this.snapCG(x, y); if (!b) return s; if (s && /canto|meio|cruz|centro/.test(s.kind)) { const [X, Y] = this.screen(s.p); if (Math.hypot(X - x, Y - y) < b.d) return s; }
    return { p: b.p, kind: 'centro', hit: s?.hit || { m: [...this.models.values()].find(q => q.visible), p: b.p } };
  }
  snapE(x, y) {
    const s = this.snapM(x, y); if (!/^(eixo|dist|ang|coord|poli|area|menos|volume|topo|ponto|piquete)$/.test(this.tool)) return s; const m = () => [...this.models.values()].find(q => q.visible);
    const E = this.oculto?.has('eixo') ? [] : this.marks.filter(k => k.kind === 'eixo' && k.on !== false).slice(0, 200); let best = null;
    for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) { const a = E[i], b = E[j], ux = a.q[0] - a.p[0], uy = a.q[1] - a.p[1], wx = b.q[0] - b.p[0], wy = b.q[1] - b.p[1], D = ux * wy - uy * wx; if (Math.abs(D) < 1e-6 * Math.hypot(ux, uy) * Math.hypot(wx, wy) || !D) continue; const t = ((b.p[0] - a.p[0]) * wy - (b.p[1] - a.p[1]) * wx) / D, p = this.toScene([a.p[0] + ux * t, a.p[1] + uy * t, a.p[2]]); if (!this.front(p)) continue; const [X, Y] = this.screen(p), d = Math.hypot(X - x, Y - y); if (d < 12 && (!best || d < best.d)) best = { d, p }; }
    if (best) return { p: best.p, kind: 'cruz', hit: s?.hit || { m: m(), p: best.p } };
    if (s || this.tool !== 'eixo') return s; const b = this.bounds(); if (b.isEmpty()) return null; const r = this.ray(x, y), z = this.draft.length ? this.draft[0].z : b.min.z, t = (z - r.origin.z) / r.direction.z; if (!(t > 0) || !Number.isFinite(t)) return null; const p = r.origin.clone().addScaledVector(r.direction, t); return b.distanceToPoint(p) > (this.radius || 20) * 10 ? null : { p, kind: 'livre', hit: { m: m(), p } };
  }
  // Direção da linha infinita: horizontal, ou vertical se o segundo ponto está quase na prumada; perto de X ou Y ela trava no eixo, a não ser num encaixe
  eixoFim(a, s) {
    const d = s.p.clone().sub(a), h = Math.hypot(d.x, d.y), z = Math.abs(d.z); if (h < 1e-9 && z < 1e-9) return null; if (!this.flat && h < z * .05) return V(a.x, a.y, a.z + (d.z < 0 ? -z : z)); if (h < 1e-9) return null;
    const q = V(s.p.x, s.p.y, a.z); if (!/canto|meio|cruz|centro|quad|no|ins|geo|orto|polar/.test(s.kind)) { if (Math.abs(d.y) < h * .052) q.y = a.y; else if (Math.abs(d.x) < h * .052) q.x = a.x; } return q;
  }
  // Trecho da linha que passa pelos modelos, com uma folga (em coordenadas da cena)
  eixoExt(p, q, B = this.bounds()) {
    const a = this.toScene(p), u = this.toScene(q).sub(a).normalize(); if (B.isEmpty()) return { a, u, lo: -10, hi: 10, c: a.clone(), R: 1e4 }; let lo = Infinity, hi = -Infinity; const c = V();
    for (let i = 0; i < 8; i++) { const t = c.set(i & 1 ? B.max.x : B.min.x, i & 2 ? B.max.y : B.min.y, i & 4 ? B.max.z : B.min.z).sub(a).dot(u); lo = Math.min(lo, t); hi = Math.max(hi, t); }
    const f = B.getSize(V()).length() * .06 || 1; return { a, u, lo: lo - f, hi: hi + f, c: a.clone().addScaledVector(u, (lo + hi) / 2), R: (B.getSize(V()).length() + this.viewH || 20) * 60 };
  }
  snapM(x, y) { if (this.flat && this.osnap) return this.snap2(x, y); const s = this.snap0(x, y), c = this.centerAt(x, y); if (c) { const q = p => { const [a, b] = this.screen(p); return Math.hypot(a - x, b - y); }; if (!s || !/canto|meio|cruz/.test(s.kind) || q(c.p) <= q(s.p) + 2) return c; } if (s || !this.flat) return s; const m = [...this.models.values()].find(q => q.visible), p = m && this.planPoint(m, x, y); return p ? { p: p.applyMatrix4(m.group.matrixWorld), kind: 'livre', hit: { m, p, plan: true } } : null; }
  // Corda de um círculo: os vértices dela não são extremos de verdade, só as pontas do arco
  round(m, id, a, b) { const C = m.plan.centers || []; const A = a.clone().applyMatrix4(m.inv), B = b.clone().applyMatrix4(m.inv), k = m.scale; for (let i = 0; i < C.length; i += 4) if (C[i + 3] === id) { const R = C[i + 2] * k, x = C[i] * k, y = C[i + 1] * k; if (Math.abs(Math.hypot(A.x - x, A.y - y) - R) < R * 2e-3 && Math.abs(Math.hypot(B.x - x, B.y - y) - R) < R * 2e-3) return true; } return false; }
  snap0(x, y) {
    let hit = this.pick(x, y);
    if (!hit) for (let i = 0; i < 8 && !hit; i++) hit = this.pick(x + 10 * Math.cos(i * Math.PI / 4), y + 10 * Math.sin(i * Math.PI / 4));
    if (!hit) return null;
    const pts = [], lines = [];
    if (hit.plan) { const S = this.planNear(hit.m, x, y, 14).slice(0, 26); for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) { const { a, b } = S[i], { a: c, b: d } = S[j], ux = b.x - a.x, uy = b.y - a.y, wx = d.x - c.x, wy = d.y - c.y, D = ux * wy - uy * wx; if (Math.abs(D) < 1e-12) continue; const t = ((c.x - a.x) * wy - (c.y - a.y) * wx) / D, u = ((c.x - a.x) * uy - (c.y - a.y) * ux) / D; if (t < .001 || t > .999 || u < .001 || u > .999) continue; const p = a.clone().lerp(b, t), [X, Y] = this.screen(p), dd = Math.hypot(X - x, Y - y); if (dd < 12) pts.push([dd + 1, p, 'cruz']); } }
    let near = null, ends = null; if (hit.plan) { near = this.planNear(hit.m, x, y, 14).slice(0, 60); ends = new Map(); const wide = this.planNear(hit.m, x, y, 40).slice(0, 400); for (const q of wide) for (const e of [q.a, q.b]) { const h = q.id + ':' + e.x.toFixed(5) + ',' + e.y.toFixed(5); ends.set(h, (ends.get(h) || 0) + 1); } }
    for (const [a, b, id] of near ? near.map(s => [s.a, s.b, s.id]) : this.features(hit.m, hit.id)) {
      const A = this.screen(a), B = this.screen(b); if (Math.abs(A[2]) > 1 || Math.abs(B[2]) > 1) continue;
      const dx = B[0] - A[0], dy = B[1] - A[1], L = dx * dx + dy * dy;
      let t = L ? ((x - A[0]) * dx + (y - A[1]) * dy) / L : 0; t = Math.min(1, Math.max(0, t));
      const dl = Math.hypot(A[0] + t * dx - x, A[1] + t * dy - y); if (dl > 14) continue;
      const da = Math.hypot(A[0] - x, A[1] - y), db = Math.hypot(B[0] - x, B[1] - y);
      const curva = near && this.round(hit.m, id, a, b), solto = e => !curva || ends.get(id + ':' + e.x.toFixed(5) + ',' + e.y.toFixed(5)) === 1;
      if (da < 14 && solto(a)) pts.push([da, a, 'canto']); if (db < 14 && solto(b)) pts.push([db, b, 'canto']);
      const mid = a.clone().lerp(b, .5), M = this.screen(mid), dm = Math.hypot(M[0] - x, M[1] - y);
      if (L > 3600 && dm < 10 && !curva) pts.push([dm + 4, mid, 'meio']);
      if (dl < 8) {
        // ponto da aresta mais próximo do raio do cursor, exato também em perspectiva
        const q = V(); this.ray(x, y).distanceSqToSegment(a, b, null, q); lines.push([dl, q, 'aresta']);
      }
    }
    for (const L of [pts, lines]) { L.sort((a, b) => a[0] - b[0]); for (const c of L.slice(0, 6)) if (hit.plan && hit.m.plan.top ? !this.cut(c[1]) : this.seen(c[1])) return { p: c[1].clone(), kind: c[2], hit }; }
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
    b.expandByScalar(this.slack(selected ? .3 : .02));
    this.box = { min: b.min, max: b.max, on: true, grips: true }; this.applyPlanes(); return true;
  }
  moveFace(ax, side, val) {
    const b = this.box, gap = this.slack(.02);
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
    return [lo - this.slack(.05), hi + this.slack(.05)];
  }

  /* ---------- medidas ---------- */
  toWorld(p) { const S = this.ref.origin; return [p.x + S[0], p.y + S[1], p.z + S[2]]; }
  toScene(a) { const S = this.ref.origin; return V(a[0] - S[0], a[1] - S[1], a[2] - S[2]); }
  fromGeo(a) { const g = this.ref && this.ref.map; if (!g) return null; const c = Math.cos(g.ang), s = Math.sin(g.ang), x = a[0] - g.e, y = a[1] - g.n; return [c * x + s * y, -s * x + c * y, a[2] - g.h]; }
  toGeo(a) { const g = this.ref && this.ref.map; if (!g) return null; const c = Math.cos(g.ang), s = Math.sin(g.ang); return [c * a[0] - s * a[1] + g.e, s * a[0] + c * a[1] + g.n, a[2] + g.h]; }
  static value(m) {
    const [a, b, c] = m.pts.map(p => V(...p));
    if (m.kind === 'dist') return a.distanceTo(b);
    if (m.kind === 'ang') return a.clone().sub(b).angleTo(c.clone().sub(b)) / RAD;
    if (m.kind === 'poli') return m.pts.slice(1).reduce((s, p, i) => s + V(...p).distanceTo(V(...m.pts[i])), 0);
    if (m.kind === 'raio') return a.distanceTo(b);
    if (m.kind === 'area') { const o = V(...m.pts[0]), t = V(); for (let i = 1; i < m.pts.length - 1; i++) t.add(V(...m.pts[i]).sub(o).cross(V(...m.pts[i + 1]).sub(o))); return t.length() / 2; }
    return 0;
  }
  // Direção da altura: perpendicular à base, apontando para cima (ou para o lado positivo, numa base em pé)
  static normal(m) { const o = V(...m.pts[0]), t = V(); for (let i = 1; i < m.pts.length - 1; i++) t.add(V(...m.pts[i]).sub(o).cross(V(...m.pts[i + 1]).sub(o))); t.normalize(); const k = Math.abs(t.z) > 1e-3 ? t.z : Math.abs(t.x) > Math.abs(t.y) ? t.x : t.y; return k < 0 ? t.negate() : t; }
  static perimeter(m) { return m.pts.reduce((s, p, i) => s + V(...p).distanceTo(V(...m.pts[(i + 1) % m.pts.length])), 0); }
  labels(m) {
    if (m.kind === 'area') return [(m.neg ? '− ' : '') + fmtA(Viewer.value(m)), ...(m.h ? [fmtV(Viewer.value(m) * Math.abs(m.h))] : [])];
    if (m.kind === 'poli') return [(m.pts.length > 2 ? T('Total') + ' ' : '') + fmtM(Viewer.value(m))]; if (m.kind === 'raio') return [`R ${fmtM(Viewer.value(m))}`, `Ø ${fmtM(Viewer.value(m) * 2)}`];
    if (m.kind === 'dist') return [fmtM(Viewer.value(m))];
    if (m.kind === 'ang') return [`${nf(Viewer.value(m), 2)}°`];
    const g = this.toGeo(m.pts[0]), p = mostrado(m.pts[0]);
    return g ? [`E ${nf(g[0])} m`, `N ${nf(g[1])} m`, `${T('Cota')} ${nf(g[2])} m`] : [`X ${fmtM(p[0])}`, `Y ${fmtM(p[1])}`, `Z ${fmtM(p[2])}`];
  }
  segment(a, b, perto = 1) {
    // recorta no plano próximo para não inverter linhas atrás da câmera
    const n = this.dir(), o = this.cam.position, lim = this.ortho ? -Infinity : this.cam.near * perto;
    const da = a.clone().sub(o).dot(n) - lim, db = b.clone().sub(o).dot(n) - lim;
    if (da < 0 && db < 0) return null;
    if (Number.isFinite(lim)) { if (da < 0) a = a.clone().lerp(b, da / (da - db) + 1e-6); else if (db < 0) b = b.clone().lerp(a, db / (db - da) + 1e-6); }
    return [this.screen(a), this.screen(b)];
  }
  front(p) { return this.ortho || p.clone().sub(this.cam.position).dot(this.dir()) > this.cam.near; }
  drawOver() {
    const g = this.over.getContext('2d'), r = this.renderer.getPixelRatio();
    g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, this.w, this.h); g.fillStyle = '#00000002'; g.fillRect(0, 0, 1, 1); // sem nenhum traço depois de limpar, a camada antiga às vezes continuava na tela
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
      if (m.kind === 'area' && P.length > 2) { const Q = P.map(p => this.front(p) && this.screen(p)); if (Q.every(Boolean)) { g.beginPath(); Q.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = col + '2e'; g.fill(); } line(P.at(-1), P[0], col, m.open ? [6, 5] : []); }
      // Volume: a tampa e as arestas em pé
      if (m.kind === 'area' && m.h && !this.flat && P.length > 2) { const n = Viewer.normal(m).multiplyScalar(m.h).toArray(), Q = m.pts.map(p => this.toScene(p.map((c, i) => c + n[i]))), S = Q.map(p => this.front(p) && this.screen(p)); if (S.every(Boolean)) { g.beginPath(); S.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = col + '1f'; g.fill(); } Q.forEach((q, i) => { line(q, Q[(i + 1) % Q.length], col); line(P[i], q, col); }); }
      // Distância como no SolidWorks: os trechos em X, Y e Z e a diagonal; o valor que não cabe no trecho vai para a etiqueta da diagonal
      if (m.kind === 'dist' && P[1] && this.deltas) {
        const w = m.pts[1].map((x, i) => x - m.pts[0][i]), ax = [0, 1, 2].filter(i => Math.abs(w[i]) > 5e-5); if (ax.length > 1) {
          let c = P[0].clone(); const E = [], caixas = [], extra = []; for (const i of ax) { const d = c.clone().setComponent(i, P[1].getComponent(i)); E.push([i, c, d]); c = d; }
          const S = this.segment(P[0], P[1]), t0 = this.labels(m)[0]; for (const [i, a, b] of E) line(a, b, EIXO[corDe(i)], [6, 4]); line(P[0], P[1], col); P.forEach(p => dot(p, col));
          const mk = (x, y, t) => { const L = g.measureText(t).width + 12; return [x - L / 2, y - 10, x + L / 2, y + 10]; }, bate = (a, b) => a[0] < b[2] + 2 && a[2] > b[0] - 2 && a[1] < b[3] + 2 && a[3] > b[1] - 2; if (S) caixas.push(mk((S[0][0] + S[1][0]) / 2, (S[0][1] + S[1][1]) / 2, t0));
          const soltas = []; for (const [i, a, b] of E) { const s = this.segment(a, b), t = letra(i) + ' ' + fmtM(Math.abs(w[i])); if (!s) { extra.push([t, i]); continue; } const k = [.5, .35, .65, .2, .8].map(f => mk(s[0][0] + (s[1][0] - s[0][0]) * f, s[0][1] + (s[1][1] - s[0][1]) * f, t)).find(k => !caixas.some(q => bate(q, k))); if (!k || Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) < 26) { extra.push([t, i]); continue; } caixas.push(k); soltas.push([t, i, k]); }
          for (const [t, i, k] of soltas) { g.beginPath(); g.roundRect(k[0], k[1], k[2] - k[0], 20, 4); g.fillStyle = '#fffffff2'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = EIXO[corDe(i)]; g.stroke(); g.fillStyle = EIXO[corDe(i)]; g.fillText(t, k[0] + 6, k[1] + 11); }
          if (S) { const x = (S[0][0] + S[1][0]) / 2, y = (S[0][1] + S[1][1]) / 2, L = Math.max(...[t0, ...extra.map(e => e[0])].map(t => g.measureText(t).width)) + 14, H = 22 + extra.length * 17; g.beginPath(); g.roundRect(x - L / 2, y - 11, L, H, 4); g.fillStyle = extra.length ? '#fffffff2' : col; g.fill(); g.lineWidth = 1.5; g.strokeStyle = col; g.stroke(); g.beginPath(); g.roundRect(x - L / 2, y - 11, L, 22, 4); g.fillStyle = col; g.fill(); g.fillStyle = '#fff'; g.fillText(t0, x - L / 2 + 7, y + 1); extra.forEach(([t, i], n) => { g.fillStyle = EIXO[corDe(i)]; g.fillText(t, x - L / 2 + 7, y + 20 + n * 17); }); }
          return;
        }
      }
      for (let i = 1; i < P.length; i++) line(P[i - 1], P[i], col);
      if (P.length < 25) P.forEach(p => dot(p, col));
      if (m.kind === 'area') { if (P[2]) tag(P.reduce((a, p) => a.add(p), V()).multiplyScalar(1 / P.length), this.labels(m), col); }
      else if (m.kind === 'coord') tag(P[0], this.labels(m), col, 12, -14);
      else if (m.kind === 'poli' && P[1]) {
        // O valor de cada trecho aparece quando cabe nele; o total, no fim
        if (P.length > 2 && P.length < 200) for (let i = 1; i < P.length; i++) { const s = this.segment(P[i - 1], P[i]), t = fmtM(P[i].distanceTo(P[i - 1])); if (!s || Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) < g.measureText(t).width + 26) continue; const x = (s[0][0] + s[1][0]) / 2, y = (s[0][1] + s[1][1]) / 2, w = g.measureText(t).width + 10; g.fillStyle = '#ffffffee'; g.strokeStyle = col; g.lineWidth = 1.2; g.beginPath(); g.roundRect(x - w / 2, y - 9, w, 18, 4); g.fill(); g.stroke(); g.fillStyle = col; g.fillText(t, x - w / 2 + 5, y + 1); }
        tag(P.at(-1), this.labels(m), col, 12, -20);
      }
      else if (m.kind === 'raio' && P[1]) { tag(P[0].clone().lerp(P[1], .5), this.labels(m), col); }
      else if (m.kind === 'dist' && P[1]) tag(P[0].clone().lerp(P[1], .5), this.labels(m), col);
      else if (m.kind === 'ang' && P[2]) tag(P[1], this.labels(m), col, 12, -14);
    };
    // Linha infinita: traço e ponto de lado a lado da tela, com a marcação num círculo em cada ponta
    const recorta = (s, m) => { const [[x0, y0], [x1, y1]] = s, dx = x1 - x0, dy = y1 - y0; let t0 = 0, t1 = 1; for (const [p, q] of [[-dx, x0 - m], [dx, this.w - m - x0], [-dy, y0 - m], [dy, this.h - m - y0]]) { if (!p) { if (q < 0) return null; continue; } const r = q / p; if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r); } return t0 > t1 ? null : [[x0 + t0 * dx, y0 + t0 * dy], [x0 + t1 * dx, y0 + t1 * dy]]; };
    const bolha = ([x, y], t, col) => { const r = Math.max(12, g.measureText(t).width / 2 + 6); g.beginPath(); if (r > 26) g.roundRect(x - r, y - 12, r * 2, 24, 12); else g.arc(x, y, r, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 2; g.strokeStyle = col; g.stroke(); g.fillStyle = col; g.fillText(t, x - g.measureText(t).width / 2, y + 1); };
    let caixaE = null; const eixo = (p, q, nome, col, forte) => {
      const e = this.eixoExt(p, q, (caixaE ||= this.bounds())), at = t => e.a.clone().addScaledVector(e.u, t), s = this.segment(e.c.clone().addScaledVector(e.u, -e.R), e.c.clone().addScaledVector(e.u, e.R), .01), l = s && recorta(s, 0); if (!l) return null;
      for (const [w, c] of [[4, '#ffffffb0'], [forte ? 2.6 : 1.6, col]]) { g.setLineDash(c === col ? [16, 5, 3, 5] : []); g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.moveTo(...l[0]); g.lineTo(...l[1]); g.stroke(); } g.setLineDash([]); if (!nome) return null;
      const m = this.segment(at(e.lo), at(e.hi)), n = (m && recorta(m, 18)) || recorta(s, 18); return n && [n, nome, col];
    };
    // Baricentros: o do conjunto com o peso ao lado, o de cada peça menor
    for (const k of this.cgs || []) { const p = this.toScene(k.p); if (!this.front(p)) continue; const [x, y] = this.screen(p), R = k.g ? 10 : 5; g.lineWidth = k.g ? 2 : 1.2; g.fillStyle = '#fff'; g.strokeStyle = '#111'; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); g.fillStyle = '#111'; for (const a of [0, Math.PI]) { g.beginPath(); g.moveTo(x, y); g.arc(x, y, R, a, a + Math.PI / 2); g.closePath(); g.fill(); } g.beginPath(); g.arc(x, y, R, 0, 7); g.stroke(); if (k.g) { g.beginPath(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(x + dx * R, y + dy * R); g.lineTo(x + dx * (R + 7), y + dy * (R + 7)); } g.stroke(); } if (k.t) tag(p, [k.t], k.g ? '#8a1f6b' : '#4b5a66', 16, k.g ? -16 : -10); }
    const bolhas = []; for (const k of this.marks) if (k.kind === 'eixo' && k.on !== false && (k.hot || !this.oculto?.has('eixo'))) { const b = eixo(k.p, k.q, k.name, k.hot ? '#b3420b' : k.color, k.hot); if (b) bolhas.push(b); }
    for (const [[a, b], t, c] of bolhas) { bolha(a, t, c); if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 40) bolha(b, t, c); }
    for (const k of this.marks) if (k.kind !== 'eixo' && k.on !== false && (k.hot || !this.oculto?.has(k.kind))) {
      const p = this.toScene(k.p), col = k.hot ? '#b3420b' : k.color; if (k.kind === 'piquete') {
        const top = p.clone(); top.z += k.h; line(p, top, col); if (this.front(p) && this.front(top)) { const [x, y] = this.screen(top), [bx, by] = this.screen(p); g.fillStyle = col; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 15, y + 5); g.lineTo(x, y + 10); g.closePath(); g.stroke(); g.fill(); g.beginPath(); g.ellipse(bx, by, 5, 2.5, 0, 0, 7); g.stroke(); g.fill(); tag(top, [k.name], col, 18, -8); }
      } else if (this.front(p)) { const [x, y] = this.screen(p); for (const [w, c] of [[4.5, '#ffffffd0'], [2, col]]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.arc(x, y, 6, 0, 7); g.moveTo(x - 10, y); g.lineTo(x + 10, y); g.moveTo(x, y - 10); g.lineTo(x, y + 10); g.stroke(); } tag(p, [k.name], col, 14, -14); }
    }
    this.measures.forEach(m => m.on !== false && (m.hot || !this.oculto?.has('medida')) && draw(m, m.hot ? '#b3420b' : '#0b5f8f'));
    const pts = this.draft.map(p => this.toWorld(p));
    if (this.lin1) line(this.lin1.a, this.lin1.b, '#b3420b');
    if (pts.length || this.snap) {
      if (this.snap && this.tool !== 'select') pts.push(this.toWorld(this.snap.p));
      const kind = this.tool; if (kind === 'eixo' && this.draft.length && this.snap) { const f = this.eixoFim(this.draft[0], this.snap); if (f) { const b = eixo(pts[0], this.toWorld(f), this.proxEixo, '#b3420b', true); if (b) { bolha(b[0][0], b[1], b[2]); bolha(b[0][1], b[1], b[2]); } } }
      if (kind === 'dist' || kind === 'ang' || kind === 'area' || kind === 'poli') draw({ kind, pts, open: true }, '#b3420b'); else if (/^(menos|volume)$/.test(kind)) draw({ kind: 'area', pts, open: true }, '#b3420b');
      else if (kind === 'edlinha') for (let i = 1; i < pts.length; i++) line(this.toScene(pts[i - 1]), this.toScene(pts[i]), '#0c4a6b'); else if ((kind === 'alinhar' || kind === 'moverp' || kind === 'ednotas' || kind === 'edref' || kind === 'escala') && pts.length > 1) line(this.toScene(pts[0]), this.toScene(pts[1]), '#b3420b', [6, 5]);
    }
    if (this.clashP) { const P = this.toScene(this.clashP); if (this.front(P)) { const [x, y] = this.screen(P); for (const [w, c] of [[5, '#fff'], [2.4, '#b3420b']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.arc(x, y, 15, 0, 7); g.stroke(); } } }
    if (this.snap && this.tool !== 'select') {
      const [x, y] = this.screen(this.snap.p); g.strokeStyle = '#b3420b'; g.lineWidth = 2; g.beginPath();
      if (this.snap.kind === 'canto') g.rect(x - 6, y - 6, 12, 12);
      else if (this.snap.kind === 'meio') { g.moveTo(x, y - 7); g.lineTo(x + 7, y + 6); g.lineTo(x - 7, y + 6); g.closePath(); }
      else if (this.snap.kind === 'quad') { g.moveTo(x, y - 7); g.lineTo(x + 7, y); g.lineTo(x, y + 7); g.lineTo(x - 7, y); g.closePath(); } else if (this.snap.kind === 'perp') { g.moveTo(x - 6, y - 7); g.lineTo(x - 6, y + 6); g.lineTo(x + 7, y + 6); g.moveTo(x - 6, y); g.lineTo(x, y); g.lineTo(x, y + 6); } else if (this.snap.kind === 'tan') { g.arc(x, y + 1, 5, 0, 7); g.moveTo(x - 7, y - 6); g.lineTo(x + 7, y - 6); } else if (this.snap.kind === 'par') { g.moveTo(x - 7, y + 4); g.lineTo(x + 3, y - 6); g.moveTo(x - 3, y + 6); g.lineTo(x + 7, y - 4); } else if (this.snap.kind === 'no') { g.arc(x, y, 6, 0, 7); g.moveTo(x - 4, y - 4); g.lineTo(x + 4, y + 4); g.moveTo(x + 4, y - 4); g.lineTo(x - 4, y + 4); } else if (this.snap.kind === 'ins') { g.rect(x - 6, y - 6, 8, 8); g.rect(x - 1, y - 1, 8, 8); } else if (this.snap.kind === 'geo') { g.rect(x - 6, y - 6, 12, 12); g.moveTo(x - 3, y); g.lineTo(x + 3, y); g.moveTo(x, y - 3); g.lineTo(x, y + 3); } else if (this.snap.kind === 'ext') { g.moveTo(x - 8, y); g.lineTo(x - 5, y); g.moveTo(x - 2, y); g.lineTo(x + 2, y); g.moveTo(x + 5, y); g.lineTo(x + 8, y); } else if (this.snap.kind === 'ext2') { g.moveTo(x - 5, y - 5); g.lineTo(x + 5, y + 5); g.moveTo(x + 5, y - 5); g.lineTo(x - 5, y + 5); g.rect(x - 8, y - 8, 16, 16); }
      else if (this.snap.kind === 'cruz') { g.moveTo(x - 6, y - 6); g.lineTo(x + 6, y + 6); g.moveTo(x + 6, y - 6); g.lineTo(x - 6, y + 6); } else if (this.snap.kind === 'centro') { g.arc(x, y, 7, 0, 7); g.moveTo(x - 3, y); g.lineTo(x + 3, y); g.moveTo(x, y - 3); g.lineTo(x, y + 3); }
      else g.arc(x, y, this.snap.kind === 'aresta' ? 6 : 3, 0, 7);
      g.stroke();
    }
    if (this.box && this.box.on && this.box.grips) {
      const { min: a, max: b } = this.box, P = i => V(i & 1 ? b.x : a.x, i & 2 ? b.y : a.y, i & 4 ? b.z : a.z);
      g.strokeStyle = '#b3420b'; g.lineWidth = 1.3; g.beginPath();
      for (let i = 0; i < 8; i++) for (const k of [1, 2, 4]) if (!(i & k)) { const s = this.segment(P(i), P(i | k)); if (s) { g.moveTo(s[0][0], s[0][1]); g.lineTo(s[1][0], s[1][1]); } }
      g.stroke();
      for (const h of this.grips()) {
        const hot = this.hotGrip && this.hotGrip.ax === h.ax && this.hotGrip.side === h.side, col = ['#c0392b', '#23803c', '#1f5fbf'][corDe(h.ax)];
        const q = this.screen(h.p.clone().addScaledVector(h.n, .01)), t = Math.atan2(q[1] - h.y, q[0] - h.x);
        g.save(); g.translate(h.x, h.y); g.beginPath(); g.arc(0, 0, hot ? 12 : 10, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke();
        g.rotate(t); g.beginPath(); g.moveTo(-5, 0); g.lineTo(5, 0); g.moveTo(-2, -3); g.lineTo(-5, 0); g.lineTo(-2, 3); g.moveTo(2, -3); g.lineTo(5, 0); g.lineTo(2, 3); g.lineWidth = 1.6; g.stroke(); g.restore();
      }
    }
    const mg = this.moveGrips(); if (mg.length) {
      const c = this.screen(this.selCenter());
      for (const h of mg) { const hot = this.hotGrip && this.hotGrip.mv && this.hotGrip.ax === h.ax, col = ['#c0392b', '#23803c', '#1f5fbf'][corDe(h.ax)], a = Math.atan2(h.y - c[1], h.x - c[0]); for (const [w, k] of [[6, '#fff'], [hot ? 4 : 3, col]]) { g.lineWidth = w; g.strokeStyle = k; g.beginPath(); g.moveTo(c[0], c[1]); g.lineTo(h.x - 8 * Math.cos(a), h.y - 8 * Math.sin(a)); g.stroke(); }
        g.save(); g.translate(h.x, h.y); g.rotate(a); g.beginPath(); g.moveTo(9, 0); g.lineTo(-9, -8); g.lineTo(-9, 8); g.closePath(); g.fillStyle = col; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke(); g.restore(); g.fillStyle = col; g.fillText((sinal(h.ax) < 0 ? '−' : '') + letra(h.ax), h.x + 15 * Math.cos(a) - 4, h.y + 15 * Math.sin(a)); }
      g.beginPath(); g.arc(c[0], c[1], 5, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#33414d'; g.stroke();
    }
    if (this.fast && this.tool === 'rapida') for (const m of this.fast) draw(m, '#b3420b');
    if (this.tool === 'moverp' && this.draft.length === 1 && this.snap && this.flat) { const d = this.snap.p.clone().sub(this.draft[0]); g.save(); g.setLineDash([5, 4]); g.strokeStyle = '#b3420b'; g.lineWidth = 1.2; g.beginPath(); let n = 0; for (const [id, s] of this.selection) { const m = this.models.get(id); for (const e of s) for (const [c, a, k] of m.items.get(e) || []) for (let i = a; i < a + k && n < 6000; i += 3) { const q = c.idx[i] * 3, w = c.idx[i + 1] * 3, z = V(); const [x0, y0] = this.screen(z.set(c.pos[q], c.pos[q + 1], 0).applyMatrix4(m.group.matrixWorld).add(d)), [x1, y1] = this.screen(z.set(c.pos[w], c.pos[w + 1], 0).applyMatrix4(m.group.matrixWorld).add(d)); g.moveTo(x0, y0); g.lineTo(x1, y1); n++; } } g.stroke(); g.restore(); }
    if (this.tool === 'edcola' && this.fant && this.snap) { const o = this.snap.p; g.save(); g.setLineDash([5, 4]); g.strokeStyle = '#b3420b'; g.lineWidth = 1.2; g.beginPath(); const F = this.fant, z = V(); for (let i = 0; i < F.length; i += 4) { const a = this.screen(z.set(o.x + F[i], o.y + F[i + 1], o.z)), b = this.screen(z.set(o.x + F[i + 2], o.y + F[i + 3], o.z)); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.stroke(); g.restore(); }
    if (this.flat && this.draft.length && this.snap && (this.orto || this.polar) && GUIA.test(this.tool)) { const de = this.draft.at(-1), a = this.screen(de), b = this.screen(this.snap.p), D = Math.hypot(this.snap.p.x - de.x, this.snap.p.y - de.y); if (D > 0) { if (/^(orto|polar)$/.test(this.snap.kind)) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; g.save(); g.setLineDash([2, 4]); g.strokeStyle = '#1c9a4b'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0] + u[0] * 60, b[1] + u[1] * 60); g.stroke(); g.restore(); } const t = `${fmtM(D)}  ${(((Math.atan2(this.snap.p.y - de.y, this.snap.p.x - de.x) / RAD) + 360) % 360).toFixed(1)}°`; g.font = '12px sans-serif'; const w = g.measureText(t).width + 10; g.fillStyle = '#1b2733e0'; g.fillRect(b[0] + 14, b[1] + 14, w, 19); g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(t, b[0] + 19, b[1] + 24); } }
    if (this.flat && this.ortho) for (const m of this.models.values()) if (m.visible && m.plan?.marcos) { const M = m.plan.marcos, k = m.scale; g.strokeStyle = this.dark ? '#e6ebef' : '#33414d'; g.lineWidth = 1; g.beginPath(); let n = 0; for (let i = 0; i < M.length && n < 4000; i += 4) if (M[i + 2] === 1 && !this.off(m, M[i + 3])) { const [x, y] = this.screen(V(M[i] * k, M[i + 1] * k, 0).applyMatrix4(m.group.matrixWorld)); if (x < 0 || y < 0 || x > this.w || y > this.h) continue; n++; g.moveTo(x - 3, y); g.lineTo(x + 3, y); g.moveTo(x, y - 3); g.lineTo(x, y + 3); } g.stroke(); }
    this.drawNotes(g); this.drawCube(g); this.drawWindow(g);
  }

  /* ---------- anotações de revisão ---------- */
  noteSpots() { const o = []; if (!this.ref) return o; this.notes.forEach((n, i) => { if (n.on === false || (!n.hot && (this.hideNotes || this.tiposOff?.has(n.kind) || (this.hideDone && n.done)))) return; const p = this.toScene(n.p); if (!this.front(p)) return; const [x, y] = this.screen(p); if (x < -300 || y < -60 || x > this.w + 40 || y > this.h + 80) return; o.push({ n, i, x, y, cy: y - 34, z: p.sub(this.cam.position).dot(this.dir()) }); }); return o.sort((a, b) => b.z - a.z); }
  noteAt(x, y) { let f = null; for (const s of this.noteSpots()) if (Math.hypot(x - s.x, y - s.cy) < 15) f = s.n; return f; }
  drawNotes(g) {
    if (!this.notes.length) return; g.save(); g.textBaseline = 'middle'; g.lineJoin = 'round';
    // Primeiro os textos, depois os marcadores, para um texto nunca cobrir o marcador vizinho
    const spots = this.noteSpots(); for (const step of [0, 1]) for (const { n, i, x, y, cy } of spots) {
      const [c0, sign] = TIPOS[n.kind], hot = n.hot || n === this.hotNote, c = n.done ? '#7b8791' : c0, r = hot ? 15 : 13;
      if (step) { for (const [w, k] of [[4.5, '#ffffffd0'], [2, c]]) { g.lineWidth = w; g.strokeStyle = k; g.beginPath(); g.moveTo(x, y); g.lineTo(x, cy + r); g.stroke(); } g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke(); }
      const t = n.text.trim(); if (!step && t && (hot || !this.shortNotes)) {
        g.font = '500 12.5px "Segoe UI",system-ui,sans-serif'; const wide = 210, rows = [], most = hot ? 14 : 2; for (const l of t.split('\n')) { let a = ''; for (let w of l.split(' ')) { while (g.measureText(w).width > wide) { let k = w.length; while (g.measureText(w.slice(0, k)).width > wide) k--; if (a) { rows.push(a); a = ''; } rows.push(w.slice(0, k)); w = w.slice(k); } const b = a ? a + ' ' + w : w; if (a && g.measureText(b).width > wide) { rows.push(a); a = w; } else a = b; } rows.push(a); } if (rows.length > most) { rows.length = most; rows[most - 1] = rows[most - 1].slice(0, 30) + '…'; }
        const W = Math.max(...rows.map(k => g.measureText(k).width)) + 18, H = rows.length * 17 + 8, L = x + r + 7, Y = cy - H / 2; g.beginPath(); g.roundRect(L, Y, W, H, 6); g.moveTo(L + .5, cy - 5); g.lineTo(L - 6, cy); g.lineTo(L + .5, cy + 5); g.fillStyle = '#fffffff2'; g.fill(); g.lineWidth = 1.4; g.strokeStyle = c; g.beginPath(); g.roundRect(L, Y, W, H, 6); g.stroke(); g.fillStyle = n.done ? '#5b6873' : '#1b2733'; rows.forEach((k, j) => g.fillText(k, L + 9, Y + 12.5 + j * 17));
      }
      if (!step) continue; g.beginPath(); g.arc(x, cy, r, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = '#fff'; g.textAlign = 'center';
      if (n.kind === 'comentario') { g.beginPath(); g.roundRect(x - 7, cy - 6, 14, 9.5, 2.5); g.moveTo(x - 4, cy + 3); g.lineTo(x - 4, cy + 7.5); g.lineTo(x + 1, cy + 3); g.fill(); } else { g.font = `700 ${r + 4}px "Segoe UI",system-ui,sans-serif`; g.fillText(sign, x, cy + 1); }
      // número, igual ao da lista
      const no = String(this.noteNo || i + 1); g.font = '700 9.5px "Segoe UI",system-ui,sans-serif'; const w = Math.max(14, g.measureText(no).width + 7); g.beginPath(); g.roundRect(x - r - w / 2 + 2, cy - r - 4, w, 13, 6.5); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = c; g.stroke(); g.fillStyle = '#1b2733'; g.fillText(no, x - r + 2, cy - r + 3); g.textAlign = 'left';
    }
    g.restore();
  }

  /* ---------- cubo de orientação ---------- */
  // Faces, arestas e cantos: clicar deixa a vista paralela à face (ou inclinada, nas arestas e nos cantos)
  cubeAt() { return { x: 78, y: this.h - 82, r: 27 }; }
  // Projeta, com a própria câmera, um cubo imaginário no centro do modelo e só o traz para o canto: fica igual ao modelo em qualquer ângulo
  cubeT() {
    const { x, y, r } = this.cubeAt(), q = this.cam.quaternion.clone().invert(), rot = p => (p.isVector3 ? p.clone() : V(...p)).applyQuaternion(q), b = this.bounds();
    if (this.ortho || b.isEmpty()) return { rot, put: p => { const s = rot(p); return [x + s.x * r, y - s.y * r]; }, front: n => rot(n).z };
    const R = Math.max(1e-9, b.getSize(V()).length() / 2), c = b.getCenter(V()).sub(this.cam.position).applyQuaternion(q), t = Math.tan(FOV / 2 * RAD), near = Math.max(0, Math.min(1, (c.length() / R - .9) / .5)), z = Math.max(-c.z, c.length() * .35, 1e-9), lim = (a, m) => Math.max(-m, Math.min(m, a)) * near;
    const cx = lim(c.x / z, t * this.w / this.h), cy = lim(c.y / z, t), h = Math.min(this.cubeHalf(b, R / Math.sqrt(3)) / z, .28); // tudo dividido pela profundidade do centro
    const put = p => { const s = rot(p), k = 1 / (1 - s.z * h); return [x + ((cx + s.x * h) * k - cx) / h * r, y - ((cy + s.y * h) * k - cy) / h * r]; };
    return { rot, put, front: n => { const s = rot(n); return -(s.x * cx + s.y * cy - s.z) - h; } };
  }
  // Modelo baixo e comprido: o cubo encolhe até mostrar as mesmas faces que se veem no modelo (o teto, por exemplo)
  cubeHalf(b, s) {
    const c = b.getCenter(V()), H = b.getSize(V()).multiplyScalar(.5), p = this.cam.position; let out = s;
    for (const a of ['x', 'y', 'z']) { const d = Math.abs(p[a] - c[a]), k = Math.max(0, Math.min(1, (d - H[a]) / (H[a] * .25 + 1e-9))); if (k > 0 && d * .75 < s) out = Math.min(out, s + (d * .75 - s) * k); } return out;
  }
  // Cada face é dividida em 3 x 3: o centro é a face, os lados são arestas, os cantos são cantos
  cubeCells() {
    const { put, front } = this.cubeT(), out = [], cut = [-1, -.62, .62, 1];
    for (let ax = 0; ax < 3; ax++) for (const sd of [-1, 1]) {
      const n = V(ax === 0 ? sd : 0, ax === 1 ? sd : 0, ax === 2 ? sd : 0), f = front(n); if (f < .02) continue; const [a, b] = [0, 1, 2].filter(k => k !== ax);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const P = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([u, w]) => { const p = [0, 0, 0]; p[ax] = sd; p[a] = cut[u]; p[b] = cut[w]; return put(p); }), k = [0, 0, 0]; k[ax] = sd; k[a] = i - 1; k[b] = j - 1; out.push({ k: k.join(), P, f, ax, sd, mid: i === 1 && j === 1 }); }
    }
    return out;
  }
  cubeHit(x, y) {
    if (!this.models.size || this.flat) return null; const c = this.cubeAt(); if (Math.hypot(x - c.x, y - c.y) > 82) return null;
    for (const s of [1, -1]) { const p = [c.x + s * 47, c.y - 47]; if (Math.hypot(x - p[0], y - p[1]) < 11) return s > 0 ? 'gira-' : 'gira+'; }
    const inside = P => { let o = false; for (let i = 0, j = 3; i < 4; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) o = !o; return o; };
    return this.cubeCells().find(q => inside(q.P))?.k || null;
  }
  // Azimute da direção no modelo, em graus a partir do norte. Vale o norte do arquivo georreferenciado; sem ele, o eixo Y
  azimuth(x, y) { const a = this.ref?.map?.ang || 0, c = Math.cos(a), s = Math.sin(a); return (Math.atan2(c * x - s * y, s * x + c * y) / RAD + 360) % 360; }
  wind(x, y) { return T(['Norte', 'Nordeste', 'Leste', 'Sudeste', 'Sul', 'Sudoeste', 'Oeste', 'Noroeste'][Math.round(this.azimuth(x, y) / 45) % 8]); }
  drawCompass(g, put) {
    const a = this.ref?.map?.ang || 0, c0 = this.cubeAt(), raw = (az, k) => put([k * Math.sin(az * RAD + a), k * Math.cos(az * RAD + a), -1]), fit = Math.min(1, 66 / Math.max(...[0, 90, 180, 270].map(z => { const p = raw(z, 2.3); return Math.hypot(p[0] - c0.x, p[1] - c0.y); }))), flat = Math.abs(this.dir().z) < .1, at = (az, k) => raw(az, k * fit), line = (l, close) => { g.beginPath(); l.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); if (close) g.closePath(); };
    line(Array.from({ length: 72 }, (_, i) => at(i * 5, 1.72)), true); g.strokeStyle = '#ffffffd0'; g.lineWidth = 5; g.stroke(); g.strokeStyle = '#5b6873'; g.lineWidth = 1.6; g.stroke();
    for (let i = 0; i < 24; i++) if (i % 6) { line([at(i * 15, 1.72), at(i * 15, i % 3 ? 1.62 : 1.5)]); g.lineWidth = 1; g.stroke(); }
    ['Norte', 'Leste', 'Sul', 'Oeste'].forEach((n, i) => { const az = i * 90, col = i ? '#33414d' : '#c0392b'; line([at(az, i ? 1.86 : 2.0), at(az - (i ? 5 : 9), 1.6), at(az + (i ? 5 : 9), 1.6)], true); g.fillStyle = col; g.fill(); const p = at(az, 2.3); if (flat && Math.abs(p[0] - c0.x) < c0.r * 1.3) return; g.font = `700 ${i ? 12 : 14}px "Segoe UI",system-ui,sans-serif`; g.textAlign = 'center'; g.lineWidth = 3.5; g.strokeStyle = '#ffffffd0'; g.strokeText(T(n)[0], ...p); g.fillText(T(n)[0], ...p); });
  }
  drawCube(g) {
    if (this.flat) return;
    const c = this.cubeAt(), { rot, put } = this.cubeT(), hot = this.hotCube, cells = this.cubeCells(), names = { '0,0,1': T('Cima'), '0,0,-1': T('Baixo'), '0,-1,0': T('Frente'), '0,1,0': T('Trás'), '-1,0,0': T('Esquerda'), '1,0,0': T('Direita') }; g.save(); g.lineJoin = 'round'; const under = cells.some(s => s.k === '0,0,-1'); if (this.compass) for (const [x, y] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) names[`${x},${y},0`] = this.wind(x, y);
    const canto = V(-1, VERT.y ? 1 : -1, -1), axes = [[V(1, 0, 0), '#c0392b', 'X'], ...(VERT.y ? [[V(0, 0, 1), '#23803c', 'Y'], [V(0, -1, 0), '#1f5fbf', 'Z']] : [[V(0, 1, 0), '#23803c', 'Y'], [V(0, 0, 1), '#1f5fbf', 'Z']])].map(([v, col, t]) => [rot(v), col, t, v]);
    // eixos saindo do canto de origem, ao longo das arestas, para não cobrir os nomes
    const at0 = (v, k) => put(canto.clone().addScaledVector(v, k)), axis = ([, col, t, v], a = 0) => { g.strokeStyle = g.fillStyle = col; g.lineWidth = 2.2; g.beginPath(); g.moveTo(...at0(v, a)); g.lineTo(...at0(v, 2.6)); g.stroke(); const [x, y] = at0(v, 2.95); g.font = '600 12.5px "Segoe UI",system-ui,sans-serif'; g.textAlign = 'center'; g.fillText(t, x, y); };
    if (!this.compass) axes.forEach(a => axis(a)); else if (!under) this.drawCompass(g, put);
    for (const s of cells) { const v = Math.round(225 + 28 * s.f); g.beginPath(); s.P.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.fillStyle = s.k === hot ? '#8cc4e6' : `rgb(${v - 6},${v - 2},${v})`; g.fill(); g.strokeStyle = g.fillStyle; g.lineWidth = .7; g.stroke(); }
    // contorno e nome de cada face, deitado sobre ela
    const r = this.renderer.getPixelRatio();
    for (const s of cells.filter(s => s.mid)) {
      const [a, b] = [0, 1, 2].filter(k => k !== s.ax), at = (u, w) => { const p = [0, 0, 0]; p[s.ax] = s.sd; p[a] = u; p[b] = w; return put(p); }; g.beginPath(); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, w], i) => (i ? g.lineTo(...at(u, w)) : g.moveTo(...at(u, w)))); g.closePath(); g.strokeStyle = '#4a5a68'; g.lineWidth = 1.1; g.stroke();
      if (s.f < .2) continue; const right = { '0,0,1': [1, 0, 0], '0,0,-1': [1, 0, 0], '0,-1,0': [1, 0, 0], '0,1,0': [-1, 0, 0], '-1,0,0': [0, -1, 0], '1,0,0': [0, 1, 0] }[s.k], down = s.ax === 2 ? [0, -s.sd, 0] : [0, 0, -1], n = [0, 0, 0]; n[s.ax] = s.sd; const o = put(n), step = d => { const p = put(n.map((x, i) => x + d[i] * .3)); return { x: (p[0] - o[0]) / .3 / c.r, y: -(p[1] - o[1]) / .3 / c.r }; }, R = step(right), D = step(down);
      g.save(); g.setTransform(R.x * r, -R.y * r, D.x * r, -D.y * r, o[0] * r, o[1] * r); const t = names[s.k]; g.font = '600 11px "Segoe UI",system-ui,sans-serif'; const w = g.measureText(t).width, k = Math.min(1, c.r * 1.8 / w); g.scale(k, k); g.textAlign = 'center'; g.fillStyle = '#26333e'; g.fillText(t, 0, 0); g.restore();
    }
    if (!this.compass) axes.filter(a => a[0].z >= .06).forEach(a => axis(a, 2)); else if (under) this.drawCompass(g, put);
    // giro de 90° na tela
    if (this.overCube) for (const s of [1, -1]) { const x = c.x + s * 47, y = c.y - 47, on = hot === (s > 0 ? 'gira-' : 'gira+'); g.strokeStyle = g.fillStyle = on ? '#0b5f8f' : '#5b6873'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 6.5, s > 0 ? Math.PI * 1.1 : Math.PI * 1.9, s > 0 ? Math.PI * 2.4 : Math.PI * .6, s < 0); g.stroke(); const e = s > 0 ? Math.PI * 2.4 : Math.PI * .6, X = x + 6.5 * Math.cos(e), Y = y + 6.5 * Math.sin(e); g.beginPath(); g.moveTo(X - s * 6, Y + 1); g.lineTo(X + s * 2, Y - 4); g.lineTo(X + s * 1, Y + 5); g.closePath(); g.fill(); }
    g.restore();
  }
  // Leva a câmera até a nova orientação sem mudar o que está no centro da tela
  turnTo(dir, up) {
    dir = dir.clone().normalize(); if (this.models.size === 0) return; const b = this.visibleBox(), sel = this.selection.size ? this.selCenterBox() : null, mid = (sel || b).getCenter(V());
    // Com a vista aproximada num detalhe, gira em torno do que está no meio da tela
    if (!sel && (this.ortho ? this.viewH < b.getSize(V()).length() * .6 : this.cam.position.distanceTo(mid) < b.getSize(V()).length() * .6)) { const h = this.near(this.w / 2, this.h / 2); if (h) mid.copy(h.p); }
    const t = Math.tan(FOV / 2 * RAD), a = this.cam.quaternion.clone(), z = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(V(), dir, up));
    const rel = mid.clone().sub(this.cam.position).applyQuaternion(a.clone().invert()), depth = Math.max(this.slack(.05), -rel.z); if (!this.ortho) rel.x = rel.y = 0; // em perspectiva só fica paralelo no centro da tela
     if (this.ortho && (Math.abs(rel.x) > this.viewH || Math.abs(rel.y) > this.viewH)) rel.x = rel.y = 0; rel.z = -depth;
    const t0 = performance.now(), my = (this.turnId = (this.turnId || 0) + 1); this.pivot.copy(mid);
    const f = now => { if (my !== this.turnId) return; const k = Math.min(1, Math.max(0, now - t0) / 280), e = k * k * (3 - 2 * k), q = a.clone().slerp(z, e); this.persp.quaternion.copy(q); this.orth.quaternion.copy(q); this.cam.position.copy(mid).sub(rel.clone().applyQuaternion(q)); if (k < 1) { this.motion(); requestAnimationFrame(f); } this.redraw(); }; f(t0 + (document.hidden ? 1e4 : 0)); if (!document.hidden) requestAnimationFrame(f);
  }
  selCenterBox() { const b = new THREE.Box3(); for (const [id, s] of this.selection) this.itemsBox(this.models.get(id), s, b); return b.isEmpty() ? null : b; }
  cubeClick(k) {
    if (k.startsWith('gira')) { const d = this.dir(), up = V(0, 1, 0).applyQuaternion(this.cam.quaternion); this.turnTo(d, up.applyAxisAngle(d, k === 'gira+' ? Math.PI / 2 : -Math.PI / 2)); return; }
    const n = V(...k.split(',').map(Number)), d = n.clone().negate(); let up = Z.clone(); if (!n.x && !n.y) { // de cima e de baixo: o lado mais próximo do que já está para cima
      const u = V(0, 1, 0).applyQuaternion(this.cam.quaternion), h = this.dir(), w = Math.abs(h.z) > .98 ? u : h.multiplyScalar(n.z); up = Math.abs(w.x) > Math.abs(w.y) ? V(Math.sign(w.x), 0, 0) : V(0, Math.sign(w.y) || 1, 0); }
    this.turnTo(d, up);
  }
  // Azul (para a direita) ou verde (para a esquerda); mode: '' troca, 'add' soma, 'sub' tira
  async window(q, mode) {
    this.marq = null; this.redraw(); if (Math.abs(q.x1 - q.x0) < 2 || Math.abs(q.y1 - q.y0) < 2) return; const my = this.winId = (this.winId || 0) + 1, r = { x0: Math.min(q.x0, q.x1), x1: Math.max(q.x0, q.x1), y0: Math.min(q.y0, q.y1), y1: Math.max(q.y0, q.y1) }; this.canvas.style.cursor = 'progress';
    let got = null; try { got = await porJanela(this, r, q.x1 < q.x0, () => my === this.winId); } finally { if (my === this.winId) this.canvas.style.cursor = ''; } if (!got || my !== this.winId) return;
    const sel = new Map(mode ? [...this.selection].map(([k, s]) => [k, new Set(s)]) : []); for (const [id, s] of got) if (this.models.has(id)) { const a = sel.get(id) || new Set(); for (const e of s) mode === 'sub' ? a.delete(e) : a.add(e); a.size ? sel.set(id, a) : sel.delete(id); } this.setSelection(sel);
  }
  drawWindow(g) {
    const q = this.marq; if (!q) return; const green = q.x1 < q.x0, x = Math.min(q.x0, q.x1) + .5, y = Math.min(q.y0, q.y1) + .5, w = Math.abs(q.x1 - q.x0), h = Math.abs(q.y1 - q.y0);
    g.save(); g.fillStyle = green ? '#2e9e4a30' : '#1c6fd130'; g.strokeStyle = green ? '#1f8a3b' : '#1560bd'; g.lineWidth = 1.5; if (green) g.setLineDash([7, 4]); g.fillRect(x, y, w, h); g.strokeRect(x, y, w, h); g.restore();
  }
  // Contorno contínuo que passa pelo trecho clicado, em coordenadas do projeto; fechado ou não
  outline(m, s) {
    const { c, i } = s, X = c.idx, same = (a, b) => { const p = a * 3, q = b * 3; return Math.abs(c.pos[p] - c.pos[q]) < 1e-6 && Math.abs(c.pos[p + 1] - c.pos[q + 1]) < 1e-6; }; let lo = 0, hi = c.n - 1; while (lo < hi) { const z = (lo + hi + 1) >> 1; c.starts[z] <= i * 3 ? lo = z : hi = z - 1; } const t0 = c.starts[lo] / 3, t1 = t0 + c.items[lo * 3 + 2] / 3; let a = i, b = i; while (a > t0 && same(X[(a - 1) * 3 + 1], X[a * 3])) a--; while (b < t1 - 1 && same(X[b * 3 + 1], X[(b + 1) * 3])) b++;
    const at = k => this.toWorld(V(c.pos[k * 3], c.pos[k * 3 + 1], c.pos[k * 3 + 2]).applyMatrix4(m.group.matrixWorld)), pts = [at(X[a * 3])]; for (let k = a; k <= b; k++) pts.push(at(X[k * 3 + 1])); const closed = same(X[a * 3], X[b * 3 + 1]); if (closed) pts.pop(); return { pts, closed };
  }
  circleAt(x, y) { for (const m of this.models.values()) if (m.plan?.centers && m.visible) { const s = this.planNear(m, x, y, 10)[0]; if (!s) continue; const C = m.plan.centers, q = s.p.clone().applyMatrix4(m.inv), k = m.scale; let best = null; for (let i = 0; i < C.length; i += 4) if (C[i + 3] === s.id) { const e = Math.abs(Math.hypot(q.x - C[i] * k, q.y - C[i + 1] * k) - C[i + 2] * k); if (e < C[i + 2] * k * .02 && (!best || e < best.e)) best = { e, i }; } if (best) { const c = V(C[best.i] * k, C[best.i + 1] * k, 0), u = q.sub(c).setZ(0).setLength(C[best.i + 2] * k); return { c: c.clone().applyMatrix4(m.group.matrixWorld), p: c.add(u).applyMatrix4(m.group.matrixWorld) }; } } return null; }
  // Medição rápida: distâncias livres na horizontal e na vertical em volta do ponteiro, e o raio do círculo sob ele
  quick(x, y) {
    this.fast = null; const m = [...this.models.values()].find(q => q.visible && q.plan), p = m && this.planPoint(m, x, y); if (!p) return; const out = [], ci = this.circleAt(x, y); if (ci) out.push({ kind: 'raio', pts: [this.toWorld(ci.c), this.toWorld(ci.p)] });
    const h = [null, null, null, null], L = this.viewH * 3, eps = this.viewH * 1e-6; for (const c of m.chunks) if (c.plan === 'wire') c.bvh.shapecast({ intersectsBounds: b => (b.min.y <= p.y && b.max.y >= p.y && b.min.x <= p.x + L && b.max.x >= p.x - L) || (b.min.x <= p.x && b.max.x >= p.x && b.min.y <= p.y + L && b.max.y >= p.y - L), intersectsTriangle: (t, i) => {
      const { a, b } = t, off = () => { let lo = 0, hi = c.n - 1; while (lo < hi) { const z = (lo + hi + 1) >> 1; c.starts[z] <= i * 3 ? lo = z : hi = z - 1; } return this.off(m, c.items[lo * 3]); };
      if ((a.y - p.y) * (b.y - p.y) <= 0 && Math.abs(a.y - b.y) > eps) { const q = a.x + (p.y - a.y) / (b.y - a.y) * (b.x - a.x), k = q > p.x ? 0 : 1, d = Math.abs(q - p.x); if (d > eps && (h[k] === null || d < h[k]) && !off()) h[k] = d; } if ((a.x - p.x) * (b.x - p.x) <= 0 && Math.abs(a.x - b.x) > eps) { const q = a.y + (p.x - a.x) / (b.x - a.x) * (b.y - a.y), k = q > p.y ? 2 : 3, d = Math.abs(q - p.y); if (d > eps && (h[k] === null || d < h[k]) && !off()) h[k] = d; } return false; } });
    const w = (X, Y) => this.toWorld(V(X, Y, 0).applyMatrix4(m.group.matrixWorld)); if (h[0] !== null && h[1] !== null) out.push({ kind: 'dist', pts: [w(p.x - h[1], p.y), w(p.x + h[0], p.y)] }); if (h[2] !== null && h[3] !== null) out.push({ kind: 'dist', pts: [w(p.x, p.y - h[3]), w(p.x, p.y + h[2])] }); this.fast = out;
  }
  // Cliques das medidas próprias do 2D; devolve true quando o clique já foi tratado
  click2d(x, y) {
    const say = t => { this.emit('naoserve', t); return true; }, fim = l => { this.measures.push(...l); this.emit('measures'); this.redraw(); return true; }; const near = () => { for (const m of this.models.values()) if (m.plan && m.visible) { const s = this.planNear(m, x, y, 9)[0]; if (s) return { m, s }; } return null; };
    if (this.tool === 'pincel') { const n = near(); if (n) this.emit('pincel', n.m.id, n.s.id); return true; }
    if (this.tool === 'rapida') { this.quick(x, y); return this.fast?.length ? fim(this.fast) : true; }
    if (this.tool === 'raio') { const c = this.circleAt(x, y); return c ? fim([{ kind: 'raio', pts: [this.toWorld(c.c), this.toWorld(c.p)] }]) : say('Clique num círculo ou num arco.'); }
    if (this.tool === 'objeto') { const ci = this.circleAt(x, y), n = near(), o = n && this.outline(n.m, n.s); return !o ? say('Clique no contorno de um objeto.') : ci && o.closed ? fim([{ kind: 'raio', pts: [this.toWorld(ci.c), this.toWorld(ci.p)] }]) : o.closed && o.pts.length > 2 ? fim([{ kind: 'area', pts: o.pts }]) : fim([{ kind: 'poli', pts: o.pts }]); }
    if (this.tool === 'linhas') {
      const n = near(); if (!n) return say('Clique numa linha.'); if (!this.lin1) { this.lin1 = n.s; this.emit('draft'); this.redraw(); return true; } const { a, b, p } = this.lin1, { a: c, b: d, p: q } = n.s; this.lin1 = null; const ux = b.x - a.x, uy = b.y - a.y, wx = d.x - c.x, wy = d.y - c.y, D = ux * wy - uy * wx; if (Math.abs(D) < 1e-9 * Math.hypot(ux, uy) * Math.hypot(wx, wy)) { const k = ((q.x - p.x) * ux + (q.y - p.y) * uy) / (ux * ux + uy * uy), f = V(p.x + ux * k, p.y + uy * k, p.z); say('As linhas são paralelas: medi a distância entre elas.'); return fim([{ kind: 'dist', pts: [this.toWorld(f), this.toWorld(q)] }]); }
      const t = ((c.x - a.x) * wy - (c.y - a.y) * wx) / D, v = V(a.x + ux * t, a.y + uy * t, a.z), far = (e, f, o) => (o.distanceTo(v) > 1e-6 ? o : e.distanceTo(v) > f.distanceTo(v) ? e : f); return fim([{ kind: 'ang', pts: [far(a, b, p), v, far(c, d, q)].map(z => this.toWorld(z)) }]);
    } return false;
  }
  // Volta um ponto do que está sendo medido
  voltaPonto() { if (!this.draft.length || !/^(poli|area|menos|volume|edlinha)$/.test(this.tool)) return false; this.draft.pop(); this.emit('draft'); this.redraw(); return true; }
  closeArea() { if (this.tool === 'edlinha') { if (this.draft.length > 1) this.emit('edlinha', this.draft.map(p => p.clone()), false); this.draft = []; this.snap = null; this.emit('draft'); this.redraw(); return true; } if (this.tool === 'poli' && this.draft.length > 1) { this.measures.push({ kind: 'poli', pts: this.draft.map(p => this.toWorld(p)) }); this.draft = []; this.snap = null; this.emit('measures'); this.emit('draft'); this.redraw(); return true; } if (!/^(area|menos|volume)$/.test(this.tool) || this.draft.length < 3) return false; const nova = { kind: 'area', pts: this.draft.map(p => this.toWorld(p)) }; if (this.tool === 'menos') nova.neg = true; this.measures.push(nova); if (this.tool === 'volume') this.emit('altura', nova); this.draft = []; this.snap = null; this.emit('measures'); this.emit('draft'); this.redraw(); return true; }
  setTool(t) { this.linhasVistas = []; this.geoP = null; this.marq = null; this.fast = this.lin1 = null; this.tool = t; this.draft = []; this.snap = null; this.host.dataset.tool = t; this.redraw(); this.emit('tool', t); }
  // Aceita um ponto exato, como se fosse um clique: usado para digitar a distância
  aceita(p) { this.ponto({ p: p.clone(), kind: 'livre', hit: { p, plan: true, m: [...this.models.values()].find(q => q.visible) } }); }
  click(x, y, add, tries = 0) {
    if (!this.models.size) return; const nt = this.tool === 'select' && this.noteAt(x, y); if (nt) { this.emit('note', nt); return; }
    // Primeiro traz do disco o que o clique precisa, sem parar a tela
    if (tries < 30 && this.gently(() => (/^(select|janela|mover|corte|boneco)$/.test(this.tool) ? this.pick(x, y) : this.snapAt(x, y)), () => { this.canvas.style.cursor = ''; this.click(x, y, add, tries + 1); }) === COLD) { this.canvas.style.cursor = 'progress'; return; }
    if (/^(select|janela|mover)$/.test(this.tool)) { const h = this.pick(x, y); if (h) this.select(h.m.id, [h.id], add); else if (this.tool === 'janela') { this.marq = { x0: x, y0: y, x1: x, y1: y, open: true }; this.redraw(); } else if (!add) this.select(null); return; }
    if (this.tool === 'boneco') { const h = this.pick(x, y); if (!h) return; let p = h.p;
      // Clique em parede: desce até o piso logo abaixo, a um passo dela
      if (Math.abs(h.n.z) < .5) { const q = this.pick(0, 0, new THREE.Ray(h.p.clone().addScaledVector(V(h.n.x, h.n.y, 0).normalize(), .35), V(0, 0, -1))); if (q) p = q.p; } this.emit('boneco', this.toWorld(p)); return; }
    if (this.tool === 'corte') { const h = this.pick(x, y); if (h) { this.addPlane(h.n.clone().negate(), h.p.clone().addScaledVector(h.n, -this.slack(.001))); this.emit('planes'); this.setTool('select'); } return; }
    if (this.click2d(x, y)) return;
    const s = this.snapAt(x, y); if (!s) return;
    if (this.tool === 'edlinha' && this.draft.length > 2) { const [fx, fy] = this.screen(this.draft[0]); if (Math.hypot(fx - x, fy - y) < 8) { this.emit('edlinha', this.draft.map(p => p.clone()), true); this.draft = []; this.redraw(); return; } }
    this.ponto(s);
  }
  ponto(s) {
    const [x, y] = this.screen(s.p);
    if (this.tool === 'alinhar' && !this.draft.length) this.alignHit = s.hit.m;
    if (/^(area|menos|volume)$/.test(this.tool) && this.draft.length > 2) { const [fx, fy] = this.screen(this.draft[0]); if (Math.hypot(fx - x, fy - y) < 10) { this.closeArea(); return; } }
    // Trajeto: clicar no primeiro ponto fecha o perímetro
    if (this.tool === 'poli' && this.draft.length > 2) { const [fx, fy] = this.screen(this.draft[0]); if (Math.hypot(fx - x, fy - y) < 10) { this.draft.push(this.draft[0].clone()); this.closeArea(); return; } }
    this.draft.push(s.p);
    const need = { dist: 2, ang: 3, coord: 1, alinhar: 2, moverp: 2, edbase: 1, edref: 2, ednota: 1, ednotas: 2, edcola: 1, escala: 2, ponto: 1, piquete: 1, eixo: 2, revisar: 1, nivel: 1, topo: 1 }[this.tool];
    if (this.draft.length === need) {
      const d = this.draft; this.draft = [];
      if (this.tool === 'moverp') { this.emit('movepts', d[1].clone().sub(d[0]), d[0]); return; } if (/^(ednotas?|edcola)$/.test(this.tool)) { this.emit(this.tool, ...d.map(p => p.clone())); return; }
      if (this.tool === 'edbase') { this.emit('edbase', d[0].clone()); return; } if (this.tool === 'edref') { this.emit('edref', d[0].clone(), d[1].clone()); return; }
      if (this.tool === 'topo') { this.snap = null; this.emit('topo', this.toWorld(d[0])); return; }
      if (this.tool === 'nivel') { this.snap = null; this.setTool('select'); this.emit('level', d[0].clone()); return; }
      if (this.tool === 'escala') { this.emit('scalepts', s.hit?.m, d[1].distanceTo(d[0])); return; }
      if (this.tool === 'revisar') { this.snap = null; this.setTool('select'); this.emit('newnote', this.toWorld(d[0]), s.hit); return; }
      if (this.tool === 'eixo') { const f = this.eixoFim(d[0], s); if (f) this.emit('mark', 'eixo', this.toWorld(d[0]), this.toWorld(f)); else this.draft = [d[0]]; this.emit('draft'); this.redraw(); return; }
      if (this.tool === 'ponto' || this.tool === 'piquete') { this.emit('mark', this.tool, this.toWorld(d[0])); this.emit('draft'); this.redraw(); return; }
      if (this.tool === 'alinhar') { this.emit('align', this.alignHit, d[1].clone().sub(d[0])); return; }
      this.measures.push({ kind: this.tool, pts: d.map(p => this.toWorld(p)) }); this.emit('measures');
    }
    this.emit('draft'); this.redraw();
  }

  /* ---------- mouse ---------- */
  bind() {
    const el = this.canvas; let drag = null, hover = 0;
    const at = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    el.addEventListener('contextmenu', e => { e.preventDefault(); const [x, y] = at(e), c = this.cubeAt(); if (this.models.size && !this.flat && Math.hypot(x - c.x, y - c.y) < 60) this.emit('cubemenu', e.clientX, e.clientY); });
    el.addEventListener('pointerdown', e => {
      if (drag) return;
      const [x, y] = at(e); el.setPointerCapture(e.pointerId);
      this.updateCam(); this.turnId = (this.turnId || 0) + 1; const cube = e.button === 0 && this.cubeHit(x, y); if (cube) { drag = { cube, x, y, sx: x, sy: y, b: 0, moved: false }; const b = this.visibleBox(); if (!b.isEmpty()) this.pivot.copy(b.getCenter(V())); return; }
      const grip = e.button === 0 && !e.shiftKey && this.gripAt(x, y);
      if (grip && grip.mv) { drag = { grip, t0: this.along(grip, x, y), at: 0, was: this.moveState(this.selection), moved: true }; this.hotGrip = grip; return; }
      if (grip) { const t0 = this.along(grip, x, y); drag = { grip, off: grip.p.getComponent(grip.ax) - (t0 ?? grip.p.getComponent(grip.ax)), moved: true }; this.hotGrip = grip; return; }
      if (e.button === 0 && (this.tool === 'janela' || ((e.ctrlKey || e.metaKey) && /^(select|mover)$/.test(this.tool)))) { drag = { win: true, b: 0, x, y, sx: x, sy: y, moved: false }; return; }
      const h = this.near(x, y);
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
        if (drag.win) { drag.moved = true; if (this.marq?.open) { this.marq.x1 = x; this.marq.y1 = y; } else this.marq = { x0: drag.sx, y0: drag.sy, x1: x, y1: y }; this.redraw(); return; }
        drag.moved = true; const dx = x - drag.x, dy = y - drag.y; drag.x = x; drag.y = y;
        drag.pan || this.flat ? this.pan(dx, dy) : this.orbit(dx, dy); return;
      }
      if (this.marq?.open) { this.marq.x1 = x; this.marq.y1 = y; this.redraw(); return; }
      if (hover) return;
      hover = requestAnimationFrame(() => {
        hover = 0; if (!this.models.size) return;
        const cu = this.cubeHit(x, y), c0 = this.cubeAt(), over = !this.flat && Math.hypot(x - c0.x, y - c0.y) < 84; if (cu !== (this.hotCube || null) || over !== !!this.overCube) { this.hotCube = cu; this.overCube = over; this.redraw(); } if (cu) { el.style.cursor = 'pointer'; if (this.snap) { this.snap = null; } this.rehover = null; return; }
        const nt = this.tool === 'select' ? this.noteAt(x, y) : null; if (nt !== (this.hotNote || null)) { this.hotNote = nt; this.redraw(); } if (nt) { el.style.cursor = 'pointer'; this.rehover = null; return; }
        const g = this.gripAt(x, y), was = this.hotGrip; this.hotGrip = g; el.style.cursor = g ? 'grab' : '';
        if (!!g !== !!was || (g && (g.ax !== was.ax || g.side !== was.side))) this.redraw();
        this.rehover = () => { this.rehover = null; if (!drag && !hover && this.models.size) look(x, y); }; look(x, y);
      });
      const look = (x, y) => {
        if (/^(select|janela|corte|mover|boneco)$/.test(this.tool)) { const h = this.gently(() => this.pick(x, y)); if (h !== COLD) { this.rehover = null; this.emit('hover', h && this.toWorld(h.p)); } return; }
        if (/^(rapida|raio|linhas|objeto)$/.test(this.tool)) { this.snap = null; if (this.tool === 'rapida') this.quick(x, y); this.redraw(); return; }
        const s = this.gently(() => this.snapAt(x, y)); if (s === COLD) return; this.rehover = null; this.snap = s; this.emit('hover', this.snap && this.toWorld(this.snap.p), this.snap && this.snap.kind); this.redraw();
      };
    });
    el.addEventListener('pointerleave', () => { if (this.hotCube || this.overCube) { this.hotCube = null; this.overCube = false; this.redraw(); } });
    const end = e => { const d = drag; drag = null; if (d && d.win) { const q = this.marq, [x, y] = at(e), add = e.ctrlKey || e.metaKey; if (e.type !== 'pointerup') { this.marq = null; this.redraw(); } else if (q) this.window({ ...q, x1: x, y1: y }, e.shiftKey ? 'sub' : add ? 'add' : ''); else if (!d.moved) this.click(d.sx, d.sy, add || e.shiftKey); return; } if (d && d.cube) { if (!d.moved && e.type === 'pointerup') this.cubeClick(d.cube); return; } if (d && d.was) { this.settle(); this.emit('moved', d.was); return; } if (d && !d.moved && d.b === 0 && e.type === 'pointerup') this.click(d.sx, d.sy, e.ctrlKey || e.metaKey); if (d && !d.moved && d.b === 2 && e.type === 'pointerup' && this.models.size) { const c = this.cubeAt(); if (this.flat || Math.hypot(d.sx - c.x, d.sy - c.y) >= 60) this.emit('ctx', e.clientX, e.clientY, d.sx, d.sy); } };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('dblclick', e => { if (/^(area|menos|volume|poli|edlinha)$/.test(this.tool)) { const l = this.draft; if (l.length > (/^(poli|edlinha)$/.test(this.tool) ? 2 : 3) && l.at(-1).distanceTo(l.at(-2)) < 1e-9) l.pop(); this.closeArea(); return; } if (this.cubeHit(...at(e))) return; if (this.flat && this.tool === 'select' && this.selection.size && this.on.duplo) { this.emit('duplo'); return; } if ((this.tool === 'select' || this.tool === 'mover') && this.selection.size) this.fit(); });
    el.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = at(e); this.zoom(x, y, Math.sign(e.deltaY) * Math.min(1, Math.abs(e.deltaY) / 100 + .1)); }, { passive: false });
  }
  orbit(dx, dy) {
    const q = new THREE.Quaternion().setFromAxisAngle(Z, -dx * .006), right = V(1, 0, 0).applyQuaternion(this.cam.quaternion);
    const pitch = Math.asin(Math.max(-1, Math.min(1, this.dir().z))), np = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, pitch - dy * .006));
    q.multiply(new THREE.Quaternion().setFromAxisAngle(right, np - pitch));
    this.cam.position.sub(this.pivot).applyQuaternion(q).add(this.pivot); this.cam.quaternion.premultiply(q).normalize(); this.motion(); this.redraw();
  }
  // Setas do teclado: a câmera anda enquanto a tecla está apertada, na mesma velocidade em qualquer computador
  glide(key, on, fast) {
    const K = (this.held ||= new Set()); this.rush = fast; if (!on) { key ? K.delete(key) : K.clear(); return; } K.add(key); if (this.gliding) return; let last = performance.now(); const f = t => {
      if (!K.size || !this.models.size) { this.gliding = 0; return; } const s = Math.min(.05, Math.max(.001, (t - last) / 1000)) * this.h * (this.rush ? 1.8 : .6); last = t;
      const x = K.has('ArrowRight') - K.has('ArrowLeft'), y = K.has('ArrowUp') - K.has('ArrowDown'); if (x || y) this.pan(-x * s, y * s); this.gliding = requestAnimationFrame(f);
    }; this.gliding = requestAnimationFrame(f);
  }
  // Folga em metros que encolhe junto com modelos muito pequenos (de 5 m de raio para cima vale o valor cheio)
  slack(x) { return Math.min(x, (this.radius || 20) * x / 5); }
  pan(dx, dy) {
    const depth = Math.max(this.slack(.5), this.pivot.clone().sub(this.cam.position).dot(this.dir()));
    const k = (this.ortho ? this.viewH : 2 * depth * Math.tan(FOV / 2 * RAD)) / this.h;
    this.cam.position.add(V(-dx * k, dy * k, 0).applyQuaternion(this.cam.quaternion)); this.motion(); this.redraw();
  }
  zoom(x, y, s) {
    if (!this.models.size) return; this.turnId = (this.turnId || 0) + 1;
    this.updateCam(); const f = Math.exp(s * .22), h = this.near(x, y), ray = this.ray(x, y);
    if (this.ortho) {
      const nx = (x / this.w * 2 - 1) * this.w / this.h, ny = 1 - y / this.h * 2, k = this.viewH * (1 - f) / 2;
      this.viewH *= f; this.cam.position.add(V(nx * k, ny * k, 0).applyQuaternion(this.cam.quaternion));
    } else {
      // O passo acompanha a distância e o tamanho do modelo; sem nada sob o cursor, usa a profundidade do centro de giro
      const R = this.radius || 20, ahead = this.pivot.clone().sub(this.cam.position).dot(this.dir()), away = this.cam.position.distanceTo(this.bounds().getCenter(V()));
      const d = Math.max(Math.min(1, R * .08), h ? h.p.distanceTo(this.cam.position) : ahead > 0 ? ahead : Math.min(away, R) * .5);
      this.cam.position.addScaledVector(ray.direction, d * (1 - f));
    }
    if (h) this.pivot.copy(h.p);
    this.motion(); this.redraw();
  }
  async image() {
    this.hotCube = null; this.overCube = false; this.hotNote = null; await this.settled(); this.render(); const c = document.createElement('canvas'); c.width = this.canvas.width; c.height = this.canvas.height;
    const g = c.getContext('2d'); g.drawImage(this.canvas, 0, 0); g.drawImage(this.over, 0, 0);
    return new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer());
  }
}
