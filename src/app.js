import { unzipSync } from 'fflate';
import { Matrix4, Vector3 } from 'three';
import { Viewer, fmtM, fmtN, unit } from './viewer.js';
import { coordenar } from './coordenar.js';
import { LANGS, lang, loc, setLang, T, N, P, E, errText, missing } from './idioma.js';

const $ = s => document.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in n ? (n[k] = v) : n.setAttribute(k, v);
  n.append(...kids.filter(k => k != null)); return n;
};
const svg = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); for (const p of d.split('|')) { const e = document.createElementNS(s.namespaceURI, 'path'); e.setAttribute('d', p); s.append(e); } return s; };
const nf = (n, d = 3) => n.toLocaleString(loc(), { minimumFractionDigits: d, maximumFractionDigits: d });
const EYE = 'M2 12s4-6.5 10-6.5S22 12 22 12s-4 6.5-10 6.5S2 12 2 12z|M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z', EYE_OFF = EYE + '|M4 3l16 18';
const PT = { Wall: 'Parede', WallStandardCase: 'Parede', Slab: 'Laje', Beam: 'Viga', Column: 'Pilar', Door: 'Porta', Window: 'Janela', Roof: 'Cobertura', Stair: 'Escada', StairFlight: 'Lance de escada', Ramp: 'Rampa', RampFlight: 'Lance de rampa', Railing: 'Guarda-corpo', Covering: 'Revestimento', CurtainWall: 'Fachada cortina', Plate: 'Placa', Member: 'Perfil', Footing: 'Fundação', Pile: 'Estaca', FurnishingElement: 'Mobiliário', Furniture: 'Mobiliário', BuildingElementProxy: 'Elemento genérico', FlowSegment: 'Trecho de rede', FlowFitting: 'Conexão', FlowTerminal: 'Terminal', FlowController: 'Controle de rede', PipeSegment: 'Tubo', PipeFitting: 'Conexão de tubo', DuctSegment: 'Duto', DuctFitting: 'Conexão de duto', CableCarrierSegment: 'Eletrocalha', ReinforcingBar: 'Armadura', Site: 'Terreno', Building: 'Edificação', BuildingStorey: 'Pavimento', Project: 'Projeto', Space: 'Ambiente', ElementAssembly: 'Conjunto', SanitaryTerminal: 'Louça sanitária', LightFixture: 'Luminária' };
const LOW = Object.fromEntries(Object.entries(PT).map(([k, v]) => ['ifc' + k.toLowerCase(), v]));
const OWN = new Set(['Peça', 'Conjunto', 'Bloco', 'Camada', 'Sólido', 'Malha']);
const cls = t => { const p = LOW[t.toLowerCase()]; return p || OWN.has(t) ? T(p || t) : t.replace(/^ifc/i, ''); };

const v = new Viewer($('#view'));
const history = []; // apagamentos, para desfazer
const docs = new Map(); // dados de cada modelo, fora a parte 3D
let seq = 0, projectPath = null, views = [], loading = 0, dirty = false;
window.__v = v; window.__docs = docs;

try { const u = localStorage.getItem('unidade'); if (['m', 'cm', 'mm', 'pol', 'frac'].includes(u)) unit.k = u; } catch { /* sem preferência salva */ }
function setUnit(k) { unit.k = k; try { localStorage.setItem('unidade', k); } catch { /* vale só para esta sessão */ } paintModels(); paintMeasures(); paintPlanes(); paintUnits(); paintMover(); co.paintClash(); if (v.selection.size) selected(true); v.redraw(); }
const unitBox = () => el('div', { className: 'seg', role: 'group', ariaLabel: T('Unidade das medidas') }, ...[['mm', 'mm', T('Milímetros')], ['cm', 'cm', T('Centímetros')], ['m', 'm', T('Metros')], ['pol', nf(.75, 2) + '"', T('Polegadas decimais')], ['frac', '3/4"', T('Polegadas em fração, até 1/16')]].map(([k, t, tip]) => el('button', { textContent: t, title: tip, className: unit.k === k ? 'on' : '', onclick: () => setUnit(k) })));
const paintUnits = () => $('#unit').replaceChildren(unitBox());
const mark = (d = true) => { if (d !== dirty) { dirty = d; window.pc.dirty(d); } title(); };
const title = () => { document.title = (dirty ? '• ' : '') + (projectPath ? projectPath.split(/[\\/]/).pop() + ' – ' : '') + 'Laguna 3D View'; };
function toast(msg, bad = false) {
  const t = el('div', { className: 'toast' + (bad ? ' bad' : '') }, el('span', { textContent: msg }));
  t.append(el('button', { textContent: '×', ariaLabel: T('Fechar'), onclick: () => t.remove() }));
  $('#toasts').append(t); if (!bad) setTimeout(() => t.remove(), 9000);
}

/* ---------- barra ---------- */
const B = {};
const btn = (id, label, icon, fn, tip = label) => (B[id] = el('button', { title: tip, onclick: fn }, svg(icon), label));
const tool = t => v.setTool(v.tool === t ? 'select' : t);
const buildBar = () => $('#bar').replaceChildren(...[
  [btn('open', T('Abrir'), 'M3 19V6h6l2 2.5h9V19z|M12 11.5v5|M9.5 14h5', () => pickModels(), T('Abrir um ou vários IFC, STEP, DWG ou NWD (Ctrl+O)')), btn('proj', T('Projeto'), 'M3 19V6h6l2 2.5h9V19z', () => openProject(), T('Abrir projeto salvo')), btn('save', T('Salvar'), 'M4 4h13l3 3v13H4z|M8 4v5h7V4|M7 20v-7h10v7', () => save(), T('Salvar projeto (Ctrl+S)')), btn('exp', T('Exportar'), 'M4 12V4h10l5 5v11H4v-3|M14 4v5h5|M2 14.5h10|M9 11.5l3 3-3 3', () => exportDlg(), T('Juntar os modelos ou converter para IFC, STEP, DWG ou Navisworks'))],
  [btn('select', T('Selecionar'), 'M5 3l14 8-6 1.8L10 19z', () => v.setTool('select'), T('Selecionar (Esc)')), btn('dist', T('Distância'), 'M2.5 16.5l14-14 5 5-14 14z|M7 12l2.5 2.5|M10.5 8.5L12 10|M14 5l2.5 2.5', () => tool('dist'), T('Medir distância (D)')), btn('ang', T('Ângulo'), 'M20 19H4L15 5|M12 19a8 8 0 0 0-3-6.3', () => tool('ang'), T('Medir ângulo (G)')), btn('coord', T('Coordenada'), 'M12 3v18|M3 12h18|M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', () => tool('coord'), T('Ler X/Y/Z de um ponto (C)')), btn('clean', T('Limpar medidas'), 'M2.5 14.5l9-9 4 4-9 9z|M6 11l1.6 1.6|M9 8l1.6 1.6|M16 15l5 5|M21 15l-5 5', () => cleanMeasures(), T('Apagar todas as medidas da tela (M)')), btn('move', T('Mover'), 'M12 3v18|M3 12h18|M12 3l-2.5 2.5|M12 3l2.5 2.5|M12 21l-2.5-2.5|M12 21l2.5-2.5|M3 12l2.5-2.5|M3 12l2.5 2.5|M21 12l-2.5-2.5|M21 12l-2.5 2.5', () => tool('mover'), T('Mover ou girar só as peças selecionadas (V)')), btn('cut', T('Cortar'), 'M3 8l9-4 9 4-9 4z|M3 16l9 4 9-4|M2 12h20', e => cutMenu(e.currentTarget), T('Plano de corte (X) ou caixa de corte (B)'))],
  [btn('hide', T('Ocultar'), EYE_OFF, () => hideSel(), T('Ocultar seleção (H)')), btn('iso', T('Isolar'), 'M12 7l5 2.8v5L12 17.6 7 14.8v-5z|M3 7V3h4|M17 3h4v4|M21 17v4h-4|M7 21H3v-4', () => { v.isolate(); mark(); }, T('Mostrar só a seleção (I)')), btn('del', T('Apagar'), 'M4 7h16|M9 7V4h6v3|M6 7l1 13h10l1-13|M10 11v5|M14 11v5', e => delMenu(e.currentTarget), T('Apagar elementos antes de exportar (Delete)')), btn('undo', T('Desfazer'), 'M9 14L4 9l5-5|M4 9h10a6 6 0 0 1 0 12h-3', () => undo(), T('Desfazer a última ação de apagar (Ctrl+Z)')), btn('all', T('Mostrar tudo'), EYE, () => { v.showAll(); mark(); }, T('Mostrar tudo (T)'))],
  [btn('fit', T('Enquadrar'), 'M3 8V3h5|M16 3h5v5|M21 16v5h-5|M8 21H3v-5', () => v.fit(), T('Enquadrar a seleção ou tudo (F)')), btn('std', T('Vistas'), 'M12 3l8 4.5v9L12 21l-8-4.5v-9z|M4 7.5l8 4.5 8-4.5|M12 12v9', e => viewMenu(e.currentTarget)), btn('orto', T('Ortogonal'), 'M4 8h11v12H4z|M4 8l5-4h11l-5 4|M20 4v12l-5 4', () => { v.setOrtho(!v.ortho); sync(); }, T('Alternar perspectiva e ortogonal (O)')), btn('xray', T('Visual'), 'M12 3l8 4.5v9L12 21l-8-4.5v-9z|M4 7.5l8 4.5 8-4.5|M12 12v9|M8 5.3l8 4.5v4', e => styleMenu(e.currentTarget), T('Sombreado, arestas ou raio-X (E, R)'))],
  [btn('img', T('Imagem'), 'M3 6h4l2-2h6l2 2h4v13H3z|M12 9a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', async () => { const p = await window.pc.saveImage(await v.image()); if (p) toast(T('Imagem salva.')); }, T('Salvar a vista como imagem')), btn('help', T('Ajuda'), 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7|M12 16.8v.2', () => help()), btn('lang', T('Idioma'), 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M3 12h18|M12 3c3 3 3.5 6 3.5 9s-.5 6-3.5 9|M12 3c-3 3-3.5 6-3.5 9s.5 6 3.5 9', e => langMenu(e.currentTarget)), btn('about', T('Sobre'), 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M12 11v5.5|M12 7.5v.2', () => about(), T('Sobre este programa'))],
].map(g => el('div', { className: 'g' }, ...g)));
function sync() {
  const has = v.models.size > 0, sel = v.selection.size > 0;
  B.undo.disabled = !history.length; B.clean.disabled = !v.measures.length && !v.draft.length; for (const k of ['save', 'exp', 'del', 'select', 'dist', 'ang', 'coord', 'cut', 'move', 'all', 'fit', 'std', 'orto', 'xray', 'img']) B[k].disabled = !has;
  B.hide.disabled = B.iso.disabled = !sel; B.proj.disabled = B.open.disabled = loading > 0;
  for (const [k, t] of [['select', 'select'], ['dist', 'dist'], ['ang', 'ang'], ['coord', 'coord'], ['cut', 'corte'], ['move', 'mover']]) B[k].classList.toggle('on', has && v.tool === t);
  B.orto.classList.toggle('on', v.ortho); B.xray.classList.toggle('on', v.style !== 'sombra');
  $('#empty').hidden = has || loading > 0;
  let n = 0, k = 0, x = 0; for (const m of v.models.values()) { n += m.items.size - m.deleted.size; for (const e of m.hidden) if (!m.deleted.has(e)) k++; x += m.deleted.size; }
  $('#st').textContent = has ? [P(v.models.size, 'modelo', 'modelos'), P(n, 'elemento', 'elementos'), k && P(k, 'oculto', 'ocultos'), x && P(x, 'apagado', 'apagados')].filter(Boolean).join(', ') : '';
}
const cutMenu = at => menu(at, [[T('Caixa em todo o modelo'), () => newBox(false)], [T('Caixa na seleção'), () => newBox(true), !v.selection.size], [T('Plano pela face'), () => { showR('cortes'); tool('corte'); }], [T('Plano horizontal'), () => addCut([0, 0, -1])], [T('Plano em X'), () => addCut([-1, 0, 0])], [T('Plano em Y'), () => addCut([0, -1, 0])]]);
const viewMenu = at => menu(at, [['cima', T('De cima (planta)')], ['frente', T('Frente')], ['tras', T('Trás')], ['esquerda', T('Esquerda')], ['direita', T('Direita')], ['baixo', T('De baixo')], ['iso', T('Isométrica')]].map(([k, t]) => [t, () => v.view(k)]));
const STYLES = () => [['sombra', T('Sombreado')], ['arestas', T('Sombreado com arestas')], ['visiveis', T('Arestas visíveis')], ['ocultas', T('Arestas visíveis e ocultas')], ['raiox', T('Raio-X')]];
function setStyle(k) { v.setStyle(k); sync(); }
const styleMenu = at => menu(at, STYLES().map(([k, t]) => [(k === v.style ? '✓ ' : '') + t, () => setStyle(k)]));
function menu(at, list, right) {
  document.querySelector('.menu')?.remove(); const r = at.getBoundingClientRect(), m = el('div', { className: 'menu' });
  if (right) m.style.right = innerWidth - r.right + 'px'; else m.style.left = r.left + 'px'; m.style.top = r.bottom + 4 + 'px';
  for (const [t, fn, dis] of list) m.append(el('button', { textContent: t, disabled: !!dis, onclick: fn }));
  document.body.append(m); setTimeout(() => addEventListener('click', () => m.remove(), { once: true }));
}
/* ---------- apagar ---------- */
const SPACE = /^Ifc(Project|Site|Building|BuildingStorey|Space|SpatialZone|Facility.*|Bridge.*|Road.*|Railway.*)$/i;
function erase(sets) {
  sets = sets.map(([m, ids]) => [m.id, [...ids].filter(e => m.items.has(e) && !m.deleted.has(e))]).filter(x => x[1].length); if (!sets.length) { toast(T('Não há nada para apagar com essa opção.')); return; }
  const n = sets.reduce((s, x) => s + x[1].length, 0); for (const [id, ids] of sets) v.setDeleted(v.models.get(id), ids, true);
  history.push(sets); afterErase(); toast(T('{0}. Ctrl+Z desfaz. O arquivo original não muda.', P(n, 'elemento apagado', 'elementos apagados')));
}
function undo() { const sets = history.pop(); if (!sets) return;
  if (sets.edits) { const ds = new Set(); for (const [k, id, m] of sets.edits) { const d = docs.get(k); if (!d) continue; if (!d.edits) d.edits = new Map(); m.size ? d.edits.set(id, m) : d.edits.delete(id); ds.add(d); } afterEdit([...ds]); return; }
  if (sets.moves) { v.setMoveState(sets.moves); mark(); paintMover(); paintModels(); sync(); return; }
  if (sets.measures) { v.measures = [...sets.measures, ...v.measures]; v.redraw(); mark(); paintMeasures(); return; }
  for (const [id, ids] of sets) { const m = v.models.get(id); if (m) v.setDeleted(m, ids, false); } afterErase(); }
function restore(m) { v.setDeleted(m, [...m.deleted], false); for (let i = history.length - 1; i >= 0; i--) { if (history[i].measures || history[i].moves || history[i].edits) continue; history[i] = history[i].filter(x => x[0] !== m.id); if (!history[i].length) history.splice(i, 1); } afterErase(); }
function afterErase() { mark(); paintModels(); const q = $('#q').value, open = [...nodeOf.values()].filter(n => n.open && n.id != null).map(n => n.d.id + ':' + n.id); paintTree(open); if (q) { $('#q').value = q; search(); } selected(true); }
const eraseSel = () => { if (v.selection.size) erase([...v.selection].map(([id, s]) => [v.models.get(id), s])); };
const delMenu = at => menu(at, [[T('Seleção'), eraseSel, !v.selection.size], [T('Tudo o que está oculto'), () => erase([...v.models.values()].map(m => [m, m.visible ? m.hidden : m.items.keys()]))], [T('O que está fora da caixa de corte'), () => erase([...v.models.values()].map(m => [m, v.outsideBox(m)])), !v.box]]);
// Elementos sem geometria própria (conjuntos) saem junto quando todas as suas partes foram apagadas
function removed(m, gone = m.deleted) {
  const d = docs.get(m.id), out = [...gone]; if (m.step || !out.length) return out;
  const go = t => { const all = t.c.map(go), own = m.items.has(t.id), dead = own ? gone.has(t.id) : t.c.length > 0 && all.every(Boolean); if (dead && !own && t.id > 0 && !SPACE.test(d.els[t.id][0])) out.push(t.id); return dead; }; go(d.tree); return out;
}
const family = n => n.replace(/ \[\d+\]$/, '').replace(/ \(\d+\)$/, '').replace(/:\d+$/, '');
// Área da peça: distingue corpos sem nome próprio, que só o formato identifica
function shape(m, id) {
  let a = 0, n = 0; for (const [c, st, k] of m.items.get(id)) { n += k; for (let i = st; i < st + k; i += 3) { const [p, q, r] = [0, 1, 2].map(j => c.idx[i + j] * 3), u = [0, 1, 2].map(j => c.pos[q + j] - c.pos[p + j]), w = [0, 1, 2].map(j => c.pos[r + j] - c.pos[p + j]); a += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; } }
  return [n, a];
}
function same(d, id) {
  const [t, n] = d.els[id], map = new Map(), f = family(n), loose = !n || / \[\d+\]$/.test(n), ref = loose && shape(v.models.get(d.id), id);
  for (const m of v.models.values()) {
    const e = docs.get(m.id).els, l = [...m.items.keys()].filter(i => {
      if (v.off(m, i) || e[i][0] !== t || family(e[i][1]) !== f) return false; if (!loose) return true;
      if (m.items.get(i).reduce((s, p) => s + p[2], 0) !== ref[0]) return false; return Math.abs(shape(m, i)[1] - ref[1]) < ref[1] * 1e-3;
    });
    if (l.length) map.set(m.id, new Set(l));
  }
  return map;
}

async function about() {
  const d = el('dialog', { className: 'about' }, el('h2', { textContent: 'Laguna 3D View' }), el('p', { className: 'note', textContent: T('Versão {0}', await window.pc.version()) }), el('p', { textContent: T('Visualizador, medidor, conversor e verificador de interferências para modelos IFC, STEP, DWG e NWD. Funciona offline e sem login.') }),
    el('p', { className: 'by', textContent: T('Feito por Matheus Gonçalves Piccolo com Claude Code') }),
    el('p', {}, 'LinkedIn: ', el('a', { href: 'https://it.linkedin.com/in/matheus-goncalves-piccolo-48473a252', textContent: 'matheus-goncalves-piccolo', title: 'https://it.linkedin.com/in/matheus-goncalves-piccolo-48473a252', onclick: e => { e.preventDefault(); window.pc.link('linkedin'); } })),
    el('p', {}, T('Novas versões e avisos de erro:'), ' ', el('a', { href: 'https://github.com/Matheus-Piccolo/laguna-3d-view', textContent: 'github.com/Matheus-Piccolo/laguna-3d-view', title: 'https://github.com/Matheus-Piccolo/laguna-3d-view', onclick: e => { e.preventDefault(); window.pc.link('github'); } })),
    el('p', { className: 'note', textContent: T('Componentes de código aberto: web-ifc (MPL 2.0), OpenCASCADE e occt-import-js (LGPL 2.1), acadrust (MPL 2.0), NwcIO, three.js, three-mesh-bvh, fflate e Electron (MIT). Sem vínculo com a Autodesk.') }), el('button', { className: 'primary', textContent: T('Fechar'), onclick: () => d.close() }));
  d.onclose = () => d.remove(); document.body.append(d); d.showModal();
}
const langMenu = at => menu(at, Object.entries(LANGS).map(([k, [n]]) => [(k === lang() ? '✓ ' : '') + n, () => changeLang(k)]));
function changeLang(k) { setLang(k); try { localStorage.setItem('idioma', k); } catch { /* vale só para esta sessão */ } co.retitle(); paintStatic(); paintAll(); hint(); v.redraw(); }
function paintStatic() {
  document.documentElement.lang = loc(); window.pc.lang(lang()); buildBar();
  document.querySelectorAll('.tabs button').forEach(b => { b.textContent = T(b.dataset.t); });
  $('#q').placeholder = T('Buscar nome, classe, marca ou GlobalId'); $('#q').ariaLabel = $('#q').placeholder; $('#stage').dataset.drop = T('Solte os arquivos para abrir');
  $('#empty h1').textContent = T('Abra seus modelos'); $('#empty p').textContent = T('Escolha um ou vários arquivos IFC, STEP, DWG, NWD ou NWC, ou arraste-os para esta janela. Eles ficam no seu computador.'); $('#open0').textContent = T('Abrir modelos');
}
async function help() {
  const d = el('dialog', {}, el('h2', { textContent: T('Ajuda') }));
  const rows = [[T('Girar'), T('arrastar com o botão esquerdo')], [T('Deslocar a vista'), T('arrastar com o botão direito ou o do meio')], [T('Aproximar'), T('roda do mouse')], [T('Somar à seleção'), T('Ctrl + clique')], [T('Enquadrar elemento'), T('duplo clique')], [T('Atalhos'), T('D distância, G ângulo, C coordenada, M limpar medidas, V mover peças, X plano de corte, B caixa de corte, H ocultar, I isolar, Delete apagar, Ctrl+Z desfazer, T mostrar tudo, F enquadrar, O ortogonal, E arestas, R raio-X, Esc cancelar')]];
  d.append(el('table', {}, ...rows.map(([a, b]) => el('tr', {}, el('td', { textContent: a }), el('td', { textContent: b })))));
  d.append(el('p', { className: 'note', textContent: T('Os encaixes aparecem como quadrado (canto), triângulo (meio) e círculo (aresta).') }), el('button', { className: 'primary', textContent: T('Fechar'), onclick: () => d.close() }));
  d.onclose = () => d.remove(); document.body.append(d); d.showModal();
}
const tabs = (host, list) => {
  const show = k => { for (const [id] of list) { $('#p-' + id).hidden = id !== k; host.querySelector(`[data-k=${id}]`).classList.toggle('on', id === k); } if (host.id === 'tabsL') { $('.search').hidden = k !== 'arvore'; if (k === 'arvore') reveal(); } };
  for (const [id, t] of list) { const b = el('button', { onclick: () => show(id) }); b.dataset.k = id; b.dataset.t = t; host.append(b); }
  return show;
};
const showL = tabs($('#tabsL'), [['modelos', 'Modelos'], ['arvore', 'Árvore'], ['vistas', 'Vistas salvas'], ['conjuntos', 'Conjuntos']]);
const showR0 = tabs($('#tabsR'), [['props', 'Propriedades'], ['medidas', 'Medidas'], ['cortes', 'Cortes'], ['clash', 'Interferências']]);
const showR = k => { showR0(k); if (k === 'cortes') paintPlanes(); };
const trash = fn => el('button', { textContent: '×', title: T('Excluir'), ariaLabel: T('Excluir'), onclick: fn });
const co = (window.__co = coordenar({ v, docs, el, $, cls, mark, toast, menu, trash, showR, applyView: w => applyView(w), getViews: { list: () => views, stamp: () => ({ cam: v.camState(), planes: planeState(), box: boxState(), vis: stamp(), style: v.style }) } }));

/* ---------- carregar ---------- */
async function pickModels() { if (loading) return; const f = await window.pc.pick('models'); if (f.length) await openFiles(f); }
async function openFiles(files) {
  const proj = files.find(f => /\.vifc$/i.test(f)); if (proj) return openProject(proj);
  const nwf = files.filter(f => /\.nwf$/i.test(f)); if (nwf.length) { toast(T('Um NWF só guarda ligações para outros arquivos. No Navisworks, salve como NWD e abra o NWD aqui.'), true); files = files.filter(f => !nwf.includes(f)); }
  const ok = files.filter(f => /\.(ifc|ifczip|stp|step|dwg|dxf|nwd|nwc)$/i.test(f));
  if (ok.length < files.length) toast(T('Só arquivos IFC, STEP, DWG, DXF, NWD e NWC são aceitos.'), true);
  await Promise.allSettled(ok.map(f => load(f)));
}
// Vários arquivos ao mesmo tempo: cada um lê no seu processo, mas entram na cena na ordem em que foram pedidos
const [NCPU, RAM] = window.__maquina || window.pc.machine, SLOTS = Math.max(1, Math.min(4, NCPU - 1, Math.floor(RAM / 4))), waiting = []; let busy = 0, turn = Promise.resolve();
function load(path, opt) {
  const id = 'm' + ++seq; docs.set(id, { id, path, name: path.split(/[\\/]/).pop(), p: 0, stage: 'na fila', reqs: new Map() }); loading++; paintModels(); sync();
  const before = turn; let free; turn = new Promise(r => (free = r)); return new Promise((ok, no) => { waiting.push({ run: threads => loadNow(id, path, opt, before, threads), ok, no, free }); setTimeout(pump); });
}
function pump() {
  while (busy < SLOTS && waiting.length) {
    // Os núcleos são divididos entre os arquivos que estão sendo lidos; cada processo precisa de memória
    const n = Math.min(SLOTS, busy + waiting.length), threads = Math.max(1, Math.min(Math.floor(Math.max(1, NCPU - 1) / n) || 1, Math.max(1, Math.floor((RAM - 2) / n / .7)), 16)), j = waiting.shift(); busy++;
    j.run(threads).then(j.ok, j.no).finally(() => { busy--; j.free(); pump(); });
  }
}
const isStep = p => /\.(stp|step)$/i.test(p), isDwg = p => /\.(dwg|dxf)$/i.test(p), isNav = p => /\.nw[dc]$/i.test(p);
async function readBytes(path) {
  const b = await window.pc.readModel(path); if (b[0] !== 0x50 || b[1] !== 0x4b) return b;
  const f = Object.values(unzipSync(b, { filter: f => /\.ifc$/i.test(f.name) }))[0];
  if (!f) throw E('não há arquivo .ifc dentro do .ifczip.'); return f;
}
async function loadNow(id, path, opt, before, threads) {
  const doc = docs.get(id); doc.stage = 'lendo o arquivo'; paintModels();
  try {
    const step = isStep(path), nav = isNav(path), dwg = isDwg(path), dxf = /dxf$/i.test(path), bytes = await readBytes(path);
    if (nav ? new TextDecoder('latin1').decode(bytes.subarray(0, 10)) !== '#LcUStream' : dwg ? !dxf && !/^AC1\d/.test(new TextDecoder('latin1').decode(bytes.subarray(0, 6))) : !new TextDecoder('latin1').decode(bytes.subarray(0, 2048)).includes('ISO-10303-21')) throw E('o conteúdo não é de um arquivo {0} válido.', nav ? 'NWD' : dwg ? 'DWG' : step ? 'STEP' : 'IFC');
    const chunks = [], w = (doc.worker = new Worker(nav ? 'worker-nwc.js' : dwg ? 'worker-dwg.js' : step ? 'worker-step.js' : 'worker.js'));
    const d = await new Promise((ok, no) => {
      w.onerror = e => no(e.message ? new Error(e.message) : E('falha ao ler o arquivo.'));
      w.onmessage = ({ data: m }) => {
        if (m.t === 'progress') { doc.p = m.p; doc.stage = m.stage === 'dados' ? 'lendo propriedades' : m.stage || 'montando a geometria'; progress(doc); }
        else if (m.t === 'chunk') chunks.push(m); else if (m.t === 'done') ok(m); else if (m.t === 'error') no(new Error(m.msg));
      };
      w.postMessage({ t: 'load', bytes, dxf, cores: threads, kind: nav && path.slice(-3).toUpperCase(), unit: opt?.unit || null, parts: window.__parts, wasm: new URL('./', location.href).href }, [bytes.buffer]);
    });
    w.onmessage = ({ data: m }) => { const r = doc.reqs.get(m.req); if (r) { doc.reqs.delete(m.req); r(m.t === 'props' ? m.data : null); } };
    if (!chunks.length) throw E('o arquivo não tem geometria 3D para mostrar.');
    doc.p = 1; doc.stage = 'montando a geometria'; await before; if (!docs.has(id)) throw E('leitura cancelada.');
    Object.assign(doc, d, { stage: null });
    if (d.lost && d.lost.length) toast(T('{0}: {1} sólidos não puderam ser lidos e ficaram de fora (handles {2}).', doc.name, N(d.lost.length), d.lost.map(x => x[1]).join(', ')), true);
    if (d.known === false && !opt) toast(T('{0} não informa a unidade; tratei como milímetros.', doc.name));
    const m = v.addModel(id, doc.name, chunks, d);
    if (nav) navNotes(doc, d, opt);
    if (opt) { m.off = opt.off || m.off; m.yup = !!opt.yup; m.rot3 = opt.rot3 || [0, 0, opt.rot || 0]; for (const [e, a] of opt.moves || []) if (m.items.has(e) && Array.isArray(a) && a.length === 16) v.setMove(m, e, new Matrix4().fromArray(a)); if (m.moves.size) v.settle(); if (Array.isArray(opt.edits) && opt.edits.length) { doc.edits = new Map(opt.edits.map(([e, x]) => [e, new Map(x)])); } if (/^#[0-9a-f]{6}$/i.test(opt.color)) v.setColor(m, opt.color); m.visible = opt.visible !== false; m.hidden = new Set((opt.hidden || d.hidden || []).filter(e => m.items.has(e))); m.deleted = new Set((opt.deleted || []).filter(e => m.items.has(e))); v.place(m); if (m.hidden.size || m.deleted.size) v.refreshHidden(m); v.applyMats(); }
    else {
      if (d.hidden && d.hidden.length) { m.hidden = new Set(d.hidden.filter(e => m.items.has(e))); v.refreshHidden(m); }
      if (m.far) toast(T('"{0}" abriu a {1} km dos outros modelos. As origens dos arquivos são diferentes: use Posição, na aba Modelos, para alinhar.', doc.name, nf(m.far / 1000, 1)), true);
      if (v.models.size === 1) v.view('iso'); else v.fit(false);
      mark();
    }
    return m;
  } catch (e) {
    doc.worker?.terminate(); docs.delete(id); const s = errText(e);
    toast(T('Não foi possível abrir "{0}": {1}', doc.name, /memory|alloc|bounds/i.test(s) ? T('faltou memória ou o arquivo está danificado.') : s), true); throw e;
  } finally { loading--; if (docs.get(id)?.edits) { const was = dirty; afterEdit([docs.get(id)], true); mark(was); } co.paintSets(); co.paintClash(); paintModels(); paintTree(); paintPlanes(); paintViews(); sync(); }
}
// Avisos e vistas salvas que vieram do Navisworks
function navNotes(doc, d, opt) {
  doc.unit = opt?.unit || null; if (opt) return;
  if (!d.unitKnown) toast(T('{0} não informa a unidade; abri como metros. Se o tamanho estiver errado, troque a unidade em Posição.', doc.name), true);
  if (d.noTree) toast(T('Não consegui ler a estrutura de {0}; as peças aparecem sem nome.', doc.name), true);
  if (d.badParts) toast(T('{0}: {1} malhas não puderam ser lidas e ficaram de fora.', doc.name, N(d.badParts)), true);
  for (const w of d.views || []) views.push({ name: w.name || T('Vista {0}', views.length + 1), cam: { p: w.p, q: w.q, ortho: w.ortho, viewH: w.h }, planes: [], box: null, vis: null });
}
async function reunit(d, u) { const m = v.models.get(d.id), opt = { off: m.off, rot3: m.rot3, yup: m.yup, color: m.color, visible: m.visible, hidden: [...m.hidden], deleted: [...m.deleted], edits: d.edits && [...d.edits].map(([e, x]) => [e, [...x]]), unit: u }; if (v.models.size === 1) { v.measures = []; v.ref = null; } docs.delete(d.id); d.worker.terminate(); v.removeModel(d.id); co.drop(); try { const n = await load(d.path, opt); docs.get(n.id).adj = true; v.fit(false); mark(); } catch { /* o aviso já apareceu */ } paintAll(); }
const progress = d => { const r = document.querySelector(`[data-m=${d.id}]`); if (r) { r.querySelector('i').style.width = d.p * 100 + '%'; r.querySelector('.sub').textContent = d.stage ? T(d.stage) : ''; } };
const eye = (off, fn) => el('button', { className: 'eye' + (off ? ' off' : ''), title: off ? T('Mostrar') : T('Ocultar'), onclick: e => { e.stopPropagation(); fn(); } }, svg(off ? EYE_OFF : EYE));

// Clique no cartão: seleciona o modelo inteiro (Ctrl soma); de novo, solta
const mark1 = id => { const m = v.models.get(id), s = v.selection.get(id); return !m || !s ? '' : v.whole(m, s) ? ' on' : ' part'; };
const markCards = () => document.querySelectorAll('#p-modelos .model').forEach(c => { c.className = 'model' + mark1(c.dataset.m); });
function pickModel(e, id) {
  const m = v.models.get(id); if (!m || e.target.closest('button,input,select,label,.adj,.pal')) return; const add = e.ctrlKey || e.metaKey, on = v.whole(m, v.selection.get(id)) && (add || v.selection.size === 1);
  const next = add ? new Map(v.selection) : new Map(); if (on) next.delete(id); else next.set(id, new Set([...m.items.keys()].filter(k => !m.deleted.has(k)))); v.setSelection(next);
}
function paintModels() {
  const box = $('#p-modelos'); box.replaceChildren();
  if (!docs.size) { box.append(el('p', { className: 'note', textContent: T('Os modelos abertos aparecem aqui. Você pode juntar quantos arquivos IFC, STEP, DWG e NWD quiser, como arquitetura, estrutura, instalações e equipamentos.') })); return; }
  for (const d of docs.values()) {
    const m = v.models.get(d.id), c = el('div', { className: 'model' + mark1(d.id), onclick: e => pickModel(e, d.id) }); c.dataset.m = d.id;
    if (!m) { c.append(el('b', { textContent: d.name }), el('div', { className: 'sub', textContent: d.stage ? T(d.stage) : '' }), el('div', { className: 'bar' }, el('i'))); box.append(c); progress(d); continue; }
    c.append(el('div', { className: 'top' }, eye(!m.visible, () => { m.visible = !m.visible; v.applyMats(); mark(); paintModels(); paintTree(); }), el('b', { textContent: d.name, title: d.path + '\n' + T('Clique para selecionar o modelo inteiro') })));
    if (m.moves.size) c.append(el('div', { className: 'sub' }, P(m.moves.size, 'peça movida', 'peças movidas') + ' ', el('button', { className: 'lk', textContent: T('Desfazer todas'), onclick: () => { const was = [...m.moves].map(([e, D]) => [m.id, e, D.clone()]); v.setMoveState(was.map(x => [x[0], x[1], null])); applyMove(null, was); paintModels(); } })));
    if (m.deleted.size) c.append(el('div', { className: 'sub' }, P(m.deleted.size, 'apagado', 'apagados') + ' ', el('button', { className: 'lk', textContent: T('Restaurar'), onclick: () => restore(m) })));
    const moved = m.rot3.some(Boolean) || m.yup || m.off.some(Boolean);
    c.append(el('div', { className: 'sub', textContent: `${d.schema}, ${P(m.items.size - m.deleted.size, 'elemento', 'elementos')}${m.geo ? T(', alinhado pela georreferência') : ''}${moved ? T(', reposicionado') : ''}` }));
    c.append(el('div', { className: 'acts' }, el('button', { className: 'line mv', textContent: T('Mover'), title: T('Mover ou girar o modelo inteiro com as setas'), onclick: () => { if (!m.visible) { m.visible = true; v.applyMats(); } v.setSelection(new Map([[d.id, new Set([...m.items.keys()].filter(k => !m.deleted.has(k)))]])); v.setTool('mover'); } }), el('button', { className: 'line', textContent: T('Posição'), onclick: () => { d.adj = !d.adj; d.pal = false; paintModels(); } }), el('button', { className: 'line cor', title: T('Pintar o modelo inteiro com uma cor'), onclick: () => { d.pal = !d.pal; d.adj = false; paintModels(); } }, el('i', { className: m.color ? '' : 'orig', style: m.color ? `background:${m.color}` : '' }), T('Cor')), el('button', { className: 'line', textContent: T('Fechar'), onclick: () => close(d.id) })));
    if (d.adj) {
      const inp = (t, get, set) => el('label', {}, t, el('input', { type: 'number', step: 'any', value: +get().toFixed(4), onchange: e => { set(Number(e.target.value) || 0); replace(m); } }));
      if (isNav(d.path)) c.append(el('label', { className: 'fld' }, el('span', { textContent: T('Unidade do arquivo') }), (() => { const s = el('select', { onchange: e => reunit(d, Number(e.target.value)) }, ...[[1, 'm'], [.01, 'cm'], [.001, 'mm'], [.3048, 'ft'], [.0254, 'in']].map(([k, t]) => el('option', { value: k, textContent: t }))); s.value = String({ m: 1, cm: .01, mm: .001, ft: .3048, in: .0254 }[d.srcUnit] || 1); return s; })()));
      c.append(el('label', { className: 'fld', style: 'margin-top:8px' }, el('span', { textContent: T('Eixo vertical') }), (() => { const s = el('select', { onchange: e => { m.yup = e.target.value === 'y'; replace(m); v.fit(false); } }, el('option', { value: 'z', textContent: T('Z (padrão)') }), el('option', { value: 'y', textContent: 'Y' })); s.value = m.yup ? 'y' : 'z'; return s; })()));
      c.append(el('div', { className: 'adj' }, ...['X', 'Y', 'Z'].map((a, i) => inp(T('Mover em {0} ({1})', a, unit.name), () => m.off[i] * unit.f, n => { m.off[i] = n / unit.f; })), ...['X', 'Y', 'Z'].map((a, i) => inp(T('Girar em {0} (graus)', a), () => m.rot3[i], n => { m.rot3[i] = n; })),
        el('button', { className: 'line', textContent: T('Alinhar por dois pontos'), onclick: () => { d.adj = true; v.setTool('alinhar'); } }), moved ? el('button', { className: 'line', textContent: T('Voltar à posição original'), onclick: () => { m.off = [0, 0, 0]; m.rot3 = [0, 0, 0]; m.yup = false; replace(m); } }) : null,
null));
    }
    if (d.pal) {
      const set = k => { v.setColor(m, k); mark(); paintModels(); };
      c.append(el('div', { className: 'pal' }, ...CORES.map(([k, c]) => [k, T(c)]).map(([k, t]) => el('button', { className: m.color === k ? 'sel' : '', title: t, ariaLabel: t, style: `background:${k}`, onclick: () => set(k) })),
        el('label', { className: 'line' }, T('Outra cor'), el('input', { type: 'color', value: m.color || '#e07b1f', oninput: e => { v.setColor(m, e.target.value); mark(); }, onchange: e => set(e.target.value) })),
        el('button', { className: 'line txt', textContent: T('Cores originais'), disabled: !m.color, onclick: () => set(null) })));
    }
    box.append(c);
  }
}
const CORES = [['#d64545', 'Vermelho'], ['#e07b1f', 'Laranja'], ['#e8b818', 'Amarelo'], ['#4c9f45', 'Verde'], ['#1fa39a', 'Turquesa'], ['#2f55c8', 'Azul'], ['#8450b8', 'Roxo'], ['#d6559c', 'Rosa'], ['#8a5a36', 'Marrom'], ['#7d8790', 'Cinza']];
function replace(m) { m.feats.clear(); v.place(m); mark(); paintModels(); }
function close(id) {
  const d = docs.get(id); d.worker?.terminate(); docs.delete(id); v.removeModel(id); v.setTool('select'); co.drop();
  if (!v.models.size) { co.reset(); views = []; projectPath = null; history.length = 0; mark(false); } else mark();
  v.emit('select'); paintAll();
}

/* ---------- árvore e busca ---------- */
let roots = [], nodeOf = new Map(), hits = null;
function makeTree(d) {
  const m = v.models.get(d.id);
  const alive = t => (m.items.has(t.id) && !m.deleted.has(t.id)) || t.c.some(alive) || (!t.c.length && !m.items.has(t.id));
  const mk = (t, parent) => {
    const e = d.els[t.id], n = { d, parent, id: t.id, open: false, kids: null, all: null };
    n.label = t.id === -1 ? T('Sem pavimento') : e ? e[1] || cls(e[0]) : d.name; n.kind = e ? cls(e[0]) : '';
    n.src = t; nodeOf.set(d.id + ':' + t.id, n);
    const live = m.deleted.size ? t.c.filter(alive) : t.c, leaves = live.filter(c => !c.c.length), rest = live.filter(c => c.c.length);
    n.kids = rest.map(c => mk(c, n));
    const by = new Map(); for (const c of leaves) { const k = cls((d.els[c.id] || [''])[0]); by.has(k) ? by.get(k).push(c) : by.set(k, [c]); }
    for (const [k, list] of [...by].sort((a, b) => a[0].localeCompare(b[0], lang()))) {
      const g = { d, parent: n, id: null, label: k, kind: '', open: false, count: list.length };
      g.kids = list.map(c => mk(c, g)); n.kids.push(g);
    }
    return n;
  };
  const r = mk(d.tree, null); r.label = d.name; r.kind = ''; r.open = true; r.model = m;
  for (let n = r; n && n.kids.length === 1 && n.kids[0].kids.length; n = n.kids[0]) n.open = true;
  return r;
}
const idsOf = n => { if (n.all) return n.all; const m = v.models.get(n.d.id), o = []; const go = k => { if (k.id != null && m.items.has(k.id) && !m.deleted.has(k.id)) o.push(k.id); k.kids.forEach(go); }; go(n); return (n.all = o); };
function paintTree(open) {
  roots = []; nodeOf = new Map(); hits = null; $('#q').value = '';
  for (const d of docs.values()) if (v.models.has(d.id)) { const r = makeTree(d); if (d.opened) for (const k of d.opened) { const n = nodeOf.get(d.id + ':' + k); if (n) n.open = true; } roots.push(r); }
  if (Array.isArray(open)) for (const k of open) { const n = nodeOf.get(k); if (n) n.open = true; }
  drawTree();
}
// Lista virtual: só cria as linhas visíveis, para aguentar modelos grandes
const pane = $('#p-arvore'); let flat = [];
function drawTree() {
  if (hits) return drawHits();
  flat = []; const go = (n, l) => { flat.push([n, l]); if (n.open) n.kids.forEach(k => go(k, l + 1)); }; roots.forEach(r => go(r, 0)); drawRows();
}
function drawRows(head) {
  const H = 25; let list = pane.querySelector('.list');
  if (!list) { pane.replaceChildren(el('div', { className: 'head' }), el('div', { className: 'list' })); list = pane.querySelector('.list'); list.style.position = 'relative'; }
  if (head !== undefined || !hits) pane.querySelector('.head').replaceChildren(...(head ? [head] : flat.length ? [] : [el('p', { className: 'note', textContent: T('A estrutura do projeto aparece aqui depois que você abrir um modelo.') })]));
  list.style.height = flat.length * H + 'px';
  const top = Math.max(0, pane.scrollTop - list.offsetTop), a = Math.max(0, Math.floor(top / H) - 5), b = Math.min(flat.length, a + Math.ceil(pane.clientHeight / H) + 12);
  list.replaceChildren(...flat.slice(a, b).map(([n, l], i) => {
    const m = v.models.get(n.d.id), ids = idsOf(n), set = v.selection.get(n.d.id), off = !m.visible || (ids.length > 0 && ids.every(e => m.hidden.has(e)));
    const r = el('div', { className: 'row' + (n.id != null && set?.has(n.id) ? ' sel' : ''), title: n.kind ? `${n.label} (${n.kind})` : n.label });
    Object.assign(r.style, { position: 'absolute', top: (a + i) * H + 'px', left: 0, right: 0, paddingLeft: l * 13 + 'px' });
    r.append(n.kids.length && !hits ? el('button', { className: 'tw', textContent: n.open ? '▾' : '▸', ariaLabel: n.open ? T('Recolher') : T('Expandir'), onclick: e => { e.stopPropagation(); n.open = !n.open; drawTree(); } }) : el('span', { className: 'tw' }));
    r.append(eye(off, () => { if (off) m.visible = true; v.setHidden(m, ids, !off); v.applyMats(); mark(); v.emit('visibility'); }), el('span', { className: 't', textContent: n.label }), el('span', { className: 'c', textContent: n.count ? N(n.count) : hits ? n.kind : '' }));
    r.onclick = e => { fromTree = true; if (ids.length) v.select(n.d.id, ids, e.ctrlKey); if (n.id > 0) props(n.d, n.id); };
    r.ondblclick = () => { if (ids.length) v.fit(); };
    return r;
  }));
}
let fromTree = false;
pane.addEventListener('scroll', () => drawRows()); new ResizeObserver(() => { if (!pane.hidden) drawRows(); }).observe(pane);
function reveal() {
  if (hits) { drawRows(); return; }
  const [id, set] = [...v.selection][0] || [], n = set && nodeOf.get(id + ':' + [...set][0]);
  if (!n) { drawTree(); return; }
  for (let p = n.parent; p; p = p.parent) p.open = true;
  drawTree(); const i = flat.findIndex(f => f[0] === n), y = i * 25;
  if (y < pane.scrollTop || y > pane.scrollTop + pane.clientHeight - 40) { pane.scrollTop = Math.max(0, y - pane.clientHeight / 2); drawRows(); }
}
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function search() {
  const q = norm($('#q').value.trim()); if (q.length < 2) { if (hits) { hits = null; pane.scrollTop = 0; drawTree(); } return; }
  hits = []; for (const d of docs.values()) { const m = v.models.get(d.id); if (m) for (const e of m.items.keys()) { const x = d.els[e]; if (x && !m.deleted.has(e) && norm(`${x[1]} ${x[0]} ${cls(x[0])} ${x[3]} ${x[2]}`).includes(q)) hits.push(nodeOf.get(d.id + ':' + e)); } }
  hits = hits.filter(Boolean); pane.scrollTop = 0; drawHits();
}
function drawHits() {
  flat = hits.map(n => [n, 0]); const map = () => { const s = new Map(); for (const n of hits) s.has(n.d.id) ? s.get(n.d.id).add(n.id) : s.set(n.d.id, new Set([n.id])); return s; };
  drawRows(el('div', { className: 'res' }, el('span', { textContent: hits.length ? P(hits.length, 'encontrado', 'encontrados') : T('Nenhum elemento encontrado. Tente parte do nome ou da classe.') }), ...(hits.length ? [el('button', { className: 'line', textContent: T('Selecionar todos'), onclick: () => v.setSelection(map()) }), el('button', { className: 'line', textContent: T('Isolar'), onclick: () => { v.isolate(map()); v.fit(false); mark(); } })] : [])));
}
let qt; $('#q').onkeydown = e => { if (e.key === 'Escape') { e.target.value = ''; search(); e.target.blur(); } };
$('#q').oninput = () => { clearTimeout(qt); qt = setTimeout(search, 180); };

/* ---------- propriedades ---------- */
let req = 0;
async function props(d, id) {
  const my = ++req, box = $('#p-props');
  const data = await new Promise(r => { d.reqs.set(my, r); d.worker.postMessage({ t: 'props', req: my, id, name: d.els[id]?.[1], loc: loc(), yn: [T('Sim'), T('Não')] }); });
  if (my !== req) return; box.replaceChildren();
  if (!data) { box.append(el('p', { className: 'note', textContent: T('Não foi possível ler as propriedades deste elemento.') })); return; }
  box.append(el('p', { className: 'note', textContent: d.name }));
  if (v.models.get(d.id).items.has(id)) { const eq = same(d, id), n = [...eq.values()].reduce((a, b) => a + b.size, 0); if (n > 1) box.append(el('div', { className: 'btns' }, el('button', { className: 'line', textContent: T('Selecionar os {0} iguais', N(n)), title: T('Mesma classe e mesmo nome'), onclick: () => v.setSelection(eq) }))); }
  // s.sys: títulos e rótulos do próprio programa; os do arquivo aparecem como estão
  const tag = a => (a === 'GlobalId' ? a : a.replace(/^(.*?)( \d+)?$/, (_, t, n) => T(t) + (n || ''))), item = v.models.get(d.id).items.has(id), ed = (d.edits && d.edits.get(id)) || new Map(), text = b => (b && b.m !== undefined ? fmtM(b.m) : b && b.k ? T(b.k) : String(b ?? ''));
  if (item) box.append(el('div', { className: 'btns' }, el('button', { className: 'line' + (editing ? ' on' : ''), textContent: editing ? T('Concluir edição') : T('Editar'), onclick: () => { editing = !editing; props(d, id); } }), ed.size ? el('button', { className: 'line', textContent: T('Desfazer edições'), onclick: () => { setProps([[d, id, null]]); } }) : null));
  if (editing && item) box.append(addForm(() => [[d, id]], data.filter(s => !s.sys || s.raw).map(s => s.name)));
  const cell = (key, val, can) => { const e = ed.get(key), now = e ?? val; if (!editing || !can) return el('td', { textContent: now, className: e !== undefined ? 'ed' : '', title: e !== undefined ? T('Editado. Valor original: {0}', val || '–') : '' });
    return el('td', {}, el('input', { type: 'text', value: now, ariaLabel: key[0] === '§' ? T(key.split(SEP)[1]) : key.split(SEP)[1], onchange: x => setProps([[d, id, key, x.target.value === val ? undefined : x.target.value]], true) })); };
  const used = new Set();
  for (const s of data) box.append(el('h3', { textContent: (s.sys ? T(s.name) : s.name) + (s.ofType ? T(' (do tipo)') : '') }), el('table', {}, ...s.rows.map(([a, b]) => { const key = (s.sys && !s.raw ? (s.name === 'Identificação' ? '§' : '§' + s.name) : s.name) + SEP + a, can = s.sys && !s.raw ? s.name === 'Identificação' && canEdit(d, a) : !(b && b.m !== undefined && s.sys); used.add(key); return el('tr', {}, el('td', { textContent: s.sys && !s.raw ? tag(a) : a }), cell(key, text(b), can)); }),
    ...[...ed].filter(([k]) => !used.has(k) && k.split(SEP)[0] === (s.sys && !s.raw ? '§' : s.name) && (!s.sys || s.name === 'Identificação')).map(([k]) => { used.add(k); const n = k.split(SEP)[1]; return el('tr', {}, el('td', { textContent: s.sys ? tag(n) : n }), cell(k, '', true)); })));
  const extra = new Map(); for (const [k] of ed) if (!used.has(k)) { const g = k.split(SEP)[0]; extra.has(g) ? extra.get(g).push(k) : extra.set(g, [k]); }
  for (const [g, ks] of extra) box.append(el('h3', { textContent: g }), el('table', {}, ...ks.map(k => el('tr', {}, el('td', { textContent: k.split(SEP)[1] }), cell(k, '', true)))));
}
/* edição: fica no projeto e nas exportações em IFC, NWD e NWC; o arquivo original não muda */
const SEP = '\u0001', BUILT = ['Nome', 'Descrição', 'Tipo do objeto', 'Marca']; let editing = false, lastAdd = ['', '', ''];
const canEdit = (d, a) => (/\.ifc(zip)?$/i.test(d.path) ? BUILT.includes(a) : a === 'Nome');
function editOf(d, id) { if (!d.edits) d.edits = new Map(); let m = d.edits.get(id); if (!m) d.edits.set(id, (m = new Map())); return m; }
// list: [documento, peça, chave, valor]; valor undefined volta ao original, chave null desfaz tudo da peça
function setProps(list, quiet) {
  const was = []; for (const [d, id, key, val] of list) { const m = editOf(d, id); was.push([d.id, id, new Map(m)]); if (key === null || key === undefined) m.clear(); else if (val === undefined) m.delete(key); else m.set(key, val); if (!m.size) d.edits.delete(id); }
  history.push(Object.assign([], { edits: was })); afterEdit([...new Set(list.map(x => x[0]))], quiet);
}
function afterEdit(ds, quiet) { for (const d of ds) { d.tab = null; if (!d.els0) d.els0 = new Map(); const ids = new Set([...(d.edits?.keys() || []), ...d.els0.keys()]); for (const id of ids) { const e = d.els[id], n = d.edits?.get(id)?.get('§' + SEP + 'Nome'); if (!e) continue; if (!d.els0.has(id)) d.els0.set(id, [e[1], d.names?.[id]]); const [a, b] = d.els0.get(id); e[1] = n ?? a; if (d.names) d.names[id] = n ?? b; } } mark(); sync(); paintTree([...nodeOf.values()].filter(n => n.open && n.id != null).map(n => n.d.id + ':' + n.id)); if (!quiet) selected(true); }
function addForm(targets, groups = []) {
  const inp = (i, ph, list) => { const e = el('input', { type: 'text', value: lastAdd[i], placeholder: ph, ariaLabel: ph, oninput: x => { lastAdd[i] = x.target.value; }, onkeydown: x => { if (x.key === 'Enter') go(); } }); if (list) e.setAttribute('list', list); return e; };
  const go = () => { const [g, n, val] = lastAdd.map(x => x.trim()); if (!n) { toast(T('Escreva o nome da propriedade.'), true); return; } const l = targets(); lastAdd = [g, '', '']; setProps(l.map(([d, id]) => [d, id, (g || T('Dados')) + SEP + n, val])); toast(T('Propriedade gravada em {0}.', P(l.length, 'elemento', 'elementos'))); };
  return el('div', { className: 'addp' }, el('h3', { textContent: T('Adicionar propriedade') }), el('datalist', { id: 'dlg' }, ...[...new Set(groups)].map(g => el('option', { value: g }))), inp(0, T('Grupo'), 'dlg'), inp(1, T('Nome da propriedade')), inp(2, T('Valor')), el('button', { className: 'primary', textContent: T('Gravar'), onclick: go }));
}
function selected(keep) {
  let n = 0, one = null; for (const [id, s] of v.selection) { n += s.size; one = [id, [...s][0]]; }
  const box = $('#p-props');
  if (n === 1) { if (keep !== true && $('#p-cortes').hidden && v.tool !== 'mover') showR('props'); props(docs.get(one[0]), one[1]); }
  else { req++; box.replaceChildren(el('p', { className: 'note', textContent: n ? T('{0} elementos selecionados. Use Ocultar, Isolar ou Apagar, ou selecione apenas um para ver as propriedades.', N(n)) : T('Clique em um elemento do modelo para ver as propriedades.') })); if (n) box.append(addForm(() => [...v.selection].flatMap(([k, s]) => [...s].map(e => [docs.get(k), e])))); }
  markCards(); paintMover(); if (!pane.hidden) { if (fromTree || !n) drawRows(); else reveal(); } fromTree = false; if (!$('#p-cortes').hidden) paintPlanes(); sync();
}
function hideSel() { if (v.selection.size) { v.hideSelection(); mark(); v.emit('visibility'); } }

/* ---------- mover peças ---------- */
let mv = { d: [0, 0, 0], ax: 2, g: 90 };
function applyMove(M, was = v.moveState(v.selection)) { if (M) { v.transform(v.selection, M); v.settle(); } history.push(Object.assign([], { moves: was })); mark(); paintMover(); paintModels(); sync(); }
const around = (c, ax, deg) => new Matrix4().makeTranslation(c).multiply(new Matrix4().makeRotationAxis(new Vector3().setComponent(ax, 1), deg * Math.PI / 180)).multiply(new Matrix4().makeTranslation(c.clone().negate()));
function paintMover() {
  const box = $('#mover'), on = v.tool === 'mover' || v.tool === 'moverp'; box.hidden = !on; if (!on) return; const n = [...v.selection.values()].reduce((s, x) => s + x.size, 0), any = v.moveState(v.selection).some(x => x[2]), all = [...v.selection].every(([id, s]) => v.whole(v.models.get(id), s)), what = !all ? P(n, 'elemento', 'elementos') : v.selection.size === 1 ? docs.get([...v.selection.keys()][0]).name : P(v.selection.size, 'modelo', 'modelos');
  box.replaceChildren(el('div', { className: 'mt' }, el('b', { textContent: n ? T('Mover {0}', what) : T('Mover peças') }), el('button', { textContent: '×', title: T('Fechar'), ariaLabel: T('Fechar'), onclick: () => v.setTool('select') })));
  if (!n) { box.append(el('p', { className: 'note', textContent: T('Clique nas peças no modelo (Ctrl para somar) ou escolha na Árvore. Para mover um modelo inteiro, clique no nome dele em Modelos. Depois arraste as setas.') })); return; }
  const inp = (t, val, set) => el('label', {}, t, el('input', { type: 'number', step: 'any', value: val, onchange: e => set(Number(e.target.value) || 0), onkeydown: e => { if (e.key === 'Enter') { set(Number(e.target.value) || 0); go(); } } })), go = () => { if (mv.d.some(Boolean)) applyMove(new Matrix4().makeTranslation(...mv.d)); };
  box.append(el('div', { className: 'row3' }, ...['X', 'Y', 'Z'].map((a, i) => inp(`${a} (${unit.name})`, +(mv.d[i] * unit.f).toFixed(4), x => { mv.d[i] = x / unit.f; }))), el('div', { className: 'btns' }, el('button', { className: 'line', textContent: T('Mover'), onclick: go }), el('button', { className: 'line', textContent: T('Por dois pontos'), onclick: () => v.setTool('moverp') })));
  const s = el('select', { ariaLabel: T('Eixo'), onchange: e => { mv.ax = +e.target.value; } }, ...['X', 'Y', 'Z'].map((a, i) => el('option', { value: i, textContent: T('Eixo {0}', a) }))); s.value = mv.ax; const spin = () => { if (mv.g % 360) applyMove(around(v.selCenter(), mv.ax, mv.g)); };
  box.append(el('div', { className: 'spin' }, s, el('input', { type: 'number', step: 'any', value: mv.g, ariaLabel: T('Graus'), title: T('Graus'), onchange: e => { mv.g = Number(e.target.value) || 0; }, onkeydown: e => { if (e.key === 'Enter') { mv.g = Number(e.target.value) || 0; spin(); } } }), el('button', { className: 'line', textContent: T('Girar'), onclick: spin })));
  if (any) box.append(el('button', { className: 'line', textContent: T('Voltar à posição original'), onclick: () => { const was = v.moveState(v.selection); v.setMoveState(was.map(x => [x[0], x[1], null])); applyMove(null, was); } }));
}
v.on.moving = (ax, d) => { $('#hint').hidden = false; $('#hint').textContent = `${'XYZ'[ax]} ${d >= 0 ? '+' : ''}${fmtM(d)}`; };
v.on.moved = was => { hint(); applyMove(null, was); };
v.on.movepts = d => { v.setTool('mover'); applyMove(new Matrix4().makeTranslation(d)); };

/* ---------- medidas, cortes e vistas ---------- */
const NAMES = { dist: 'Distância', ang: 'Ângulo', coord: 'Coordenada' };
function cleanMeasures() {
  if (v.measures.length) { history.push({ measures: v.measures }); v.measures = []; mark(); }
  v.draft = []; v.snap = null; hint(); v.redraw(); paintMeasures();
}
function paintMeasures() {
  sync();
  const box = $('#p-medidas'); box.replaceChildren(el('div', { className: 'unit' }, T('Unidade'), unitBox()));
  if (!v.measures.length) { box.append(el('p', { className: 'note', textContent: T('Use Distância, Ângulo ou Coordenada na barra e clique nos pontos do modelo.') })); return; }
  box.append(el('div', { className: 'btns' }, el('button', { className: 'line', textContent: T('Apagar todas'), onclick: () => cleanMeasures() })));
  v.measures.forEach((m, i) => {
    const t = [], p = m.pts;
    if (m.kind === 'dist') { const [dx, dy, dz] = [0, 1, 2].map(k => p[1][k] - p[0][k]); t.push(`ΔX ${fmtM(dx)}  ΔY ${fmtM(dy)}  ΔZ ${fmtM(dz)}`, T('Horizontal {0}', fmtM(Math.hypot(dx, dy)))); }
    if (m.kind === 'coord') { t.push(`X ${fmtN(p[0][0])}  Y ${fmtN(p[0][1])}  Z ${fmtN(p[0][2])}${unit.s}`); const g = v.toGeo(p[0]); if (g) t.push(`E ${nf(g[0])}  N ${nf(g[1])}  ${T('Cota')} ${nf(g[2])} m`, v.ref.map.crs); }
    const c = el('div', { className: 'card' }, eye(m.on === false, () => { m.on = m.on === false; v.redraw(); mark(); paintMeasures(); }), el('div', { className: 'm' }, el('div', { className: 'v', textContent: m.kind === 'coord' ? T(NAMES.coord) : `${T(NAMES[m.kind])} ${v.labels(m)[0]}` }), ...t.filter(Boolean).map(s => el('div', { className: 'd', textContent: s }))), trash(() => { v.measures.splice(i, 1); v.redraw(); mark(); paintMeasures(); }));
    c.onmouseenter = () => { m.hot = true; v.redraw(); }; c.onmouseleave = () => { delete m.hot; v.redraw(); }; box.append(c);
  });
}
function paintPlanes() {
  const box = $('#p-cortes'), has = v.models.size > 0; box.replaceChildren();
  const b = (t, fn, dis = !has) => el('button', { className: 'line', textContent: t, disabled: dis, onclick: fn });
  box.append(el('h3', { textContent: T('Caixa de corte') }));
  if (!v.box) box.append(el('div', { className: 'btns' }, b(T('Em todo o modelo'), () => newBox(false)), b(T('Na seleção'), () => newBox(true), !v.selection.size)), el('p', { className: 'note', textContent: T('Mostra só o que está dentro da caixa. Arraste as setas de cada face no modelo.') }));
  else {
    const k = v.box, all = v.bounds(), S = v.ref.origin, m = el('div', { className: 'm' });
    for (let ax = 0; ax < 3; ax++) for (const side of [0, 1]) {
      const get = () => (side ? k.max : k.min).getComponent(ax), lo = Math.min(all.min.getComponent(ax) - .05, get()), hi = Math.max(all.max.getComponent(ax) + .05, get());
      const val = el('span'), show = () => { val.textContent = fmtM(get() + S[ax]); }; show();
      const r = el('input', { type: 'range', min: lo, max: hi, step: 'any', value: get(), disabled: !k.on, ariaLabel: `${'XYZ'[ax]} ${side ? T('máx.') : T('mín.')}`, oninput: e => { v.moveFace(ax, side, Number(e.target.value)); show(); mark(); } });
      r.sync = () => { r.value = get(); show(); };
      m.append(el('label', { className: 'rng' }, el('span', { textContent: `${'XYZ'[ax]} ${side ? T('máx.') : T('mín.')}` }), r, val));
    }
    box.append(el('div', { className: 'card' }, eye(!k.on, () => { k.on = !k.on; v.applyPlanes(); mark(); paintPlanes(); }), m, trash(() => { v.box = null; v.applyPlanes(); mark(); paintPlanes(); })),
      el('div', { className: 'btns', style: 'margin-top:8px' }, b(k.grips ? T('Esconder alças') : T('Mostrar alças'), () => { k.grips = !k.grips; v.redraw(); paintPlanes(); }), b(T('Ajustar à seleção'), () => newBox(true), !v.selection.size), b(T('Recomeçar'), () => newBox(false)), b(T('Apagar o que está fora'), () => erase([...v.models.values()].map(m => [m, v.outsideBox(m)])))));
  }
  const add = (t, n) => b(t, () => addCut(n));
  box.append(el('h3', { textContent: T('Planos de corte') }), el('div', { className: 'btns' }, b(T('Pela face'), () => tool('corte')), add(T('Horizontal'), [0, 0, -1]), add(T('Em X'), [-1, 0, 0]), add(T('Em Y'), [0, -1, 0])));
  if (!v.planes.length) box.append(el('p', { className: 'note', textContent: T('Crie um plano e arraste o controle para movê-lo.') }));
  v.planes.forEach((k, i) => {
    const n = k.plane.normal, ax = Math.abs(n.z) > .999 ? 2 : Math.abs(n.x) > .999 ? 0 : Math.abs(n.y) > .999 ? 1 : -1, [lo, hi] = v.planeRange(k), info = el('div', { className: 'd' });
    const show = () => { const p = -k.plane.constant; info.textContent = ax < 0 ? T('Posição {0}', fmtM(p - lo)) : `${'XYZ'[ax]} = ${fmtM(p * n.getComponent(ax) + v.ref.origin[ax])}`; }; show();
    box.append(el('div', { className: 'card' }, eye(!k.on, () => { k.on = !k.on; v.applyPlanes(); mark(); paintPlanes(); }), el('div', { className: 'm' }, el('div', { className: 'v', textContent: ax === 2 ? T('Corte horizontal') : ax < 0 ? T('Corte pela face') : T('Corte em {0}', 'XY'[ax]) }), el('input', { type: 'range', min: lo, max: hi, step: 'any', value: -k.plane.constant, ariaLabel: T('Posição do corte'), oninput: e => { k.plane.constant = -Number(e.target.value); v.applyPlanes(); show(); mark(); } }), info),
      el('button', { className: 'line', textContent: T('Inverter'), onclick: () => { k.plane.negate(); v.applyPlanes(); mark(); paintPlanes(); } }), trash(() => { v.planes.splice(i, 1); v.applyPlanes(); mark(); paintPlanes(); })));
  });
}
const addCut = n => { v.addPlane(new Vector3(...n), v.visibleBox().getCenter(new Vector3())); v.emit('planes'); };
const newBox = sel => { v.setTool('select'); if (v.makeBox(sel)) v.emit('planes'); };
const boxState = () => v.box && { min: v.toWorld(v.box.min), max: v.toWorld(v.box.max), on: v.box.on, grips: v.box.grips };
const setBox = b => { v.box = b ? { min: v.toScene(b.min), max: v.toScene(b.max), on: b.on, grips: b.grips } : null; };
const planeState = () => v.planes.map(k => ({ n: k.plane.normal.toArray(), p: v.toWorld(k.plane.coplanarPoint(new Vector3())), on: k.on }));
const setPlanes = l => { v.planes = []; for (const k of l || []) { const i = v.addPlane(new Vector3(...k.n), v.toScene(k.p)); v.planes[i].on = k.on; } v.applyPlanes(); paintPlanes(); };
// Nas vistas e no projeto cada modelo é identificado pela ordem de abertura
const visState = () => [...v.models.values()].map(m => ({ on: m.visible, hidden: [...m.hidden] }));
const stamp = () => Object.fromEntries([...v.models.keys()].map(id => { const m = v.models.get(id); return [id, { on: m.visible, hidden: [...m.hidden] }]; }));
function applyView(w) {
  co.clear(); if (w.vis) for (const m of v.models.values()) { const s = w.vis[m.id]; if (s) { m.visible = s.on; m.hidden = new Set(s.hidden); } else { m.visible = false; } v.refreshHidden(m); }
  v.applyMats(); if (w.style && w.style !== v.style) setStyle(w.style); v.setCam(w.cam); setBox(w.box); setPlanes(w.planes); v.emit('visibility');
}
function paintViews() {
  const box = $('#p-vistas'); box.replaceChildren(el('div', { className: 'btns' }, el('button', { className: 'line', textContent: T('Salvar vista atual'), disabled: !v.models.size, onclick: () => { views.push({ name: T('Vista {0}', views.length + 1), cam: v.camState(), planes: planeState(), box: boxState(), vis: stamp(), style: v.style }); mark(); paintViews(); } }), views.length ? el('button', { className: 'line', textContent: T('Exportar BCF'), title: T('Vistas, comentários e imagens para abrir em outros programas de BIM'), onclick: () => co.viewsBcf() }) : null));
  if (!views.length) box.append(el('p', { className: 'note', textContent: T('Uma vista guarda a câmera, os cortes e o que está oculto.') }));
  views.forEach((w, i) => box.append(el('div', { className: 'card' }, el('div', { className: 'm' }, el('input', { type: 'text', value: w.name, ariaLabel: T('Nome da vista'), onchange: e => { w.name = e.target.value; mark(); } }), el('textarea', { rows: 1, value: w.note || '', placeholder: T('Comentário'), ariaLabel: T('Comentário'), onchange: e => { w.note = e.target.value; mark(); } })), el('button', { className: 'line', textContent: T('Abrir'), onclick: () => applyView(w) }), trash(() => { views.splice(i, 1); mark(); paintViews(); }))));
}

/* ---------- projeto ---------- */
async function save() {
  if (!v.models.size || loading) return;
  const order = [...v.models.keys()];
  const data = { app: 'Laguna 3D View', version: 1, ref: v.ref, cam: v.camState(), planes: planeState(), box: boxState(), style: v.style, measures: v.measures.map(({ kind, pts, on }) => ({ kind, pts, on })),
    models: visState().map((s, i) => { const m = v.models.get(order[i]); return { path: docs.get(order[i]).path, off: m.off, rot3: m.rot3, moves: [...m.moves].map(([e, D]) => [e, D.elements]), edits: docs.get(order[i]).edits?.size ? [...docs.get(order[i]).edits].map(([e, x]) => [e, [...x]]) : undefined, yup: m.yup, color: m.color || null, unit: docs.get(order[i]).unit || undefined, visible: s.on, hidden: s.hidden, deleted: [...m.deleted] }; }),
    views: views.map(w => ({ ...w, vis: w.vis && order.map(id => w.vis[id] || null) })), ...co.state(order) };
  try { const p = await window.pc.saveProject(projectPath, data); if (p) { projectPath = p; mark(false); title(); toast(T('Projeto salvo. Ele aponta para os arquivos originais, que continuam onde estão.')); } }
  catch (e) { toast(T('Não foi possível salvar o projeto nesse local.'), true); }
}
async function openProject(path) {
  if (loading) return;
  if (dirty && !confirm(T('O projeto atual tem alterações não salvas. Abrir outro mesmo assim?'))) return;
  if (!path) [path] = await window.pc.pick('project'); if (!path) return;
  let d; try { d = await window.pc.readProject(path); if (!Array.isArray(d.models) || !d.ref) throw 0; } catch { toast(T('Esse arquivo não é um projeto válido do Laguna 3D View.'), true); return; }
  for (const id of [...docs.keys()]) { docs.get(id).worker?.terminate(); docs.delete(id); v.removeModel(id); }
  v.setTool('select'); v.selection.clear(); history.length = 0; v.ref = d.ref; const ids = []; let lost = 0;
  const paths = []; for (const m of d.models) { let p = m.found; if (!p) { toast(T('Arquivo não encontrado: {0}. Indique onde ele está.', m.path)); [p] = await window.pc.pick('locate'); } paths.push(p); }
  for (const r of await Promise.allSettled(d.models.map((m, i) => (paths[i] ? load(paths[i], m) : Promise.reject(0))))) { if (r.status === 'fulfilled') ids.push(r.value.id); else { ids.push(null); lost++; } }
  if (!v.models.size) { v.ref = null; paintAll(); toast(T('Nenhum modelo do projeto pôde ser aberto.'), true); return; }
  v.measures = d.measures || []; setBox(d.box); setPlanes(d.planes);
  co.restore(d, ids);
  views = (d.views || []).map(w => ({ ...w, vis: w.vis && Object.fromEntries((w.vis || []).map((s, i) => [ids[i], s]).filter(([a, b]) => a && b)) }));
  if (d.style) setStyle(d.style); v.setCam(d.cam); projectPath = path; dirty = true; mark(false); if (lost) mark(); paintAll();
}

/* ---------- exportar e converter ---------- */
const stem = n => n.replace(/\.\w+$/, '');
function exportDlg() {
  if (!v.models.size || loading) return;
  const all = [...v.models.values()], painted = all.some(m => m.color), d = el('dialog', { className: 'exp' }, el('h2', { textContent: T('Exportar ou converter') }));
  const rad = (name, t, on) => { const r = el('input', { type: 'radio', name, checked: on, onchange: () => upd() }); return [r, el('label', {}, r, el('span', { textContent: t }))]; };
  const checks = all.map(m => el('input', { type: 'checkbox', checked: true, onchange: () => upd() })), cor = el('input', { type: 'checkbox', checked: true }), vis = el('input', { type: 'checkbox', onchange: () => upd() });
  const shown = m => m.visible && (!m.hidden.size || [...m.items.keys()].some(e => !v.off(m, e)));
  const [, ifcL] = rad('fmt', T('IFC: mantém propriedades, classes e geometria original'), true), [step, stepL] = rad('fmt', T('STEP: só a geometria, em faces planas, com nomes e cores'), false), [dwg, dwgL] = rad('fmt', T('DWG: malhas 3D para AutoCAD, com camadas e cores'), false), [nwd, nwdL] = rad('fmt', T('NWD: para o Navisworks, com árvore, cores e propriedades'), false), [nwc, nwcL] = rad('fmt', T('NWC: cache do Navisworks, para anexar no Manage ou Simulate'), false);
  const [, oneL] = rad('modo', T('Juntar tudo em um arquivo'), true), [two, twoL] = rad('modo', T('Dois arquivos: modelos IFC em um e STEP ou DWG em outro'), false), [each, eachL] = rad('modo', T('Um arquivo para cada modelo'), false);
  const modes = el('div', { className: 'sep' }, oneL, twoL, eachL), note = el('p', { className: 'note' });
  const picked = () => all.filter((m, i) => checks[i].checked && (!vis.checked || shown(m))), mixed = l => l.some(m => m.step) && l.some(m => !m.step);
  const upd = () => {
    const l = picked(); go.disabled = !l.length; modes.hidden = l.length < 2; twoL.hidden = !mixed(l);
    note.textContent = (step.checked ? T('No STEP, curvas viram faces planas e as propriedades não são levadas. ') + (l.reduce((n, m) => n + docs.get(m.id).tris, 0) > 100000 ? T('Este conjunto é muito detalhado: o arquivo pode passar de 50 MB e demorar para abrir em outros programas; marque só o necessário. ') : '') : dwg.checked ? T('No DWG, as peças saem como malhas, não como sólidos editáveis. ') : l.some(m => m.step) ? T('Peças STEP e DWG entram no IFC como elementos genéricos, com faces planas. ') : '') + (vis.checked ? T('Elementos ocultos não saem; os cortados saem inteiros. ') : T('Os modelos saem na posição em que estão na tela, inclusive elementos ocultos ou cortados. ')) + (l.some(m => m.deleted.size) ? T('Os elementos apagados não saem. ') : '') + T('Os originais não são alterados.');
  };
  d.append(...all.map((m, i) => el('label', {}, checks[i], el('span', { textContent: m.name }), el('small', { textContent: docs.get(m.id).schema }))), el('div', { className: 'sep' }, ifcL, stepL, dwgL, nwdL, nwcL), modes);
  d.append(el('label', { className: 'sep' }, vis, el('span', { textContent: T('Somente o que está visível') })));
  if (painted) d.append(el('label', {}, cor, el('span', { textContent: T('Levar as cores que escolhi para os modelos') })));
  const bar = el('div', { className: 'bar', hidden: true }, el('i')), msg = el('p', { className: 'err', hidden: true });
  const go = el('button', { className: 'primary', textContent: T('Exportar') }), no = el('button', { className: 'line', textContent: T('Cancelar'), onclick: () => d.close() });
  go.onclick = async () => {
    msg.hidden = true; const list = picked(), fmt = nwd.checked ? 'nwd' : nwc.checked ? 'nwc' : dwg.checked ? 'dwg' : step.checked ? 'step' : 'ifc', ext = '.' + fmt; go.disabled = true;
    const sets = list.length > 1 && each.checked ? list.map(m => [m]) : two.checked && mixed(list) ? [list.filter(m => !m.step), list.filter(m => m.step)] : [list], saved = [], notes = new Set();
    try {
      const dir = sets.length > 1 ? await window.pc.pickDir() : null;
      if (sets.length === 1 || dir) for (const l of sets) {
        const name = (l.length === 1 ? stem(l[0].name) + (sets.length === 1 && l[0].name.toLowerCase().endsWith(ext) ? T('-exportado') : '') : l.length === list.length ? T('modelos-juntos') : l[0].step ? T('steps-juntos') : T('ifcs-juntos')) + ext;
        const r = await exportSet(l, list, name, dir, fmt, painted && cor.checked, vis.checked, p => { bar.hidden = false; no.disabled = true; bar.firstChild.style.width = (saved.length + p) / sets.length * 100 + '%'; });
        if (!r) break; saved.push(r.path); r.notes.forEach(n => notes.add(n));
      }
      if (saved.length) { toast((saved.length > 1 ? T('{0} arquivos salvos em {1}.', saved.length, dir) : T('Arquivo salvo em {0}.', saved[0])) + ' ' + [...notes].join(' ')); d.close(); }
    } catch (e) { msg.hidden = false; msg.textContent = T('Não foi possível exportar: {0}', errText(e)) + (saved.length ? T(' Já salvos: {0}.', saved.map(p => p.split(/[\\/]/).pop()).join(', ')) : ''); }
    no.disabled = false; bar.hidden = true; upd();
  };
  d.oncancel = e => { if (no.disabled) e.preventDefault(); };
  upd(); d.append(note, bar, msg, el('div', { className: 'btns end' }, no, go)); d.onclose = () => d.remove(); document.body.append(d); d.showModal();
}
// group: tudo o que sai junto; dá o mesmo referencial a todos os arquivos, para que encaixem
async function exportSet(models, group, name, dir, fmt, colors, seen, progress) {
  const step = fmt === 'step', faces = fmt !== 'ifc', tabs = async m => { const d = docs.get(m.id); return Object.fromEntries([...(await co.table(d, p => progress(.3 * p)))].map(([k, r]) => [k, co.groups(r)])); };
  const gi = group.filter(m => !m.step), frame = gi.find(m => m.map) || gi[0] || group[0];
  const ifc = models.filter(m => !m.step), base = ifc.find(m => m.map) || ifc[0] || models[0], order = [base, ...models.filter(m => m !== base)];
  const fams = new Set(ifc.map(m => docs.get(m.id).schema.toUpperCase()).map(s => (s.startsWith('IFC2X') ? 'IFC2X3' : s.startsWith('IFC4X') ? 'IFC4X3' : 'IFC4')));
  const path = await window.pc.ifcBegin(name, [...docs.values()].map(d => d.path), dir); if (!path) return null;
  let ok = false; progress(0); const w = new Worker('worker-juntar.js');
  try {
    const list = [], move = [], notes = []; let shift = [0, 0, 0];
    if (step && v.ref.origin.some(x => Math.abs(x) > 10000)) { shift = v.ref.origin.slice(); notes.push(T('O modelo está longe da origem, o que programas de CAD não aceitam bem; no STEP ele foi deslocado em X {0}, Y {1} e Z {2} m.', nf(-shift[0], 0), nf(-shift[1], 0), nf(-shift[2], 0))); }
    for (const m of order) {
      const d = docs.get(m.id), gone = seen ? new Set([...m.deleted, ...[...m.hidden].filter(e => faces || !/^IfcSpace$/i.test(d.els[e][0]))]) : m.deleted, l = { name: m.name, T: v.exportT(m, frame), color: colors ? m.color || null : null }, label = id => (d.names && d.names[id]) || d.els[id][1] || cls(d.els[id][0]);
      if (faces) Object.assign(l, { origin: m.origin, chunks: m.chunks.map(({ pos, idx, col, items }) => ({ pos, idx, col, items })), skip: gone, weld: !!d.info, names: Object.fromEntries([...m.items.keys()].map(id => [id, label(id)])),
        layers: Object.fromEntries([...m.items.keys()].map(id => [id, d.info ? d.els[id][3] : `${stem(m.name)}${m.step ? '' : '_' + d.els[id][0].replace(/^ifc/i, '')}`])) });
      else if (m.step) { const t = isNav(d.path) || d.edits?.size ? await tabs(m) : null; l.parts = v.parts(m, label, d.info && (id => d.info[id]), t && (id => t[id]), gone); } else { l.bytes = await readBytes(d.path); l.remove = removed(m, gone); l.edits = d.edits ? [...d.edits].filter(([e]) => !gone.has(e)).map(([e, x]) => [e, [...x]]) : []; l.origin = m.origin; l.move = [...m.moves].filter(([e]) => !gone.has(e)).map(([e, D]) => [e, D.elements.slice()]); move.push(l.bytes.buffer); }
      if (/^nw/.test(fmt)) Object.assign(l, { tree: d.tree, els: d.els, tabs: await tabs(m) });
      list.push(l);
    }
    let q = Promise.resolve();
    const rep = await new Promise((yes, no) => {
      w.onerror = e => no(e.message ? new Error(e.message) : E('falha ao montar o arquivo.'));
      w.onmessage = ({ data: m }) => { if (m.t === 'progress') progress(m.p); else if (m.t === 'chunk') { q = q.then(() => window.pc.ifcChunk(m.c)); q.catch(no); } else if (m.t === 'done') q.then(() => yes(m.rep)); else no(new Error(m.msg)); };
      w.postMessage({ list, fmt, wasm: new URL('./', location.href).href, shift, fam: fams.size === 1 ? [...fams][0] : 'IFC4', fileName: path.split(/[\\/]/).pop() }, move);
    });
    if (step && rep.surfaces) notes.push(T('{0} corpos saíram como sólidos e {1} como superfícies, porque a malha deles não fecha.', N(rep.solids), N(rep.surfaces)));
    if (!/^(ifc|nw[cd])$/.test(fmt) && models.some(m => docs.get(m.id).edits?.size)) notes.push(T('As propriedades editadas só saem em IFC, NWD e NWC.'));
    if (rep.unmoved) notes.push(T('{0} peças movidas voltaram à posição original no IFC, porque estão presas a um grid.', N(rep.unmoved)));
    if (!faces && rep.converted.length) notes.push(T('Convertido de IFC2X3 para IFC4: {0}.', rep.converted.join(', ')));
    if (!faces && rep.dropped) notes.push(T('{0} registros sem equivalente no IFC4 ficaram de fora.', N(rep.dropped)));
    ok = true; return { path, notes };
  } finally { w.terminate(); await window.pc.ifcEnd(ok); }
}

/* ---------- eventos ---------- */
function paintAll() { co.paintSets(); co.paintClash(); paintModels(); paintTree(); paintMeasures(); paintPlanes(); paintViews(); paintUnits(); selected(); sync(); title(); }
v.cores = Math.max(1, Math.min(6, NCPU - 1)); v.on.edges = n => { document.body.classList.toggle('calc', n > 0); if (n) $('#st').textContent = T('calculando as arestas'); else sync(); };
v.on.select = k => { if (v.selection.size && co.active()) co.clear(); selected(k); if (!$('#p-conjuntos').hidden) co.paintSets(); };
v.on.visibility = () => { paintModels(); drawTree(); sync(); };
v.on.measures = () => { mark(); showR('medidas'); paintMeasures(); };
v.on.planes = () => { mark(); showR('cortes'); paintPlanes(); };
v.on.box = () => { mark(); document.querySelectorAll('#p-cortes .rng input').forEach(r => r.sync()); };
v.on.align = (m, d) => { m.off = [m.off[0] + d.x, m.off[1] + d.y, m.off[2] + d.z]; replace(m); v.setTool('select'); toast(T('"{0}" foi movido {1}.', m.name, fmtM(d.length()))); };
const HINT = { dist: ['Clique no primeiro ponto', 'Clique no segundo ponto'], ang: ['Clique no início do primeiro lado', 'Clique no vértice do ângulo', 'Clique no fim do segundo lado'], coord: ['Clique no ponto que quer ler'], corte: ['Clique na face por onde quer cortar'], moverp: ['Clique no ponto da peça que serve de referência', 'Clique onde esse ponto deve ficar'], alinhar: ['Clique em um ponto do modelo que vai se mover', 'Clique onde esse ponto deve ficar'] };
const hint = () => { const h = HINT[v.tool]; $('#hint').hidden = !h; if (h) $('#hint').textContent = T(h[v.draft.length]); };
v.on.tool = () => { hint(); sync(); paintMover(); }; v.on.draft = () => { hint(); sync(); };
v.on.hover = (p, kind) => {
  if (!p) { $('#coord').textContent = ''; return; } const g = v.toGeo(p);
  $('#coord').textContent = `${kind && kind !== 'face' ? T(kind) + '   ' : ''}X ${fmtN(p[0])}   Y ${fmtN(p[1])}   Z ${fmtN(p[2])}${unit.s}${g ? `   |   E ${nf(g[0])}   N ${nf(g[1])}   ${T('Cota')} ${nf(g[2])} m` : ''}`;
};
$('#open0').onclick = pickModels;
addEventListener('keydown', e => {
  if (e.ctrlKey && e.key.toLowerCase() === 'o') { e.preventDefault(); pickModels(); return; }
  if (e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); save(); return; }
  if (e.ctrlKey && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA/.test(e.target.tagName)) { e.preventDefault(); undo(); return; }
  if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== 'range' || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
  if (e.key === 'Escape') { if (v.draft.length) { v.draft = []; v.redraw(); hint(); } else if (v.tool !== 'select') v.setTool('select'); else if (co.active()) co.clear(); else v.select(null); return; }
  if (e.key === 'Delete') { eraseSel(); return; }
  if (v.models.size && e.key.toLowerCase() === 'x') { showR('cortes'); tool('corte'); return; }
  if (v.models.size && e.key.toLowerCase() === 'b') { newBox(v.selection.size > 0); return; }
  const k = { d: 'dist', g: 'ang', c: 'coord', m: 'clean', v: 'move', h: 'hide', i: 'iso', t: 'all', f: 'fit', o: 'orto' }[e.key.toLowerCase()];
  if (v.models.size && /^[er]$/i.test(e.key)) { const r = e.key.toLowerCase() === 'r'; setStyle(r ? (v.style === 'raiox' ? 'arestas' : 'raiox') : v.style === 'arestas' ? 'sombra' : 'arestas'); return; }
  if (k && !B[k].disabled) B[k].click();
});
let depth = 0;
addEventListener('dragenter', e => { e.preventDefault(); depth++; document.body.classList.add('drop'); });
addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; document.body.classList.remove('drop'); } });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); depth = 0; document.body.classList.remove('drop'); openFiles([...e.dataTransfer.files].map(f => window.pc.pathOf(f)).filter(Boolean)); });
window.__missing = missing; window.__lang = changeLang; window.__open = openFiles; window.__save = save;
{ let l = window.pc.system.slice(0, 2).toLowerCase(); try { l = localStorage.getItem('idioma') || l; } catch { /* usa o do sistema */ } setLang(LANGS[l] ? l : 'en'); }
paintStatic(); showL('modelos'); showR('props'); v.setTool('select'); paintAll();
window.pc.onOpen(openFiles);
window.pc.ready().then(f => f.length && openFiles(f));
