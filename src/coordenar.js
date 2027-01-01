// Coordenação de projeto: conjuntos de busca, interferências, comentários nas vistas, relatório e BCF
import { zipSync, strToU8 } from 'fflate';
import { Vector3 } from 'three';
import { fmtM, unit } from './viewer.js';
import { loc, T, N, P, E, errText } from './idioma.js';

export function coordenar({ filtros, reativa, v, docs, el, $, cls, mark, toast, menu, trash, getViews, applyView, showR }) {
  const line = (t, fn, dis = false, tip = t) => el('button', { className: 'line', textContent: t, title: tip, disabled: dis, onclick: fn });
  const sel = (list, val, fn, label) => { const s = el('select', { ariaLabel: label || '', onchange: e => fn(e.target.value) }, ...list.map(([k, t]) => el('option', { value: k, textContent: t }))); s.value = val; return s; };
  const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const nameOf = (d, id) => (d.names && d.names[id]) || d.els[id]?.[1] || cls(d.els[id]?.[0] || '');
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

  /* ---------- tabela de propriedades de um modelo, lida uma vez ---------- */
  let req = 1e6;
  async function table(d, onP = () => {}) {
    if (d.tab) return d.tab; const ids = [...v.models.get(d.id).items.keys()], out = new Map(), S = 1500;
    for (let i = 0; i < ids.length; i += S) { const part = ids.slice(i, i + S); for (const [k, r] of await rowsOf(d, part)) out.set(k, r); onP((i + part.length) / ids.length); }
    return (d.tab = out);
  }
  // Só as peças pedidas, sem guardar: num modelo enorme a tabela inteira não caberia
  async function rowsOf(d, part) {
    if (d.tab) return new Map(part.map(k => [k, d.tab.get(k) || []])); const my = ++req, out = new Map();
    {
      const r = await new Promise(ok => { d.reqs.set(my, ok); d.worker.postMessage({ t: 'table', req: my, ids: part, names: Object.fromEntries(part.map(k => [k, d.els[k]?.[1] || ''])), loc: 'en-US', yn: [T('Sim'), T('Não')] }); });
      if (!r) throw E('falha ao ler o arquivo.');
      for (const k of part) { const rows = []; for (const s of r[k] || []) for (const [a, b] of s.rows) { const x = b && b.m !== undefined ? String(+b.m.toFixed(6)) : b && b.k ? T(b.k) : String(b ?? ''); rows.push([s.sys ? T(s.name) : s.name, s.sys && !s.raw && a !== 'GlobalId' ? a.replace(/^(.*?)( \d+)?$/, (_, t, n) => T(t) + (n || '')) : a, x, b && b.m !== undefined]); } for (const [q, val] of (d.edits && d.edits.get(k)) || []) { const [g, n] = q.split('\u0001'), sys = g === '§', gg = sys ? T('Identificação') : g, nn = sys ? T(n) : n, h = rows.find(x => x[0] === gg && x[1] === nn); if (h) { h[2] = val; h[3] = false; } else rows.push([gg, nn, val, false]); } out.set(k, rows); }
    }
    return out;
  }
  // Agrupada por título, para gravar em IFC e NWC
  const groups = rows => { const m = new Map(); for (const [t, a, b, len] of rows) if (a && b) { if (!m.has(t)) m.set(t, []); m.get(t).push([a, len ? b + ' m' : b]); } return [...m].map(([name, rows]) => ({ name, n: name, rows })); };

  /* ---------- conjuntos de busca ---------- */
  let sets = [], rules = null, ouE = false, soVe = false, found = null, busy = false, vezF = 0, nomesP = null; const F = filtros(rowsOf), VAL = new WeakMap(); // condição -> valores existentes
  const regras = () => (rules ||= [F.novo('material')]), query = (rs, onP, o = {}) => { const my = ++vezF; return F.busca(rs.map(F.arruma), { ...o, vale: () => my === vezF, passo: onP }); };
  const size = m => [...m.values()].reduce((s, x) => s + x.size, 0), copy = m => new Map([...m].map(([k, s]) => [k, new Set(s)]));
  const resolve = async s => (s.rules ? (await query(s.rules, undefined, { ou: !!s.ou, visivel: !!s.ve })) || new Map() : new Map([...s.ids].filter(([k]) => v.models.has(k)).map(([k, x]) => [k, new Set([...x].filter(i => { const m = v.models.get(k); return m.items.has(i) && !v.fora(m, i); }))])));
  async function run(fn) { if (busy) return; busy = true; paintSets(); try { await fn(); } catch (e) { console.error(e); toast(errText(e), true); } finally { busy = false; paintSets(); } }
  const bar = p => { const b = $('#p-conjuntos .bar'); if (b) { b.hidden = false; b.firstChild.style.width = p * 100 + '%'; } };
  // Lista de valores que existem no modelo, com a quantidade, para marcar como num filtro de planilha
  async function listaDe(r, box) {
    const st = box.querySelector('.st'); let e = VAL.get(r); const k = [r.f, r.p, soVe].join('|');
    if (!e || e.k !== k || e.rev !== revF || r.f === 'sit' || r.f === 'grupo') { const my = (r.vez = (r.vez || 0) + 1); st.textContent = T('Lendo os valores…'); let l; try { l = await F.existentes(r, { visivel: soVe, vale: () => r.vez === my && box.isConnected, passo: p => { if (st.isConnected) st.textContent = T('Lendo os valores… {0}%', Math.round(p * 100)); } }); } catch (x) { console.error(x); if (st.isConnected) st.textContent = errText(x); return; } if (!l || !box.isConnected) return; e = { k, rev: revF, l }; VAL.set(r, e); }
    let q = ''; const rol = el('div', { className: 'rol' }), desenha = () => { const w = norm(q), l = e.l.filter(x => !w || norm(x.t).includes(w)); rol.replaceChildren(...l.slice(0, 400).map(x => el('label', { title: x.t }, el('input', { type: 'checkbox', checked: r.l.includes(x.k), onchange: ev => { r.l = ev.target.checked ? [...r.l, x.k] : r.l.filter(y => y !== x.k); } }), x.cor ? el('i', { className: 'pt', style: `background:${x.cor}` }) : null, el('span', { textContent: x.t }), el('small', { textContent: N(x.n) }))), l.length > 400 ? el('p', { className: 'note', textContent: T('Mostrando 400 de {0}. Digite para achar o valor.', N(l.length)) }) : ''); };
    st.remove(); desenha(); box.replaceChildren(e.l.length > 8 ? el('input', { type: 'text', placeholder: T('Achar na lista'), ariaLabel: T('Achar na lista'), oninput: x => { q = x.target.value; desenha(); }, onkeydown: x => x.stopPropagation() }) : '', rol, ...(e.l.length ? [] : [el('p', { className: 'note', textContent: T('Nenhum valor encontrado nos modelos abertos.') })]));
  }
  let revF = 0; const mudouF = () => { revF++; nomesP = null; for (const d of docs.values()) { d.pavs = null; } };
  // Atalhos no topo do filtro: o que a pessoa mudou, com a quantidade
  function contas() {
    const b = $('#p-conjuntos .atal'); if (!b) return; const q = { Suprimido: 0, Oculto: 0, 'Peso alterado por você': 0, 'Material escolhido por você': 0, 'Tubo vazado': 0 };
    for (const d of docs.values()) { const m = v.models.get(d.id); if (!m || m.boneco) continue; const vivo = e => m.items.has(e) && !m.deleted.has(e); q.Suprimido += [...m.supr].filter(vivo).length; for (const e of m.hidden) if (vivo(e) && !m.supr.has(e)) q.Oculto++; for (const e of d.pesoM?.keys() || []) if (vivo(e)) q['Peso alterado por você']++; for (const e of d.mat?.keys() || []) if (vivo(e)) q['Material escolhido por você']++; q['Tubo vazado'] += m.trocas?.size || 0; }
    const k = JSON.stringify(q); if (b.dataset.k === k + busy) return; b.dataset.k = k + busy; b.replaceChildren(...Object.entries({ Suprimido: 'Suprimidos', Oculto: 'Ocultos', 'Peso alterado por você': 'Peso alterado', 'Material escolhido por você': 'Material alterado', 'Tubo vazado': 'Tubos vazados' }).map(([a, t]) => el('button', { type: 'button', className: 'chip', disabled: !q[a] || busy, onclick: () => { rules = [{ ...F.novo('sit'), l: [a] }]; ouE = soVe = false; paintSets(); $('#p-conjuntos .filtra').click(); } }, el('span', { textContent: T(t) }), el('small', { textContent: N(q[a]) }))));
  }
  function paintSets() {
    const box = $('#p-conjuntos'), has = v.models.size > 0, R = regras(); box.replaceChildren(el('h3', { textContent: T('Filtro avançado') }), el('div', { className: 'atal' })); queueMicrotask(contas);
    const entra = e => { e.stopPropagation(); if (e.key === 'Enter') { e.target.blur(); go(); } }, campo = (r, k, dica, num) => el('input', { type: 'text', inputMode: num ? 'decimal' : 'text', value: r[k], placeholder: dica, ariaLabel: dica, oninput: e => { r[k] = e.target.value; }, onkeydown: entra });
    if (R.length > 1) box.append(el('div', { className: 'eou' }, sel([['e', T('Atender a todas as condições')], ['ou', T('Atender a qualquer uma')]], ouE ? 'ou' : 'e', k => { ouE = k === 'ou'; }, T('Como combinar'))));
    R.forEach((r, i) => {
      const um = /^(um|nen)$/.test(r.op), num = F.tipo(r.f) === 'num', c = el('div', { className: 'rule' }, sel(F.campos().map(x => [x[0], x[1]]), r.f, k => { R[i] = F.novo(k); paintSets(); }, T('Onde procurar')), sel([...F.OPS(r.f), ...(r.op === 'dif' ? [['dif', T('é diferente de')]] : [])], r.op, k => { r.op = k; paintSets(); }, T('Condição')), R.length > 1 ? trash(() => { R.splice(i, 1); paintSets(); }) : null);
      if (r.f === 'prop') { const id = 'dlp' + i, dl = el('datalist', { id }), inp = campo(r, 'p', T('Nome da propriedade')); inp.setAttribute('list', id); inp.classList.add('cheio'); inp.onchange = () => { r.l = []; if (um) paintSets(); }; inp.onfocus = async () => { if (!nomesP && has) nomesP = F.propriedades(); const l = await nomesP; if (l && !dl.children.length) dl.append(...l.slice(0, 4000).map(n => el('option', { value: n }))); }; c.append(inp, dl); }
      if (um) { if (has && (r.f !== 'prop' || r.p.trim())) { const b = el('div', { className: 'vals' }, el('p', { className: 'note st' })); c.append(b); queueMicrotask(() => { if (b.isConnected && !box.hidden) listaDe(r, b); }); } }
      else if (!/^(ex|vz)$/.test(r.op)) { c.append(campo(r, 'v', r.op === 'ent' ? T('De') : T('Valor'), num)); if (r.op === 'ent') c.append(campo(r, 'v2', T('Até'), num)); }
      box.append(c);
    });
    const go = () => run(async () => { if (!R.some(F.pronta)) { toast(T('Escolha pelo menos um valor para filtrar.')); return; } const x = await query(R, bar, { ou: ouE, visivel: soVe }); if (!x) return; found = x; v.setSelection(copy(found)); if (size(found)) v.fit(); });
    box.append(el('label', { className: 'sov' }, el('input', { type: 'checkbox', checked: soVe, onchange: e => { soVe = e.target.checked; paintSets(); } }), T('Só no que está visível')),
      el('div', { className: 'btns' }, line(T('Mais uma condição'), () => { R.push(F.novo(['material', 'perfil', 'nome', 'cor', 'peso'].find(f => !R.some(r => r.f === f)) || 'nome')); paintSets(); }), el('button', { className: 'primary filtra', textContent: T('Filtrar'), disabled: !has || busy, onclick: go }), busy ? line(T('Parar'), () => { vezF++; }) : null), el('div', { className: 'bar', hidden: !busy }, el('i')));
    if (found) { const n = size(found); box.append(el('div', { className: 'res' }, el('span', { textContent: n ? P(n, 'encontrado', 'encontrados') : T('Nada encontrado com essas condições.') }), n && [...found].some(([k, s]) => [...s].some(e => v.models.get(k)?.supr.has(e))) ? line(T('Reativar'), () => reativa(copy(found))) : null, n && [...found].some(([k, s]) => [...s].some(e => v.models.get(k)?.hidden.has(e))) ? line(T('Mostrar'), () => { for (const [k, s] of found) { const m = v.models.get(k); if (m) v.setHidden(m, s, false); } mark(); v.emit('visibility'); paintSets(); }) : null, n ? line(T('Isolar'), () => { v.isolate(copy(found)); v.fit(false); mark(); }) : null, n ? line(T('Ocultar'), () => { for (const [k, s] of found) { const m = v.models.get(k); if (m) v.setHidden(m, s, true); } v.select(null); mark(); v.emit('visibility'); }) : null, n ? line(T('Selecionar'), () => v.setSelection(copy(found))) : null, n ? line(T('Salvar filtro'), () => { const rs = R.filter(F.pronta); sets.push({ name: rs.map(F.resumo).join(ouE ? ' / ' : ', ').slice(0, 90) || T('Conjunto {0}', sets.length + 1), rules: rs.map(r => ({ f: r.f, p: r.p, op: r.op, v: r.v, v2: r.v2, l: [...r.l] })), ou: ouE || undefined, ve: soVe || undefined }); mark(); paintSets(); paintClash(); }) : null, line(T('Limpar'), () => { rules = null; found = null; ouE = false; v.select(null); paintSets(); }))); }
    box.append(el('h3', { textContent: T('Conjuntos salvos') }), el('div', { className: 'btns' }, line(T('Salvar a seleção atual'), () => { sets.push({ name: T('Conjunto {0}', sets.length + 1), ids: copy(v.selection) }); mark(); paintSets(); paintClash(); }, !v.selection.size)));
    if (!sets.length) box.append(el('p', { className: 'note', textContent: T('Um conjunto guarda uma seleção ou uma busca para usar de novo, inclusive na verificação de interferências.') }));
    sets.forEach((s, i) => box.append(el('div', { className: 'card' }, el('div', { className: 'm' }, el('input', { type: 'text', value: s.name, ariaLabel: T('Nome do conjunto'), onchange: e => { s.name = e.target.value; mark(); paintClash(); } }), el('div', { className: 'd', textContent: s.rules ? T('Filtro, refeito a cada uso') : P([...s.ids.values()].reduce((a, x) => a + x.size, 0), 'elemento', 'elementos') }),
      el('div', { className: 'btns' }, line(T('Selecionar'), () => run(async () => { const r = await resolve(s); v.setSelection(r); if (!r.size) toast(T('Nada encontrado com essas condições.')); }), busy), line(T('Isolar'), () => run(async () => { const r = await resolve(s); if (!r.size) { toast(T('Nada encontrado com essas condições.')); return; } v.isolate(r); v.fit(false); mark(); }), busy))), trash(() => { sets.splice(i, 1); mark(); paintSets(); paintClash(); }))));
  }

  /* ---------- interferências ---------- */
  const ST = () => [['novo', T('Novo')], ['ativo', T('Ativo')], ['revisado', T('Revisado')], ['aprovado', T('Aprovado')], ['resolvido', T('Resolvido')]], stName = k => ST().find(x => x[0] === k)[1];
  let test = { a: 'todos', b: 'todos', kind: 'dura', tol: .01, other: true }, clashes = [], ran = false, worker = null, filter = '', shown = 200, cur = null, running = 0, note = '';
  const opts = () => [['todos', T('Todos')], ...[...docs.values()].filter(d => v.models.has(d.id)).map(d => ['m:' + d.id, d.name]), ['sel', T('Seleção atual')], ...sets.map((s, i) => ['c:' + i, s.name])];
  async function pickSet(k) {
    if (k === 'sel') { if (!v.selection.size) throw E('selecione elementos no modelo antes de verificar.'); return copy(v.selection); }
    if (k.startsWith('c:')) { const s = sets[+k.slice(2)]; if (!s) throw E('esse conjunto não existe mais.'); return resolve(s); }
    const ms = k === 'todos' ? [...v.models.values()].filter(m => m.visible && !m.plan && !m.boneco) : [v.models.get(k.slice(2))].filter(m => m && !m.plan); return new Map(ms.map(m => [m.id, new Set([...m.items.keys()].filter(e => !v.fora(m, e)))]));
  }
  const key = c => c.a.join(':') + '|' + c.b.join(':');
  async function verify() {
    if (worker) { worker.terminate(); worker = null; running = 0; paintClash(); return; }
    clear(); note = ''; let A, B; try { A = await pickSet(test.a); B = await pickSet(test.b); if (!size(A) || !size(B)) throw E('um dos lados não tem elementos.'); } catch (e) { toast(errText(e), true); return; }
    const ms = [...v.models.values()], ix = new Map(ms.map((m, i) => [m.id, i])), w = (worker = new Worker('worker-clash.js')); running = .001; paintClash(); const stop = () => { w.terminate(); if (worker === w) worker = null; running = 0; };
    try {
      const r = await new Promise((ok, no) => {
        w.onerror = e => no(e.message ? new Error(e.message) : E('faltou memória ou o arquivo está danificado.'));
        w.onmessage = ({ data: m }) => { if (m.t === 'progress') { running = m.p; const b = $('#p-clash .bar'); if (b) { b.firstChild.style.width = m.p * 100 + '%'; $('#p-clash .run').textContent = P(m.n, 'interferência', 'interferências'); } } else if (m.t === 'done') ok(m); else no(new Error(m.msg)); };
        w.postMessage({ kind: test.kind, tol: Math.max(test.tol, test.kind === 'folga' ? 1e-4 : 0), other: test.other && ms.filter(m => !m.boneco).length > 1, sets: [A, B].map(s => [...s].map(([k, x]) => [ix.get(k), [...x]])), models: ms.map(m => ({ mat: m.group.matrixWorld.elements.slice(), chunks: m.chunks.map(c => ({ pos: c.pos, idx: c.idx, items: c.items })) })) });
      });
      const old = new Map(clashes.map(c => [key(c), c])), cfg = JSON.stringify([test.a, test.b, test.kind, test.other]), same = cfg === clashes.cfg, now = Date.now();
      const list = r.out.map(c => { const n = { a: [ms[c.a[0]].id, c.a[1]], b: [ms[c.b[0]].id, c.b[1]], d: c.d, in: !!c.in, p: v.toWorld(new Vector3(...c.p)), s: 'novo', c: '', t: now }; const o = old.get(key(n)); if (o) { n.s = o.s === 'resolvido' ? 'ativo' : o.s === 'novo' ? 'ativo' : o.s; n.c = o.c; n.t = o.t; } return n; });
      list.sort((x, y) => x.d - y.d); const seen = new Set(list.map(key)); if (same) for (const c of clashes) if (!seen.has(key(c))) list.push({ ...c, s: 'resolvido' });
      clashes = list; clashes.cfg = cfg; ran = true; shown = 200; cur = null; mark(); if (r.full) note = T('A lista parou em {0} resultados. Aumente a tolerância ou compare conjuntos menores.', N(r.out.length));
    } catch (e) { console.error(e); toast(T('Não foi possível verificar: {0}', errText(e)), true); } finally { stop(); paintClash(); }
  }
  const alive = c => v.models.has(c.a[0]) && v.models.has(c.b[0]), nm = x => nameOf(docs.get(x[0]), x[1]), depth = c => (c.in ? T('uma peça dentro da outra') : c.d < 0 ? T('sobrepõe {0}', fmtM(-c.d)) : T('folga de {0}', fmtM(c.d)));
  function focus(c, keepSel) {
    cur = c; const A = v.models.get(c.a[0]), B = v.models.get(c.b[0]); if (!keepSel && v.selection.size) v.setSelection(new Map());
    v.showClash([[A, c.a[1]], [B, c.b[1]]], c.p); const diag = (m, id) => v.itemsBox(m, [id]).getSize(new Vector3()).length(); v.lookAt(c.p, Math.min(8, Math.max(.4, Math.min(diag(A, c.a[1]), diag(B, c.b[1])) * .9)));
    document.querySelectorAll('#p-clash .clash').forEach(n => n.classList.toggle('on', n.c === c));
  }
  const clear = () => { cur = null; v.clearClash(); document.querySelectorAll('#p-clash .clash.on').forEach(n => n.classList.remove('on')); };
  const view = () => clashes.filter(c => alive(c) && (!filter || c.s === filter));
  function paintClash() {
    const box = $('#p-clash'), has = v.models.size > 0, top = box.scrollTop, field = (t, n) => el('label', { className: 'fld' }, el('span', { textContent: t }), n), O = opts(); for (const k of ['a', 'b']) if (!O.some(o => o[0] === test[k])) test[k] = 'todos';
    box.replaceChildren(field(T('Comparar'), sel(O, test.a, k => { test.a = k; })), field(T('com'), sel(O, test.b, k => { test.b = k; })), field(T('Procurar'), sel([['dura', T('Sobreposições')], ['folga', T('Folga insuficiente')]], test.kind, k => { test.kind = k; if (k === 'folga' && test.tol < .02) test.tol = .05; if (k === 'dura' && test.tol >= .05) test.tol = .01; paintClash(); })),
      field(`${test.kind === 'folga' ? T('Folga mínima') : T('Tolerância')} (${unit.name})`, el('input', { type: 'number', min: 0, step: 'any', value: +(test.tol * unit.f).toFixed(4), onchange: e => { test.tol = Math.max(0, Number(e.target.value) || 0) / unit.f; } })));
    if (v.models.size > 1) box.append(el('label', { className: 'chk' }, el('input', { type: 'checkbox', checked: test.other, onchange: e => { test.other = e.target.checked; } }), el('span', { textContent: T('Só entre arquivos diferentes') })));
    box.append(el('div', { className: 'btns' }, el('button', { className: 'primary', textContent: worker ? T('Cancelar') : T('Verificar'), disabled: !has, onclick: verify })));
    if (worker) { box.append(el('div', { className: 'bar' }, el('i', { style: `width:${running * 100}%` })), el('p', { className: 'note run' })); return; }
    if (!ran && !clashes.length) { box.append(el('p', { className: 'note', textContent: T('Sobreposições menores que a tolerância são ignoradas, como peças apenas encostadas.') })); return; }
    const all = clashes.filter(alive), l = view(); box.append(el('h3', { textContent: all.length ? P(all.length, 'interferência', 'interferências') : T('Nenhuma interferência encontrada.') })); if (note) box.append(el('p', { className: 'note', textContent: note })); if (!all.length) return;
    box.append(el('div', { className: 'btns' }, sel([['', T('Todas as situações')], ...ST().map(([k, t]) => [k, `${t} (${N(all.filter(c => c.s === k).length)})`])], filter, k => { filter = k; shown = 200; paintClash(); }, T('Situação')), el('button', { className: 'line', textContent: T('Relatório'), disabled: !l.length, onclick: e => menu(e.currentTarget, [['HTML', () => report('html')], ['BCF', () => report('bcfzip')], ['CSV (Excel)', () => report('csv')]], true) })), el('div', { className: 'bar rep', hidden: true }, el('i')));
    for (const c of l.slice(0, shown)) {
      const n = el('div', { className: 'card clash s-' + c.s + (c === cur ? ' on' : ''), tabIndex: 0 }, el('div', { className: 'm' }, el('div', { className: 'v', textContent: nm(c.a) }), el('div', { className: 'v two', textContent: nm(c.b) }), el('div', { className: 'd', textContent: depth(c) }),
        el('div', { className: 'st' }, sel(ST(), c.s, k => { c.s = k; n.className = 'card clash s-' + k + (c === cur ? ' on' : ''); mark(); }, T('Situação')), el('input', { type: 'text', value: c.c, placeholder: T('Comentário'), ariaLabel: T('Comentário'), onchange: e => { c.c = e.target.value; mark(); } })))); n.c = c;
      n.onclick = e => { if (!/SELECT|INPUT|OPTION/.test(e.target.tagName)) focus(c); }; n.onkeydown = e => { if (e.target === n && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); focus(c); } if (e.target === n && /Arrow(Down|Up)/.test(e.key)) { e.preventDefault(); const k = e.key === 'ArrowDown' ? n.nextElementSibling : n.previousElementSibling; if (k && k.c) { k.focus(); focus(k.c); } } }; box.append(n);
    }
    if (l.length > shown) box.append(el('div', { className: 'btns' }, line(T('Mostrar mais'), () => { shown += 300; paintClash(); }))); box.scrollTop = top;
  }

  /* ---------- relatório e BCF ---------- */
  async function shot(type, wmax) {
    const b = await v.image(), img = await createImageBitmap(new Blob([b])), k = Math.min(1, wmax / img.width), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return new Uint8Array(await (await new Promise(r => c.toBlob(r, type, .82))).arrayBuffer());
  }
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }, today = () => new Date().toLocaleDateString(loc());
  async function keepCam(fn) { const cam = v.camState(), was = cur, sel = v.selection; v.setSelection(new Map()); try { return await fn(); } finally { v.setSelection(sel); v.setCam(cam); if (was && v.models.has(was.a[0]) && v.models.has(was.b[0])) v.showClash([[v.models.get(was.a[0]), was.a[1]], [v.models.get(was.b[0]), was.b[1]]], was.p); else v.clearClash(); cur = was; } }
  async function report(kind) {
    const l = view(), prog = p => { const b = $('#p-clash .rep'); if (b) { b.hidden = false; b.firstChild.style.width = p * 100 + '%'; } }, tick = () => new Promise(r => setTimeout(r)); let bytes, cut = 0;
    try {
      if (kind === 'csv') {
        const q = s => { s = String(s); if (/^[=+@\t\r]|^-(?![\d.,]+$)/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }, num = x => q(x.toLocaleString(loc(), { maximumFractionDigits: 4, useGrouping: false }));
        bytes = strToU8('\ufeff' + [[T('Nº'), T('Situação'), T('Elemento A'), T('Arquivo A'), T('Elemento B'), T('Arquivo B'), T('Distância') + ' (m)', 'X', 'Y', 'Z', T('Comentário')].map(q).join(';'), ...l.map((c, i) => [i + 1, q(stName(c.s)), q(nm(c.a)), q(docs.get(c.a[0]).name), q(nm(c.b)), q(docs.get(c.b[0]).name), num(c.d), ...c.p.map(num), q(c.c)].join(';'))].join('\r\n'));
      } else if (kind === 'html') {
        const rows = []; await keepCam(async () => { for (const [i, c] of l.entries()) { let img = ''; if (i < 300) { focus(c, true); img = `<img src="data:image/jpeg;base64,${b64(await shot('image/jpeg', 640))}" alt="">`; } else cut++; rows.push(`<tr><td>${i + 1}</td><td>${img}</td><td><b class="a">${esc(nm(c.a))}</b><small>${esc(docs.get(c.a[0]).name)}</small><b class="b">${esc(nm(c.b))}</b><small>${esc(docs.get(c.b[0]).name)}</small></td><td>${esc(depth(c))}<small>X ${esc(fmtM(c.p[0]))}<br>Y ${esc(fmtM(c.p[1]))}<br>Z ${esc(fmtM(c.p[2]))}</small></td><td>${esc(stName(c.s))}</td><td>${esc(c.c)}</td></tr>`); if (i % 5 === 0) { prog(i / l.length); await tick(); } } });
        bytes = strToU8(`<!doctype html><html lang="${loc()}"><meta charset="utf-8"><title>${esc(T('Relatório de interferências'))}</title><style>body{font:14px/1.45 "Segoe UI",system-ui,sans-serif;margin:32px;color:#1d2730}h1{font-size:22px;margin:0 0 4px}p{color:#5b6873;margin:0 0 20px}table{border-collapse:collapse;width:100%}th,td{text-align:left;vertical-align:top;padding:10px;border-bottom:1px solid #d9dfe4}th{font-weight:600;border-bottom-width:2px}img{width:320px;display:block}small{display:block;color:#5b6873;margin-bottom:6px}.a{color:#b32722}.b{color:#157a3a}tr{break-inside:avoid}@media print{body{margin:0}img{width:230px}}</style><h1>${esc(T('Relatório de interferências'))}</h1><p>${esc(P(l.length, 'interferência', 'interferências'))}, ${esc(today())}. ${esc([...docs.values()].map(d => d.name).join(', '))}</p><table><tr><th>${[T('Nº'), T('Imagem'), T('Elementos'), T('Distância'), T('Situação'), T('Comentário')].map(esc).join('</th><th>')}</th></tr>${rows.join('')}</table></html>`);
      } else {
        const topics = []; await keepCam(async () => { for (const [i, c] of l.entries()) { focus(c, true); topics.push({ title: `${nm(c.a)} × ${nm(c.b)}`, text: depth(c), note: c.c, status: c.s === 'resolvido' ? 'Resolved' : c.s === 'aprovado' ? 'Closed' : 'Open', type: 'Clash', els: [c.a, c.b], cam: v.camState(), img: i < 500 ? await shot('image/png', 900) : (cut++, null) }); if (i % 5 === 0) { prog(i / l.length); await tick(); } } }); bytes = bcf(topics);
      }
      const p = await window.pc.saveReport(T('interferencias') + '.' + kind, bytes); if (p) toast(T('Arquivo salvo em {0}.', p) + (cut ? ' ' + T('{0} itens saíram sem imagem.', N(cut)) : ''));
    } catch (e) { console.error(e); toast(T('Não foi possível exportar: {0}', errText(e)), true); } const b = $('#p-clash .rep'); if (b) b.hidden = true;
  }
  function bcf(topics) {
    const x = s => esc(String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')), H = '<?xml version="1.0" encoding="UTF-8"?>\n', now = new Date().toISOString(), out = { 'bcf.version': strToU8(H + '<Version VersionId="2.1"><DetailedVersion>2.1</DetailedVersion></Version>') }, who = 'Prosperus View', xyz = (n, a) => `<${n}><X>${a[0]}</X><Y>${a[1]}</Y><Z>${a[2]}</Z></${n}>`;
    topics.forEach((t, i) => {
      const id = crypto.randomUUID(), vp = crypto.randomUUID(), q = t.cam.q, rot = a => { const [X, Y, Z, W] = q, u = [Y * a[2] - Z * a[1], Z * a[0] - X * a[2], X * a[1] - Y * a[0]], w = [Y * u[2] - Z * u[1], Z * u[0] - X * u[2], X * u[1] - Y * u[0]]; return a.map((k, j) => k + 2 * (W * u[j] + w[j])); };
      const comp = (t.els || []).map(([m, e]) => { const d = docs.get(m), g = d.els[e]?.[2]; return `<Component${/^[0-3][\w$]{21}$/.test(g) ? ` IfcGuid="${g}"` : ''}><OriginatingSystem>${x(d.name)}</OriginatingSystem><AuthoringToolId>${x(nameOf(d, e))}</AuthoringToolId></Component>`; }).join('');
      const pl = [...(t.planes || []).filter(k => k.on).map(k => [k.p, k.n.map(a => -a)]), ...(t.box && t.box.on ? [0, 1, 2].flatMap(j => [[t.box.min, [0, 1, 2].map(k => (k === j ? -1 : 0))], [t.box.max, [0, 1, 2].map(k => (k === j ? 1 : 0))]]) : [])], cam = xyz('CameraViewPoint', t.cam.p) + xyz('CameraDirection', rot([0, 0, -1])) + xyz('CameraUpVector', rot([0, 1, 0]));
      const cm = [t.text, t.note].filter(Boolean).map(s => `<Comment Guid="${crypto.randomUUID()}"><Date>${now}</Date><Author>${who}</Author><Comment>${x(s)}</Comment><Viewpoint Guid="${vp}"/></Comment>`).join('');
      out[`${id}/markup.bcf`] = strToU8(`${H}<Markup><Topic Guid="${id}" TopicType="${t.type}" TopicStatus="${t.status || 'Open'}"><Title>${x(t.title || i + 1)}</Title><Index>${i}</Index><CreationDate>${now}</CreationDate><CreationAuthor>${who}</CreationAuthor></Topic>${cm}<Viewpoints Guid="${vp}"><Viewpoint>viewpoint.bcfv</Viewpoint>${t.img ? '<Snapshot>snapshot.png</Snapshot>' : ''}</Viewpoints></Markup>`);
      out[`${id}/viewpoint.bcfv`] = strToU8(`${H}<VisualizationInfo Guid="${vp}"><Components>${comp ? `<Selection>${comp}</Selection>` : ''}<Visibility DefaultVisibility="true"/></Components>${t.cam.ortho ? `<OrthogonalCamera>${cam}<ViewToWorldScale>${t.cam.viewH}</ViewToWorldScale></OrthogonalCamera>` : `<PerspectiveCamera>${cam}<FieldOfView>45</FieldOfView></PerspectiveCamera>`}${pl.length ? `<ClippingPlanes>${pl.map(([p, n]) => `<ClippingPlane>${xyz('Location', p)}${xyz('Direction', n)}</ClippingPlane>`).join('')}</ClippingPlanes>` : ''}</VisualizationInfo>`);
      if (t.img) out[`${id}/snapshot.png`] = [t.img, { level: 0 }];
    });
    return zipSync(out, { level: 6 });
  }
  async function viewsBcf() {
    const back = getViews.stamp(); clear(); const topics = [];
    try { for (const w of getViews.list()) { applyView(w); topics.push({ title: w.name, note: w.note || '', type: 'Comment', cam: v.camState(), planes: w.planes, box: w.box, img: await shot('image/png', 900) }); } } finally { applyView(back); }
    try { const p = await window.pc.saveReport(T('vistas') + '.bcfzip', bcf(topics)); if (p) toast(T('Arquivo salvo em {0}.', p)); } catch (e) { toast(T('Não foi possível exportar: {0}', errText(e)), true); }
  }

  /* ---------- projeto ---------- */
  const state = order => { const ix = new Map(order.map((k, i) => [k, i])); return { sets: sets.map(s => ({ name: s.name, rules: s.rules, ou: s.ou, ve: s.ve, ids: s.ids && [...s.ids].filter(([k]) => ix.has(k)).map(([k, x]) => [ix.get(k), [...x]]) })), clash: ran || clashes.length ? { list: clashes.filter(alive).map(c => ({ ...c, a: [ix.get(c.a[0]), c.a[1]], b: [ix.get(c.b[0]), c.b[1]] })), kind: test.kind, tol: test.tol, other: test.other } : null }; };
  function restore(d, ids) {
    reset(); const ok = (i, e) => ids[i] && v.models.get(ids[i])?.items.has(e); sets = (Array.isArray(d.sets) ? d.sets : []).map(s => ({ name: String(s.name), ...(Array.isArray(s.rules) ? { rules: s.rules.map(F.arruma), ou: !!s.ou, ve: !!s.ve } : { ids: new Map((s.ids || []).filter(([i]) => ids[i]).map(([i, x]) => [ids[i], new Set(x)])) }) }));
    if (d.clash) { const k = ST().map(x => x[0]); clashes = (d.clash.list || []).filter(c => ok(...c.a) && ok(...c.b) && k.includes(c.s)).map(c => ({ ...c, a: [ids[c.a[0]], c.a[1]], b: [ids[c.b[0]], c.b[1]] })); ran = true; test = { ...test, kind: d.clash.kind === 'folga' ? 'folga' : 'dura', tol: Number(d.clash.tol) || 0, other: d.clash.other !== false }; }
  }
  function reset() { if (worker) { worker.terminate(); worker = null; } sets = []; rules = null; mudouF(); clashes = []; ran = false; cur = null; found = null; note = ''; filter = ''; test.a = test.b = 'todos'; v.clearClash(); }
  const drop = () => { found = null; mudouF(); if (cur && !alive(cur)) clear(); clashes = Object.assign(clashes.filter(alive), { cfg: clashes.cfg }); };
  return { contas, mudouF, table, rowsOf, groups, paintSets, paintClash, state, restore, reset, drop, clear, viewsBcf, bcf, addSet: (name, ids) => { sets.push({ name: name || T('Conjunto {0}', sets.length + 1), ids: copy(ids) }); mark(); paintSets(); paintClash(); }, retitle: () => { for (const d of docs.values()) d.tab = null; }, active: () => !!cur, _: { get clashes() { return clashes; }, get sets() { return sets; }, test, verify, focus, bcf, report } };
}
