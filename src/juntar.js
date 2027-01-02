// Junta vários IFCs em um só, trabalhando no texto STEP: nada é redesenhado e a geometria original é mantida.
import SCH from './esquemas.json';

const enc = s => { const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
const dec = new TextDecoder('latin1');
const family = s => (/^IFC2X/i.test(s) ? 'IFC2X3' : /^IFC4X/i.test(s) ? 'IFC4X3' : /^IFC4/i.test(s) ? 'IFC4' : null);
const cache = {};
function attrs(fam, type) {
  const k = fam + type; if (k in cache) return cache[k];
  const l = SCH[fam].e[type];
  return (cache[k] = l ? l.map(x => { const [n, kind = ''] = x.split(':'); return { n: n.replace('?', ''), opt: n.endsWith('?'), kind }; }) : null);
}

/* ---------- leitura ---------- */
export function parse(bytes) {
  const head = dec.decode(bytes.subarray(0, Math.min(bytes.length, 65536)));
  const schema = (/FILE_SCHEMA\s*\(\s*\(\s*'([^']+)'/i.exec(head) || [])[1] || '';
  const n = bytes.length, ids = [], types = [], from = [], to = [];
  let i = head.search(/\bDATA\s*(\([^;]*\))?\s*;/); if (i < 0) throw new Error('o arquivo não tem a seção DATA.');
  const names = new Map();
  while (i < n && bytes[i] !== 59) i++; i++;
  for (;;) {
    while (i < n && bytes[i] !== 35 && bytes[i] !== 69 && bytes[i] !== 47) i++;
    if (i >= n || bytes[i] === 69) break; // ENDSEC
    if (bytes[i] === 47) { if (bytes[i + 1] === 42) { i += 2; while (i < n && !(bytes[i] === 42 && bytes[i + 1] === 47)) i++; i += 2; } else i++; continue; }
    let id = 0; i++; while (bytes[i] >= 48 && bytes[i] <= 57) id = id * 10 + bytes[i++] - 48;
    while (bytes[i] !== 61 && i < n) i++; i++;
    while (bytes[i] <= 32) i++;
    const a = i; while (i < n && bytes[i] !== 40 && bytes[i] > 32) i++;
    let t = dec.decode(bytes.subarray(a, i)).toUpperCase(); t = names.get(t) || (names.set(t, t), t);
    while (i < n && bytes[i] !== 40) i++;
    const s = ++i; let d = 1;
    for (; i < n; i++) {
      const c = bytes[i];
      if (c === 39) { i++; while (i < n && bytes[i] !== 39) i++; } // aspas duplicadas abrem outra string em seguida
      else if (c === 40) d++; else if (c === 41 && --d === 0) break;
    }
    ids.push(id); types.push(t); from.push(s); to.push(i);
    while (i < n && bytes[i] !== 59) i++; i++;
  }
  const at = new Map(ids.map((x, k) => [x, k]));
  const f = { bytes, schema, fam: family(schema), ids, types, at, max: ids.reduce((a, b) => Math.max(a, b), 0) };
  f.raw = k => dec.decode(bytes.subarray(from[k], to[k]));
  f.get = id => { const k = at.get(id); return k === undefined ? null : { id, t: types[k], a: split(f.raw(k)) }; };
  f.all = t => ids.filter((_, k) => types[k] === t);
  return f;
}
export function split(s) {
  const out = []; let d = 0, st = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "'") { i = s.indexOf("'", i + 1); if (i < 0) break; } else if (c === '(') d++; else if (c === ')') d--; else if (c === ',' && !d) { out.push(s.slice(st, i).trim()); st = i + 1; }
  }
  out.push(s.slice(st).trim()); return out;
}
// Aplica fn só fora dos textos entre aspas
const outside = (s, fn) => (s.includes("'") ? s.split(/('(?:[^']|'')*')/).map((p, i) => (i & 1 ? p : fn(p))).join('') : fn(s));
const REF = /#(\d+)/g, refs = s => { const o = []; outside(s, p => { for (const m of p.matchAll(REF)) o.push(+m[1]); return p; }); return o; };
const num = x => { let s = String(Number(x.toPrecision(15))).toUpperCase(); if (!s.includes('.')) s = s.includes('E') ? s.replace('E', '.E') : s + '.'; return s; };
const scaleNums = (s, k) => s.replace(/[-+]?\d+\.?\d*(?:E[-+]?\d+)?/gi, x => num(Number(x) * k));

/* ---------- unidades ---------- */
const PREF = { EXA: 1e18, PETA: 1e15, TERA: 1e12, GIGA: 1e9, MEGA: 1e6, KILO: 1e3, HECTO: 100, DECA: 10, DECI: .1, CENTI: .01, MILLI: .001, MICRO: 1e-6, NANO: 1e-9 };
const DIM = { LENGTHUNIT: 1, AREAUNIT: 2, VOLUMEUNIT: 3 };
// Modelo escalado: os números do arquivo passam a valer numa unidade maior ou menor
const resize = (U, s) => { if (s === 1) return U; const n = new Map(U); for (const [t, d] of Object.entries(DIM)) n.set(t, { id: null, text: '', ...U.get(t), v: (U.get(t)?.v ?? 1) * s ** d }); return n; };
function units(f) {
  const u = new Map(), p = f.get(f.all('IFCPROJECT')[0]);
  const ua = p && f.get(refs(p.a[8] || '')[0]); if (!ua) return u;
  const text = id => { const e = f.get(id); return e ? `${e.t}(${outside(e.a.join(','), s => s.replace(REF, (_, r) => text(+r)))})` : ''; };
  const value = (id, type) => {
    const e = f.get(id); if (!e) return 1;
    if (e.t === 'IFCSIUNIT') return (PREF[e.a[2].replace(/\./g, '').toUpperCase()] || 1) ** (DIM[type] || 1);
    if (e.t.startsWith('IFCCONVERSIONBASEDUNIT')) { const m = f.get(refs(e.a[3])[0]); return m ? parseFloat(m.a[0].replace(/^[^(]*\(/, '')) * value(refs(m.a[1])[0], type) : 1; }
    return 1;
  };
  for (const r of refs(ua.a[0])) {
    const e = f.get(r); if (!e) continue;
    const type = (e.a.find(x => /^\.\w+UNIT\.$/i.test(x)) || '').replace(/\./g, '').toUpperCase();
    if (type) u.set(type, { id: r, text: text(r), v: value(r, type) });
  }
  return u;
}
const MEAS = { NORMALISEDRATIO: null, RATIO: null, POSITIVERATIO: null, POSITIVELENGTH: 'LENGTHUNIT', NONNEGATIVELENGTH: 'LENGTHUNIT', POSITIVEPLANEANGLE: 'PLANEANGLEUNIT', COUNT: null, NUMERIC: null, PARAMETER: null, DESCRIPTIVE: null };
const measUnit = s => { const m = /IFC(\w+?)MEASURE\s*\(/i.exec(s); if (!m) return null; const k = m[1].toUpperCase(); return k in MEAS ? MEAS[k] : k + 'UNIT'; };
const QTY = { IFCQUANTITYLENGTH: 'LENGTHUNIT', IFCQUANTITYAREA: 'AREAUNIT', IFCQUANTITYVOLUME: 'VOLUMEUNIT', IFCQUANTITYWEIGHT: 'MASSUNIT', IFCQUANTITYTIME: 'TIMEUNIT' };
const PROP = { IFCPROPERTYSINGLEVALUE: [2, 3], IFCPROPERTYBOUNDEDVALUE: [2, 4], IFCPROPERTYLISTVALUE: [2, 3] };

/* ---------- IFC2X3 para IFC4 ---------- */
const RENAME = {
  IFCSPACE: { PredefinedType: 'InteriorOrExteriorSpace' }, IFCSTAIR: { PredefinedType: 'ShapeType' }, IFCROOF: { PredefinedType: 'ShapeType' }, IFCRAMP: { PredefinedType: 'ShapeType' },
  IFCBUILDINGELEMENTPROXY: { PredefinedType: 'CompositionType' }, IFCSTAIRFLIGHT: { NumberOfRisers: 'NumberOfRiser' }, IFCPERSON: { Identification: 'Id' }, IFCORGANIZATION: { Identification: 'Id' },
  IFCCLASSIFICATIONREFERENCE: { Identification: 'ItemReference', ReferencedSource: 'ReferencedSource' }, IFCDOCUMENTREFERENCE: { Identification: 'ItemReference' }, IFCDOCUMENTINFORMATION: { Identification: 'DocumentId' }, IFCLIBRARYREFERENCE: { Identification: 'ItemReference' },
};
function upgrade(e, rep) {
  const src = attrs('IFC2X3', e.t); if (!src) return null;
  let t = e.t;
  if (!attrs('IFC4', t)) {
    // Classe que não existe mais no IFC4: elementos viram "elemento genérico", o resto sai
    if (src.some(x => x.n === 'ObjectPlacement')) t = 'IFCBUILDINGELEMENTPROXY'; else if (src.some(x => x.n === 'RepresentationMaps')) t = 'IFCBUILDINGELEMENTPROXYTYPE'; else return null;
    rep.generic++;
  }
  const ren = RENAME[t] || {}, by = new Map(src.map((x, i) => [x.n, i]));
  const a = attrs('IFC4', t).map(x => {
    let i = by.get(x.n); if (i === undefined && ren[x.n]) i = by.get(ren[x.n]);
    let v = i === undefined ? '$' : e.a[i] ?? '$';
    if (x.kind[0] === 'E') {
      const en = SCH.IFC4.n[x.kind.slice(1)] || [], c = /^\.(\w+)\.$/.exec(v);
      if (c ? !en.includes(c[1].toUpperCase()) : v !== '*' && (v !== '$' || !x.opt)) v = en.includes('NOTDEFINED') ? '.NOTDEFINED.' : '$';
    }
    return v;
  });
  if (t.startsWith('IFCREL') && attrs('IFC4', t).some((x, i) => a[i] === '$' && !x.opt && x.n !== 'GlobalId')) return null;
  return { id: e.id, t, a };
}

/* ---------- limpeza ---------- */
// Remove elementos e tudo o que só existia por causa deles: geometria, estilos, propriedades, aberturas e tipos sem uso
const WEAK = new Set(['IFCSTYLEDITEM', 'IFCSHAPEASPECT', 'IFCPRESENTATIONLAYERASSIGNMENT', 'IFCPRESENTATIONLAYERWITHSTYLE']);
const KEEPSET = /^IFC(PROPERTYSET|ELEMENTQUANTITY|DOORLININGPROPERTIES|DOORPANELPROPERTIES|WINDOWLININGPROPERTIES|WINDOWPANELPROPERTIES)$/;
export function prune(f, del) {
  const n = f.ids.length, R = f.ids.map((_, k) => refs(f.raw(k)).map(r => f.at.get(r)).filter(x => x !== undefined)), cnt = new Int32Array(n), from = new Int32Array(n + 1);
  // nesses tipos só a primeira parte (o item apontado) é fraca; os estilos contam normalmente
  const weak = (k, r) => WEAK.has(f.types[k]) && !/STYLE/.test(f.types[r].replace('IFCSTYLEDITEM', 'STYLE'));
  R.forEach((l, k) => l.forEach(r => { from[r + 1]++; if (!weak(k, r)) cnt[r]++; }));
  for (let i = 0; i < n; i++) from[i + 1] += from[i];
  const by = new Int32Array(from[n]), at = from.slice(); R.forEach((l, k) => l.forEach(r => { by[at[r]++] = k; }));
  const gone = new Set(), patched = new Map(), stack = [], push = k => { if (k !== undefined && !gone.has(f.ids[k])) { gone.add(f.ids[k]); stack.push(k); } };
  for (const id of del) {
    const k = f.at.get(id); if (k === undefined || !/^IFC(PROJECT|SITE|BUILDING|BUILDINGSTOREY|FACILITY\w*|BRIDGE\w*|ROAD\w*|RAILWAY\w*)$/.test(f.types[k])) { push(k); continue; }
    // Terreno, prédio e pavimento contêm os outros elementos: sai só a forma
    const j = (attrs(f.fam, f.types[k]) || []).findIndex(d => d.n === 'Representation'), a = split(f.raw(k)), s = j < 0 ? undefined : f.at.get(refs(a[j] || '')[0]); if (s === undefined) continue;
    a[j] = '$'; patched.set(id, a); if (--cnt[s] === 0) push(s);
  }
  while (stack.length) {
    const x = stack.pop(), xid = f.ids[x];
    for (const r of R[x]) if (!weak(x, r) && --cnt[r] === 0) { const d = attrs(f.fam, f.types[r]); if (!d || !d[0] || d[0].n !== 'GlobalId' || KEEPSET.test(f.types[r])) push(r); }
    for (let i = from[x]; i < from[x + 1]; i++) {
      const y = by[i], id = f.ids[y], t = f.types[y]; if (gone.has(id)) continue;
      const def = attrs(f.fam, t), a = patched.get(id) || split(f.raw(y)); let kill = t === 'IFCSTYLEDITEM' || t === 'IFCSHAPEASPECT';
      for (let j = 0; j < a.length && !kill; j++) {
        if (!a[j].includes('#') || !refs(a[j]).includes(xid)) continue;
        if (a[j][0] === '(') { const l = split(a[j].slice(1, -1)).filter(v => !refs(v).includes(xid)); if (l.length) { a[j] = `(${l.join(',')})`; continue; } }
        a[j] = '$'; if (!def || !def[j] || !def[j].opt) kill = true;
      }
      if (!kill) { patched.set(id, a); continue; }
      push(y);
      if (t === 'IFCRELDEFINESBYTYPE') push(f.at.get(refs(split(f.raw(y))[5])[0]));
      if (t === 'IFCRELVOIDSELEMENT') push(f.at.get(refs(split(f.raw(y))[5])[0]));
    }
  }
  return { gone, patched };
}

/* ---------- GlobalId ---------- */
const G64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
export function newGuid() { const r = crypto.getRandomValues(new Uint8Array(22)); let s = G64[r[0] & 3]; for (let i = 1; i < 22; i++) s += G64[r[i] & 63]; return s; }

const SKIPUNIT = /^IFC(QUANTITY|PROPERTY|PHYSICAL|MEASUREWITHUNIT|CONVERSIONBASED|DERIVED|SIUNIT|MAPCONVERSION|PROJECTEDCRS)/;
const DROPGEO = new Set(['IFCMAPCONVERSION', 'IFCMAPCONVERSIONSCALED', 'IFCRIGIDOPERATION', 'IFCPROJECTEDCRS', 'IFCGEOGRAPHICCRS']);

/**
 * list: [{ name, bytes, T: { ang, t:[x,y,z] em metros }, color|null }], o primeiro é a base (projeto, unidades, georreferência)
 */
export function merge(list, { fileName = 'juntos.ifc', date = new Date(), onProgress = () => {} } = {}) {
  const files = list.map(l => { const f = parse(l.bytes); f.name = l.name; if (!f.fam) throw new Error(['"{0}" usa um esquema IFC não reconhecido ({1}).', l.name, f.schema || '?'].join('\u0001')); return f; });
  const fams = new Set(files.map(f => f.fam));
  if (fams.has('IFC4X3') && fams.size > 1) throw new Error('não dá para juntar IFC4X3 com versões anteriores. Exporte todos na mesma versão.');
  const target = fams.size > 1 ? 'IFC4' : files[0].fam, schema = fams.size > 1 ? 'IFC4' : files[0].schema;
  const rep = { schema, guids: 0, generic: 0, dropped: 0, removed: 0, converted: [], units: [], entities: 0 };
  const guids = new Set(), chunks = []; let buf = [], size = 0;
  const flush = () => { if (buf.length) chunks.push(new Blob([enc(buf.join(''))])); buf = []; size = 0; }; // Blob: o navegador passa para o disco o que não cabe na memória
  const put = s => { buf.push(s); size += s.length; if (size > 4e6) flush(); };
  const out = (id, t, a) => { put(`#${id}=${t}(${a});\n`); rep.entities++; };
  const q = s => "'" + [...s].map(c => { const n = c.codePointAt(0); return c === "'" ? "''" : c === '\\' ? '\\\\' : n < 127 && n > 31 ? c : n < 65536 ? `\\X2\\${n.toString(16).toUpperCase().padStart(4, '0')}\\X0\\` : ''; }).join('') + "'";
  put(`ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('ViewDefinition [CoordinationView]'),'2;1');\nFILE_NAME(${q(fileName)},'${date.toISOString().slice(0, 19)}',(''),(''),'Prosperus View','Prosperus View','');\nFILE_SCHEMA(('${schema}'));\nENDSEC;\nDATA;\n`);

  const base = files[0], U0 = units(base), baseProj = base.all('IFCPROJECT')[0];
  if (!baseProj) throw new Error(['"{0}" não tem um IfcProject.', base.name].join('\u0001'));
  const ratio = (U, k, d = 1) => { const r = (U.get(k)?.v ?? d) / (U0.get(k)?.v ?? d); return Math.abs(r - 1) < 1e-6 ? 1 : r; };
  const total = files.reduce((s, f) => s + f.ids.length, 0); let done = 0, off = 0, ctxs = '', projLine = null;

  files.forEach((f, fi) => {
    const { T, color, tintas, scale = 1 } = list[fi], U = resize(fi ? units(f) : U0, scale), up = f.fam !== target;
    const k = { L: ratio(U, 'LENGTHUNIT'), A: ratio(U, 'AREAUNIT'), V: ratio(U, 'VOLUMEUNIT'), P: ratio(U, 'PLANEANGLEUNIT') };
    const scaled = k.L !== 1 || k.A !== 1 || k.V !== 1 || k.P !== 1;
    // Unidades que mudam de significado no arquivo final: a propriedade passa a apontar para a unidade de origem
    const expl = new Map(); if (fi) for (const [t, u] of U) if (u.id && U0.get(t)?.text !== u.text && (!(t in DIM || t === 'PLANEANGLEUNIT') || ratio(U, t) !== 1)) expl.set(t, u.id);
    if (fi && scaled && scale === 1) rep.units.push(f.name); if (up) rep.converted.push(f.name);
    const projects = new Set(f.all('IFCPROJECT')), o = off;
    const map = r => (fi && projects.has(r) ? baseProj : r + o);
    let next = f.max + 1;
    const cut = l => (l.remove && l.remove.length ? prune(f, l.remove) : null), P0 = cut(list[fi]); if (P0) rep.removed += list[fi].remove.length;
    const args = i => (P0 && P0.patched.get(f.ids[i])) || split(f.raw(i));

    // conversão 2X3 -> 4: descobre o que sai e propaga
    const conv = new Map(), gone = new Set();
    if (up) {
      for (let i = 0; i < f.ids.length; i++) { if (P0 && P0.gone.has(f.ids[i])) continue; const e = upgrade({ id: f.ids[i], t: f.types[i], a: args(i) }, rep); e ? conv.set(e.id, e) : gone.add(f.ids[i]); }
      for (let again = true; again;) {
        again = false;
        for (const e of conv.values()) {
          const def = attrs('IFC4', e.t); let kill = false;
          e.a = e.a.map((v, i) => {
            if (!v.includes('#') || !refs(v).some(r => gone.has(r))) return v;
            if (v[0] !== '(') { if (!def[i].opt) kill = true; return '$'; }
            const l = split(v.slice(1, -1)).filter(x => !refs(x).some(r => gone.has(r))); if (l.length) return `(${l.join(',')})`;
            if (!def[i].opt) kill = true; return '$';
          });
          if (kill && !projects.has(e.id)) { conv.delete(e.id); gone.add(e.id); again = true; }
        }
      }
      rep.dropped += gone.size;
    }
    const get = id => (up ? conv.get(id) || null : P0 && P0.gone.has(id) ? null : f.get(id));

    // cor única: reaponta os estilos existentes e cria os que faltam
    let style = 0; const extra = [], paint = new Map(), feitos = new Map(), copias = new Map(), forma = new Map();
    const estilo = color => {
      if (feitos.has(color)) return feitos.get(color);
      const [r, g, b] = [1, 3, 5].map(i => num(parseInt(color.slice(i, i + 2), 16) / 255)), c = next++, sh = next++, st = next++;
      out(c + o, 'IFCCOLOURRGB', `$,${r},${g},${b}`);
      out(sh + o, 'IFCSURFACESTYLERENDERING', `#${c + o},${target === 'IFC2X3' ? '$' : '0.'},$,$,$,$,$,$,.NOTDEFINED.`);
      out(st + o, 'IFCSURFACESTYLE', `${q('Cor ' + color)},.BOTH.,(#${sh + o})`);
      let x = st + o; if (target === 'IFC2X3') { const p = next++; out(p + o, 'IFCPRESENTATIONSTYLEASSIGNMENT', `(#${x})`); x = p + o; } feitos.set(color, x); style = x; return x;
    };
    const SEM = /^'(Axis|Box|FootPrint|Annotation|Plan)'$/i, folha = it => it && it.t !== 'IFCMAPPEDITEM' && it.t !== 'IFCGEOMETRICCURVESET';
    // cor por peça: a geometria usada por peças de cores diferentes (tipos repetidos) ganha uma cópia rasa para cada cor
    if (tintas && tintas.length) {
      const cor = new Map(tintas), usa = new Map(), itens = (rep, out2 = [], dep = 0) => { const e = get(rep); if (!e || dep > 20 || SEM.test(e.a[1])) return out2; for (const r2 of refs(e.a[3])) { const it = get(r2); if (!it) continue; if (it.t === 'IFCMAPPEDITEM') { const mp = get(refs(it.a[0])[0]); if (mp) itens(refs(mp.a[1])[0], out2, dep + 1); } else if (folha(it)) out2.push(r2); } return out2; };
      const donos = new Map(), reps = pds => { const e = get(pds); return e && /^IFCPRODUCT(DEFINITIONSHAPE|REPRESENTATION)$/.test(e.t) ? refs(e.a[2]) : []; };
      // quem usa cada forma: os elementos da lista e todos os outros que apontam para ela
      for (let i = 0; i < f.ids.length; i++) { const t = f.types[i]; if (!/^IFC/.test(t) || cor.has(f.ids[i])) continue; const def = attrs(target, t) || attrs(f.fam, t); if (!def || def[6]?.n !== 'Representation') continue; const e = get(f.ids[i]), p = e && refs(e.a[6] || '')[0]; if (p) donos.set(f.ids[i], p); }
      for (const [id] of cor) { const e = get(id), p = e && refs(e.a[6] || '')[0]; if (p) donos.set(id, p); }
      for (const [id, p] of donos) { const h = cor.get(id) || color || null; for (const rp of reps(p)) for (const it of itens(rp)) { const s = usa.get(it); s ? s.add(h) : usa.set(it, new Set([h])); } }
      const fica = new Map(); for (const [it, s] of usa) { const h = s.has(null) ? null : color && s.has(color) ? color : [...s][0]; fica.set(it, h); if (h) paint.set(it, estilo(h)); }
      const novo = (id, h, sub) => { const n = next++; copias.has(id) || copias.set(id, []); copias.get(id).push([n, sub]); return n; }, memo = new Map();
      const troca = (id, h, tipo) => {
        const k = id + h; if (memo.has(k)) return memo.get(k); memo.set(k, null); const e = get(id); let n = null; if (!e) return null;
        const filhos = tipo === 'pds' ? refs(e.a[2]) : tipo === 'rep' ? (SEM.test(e.a[1]) ? [] : refs(e.a[3])) : tipo === 'item' && e.t === 'IFCMAPPEDITEM' ? refs(e.a[0]).slice(0, 1) : tipo === 'mapa' ? refs(e.a[1]).slice(0, 1) : [], prox = { pds: 'rep', rep: 'item', item: 'mapa', mapa: 'rep' }[tipo];
        if (tipo === 'item' && folha(e)) { if (fica.has(id) && fica.get(id) !== h) { n = novo(id, h, null); later0.push(n, estilo(h)); } }
        else { const sub = new Map(); for (const r2 of filhos) { const x = troca(r2, h, prox); if (x) sub.set(r2, x); } if (sub.size) n = novo(id, h, sub); }
        memo.set(k, n); return n;
      }, later0 = [];
      for (const [id, p] of donos) { const h = cor.get(id) || color; if (!h) continue; const n = troca(p, h, 'pds'); if (n) forma.set(id, n); }
      for (let i = 0; i < later0.length; i += 2) extra.push([later0[i], later0[i + 1]]);
    } else if (color) {
      estilo(color);
      for (const id of f.all('IFCSHAPEREPRESENTATION')) { const e = get(id); if (e && !SEM.test(e.a[1])) for (const r2 of refs(e.a[3])) if (folha(get(r2))) paint.set(r2, style); }
    }
    // posição: cada placement raiz ganha eixos novos, já girados e movidos (em metros, na unidade da base)
    const R = T.R, move = R.some((x, i) => Math.abs(x - (i % 4 ? 0 : 1)) > 1e-12) || T.t.some(x => Math.abs(x) > 1e-9), m0 = U0.get('LENGTHUNIT')?.v ?? 1;
    const vec = (ref, d) => { const e = refs(ref || '')[0] && get(refs(ref)[0]); if (!e) return d; const v = e.a[0].replace(/[()]/g, '').split(',').map(Number); while (v.length < 3) v.push(0); return v; };
    const turn = v => [0, 3, 6].map(i => R[i] * v[0] + R[i + 1] * v[1] + R[i + 2] * v[2]), txt = v => `(${v.map(num).join(',')})`;
    const axes = rel => {
      const e = get(refs(rel)[0]); if (!e || !/^IFCAXIS2PLACEMENT[23]D$/.test(e.t)) return null;
      const d3 = e.t.endsWith('3D'), ks = k.L, loc = turn(vec(e.a[0], [0, 0, 0]).map(x => x * ks)).map((x, i) => x + T.t[i] / m0), z = turn(d3 ? vec(e.a[1], [0, 0, 1]) : [0, 0, 1]), x = turn(vec(e.a[d3 ? 2 : 1], [1, 0, 0]));
      const a = [next++, next++, next++, next++].map(n => n + o);
      out(a[0], 'IFCCARTESIANPOINT', txt(loc)); out(a[1], 'IFCDIRECTION', txt(z)); out(a[2], 'IFCDIRECTION', txt(x)); out(a[3], 'IFCAXIS2PLACEMENT3D', `#${a[0]},#${a[1]},#${a[2]}`);
      return a[3];
    };
    // Peças movidas uma a uma: cada uma ganha uma posição própria e absoluta; as aberturas (furos) vão junto com ela
    const placed = new Map();
    if (list[fi].move && list[fi].move.length) {
      const mu = U.get('LENGTHUNIT')?.v ?? 1, O = list[fi].origin, cache = new Map(), mul = (A, B) => { const C = new Array(16).fill(0); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let q = 0; q < 4; q++) C[r * 4 + c] += A[r * 4 + q] * B[q * 4 + c]; return C; }, I16 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
      const unitV = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const local = id => { const e = id && f.get(id); if (!e || !/^IFCAXIS2PLACEMENT[23]D$/.test(e.t)) return I16; const d3 = e.t.endsWith('3D'), rv = (ref, d) => { const h = refs(ref || '')[0] && f.get(refs(ref)[0]); if (!h) return d; const v = h.a[0].replace(/[()]/g, '').split(',').map(Number); while (v.length < 3) v.push(0); return v; }, p = rv(e.a[0], [0, 0, 0]), z = unitV(d3 ? rv(e.a[1], [0, 0, 1]) : [0, 0, 1]); let x = rv(e.a[d3 ? 2 : 1], [1, 0, 0]); const d = x[0] * z[0] + x[1] * z[1] + x[2] * z[2]; x = unitV(x.map((k, i) => k - d * z[i])); const y = cross(z, x); return [x[0], y[0], z[0], p[0], x[1], y[1], z[1], p[1], x[2], y[2], z[2], p[2], 0, 0, 0, 1]; };
      const world = (id, dep = 0) => { if (!id) return I16; if (cache.has(id)) return cache.get(id); const e = f.get(id); if (!e || e.t !== 'IFCLOCALPLACEMENT' || dep > 60) return null; const up0 = world(refs(e.a[0])[0], dep + 1), W = up0 && mul(up0, local(refs(e.a[1])[0])); cache.set(id, W); return W; };
      const holes = new Map(); for (const id of f.all('IFCRELVOIDSELEMENT')) { const e = f.get(id), h = refs(e.a[4])[0]; holes.has(h) ? holes.get(h).push(refs(e.a[5])[0]) : holes.set(h, [refs(e.a[5])[0]]); }
      for (const [id, el] of list[fi].move) {
        const D = [0, 1, 2].flatMap(r => [el[r], el[4 + r], el[8 + r], (el[12 + r] + O[r] - el[r] * O[0] - el[4 + r] * O[1] - el[8 + r] * O[2]) / mu]).concat([0, 0, 0, 1]);
        for (const p of [id, ...(holes.get(id) || [])]) {
          const e = get(p); if (!e) continue; const W = world(refs(f.get(p).a[5] || '')[0]); if (!W) { rep.unmoved = (rep.unmoved || 0) + 1; continue; } const N = mul(D, W), loc = turn([N[3], N[7], N[11]].map(x => x * mu / m0)).map((x, i) => x + T.t[i] / m0), z = turn([N[2], N[6], N[10]]), x = turn([N[0], N[4], N[8]]), a = Array.from({ length: 5 }, () => next++ + o);
          out(a[0], 'IFCCARTESIANPOINT', txt(loc)); out(a[1], 'IFCDIRECTION', txt(z)); out(a[2], 'IFCDIRECTION', txt(x)); out(a[3], 'IFCAXIS2PLACEMENT3D', `#${a[0]},#${a[1]},#${a[2]}`); out(a[4], 'IFCLOCALPLACEMENT', `$,#${a[3]}`); placed.set(p, a[4]);
        }
      }
    }
    // Propriedades editadas: conjuntos são compartilhados entre elementos, então cada peça editada recebe uma cópia própria
    const attrEd = new Map(), relEd = new Map(), later = [];
    if (list[fi].edits && list[fi].edits.length) {
      const say = s => { try { return s === '$' ? null : s.slice(1, -1).replace(/''/g, "'").replace(/\\X2\\([0-9A-F]+)\\X0\\/gi, (_, h) => h.match(/.{4}/g).map(x => String.fromCharCode(parseInt(x, 16))).join('')).replace(/\\X\\([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\S\\(.)/g, (_, c) => String.fromCharCode(c.charCodeAt(0) + 128)).replace(/\\\\/g, '\\'); } catch { return s; } };
      const typed = (val, old) => { const m = /^(IFC\w+)\s*\((.*)\)$/is.exec(old || ''), t = m && m[1].toUpperCase(), n = Number(val.trim().replace(/^(-?\d+),(\d+)$/, '$1.$2')), yes = /^(sim|sì|si|sí|yes|ja|oui|true|verdadeiro)$/i.test(val.trim()), no = /^(não|nao|no|nein|non|false|falso)$/i.test(val.trim());
        if (t && /^IFC(BOOLEAN|LOGICAL)$/.test(t) && (yes || no)) return `${t}(${yes ? '.T.' : '.F.'})`; if (t && /^[-+.\dE]+$/i.test(m[2]) && val.trim() && Number.isFinite(n)) return `${t}(${/^IFC(INTEGER|COUNTMEASURE)$/.test(t) && Number.isInteger(n) ? n : num(n)})`; if (t && m[2][0] === "'") return `${t}(${q(val)})`; return `IFCLABEL(${q(val)})`; };
      const rels = new Map(); for (const id of f.all('IFCRELDEFINESBYPROPERTIES')) { const e = get(id); if (e) for (const x of refs(e.a[4])) rels.has(x) ? rels.get(x).push(id) : rels.set(x, [id]); }
      const at = { Nome: 2, 'Descrição': 3, 'Tipo do objeto': 4, Marca: 7 }, ref = r => '#\u0001' + (r + o), oh0 = f.all('IFCOWNERHISTORY')[0];
      for (const [id, ed] of list[fi].edits) {
        const e0 = get(id); if (!e0) continue; const by = new Map(), oh = refs(e0.a[1])[0] ?? oh0, H = oh ? '#' + (oh + o) : '$';
        for (const [k, val] of ed) { const [g, n] = k.split('\u0001'); if (g === '§') { if (at[n] !== undefined && at[n] < e0.a.length) { if (!attrEd.has(id)) attrEd.set(id, []); attrEd.get(id).push([at[n], val === '' ? '$' : q(val)]); } } else by.has(g) ? by.get(g).push([n, val]) : by.set(g, [[n, val]]); }
        for (const [g, rows] of by) {
          let src = null; for (const r of rels.get(id) || []) { const ps = refs(get(r).a[5])[0], p = ps && get(ps); if (p && p.t === 'IFCPROPERTYSET' && say(p.a[2]) === g) { src = [r, p]; break; } }
          const keep = src ? refs(src[1].a[4]) : [], left = new Map(rows), ids = [], mk = (n, val, old) => { const x = next++; later.push([x + o, 'IFCPROPERTYSINGLEVALUE', `${q(n)},$,${typed(val, old && old.a[2])},${old && refs(old.a[3] || '')[0] ? '#' + (refs(old.a[3])[0] + o) : '$'}`]); ids.push(x + o); };
          for (const x of keep) { const p = get(x), n = p && say(p.a[0]); if (p && left.has(n)) { mk(n, left.get(n), p.t === 'IFCPROPERTYSINGLEVALUE' ? p : null); left.delete(n); } else if (p) ids.push(x + o); } for (const [n, val] of left) mk(n, val, null);
          const ps = next++, rl = next++; later.push([ps + o, 'IFCPROPERTYSET', `'${newGuid()}',${H},${q(g)},$,(${ids.map(x => '#' + x)})`], [rl + o, 'IFCRELDEFINESBYPROPERTIES', `'${newGuid()}',${H},$,$,(#${id + o}),#${ps + o}`]);
          if (src) { if (!relEd.has(src[0])) relEd.set(src[0], new Set()); relEd.get(src[0]).add(id); }
        }
      }
    }
    const conic = id => { const e = get(id); return !!e && (e.t === 'IFCCIRCLE' || e.t === 'IFCELLIPSE'); };

    for (let i = 0; i < f.ids.length; i++) {
      if (!(done++ & 16383)) onProgress(done / total);
      const id = f.ids[i]; let t = f.types[i], e = null;
      if (up) { e = conv.get(id); if (!e) continue; t = e.t; }
      if (P0 && P0.gone.has(id)) continue;
      if (fi && DROPGEO.has(t)) continue;
      const open = () => e || (e = { t, a: args(i) });
      if (P0 && P0.patched.has(id)) open();
      if (t === 'IFCPROJECT') { open(); if (fi) ctxs += refs(e.a[7]).map(r => ',#' + (r + o)).join(''); else projLine = e; if (fi || id === baseProj) continue; }
      const def = attrs(target, t);
      if (def && def[0] && def[0].n === 'GlobalId') {
        open(); const g = e.a[0];
        if (guids.has(g)) { let n; do n = `'${newGuid()}'`; while (guids.has(n)); e.a[0] = n; guids.add(n); rep.guids++; } else guids.add(g);
      }
      if (attrEd.has(id)) { open(); for (const [j, x] of attrEd.get(id)) e.a[j] = x; }
      if (relEd.has(id)) { open(); const l = refs(e.a[4]).filter(x => !relEd.get(id).has(x)); if (!l.length) continue; e.a[4] = `(${l.map(x => '#' + x)})`; }
      if (placed.has(id)) { open(); e.a[5] = `#\u0001${placed.get(id)}`; }
      if (move && t === 'IFCLOCALPLACEMENT') { open(); if (e.a[0] === '$') { const n = axes(e.a[1]); if (n) e.a[1] = `#\u0001${n}`; } }
      if (paint.size && t === 'IFCSTYLEDITEM') { open(); const it = refs(e.a[0])[0]; if (paint.has(it)) { e.a[1] = `(#\u0001${paint.get(it)})`; paint.delete(it); } }
      if (forma.has(id)) { open(); e.a[6] = `#\u0001${forma.get(id) + o}`; }
      if (expl.size) {
        const Q = QTY[t], P = PROP[t];
        if (Q && expl.has(Q)) { open(); if (e.a[2] === '$') e.a[2] = '#' + expl.get(Q); }
        if (P) { open(); const mu = measUnit(e.a.slice(2, P[1]).join(',')); if (mu && expl.has(mu) && e.a[P[1]] === '$') e.a[P[1]] = '#' + expl.get(mu); }
      }
      if (scaled && !SKIPUNIT.test(t) && !DROPGEO.has(t)) {
        if (def) for (let j = 0; j < def.length; j++) { const kd = def[j].kind; if (kd in k && k[kd] !== 1) { open(); if (e.a[j]) e.a[j] = scaleNums(e.a[j], k[kd]); } }
        const inline = /IFC(POSITIVE|NONNEGATIVE)?(LENGTH|PLANEANGLE|AREA|VOLUME)MEASURE\s*\(([^)]*)\)/gi, raw = e ? null : f.raw(i);
        if (e ? e.a.some(v => /MEASURE\s*\(/i.test(v)) : /MEASURE\s*\(/i.test(raw)) { open(); e.a = e.a.map(v => outside(v, s => s.replace(inline, (m, _p, w, n) => m.replace(n, scaleNums(n, k[w[0].toUpperCase()]))))); }
        if (t === 'IFCTRIMMEDCURVE' && k.P !== 1) { open(); if (conic(refs(e.a[0])[0])) for (const j of [1, 2]) e.a[j] = e.a[j].replace(/(IFCPARAMETERVALUE\s*\()([^)]*)\)/gi, (_, h, n) => `${h}${scaleNums(n, k.P)})`); }
        if (t === 'IFCGEOMETRICREPRESENTATIONCONTEXT' && k.L !== 1) { open(); if (/^[-+.\dE]+$/i.test(e.a[3])) e.a[3] = scaleNums(e.a[3], k.L); }
      }
      let a = e ? e.a.join(',') : f.raw(i);
      const cru = a; if (fi || move || style || placed.size) a = outside(a, s => s.replace(/#(\u0001?)(\d+)/g, (_, abs, r) => '#' + (abs ? r : map(+r))));
      out(id + o, t, a);
      for (const [n, sub] of copias.get(id) || []) out(n + o, t, outside(cru, s => s.replace(/#(\u0001?)(\d+)/g, (_, abs, r) => '#' + (abs ? r : sub?.has(+r) ? sub.get(+r) + o : map(+r)))));
    }
    for (const l of later) out(...l);
    for (const [it, x] of [...paint, ...extra]) out(next++ + o, 'IFCSTYLEDITEM', `#${it + o},(#${x}),$`);
    off += next;
  });
  projLine.a[7] = projLine.a[7][0] === '(' ? projLine.a[7].slice(0, -1) + ctxs + ')' : ctxs ? `(${ctxs.slice(1)})` : projLine.a[7];
  out(baseProj, 'IFCPROJECT', projLine.a.join(','));
  put('ENDSEC;\nEND-ISO-10303-21;\n'); flush(); onProgress(1);
  return { chunks, rep };
}

/** Transforma peças de um STEP (malhas em metros) em um IFC simples, para entrar na junção. */
