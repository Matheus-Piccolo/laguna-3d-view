// Divide um STEP em peças únicas: cada uma é lida uma vez, em qualquer núcleo, e depois repetida nas posições da montagem.
// Se algo no arquivo fugir do padrão, devolve null e a leitura segue inteira, em um processo só.
import { parse, split } from './juntar.js';
const enc = new TextEncoder(), REF = /#(\d+)/g;
const refs = s => { if (!s.includes('#')) return []; const o = []; for (const m of (s.includes("'") ? s.replace(/'(?:[^']|'')*'/g, "''") : s).matchAll(REF)) o.push(+m[1]); return o; };
const one = s => +((/#(\d+)/.exec(s) || [])[1] || 0), str = s => (s && s[0] === "'" ? s.slice(1, -1).replace(/''/g, "'").trim() : '');
const SOLID = /^(MANIFOLD_SOLID_BREP|BREP_WITH_VOIDS|FACETED_BREP|SHELL_BASED_SURFACE_MODEL|FACE_BASED_SURFACE_MODEL|GEOMETRIC_CURVE_SET|GEOMETRIC_SET|CSG_SOLID|EXTRUDED_AREA_SOLID|REVOLVED_AREA_SOLID)$/, REP = /REPRESENTATION$/;
const mul = (A, B) => { const C = new Array(12); for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) C[r * 4 + c] = A[r * 4] * B[c] + A[r * 4 + 1] * B[4 + c] + A[r * 4 + 2] * B[8 + c] + (c === 3 ? A[r * 4 + 3] : 0); return C; };
const inv = A => { const R = [A[0], A[4], A[8], A[1], A[5], A[9], A[2], A[6], A[10]], t = [A[3], A[7], A[11]], o = []; for (let r = 0; r < 3; r++) o.push(R[r * 3], R[r * 3 + 1], R[r * 3 + 2], -(R[r * 3] * t[0] + R[r * 3 + 1] * t[1] + R[r * 3 + 2] * t[2])); return o; };
export const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

export function plan(bytes, cores) {
  const f = parse(bytes), n = f.ids.length; if (!n) return null; const raw = f.raw, k = id => f.at.get(id), arg = id => { const i = k(id); return i === undefined ? null : split(raw(i)); };
  const by = new Map(); f.types.forEach((t, i) => { const a = by.get(t); a ? a.push(i) : by.set(t, [i]); }); const all = t => (by.get(t) || []);
  if (all('EXTERNALLY_DEFINED_CLASS').length || all('DOCUMENT_FILE').length || all('ASSEMBLY_COMPONENT_USAGE').length) return null;
  /* produtos */
  const name = new Map(), defs = [...by].filter(([t]) => /^PRODUCT_DEFINITION(_WITH_ASSOCIATED_DOCUMENTS)?$/.test(t)).flatMap(x => x[1]);
  for (const i of defs) { const a = split(raw(i)), fo = arg(one(a[2] || '')), p = fo && arg(one(fo[2] || '')); name.set(f.ids[i], p ? str(p[1]) || str(p[0]) : ''); }
  const shapeOf = new Map(all('PRODUCT_DEFINITION_SHAPE').map(i => [f.ids[i], one(split(raw(i))[2] || '')])), repOf = new Map(), sdrs = new Map();
  for (const i of all('SHAPE_DEFINITION_REPRESENTATION')) { const a = split(raw(i)), pd = shapeOf.get(one(a[0])); if (!name.has(pd)) continue; if (repOf.has(pd)) return null; repOf.set(pd, one(a[1])); sdrs.set(pd, [f.ids[i], one(a[0])]); }
  /* montagem: quem contém quem e em que posição */
  const uses = new Map(), kids = new Map(), hasUp = new Set(); for (const i of all('NEXT_ASSEMBLY_USAGE_OCCURRENCE')) { const a = split(raw(i)); uses.set(f.ids[i], { up: one(a[3]), pd: one(a[4]), nm: str(a[1]), T: null }); }
  const place = id => { const a = arg(id), i = k(id); if (!a || f.types[i] !== 'AXIS2_PLACEMENT_3D') return null; const xyz = (s, d) => { const p = one(s || '') && arg(one(s)); return p ? p[1].replace(/[()]/g, '').split(',').map(Number) : d; }, un = v => { const l = Math.hypot(...v); return l > 1e-12 ? v.map(x => x / l) : null; };
    const o = xyz(a[1]), z = un(xyz(a[2], [0, 0, 1])); let x = xyz(a[3], null); if (!o || !z) return null; if (!x) x = Math.abs(z[0]) < .9 ? [1, 0, 0] : [0, 1, 0]; const d = x[0] * z[0] + x[1] * z[1] + x[2] * z[2]; x = un(x.map((q, j) => q - d * z[j])); if (!x) return null; const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]]; const M = [x[0], y[0], z[0], o[0], x[1], y[1], z[1], o[1], x[2], y[2], z[2], o[2]]; return M.every(Number.isFinite) ? M : null; };
  for (const i of all('CONTEXT_DEPENDENT_SHAPE_REPRESENTATION')) {
    const a = split(raw(i)), u = uses.get(shapeOf.get(one(a[1]))), j = k(one(a[0])); if (!u || j === undefined) return null; const s = raw(j), r = /REPRESENTATION_RELATIONSHIP\s*\(([^()]*)\)/.exec(s.replace(/'(?:[^']|'')*'/g, "''")), q = /WITH_TRANSFORMATION\s*\(\s*#(\d+)/.exec(s); if (!r || !q) return null;
    const [r1, r2] = refs(r[1]), t = arg(+q[1]); if (!t || f.types[k(+q[1])] !== 'ITEM_DEFINED_TRANSFORMATION') return null; const p1 = place(one(t[2])), p2 = place(one(t[3])); if (!p1 || !p2) return null;
    // Alguns programas escrevem a relação ao contrário: vale quem é o pai de verdade
    const upR = repOf.get(u.up); if (r2 === upR) u.T = mul(p2, inv(p1)); else if (r1 === upR) u.T = mul(p1, inv(p2)); else return null;
  }
  for (const u of uses.values()) { if (!u.T || !name.has(u.pd) || !name.has(u.up)) return null; const a = kids.get(u.up); a ? a.push(u) : kids.set(u.up, [u]); hasUp.add(u.pd); }
  /* geometria de cada produto: representação + as ligadas a ela sem transformação */
  const link = new Map(); for (const i of all('SHAPE_REPRESENTATION_RELATIONSHIP')) { const [a, b] = refs(raw(i)); if (!a || !b) return null; for (const [x, y] of [[a, b], [b, a]]) { const l = link.get(x); l ? l.push([y, f.ids[i]]) : link.set(x, [[y, f.ids[i]]]); } }
  const items = id => refs((arg(id) || [])[1] || ''), solid = id => { const i = k(id); return i !== undefined && SOLID.test(f.types[i]); };
  const parts = new Map(); let covered = 0; const seenRep = new Set();
  for (const [pd, rep] of repOf) {
    const reps = new Map([[rep, 0]]), st = [rep]; while (st.length) { const x = st.pop(); for (const [y, r] of link.get(x) || []) if (!reps.has(y)) { reps.set(y, r); st.push(y); } }
    const own = []; for (const r of reps.keys()) { if (seenRep.has(r)) return null; seenRep.add(r); for (const x of items(r)) if (solid(x)) own.push([r, x]); else if (f.types[k(x)] === 'MAPPED_ITEM') return null; } if (own.length) { parts.set(pd, { reps, own }); covered += own.length; }
  }
  const solids = f.types.reduce((s, t) => s + (SOLID.test(t) ? 1 : 0), 0); if (!parts.size || covered !== solids) return null;
  const roots = [...name.keys()].filter(p => !hasUp.has(p) && (kids.has(p) || parts.has(p))); if (!roots.length) return null; if (kids.size && [...name.keys()].filter(p => !hasUp.has(p) && parts.has(p) && !kids.has(p)).length && roots.length > 1) return null;
  /* estilos apontam para as faces, não o contrário */
  const styles = new Map(); for (const t of ['STYLED_ITEM', 'OVER_RIDING_STYLED_ITEM']) for (const i of all(t)) { const x = one(split(raw(i))[2] || ''); const a = styles.get(x); a ? a.push(f.ids[i]) : styles.set(x, [f.ids[i]]); }
  const mdg = [...by].filter(([t]) => /MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION|DRAUGHTING_MODEL/.test(t)).flatMap(x => x[1])[0], mctx = mdg === undefined ? 0 : one(split(raw(mdg))[2] || '');
  const head = enc.encode("ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION((''),'2;1');\nFILE_NAME('p','2026-01-01T00:00:00',(''),(''),'','','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));\nENDSEC;\nDATA;\n"), jobs = [], cat = all('PRODUCT_RELATED_PRODUCT_CATEGORY').length;
  // Um arquivo pequeno só com o que o produto usa; corpos demais são repartidos
  const write = (pd, reps, list) => {
    const seen = new Set(), out = [], st = [], take = id => { if (id && !seen.has(id)) { seen.add(id); st.push(id); } }, keep = new Set(list), max = f.max; let sid = max;
    const all = new Set(parts.get(pd).own.map(x => x[1])), full = list.length === all.size, [sdr, pds] = sdrs.get(pd); take(sdr); take(pds); for (const r of reps.values()) take(r);
    const cut = id => { const a = arg(id); a[1] = `(${split(a[1].slice(1, -1)).filter(x => !all.has(one(x)) || keep.has(one(x))).join(',')})`; return a.join(','); }; const sty = [];
    while (st.length) { const id = st.pop(), i = k(id); if (i === undefined) continue; const s = !full && reps.has(id) ? cut(id) : raw(i), t = f.types[i]; out.push(t ? `#${id}=${t}(${s});` : `#${id}=(${s});`); refs(s).forEach(take); for (const q of styles.get(id) || []) { take(q); sty.push(q); styled.add(id); } }
    if (sty.length && mctx) { take(mctx); while (st.length) { const id = st.pop(), i = k(id); if (i === undefined) continue; const s = raw(i); out.push(f.types[i] ? `#${id}=${f.types[i]}(${s});` : `#${id}=(${s});`); refs(s).forEach(take); } out.push(`#${++sid}=MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION('',(${sty.map(x => '#' + x)}),#${mctx});`); }
    const b = enc.encode(out.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n'), u = new Uint8Array(head.length + b.length); u.set(head); u.set(b, head.length);
    const box = [1 / 0, 1 / 0, 1 / 0, -1 / 0, -1 / 0, -1 / 0]; for (const id of seen) { const i = k(id); if (f.types[i] !== 'CARTESIAN_POINT') continue; const p = raw(i).replace(/^\s*'(?:[^']|'')*'\s*,/, '').replace(/[()]/g, '').split(','); if (p.length === 3) for (let j = 0; j < 3; j++) { const x = +p[j]; if (x < box[j]) box[j] = x; if (x > box[j + 3]) box[j + 3] = x; } } return { u, box };
  };
  if (all('CONTEXT_DEPENDENT_OVER_RIDING_STYLED_ITEM').length) return null; const styled = new Set();
  const total = bytes.length / Math.max(1, cores) / 6;
  for (const [pd, p] of parts) {
    const ids = p.own.map(x => x[1]), whole = write(pd, p.reps, ids); p.box = whole.box; p.jobs = []; const pieces = cores > 1 && p.own.length > 3 && whole.u.length > total ? Math.min(p.own.length, Math.ceil(whole.u.length / total)) : 1;
    if (pieces === 1) { p.jobs.push(jobs.length); jobs.push({ pd, bytes: whole.u }); } else for (let q = 0; q < pieces; q++) { const l = ids.slice(Math.floor(q * ids.length / pieces), Math.floor((q + 1) * ids.length / pieces)); if (!l.length) continue; p.jobs.push(jobs.length); jobs.push({ pd, bytes: write(pd, p.reps, l).u }); }
  }
  if (mctx) for (const x of styles.keys()) if (!styled.has(x)) return null; // cor aplicada a uma cópia só: precisa do arquivo inteiro
  // Unidade do arquivo, para as posições (o leitor já devolve metros)
  const scale = new Set(); for (let i = 0; i < n; i++) if (!f.types[i] || f.types[i] === 'SI_UNIT') { const s = raw(i); if (!/LENGTH_UNIT/.test(s)) continue; const m = /SI_UNIT\s*\(\s*(\.\w+\.|\$)\s*,\s*\.METRE\.\s*\)/.exec(s); if (m) scale.add({ $: 1, '.MILLI.': .001, '.CENTI.': .01, '.DECI.': .1, '.KILO.': 1000, '.MICRO.': 1e-6 }[m[1]] ?? NaN); else if (/CONVERSION_BASED_UNIT/.test(s)) scale.add(NaN); }
  if (scale.size !== 1 || Number.isNaN([...scale][0])) { if (uses.size) return null; }
  const unit = scale.size === 1 ? [...scale][0] : 1, walk = (pd, d) => { if (d > 60) throw 0; const p = parts.get(pd), c = (kids.get(pd) || []).map(u => ({ T: u.T, ...walk(u.pd, d + 1) })); return { name: name.get(pd), pd: p ? pd : 0, c }; };
  let tree; try { tree = roots.map(r => ({ T: ID, ...walk(r, 0) })); } catch { return null; }
  const all6 = [1 / 0, 1 / 0, 1 / 0, -1 / 0, -1 / 0, -1 / 0]; let inst = 0; const go = (t, M) => { M = mul(M, t.T); if (t.pd) { inst++; const b = parts.get(t.pd).box; for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) { const x = M[j * 4] * b[i & 1 ? 3 : 0] + M[j * 4 + 1] * b[i & 2 ? 4 : 1] + M[j * 4 + 2] * b[i & 4 ? 5 : 2] + M[j * 4 + 3]; if (x < all6[j]) all6[j] = x; if (x > all6[j + 3]) all6[j + 3] = x; } } t.c.forEach(c => go(c, M)); }; tree.forEach(t => go(t, ID));
  return { jobs, parts: new Map([...parts].map(([k, p]) => [k, p.jobs])), tree, unit, size: ((all6[3] - all6[0]) + (all6[4] - all6[1]) + (all6[5] - all6[2])) / 3 * unit, inst };
}
