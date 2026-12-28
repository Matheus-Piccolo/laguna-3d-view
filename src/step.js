// Escreve STEP (AP214) a partir das malhas: junta triângulos coplanares em faces planas e fecha sólidos quando a malha permite.
const enc = new TextEncoder();
const q = s => "'" + [...String(s)].map(c => { const n = c.codePointAt(0); return c === "'" ? "''" : c === '\\' ? '\\\\' : n < 127 && n > 31 ? c : n < 65536 ? `\\X2\\${n.toString(16).toUpperCase().padStart(4, '0')}\\X0\\` : ''; }).join('') + "'";
const num = x => { let s = String(Number(x.toPrecision(13))).toUpperCase(); if (s === '-0') s = '0'; if (!s.includes('.')) s = s.includes('E') ? s.replace('E', '.E') : s + '.'; return s; };
const mmN = x => num(Math.round(x * 1e6) / 1e6);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const TOL = .01, PLANE = .03; // mm

// Une vértices repetidos e separa em componentes ligados por arestas, com orientação coerente
export function components(P, I) {
  const pts = [], grid = new Map(), cell = TOL * 4, weld = new Int32Array(P.length / 3);
  for (let i = 0; i < weld.length; i++) {
    const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], c = p.map(x => Math.floor(x / cell)); let f = -1;
    for (let a = -1; a < 2 && f < 0; a++) for (let b = -1; b < 2 && f < 0; b++) for (let d = -1; d < 2 && f < 0; d++) for (const k of grid.get(`${c[0] + a},${c[1] + b},${c[2] + d}`) || []) { const r = sub(pts[k], p); if (dot(r, r) < TOL * TOL) { f = k; break; } }
    if (f < 0) { f = pts.length; pts.push(p); const h = c.join(), g = grid.get(h); g ? g.push(f) : grid.set(h, [f]); }
    weld[i] = f;
  }
  const T = [], dup = new Set();
  for (let i = 0; i < I.length; i += 3) {
    const t = [weld[I[i]], weld[I[i + 1]], weld[I[i + 2]]]; if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue;
    const h = [...t].sort((a, b) => a - b).join(); if (dup.has(h)) continue; dup.add(h); T.push(t);
  }
  closeSeams(pts, T);
  const M = pts.length, E = new Map(), key = (a, b) => (a < b ? a * M + b : b * M + a);
  T.forEach((t, i) => { for (let j = 0; j < 3; j++) { const k = key(t[j], t[(j + 1) % 3]), e = E.get(k); e ? e.push(i) : E.set(k, [i]); } });
  const seen = new Uint8Array(T.length), out = [], has = (t, a, b) => (t[0] === a && t[1] === b) || (t[1] === a && t[2] === b) || (t[2] === a && t[0] === b);
  for (let s = 0; s < T.length; s++) {
    if (seen[s]) continue; seen[s] = 1; const comp = [s]; let closed = true;
    for (let h = 0; h < comp.length; h++) {
      const t = T[comp[h]];
      for (let j = 0; j < 3; j++) {
        const a = t[j], b = t[(j + 1) % 3], e = E.get(key(a, b)); if (e.length !== 2) { closed = false; continue; }
        const o = e[0] === comp[h] ? e[1] : e[0];
        if (!seen[o]) { if (has(T[o], a, b)) T[o].reverse(); seen[o] = 1; comp.push(o); } else if (has(T[o], a, b)) closed = false;
      }
    }
    const tri = comp.map(i => T[i]);
    if (closed) { const o = pts[tri[0][0]]; let v = 0; for (const t of tri) v += dot(sub(pts[t[0]], o), cross(sub(pts[t[1]], o), sub(pts[t[2]], o))); if (Math.abs(v) < 1e-6) closed = false; else if (v < 0) tri.forEach(t => t.reverse()); }
    out.push({ tri, closed });
  }
  return { pts, comps: out };
}
// Recortes deixam vértices no meio da aresta vizinha; divide esses triângulos para a malha voltar a fechar
function closeSeams(pts, T) {
  const M = pts.length, key = (a, b) => (a < b ? a * M + b : b * M + a);
  for (let round = 0; round < 6; round++) {
    const E = new Map(); T.forEach((t, i) => { for (let j = 0; j < 3; j++) { const k = key(t[j], t[(j + 1) % 3]); E.set(k, E.has(k) ? -1 : i * 3 + j); } });
    const open = [...E.values()].filter(x => x >= 0); if (!open.length || open.length > 4000) return;
    const vs = [...new Set(open.flatMap(x => { const t = T[Math.floor(x / 3)], j = x % 3; return [t[j], t[(j + 1) % 3]]; }))].sort((a, b) => pts[a][0] - pts[b][0]), xs = vs.map(v => pts[v][0]);
    const used = new Set(); let n = 0;
    for (const x of open) {
      const i = Math.floor(x / 3), j = x % 3; if (used.has(i)) continue;
      const t = T[i], a = t[j], b = t[(j + 1) % 3], c = t[(j + 2) % 3], A = pts[a], d = sub(pts[b], A), L = dot(d, d), on = [];
      const lo = Math.min(A[0], pts[b][0]) - TOL, hi = Math.max(A[0], pts[b][0]) + TOL; let s = 0, e = xs.length; while (s < e) { const m = (s + e) >> 1; xs[m] < lo ? s = m + 1 : e = m; }
      for (; s < vs.length && xs[s] <= hi; s++) { const v = vs[s]; if (v === a || v === b || v === c) continue; const r = sub(pts[v], A), u = dot(r, d) / L; if (u <= 0 || u >= 1) continue; const q = [r[0] - u * d[0], r[1] - u * d[1], r[2] - u * d[2]]; if (dot(q, q) < TOL * TOL * 4) on.push([u, v]); }
      if (!on.length) continue;
      on.sort((p, q) => p[0] - q[0]); const line = [a, ...on.map(p => p[1]), b]; used.add(i); n++;
      T[i] = [line[0], line[1], c]; for (let k = 1; k < line.length - 1; k++) T.push([line[k], line[k + 1], c]);
    }
    if (!n) return;
  }
}
// Faces planas: [{ n, loops:[[ids]] }], laço externo primeiro
export function faces(pts, comp) {
  const T = comp.tri, M = pts.length, D = new Map(), out = [], area = new Array(T.length), N = T.map((t, i) => { const c = cross(sub(pts[t[1]], pts[t[0]]), sub(pts[t[2]], pts[t[0]])), l = Math.hypot(...c); area[i] = l; return l > 0 ? c.map(x => x / l) : [0, 0, 0]; });
  const thin = T.map((t, i) => { const L = Math.max(...[0, 1, 2].map(j => Math.hypot(...sub(pts[t[j]], pts[t[(j + 1) % 3]])))); return area[i] / L < TOL * 3; });
  T.forEach((t, i) => { for (let j = 0; j < 3; j++) { const k = t[j] * M + t[(j + 1) % 3]; D.set(k, D.has(k) ? -1 : i); } });
  const reg = new Int32Array(T.length).fill(-1), order = T.map((_, i) => i).sort((a, b) => area[b] - area[a]);
  for (const s of order) {
    if (reg[s] >= 0) continue; const n = N[s], d = dot(n, pts[T[s][0]]), R = [s]; reg[s] = s;
    if (!thin[s]) for (let h = 0; h < R.length; h++) {
      const t = T[R[h]];
      for (let j = 0; j < 3; j++) {
        const o = D.get(t[(j + 1) % 3] * M + t[j]); if (o === undefined || o < 0 || reg[o] >= 0) continue;
        if ((thin[o] || dot(N[o], n) > .99999) && T[o].every(v => Math.abs(dot(n, pts[v]) - d) < PLANE)) { reg[o] = s; R.push(o); }
      }
    }
    const loops = R.length > 1 ? trace(pts, T, R, reg, s, D, M, n) : null;
    if (loops) out.push({ n, loops }); else for (const i of R) { if (area[i] > 1e-7) out.push({ n: N[i], loops: [T[i]] }); else comp.closed = false; }
  }
  return out;
}
function trace(pts, T, R, reg, s, D, M, n) {
  const next = new Map(); 
  for (const i of R) for (let j = 0; j < 3; j++) {
    const a = T[i][j], b = T[i][(j + 1) % 3], o = D.get(b * M + a); if (o !== undefined && o >= 0 && reg[o] === s) continue;
    if (next.has(a)) return null; next.set(a, b);
  }
  const loops = [];
  while (next.size) {
    const a = next.keys().next().value, l = [a]; let c = next.get(a); next.delete(a);
    while (c !== a) { l.push(c); const x = next.get(c); if (x === undefined) return null; next.delete(c); c = x; }
    if (l.length < 3) return null; const o = pts[l[0]]; let v = [0, 0, 0];
    for (let i = 1; i < l.length - 1; i++) v = cross(sub(pts[l[i]], o), sub(pts[l[i + 1]], o)).map((x, k) => x + v[k]);
    loops.push([dot(v, n), l]);
  }
  loops.sort((a, b) => b[0] - a[0]); if (!(loops[0][0] > 0) || (loops[1] && loops[1][0] >= 0)) return null;
  return loops.map(l => l[1]);
}

// Três pontos bem separados definem a posição e o giro de uma peça
function frame(P) {
  const at = i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], n = P.length / 3, a = at(0); let b = 0, d = 0, c = 0, e = 0;
  for (let i = 1; i < n; i++) { const v = sub(at(i), a), l = dot(v, v); if (l > d) { d = l; b = i; } } if (d < 1e-4) return null; const u = sub(at(b), a);
  for (let i = 1; i < n; i++) { const v = cross(u, sub(at(i), a)), l = dot(v, v); if (l > e) { e = l; c = i; } } return e / d > 1e-4 ? [0, b, c] : null;
}
function axes(P, [i, j, k]) { const at = i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], a = at(i), un = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, x = un(sub(at(j), a)), z = un(cross(x, sub(at(k), a))), y = cross(z, x); return [a, x, y, z]; }
// Movimento que leva a peça conhecida à nova (R por linhas + t), ou null se não forem iguais. Espelhos não passam
function rigid(k, bodies) {
  const A = axes(k.P[0], k.f), B = axes(bodies[0].P, k.f), R = []; if (![...A.flat(), ...B.flat()].every(Number.isFinite)) return null;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) R.push(B[1][r] * A[1][c] + B[2][r] * A[2][c] + B[3][r] * A[3][c]); const t = [0, 1, 2].map(r => B[0][r] - R[r * 3] * A[0][0] - R[r * 3 + 1] * A[0][1] - R[r * 3 + 2] * A[0][2]);
  for (let b = 0; b < bodies.length; b++) { const P = k.P[b], Q = bodies[b].P, I = k.I[b], J = bodies[b].I; if (P.length !== Q.length || I.some((x, i) => x !== J[i])) return null; for (let i = 0; i < P.length; i += 3) for (let r = 0; r < 3; r++) if (Math.abs(R[r * 3] * P[i] + R[r * 3 + 1] * P[i + 1] + R[r * 3 + 2] * P[i + 2] + t[r] - Q[i + r]) > .02) return null; }
  return [...R, ...t];
}

/** models: [{ name, chunks:[{pos,idx,col,items}], origin, yup, T:{ang,t}, color, names }]; shift: deslocamento em metros a subtrair */
export function writeStep(models, { fileName, shift = [0, 0, 0], date = new Date(), onProgress = () => {} }) {
  const chunks = [], rep = { solids: 0, surfaces: 0, parts: 0 }; let buf = [], size = 0, id = 0;
  const raw = s => { buf.push(s); size += s.length; if (size > 4e6) { chunks.push(enc.encode(buf.join(''))); buf = []; size = 0; } };
  const w = (t, a) => { raw(`#${++id}=${t}(${a});\n`); return '#' + id; }, W = s => { raw(`#${++id}=${s};\n`); return '#' + id; };
  raw(`ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('Modelo facetado'),'2;1');\nFILE_NAME(${q(fileName)},'${date.toISOString().slice(0, 19)}',(''),(''),'Laguna 3D View','Laguna 3D View','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));\nENDSEC;\nDATA;\n`);
  const app = w('APPLICATION_CONTEXT', "'automotive design'"); w('APPLICATION_PROTOCOL_DEFINITION', `'international standard','automotive_design',2000,${app}`);
  const pc = w('PRODUCT_CONTEXT', `'',${app},'mechanical'`), dc = w('PRODUCT_DEFINITION_CONTEXT', `'part definition',${app},'design'`);
  const mm = W('(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))'), ra = W('(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))'), sr = W('(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())');
  const un = w('UNCERTAINTY_MEASURE_WITH_UNIT', `LENGTH_MEASURE(1.E-02),${mm},'distance_accuracy_value',''`);
  const ctx = W(`(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((${un}))GLOBAL_UNIT_ASSIGNED_CONTEXT((${mm},${ra},${sr}))REPRESENTATION_CONTEXT('',''))`);
  const o = w('CARTESIAN_POINT', "'',(0.,0.,0.)"), ax = w('AXIS2_PLACEMENT_3D', `'',${o},${w('DIRECTION', "'',(0.,0.,1.)")},${w('DIRECTION', "'',(1.,0.,0.)")}`);
  let serial = 0; const protos = new Map(); const styled = [], colors = new Map(), prods = [];
  const product = (name, repId) => { const p = w('PRODUCT', `'${++serial}',${q(name)},'',(${pc})`), d = w('PRODUCT_DEFINITION', `'design','',${w('PRODUCT_DEFINITION_FORMATION', `'','',${p}`)},${dc}`); prods.push(p); w('SHAPE_DEFINITION_REPRESENTATION', `${w('PRODUCT_DEFINITION_SHAPE', `'','',${d}`)},${repId}`); return { d, r: repId }; };
  // As montagens são escritas no fim, já com a posição de todas as suas peças
  const asms = [], asm = name => { const r = '#' + ++id, a = product(name, r); a.ax = [ax]; asms.push(a); return a; };
  const place = (parent, child, name, D) => {
    let to = ax; if (D) { const c = i => w('DIRECTION', `'',(${[D[i], D[3 + i], D[6 + i]].map(num)})`); to = w('AXIS2_PLACEMENT_3D', `'',${w('CARTESIAN_POINT', `'',(${D.slice(9).map(mmN)})`)},${c(2)},${c(0)}`); parent.ax.push(to); }
    const n = w('NEXT_ASSEMBLY_USAGE_OCCURRENCE', `'${++serial}',${q(name)},'',${parent.d},${child.d},$`), s = w('PRODUCT_DEFINITION_SHAPE', `'','',${n}`), it = w('ITEM_DEFINED_TRANSFORMATION', `'','',${ax},${to}`);
    w('CONTEXT_DEPENDENT_SHAPE_REPRESENTATION', `${W(`(REPRESENTATION_RELATIONSHIP('','',${child.r},${parent.r})REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION(${it})SHAPE_REPRESENTATION_RELATIONSHIP())`)},${s}`);
  };
  const color = c => {
    let s = colors.get(c);
    if (!s) { const rgb = w('COLOUR_RGB', "''," + [1, 3, 5].map(i => num(parseInt(c.slice(i, i + 2), 16) / 255))); s = w('PRESENTATION_STYLE_ASSIGNMENT', `(${w('SURFACE_STYLE_USAGE', `.BOTH.,${w('SURFACE_SIDE_STYLE', `'',(${w('SURFACE_STYLE_FILL_AREA', w('FILL_AREA_STYLE', `'',(${w('FILL_AREA_STYLE_COLOUR', `'',${rgb}`)})`))})`)}`)})`); colors.set(c, s); }
    return s;
  };
  const shell = (pts, comp, col) => {
    const F = faces(pts, comp); if (!F.length) return null;
    const vp = new Map(), ed = new Map(), dir = v => w('DIRECTION', `'',(${v.map(num)})`), pt = i => { let v = vp.get(i); if (!v) { const c = w('CARTESIAN_POINT', `'',(${pts[i].map(mmN)})`); v = [c, w('VERTEX_POINT', `'',${c}`)]; vp.set(i, v); } return v; };
    const edge = (a, b) => {
      const fw = a < b, k = fw ? `${a},${b}` : `${b},${a}`; let e = ed.get(k);
      if (!e) { const [s, t] = fw ? [a, b] : [b, a], d = sub(pts[t], pts[s]), l = Math.hypot(...d), A = pt(s), B = pt(t); e = w('EDGE_CURVE', `'',${A[1]},${B[1]},${w('LINE', `'',${A[0]},${w('VECTOR', `'',${dir(d.map(x => x / l))},1.`)}`)},.T.`); ed.set(k, e); }
      return w('ORIENTED_EDGE', `'',*,*,${e},${fw ? '.T.' : '.F.'}`);
    };
    const fs = F.map(f => {
      const bounds = f.loops.map((l, i) => w(i ? 'FACE_BOUND' : 'FACE_OUTER_BOUND', `'',${w('EDGE_LOOP', `'',(${l.map((a, j) => edge(a, l[(j + 1) % l.length]))})`)},.T.`));
      const n = f.n, r = Math.abs(n[0]) < .9 ? [1, 0, 0] : [0, 1, 0], x = cross(r, n), lx = Math.hypot(...x);
      return w('ADVANCED_FACE', `'',(${bounds}),${w('PLANE', `'',${w('AXIS2_PLACEMENT_3D', `'',${pt(f.loops[0][0])[0]},${dir(n)},${dir(x.map(v => v / lx))}`)}`)},.T.`);
    });
    const it = comp.closed ? w('MANIFOLD_SOLID_BREP', `'',${w('CLOSED_SHELL', `'',(${fs})`)}`) : w('SHELL_BASED_SURFACE_MODEL', `'',(${w('OPEN_SHELL', `'',(${fs})`)})`);
    comp.closed ? rep.solids++ : rep.surfaces++; for (const x of comp.closed ? [it] : fs) styled.push(w('STYLED_ITEM', `'color',(${color(col)}),${x}`)); return it;
  };
  const hex = x => Math.round(255 * (x <= .0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - .055)).toString(16).padStart(2, '0');
  const total = models.reduce((s, m) => s + m.chunks.reduce((a, c) => a + c.idx.length, 0), 0); let done = 0, last = 0;
  const top = models.length > 1 ? asm(fileName.replace(/\.\w+$/, '')) : null;
  for (const m of models) {
    const node = asm(m.name.replace(/\.\w+$/, '')); if (top) place(top, node, m.name.replace(/\.\w+$/, ''));
    const by = new Map(), R = m.T.R, O = m.origin, S = m.T.t.map((x, i) => x - shift[i]);
    for (const ch of m.chunks) for (let i = 0; i < ch.items.length; i += 3) { if (m.skip && m.skip.has(ch.items[i])) continue; const a = by.get(ch.items[i]), p = [ch, ch.items[i + 1], ch.items[i + 2]]; a ? a.push(p) : by.set(ch.items[i], [p]); }
    for (const [eid, parts] of by) {
      // DWG: as faces de uma peça chegam separadas; as da mesma cor formam um corpo só
      const sets = new Map(), bodies = [], name = m.names[eid] || 'Elemento'; parts.forEach((p, i) => { const k = p[0].idx[p[1]] * 4, key = m.weld ? m.color || [0, 1, 2].map(b => p[0].col[k + b]).join() : i; sets.has(key) ? sets.get(key).push(p) : sets.set(key, [p]); });
      for (const set of sets.values()) {
        const P = [], I = []; let col = m.color, n = 0;
        for (const [ch, st, cnt] of set) { n += cnt; const at = new Map();
        for (let i = st; i < st + cnt; i++) {
          const k = ch.idx[i]; let j = at.get(k);
          if (j === undefined) {
            j = P.length / 3; at.set(k, j); const x = ch.pos[k * 3] + O[0], y = ch.pos[k * 3 + 1] + O[1], z = ch.pos[k * 3 + 2] + O[2];
            for (let r = 0; r < 3; r++) P.push((R[r * 3] * x + R[r * 3 + 1] * y + R[r * 3 + 2] * z + S[r]) * 1000); if (!col) col = '#' + [0, 1, 2].map(b => hex(ch.col[k * 4 + b] / 255)).join('');
          }
          I.push(j);
        }
        }
        bodies.push({ P, I, col }); done += n;
      }
      if (done - last > 60000) { last = done; onProgress(done / total); }
      // Peça igual a uma já gravada: repete por referência, só com outra posição
      const key = bodies.map(b => `${b.P.length}:${b.I.length}:${b.col}:${b.I.slice(0, 60)}`).join('|'), known = protos.get(key) || []; let hit = null;
      for (const k of known) { const D = rigid(k, bodies); if (D) { hit = [k, D]; break; } }
      if (hit) { rep.parts++; rep.repeated = (rep.repeated || 0) + 1; const [k, D] = hit; if (k.name === name) place(node, k.node, name, D); else { const g = asm(name); place(g, k.node, k.name, D); place(node, g, name); } continue; }
      const items = []; for (const { P, I, col } of bodies) { const { pts, comps } = components(P, I); for (const k of comps) { const it = shell(pts, k, col); if (it) items.push([it, k.closed]); } }
      if (!items.length) continue; rep.parts++;
      // Vários corpos viram um conjunto com uma peça para cada, para nome e cor não se perderem em outros programas
      const part = ([it, closed], nm) => product(nm, w(closed ? 'ADVANCED_BREP_SHAPE_REPRESENTATION' : 'SHAPE_REPRESENTATION', `'',(${ax},${it}),${ctx}`)); let g;
      if (items.length === 1) g = part(items[0], name); else { g = asm(name); items.forEach((x, n) => place(g, part(x, `${name} (${n + 1})`), `${name} (${n + 1})`)); }
      place(node, g, name); const f = frame(bodies[0].P); if (f) { known.push({ name, node: g, f, P: bodies.map(b => Float64Array.from(b.P)), I: bodies.map(b => Uint32Array.from(b.I)) }); protos.set(key, known); }
    }
  }
  for (const a of asms) raw(`${a.r}=SHAPE_REPRESENTATION('',(${a.ax}),${ctx});\n`);
  for (let i = 0; i < prods.length; i += 5000) w('PRODUCT_RELATED_PRODUCT_CATEGORY', `'part',$,(${prods.slice(i, i + 5000)})`);
  if (styled.length) w('MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION', `'',(${styled}),${ctx}`);
  raw('ENDSEC;\nEND-ISO-10303-21;\n'); chunks.push(enc.encode(buf.join(''))); onProgress(1);
  return { chunks, rep };
}
