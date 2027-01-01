// Lê um IFC em segundo plano: geometria, estrutura e propriedades. Um worker por modelo.
import * as WebIFC from 'web-ifc';
import { acharEm } from './achar.js';
import { MAX_VERTS, setEco, toLin, newChunk, finish } from './malha.js';

const api = new WebIFC.IfcAPI();
let mid = -1, quiet = false;
const post = (m, t) => self.postMessage(m, t || []);

// Tipos com geometria própria, os mesmos que StreamAllMeshes percorre
const NOGEO = new Set([WebIFC.IFCOPENINGELEMENT, WebIFC.IFCOPENINGSTANDARDCASE, WebIFC.IFCSPACE]);
function productIds() { const o = []; for (const { typeID } of api.GetAllTypesOfModel(mid)) if (api.IsIfcElement(typeID) && !NOGEO.has(typeID)) o.push(...ids(typeID)); return o; }
function geometry(only, origin0) {
  let origin = origin0 || null, tris = 0, last = 0;
  const open = [newChunk(false), newChunk(true)];
  const withGeom = new Set();
  (only ? f => api.StreamMeshes(mid, only, f) : f => api.StreamAllMeshes(mid, f))((mesh, index, total) => {
    const now = performance.now();
    if (!quiet && now - last > 150) { last = now; post({ t: 'progress', p: total ? index / total : 0 }); }
    const parts = mesh.geometries;
    for (let i = 0; i < parts.size(); i++) {
      const pg = parts.get(i);
      const geo = api.GetGeometry(mid, pg.geometryExpressID);
      const v = api.GetVertexArray(geo.GetVertexData(), geo.GetVertexDataSize());
      const ix = api.GetIndexArray(geo.GetIndexData(), geo.GetIndexDataSize());
      if (ix.length) {
        const m = pg.flatTransformation, col = pg.color, tr = col.w < 0.99 ? 1 : 0;
        let c = open[tr];
        const nv = v.length / 6;
        if (c.pos.n && c.pos.n / 3 + nv > MAX_VERTS) { finish(c, post); c = open[tr] = newChunk(!!tr); }
        // web-ifc entrega Y para cima; aqui volta para os eixos do IFC (Z para cima)
        const wx = (x, y, z) => m[0] * x + m[4] * y + m[8] * z + m[12];
        const wy = (x, y, z) => -(m[2] * x + m[6] * y + m[10] * z + m[14]);
        const wz = (x, y, z) => m[1] * x + m[5] * y + m[9] * z + m[13];
        if (!origin) origin = [wx(v[0], v[1], v[2]), wy(v[0], v[1], v[2]), wz(v[0], v[1], v[2])].map(Math.round);
        const det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
        const base = c.pos.n / 3;
        c.pos.need(nv * 3); c.nrm.need(nv * 4); c.col.need(nv * 4); c.idx.need(ix.length);
        const P = c.pos.a, N = c.nrm.a, C = c.col.a, I = c.idx.a;
        let p = c.pos.n, n = c.nrm.n;
        const r = toLin(col.x) * 255, g = toLin(col.y) * 255, b = toLin(col.z) * 255, a = col.w * 255;
        for (let k = 0; k < v.length; k += 6) {
          const x = v[k], y = v[k + 1], z = v[k + 2], nx = v[k + 3], ny = v[k + 4], nz = v[k + 5];
          P[p++] = wx(x, y, z) - origin[0]; P[p++] = wy(x, y, z) - origin[1]; P[p++] = wz(x, y, z) - origin[2];
          const X = m[0] * nx + m[4] * ny + m[8] * nz, Y = -(m[2] * nx + m[6] * ny + m[10] * nz), Z = m[1] * nx + m[5] * ny + m[9] * nz;
          const l = 127 / (Math.hypot(X, Y, Z) || 1);
          C[n] = r; N[n++] = X * l; C[n] = g; N[n++] = Y * l; C[n] = b; N[n++] = Z * l; C[n] = a; N[n++] = 0;
        }
        const start = c.idx.n; let q = start;
        for (let k = 0; k < ix.length; k += 3) {
          I[q++] = base + ix[k];
          I[q++] = base + (det < 0 ? ix[k + 2] : ix[k + 1]);
          I[q++] = base + (det < 0 ? ix[k + 1] : ix[k + 2]);
        }
        c.pos.n = p; c.nrm.n = c.col.n = n; c.idx.n = q;
        c.items.push(mesh.expressID, start, ix.length);
        withGeom.add(mesh.expressID);
        tris += ix.length / 3;
      }
      geo.delete();
    }
  });
  open.forEach(c => c.pos.n && finish(c, post));
  return { origin: origin || [0, 0, 0], tris, withGeom };
}

/* ---------- dados ---------- */
const val = x => (x && typeof x === 'object' && !Array.isArray(x) && 'value' in x ? x.value : x);
const line = id => { try { return api.GetLine(mid, id); } catch { return null; } };
const ids = (type, inh = false) => {
  const v = api.GetLineIDsWithType(mid, type, inh), o = [];
  for (let i = 0; i < v.size(); i++) o.push(v.get(i));
  return o;
};
const refs = x => (Array.isArray(x) ? x : x ? [x] : []).map(val).filter(n => typeof n === 'number');
const typeName = id => { try { return api.GetNameFromTypeCode(api.GetLineType(mid, id)) || ''; } catch { return ''; } };
const relProps = new Map(), relType = new Map(), relMat = new Map();
const add = (m, k, v) => { const a = m.get(k); a ? a.push(v) : m.set(k, [v]); };

const PREF = { EXA: 1e18, PETA: 1e15, TERA: 1e12, GIGA: 1e9, MEGA: 1e6, KILO: 1e3, HECTO: 100, DECA: 10, DECI: .1, CENTI: .01, MILLI: .001, MICRO: 1e-6, NANO: 1e-9 };
function unitMeters(u) {
  if (!u) return null;
  if (u.ConversionFactor) {
    const c = line(val(u.ConversionFactor)); if (!c) return null;
    return Number(val(c.ValueComponent)) * (unitMeters(line(val(c.UnitComponent))) || 1);
  }
  return PREF[val(u.Prefix)] || 1;
}
function projectUnit(project) {
  const ua = project && line(val(project.UnitsInContext));
  for (const r of refs(ua && ua.Units)) {
    const u = line(r);
    if (u && val(u.UnitType) === 'LENGTHUNIT') return unitMeters(u) || 1;
  }
  return 1;
}
function mapConversion(pu) {
  const id = ids(WebIFC.IFCMAPCONVERSION)[0];
  if (!id) return null;
  const c = line(id); if (!c) return null;
  const crs = line(val(c.TargetCRS));
  const num = (x, d) => (val(x) == null ? d : Number(val(x)));
  let u = crs && unitMeters(line(val(crs.MapUnit)));
  if (!u) {
    // sem MapUnit: a escala indica a unidade do mapa (1/1000 num projeto em mm = metros)
    u = pu / num(c.Scale, 1);
    u = [1, .01, .001, .3048, .0254].reduce((a, b) => (Math.abs(Math.log(b / u)) < Math.abs(Math.log(a / u)) ? b : a));
  }
  return {
    e: num(c.Eastings, 0) * u, n: num(c.Northings, 0) * u, h: num(c.OrthogonalHeight, 0) * u,
    ang: Math.atan2(num(c.XAxisOrdinate, 0), num(c.XAxisAbscissa, 1)), crs: crs ? val(crs.Name) || '' : '',
  };
}

function metadata(withGeom) {
  const kids = new Map(), parent = new Set();
  for (const [t, a, b] of [[WebIFC.IFCRELAGGREGATES, 'RelatingObject', 'RelatedObjects'],
    [WebIFC.IFCRELNESTS, 'RelatingObject', 'RelatedObjects'],
    [WebIFC.IFCRELCONTAINEDINSPATIALSTRUCTURE, 'RelatingStructure', 'RelatedElements']]) {
    for (const r of ids(t)) {
      const l = line(r); if (!l) continue;
      const p = val(l[a]);
      for (const k of refs(l[b])) if (!parent.has(k)) { parent.add(k); add(kids, p, k); }
    }
  }
  for (const r of ids(WebIFC.IFCRELDEFINESBYPROPERTIES)) {
    const l = line(r); if (!l) continue;
    for (const o of refs(l.RelatedObjects)) for (const p of refs(l.RelatingPropertyDefinition)) add(relProps, o, p);
  }
  for (const r of ids(WebIFC.IFCRELDEFINESBYTYPE)) {
    const l = line(r); if (!l) continue;
    for (const o of refs(l.RelatedObjects)) relType.set(o, val(l.RelatingType));
  }
  for (const r of ids(WebIFC.IFCRELASSOCIATESMATERIAL)) {
    const l = line(r); if (!l) continue;
    for (const o of refs(l.RelatedObjects)) relMat.set(o, val(l.RelatingMaterial));
  }
  const els = {}, seen = new Set();
  const info = id => {
    if (els[id]) return els[id];
    const l = line(id) || {};
    return (els[id] = [typeName(id), String(val(l.LongName) && val(l.Name) ? `${val(l.Name)} – ${val(l.LongName)}` : val(l.Name) ?? ''), String(val(l.GlobalId) ?? ''), String(val(l.Tag) ?? '')]);
  };
  const build = id => {
    if (seen.has(id)) return null;
    seen.add(id); info(id);
    const c = (kids.get(id) || []).map(build).filter(Boolean);
    return c.length || withGeom.has(id) || /^Ifc(Project|Site|Building|BuildingStorey|Facility.*|Bridge.*|Road.*|Railway.*)$/i.test(els[id][0]) ? { id, c } : null;
  };
  const pid = ids(WebIFC.IFCPROJECT)[0];
  const tree = (pid && build(pid)) || { id: 0, c: [] };
  const loose = [];
  for (const id of withGeom) if (!seen.has(id)) { info(id); loose.push({ id, c: [] }); }
  if (loose.length) tree.c.push({ id: -1, c: loose });
  const unit = projectUnit(pid && line(pid));
  return { tree, els, unit, map: mapConversion(unit), schema: api.GetModelSchema(mid) };
}

let LOC = 'pt-BR', YN = ['Sim', 'Não'];
const fmt = x => {
  x = val(x);
  if (x === true || x === 'T') return YN[0];
  if (x === false || x === 'F') return YN[1];
  if (x == null) return '';
  if (typeof x === 'number') return x.toLocaleString(LOC, { maximumFractionDigits: 6, useGrouping: LOC !== 'en-US' });
  return String(x);
};
function readProp(p) {
  const n = fmt(p.Name);
  if (p.NominalValue !== undefined) return [n, fmt(p.NominalValue)];
  if (p.EnumerationValues) return [n, p.EnumerationValues.map(fmt).join(', ')];
  if (p.ListValues) return [n, p.ListValues.map(fmt).join(', ')];
  if ('UpperBoundValue' in p) return [n, `${fmt(p.LowerBoundValue)} … ${fmt(p.UpperBoundValue)}`];
  for (const k of ['LengthValue', 'AreaValue', 'VolumeValue', 'CountValue', 'WeightValue', 'TimeValue']) if (p[k] !== undefined) return [n, fmt(p[k])];
  if (p.HasProperties) return refs(p.HasProperties).map(line).filter(Boolean).map(q => { const [a, b] = readProp(q); return [`${n} / ${a}`, b]; });
  return [n, ''];
}
function pset(id) {
  const s = line(id); if (!s) return null;
  const list = refs(s.HasProperties || s.Quantities).map(line).filter(Boolean).flatMap(p => { const r = readProp(p); return Array.isArray(r[0]) ? r : [r]; });
  return list.length ? { name: fmt(s.Name) || 'Propriedades', rows: list } : null;
}
function material(id, depth = 0) {
  const m = id && depth < 5 && line(id); if (!m) return [];
  const thick = x => (val(x) != null ? ` (${fmt(x)})` : '');
  if (m.ForLayerSet) return material(val(m.ForLayerSet), depth + 1);
  if (m.ForProfileSet) return material(val(m.ForProfileSet), depth + 1);
  if (m.MaterialLayers) return refs(m.MaterialLayers).flatMap(r => { const l = line(r); return l ? material(val(l.Material), depth + 1).map(s => s + thick(l.LayerThickness)) : []; });
  const many = m.Materials || m.MaterialConstituents || m.MaterialProfiles;
  if (many) return refs(many).flatMap(r => material(r, depth + 1));
  if (m.Material) return material(val(m.Material), depth + 1);
  return [fmt(m.Name)].filter(Boolean);
}
// Nome do perfil da peça: no material (conjunto de perfis) ou no sólido extrudado que a desenha
function perfil(id, tid) {
  const m = line(relMat.get(id) || relMat.get(tid)); const deMat = x => { if (!x) return ''; const s = x.ForProfileSet ? line(val(x.ForProfileSet)) : x; for (const r of refs(s?.MaterialProfiles)) { const p = line(r), q = p && line(val(p.Profile)), n = q && fmt(q.ProfileName); if (n) return n; } return ''; }; let n = m ? deMat(m) : ''; if (n) return n;
  let sobra = 40; const anda = (r, k) => { if (!r || k > 7 || sobra-- < 0) return ''; const t = typeName(r).toUpperCase(); if (/PROFILEDEF$/.test(t)) return fmt(line(r)?.ProfileName) || ''; const c = /^IFC(EXTRUDEDAREASOLID|EXTRUDEDAREASOLIDTAPERED|REVOLVEDAREASOLID|SURFACECURVESWEPTAREASOLID|FIXEDREFERENCESWEPTAREASOLID)$/.test(t) ? ['SweptArea'] : /^IFCBOOLEAN/.test(t) ? ['FirstOperand'] : { IFCPRODUCTDEFINITIONSHAPE: ['Representations'], IFCSHAPEREPRESENTATION: ['Items'], IFCMAPPEDITEM: ['MappingSource'], IFCREPRESENTATIONMAP: ['MappedRepresentation'], IFCCSGSOLID: ['TreeRootExpression'], IFCSECTIONEDSOLIDHORIZONTAL: ['CrossSections'] }[t]; if (!c) return ''; const l = line(r); for (const x of refs(l?.[c[0]])) { const y = anda(x, k + 1); if (y) return y; } return ''; };
  try { return anda(val(line(id)?.Representation), 0); } catch { return ''; }
}
function props(id) {
  const l = line(id) || {}, out = [];
  const rows = [['Classe', typeName(id)]];
  for (const [k, n] of [['Name', 'Nome'], ['LongName', 'Nome longo'], ['Description', 'Descrição'], ['ObjectType', 'Tipo do objeto'], ['PredefinedType', 'Tipo predefinido'], ['Tag', 'Marca'], ['Elevation', 'Elevação'], ['OverallHeight', 'Altura total'], ['OverallWidth', 'Largura total'], ['GlobalId', 'GlobalId']])
    if (val(l[k]) != null && val(l[k]) !== '') rows.push([n, fmt(l[k])]);
  out.push({ sys: true, name: 'Identificação', rows });
  const tid = relType.get(id), pf = perfil(id, tid); if (pf) rows.push(['Perfil', pf]); const mats = material(relMat.get(id) || relMat.get(tid));
  if (mats.length) out.push({ sys: true, name: 'Materiais', rows: mats.map((m, i) => [`Material ${i + 1}`, m]) });
  for (const p of relProps.get(id) || []) { const s = pset(p); if (s) out.push(s); }
  if (tid) {
    const t = line(tid);
    if (t) {
      out.push({ sys: true, name: 'Tipo', rows: [['Nome', fmt(t.Name)], ['Classe', typeName(tid)]] });
      for (const p of refs(t.HasPropertySets)) { const s = pset(p); if (s) { s.ofType = true; out.push(s); } }
    }
  }
  return out;
}

/* ---------- leitura em vários núcleos ---------- */
// Cada ajudante abre o mesmo arquivo e desenha só a sua parte dos elementos
function helper(bytes, wasm) { const w = new Worker(self.location.href), b = bytes.slice(); w.ready = new Promise((ok, no) => { w.onerror = e => no(new Error(e.message || 'memory')); w.onmessage = ({ data: m }) => (m.t === 'ready' ? ok() : no(new Error(m.msg))); }); w.ready.catch(() => {}); w.postMessage({ t: 'help', bytes: b, wasm }, [b.buffer]); return w; }
async function shared(d, size, crew) {
  const all = productIds(); let origin = null, from = 0; const probe = f => api.StreamMeshes(mid, all.slice(from, from + 1), f);
  while (from < all.length && !origin) { probe(mesh => { for (let i = 0; i < mesh.geometries.size() && !origin; i++) { const pg = mesh.geometries.get(i), g = api.GetGeometry(mid, pg.geometryExpressID), v = api.GetVertexArray(g.GetVertexData(), g.GetVertexDataSize()), m = pg.flatTransformation; if (g.GetIndexDataSize() && v.length) origin = [m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], -(m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]), m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13]].map(Math.round); g.delete(); } }); if (!origin) from++; }
  if (!origin) { crew.forEach(w => w.terminate()); return geometry(); }
  // Blocos pequenos numa fila: quem termina pega o próximo; este processo também trabalha
  const rest = all.slice(from), B = Math.max(20, Math.ceil(rest.length / (crew.length + 1) / 6)), queue = []; for (let i = 0; i < rest.length; i += B) queue.push(rest.slice(i, i + B)); const withGeom = new Set(), total = queue.length; let tris = 0, done = 0;
  const count = (t, g) => { tris += t; for (const x of g) withGeom.add(x); post({ t: 'progress', p: ++done / total }); };
  await Promise.all(crew.map(async w => { let mine = null; try { await w.ready; while (queue.length) { mine = queue.shift(); const got = []; const r = await new Promise((ok, no) => { w.onerror = e => no(new Error(e.message || 'memory')); w.onmessage = ({ data: m }) => (m.t === 'chunk' ? got.push(m) : m.t === 'range' ? ok(m) : m.t === 'error' ? no(new Error(m.msg)) : 0); w.postMessage({ t: 'range', ids: mine, origin }); }); for (const c of got) post(c, [c.pos.buffer, c.nrm.buffer, c.col.buffer, c.idx.buffer, ...c.bvh.roots, ...(c.bvh.indirectBuffer ? [c.bvh.indirectBuffer.buffer] : [])]); count(r.tris, r.ids); mine = null; } } catch (e) { console.warn('IFC em partes:', e); if (mine) queue.push(mine); } w.terminate(); }));
  while (queue.length) { const g = geometry(queue.shift(), origin); count(g.tris, g.withGeom); }
  return { origin, tris, withGeom };
}
self.onmessage = async ({ data: d }) => {
  try {
    if (d.t === 'help') { api.SetWasmPath(d.wasm, true); await api.Init(undefined, true); mid = api.OpenModel(d.bytes, { COORDINATE_TO_ORIGIN: false }); d.bytes = null; post({ t: 'ready' }); return; }
    if (d.t === 'range') { const real = quiet; quiet = true; const g = geometry(d.ids, d.origin); quiet = real; post({ t: 'range', tris: g.tris, ids: [...g.withGeom] }); return; }
    if (d.t === 'load') { setEco(d.eco);
      api.SetWasmPath(d.wasm, true);
      await api.Init(undefined, true);
      const size = d.bytes.length, H = size > 6e6 ? Math.min((d.cores || 1) - 1, 5) : 0, copies = Array.from({ length: H }, () => helper(d.bytes, d.wasm)); // cada ajudante abre o arquivo ao mesmo tempo
      mid = api.OpenModel(d.bytes, { COORDINATE_TO_ORIGIN: false });
      if (mid < 0) throw new Error('o conteúdo não é de um arquivo {0} válido.\u0001IFC');
      d.bytes = null;
      const big = d.bytes === null && (d.cores || 1) > 1 && size > 6e6, g = big ? await shared(d, size, copies) : geometry();
      post({ t: 'progress', p: 1, stage: 'dados' });
      post({ t: 'done', origin: g.origin, tris: g.tris, count: g.withGeom.size, ...metadata(g.withGeom) });
    } else if (d.t === 'props') { LOC = d.loc || LOC; YN = d.yn || YN; post({ t: 'props', req: d.req, data: props(d.id) }); }
    else if (d.t === 'find') { LOC = d.loc; YN = d.yn; post({ t: 'props', req: d.req, data: Object.fromEntries(d.ids.map(i => [i, acharEm(d.q, props(i))]).filter(x => x[1].length)) }); }
    else if (d.t === 'table') { LOC = d.loc; YN = d.yn; post({ t: 'props', req: d.req, data: Object.fromEntries(d.ids.map(i => [i, props(i)])) }); }
  } catch (e) {
    post({ t: 'error', req: d.req, msg: String((e && e.message) || e) });
  }
};
