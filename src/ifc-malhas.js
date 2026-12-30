// Grava malhas (STEP, DWG, Navisworks) em IFC, aos poucos: peças repetidas e propriedades iguais ficam uma vez só
import { newGuid } from './juntar.js';
import { group, bodiesOf, need, Repeats } from './pecas.js';
const enc = s => { const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
const num = x => { let s = String(Number(x.toPrecision(12))).toUpperCase(); if (s === '-0') s = '0'; if (!s.includes('.')) s = s.includes('E') ? s.replace('E', '.E') : s + '.'; return s; };
const q = s => "'" + [...String(s)].map(c => { const n = c.codePointAt(0); return c === "'" ? "''" : c === '\\' ? '\\\\' : n < 127 && n > 31 ? c : n < 65536 ? `\\X2\\${n.toString(16).toUpperCase().padStart(4, '0')}\\X0\\` : ''; }).join('') + "'";
const n5 = mm => num(Math.round(mm * 100) / 1e5); // metros com 0,01 mm
/** models: [{ name, chunks, origin, T, color, names, skip }]; setsOf(modelo, ids) devolve { id: [{ name, rows }] }; emit recebe os pedaços do arquivo */
export async function writeIfcMeshes(models, { fam, fileName, emit, setsOf = async () => ({}), empty = false, onProgress = () => {} }) {
  const old = fam === 'IFC2X3'; let id = 0, buf = [], size = 0;
  const w = (t, a) => { const s = `#${++id}=${t}(${a});\n`; buf.push(s); size += s.length; return '#' + id; }, flush = async force => { if (buf.length && (force || size > 4e6)) { const b = enc(buf.join('')); buf = []; size = 0; await emit(b); } };
  const g = () => `'${newGuid()}'`, name0 = fileName.replace(/\.\w+$/, '');
  buf.push(`ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('ViewDefinition [CoordinationView]'),'2;1');\nFILE_NAME(${q(fileName)},'${new Date().toISOString().slice(0, 19)}',(''),(''),'Prosperus View','Prosperus View','');\nFILE_SCHEMA(('${{ IFC2X3: 'IFC2X3', IFC4: 'IFC4', IFC4X3: 'IFC4X3_ADD2' }[fam]}'));\nENDSEC;\nDATA;\n`);
  let oh = '$';
  if (old) { const pe = w('IFCPERSON', "$,'','',$,$,$,$,$"), or = w('IFCORGANIZATION', "$,'Prosperus View',$,$,$"), po = w('IFCPERSONANDORGANIZATION', `${pe},${or},$`), ap = w('IFCAPPLICATION', `${or},'1',${q('Prosperus View: ' + name0)},${q('Laguna3DView-' + name0)}`); oh = w('IFCOWNERHISTORY', `${po},${ap},$,.ADDED.,$,$,$,${Math.floor(Date.now() / 1000)}`); }
  const p0 = w('IFCCARTESIANPOINT', '(0.,0.,0.)'), ax = w('IFCAXIS2PLACEMENT3D', `${p0},$,$`), pl = w('IFCLOCALPLACEMENT', `$,${ax}`), dirs = new Map(), dir = v => { const s = `(${v.map(x => num(Math.round(x * 1e10) / 1e10))})`; let d = dirs.get(s); if (!d) { d = w('IFCDIRECTION', s); if (dirs.size < 2e5) dirs.set(s, d); } return d; };
  const ctx = w('IFCGEOMETRICREPRESENTATIONCONTEXT', `$,'Model',3,1.E-05,${ax},$`), us = [['LENGTHUNIT', 'METRE'], ['AREAUNIT', 'SQUARE_METRE'], ['VOLUMEUNIT', 'CUBIC_METRE'], ['PLANEANGLEUNIT', 'RADIAN']].map(([a, b]) => w('IFCSIUNIT', `*,.${a}.,$,.${b}.`)), ua = w('IFCUNITASSIGNMENT', `(${us})`);
  const pr = w('IFCPROJECT', `${g()},${oh},${q(name0)},$,$,$,$,(${ctx}),${ua}`), blds = [];
  const styles = new Map(), props = new Map(), psets = new Map(), rels = [], rep = { parts: 0, repeated: 0, converted: [], dropped: 0 };
  const style = c => { let s = styles.get(c); if (!s) { const k = w('IFCCOLOURRGB', '$,' + [1, 3, 5].map(i => num(Math.round(parseInt(c.slice(i, i + 2), 16) / 255 * 1e4) / 1e4))); s = w('IFCSURFACESTYLE', `$,.BOTH.,(${w('IFCSURFACESTYLERENDERING', `${k},${old ? '$' : '0.'},$,$,$,$,$,$,.NOTDEFINED.`)})`); if (old) s = w('IFCPRESENTATIONSTYLEASSIGNMENT', `(${s})`); styles.set(c, s); } return s; };
  // Malha -> item geométrico; c é a origem local, em mm
  const shape = (b, c) => {
    const seen = new Map(), pts = [], at = new Uint32Array(b.P.length / 3); for (let i = 0; i < at.length; i++) { const t = `(${n5(b.P[i * 3] - c[0])},${n5(b.P[i * 3 + 1] - c[1])},${n5(b.P[i * 3 + 2] - c[2])})`; let k = seen.get(t); if (k === undefined) { k = pts.length; pts.push(t); seen.set(t, k); } at[i] = k; }
    const tri = []; for (let i = 0; i < b.I.length; i += 3) { const x = at[b.I[i]], y = at[b.I[i + 1]], z = at[b.I[i + 2]]; if (x !== y && y !== z && x !== z) tri.push([x, y, z]); } if (!tri.length) return null; let item;
    if (old) { const v = pts.map(t => w('IFCCARTESIANPOINT', t)); item = w('IFCFACEBASEDSURFACEMODEL', `(${w('IFCCONNECTEDFACESET', `(${tri.map(t => w('IFCFACE', `(${w('IFCFACEOUTERBOUND', `${w('IFCPOLYLOOP', `(${t.map(k => v[k])})`)},.T.`)})`))})`)})`); }
    else item = w('IFCTRIANGULATEDFACESET', `${w('IFCCARTESIANPOINTLIST3D', `(${pts})` + (fam === 'IFC4X3' ? ',$' : ''))},$,$,(${tri.map(t => `(${t[0] + 1},${t[1] + 1},${t[2] + 1})`)}),$`);
    w('IFCSTYLEDITEM', `${item},(${style(b.col)}),$`); return item;
  };
  const kind = old ? 'SurfaceModel' : 'Tessellation', groups = models.map(group), R = await Repeats.scan(models, p => onProgress(.1 * p)), total = groups.reduce((s, by) => s + by.size, 0); let done = 0;
  for (let mi = 0; mi < models.length; mi++) {
    const m = models[mi], by = groups[mi], els = [], ids = [...by.keys()];
    for (let at = 0; at < ids.length; at += 400) {
      const part = ids.slice(at, at + 400), sets = await setsOf(m, part);
      for (const e of part) {
        const parts = by.get(e); await need(parts); const bodies = bodiesOf(m, parts), again = R.maybe(mi, e); let hit = again ? R.find(bodies) : null, rp, place = ax;
        if (again && !hit) { const items = bodies.map(b => shape(b, [0, 0, 0])).filter(Boolean); if (items.length) { const map = w('IFCREPRESENTATIONMAP', `${ax},${w('IFCSHAPEREPRESENTATION', `${ctx},'Body','${kind}',(${items})`)}`), k = R.add(bodies, { map }); hit = [k || { map }, [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]]; } else hit = undefined; } else if (hit) rep.repeated++;
        if (hit) { const D = hit[1], o = w('IFCCARTESIANPOINT', `(${D.slice(9).map(n5)})`); rp = w('IFCSHAPEREPRESENTATION', `${ctx},'Body','MappedRepresentation',(${w('IFCMAPPEDITEM', `${hit[0].map},${w('IFCCARTESIANTRANSFORMATIONOPERATOR3D', `${dir([D[0], D[3], D[6]])},${dir([D[1], D[4], D[7]])},${o},1.,${dir([D[2], D[5], D[8]])}`)}`)})`); }
        else if (hit === null) { const c = [0, 1, 2].map(j => Math.round(bodies[0].P[j])), items = bodies.map(b => shape(b, c)).filter(Boolean); if (items.length) { rp = w('IFCSHAPEREPRESENTATION', `${ctx},'Body','${kind}',(${items})`); place = w('IFCAXIS2PLACEMENT3D', `${w('IFCCARTESIANPOINT', `(${c.map(n5)})`)},$,$`); } }
        if (!rp) continue; rep.parts++;
        const el = w('IFCBUILDINGELEMENTPROXY', `${g()},${oh},${q(m.names[e] || 'Elemento')},$,$,${w('IFCLOCALPLACEMENT', `${pl},${place}`)},${w('IFCPRODUCTDEFINITIONSHAPE', `$,$,(${rp})`)},$,$`); els.push(el);
        for (const s of sets[e] || []) {
          const used = new Set(), l = []; for (const [k, v] of s.rows) { if (!k || !v || used.has(k)) continue; used.add(k); const t = `${q(k)},$,IFCTEXT(${q(v)}),$`; let p = props.get(t); if (!p) { p = w('IFCPROPERTYSINGLEVALUE', t); if (props.size < 4e5 && t.length < 200) props.set(t, p); } l.push(p); }
          if (!l.length) continue; const t = `${q(s.name)},$,(${l})`; let at = psets.get(t); if (at === undefined) { at = rels.length; rels.push([w('IFCPROPERTYSET', `${g()},${oh},${t}`)]); if (psets.size < 3e5) psets.set(t, at); } rels[at].push(el);
        }
      }
      done += part.length; onProgress(.1 + .9 * done / total); await flush();
    }
    // A posição do modelo no conjunto já está nas coordenadas
    const bl = w('IFCBUILDING', `${g()},${oh},${q(m.name)},$,$,${pl},$,$,.ELEMENT.,$,$,$`); blds.push(bl); if (els.length) w('IFCRELCONTAINEDINSPATIALSTRUCTURE', `${g()},${oh},$,$,(${els}),${bl}`);
  }
  if (!rep.parts && !empty) throw new Error('nada para exportar.');
  w('IFCRELAGGREGATES', `${g()},${oh},$,$,${pr},(${blds})`); for (const [p, ...els] of rels) { w('IFCRELDEFINESBYPROPERTIES', `${g()},${oh},$,$,(${els}),${p}`); await flush(); }
  buf.push('ENDSEC;\nEND-ISO-10303-21;\n'); await flush(true); onProgress(1); return rep;
}
