import { divisoria } from './divisoria.js';
import { peso } from './peso.js';
import { filtro } from './filtro.js';
import { atualiza } from './atualiza.js';
import { vazados } from './vazados.js';
import { unzipSync } from 'fflate';
import { Matrix4, Vector3, Box3, Quaternion } from 'three';
import { Viewer, fmtM, fmtN, fmtA, fmtV, unit } from './viewer.js';
import { coordenar } from './coordenar.js';
import { annotate, flatten, thumb } from './anotar.js';
import { makePdf } from './pdf.js';
import { Paged } from './disco.js';
import { escala } from './escala.js';
import { pontos } from './pontos.js';
import { revisao } from './revisao.js';
import { mostra } from './mostra.js';
import { VERT, letra, sinal, ordem, mostrado } from './eixos.js';
import { pesquisa } from './pesquisa.js';
import { gerente } from './gerente.js';
import { edicao2d } from './edicao2d.js';
import { podar, nivel, pecas, lotes } from './lotes.js';
import { previa } from './previa.js';
import { janelaAbrir } from './abrir.js';
import { strToU8 } from 'fflate';
import { retrato, casa, adapta } from './versao.js';
import { LANGS, lang, loc, setLang, T, N, P, E, errText, missing } from './idioma.js';

const $ = s => document.querySelector(s);
// O mesmo programa serve aos dois ambientes: modelos 3D e desenhos 2D, cada um na sua janela
const D2 = new URLSearchParams(location.search).get('modo') === '2d'; if (D2) document.body.dataset.modo = '2d'; const NOME = D2 ? 'Prosperus View 2D' : 'Prosperus View';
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
const OWN = new Set(['Linha', 'Polilinha', 'Arco', 'Círculo', 'Elipse', 'Spline', 'Texto', 'Cota', 'Hachura', 'Preenchimento', 'Chamada', 'Ponto', 'Peça', 'Conjunto', 'Bloco', 'Camada', 'Sólido', 'Malha']);
const cls = t => { const p = LOW[t.toLowerCase()]; return p || OWN.has(t) ? T(p || t) : t.replace(/^ifc/i, ''); };

const v = new Viewer($('#view')); if (D2) { v.flat = true; v.setOrtho(true); let esc = true; try { esc = localStorage.getItem('fundo2d') !== 'claro'; } catch { /* preto, como no AutoCAD */ } v.setDark(esc); }
const history = []; // apagamentos, para desfazer
const docs = new Map(); // dados de cada modelo, fora a parte 3D
let seq = 0, projectPath = null, views = [], shots = [], loading = 0, dirty = false;
window.__v = v; window.__docs = docs;

try { const u = localStorage.getItem('unidade'); if (['m', 'cm', 'mm', 'pol', 'frac', 'pe', 'pefrac'].includes(u)) unit.k = u; } catch { /* sem preferência salva */ }
function setUnit(k) { unit.k = k; try { localStorage.setItem('unidade', k); } catch { /* vale só para esta sessão */ } paintModels(); paintMeasures(); paintPlanes(); paintUnits(); paintMover(); co.paintClash(); pes.pinta(); if (v.selection.size) selected(true); v.redraw(); }
const unitBox = () => el('div', { className: 'seg', role: 'group', ariaLabel: T('Unidade das medidas') }, ...[['mm', 'mm', T('Milímetros')], ['cm', 'cm', T('Centímetros')], ['m', 'm', T('Metros')], ['pol', nf(.75, 2) + '"', T('Polegadas decimais')], ['frac', '3/4"', T('Polegadas em fração, até 1/16')], ['pe', 'ft', T('Pés decimais')], ['pefrac', '5\'-6"', T('Pés e polegadas, até 1/16')]].map(([k, t, tip]) => el('button', { textContent: t, title: tip, className: unit.k === k ? 'on' : '', onclick: () => setUnit(k) })));
const paintUnits = () => $('#unit').replaceChildren(unitBox());
const mark = (d = true) => { if (d !== dirty) { dirty = d; window.pc.dirty(d); } title(); };
const title = () => { document.title = (dirty ? '• ' : '') + (projectPath ? projectPath.split(/[\\/]/).pop() + ' – ' : '') + NOME; };
// Registro técnico: só etapas, tamanhos e mensagens de erro. Nomes de arquivos viram "arquivo 1", e nada sai do computador sozinho
const diag = (what, x = {}) => { try { window.pc.diag(what, JSON.parse(clean1(JSON.stringify(x)))); } catch { /* o registro nunca atrapalha o uso */ } };
const known = new Map(); // nome -> apelido
function alias(path) { const n = path.split(/[\\/]/).pop(); if (!known.has(n)) known.set(n, `arquivo ${known.size + 1} ${(/\.\w+$/.exec(n) || [''])[0].toLowerCase()}`.trim()); return known.get(n); }
const clean1 = s => { for (const [n, a] of [...known].sort((x, y) => y[0].length - x[0].length)) { s = s.split(JSON.stringify(n).slice(1, -1)).join(a); const b = n.replace(/\.\w+$/, ''); if (b.length > 3) s = s.split(JSON.stringify(b).slice(1, -1)).join(a); } return s; };
// Texto que pode ir para um relato público: sem caminhos de pasta e sem nomes de arquivo
const limpa = s => JSON.parse(clean1(JSON.stringify(String(s)))).replace(/[A-Za-z]:[\\/][^"'\n]*|\\\\[^"'\n]*|(?:file:\/\/|\/(?:home|Users|mnt|media)\/)[^"'\n]*/g, '<…>').replace(/[^\s"'<>]+\.(ifc|ifczip|stp|step|dwg|dxf|nwd|nwc|nwf|sldprt|sldasm|ipt|iam|rvm|rvt|e57|las|laz|ply|pts|ptx|xyz|asc|vifc|pdf|csv|png|txt)\b/gi, '<…>.$1');
const heap = () => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : 0);
window.addEventListener('error', e => diag('erro', { msg: e.message, onde: `${(e.filename || '').split('/').pop()}:${e.lineno}:${e.colno}`, pilha: String(e.error?.stack || '').slice(0, 900) }));
window.addEventListener('unhandledrejection', e => diag('erro', { msg: String(e.reason?.message || e.reason).slice(0, 400), pilha: String(e.reason?.stack || '').slice(0, 900) }));
async function relata(erro = '') {
  const cru = await window.pc.relatoTexto(), txt = el('textarea', { className: 'cru', spellcheck: false, value: cru, ariaLabel: T('Dados técnicos') }), oq = el('textarea', { rows: 4, placeholder: T('O que você fez e o que aconteceu?'), value: erro ? T('Mensagem: {0}', limpa(erro)) + '\n' : '', ariaLabel: T('O que você fez e o que aconteceu?') }), d = el('dialog', { className: 'about relato' });
  const vai = async () => { const t = oq.value.trim(), dados = txt.value.trim(); try { await navigator.clipboard.writeText('```\n' + dados + '\n```'); } catch { toast(T('Não foi possível copiar os dados técnicos.'), 'alerta'); return; } const cab = dados.split('\n').slice(0, 6).join('\n'); await window.pc.relatoAbre((t.split('\n')[0] || T('Problema no Prosperus View')).slice(0, 90), [t, cab, T('Cole aqui os dados técnicos com Ctrl+V:')].filter(Boolean).join('\n\n') + '\n\n'); d.close(); toast(T('O GitHub abriu no navegador. Cole os dados técnicos com Ctrl+V no fim do texto e confirme o envio.')); };
  d.append(el('h2', { textContent: T('Relatar problema') }), el('p', { textContent: T('O relato fica público no GitHub, e é preciso ter uma conta lá. Não escreva nomes de clientes nem de projetos.') }), oq, el('p', { className: 'note', textContent: T('Dados técnicos que vão junto. Nomes de arquivos e pastas já foram retirados; confira e apague o que não quiser enviar.') }), txt,
    el('div', { className: 'btns end' }, el('button', { className: 'line', textContent: T('Cancelar'), onclick: () => d.close() }), el('button', { className: 'line', textContent: T('Salvar em arquivo'), onclick: () => saveLog() }), el('button', { className: 'primary', textContent: T('Copiar e abrir no GitHub'), onclick: vai })));
  d.onclose = () => d.remove(); d.addEventListener('keydown', e => e.stopPropagation()); document.body.append(d); d.showModal(); oq.focus();
}
async function saveLog() { const p = await window.pc.saveLog(); if (p) toast(T('Relatório salvo em {0}. Confira o conteúdo antes de enviar.', p)); }
// bad: true é erro (vermelho); 'alerta' é aviso, que não impediu nada (triângulo amarelo)
function toast(msg, bad = false) {
  const t = el('div', { className: 'toast' + (bad === 'alerta' ? ' alerta' : bad ? ' bad' : ''), role: bad ? 'alert' : 'status' }, bad === 'alerta' ? svg('M12 3.5L22 20.5H2z|M12 10v5|M12 17.6v.2') : null, el('span', { textContent: msg }));
  if (bad === true) t.append(el('button', { className: 'lk', textContent: T('Relatar'), onclick: () => relata(msg) }));
  t.append(el('button', { textContent: '×', ariaLabel: T('Fechar'), onclick: () => t.remove() }));
  $('#toasts').append(t); if (!bad) setTimeout(() => t.remove(), 9000); return t;
}

/* ---------- barra ---------- */
const B = {};
const btn = (id, label, icon, fn, tip = label) => (B[id] = el('button', { title: tip, onclick: fn }, svg(icon), label));
const tool = t => v.setTool(v.tool === t ? 'select' : t);
const SEMBARRA = D2 ? ['med', 'dist', 'traj', 'ang', 'area', 'vol', 'del'] : [], RODAPE = D2 ? ['fundo'] : [];
// 2D: na primeira linha o que se usa toda hora; o resto fica na segunda, com medir, encaixes e guias
const BARRA2D = [['Arquivo', 'amb', 'open', 'lote', 'conv', 'eSalvar', 'pub'], ['Selecionar', 'select', 'win'], ['Modificar', 'eMover', 'eCopiar', 'eGirar', 'eEscalar', 'eApagar', 'undo'], ['Desenhar', 'eTexto', 'eNota', 'eLinha', 'ePincel'], ['Visualizar', 'fit', 'find', 'hide', 'iso', 'all', 'comp'], ['', 'more']];
const BARRA3D = [['Arquivo', 'amb', 'open', 'proj', 'save', 'exp'], ['Selecionar', 'select', 'win', 'find', 'filtro'], ['Medir', 'dist', 'traj', 'ang', 'area', 'vol', 'coord', 'clean'], ['Anotar', 'pts', 'rev', 'img', 'gal'], ['Modificar', 'move', 'plan', 'scale', 'cut', 'uncut', 'del', 'undo'], ['Verificar', 'clash', 'boneco', 'tubos', 'peso'], ['Visualizar', 'hide', 'iso', 'all', 'fit', 'std', 'orto', 'xray'], ['Desempenho', 'eco'], ['', 'more']];
const FORA = new Set(D2 ? ['exp', 'move', 'plan', 'scale', 'cut', 'uncut', 'std', 'orto', 'xray', 'eco', 'clash', 'boneco', 'peso', 'filtro', 'tubos'] : ['fundo', 'comp', 'pub', 'med']);
const buildBar = () => { $('#bar').replaceChildren(...[
  [btn('amb', D2 ? T('Ambiente 3D') : T('Ambiente 2D'), D2 ? 'M12 3l8 4.5v9L12 21l-8-4.5v-9z|M4 7.5l8 4.5 8-4.5|M12 12v9' : 'M4 4h16v16H4z|M4 13h7v7|M11 4v5|M15 13h5', () => (D2 ? window.pc.abrir3d([]) : window.pc.lote.abrir([])), D2 ? T('Ir para a janela dos modelos 3D') : T('Ir para a janela dos desenhos 2D: ver, medir, PDF em lote e conversão de DWG')), btn('open', T('Abrir'), 'M3 19V6h6l2 2.5h9V19z|M12 11.5v5|M9.5 14h5', () => pickModels(), T('Abrir um ou vários IFC, STEP, DWG, NWD, SolidWorks, Revit ou RVM (Ctrl+O)')), btn('proj', T('Projeto'), 'M3 19V6h6l2 2.5h9V19z', () => openProject(), T('Abrir projeto salvo')), btn('save', T('Salvar'), 'M4 4h13l3 3v13H4z|M8 4v5h7V4|M7 20v-7h10v7', () => save(), T('Salvar projeto (Ctrl+S)')), btn('exp', T('Exportar'), 'M4 12V4h10l5 5v11H4v-3|M14 4v5h5|M2 14.5h10|M9 11.5l3 3-3 3', () => exportDlg(), T('Juntar os modelos ou converter para IFC, STEP, DWG ou Navisworks'))],
  [btn('select', T('Selecionar'), 'M5 3l14 8-6 1.8L10 19z', () => v.setTool('select'), T('Selecionar (Esc)')), btn('win', T('Janela'), 'M4 4h2M9 4h2M14 4h2M4 4v2M4 9v2M4 14v2M4 17h5M17 4v3|M11 10l9 4-4 1.3L14.5 19z', () => tool('janela'), T('Selecionar por janela, como nos CADs (J)')), btn('find', T('Pesquisar'), 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z|M15.5 15.5L21 21', () => pesq.toggle(), T('Pesquisar nos metadados e destacar no modelo (Ctrl+F)')), btn('filtro', T('Filtro'), 'M3 5h18l-7 8.500V20l-4-2v-4.500z', () => { showL('conjuntos'); $('#left').abre?.(); co.paintSets(); }, T('Filtrar por material, perfil, nome, cor, peso e outras propriedades')), btn('med', T('Medir'), 'M3 17L17 3l4 4L7 21z|M7 13l2 2|M10 10l3 3|M13 7l2 2', e => medMenu(e.currentTarget), T('Todas as medições: rápida, contínua, raio, ângulo e área')), btn('dist', T('Distância'), 'M2.5 16.5l14-14 5 5-14 14z|M7 12l2.5 2.5|M10.5 8.5L12 10|M14 5l2.5 2.5', () => tool('dist'), T('Medir distância (M ou D)')), btn('traj', T('Trajeto'), 'M4 19l4-9 6 3 6-9|M4 17.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z|M8 8.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z|M14 11.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z|M20 2.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z', () => tool('poli'), T('Medir por vários pontos: total e cada trecho, para tubos com curvas e perímetros (K)')), btn('ang', T('Ângulo'), 'M20 19H4L15 5|M12 19a8 8 0 0 0-3-6.3', () => tool('ang'), T('Medir ângulo (G)')), btn('area', T('Área'), 'M4 18L7 5l12 3 1 11z|M9 13h6', () => tool('area'), T('Medir área e perímetro (A)')), btn('vol', T('Volume'), 'M12 3c4 0 7 1.2 7 2.7v12.6c0 1.5-3 2.7-7 2.7s-7-1.2-7-2.7V5.7C5 4.2 8 3 12 3z|M5 5.7c0 1.5 3 2.7 7 2.7s7-1.2 7-2.7', () => tool('volume'), T('Volume de um espaço: contorne a base e dê a altura')), btn('coord', T('Coordenada'), 'M12 3v18|M3 12h18|M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', () => tool('coord'), T('Ler X/Y/Z de um ponto (C)')), btn('pts', T('Pontos'), 'M7 21V4|M7 4l10 3.5L7 11|M3.5 21h7|M17 14v6|M14 17h6', e => pts.bar(e.currentTarget), T('Pontos e piquetes de locação (P)')), btn('rev', T('Revisar'), 'M4 4h16v11h-8l-4.5 4.5V15H4z|M12 6.8v3.4|M12 12.2v.2', e => rev.bar(e.currentTarget), T('Anotar no modelo: comentário, dúvida, alerta… (N)')), btn('clean', T('Limpar medidas'), 'M2.5 14.5l9-9 4 4-9 9z|M6 11l1.6 1.6|M9 8l1.6 1.6|M16 15l5 5|M21 15l-5 5', () => cleanMeasures(), T('Apagar todas as medidas da tela (Shift+M)')), btn('move', T('Mover'), 'M12 3v18|M3 12h18|M12 3l-2.5 2.5|M12 3l2.5 2.5|M12 21l-2.5-2.5|M12 21l2.5-2.5|M3 12l2.5-2.5|M3 12l2.5 2.5|M21 12l-2.5-2.5|M21 12l-2.5 2.5', () => tool('mover'), T('Mover ou girar só as peças selecionadas (V)')), btn('plan', T('Planta 2D'), 'M4 4h16v16H4z|M4 13h7v7|M11 4v5|M15 13h5', () => addPlan(), T('Colocar planta baixa no modelo…')), btn('scale', T('Escala'), 'M4 13h7v7H4z|M4 9V4h16v16h-5|M12 12l5-5|M13 7h4v4', e => scaleBar(e.currentTarget), T('Aumentar ou diminuir o modelo inteiro')), btn('cut', T('Cortar'), 'M3 8l9-4 9 4-9 4z|M3 16l9 4 9-4|M2 12h20', e => cutMenu(e.currentTarget), T('Plano de corte (X) ou caixa de corte (B)')), btn('uncut', T('Limpar cortes'), 'M3 7l8-3.5L19 7l-8 3.5z|M3 13l8 3.5 2-.9|M15 14l6 6|M21 14l-6 6', () => cleanCuts(), T('Apagar todos os planos e a caixa de corte (L)'))],
  [btn('hide', T('Ocultar'), EYE_OFF, () => hideSel(), T('Ocultar a seleção ou a peça embaixo do mouse (Tab). Shift+Tab traz de volta')), btn('iso', T('Isolar'), 'M12 7l5 2.8v5L12 17.6 7 14.8v-5z|M3 7V3h4|M17 3h4v4|M21 17v4h-4|M7 21H3v-4', () => { v.isolate(); mark(); }, T('Mostrar só a seleção (I)')), btn('del', T('Apagar'), 'M4 7h16|M9 7V4h6v3|M6 7l1 13h10l1-13|M10 11v5|M14 11v5', e => delMenu(e.currentTarget), T('Apagar elementos antes de exportar (Delete)')), btn('undo', T('Desfazer'), 'M9 14L4 9l5-5|M4 9h10a6 6 0 0 1 0 12h-3', () => undo(), T('Desfazer a última ação de apagar (Ctrl+Z)')), btn('all', T('Mostrar tudo'), EYE, () => { v.showAll(); mark(); }, T('Mostrar tudo (T)'))],
  [btn('fit', T('Enquadrar'), 'M3 8V3h5|M16 3h5v5|M21 16v5h-5|M8 21H3v-5', () => v.fit(), T('Enquadrar a seleção ou tudo (F)')), btn('std', T('Vistas'), 'M12 3l8 4.5v9L12 21l-8-4.5v-9z|M4 7.5l8 4.5 8-4.5|M12 12v9', e => viewMenu(e.currentTarget)), btn('orto', T('Ortogonal'), 'M4 8h11v12H4z|M4 8l5-4h11l-5 4|M20 4v12l-5 4', () => { v.setOrtho(!v.ortho); sync(); }, T('Alternar perspectiva e ortogonal (O)')), btn('xray', T('Visual'), 'M12 3l8 4.5v9L12 21l-8-4.5v-9z|M4 7.5l8 4.5 8-4.5|M12 12v9|M8 5.3l8 4.5v4', e => styleMenu(e.currentTarget), T('Sombreado, arestas ou raio-X (E, R)'))],
  [btn('fundo', T('Fundo'), 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M12 3v18|M12 8l6 6|M12 4l8 8|M12 13l4 5', () => { v.setDark(!v.dark); try { localStorage.setItem('fundo2d', v.dark ? 'escuro' : 'claro'); } catch { /* vale só agora */ } sync(); }, T('Fundo claro ou escuro')), btn('comp', T('Comparar'), 'M3 5h11v11H3z|M10 9h11v11H10z', e => d2.menuComp(e.currentTarget), T('Sobrepor dois desenhos para ver o que mudou')), btn('pub', T('PDF desta folha'), 'M5 3h9l5 5v13H5z|M14 3v5h5|M9 13h6|M9 17h6', () => d2.publica(), T('Levar o desenho para o PDF em lote'))],
  [btn('img', T('Imagem'), 'M3 6h4l2-2h6l2 2h4v13H3z|M12 9a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', () => capture(), T('Capturar a vista e anotar sobre a imagem')), btn('gal', T('Galeria'), 'M3 7h14v12H3z|M7 7V4h14v11h-4|M3 16l4-4 3 3 2-2 5 5', () => gallery(), T('Imagens capturadas: editar e exportar todas juntas')), btn('eco', 'EcoMemory', 'M7 7h10v10H7z|M10 3v4|M14 3v4|M10 17v4|M14 17v4|M3 10h4|M3 14h4|M17 10h4|M17 14h4|M10 14c0-2.6 1.4-4 4-4 0 2.6-1.4 4-4 4z', e => ecoMenu(e.currentTarget), T('Usa menos memória: a geometria fica no disco e só o que aparece na tela é carregado'))],
  [btn('clash', T('Interferências'), 'M3 8l6-3.5L15 8v7l-6 3.5L3 15z|M9 11.5l6-3.5 6 3.5V18l-6 3.5L9 18z', () => { showR('clash'); co.paintClash(); }, T('Encontrar peças que se atravessam ou ficam perto demais')), btn('peso', T('Peso'), 'M5 20h14l-2.500-10h-9z|M12 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6z|M12 13v4', () => pes.alterna(), T('Peso e baricentro da seleção, com biblioteca de materiais')), btn('tubos', T('Tubos vazados'), 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z|M12 7.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9z', () => tub.alterna(), T('Liga e desliga: tubos desenhados como barra maciça viram tubos com furo, pela espessura dos dados do arquivo')), btn('boneco', T('Pessoa'), 'M12 3a2.3 2.3 0 1 0 0 4.6A2.3 2.3 0 0 0 12 3z|M8 10h8v5.5h-1.5V21h-5v-5.5H8z', () => tool('boneco'), T('Colocar um boneco de 1,80 m para ter noção dos espaços'))],
  [btn('more', T('Mais'), 'M5 12h.1|M12 12h.1|M19 12h.1', e => moreMenu(e.currentTarget), T('Outros comandos'))],
].map(g => el('div', { className: 'g' }, ...g)));
  [btn('help', T('Ajuda'), 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7|M12 16.8v.2', () => help()), btn('lang', T('Idioma'), 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M3 12h18|M12 3c3 3 3.5 6 3.5 9s-.5 6-3.5 9|M12 3c-3 3-3.5 6-3.5 9s.5 6 3.5 9', e => langMenu(e.currentTarget)), btn('about', T('Sobre'), 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M12 11v5.5|M12 7.5v.2', () => about(), T('Sobre este programa'))];
  for (const k of [...FORA, ...SEMBARRA]) B[k].remove(); $('#cantos').replaceChildren(...RODAPE.map(k => { const b = B[k]; b.ariaLabel = b.textContent; [...b.childNodes].forEach(n => n.nodeType === 3 && n.remove()); return b; }));
  // Canto direito: idioma no tamanho dos outros; ajuda e sobre pequenos, um sobre o outro
  for (const k of ['lang', 'help', 'about']) { const b = B[k]; b.ariaLabel = b.textContent; b.lastChild.remove(); b.className = 'mini'; if (!b.title) b.title = b.ariaLabel; } $('#direita').replaceChildren(B.lang, B.help, B.about); B.lang.classList.add('dd');
  if (D2) { btn('lote', T('PDF em lote'), 'M7 3h8l4 4v11H7z|M15 3v4h4|M5 7v14h11|M10 12h6|M10 15h4', () => d2.ir('pdf'), T('Publicar ou imprimir muitas folhas de uma vez')); btn('conv', T('Converter'), 'M4 8h13l-3-3|M20 16H7l3 3', () => d2.ir('cv'), T('Converter a versão de vários DWG e DXF de uma vez')); for (const [k, ...x] of ed2.comandos()) btn(k, ...x); }
  // Cada grupo leva o nome da categoria embaixo
  $('#bar').replaceChildren(...(D2 ? BARRA2D : BARRA3D).map(([t, ...g]) => { const e = el('div', { className: 'g', role: 'group', ariaLabel: t ? T(t) : '' }, ...g.map(k => B[k])); if (t) { e.dataset.t = T(t); e.dataset.k = t; } if (g[0] === 'eco') B.eco.dataset.eco = ''; return e; }));
  // Pares pequenos, um sobre o outro, para caber tudo em uma linha
  for (const [a, b] of D2 ? [['amb', 'open'], ['lote', 'conv'], ['eSalvar', 'pub'], ['select', 'win'], ['eApagar', 'undo'], ['eMover', 'eCopiar'], ['eGirar', 'eEscalar'], ['eTexto', 'eNota'], ['eLinha', 'ePincel'], ['fit', 'find'], ['hide', 'iso'], ['all', 'comp']] : [['find', 'filtro'], ['coord', 'clean'], ['img', 'gal'], ['cut', 'uncut'], ['clash', 'boneco'], ['tubos', 'peso'], ['hide', 'iso']]) { const p = el('span', { className: 'pilha par' }); B[a].before(p); p.append(B[a], B[b]); }
  arruma();
};
// Ordem das categorias escolhida pela pessoa. A tachinha solta a barra para arrastar e prende de novo
const ORDK = 'ordem-' + (D2 ? '2d' : '3d'); let ordemB = (() => { try { const o = JSON.parse(localStorage.getItem(ORDK)); return o && typeof o === 'object' ? o : {}; } catch { return {}; } })(), solta = false;
// No 2D as categorias vêm de duas faixas (#bar e #fita): a posição é dada por order, para uma poder entrar no meio da outra
const nomeG = g => g.dataset.k || g.dataset.t || '', todosG = () => [...$('#bar').children, ...$('#fita').children].filter(nomeG), gruposB = () => todosG().sort((a, b) => (+a.style.order || 0) - (+b.style.order || 0));
const arruma = () => { const l = todosG(), o = Array.isArray(ordemB.barra) ? ordemB.barra : [], at = g => { const i = o.indexOf(nomeG(g)); return i < 0 ? 99 : i; }; l.map((g, i) => [g, at(g), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).forEach(([g], i) => { g.style.order = i + 1; }); };
const poeG = l => l.forEach((g, i) => { g.style.order = i + 1; });
function guardaOrdem() { ordemB = { barra: gruposB().map(nomeG) }; try { localStorage.setItem(ORDK, JSON.stringify(ordemB)); } catch { /* vale só agora */ } }
function prende(on) { solta = !on; $('#topo').classList.toggle('solta', solta); aplicaB(); if (solta) toast(T('Arraste as categorias para mudar a ordem. Clique na tachinha para fixar a barra.')); else fitBar(); }
function ordemPadrao() { ordemB = {}; try { localStorage.removeItem(ORDK); } catch { /* nada a apagar */ } buildBar(); sync(); if (D2) ed2.fita(); fitBar(); }
function arrastaG(e) {
  if (!solta || e.button) return; const g = e.target.closest?.('.g,.fg'); if (!g || !nomeG(g)) return; e.preventDefault(); e.stopPropagation(); const rola = $('#rola'); rola.setPointerCapture(e.pointerId); g.classList.add('leva');
  // Só troca depois do meio do vizinho, para a categoria não ficar pulando
  const move = ev => { const R = rola.getBoundingClientRect(); if (ev.clientX > R.right - 30) rola.scrollLeft += 12; else if (ev.clientX < R.left + 30) rola.scrollLeft -= 12; const l = gruposB(), i = l.indexOf(g), vai = (de, para) => { l.splice(de, 1); l.splice(para, 0, g); poeG(l); }; for (let j = 0; j < i; j++) { const q = l[j].getBoundingClientRect(); if (q.width && ev.clientX < q.left + q.width / 2) { vai(i, j); return; } } for (let j = l.length - 1; j > i; j--) { const q = l[j].getBoundingClientRect(); if (q.width && ev.clientX > q.left + q.width / 2) { vai(i, j); return; } } };
  const fim = () => { rola.removeEventListener('pointermove', move); g.classList.remove('leva'); guardaOrdem(); aplicaB(); }; rola.addEventListener('pointermove', move); rola.addEventListener('lostpointercapture', fim, { once: true });
}
$('#fita').arruma = arruma; $('#rola').addEventListener('pointerdown', arrastaG, true); $('#rola').addEventListener('click', e => { if (solta) { e.preventDefault(); e.stopPropagation(); } }, true); $('#rola').addEventListener('dblclick', e => { if (solta) e.stopPropagation(); }, true);
// Tudo em uma linha: o que não couber vai para o menu "Mais"
const EXTRA = D2 ? ['comp', 'iso', 'hide', 'all', 'eEscalar', 'eGirar', 'find', 'eLinha', 'ePincel', 'pub', 'eNota'] : ['coord', 'ang', 'undo', 'iso', 'hide', 'all', 'proj', 'scale', 'pts', 'std', 'eco', 'gal', 'uncut', 'clean', 'img', 'boneco', 'clash']; let tucked = [], barW = 0; for (let i = EXTRA.length; i--;) if (FORA.has(EXTRA[i]) || SEMBARRA.includes(EXTRA[i])) EXTRA.splice(i, 1);
// Antes de guardar um botão em "Mais", os vizinhos se empilham em pares pequenos
const APERTA = D2 ? [] : [['std', 'orto'], ['proj', 'save'], ['all', 'fit'], ['ang', 'area'], ['del', 'undo'], ['select', 'win'], ['move', 'plan'], ['pts', 'rev'], ['dist', 'traj'], ['amb', 'open']]; let pares = [];
const empilha = (a, b) => { const p = el('span', { className: 'pilha par' }); B[a].before(p); p.append(B[a], B[b]); pares.push(p); };
// Tamanho da barra: maior que 100% ela não se aperta mais e rola para os lados, com a barra de rolagem ou a roda do mouse
const ZB = [1, 1.15, 1.3, 1.5, 1.75]; let zoomB = (() => { try { const x = +localStorage.getItem('barra'); return ZB.includes(x) ? x : 1; } catch { return 1; } })();
const mudaB = d => { zoomB = ZB[Math.max(0, Math.min(ZB.length - 1, ZB.indexOf(zoomB) + d))]; try { localStorage.setItem('barra', zoomB); } catch { /* vale só agora */ } aplicaB(); fitBar(); }, aplicaB = () => { document.documentElement.style.setProperty('--barra', zoomB); let t = $('#tamb'); if (!t) { t = el('div', { id: 'tamb' }); $('#topo').prepend(t); $('#rola').addEventListener('wheel', e => { const b = $('#rola'); if (b.scrollWidth <= b.clientWidth) return; e.preventDefault(); b.scrollLeft += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; }, { passive: false }); } const dica = solta ? T('Fixar a barra') : T('Soltar a barra para mudar a ordem das categorias'), tacha = el('button', { className: 'tacha' + (solta ? ' solta' : ''), title: dica, ariaLabel: dica, ariaPressed: String(!solta), onclick: () => prende(solta) }, svg('M9 3h6|M10 3v6l-3 4h10l-3-4V3|M12 13v8'));
  t.replaceChildren(...(solta ? [el('button', { className: 'volta', title: T('Voltar à ordem original'), ariaLabel: T('Voltar à ordem original'), disabled: !Object.keys(ordemB).length, onclick: ordemPadrao }, svg('M9 14L4 9l5-5|M4 9h10a6 6 0 0 1 0 12h-3'))] : [el('button', { textContent: '+', title: T('Aumentar a barra de ferramentas'), ariaLabel: T('Aumentar a barra de ferramentas'), disabled: zoomB === ZB.at(-1), onclick: () => mudaB(1) }), el('button', { textContent: '−', title: T('Diminuir a barra de ferramentas'), ariaLabel: T('Diminuir a barra de ferramentas'), disabled: zoomB === 1, onclick: () => mudaB(-1) })]), tacha); };
function fitBar() {
  aplicaB();
  for (const p of pares) p.isConnected && p.replaceWith(...p.children); pares = [];
  const bar = $('#bar'), gs = [...bar.children], RESPIRO = 6, topo = $('#topo'), rola = $('#rola'); topo.style.setProperty('--folga', '0px'); topo.classList.remove('ap1', 'ap2', 'ap3');
  // Sobra de largura e quantas colunas de botões a dividem; os pares só se empilham quando falta respiro entre os botões
  const colunas = () => gs.filter(g => !g.hidden).reduce((n, g) => n + [...g.children].filter(c => !c.hidden).length, 0) + (D2 ? [...document.querySelectorAll('.fg')].reduce((n, g) => n + getComputedStyle(g).gridTemplateColumns.split(' ').length, 0) : 0);
  const sobra = () => { const u = D2 ? Math.max(0, ...todosG().map(g => g.getBoundingClientRect().right)) : bar.getBoundingClientRect().right; return u ? rola.getBoundingClientRect().right - u - rola.scrollLeft - 4 : 0; };
  const one = () => zoomB > 1 || sobra() >= colunas() * RESPIRO, tidy = () => { bar.querySelectorAll('.par').forEach(p => { p.hidden = [...p.children].every(b => b.hidden); }); gs.forEach(g => { g.hidden = [...g.children].every(b => b.hidden); }); };
  for (const k of ['pts', 'rev', 'cut', 'del', 'std', 'xray', 'eco', 'more', ...(D2 ? ['eNota'] : [])]) B[k].classList.add('dd');
  for (const k of EXTRA) B[k].hidden = false; B.more.hidden = true; tucked = []; tidy(); for (const [a, b] of APERTA) { if (one()) break; empilha(a, b); }
  syncMore();
  // Nomes mais longos, em alguns idiomas: a letra aperta um pouco antes de a barra precisar rolar
  if (zoomB === 1) for (const c of ['ap1', 'ap2', 'ap3']) if (sobra() < 0) { topo.classList.remove('ap1'); topo.classList.add(c); }
  // O que sobrar vira espaço igual entre todos os botões, até a barra encostar nos ícones da direita
  let folga = zoomB > 1 ? 3 : Math.max(0, Math.min(14, sobra() / colunas() / 2)); const poe = () => topo.style.setProperty('--folga', folga.toFixed(2) + 'px'); poe();
  if (zoomB === 1) for (let i = 0; i < 3 && folga > 0 && sobra() < 0; i++) { folga = Math.max(0, folga + (sobra() - 1) / colunas() / 2); poe(); }
}
const syncMore = () => B.more?.classList.toggle('on', tucked.some(k => B[k].classList.contains('on') && k !== 'eco'));
function moreMenu(at) { const l = tucked.slice().sort((a, b) => Object.keys(B).indexOf(a) - Object.keys(B).indexOf(b)); menu(at, l.map(k => [B[k].textContent, () => B[k].onclick({ currentTarget: at }), B[k].disabled])); [...document.querySelectorAll('.menu button')].forEach((b, i) => { b.prepend(B[l[i]].querySelector('svg').cloneNode(true)); b.classList.toggle('sel', B[l[i]].classList.contains('on')); }); }
{ const o = new ResizeObserver(() => { const w = $('#topo').clientWidth + ',' + (D2 ? todosG().reduce((n, g) => n + g.offsetWidth, 0) : 0); if (w !== barW) { barW = w; fitBar(); } }); for (const k of ['#topo', '#fita']) o.observe($(k)); }
function sync() {
  const has = v.models.size > 0, sel = v.selection.size > 0;
  B.find.disabled = !has; B.find.classList.toggle('on', pesq.isOpen()); B.pts.disabled = B.scale.disabled = B.rev.disabled = !has; B.rev.classList.toggle('on', has && v.tool === 'revisar'); B.scale.classList.toggle('on', has && v.tool === 'escala'); B.pts.classList.toggle('on', has && /^(ponto|piquete|eixo)$/.test(v.tool)); B.undo.disabled = !history.length; B.clean.disabled = !v.measures.length && !v.draft.length; B.uncut.disabled = !v.planes.length && !v.box; for (const k of ['save', 'exp', 'del', 'select', 'win', 'area', 'vol', 'dist', 'traj', 'ang', 'coord', 'cut', 'move', 'all', 'fit', 'std', 'orto', 'xray', 'img', 'clash', 'boneco', 'peso', 'filtro', 'tubos']) B[k].disabled = !has; B.tubos.classList.toggle('on', tub.on); if (!$('#p-conjuntos').hidden) co.contas(); B.peso.classList.toggle('on', pes.aberto());
  B.fundo.classList.toggle('on', !!v.dark); B.med.disabled = !has; B.med.classList.toggle('on', /^(rapida|poli|raio|linhas|objeto|menos)$/.test(v.tool)); B.comp.disabled = !has; B.pub.disabled = !has; B.comp.classList.toggle('on', !!d2?.comp); d2?.abas(); ed2?.camadas(); B.plan.disabled = loading > 0; B.exp.disabled = ![...v.models.values()].some(m => !m.plan && !m.boneco);
  B.hide.disabled = B.iso.disabled = !sel; ed2?.fita(); syncMore(); B.proj.disabled = B.open.disabled = loading > 0;
  for (const [k, t] of [['select', 'select'], ['win', 'janela'], ['dist', 'dist'], ['traj', 'poli'], ['ang', 'ang'], ['area', 'area'], ['vol', 'volume'], ['coord', 'coord'], ['cut', 'corte'], ['move', 'mover'], ['boneco', 'boneco']]) B[k].classList.toggle('on', has && v.tool === t);
  B.eco.classList.toggle('on', v.models.size ? [...v.models.values()].some(m => m.eco) : memo() === 'eco'); B.orto.classList.toggle('on', v.ortho); B.xray.classList.toggle('on', seen() !== 'sombra');
  $('#empty').hidden = has || loading > 0;
  let n = 0, k = 0, x = 0; for (const m of v.models.values()) { n += m.items.size - m.deleted.size; for (const e of m.hidden) if (!m.deleted.has(e)) k++; x += m.deleted.size; }
  $('#st').textContent = has ? [(D2 ? P(v.models.size, 'desenho', 'desenhos') : P(v.models.size, 'modelo', 'modelos')), P(n, 'elemento', 'elementos'), k && P(k, 'oculto', 'ocultos'), x && P(x, 'apagado', 'apagados')].filter(Boolean).join(', ') : '';
}
const cutMenu = at => menu(at, [[T('Caixa em todo o modelo'), () => newBox(false)], [T('Caixa na seleção'), () => newBox(true), !v.selection.size], [T('Plano pela face'), () => { showR('cortes'); tool('corte'); }], [T('Plano horizontal'), () => addCut([0, 0, -1])], [T('Plano em X'), () => addCut([-1, 0, 0])], [T('Plano em Y'), () => addCut([0, -1, 0])]]);
const setCompass = on => { v.compass = on; try { localStorage.setItem('cubo', on ? 'norte' : 'eixos'); } catch { /* vale só para esta sessão */ } v.redraw(); };
try { v.compass = localStorage.getItem('cubo') === 'norte'; } catch { /* começa com os eixos */ }
const cubeItems = () => [[(v.compass ? '' : '✓ ') + T('Cubo com eixos X, Y, Z'), () => setCompass(false)], [(v.compass ? '✓ ' : '') + T('Cubo com Norte, Sul, Leste, Oeste'), () => setCompass(true)], ...(D2 ? [] : [[(VERT.y ? '' : '✓ ') + T('Eixo Z na vertical (padrão)'), () => vertical(false)], [(VERT.y ? '✓ ' : '') + T('Eixo Y na vertical'), () => vertical(true)]])];
// Troca o eixo vertical de todos os modelos. Se eles giram juntos, medidas, pontos, anotações, cortes e vistas acompanham
function vertical(y) {
  if (VERT.y === y) return; const L = [...v.models.values()].filter(m => !m.plan && !m.boneco), vai = L.map(m => (y ? true : m.yup0 ?? !!docs.get(m.id).yup)), R = p => (y ? [p[0], -p[2], p[1]] : [p[0], p[2], -p[1]]);
  const junto = L.length > 0 && !v.ref?.map && ![...v.models.values()].some(m => m.plan) && L.every((m, i) => !!m.yup !== vai[i] && vai[i] === y && !m.rot3.some(Boolean)), box = boxState(), planos = planeState();
  if (y) for (const m of L) m.yup0 = !!m.yup; VERT.y = y; v.clashP = null;
  if (junto) {
    const q = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (y ? 1 : -1) * Math.PI / 2), cam = c => (c?.q && c.p ? { ...c, p: R(c.p), q: new Quaternion(...c.q).premultiply(q).toArray() } : c), caixa = b => { if (!b) return b; const s = R(b.min), t = R(b.max); return { ...b, min: s.map((x, i) => Math.min(x, t[i])), max: s.map((x, i) => Math.max(x, t[i])) }; }, plano = l => (l || []).map(k => ({ ...k, n: R(k.n), p: R(k.p) }));
    v.ref.origin = R(v.ref.origin); for (const m of L) m.off = R(m.off); for (const m of v.models.values()) if (m.boneco) { const at = docs.get(m.id).at, n = R(at.map((x, i) => x + m.off[i])); m.off = n.map((x, i) => x - at[i]); }
    for (const x of v.measures) { const topo = x.h && Viewer.normal(x).multiplyScalar(x.h).toArray().map((c, i) => c + x.pts[0][i]); x.pts = x.pts.map(R); if (topo) { const q = R(topo), n = Viewer.normal(x); x.h = Math.abs(x.h) * (q.reduce((s, c, i) => s + (c - x.pts[0][i]) * n.getComponent(i), 0) < 0 ? -1 : 1); } } v.marks = v.marks.map(k => ({ ...k, p: R(k.p), ...(k.q ? { q: R(k.q) } : {}) })); for (const n of v.notes) { n.p = R(n.p); n.cam = cam(n.cam); } views = views.map(w => ({ ...w, cam: cam(w.cam), box: caixa(w.box), planes: plano(w.planes) })); setBox(caixa(box)); setPlanes(plano(planos));
  }
  for (let i = history.length; i--;) { const h = history[i]; if (h.marks || h.measures || h.cuts || h.notes || h.scale) history.splice(i, 1); }
  L.forEach((m, i) => { m.yup = vai[i]; }); for (const m of v.models.values()) { m.feats.clear(); v.place(m); } if (v.models.size) { v.view('iso'); mark(); } paintAll(); v.redraw();
}
v.on.cubemenu = (x, y) => menu({ getBoundingClientRect: () => ({ left: x, right: x, top: y, bottom: y }) }, cubeItems());
const viewMenu = at => menu(at, [...[['cima', T('De cima (planta)')], ['frente', T('Frente')], ['tras', T('Trás')], ['esquerda', T('Esquerda')], ['direita', T('Direita')], ['baixo', T('De baixo')], ['iso', T('Isométrica')]].map(([k, t]) => [t, () => v.view(k)]), ...cubeItems()]);
const STYLES = () => [['sombra', T('Sombreado')], ['arestas', T('Sombreado com arestas')], ['visiveis', T('Arestas visíveis')], ['ocultas', T('Arestas visíveis e ocultas')], ['raiox', T('Raio-X')]];
function setStyle(k) { v.wantLines = true; v.setStyle(k); sync(); }
// O que está mesmo na tela: em modelo enorme as arestas podem estar desligadas
const seen = () => (v.lined && v.models.size && !v.okLines() ? 'sombra' : v.style);
const styleMenu = at => menu(at, STYLES().map(([k, t]) => [(k === seen() ? '✓ ' : '') + t, () => setStyle(k)]));
function menu(at, list, right) {
  document.querySelector('.menu')?.remove(); const r = at.getBoundingClientRect(), m = el('div', { className: 'menu' });
  if (right) m.style.right = innerWidth - r.right + 'px'; else m.style.left = r.left + 'px'; m.style.top = r.bottom + 4 + 'px';
  for (const [t, fn, dis] of list) m.append(el('button', { textContent: t, disabled: !!dis, onclick: fn }));
  document.body.append(m); const sobra = innerHeight - r.bottom - 10; if (sobra > 240) m.style.maxHeight = sobra + 'px'; const q = m.getBoundingClientRect(); if (q.bottom > innerHeight - 4) m.style.top = Math.max(4, r.top - q.height - 4) + 'px'; if (q.right > innerWidth - 4) { m.style.right = 'auto'; m.style.left = Math.max(4, innerWidth - q.width - 6) + 'px'; } setTimeout(() => addEventListener('click', () => m.remove(), { once: true }));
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
  if (sets.cad) { ed2.volta(sets.cad); return; }
  if (sets.moves) { v.setMoveState(sets.moves); mark(); ed2?.moveu(); paintMover(); paintModels(); sync(); return; }
  if (sets.tintas) { const m = v.models.get(sets.tintas.id); if (m) { v.setTintas(m, sets.tintas.was); if (sets.tintas.color !== undefined) v.setColor(m, sets.tintas.color); mark(); corV++; paintModels(); drawTree(); } return; }
  if (sets.supr) { for (const [id, ids, on] of sets.supr) { const m = v.models.get(id); if (m) v.setSupr(m, ids, !on); } afterErase(); v.emit('visibility'); return; }
  if (sets.material) { pes.volta(sets.material); sync(); return; }
  if (sets.vidros) { const m = v.models.get(sets.vidros.id); if (m) { v.setVidros(m, sets.vidros.was); mark(); corV++; drawTree(); } return; }
  if (sets.marks) { v.marks = sets.marks; v.redraw(); mark(); paintPts(); sync(); return; }
  if (sets.notes) { v.notes = sets.notes; v.redraw(); mark(); paintRev(); sync(); return; }
  if (sets.scale) { const { id, scale, off, more } = sets.scale, m = v.models.get(id); if (m) rescale(m, scale, 'origem').then(() => { m.off = off; replace(m); if (more) { v.measures = more.measures; v.marks = more.marks; v.notes = more.notes; paintPts(); paintRev(); setBox(more.box); setPlanes(more.planes); paintMeasures(); } v.fit(false); }, e => toast(errText(e), true)); return; }
  if (sets.cuts) { setBox(sets.cuts.box || boxState()); setPlanes([...sets.cuts.planes, ...planeState()]); v.redraw(); mark(); return; }
  if (sets.measures) { v.measures = [...sets.measures, ...v.measures]; v.redraw(); mark(); paintMeasures(); return; }
  for (const [id, ids] of sets) { const m = v.models.get(id); if (m) v.setDeleted(m, ids, false); } afterErase(); }
function restore(m) { v.setDeleted(m, [...m.deleted], false); for (let i = history.length - 1; i >= 0; i--) { if (history[i].scale && history[i].scale.id === m.id) { history.splice(i, 1); continue; } if (history[i].tintas || history[i].vidros || history[i].material || history[i].supr || history[i].marks || history[i].notes || history[i].scale || history[i].cuts || history[i].measures || history[i].moves || history[i].cad || history[i].edits) continue; history[i] = history[i].filter(x => x[0] !== m.id); if (!history[i].length) history.splice(i, 1); } afterErase(); }
function afterErase() { mark(); paintModels(); const q = $('#q').value, open = [...nodeOf.values()].filter(n => n.open && n.id != null).map(n => n.d.id + ':' + n.id); paintTree(open); if (q) { $('#q').value = q; search(); } selected(true); }
/* ---------- suprimir: como no SolidWorks, o componente continua na árvore, mas não conta para nada até ser reativado ---------- */
function suprime(sets, on) {
  sets = sets.map(([m, ids]) => [m.id, [...ids].filter(e => m.items.has(e) && !m.deleted.has(e) && m.supr.has(e) !== on), on]).filter(x => x[1].length); if (!sets.length) return;
  for (const [id, ids] of sets) v.setSupr(v.models.get(id), ids, on); history.push(Object.assign([], { supr: sets })); if (on) pes.mudou(); afterErase(); v.emit('visibility');
  const n = sets.reduce((s, x) => s + x[1].length, 0); toast(on ? T('{0}. Fica na árvore, riscado, e sai do peso, das interferências e das exportações. Ctrl+Z desfaz.', P(n, 'componente suprimido', 'componentes suprimidos')) : P(n, 'componente reativado', 'componentes reativados'));
}
const suprSel = () => { if (v.selection.size) suprime([...v.selection].map(([id, s]) => [v.models.get(id), s]), true); }, suprN = () => [...v.models.values()].reduce((n, m) => n + m.supr.size, 0), reativa = () => suprime([...v.models.values()].map(m => [m, m.supr]), false);
const eraseSel = () => { if (v.selection.size) erase([...v.selection].map(([id, s]) => [v.models.get(id), s])); };
const delMenu = at => menu(at, [[T('Seleção'), eraseSel, !v.selection.size], [T('Tudo o que está oculto'), () => erase([...v.models.values()].map(m => [m, m.visible ? m.hidden : m.items.keys()]))], [T('O que está fora da caixa de corte'), () => erase([...v.models.values()].map(m => [m, v.outsideBox(m)])), !v.box]]);
// Elementos sem geometria própria (conjuntos) saem junto quando todas as suas partes foram apagadas
// Num lote de IFC saem também os elementos sem geometria que pertencem a outros galhos
function removedLot(m, keep) { const d = docs.get(m.id), out = []; const go = (t, inside) => { inside ||= keep.has(t.id); const all = t.c.map(k => go(k, inside)), dead = !inside && all.every(Boolean); if (t.id > 0 && !SPACE.test(d.els[t.id]?.[0] || '') && (dead || (m.items.has(t.id) && !keep.has(t.id)))) out.push(t.id); return dead; }; go(d.tree, false); const has = new Set(out); for (const e of m.items.keys()) if (!keep.has(e) && !has.has(e)) out.push(e); return out; }
function removed(m, gone = m.deleted) {
  const d = docs.get(m.id), out = [...gone]; if (m.step || !out.length) return out;
  const go = t => { const all = t.c.map(go), own = m.items.has(t.id), dead = own ? gone.has(t.id) : t.c.length > 0 && all.every(Boolean); if (dead && !own && t.id > 0 && !SPACE.test(d.els[t.id][0])) out.push(t.id); return dead; }; go(d.tree); return out;
}
const family = n => n.replace(/ \[\d+\]$/, '').replace(/ \(\d+\)$/, '').replace(/:\d+$/, '');
// Área da peça: distingue corpos sem nome próprio, que só o formato identifica
function shape(m, id) {
  if (m.eco) return m.items.get(id).reduce((s, [c, , k, i]) => [s[0] + k, s[1] + c.info[i * 7 + 6]], [0, 0]);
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
  const d = el('dialog', { className: 'about' }, el('h2', { textContent: NOME }), el('p', { className: 'note', textContent: T('Versão {0}', await window.pc.version()) }), el('p', { textContent: T('Visualizador, medidor, conversor e verificador de interferências para modelos IFC, STEP, DWG, NWD e SolidWorks. Funciona offline e sem login.') }),
    el('p', { className: 'by', textContent: T('Feito por Matheus Gonçalves Piccolo com Claude Code') }),
    el('p', {}, 'LinkedIn: ', el('a', { href: 'https://it.linkedin.com/in/matheus-goncalves-piccolo-48473a252', textContent: 'matheus-goncalves-piccolo', title: 'https://it.linkedin.com/in/matheus-goncalves-piccolo-48473a252', onclick: e => { e.preventDefault(); window.pc.link('linkedin'); } })),
    el('p', {}, T('Novas versões e avisos de erro:'), ' ', el('a', { href: 'https://github.com/Matheus-Piccolo/prosperus-view', textContent: 'github.com/Matheus-Piccolo/prosperus-view', title: 'https://github.com/Matheus-Piccolo/prosperus-view', onclick: e => { e.preventDefault(); window.pc.link('github'); } })),
    await atu.sobre(), el('p', { className: 'rel' }, el('button', { className: 'line', textContent: T('Relatar problema…'), onclick: () => { d.close(); relata(); } }), el('span', { className: 'note', textContent: T('Traz só dados técnicos: versão, memória, placa de vídeo, etapas e mensagens de erro. Não leva nomes de arquivos nem dados do projeto, e nada é enviado sozinho.') })),
    el('p', { className: 'note', textContent: T('Componentes de código aberto: web-ifc (MPL 2.0), OpenCASCADE e occt-import-js (LGPL 2.1), acadrust (MPL 2.0), NwcIO, three.js, three-mesh-bvh, fflate e Electron (MIT). Sem vínculo com a Autodesk.') }), el('button', { className: 'primary', textContent: T('Fechar'), onclick: () => d.close() }));
  d.onclose = () => d.remove(); document.body.append(d); d.showModal();
}
const langMenu = at => menu(at, Object.entries(LANGS).map(([k, [n]]) => [(k === lang() ? '✓ ' : '') + n, () => changeLang(k)]));
function changeLang(k) { setLang(k); try { localStorage.setItem('idioma', k); } catch { /* vale só para esta sessão */ } co.retitle(); paintStatic(); paintAll(); hint(); v.redraw(); if (D2) d2.repinta(); }
function paintStatic() {
  document.documentElement.lang = loc(); document.dispatchEvent(new Event('idioma')); window.pc.lang(lang()); buildBar(); shotsN();
  document.querySelectorAll('main > .divi').forEach(d => { d.title = d.ariaLabel = T('Arraste para ajustar a largura. Clique duplo volta ao tamanho padrão.'); });
  document.querySelectorAll('#tabsL button,#tabsR button').forEach(b => { b.textContent = T(D2 ? { Modelos: 'Desenhos', Árvore: 'Objetos', 'Vistas salvas': 'Vistas' }[b.dataset.t] || b.dataset.t : b.dataset.t); }); if (D2) d2.repinta();
  $('#q').placeholder = T('Buscar nome, classe, marca ou GlobalId'); $('#q').ariaLabel = $('#q').placeholder; $('#stage').dataset.drop = T('Solte os arquivos para abrir');
  $('#empty h1').textContent = D2 ? T('Abra seus desenhos') : T('Abra seus modelos'); $('#empty p').textContent = D2 ? T('Escolha arquivos DWG ou DXF, ou arraste-os para esta janela. Para publicar em PDF ou converter muitos de uma vez, use os botões na barra.') : T('Escolha um ou vários arquivos IFC, STEP, DWG, NWD, SolidWorks, Revit ou RVM do AVEVA, ou arraste-os para esta janela. Eles ficam no seu computador.'); $('#open0').textContent = D2 ? T('Abrir desenhos') : T('Abrir modelos');
}
async function help() {
  const d = el('dialog', {}, el('h2', { textContent: T('Ajuda') }));
  const rows = D2 ? [[T('Mover a vista'), T('arrastar com qualquer botão, ou as setas do teclado')], [T('Aproximar'), T('roda do mouse')], [T('Somar à seleção'), T('Ctrl + clique')], [T('Selecionar por janela'), T('Ctrl + arrastar, ou o botão Janela: para a direita azul, para a esquerda verde')], [T('Fechar uma área'), T('clicar no primeiro ponto, Enter ou duplo clique')], [T('Esconder e trazer de volta'), T('Tab esconde a seleção ou a peça embaixo do mouse; Shift+Tab traz de volta')], [T('Atalhos'), T('J janela, M ou D distância, G ângulo, A área, C coordenada, Shift+M limpar medidas, P pontos, N anotar, Ctrl+F pesquisar, H ocultar, I isolar, Delete apagar, Ctrl+Z desfazer, T mostrar tudo, F enquadrar, Esc cancelar')], [T('Editar'), T('V mover, Ctrl+C e Ctrl+V copiar e colar, F3 encaixes, F8 orto, F10 polar, duplo clique num texto para corrigir')]] : [[T('Girar'), T('arrastar com o botão esquerdo')], [T('Deslocar a vista'), T('arrastar com o botão direito ou o do meio')], [T('Mover a câmera'), T('setas do teclado (com Shift, mais rápido)')], [T('Aproximar'), T('roda do mouse')], [T('Somar à seleção'), T('Ctrl + clique')], [T('Selecionar por janela'), T('Ctrl + arrastar, ou o botão Janela: para a direita azul, para a esquerda verde')], [T('Enquadrar elemento'), T('duplo clique')], [T('Trocar o cubo'), T('botão direito no cubo: eixos ou pontos cardeais, e eixo Z ou Y na vertical')], [T('Esconder e trazer de volta'), T('Tab esconde a seleção ou a peça embaixo do mouse; Shift+Tab traz de volta')], [T('Atalhos'), T('J janela, M ou D distância, K trajeto, G ângulo, C coordenada, Shift+M limpar medidas, V mover peças, X plano de corte, B caixa de corte, L limpar cortes, P pontos, N anotar, Ctrl+F pesquisar, H ocultar, I isolar, Delete apagar, Ctrl+Z desfazer, T mostrar tudo, F enquadrar, O ortogonal, E arestas, R raio-X, Esc cancelar')]];
  d.append(el('table', {}, ...rows.map(([a, b]) => el('tr', {}, el('td', { textContent: a }), el('td', { textContent: b })))));
  d.append(el('p', { className: 'note', textContent: D2 ? T('Os encaixes aparecem como quadrado (extremo), triângulo (meio), X (cruzamento), círculo com cruz (centro) e círculo (sobre a linha).') : T('Os encaixes aparecem como quadrado (canto), triângulo (meio) e círculo (aresta).') }), el('button', { className: 'primary', textContent: T('Fechar'), onclick: () => d.close() }));
  d.onclose = () => d.remove(); document.body.append(d); d.showModal();
}
const tabs = (host, list) => {
  const show = k => { for (const [id] of list) { $('#p-' + id).hidden = id !== k; host.querySelector(`[data-k=${id}]`).classList.toggle('on', id === k); } if (host.id === 'tabsL') { $('.search').hidden = k !== 'arvore'; if (k === 'arvore') reveal(); if (k === 'camadas') ed2.camadas(); } };
  for (const [id, t] of list) { const b = el('button', { onclick: () => show(id) }); b.dataset.k = id; b.dataset.t = t; host.append(b); }
  return show;
};
$('#left').after(divisoria($('#left'), 'esq', 1)); $('#right').before(divisoria($('#right'), 'dir', -1));
const showL = tabs($('#tabsL'), [['modelos', 'Modelos'], ...(D2 ? [['camadas', 'Camadas']] : []), ['arvore', 'Árvore'], ['vistas', 'Vistas salvas'], ['conjuntos', 'Conjuntos']]);
const showR0 = tabs($('#tabsR'), [['props', 'Propriedades'], ['medidas', 'Medidas'], ['cortes', 'Cortes'], ['pontos', 'Pontos'], ['revisao', 'Revisão'], ['clash', 'Interferências']]);
const showR = k => { showR0(k); if (/^(cortes|pontos|revisao|clash)$/.test(k)) $('#right').abre?.(); if (k === 'cortes') paintPlanes(); if (k === 'pontos') paintPts(); if (k === 'revisao') paintRev(); };
const trash = fn => el('button', { textContent: '×', title: T('Excluir'), ariaLabel: T('Excluir'), onclick: fn });
const co = (window.__co = coordenar({ filtros: rowsOf => filtro({ v, docs, T, N, cls, rowsOf, unit: () => unit, nameOf: (d, id) => (d.names && d.names[id]) || d.els[id]?.[1] || cls(d.els[id]?.[0] || ''), pes: { mede: (...a) => pes.mede(...a), nomeMat: q => pes.nomeMat(q), nomeGrupo: (d, id) => pes.nomeGrupo(d, id) } }), reativa: M => suprime([...M].map(([k, s]) => [v.models.get(k), s]).filter(x => x[0]), false), v, docs, el, $, cls, mark, toast, menu, trash, showR, applyView: w => applyView(w), getViews: { list: () => views, stamp: () => ({ cam: v.camState(), planes: planeState(), box: boxState(), vis: stamp(), style: v.style }) } }));

/* ---------- carregar ---------- */
async function pickModels() { if (loading) return; const f = await escolhe(D2 ? 'desenhos' : 'models'); if (f.length) await openFiles(f); }
let escolheV = null, abrindo = false; const escolhe = async k => { if (abrindo) return []; abrindo = true; try { escolheV ||= janelaAbrir({ el, svg, T, N, nf, loc, toast, errText, previa: h => previa({ v, host: h, el, svg, T, N, medida: x => fmtM(x), id: 'previaA' }), amostra, D2 }); return await escolheV(k); } finally { abrindo = false; } };
// Lê um arquivo só para a prévia da janela Abrir, sem colocá-lo na cena
async function amostra(path, { vivo, passo, mata }) {
  const nav = isNav(path), sw = isSw(path), rvm = isRvm(path), inv = isInv(path), bytes = await readBytes(path, passo); if (!vivo()) return null; const w = new Worker(nav ? 'worker-nwc.js' : sw ? 'worker-solidworks.js' : inv ? 'worker-inventor.js' : rvm ? 'worker-rvm.js' : isDwg(path) ? 'worker-dwg.js' : isStep(path) ? 'worker-step.js' : 'worker.js'), partes = []; let tri = 0, fora = false;
  try {
    const d = await new Promise((ok, no) => { mata(() => { w.terminate(); no(new Error('fechou')); }); w.onerror = e => no(new Error(e.message || 'erro')); w.onmessage = ({ data: m }) => { if (m.t === 'progress') passo(m.p); else if (m.t === 'vizinho') window.pc.swVizinho(path, m.arq, m.modo).catch(() => null).then(b => w.postMessage({ t: 'vizinho', k: m.k, bytes: b }, b ? [b.buffer] : [])); else if (m.t === 'chunk') { if (tri < 3e6) { tri += m.idx.length / 3; partes.push({ transp: m.transp, pos: m.pos, nrm: m.nrm, col: m.col, idx: m.idx }); } else fora = true; } else if (m.t === 'done') ok(m); else if (m.t === 'error') no(new Error(m.msg)); };
      w.postMessage({ t: 'load', bytes, dxf: /dxf$/i.test(path), nome: path.split(/[\\/]/).pop(), cores: Math.max(1, NCPU - 1), kind: nav && path.slice(-3).toUpperCase(), unit: null, res: false, wasm: new URL('./', location.href).href }, [bytes.buffer]); });
    if (!partes.length) throw E('o arquivo não tem geometria 3D para mostrar.'); return { partes, yup: d.yup, total: d.count, mostra: fora ? 0 : d.count };
  } finally { w.terminate(); }
}
// Imagem de um arquivo recém-aberto, para a miniatura dele na janela Abrir
function tiraMini(path) { if (D2 || v.models.size !== 1 || /\.(sld...|rvt|dwg)$/i.test(path)) return; setTimeout(() => { try { if (v.models.size !== 1) return; v.render(); const s = v.renderer.domElement, k = Math.min(1, 480 / Math.max(s.width, s.height)), c = document.createElement('canvas'); c.width = s.width * k; c.height = s.height * k; c.getContext('2d').drawImage(s, 0, 0, c.width, c.height); c.toBlob(async b => { if (b) window.pc.abrirGuarda(path, new Uint8Array(await b.arrayBuffer())); }); } catch { /* fica sem miniatura */ } }, 1500); }
async function openFiles(files) {
  if (D2) { d2.ir('desenho'); const proj2 = files.find(f => /\.vifc$/i.test(f)); if (proj2) return openProject(proj2); const l = files.filter(f => /\.(dwg|dxf)$/i.test(f)), o = files.filter(f => !l.includes(f)); if (o.length) { toast(T('Estes arquivos são de modelos 3D e foram para a outra janela.')); window.pc.abrir3d(o); } for (const f of l) await d2.abre(f); return; }
  const proj = files.find(f => /\.vifc$/i.test(f)); if (proj) return openProject(proj);
  const nwf = files.filter(f => /\.nwf$/i.test(f)); if (nwf.length) { toast(T('Um NWF só guarda ligações para outros arquivos. No Navisworks, salve como NWD e abra o NWD aqui.'), true); files = files.filter(f => !nwf.includes(f)); }
  const ok = files.filter(f => /\.(ifc|ifczip|stp|step|dwg|dxf|nwd|nwc|sldprt|sldasm|ipt|iam|rvm|rvt|e57|las|laz|ply|pts|ptx|xyz|asc)$/i.test(f)); const rcp = files.some(f => /\.(rcp|rcs)$/i.test(f)); if (rcp) toast(T('RCP e RCS são formatos fechados do ReCap. Exporte a nuvem em E57 e abra o E57 aqui.'), true); const sld = files.some(f => /\.slddrw$/i.test(f));
  if (sld) toast(T('Desenhos do SolidWorks (SLDDRW) ainda não são lidos. Abra a peça ou a montagem, ou salve o desenho em DWG.'), true); else if (!rcp && ok.length < files.length) toast(T('Só arquivos IFC, STEP, DWG, DXF, NWD, NWC, SLDPRT, SLDASM, RVT, RVM e nuvens de pontos são aceitos.'), true);
  await Promise.allSettled(ok.map(f => load(f)));
}
// Vários arquivos ao mesmo tempo: cada um lê no seu processo, mas entram na cena na ordem em que foram pedidos
const [NCPU, RAM] = window.__maquina || window.pc.machine, SLOTS = Math.max(1, Math.min(4, NCPU - 1, Math.floor(RAM / 4))), waiting = []; let busy = 0, turn = Promise.resolve();
// Aberturas que a pessoa parou ou que deram erro: ficam na lista com o botão de tentar de novo
let parados = [];
const tempo = t => { const s = Math.floor((Date.now() - t) / 1000); return s < 60 ? s + ' s' : Math.floor(s / 60) + ' min ' + (s % 60) + ' s'; };
setInterval(() => { if (loading) for (const d of docs.values()) if (d.t0 && d.stage) { const e = document.querySelector(`[data-m=${d.id}] .tp`); if (e) e.textContent = tempo(d.t0); } }, 1000);
const denovo = x => { parados = parados.filter(y => y !== x); load(x.path, x.opt).catch(() => {}); };
function recomeca(d) { d.outra = true; d.cancela?.(); }
function load(path, opt) {
  parados = parados.filter(x => x.path !== path || x.opt?.plan?.space !== opt?.plan?.space); const id = 'm' + ++seq; docs.set(id, { id, path, troca: opt?.troca, at: opt?.at, name: path === BONECO ? T('Pessoa {0}', nf(1.8, 2) + ' m') : path.split(/[\\/]/).pop() + (D2 && opt?.plan && opt.plan.space !== 'Model' ? ' – ' + opt.plan.space : ''), p: 0, stage: 'na fila', reqs: new Map() }); loading++; paintModels(); sync();
  const before = turn; let free; turn = new Promise(r => (free = r)); return new Promise((ok, no) => {
    const j = { run: threads => loadNow(id, path, opt, before, threads), ok, no, free: () => before.then(free) }; waiting.push(j); setTimeout(pump);
    // Parado ainda na fila: nem chega a começar
    docs.get(id).cancela = () => { const i = waiting.indexOf(j); if (i < 0) return; waiting.splice(i, 1); j.free(); const d = docs.get(id); docs.delete(id); loading--; largou(d, opt); paintModels(); sync(); no(new Error('__parou')); };
  });
}
// O que fica na lista depois de parar ou falhar. msg vazio: foi a pessoa que parou
function largou(d, opt, msg = '') { if (d.path === BONECO) return; const x = { id: 'p' + ++seq, path: d.path, opt, name: d.name, msg }; if (d.outra && !msg) { setTimeout(() => denovo(x)); return; } parados.push(x); }
function pump() {
  while (busy < SLOTS && waiting.length) {
    // Os núcleos são divididos entre os arquivos que estão sendo lidos; cada processo precisa de memória
    const n = Math.min(SLOTS, busy + waiting.length), threads = Math.max(1, Math.min(Math.floor(Math.max(1, NCPU - 1) / n) || 1, Math.max(1, Math.floor((RAM - 2) / n / .7)), 16)), j = waiting.shift(); busy++;
    j.run(threads).then(j.ok, j.no).finally(() => { busy--; j.free(); pump(); });
  }
}
const isStep = p => /\.(stp|step)$/i.test(p), isDwg = p => /\.(dwg|dxf)$/i.test(p), isNav = p => /\.nw[dc]$/i.test(p), isSw = p => /\.sld(prt|asm)$/i.test(p), isRvm = p => /\.rvm$/i.test(p), isRvt = p => /\.rvt$/i.test(p), isInv = p => /\.i(pt|am)$/i.test(p), isNuvem = p => /\.(e57|las|laz|ply|pts|ptx|xyz|asc)$/i.test(p), BONECO = '<boneco>';
v.on.boneco = async at => { v.setTool('select'); const m = await load(BONECO, { at, novo: true }).catch(() => null); if (!m) return; v.setSelection(new Map([[m.id, new Set(m.items.keys())]])); v.setTool('mover'); mark(); };
// Revit: vira IFC uma vez; o resultado fica nos arquivos temporários do modelo, para a exportação não converter de novo
async function revit(path, passo = () => {}, id) {
  const url = id && new URL(`/_geo/${id}-rvt`, location.href).href; if (id && docs.get(id)?.rvtPronto) { const r = await fetch(url); if (r.ok) return new Uint8Array(await r.arrayBuffer()); }
  const bytes = await window.pc.readModel(path), w = new Worker('worker-revit.js'), dono = id && docs.get(id); if (dono?.stage) dono.worker = w; else if (id && !dono) { w.terminate(); throw new Error('__parou'); }
  try {
    const m = await new Promise((ok, no) => { w.onerror = e => no(new Error(e.message || 'memory')); w.onmessage = ({ data: x }) => (x.t === 'progress' ? passo(x.p) : x.t === 'done' ? ok(x) : no(E('este arquivo do Revit não pôde ser lido ({0}). Exporte em IFC pelo Revit e abra o IFC aqui.', String(x.msg).slice(0, 160)))); w.postMessage({ bytes, wasm: new URL('./', location.href).href }, [bytes.buffer]); });
    const d = docs.get(id); if (d) { d.rvt = m.diag; try { d.rvtPronto = (await fetch(url, { method: 'POST', body: m.ifc })).ok; } catch { /* converte de novo se precisar */ } } return m.ifc;
  } finally { w.terminate(); }
}
async function readBytes(path, passo, id) {
  if (isRvt(path)) return revit(path, passo, id); const b = await window.pc.readModel(path); if (b[0] !== 0x50 || b[1] !== 0x4b) return b;
  const f = Object.values(unzipSync(b, { filter: f => /\.ifc$/i.test(f.name) }))[0];
  if (!f) throw E('não há arquivo .ifc dentro do .ifczip.'); return f;
}
async function loadNow(id, path, opt, before, threads) {
  const doc = docs.get(id), t0 = Date.now(), who = alias(path); let etapa = ''; doc.stage = 'lendo o arquivo'; doc.t0 = t0; paintModels();
  const parou = new Promise((_, no) => { doc.cancela = () => no(new Error('__parou')); }), ate = p => Promise.race([p, parou]); parou.catch(() => {});
  diag('abrir', { arq: who, processos: threads }); if (path !== BONECO) await window.pc.vigComeca(path).catch(() => {});
  try {
    const step = isStep(path), nav = isNav(path), sw = isSw(path), inv = isInv(path), rvm = isRvm(path), gente = path === BONECO, nuv = isNuvem(path), dwg = isDwg(path), dxf = /dxf$/i.test(path), bytes = gente || nuv ? new Uint8Array(0) : await ate(readBytes(path, p => { doc.p = p * .6; doc.stage = 'convertendo o Revit'; progress(doc); }, id)); diag('lido', { arq: who, MB: Math.round(bytes.length / 1e5) / 10 });
    if (sw || inv || rvm || gente || nuv ? 0 : nav ? new TextDecoder('latin1').decode(bytes.subarray(0, 10)) !== '#LcUStream' : dwg ? !dxf && !/^AC1\d/.test(new TextDecoder('latin1').decode(bytes.subarray(0, 6))) : !new TextDecoder('latin1').decode(bytes.subarray(0, 2048)).includes('ISO-10303-21')) throw E('o conteúdo não é de um arquivo {0} válido.', nav ? 'NWD' : dwg ? 'DWG' : step ? 'STEP' : 'IFC');
    const mode = memo(), fine = mode === 'eco' || (mode === 'auto' && bytes.length > (nav ? 3e7 : dwg ? 5e7 : sw ? 6e7 : rvm ? 4e7 : 1.2e8)), room = (await window.pc.ram())[0] * .5; let eco = mode === 'eco', disk = Promise.resolve(), bad = null, sum = 0;
    const early = [], save = async m => { try { if (bad || doc.fim) return; const c = await Paged.store(m, `${id}-${++nGeo}`); if (doc.fim) { c.drop(); window.pc.geoDrop(c.key); } else chunks.push(c); } catch (e) { bad = e; } };
    const chunks = []; let w = (doc.worker = new Worker(opt?.plan ? 'worker-planta.js' : nav ? 'worker-nwc.js' : gente ? 'worker-boneco.js' : nuv ? 'worker-nuvem.js' : sw ? 'worker-solidworks.js' : inv ? 'worker-inventor.js' : rvm ? 'worker-rvm.js' : dwg ? 'worker-dwg.js' : step ? 'worker-step.js' : 'worker.js'));
    const nuvens = [], tam = nuv ? await window.pc.trechoTam(path) : 0, teto = Math.round(Math.max(3e6, Math.min(8e7, RAM * 1.6e6, (await window.pc.ram())[0] / 45)) * (memo() === 'eco' ? .4 : 1));
    const att = rvm ? await window.pc.rvmAtt(path).catch(() => null) : undefined;
    const read = bytes => new Promise((ok, no) => {
      w.onerror = e => no(e.message ? new Error(e.message) : E('falha ao ler o arquivo.'));
      w.onmessage = ({ data: m }) => {
        if (m.t === 'progress') { doc.p = m.p; doc.stage = m.stage === 'dados' ? 'lendo propriedades' : m.stage || 'montando a geometria'; progress(doc); const k = doc.stage + ' ' + Math.floor(m.p * 10) * 10 + '%'; if (k !== etapa) { etapa = k; diag('etapa', { arq: who, etapa: k, blocos: chunks.length, heapMB: heap() }); } }
        else if (m.t === 'nuvem') nuvens.push(m.b);
        else if (m.t === 'trecho') window.pc.trecho(path, m.o, m.n).then(b => w.postMessage({ t: 'trecho', k: m.k, b }, [b.buffer]), e => w.postMessage({ t: 'trecho', k: m.k, erro: String(e?.message || e) }));
        else if (m.t === 'vizinho') window.pc.swVizinho(path, m.arq).catch(() => null).then(b => w.postMessage({ t: 'vizinho', k: m.k, bytes: b }, b ? [b.buffer] : []));
        else if (m.t === 'precisa') (async () => { let r = {}; try { const [fonts, , refs] = await Promise.all([m.fonts.length ? window.pc.fonts(m.fonts, path).then(x => x.fontes) : {}, 0, m.xrefs.length || m.images.length ? window.pc.lote.listar([path], false).then(() => window.pc.lote.refs(path, m.xrefs, m.images)) : {}]); r = { fonts, ...refs }; doc.semX = m.xrefs.filter(x => !refs.xrefs?.[x]).length; } catch { /* abre sem elas */ } w.postMessage({ t: 'res', ...r }); })();
        else if (m.t === 'chunk') {
          // Soma o que o modelo inteiro ocuparia; se passar da folga do computador, o resto e o que já chegou vão para o disco
          if (m.plan) { early.push(m); return; } // desenho 2D é leve e usa material próprio: nunca vai para o EcoMemory
          sum += heavy(m); if (mode === 'auto' && !eco && sum * FACTOR > room) { eco = true; for (const c of early.splice(0)) disk = disk.then(() => save(c)); diag('memória não basta', { arq: who, livreMB: Math.round(room / 5e5) }); }
          if (eco) disk = disk.then(() => save(m)); else early.push(m);
        } else if (m.t === 'done') disk.then(() => { chunks.push(...early.splice(0)); diag(eco ? 'modo econômico' : 'modo completo', { arq: who, geometriaMB: Math.round(sum / 1e6) }); return bad; }).then(() => (bad ? no(E('não foi possível gravar os arquivos temporários. Verifique o espaço livre no disco.')) : ok(m))); else if (m.t === 'error') no(new Error(m.msg));
      };
      w.postMessage({ t: 'load', eco: fine && Math.round(Math.min(220000, Math.max(50000, bytes.length / (nav ? 1000 : 4000)))), bytes, dxf, nome: gente ? doc.name : path.split(/[\\/]/).pop(), at: opt?.at, mudadas: opt?.mudadas, att, tam, teto, ext: nuv && path.split('.').pop().toLowerCase(), schema: T('Referência'), cores: threads, kind: nav && path.slice(-3).toUpperCase(), unit: opt?.unit || null, space: opt?.plan?.space, res: D2, parts: window.__parts, wasm: new URL('./', location.href).href }, [bytes.buffer]);
    });
    // DWG só com desenho 2D: abre como planta em vez de recusar
    let flat = false; const d = await ate(read(bytes).catch(async e => { if (!dwg || opt?.plan || !/não tem geometria 3D/.test(e?.message)) throw e; if (!opt) { window.pc.lote.abrir([path]); throw new Error('__2d'); } flat = true; w.terminate(); w = doc.worker = new Worker('worker-planta.js'); return read(await readBytes(path)); }));
    if (opt?.plan) d.plan = { ...d.plan, alpha: opt.plan.alpha ?? 1, top: !!opt.plan.top };
    w.onmessage = ({ data: m }) => { const r = doc.reqs.get(m.req); if (r) { doc.reqs.delete(m.req); r(m.t === 'props' ? m.data : null); } };
    doc.find = (ids, q) => new Promise((ok, no) => { const my = ++nFind; doc.reqs.set(my, x => (x ? ok(x) : no(E('falha ao ler o arquivo.')))); w.postMessage({ t: 'find', req: my, ids, q, names: {}, loc: loc(), yn: [T('Sim'), T('Não')] }); });
    if (!chunks.length && !nuvens.length) throw E('o arquivo não tem geometria 3D para mostrar.'); if (nuv) d.malha = true;
    doc.p = 1; doc.stage = 'montando a geometria'; await ate(before); if (!docs.has(id)) throw E('leitura cancelada.');
    Object.assign(doc, d, { stage: null, mudadas: opt?.mudadas }); if (path !== BONECO) doc.base = await window.pc.vigBase(path).catch(() => null);
    if (d.lost && d.lost.length) toast(T('{0}: {1} sólidos não puderam ser lidos e ficaram de fora (handles {2}).', doc.name, N(d.lost.length), d.lost.map(x => x[1]).join(', ')), 'alerta');
    if (d.known === false && (!opt || opt.novo)) toast(T('{0} não informa a unidade; tratei como milímetros.', doc.name));
    if (d.cut) toast(T('{0} é grande demais para aparecer inteiro: parte do desenho ficou de fora da tela. O arquivo não muda.', doc.name), 'alerta');
    const m = v.addModel(id, doc.name, chunks, { ...d, nuvens: nuvens.splice(0) }); if (nuv && d.passa > 1) toast(T('{0}: a nuvem tem {1} pontos; foram carregados {2}, espalhados por igual, para caber na memória.', doc.name, N(d.lidos), N(d.pontos))); diag('aberto', { arq: who, pecas: d.count, triangulos: d.tris, blocos: chunks.length, segundos: Math.round((Date.now() - t0) / 1000), heapMB: heap(), modelos: v.models.size, unidade: d.srcUnit || undefined, versao: d.navVersion || undefined, ruins: d.badParts || undefined });
    if (eco && mode === 'auto' && !opt?.retrato) toast(T('{0} é muito grande para a memória livre: o programa está usando o disco. Girar, medir e exportar podem demorar mais.', doc.name));
    chunks.length = 0; if (!opt?.unit && !opt?.retrato && !m.plan && !sw && !rvm && !gente && !nuv) sizeNote(doc, m); if (m.plan) { doc.adj = !D2 && (flat || !!opt?.novo); if (flat) toast(T('"{0}" é um desenho 2D: abri como planta. Ajuste a altura e a escala no cartão dele, em Modelos.', doc.name)); }
    if (nav) navNotes(doc, d, opt);
    if (isRvt(path) && doc.rvt) { const x = doc.rvt.exported || {}, n = x.bounding_box_bodies || 0; doc.schema = `Revit ${doc.rvt.input?.revit_version || ''}`.trim(); toast(T('{0}: leitura experimental do Revit. {1} Confira com o original antes de usar medidas.', doc.name, (n ? T('{0} elementos aparecem só como caixa.', N(n)) + ' ' : '') + T('Alguns elementos podem faltar.')), 'alerta'); }
    if (rvm && d.semAtt) toast(T('{0} abriu sem os atributos. Para vê-los, deixe o arquivo ATT exportado do AVEVA na mesma pasta, com o mesmo nome.', doc.name));
    if (rvm && d.ruins) toast(T('{0}: {1} formas não puderam ser lidas e ficaram de fora.', doc.name, N(d.ruins)), 'alerta');
    if (sw && !opt && /asm$/i.test(path)) diag('eixo vertical', { chapas: d.chapas?.map(Math.round), y: d.yup });
    if (inv) {
      if (d.faltam.length) toast(T('{0}: {1} arquivos de peça não foram encontrados e ficaram de fora ({2}). Deixe os IPT e IAM na pasta da montagem.', doc.name, N(d.faltam.length), d.faltam.slice(0, 5).join(', ')), 'alerta');
      if (d.parciais.length) toast(T('{0}: {1} peças ou submontagens ainda não são lidas por completo e ficaram de fora ({2}). Para ter tudo, exporte em STEP pelo Inventor.', doc.name, N(d.parciais.length), d.parciais.slice(0, 5).join(', ')), 'alerta');
      if (d.incompletas.length) toast(T('{0}: pode faltar alguma face em {1}. Confira com o original antes de usar peso e medidas.', doc.name, d.incompletas.slice(0, 5).join(', ')), 'alerta');
      if (d.antigas.length) toast(T('{0}: {1} depois que a montagem foi salva ({2}). Mostrei como estava na montagem. Para ver a versão nova, abra e salve a montagem no Inventor.', doc.name, P(d.antigas.length, 'peça mudou', 'peças mudaram'), d.antigas.slice(0, 4).join(', ')));
      if (d.daCena.length) toast(T('{0}: {1} da imagem 3D gravada na montagem ({2}). Nelas o peso é aproximado.', doc.name, P(d.daCena.length, 'peça veio', 'peças vieram'), d.daCena.slice(0, 4).join(', ')));
      if (d.vazias.length) toast(T('{0}: {1} arquivos não têm sólido gravado e não aparecem ({2}).', doc.name, N(d.vazias.length), d.vazias.slice(0, 5).join(', ')), 'alerta');
    }
    if (sw && d.faltam.length) toast(T('{0}: {1} arquivos de peça não foram encontrados e ficaram de fora ({2}). Deixe-os na pasta da montagem, ou salve a montagem de novo no SolidWorks.', doc.name, N(d.faltam.length), d.faltam.slice(0, 5).join(', ')), 'alerta');
    if (sw && d.recentes?.length) toast(T('{0}: {1} depois da montagem ({2}). Mostrei a versão nova, na posição em que a montagem foi salva.', doc.name, P(d.recentes.length, 'peça gravada', 'peças gravadas'), d.recentes.slice(0, 4).join(', ')));
    if (sw && d.outraConfig.length) toast(T('{0}: algumas peças aparecem na configuração em que foram salvas por último, não na usada pela montagem ({1}).', doc.name, d.outraConfig.slice(0, 4).join(', ')), 'alerta');
    if (opt && Number.isFinite(opt.scale) && opt.scale > 0 && opt.scale !== 1) { while (switching) await new Promise(r => setTimeout(r, 50)); switching = true; try { await v.setScale(m, opt.scale, 'origem', (c, i) => Paged.store(c, `${m.id}-e${i}-${++nGeo}`, true)); } finally { switching = false; } }
    // Estado guardado de outra leitura do arquivo: passa para os números das peças desta
    if (opt && !opt.novo && typeof opt.retrato === 'string') try { opt = { ...opt, retrato: JSON.parse(opt.retrato) }; } catch { /* segue pelos números */ }
    if (opt && !opt.novo && Array.isArray(opt.retrato)) { doc.par = casa(opt.retrato, doc, m); doc.perdidas = opt.retrato.length - doc.par.size; opt = adapta(opt, doc.par, doc, m); }
    if (opt && !opt.novo) { m.yup0 = !!d.yup; m.off = opt.off || m.off; m.yup = !!opt.yup; m.rot3 = opt.rot3 || [0, 0, opt.rot || 0]; for (const [e, a] of opt.moves || []) if (m.items.has(e) && Array.isArray(a) && a.length === 16) v.setMove(m, e, new Matrix4().fromArray(a)); if (m.moves.size) v.settle(); if (Array.isArray(opt.edits) && opt.edits.length) { doc.edits = new Map(opt.edits.map(([e, x]) => [e, new Map(x)])); } if (/^#[0-9a-f]{6}$/i.test(opt.color)) v.setColor(m, opt.color); for (const [h, l] of Object.entries(opt.tintas || {})) if (/^#[0-9a-f]{6}$/i.test(h) && Array.isArray(l)) v.setTintas(m, l.map(e => [e, h])); for (const [a, l] of Object.entries(opt.vidros || {})) if (a > 0 && a < 1 && Array.isArray(l)) v.setVidros(m, l.map(e => [e, Number(a)])); if (opt.paredes) tub.poeModelo(doc, opt.paredes); if (opt.materiais || opt.pesos) pes.restaura(doc, opt.materiais, opt.pesos); m.visible = opt.visible !== false; m.hidden = new Set((opt.hidden || d.hidden || []).filter(e => m.items.has(e))); m.deleted = new Set((opt.deleted || []).filter(e => m.items.has(e))); m.supr = new Set((opt.suprimidos || []).filter(e => m.items.has(e))); v.place(m); if (v.algumOff(m)) v.refreshHidden(m); v.applyMats(); if (D2) { ed2.abriu(doc, opt.cad); ed2.moveu(); } }
    else {
      m.yup0 = !!d.yup; if (d.yup || (VERT.y && !m.plan && !m.boneco)) { m.yup = true; v.place(m); }
      if (d.hidden && d.hidden.length) { m.hidden = new Set(d.hidden.filter(e => m.items.has(e))); v.refreshHidden(m); }
      if (m.plan && m.far && !D2) { centerPlan(m); m.far = 0; toast(T('A planta estava longe do modelo e foi centralizada nele.')); }
      if (m.far && !D2) toast(T('"{0}" abriu a {1} km dos outros modelos. As origens dos arquivos são diferentes: use Posição, na aba Modelos, para alinhar.', doc.name, nf(m.far / 1000, 1)), 'alerta');
      if (D2) ed2.abriu(doc); if (D2) d2.ativa(id, true); else if (gente) { /* a câmera fica onde está */ } else if (v.models.size === 1) v.view(m.plan ? 'cima' : 'iso'); else v.fit(false);
      mark();
    }
    if (!opt || opt.novo || opt.unit !== undefined || tub.on) tub.refaz(m); if (!opt) tiraMini(path); return m;
  } catch (e) {
    doc.fim = true; doc.worker?.terminate(); docs.delete(id); window.pc.geoDrop(id); if (e?.message === '__parou') { diag('abertura parada', { arq: who, etapa, segundos: Math.round((Date.now() - t0) / 1000) }); largou(doc, opt); throw e; } if (e?.message === '__2d') { toast(T('"{0}" é um desenho 2D e abriu no ambiente 2D. Para usá-lo como referência aqui, escolha Planta 2D.', doc.name)); throw e; } const s = errText(e); diag('falhou ao abrir', { arq: who, etapa, msg: s.slice(0, 400), pilha: String(e?.stack || '').slice(0, 700), heapMB: heap() });
    largou(doc, opt, T('Não foi possível abrir este arquivo.')); toast(T('Não foi possível abrir "{0}": {1}', doc.name, /memory|alloc|bounds/i.test(s) ? T('faltou memória ou o arquivo está danificado.') : s), true); throw e;
  } finally { loading--; if (docs.get(id)?.edits) { const was = dirty; afterEdit([docs.get(id)], true); mark(was); } co.paintSets(); co.paintClash(); paintModels(); paintTree(); paintPlanes(); paintViews(); paintPts(); paintRev(); sync(); if (!loading) pesq.changed(); }
}
// Uso de memória. auto: carrega tudo quando cabe na memória livre e passa para o econômico quando não cabe; eco: sempre; rapido: nunca
const memo = () => { try { return localStorage.getItem('memoria') || 'auto'; } catch { return 'auto'; } }, FACTOR = 2.5; // na memória, na placa de vídeo e no índice de seleção
v.budget = Math.min(1e9, Math.max(3.5e8, RAM * 5e7)); let nFind = 5e6, nGeo = 0, switching = false;
const heavy = c => (c.pos?.byteLength || 0) + (c.nrm?.byteLength || 0) + (c.col?.byteLength || 0) + (c.idx?.byteLength || 0);
async function setMode(k) { try { localStorage.setItem('memoria', k); } catch { /* vale só agora */ } sync(); paintModels(); if (k === 'auto') await watch(true); else await switchAll(k === 'eco'); }
async function switchAll(eco, only) {
  if (switching || loading) { if (loading) toast(T('Espere os arquivos terminarem de abrir.')); return; } switching = true; const l = only || [...v.models.values()].filter(m => !!m.eco !== eco && !m.plan);
  try { for (const m of l) { await v.convert(m, eco, (c, i) => Paged.store(c, `${m.id}-t${i}-${++nGeo}`, true), p => { $('#strm').textContent = T(eco ? 'passando para o modo econômico… {0}%' : 'carregando tudo na memória… {0}%', Math.round(p * 100)); }); if (!eco) window.pc.geoDrop(m.id); } if (l.length) diag(eco ? 'passou para econômico' : 'passou para rápido', { modelos: l.length }); }
  catch (e) { toast(T('Não foi possível trocar o modo de memória: {0}', errText(e)), true); } finally { switching = false; $('#strm').textContent = ''; v.said = null; sync(); paintModels(); v.redraw(); }
}
// Só no automático: vigia a memória livre do computador enquanto há modelos inteiros carregados
async function watch(now) {
  if (memo() !== 'auto' || switching || loading || !v.models.size) return; const [free, total] = await window.pc.ram(), size = m => m.chunks.reduce((s, c) => s + (c.eco ? 0 : heavy(c)), 0), big = [...v.models.values()].filter(m => !m.eco && !m.plan && size(m) * FACTOR > 2e8).sort((a, b) => size(b) - size(a));
  if (big.length && free < Math.max(1e9, total * .08)) { await switchAll(true, now ? big : [big[0]]); toast(T('A memória do computador ficou baixa: o EcoMemory foi ligado sozinho.')); }
}
setInterval(watch, 12000);
// Planta: centro dela no centro da base dos modelos 3D
function centerPlan(m) { const b = new Box3(); for (const o of v.models.values()) if (o !== m && !o.plan) b.union(v.modelBox(o)); if (b.isEmpty()) return; const c = b.getCenter(new Vector3()), a = v.modelBox(m), p = a.getCenter(new Vector3()); m.off = [m.off[0] + c.x - p.x, m.off[1] + c.y - p.y, m.off[2] + b.min.z - a.min.z]; v.place(m); }
async function addPlan(files, space) { if (loading) return; files ||= await window.pc.pick('planta'); for (const f of files) await load(f, { novo: true, plan: { space: space || 'Model' } }).catch(() => {}); if (files.length) showL('modelos'); }
// Medições do ambiente 2D
const MED = [['rapida', 'Medição rápida'], ['dist', 'Distância'], ['poli', 'Distância contínua'], ['raio', 'Raio e diâmetro'], ['ang', 'Ângulo por três pontos'], ['linhas', 'Ângulo entre duas linhas'], ['area', 'Área por pontos'], ['objeto', 'Área ou comprimento de um objeto'], ['menos', 'Subtrair uma área'], ['coord', 'Coordenada de um ponto']];
const medMenu = at => menu(at, MED.map(([k, t]) => [(v.tool === k ? '✓ ' : '') + T(t), () => tool(k)]));
v.on.naoserve = t => toast(T(t)); // Altura do volume: digitada, ou clicando num ponto do modelo que esteja na altura do topo
let volDe = null; v.on.altura = (m, h = 0) => {
  const i = el('input', { type: 'number', step: 'any', value: +(Math.abs(h || 1) * unit.f).toFixed(3) }), sinal = h < 0 ? -1 : 1, d = el('dialog', { id: 'dvol' }, el('h2', { textContent: T('Volume') }), el('p', { className: 'note', textContent: T('Área da base: {0}', fmtA(Viewer.value(m))) }), el('label', { className: 'fld' }, el('span', { textContent: T('Altura ({0})', unit.name) }), i),
    el('div', { className: 'btns end' }, el('button', { type: 'button', className: 'line', textContent: T('Marcar o topo no modelo'), onclick: () => { d.close(); volDe = m; v.setTool('topo'); } }), el('button', { type: 'button', className: 'line', textContent: T('Cancelar'), onclick: () => { d.close(); fora(); } }), el('button', { type: 'button', className: 'primary', textContent: T('Aplicar'), onclick: () => { const x = Number(i.value) * sinal; if (!x) { i.focus(); return; } m.h = x / unit.f; mark(); v.redraw(); paintMeasures(); d.close(); } })));
  const fora = () => { v.measures = v.measures.filter(x => x !== m); v.redraw(); mark(); paintMeasures(); }; // sem altura não há volume
  d.onkeydown = e => { if (e.key === 'Enter' && e.target === i) { e.preventDefault(); d.querySelector('.primary').click(); } }; d.oncancel = fora; d.onclose = () => d.remove(); document.body.append(d); d.showModal(); i.select();
};
v.on.topo = p => { const m = volDe; volDe = null; if (!m || !v.measures.includes(m)) return; const n = Viewer.normal(m), h = p.reduce((s, c, i) => s + (c - m.pts[0][i]) * n.getComponent(i), 0); if (Math.abs(h) < 1e-6) { toast(T('Esse ponto está no mesmo plano da base. Escolha um ponto mais alto ou mais baixo.')); volDe = m; v.setTool('topo'); return; } v.setTool('select'); v.on.altura(m, h); };
let levelFor = null; v.on.level = p => { const m = v.models.get(levelFor); if (!m) return; m.off = [m.off[0], m.off[1], m.off[2] + p.z - v.modelBox(m).min.z]; replace(m); };
const planState = m => (m.plan ? { space: m.plan.space, alpha: m.plan.alpha, top: m.plan.top } : undefined);
/* ---------- ambiente 2D: um desenho por vez, com abas de arquivos em cima e de folhas embaixo ---------- */
const d2 = !D2 ? null : (() => {
  let atual = null, tela = 'desenho', comp = null, ger = null; const irmaos = p => [...docs.values()].filter(d => d.path === p), m = id => v.models.get(id), base = p => p.split(/[\\/]/).pop();
  const guarda = () => { const d = docs.get(atual); if (d && m(atual)) { d.st = { measures: v.measures.map(({ kind, pts, on, neg, h }) => ({ kind, pts, on, neg, h })), marks: pts.state(), notes: rev.state(), cam: v.camState() }; d.hist = history.slice(); } };
  function mostra() { for (const x of v.models.values()) x.visible = comp ? comp.includes(x.id) : x.id === atual; v.applyMats(); }
  function ativa(id, novo) { if (comp && !comp.includes(id)) fimComp(); if (id === atual && !novo) { mostra(); return; } if (id !== atual) { guarda(); history.length = 0; const d = docs.get(id), s = d?.st; atual = id; v.setTool('select'); v.selection.clear(); v.setSelection(new Map()); v.measures = s?.measures || []; pts.restore(s?.marks || []); rev.restore(s?.notes || []); (d?.hist || []).forEach(h => history.push(h)); mostra(); if (s?.cam) v.setCam(s.cam); else v.view('cima'); } else { mostra(); v.view('cima'); } paintAll(); }
  const solta = id => { if (comp?.includes(id)) fimComp(); if (id !== atual) return; atual = null; const p = docs.get(id)?.path, o = [...v.models.keys()].filter(k => k !== id), x = o.find(k => docs.get(k).path === p) || o.at(-1); v.measures = []; v.marks = []; v.notes = []; history.length = 0; if (x) setTimeout(() => m(x) && ativa(x)); };
  async function abre(path, space = 'Model') { const e = [...docs.values()].find(d => d.path === path && m(d.id) && m(d.id).plan.space === space); if (e) { ativa(e.id); return; } await load(path, { novo: true, plan: { space } }).catch(() => {}); }
  function abas() {
    const a = $('#abas2d'), f = $('#folhas2d'), d = docs.get(atual), paths = [...new Set([...docs.values()].map(x => x.path))]; a.replaceChildren(...paths.map(p => el('span', { className: 'aba' + (d?.path === p ? ' on' : ''), title: p }, el('button', { type: 'button', textContent: base(p), onclick: () => { const l = irmaos(p).filter(x => m(x.id)); if (l.length) ativa((l.find(x => x.id === ultimo.get(p)) || l[0]).id); } }), el('button', { type: 'button', className: 'x', textContent: '×', title: T('Fechar'), ariaLabel: T('Fechar'), onclick: () => irmaos(p).forEach(x => close(x.id)) }))), el('button', { type: 'button', className: 'mais', textContent: '+', title: T('Abrir desenhos (Ctrl+O)'), ariaLabel: T('Abrir'), onclick: () => pickModels() })); if (d) ultimo.set(d.path, d.id);
    const pl = m(atual)?.plan; f.replaceChildren(...(pl ? pl.spaces.map(s => el('button', { type: 'button', className: s === pl.space ? 'on' : '', textContent: s === 'Model' ? T('Modelo') : s, disabled: loading > 0, onclick: () => abre(d.path, s) })) : []), ...(pl?.paper ? [el('small', { textContent: T('Folha: as medidas são em milímetros de papel') })] : [])); f.hidden = !pl; a.hidden = !paths.length;
  } const ultimo = new Map();
  // Comparar revisões: vermelho só no primeiro, verde só no segundo; o que é igual fica escuro
  function fimComp() { if (!comp) return; const c = comp; comp = null; for (const id of c) if (m(id)) { const x = m(id); x.plan.mult = false; v.setColor(x, x.corAntes || null); } mostra(); let e = true; try { e = localStorage.getItem('fundo2d') !== 'claro'; } catch { /* preto */ } v.setDark(e); $('#hint').hidden = true; sync(); }
  function compara(id) { fimComp(); if (!m(id) || !m(atual)) return; comp = [atual, id]; [['#ff5a4d', atual], ['#21c25a', id]].forEach(([c, k]) => { const x = m(k); x.corAntes = x.color; x.plan.mult = true; v.setColor(x, c); }); v.setDark(false); mostra(); v.fit(false); $('#hint').hidden = false; $('#hint').textContent = T('Vermelho: só em {0}. Verde: só em {1}. Escuro: igual nos dois.', docs.get(atual).name, docs.get(id).name); sync(); }
  const menuComp = at => { if (comp) { fimComp(); return; } const l = [...v.models.values()].filter(x => x.id !== atual); menu(at, [...l.map(x => [x.name, () => compara(x.id)]), [l.length ? T('Abrir outro desenho…') : T('Abrir o desenho para comparar…'), async () => { const a = atual, [p] = await window.pc.pick('desenhos'); if (!p) return; await abre(p); const b = atual; if (b && b !== a) { ativa(a); compara(b); } }]]); };
  async function ir(t, files) {
    tela = t; document.body.dataset.tela = t; if (t === 'desenho') { ger?.close(); $('#lote').hidden = true; v.resize(); return; }
    ger ||= (window.__ger = gerente({ vista: (p, esp, kind) => d2.vista(p, esp, kind), root: $('#lote'), el, svg, T, N, P, toast, errText, loc, menu, diag })); await ger.open(t, files);
  }
  const publica = async () => { const d = docs.get(atual); if (!d) return; if (ed2.tem(d.path)) toast(T('O PDF usa o arquivo como está no disco, só com as camadas que você desligou. Para levar as outras edições, salve o DWG antes.'));  const pl = m(atual).plan; await ir('pdf', [d.path]); const G = ger._; const quero = r => r.file.path === d.path && (pl.space === 'Model' ? r.kind !== 'layout' : r.name === pl.space); G.S.incluir = pl.space === 'Model' ? 'tudo' : G.S.incluir; G.refaz(); if (G.rows.some(quero)) G.rows.forEach(r => { if (r.file.path === d.path) r.sem = ed2.desligadas(d.path); r.on = quero(r) && !(r.kind === 'modelo' && G.rows.some(x => x.file === r.file && x.kind === 'moldura')); }); G.mudou(); };
  // Região do desenho que está na tela, para plotar o que se vê
  const vista = (path, space, kind) => { const d = [...docs.values()].find(x => x.path === path && (kind === 'layout' ? x.plan?.space === space : x.plan?.space === 'Model')), m = d && v.models.get(d.id); if (!m || d.id !== atual) return null; const h = v.viewH / 2, w = h * v.w / v.h, c = v.cam.position, k = d.plan.k * m.scale, f = (x, y) => { const q = new Vector3(x, y, 0).applyMatrix4(m.inv); return [(q.x + d.origin[0] * m.scale) / k, (q.y + d.origin[1] * m.scale) / k]; }; return [...f(c.x - w, c.y - h), ...f(c.x + w, c.y + h)]; };
  return { vista, abre, ativa, solta, guarda, abas, menuComp, publica, ir, get atual() { return atual; }, get comp() { return comp; }, monta() { document.addEventListener('voltar2d', () => ir('desenho')); document.body.dataset.tela = 'desenho'; for (const [h, k] of [['#tabsR', 'cortes'], ['#tabsR', 'clash']]) document.querySelector(`${h} [data-k=${k}]`).hidden = true; window.pc.lote.onTela(t => ir(t)); window.pc.lote.inicio().then(c => c.tela && ir(c.tela)); abas(); }, repinta() { ger?._.pinta(); } };
})();
const ed2 = !D2 ? null : edicao2d({ v, docs, history, el, svg, T, N, P, toast, menu, mark, errText, applyMove: (...a) => applyMove(...a), eraseSel, barra: B, paintTree: () => paintTree(), aba: () => d2.atual, readBytes, fmtN: x => fmtN(x), medMenu, abre: p => d2.abre(p), unit: () => unit, refresh: () => { selected(true); }, diag });
const MODES = () => [['auto', T('Automático (conforme a memória livre)')], ['eco', T('Sempre ligado')], ['rapido', T('Desligado')]], ecoMenu = at => { menu(at, MODES().map(([k, t]) => [(k === memo() ? '✓ ' : '') + t, () => setMode(k)])); const m = document.querySelector('.menu'); m.prepend(el('small', { textContent: 'EcoMemory' })); m.append(el('small', { className: 'gpu' + (VIDEO.cpu ? ' ruim' : ''), textContent: T('Placa de vídeo: {0}', VIDEO.nome || '?') + (VIDEO.cpu ? '. ' + T('O desenho está sendo feito pelo processador.') : '. ' + T('Geometria na placa agora: {0} MB.', N(Math.round(v.naPlaca() / 1e6)))) })); };
// Quem está desenhando: a placa de vídeo ou, na falta dela, o processador
const VIDEO = (() => { try { const g = v.renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'), s = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER) || ''), a = /^ANGLE \([^,]*, (.*?)(?: \(0x[0-9a-f]+\))?(?: Direct3D| OpenGL|, )/i.exec(s); return { nome: (a ? a[1] : s).trim(), cpu: /swiftshader|basic render|llvmpipe|softpipe|warp\b/i.test(s) }; } catch { return { nome: '', cpu: false }; } })();
// Placa dedicada em máquina com bastante memória: guarda mais geometria na placa e não a solta à toa, para não reler do disco a cada volta da câmera
if (!VIDEO.cpu && RAM >= 24 && /nvidia|geforce|quadro|rtx|radeon (rx|pro)|firepro|\barc\b/i.test(VIDEO.nome)) { v.budget = Math.min(3e9, RAM * 6.5e7); v.folga = true; }
// Até quantos triângulos as arestas entram sozinhas (cada milhão custa perto de 40 MB). Máquina fraca fica com o limite antigo
if (!VIDEO.cpu && RAM >= 12) v.tetoArestas = v.folga ? 3e7 : RAM >= 24 ? 2e7 : 1.5e7;
diag('video', { placa: VIDEO.nome, processador: VIDEO.cpu, limiteMB: Math.round(v.budget / 1e6) });
if (VIDEO.cpu && !D2) setTimeout(() => toast(T('O 3D está sendo desenhado pelo processador, e não pela placa de vídeo, por isso fica lento. Atualize o driver da placa de vídeo e abra o programa de novo.'), 'alerta'), 1500);
v.on.stream = (n, small) => { $('#strm').textContent = n ? T('carregando do disco…') : small ? T('Aproxime para ver as peças menores') : ''; };
// Muitas peças num espaço minúsculo: quase sempre é a unidade errada
function sizeNote(doc, m) { const b = v.modelBox(m), L = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z); if (m.items.size > 40 && L < .25) toast(T('"{0}" tem só {1} mm no maior lado. Se isso estiver errado, o arquivo foi gravado com a unidade trocada: troque a unidade em Posição ou exporte de novo do original.', doc.name, nf(L * 1000, 1)), 'alerta'); }
// Avisos e vistas salvas que vieram do Navisworks
function navNotes(doc, d, opt) {
  doc.unit = opt?.unit || null; if (opt) return;
  if (!d.unitKnown) toast(T('{0} não informa a unidade; abri como metros. Se o tamanho estiver errado, troque a unidade em Posição.', doc.name), 'alerta');
  if (d.noTree) toast(T('Não consegui ler a estrutura de {0}; as peças aparecem sem nome.', doc.name), 'alerta');
  if (d.badParts) toast(T('{0}: {1} malhas não puderam ser lidas e ficaram de fora.', doc.name, N(d.badParts)), 'alerta');
  for (const w of d.views || []) views.push({ name: w.name || T('Vista {0}', views.length + 1), cam: { p: w.p, q: w.q, ortho: w.ortho, viewH: w.h }, planes: [], box: null, vis: null });
}
// Escala um modelo aberto. Com um modelo só, medidas, pontos e cortes acompanham
const rescale = (m, s, keep) => { if (switching || loading) return Promise.reject(E('espere o processo atual terminar.')); switching = true; return v.setScale(m, s, keep, (c, i) => Paged.store(c, `${m.id}-e${i}-${++nGeo}`, true)).finally(() => { switching = false; }); };
const esc1 = escala({ v, el, T, toast, unit: () => unit, fmtM, nf, apply: async (m, s, keep) => {
  const was = m.scale, off = [...m.off], one = v.models.size === 1, more = one ? { measures: v.measures.map(x => ({ ...x, pts: x.pts.map(p => [...p]) })), marks: v.marks.map(k => ({ ...k, p: [...k.p] })), notes: v.notes.map(n => ({ ...n, p: [...n.p] })), box: boxState(), planes: planeState() } : null, b = v.modelBox(m), c = b.getCenter(new Vector3()), a = v.toWorld(new Vector3(c.x, c.y, b.min.z));
  await rescale(m, s, keep); const b2 = v.modelBox(m), c2 = b2.getCenter(new Vector3()), z = v.toWorld(new Vector3(c2.x, c2.y, b2.min.z)), k = s / was, go = p => p.map((x, i) => z[i] + (x - a[i]) * k);
  if (more) { for (const x of v.measures) { x.pts = x.pts.map(go); if (x.h) x.h *= k; } for (const x of v.marks) { x.p = go(x.p); if (x.q) x.q = go(x.q); x.h *= k; } for (const x of v.notes) { x.p = go(x.p); x.cam = null; } if (more.box) setBox({ ...more.box, min: go(more.box.min), max: go(more.box.max) }); setPlanes(more.planes.map(x => ({ ...x, p: go(x.p) }))); }
  history.push(Object.assign([], { scale: { id: m.id, scale: was, off, more } })); m.feats.clear(); diag('escala', { fator: +(s / was).toPrecision(6) }); mark(); v.fit(false); paintAll();
} });
// Um modelo aberto ou selecionado abre direto; com vários, pergunta qual
const scaleBar = at => { const l = [...v.models.values()], one = l.length === 1 ? l[0] : v.selection.size === 1 ? v.models.get([...v.selection.keys()][0]) : null; if (one) esc1.open(one); else menu(at, l.map(m => [m.name, () => esc1.open(m)])); };
const mos = mostra({ v, el, T, menu: (...a) => menu(...a), mark, depois: () => sync() });
const pts = pontos({ mostra: at => mos.abre(at), v, el, T, toast, menu, trash: f => trash(f), eye: (a, f) => eye(a, f), unit: () => unit, fmtN, fmtM, nf, loc, P, mark, errText, push: l => history.push(Object.assign([], { marks: l })), repaint: () => { showR('pontos'); sync(); } });
const paintPts = () => { const b = $('#p-pontos'); b.replaceChildren(); pts.panel(b); }, paintRev = () => rev.panel($('#p-revisao'));
const tub = vazados({ materiais: () => pes.lib(), poeMaterial: (l, k) => pes.atribui(l, k), v, docs, el, T, N, P, nf, toast, errText, cls, mark, unit: () => unit, sync: () => sync(), rowsOf: (...a) => co.rowsOf(...a), nameOf: (d, id) => (d.names && d.names[id]) || d.els[id]?.[1] || cls(d.els[id]?.[0] || '') });
v.on.revaza = m => tub.refaz(m); v.on.malhas = () => pes.mudou();
const pes = peso({ tubo: (d, id) => tub.info(d, id), tuboEdita: () => tub.daSelecao(), tuboClasses: () => tub.classes(), vaiAo: () => { showR('props'); $('#right').abre?.(); if (!v.selection.size) selected(true); }, v, docs, el, T, N, nf, toast, errText, mark, unit: () => unit, fmtM, fmtV, trash: f => trash(f), sync: () => sync(), nameOf: (d, id) => (d.names && d.names[id]) || d.els[id]?.[1] || cls(d.els[id]?.[0] || ''), push: l => history.push(Object.assign([], { material: l })) });
const atu = atualiza({ el, T, nf, toast, host: $('#stage') });
const pesq = pesquisa({ v, docs, el, svg, T, N, P, cls, mark, menu, errText, mostra: id => D2 && d2.ativa(id), nameOf: (d, id) => (d.names && d.names[id]) || d.els[id]?.[1] || cls(d.els[id]?.[0] || ''), saveSet: (n, m) => { co.addSet(n, m); toast(T('Conjunto salvo na aba Conjuntos.')); } });
const rev = revisao({ mostra: at => mos.abre(at), v, el, T, toast, menu, trash: f => trash(f), eye: (a, f) => eye(a, f), loc, N, mark, errText, bcf: t => co.bcf(t), makePdf, push: l => history.push(Object.assign([], { notes: l })), repaint: () => { showR('revisao'); sync(); },
  nameOf: h => { const d = docs.get(h.m.id); return ((d?.names && d.names[h.id]) || d?.els[h.id]?.[1] || cls(d?.els[h.id]?.[0] || '')) + (docs.size > 1 ? ' (' + d.name + ')' : ''); }, jpeg: async b => { const u = URL.createObjectURL(new Blob([b])); try { return await flatten(u, [], 'image/jpeg'); } finally { URL.revokeObjectURL(u); } } });
v.on.newnote = (p, hit) => rev.add(p, hit);
async function reunit(d, u) { const m = v.models.get(d.id), opt = { off: m.off, rot3: m.rot3, scale: m.scale, yup: m.yup, color: m.color, tintas: porCor(m), vidros: porVeu(m), materiais: pes.porMat(d), pesos: pes.porPeso(d), paredes: tub.porModelo(d), suprimidos: [...m.supr], visible: m.visible, hidden: [...m.hidden], deleted: [...m.deleted], edits: d.edits && [...d.edits].map(([e, x]) => [e, [...x]]), unit: u }; if (v.models.size === 1) { v.measures = []; v.ref = null; } docs.delete(d.id); d.worker.terminate(); v.removeModel(d.id); co.drop(); try { const n = await load(d.path, opt); docs.get(n.id).adj = true; docs.get(n.id).tick = d.tick; v.fit(false); mark(); } catch { /* o aviso já apareceu */ } paintAll(); }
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
  const bot = (c, t, i, f) => el('button', { type: 'button', className: 'cg ' + c, title: t, ariaLabel: t, onclick: e => { e.stopPropagation(); f(); } }, svg(i)), VOLTA = 'M20 11a8 8 0 1 0-2.3 6.2|M20 4.500v6.500h-6.500';
  if (!docs.size && !parados.length && D2) { box.append(el('p', { className: 'note', textContent: T('Os desenhos abertos aparecem aqui e nas abas em cima. As folhas de cada um ficam embaixo.') })); return; }
  if (!docs.size && !parados.length) { box.append(el('p', { className: 'note', textContent: T('Os modelos abertos aparecem aqui. Você pode juntar quantos arquivos IFC, STEP, DWG, NWD e SolidWorks quiser, como arquitetura, estrutura, instalações e equipamentos.') })); return; }
  for (const d of docs.values()) {
    const m = v.models.get(d.id), c = el('div', { className: 'model' + mark1(d.id), onclick: e => pickModel(e, d.id) }); c.dataset.m = d.id;
    if (!m) { c.classList.add('abrindo'); c.append(el('div', { className: 'topo' }, el('b', { textContent: d.name, title: d.path }), ...(d.path === BONECO ? [] : [...(d.troca ? [] : [bot('volta', T('Começar de novo'), VOLTA, () => recomeca(d))]), bot('para', T('Parar a abertura'), 'M7 7h10v10H7z', () => d.cancela?.())])), el('small', { className: 'tp', textContent: d.t0 ? tempo(d.t0) : '' }), el('div', { className: 'sub', textContent: d.stage ? T(d.stage) : '' }), el('div', { className: 'bar' }, el('i'))); box.append(c); progress(d); continue; }
    c.append(el('div', { className: 'top' }, eye(!m.visible, () => { if (D2 && !m.visible) { d2.ativa(d.id); return; } m.visible = !m.visible; v.applyMats(); mark(); paintModels(); paintTree(); }), el('b', { textContent: d.name, title: d.path + '\n' + T('Clique para selecionar o modelo inteiro') })));
    if (d.atualizando) c.append(el('div', { className: 'mudou' }, el('span', { textContent: T('Atualizando…') }))); else if (d.mudou) c.append(el('div', { className: 'mudou', title: d.mudou.join('\n') }, svg('M12 3.5L22 20.5H2z|M12 10v5|M12 17.6v.2'), el('span', { textContent: d.mudou.length === 1 && d.mudou[0] === d.path.split(/[\\/]/).pop() ? T('O arquivo mudou no disco') : P(d.mudou.length, 'arquivo de peça mudou no disco', 'arquivos de peça mudaram no disco') }), el('button', { className: 'primary', textContent: T('Atualizar'), title: T('Lê o arquivo de novo e mantém o que você fez aqui'), onclick: e => { e.stopPropagation(); atualizaDoc(d); } })));
    const L = []; // recolhidos em Alterações
    if (m.moves.size) L.push(el('div', { className: 'sub' }, P(m.moves.size, 'peça movida', 'peças movidas') + ' ', el('button', { className: 'lk', textContent: T('Desfazer todas'), onclick: () => { const was = [...m.moves].map(([e, D]) => [m.id, e, D.clone()]); v.setMoveState(was.map(x => [x[0], x[1], null])); applyMove(null, was); paintModels(); } })));
    if (m.supr.size) L.push(el('div', { className: 'sub' }, P(m.supr.size, 'suprimido', 'suprimidos') + ' ', el('button', { className: 'lk', textContent: T('Reativar'), onclick: () => suprime([[m, m.supr]], false) })));
    if (m.deleted.size) L.push(el('div', { className: 'sub' }, P(m.deleted.size, 'apagado', 'apagados') + ' ', el('button', { className: 'lk', textContent: T('Restaurar'), onclick: () => restore(m) })));
    const moved = m.rot3.some(Boolean) || m.yup !== !!d.yup || m.off.some(Boolean);
    c.append(el('div', { className: 'sub', textContent: `${d.schema}, ${P(m.items.size - m.deleted.size, 'elemento', 'elementos')}${d.pontos ? ', ' + T('{0} pontos', N(d.pontos)) : ''}${m.eco ? ', EcoMemory' : ''}${m.geo ? T(', alinhado pela georreferência') : ''}${moved ? T(', reposicionado') : ''}${m.scale !== 1 ? T(', escala {0}', +m.scale.toPrecision(6)) : ''}` }));
    c.append(el('div', { className: 'acts' }, el('button', { className: 'line mv', textContent: T('Mover'), title: T('Mover ou girar o modelo inteiro com as setas'), onclick: () => { if (!m.visible) { m.visible = true; v.applyMats(); } v.setSelection(new Map([[d.id, new Set([...m.items.keys()].filter(k => !m.deleted.has(k)))]])); v.setTool('mover'); } }), el('button', { className: 'line', textContent: T('Escala'), title: T('Aumentar ou diminuir o modelo inteiro'), onclick: () => esc1.open(m) }), el('button', { className: 'line', textContent: D2 ? T('Ajustes') : T('Posição'), onclick: () => { d.adj = !d.adj; d.pal = false; paintModels(); } }), el('button', { className: 'line cor', title: T('Pintar o modelo inteiro com uma cor'), onclick: () => { d.pal = !d.pal; d.adj = false; paintModels(); } }, el('i', { className: m.color ? '' : 'orig', style: m.color ? `background:${m.color}` : '' }), T('Cor')), el('button', { className: 'line', textContent: T('Fechar'), onclick: () => close(d.id) })));
    if (d.path !== BONECO) { const n = nAlt(d, m); c.append(el('details', { className: 'alt', open: !!d.altA, onclick: e => e.stopPropagation(), ontoggle: e => { d.altA = e.target.open; if (e.target.isConnected && nAlt(d, m) !== n) paintModels(); } }, el('summary', { textContent: T('Alterações') + (n ? ` (${N(n)})` : '') }), ...L, el('div', { className: 'acts' }, el('button', { className: 'line', textContent: T('Substituir…'), title: T('Troca por outra versão do arquivo e mantém o que você fez aqui'), disabled: !!d.atualizando, onclick: e => { e.stopPropagation(); substitui(d); } }), el('button', { className: 'line', textContent: T('Limpar alterações'), title: T('Volta as peças a como vieram no arquivo'), disabled: !!d.atualizando || !(D2 ? ed2.tem(d.path) || nAlt(d, m) : nAlt(d, m)), onclick: e => { e.stopPropagation(); limpaDoc(d); } })))); }
    if (D2) c.querySelectorAll('.acts .mv').forEach(x => { x.nextSibling.remove(); x.remove(); });
    if (d.adj && D2) c.append(planForm(d, m)); else if (d.adj) {
      const inp = (t, get, set) => el('label', {}, t, el('input', { type: 'number', step: 'any', value: +get().toFixed(4), onchange: e => { set(Number(e.target.value) || 0); replace(m); } }));
      if (m.plan) c.append(planForm(d, m));
      if (isNav(d.path) || isNuvem(d.path)) c.append(el('label', { className: 'fld' }, el('span', { textContent: T('Unidade do arquivo'), title: T('É a unidade em que o arquivo foi gravado, não a das medidas. Só mude se o tamanho do modelo estiver errado.') }), (() => { const s = el('select', { onchange: e => reunit(d, Number(e.target.value)) }, ...[[1, 'm'], [.01, 'cm'], [.001, 'mm'], [.3048, 'ft'], [.0254, 'in']].map(([k, t]) => el('option', { value: k, textContent: t }))); s.value = String({ m: 1, cm: .01, mm: .001, ft: .3048, in: .0254 }[d.srcUnit] || 1); return s; })()));
      if (!m.plan) c.append(el('label', { className: 'fld', style: 'margin-top:8px' }, el('span', { textContent: T('Eixo vertical') }), (() => { const s = el('select', { onchange: e => { m.yup = e.target.value === 'y'; replace(m); v.fit(false); } }, el('option', { value: 'z', textContent: T('Z (padrão)') }), el('option', { value: 'y', textContent: 'Y' })); s.value = m.yup ? 'y' : 'z'; return s; })()));
      c.append(el('div', { className: 'adj' }, ...(m.plan ? [0, 1] : ordem()).map(i => inp(T('Mover em {0} ({1})', letra(i), unit.name), () => m.off[i] * unit.f * sinal(i) || 0, n => { m.off[i] = n / unit.f * sinal(i); })), ...(m.plan ? [2] : ordem()).map(i => inp(T('Girar em {0} (graus)', letra(i)), () => m.rot3[i] * sinal(i) || 0, n => { m.rot3[i] = n * sinal(i); })),
        el('button', { className: 'line', textContent: T('Alinhar por dois pontos'), onclick: () => { d.adj = true; v.setTool('alinhar'); } }), moved ? el('button', { className: 'line', textContent: T('Voltar à posição original'), onclick: () => { m.off = [0, 0, 0]; m.rot3 = [0, 0, 0]; m.yup = !!d.yup; replace(m); } }) : null,
null));
    }
    if (d.pal) {
      const set = k => { if (!k && m.tintas.size) v.setTintas(m, [...m.tintas.keys()].map(e => [e, null])); v.setColor(m, k); mark(); corV++; paintModels(); drawTree(); };
      c.append(el('div', { className: 'pal' }, ...CORES.map(([k, c]) => [k, T(c)]).map(([k, t]) => el('button', { className: m.color === k ? 'sel' : '', title: t, ariaLabel: t, style: `background:${k}`, onclick: () => set(k) })),
        el('label', { className: 'line' }, T('Outra cor'), el('input', { type: 'color', value: m.color || '#e07b1f', oninput: e => { v.setColor(m, e.target.value); mark(); }, onchange: e => set(e.target.value) })),
        el('button', { className: 'line txt', textContent: T('Cores originais'), disabled: !m.color && !m.tintas.size, onclick: () => set(null) })));
    }
    box.append(c);
  }
  for (const x of parados) box.append(el('div', { className: 'model abrindo parado' + (x.msg ? ' ruim' : '') }, el('div', { className: 'topo' }, el('b', { textContent: x.name, title: x.path }), bot('volta', T('Tentar de novo'), VOLTA, () => denovo(x)), bot('', T('Tirar da lista'), 'M6 6l12 12|M18 6L6 18', () => { parados = parados.filter(y => y !== x); paintModels(); })), el('div', { className: 'sub', textContent: x.msg || T('Abertura interrompida.') })));
}
const CORES = [['#d64545', 'Vermelho'], ['#e07b1f', 'Laranja'], ['#e8b818', 'Amarelo'], ['#4c9f45', 'Verde'], ['#1fa39a', 'Turquesa'], ['#2f55c8', 'Azul'], ['#8450b8', 'Roxo'], ['#d6559c', 'Rosa'], ['#8a5a36', 'Marrom'], ['#7d8790', 'Cinza']];
// Ajustes próprios da planta 2D: altura do plano, unidade, folha e transparência
function planForm(d, m) {
  const z = () => v.modelBox(m).min.z + v.ref.origin[2], f = (t, x) => el('label', { className: 'fld' }, el('span', { textContent: t }), x), S = { m: 1, cm: .01, mm: .001, ft: .3048, in: .0254 }, now = m.plan.k * m.scale, alt = el('input', { type: 'number', step: 'any', className: 'alt', value: +(z() * unit.f).toFixed(4), onchange: e => { m.off = [m.off[0], m.off[1], m.off[2] + (Number(e.target.value) || 0) / unit.f - z()]; replace(m); } });
  const un = el('select', { onchange: async e => { const k = Number(e.target.value); if (!k) return; try { await rescale(m, k / m.plan.k, 'origem'); v.fit(false); } catch (x) { toast(errText(x), true); } replace(m); } }, ...Object.entries(S).map(([t, k]) => el('option', { value: k, textContent: t })), el('option', { value: 0, textContent: T('Outra') })); un.value = String(Object.values(S).find(k => Math.abs(now / k - 1) < 1e-6) || 0);
  const sh = m.plan.spaces?.length > 1 ? el('select', { onchange: async e => { const o = { space: e.target.value, alpha: m.plan.alpha, top: m.plan.top }; await addPlan([d.path], o.space); close(d.id); v.fit(false); } }, ...m.plan.spaces.map(s => el('option', { value: s, textContent: s === 'Model' ? T('Modelo') : s, selected: s === m.plan.space }))) : null;
  if (D2) return el('div', { className: 'planta' }, f(T('Unidade do desenho'), un), f(T('Opacidade'), el('input', { type: 'range', min: .1, max: 1, step: .05, value: m.plan.alpha, oninput: e => { m.plan.alpha = Number(e.target.value); v.applyMats(); mark(); } })));
  return el('div', { className: 'planta' }, f(T('Altura do plano ({0})', unit.name), alt), el('div', { className: 'btns' }, el('button', { className: 'line', textContent: T('Altura por um ponto do modelo'), onclick: () => { levelFor = m.id; v.setTool('nivel'); } }), [...v.models.values()].some(x => !x.plan) ? el('button', { className: 'line', textContent: T('Centralizar no modelo'), onclick: () => { const h = m.off[2]; centerPlan(m); m.off[2] = h; replace(m); v.fit(false); } }) : null), f(T('Unidade do desenho'), un), sh ? f(T('Folha'), sh) : null,
    f(T('Opacidade'), el('input', { type: 'range', min: .1, max: 1, step: .05, value: m.plan.alpha, oninput: e => { m.plan.alpha = Number(e.target.value); v.applyMats(); mark(); } })), el('label', { className: 'chk' }, el('input', { type: 'checkbox', checked: m.plan.top, onchange: e => { m.plan.top = e.target.checked; v.applyMats(); mark(); } }), el('span', { textContent: T('Ver através do modelo') })));
}
function replace(m) { m.feats.clear(); v.place(m); pes.mudou(); mark(); paintModels(); }
function close(id) {
  if (D2) { const fp = docs.get(id)?.path; d2.solta(id); setTimeout(() => ed2.fechou(fp)); }
  const d = docs.get(id); d.worker?.terminate(); docs.delete(id); v.removeModel(id); v.setTool('select'); co.drop();
  if (!v.models.size) { VERT.y = false; co.reset(); v.marks = []; v.notes = []; views = []; shots = []; projectPath = null; history.length = 0; mark(false); } else mark();
  v.emit('select'); paintAll();
}

/* ---------- árvore e busca ---------- */
let roots = [], nodeOf = new Map(), hits = null, tickV = 0, corV = 0, noAt = '', iso = null;
function makeTree(d) {
  const m = v.models.get(d.id);
  const alive = t => (m.items.has(t.id) && !m.deleted.has(t.id) && !m.subst?.has(t.id)) || t.c.some(alive) || (!t.c.length && !m.items.has(t.id));
  const mk = (t, parent) => {
    const e = d.els[t.id], n = { d, parent, id: t.id, open: false, kids: null, all: null };
    n.label = t.id === -1 ? T('Sem pavimento') : e ? e[1] || cls(e[0]) : d.name; n.kind = e ? cls(e[0]) : '';
    n.src = t; nodeOf.set(d.id + ':' + t.id, n);
    const live = m.deleted.size || m.subst?.size ? t.c.filter(alive) : t.c, leaves = live.filter(c => !c.c.length), rest = live.filter(c => c.c.length);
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
const idsOf = n => { if (n.all) return n.all; const m = v.models.get(n.d.id), o = []; const go = k => { if (k.id != null && m.items.has(k.id) && !m.deleted.has(k.id) && !m.subst?.has(k.id)) o.push(k.id); k.kids.forEach(go); }; go(n); return (n.all = o); };
function paintTree(open) {
  roots = []; nodeOf = new Map(); hits = null; $('#q').value = '';
  for (const d of docs.values()) if (v.models.has(d.id)) { const r = makeTree(d); if (d.opened) for (const k of d.opened) { const n = nodeOf.get(d.id + ':' + k); if (n) n.open = true; } roots.push(r); }
  if (Array.isArray(open)) for (const k of open) { const n = nodeOf.get(k); if (n) n.open = true; }
  drawTree(); barTick();
}
// Marcação para exportar: d.tick guarda as peças marcadas de cada modelo
const chave = n => n.d.id + ':' + (n.id ?? chave(n.parent).split(':')[1] + '/' + n.label);
const estado = n => { if (n.tk?.[0] === tickV) return n.tk[1]; const s = n.d.tick, ids = idsOf(n); let x = 0; if (s?.size && ids.length) { const a = s.has(ids[0]); x = ids.every(e => s.has(e) === a) ? (a ? 2 : 0) : 1; } n.tk = [tickV, x]; return x; };
const tickOf = (d, m) => (d.tick?.size ? [...d.tick].filter(e => m.items.has(e) && !m.deleted.has(e) && !m.subst?.has(e)) : []);
function tick(list, on) { for (const n of list) { const s = (n.d.tick ||= new Set()); for (const e of idsOf(n)) on ? s.add(e) : s.delete(e); } tickV++; drawTree(); barTick(); }
const marcados = () => new Map([...docs.values()].map(d => [d.id, v.models.has(d.id) && !v.models.get(d.id).plan ? new Set(tickOf(d, v.models.get(d.id))) : new Set()]).filter(x => x[1].size));
function barTick() {
  const b = $('#mk'), M = D2 ? new Map() : marcados(), n = [...M.values()].reduce((s, x) => s + x.size, 0); b.hidden = !n; if (!n) { b.replaceChildren(); return; }
  b.replaceChildren(el('b', { textContent: P(n, 'elemento marcado', 'elementos marcados') }), el('button', { className: 'lk', textContent: T('Desmarcar tudo'), onclick: () => { for (const d of docs.values()) d.tick = null; tickV++; drawTree(); barTick(); } }), el('button', { className: 'primary', textContent: T('Exportar marcados'), onclick: () => exportDlg() }), el('button', { className: 'line', textContent: T('Isolar'), title: T('Mostrar só os marcados'), onclick: () => isola('*', marcados()) }));
}
// Isola e enquadra; o mesmo botão devolve o que estava à vista antes
const isoOn = k => !!iso && (!k || iso.k === k) && [...v.models.values()].every(m => { const a = iso.now.get(m.id); return a && a[0] === m.hidden && a[1] === m.hidden.size; });
function isola(k, map) {
  if (isoOn(k)) { const was = iso.was; iso = null; for (const m of v.models.values()) { const a = was.get(m.id); m.hidden = a.h; m.visible = a.on; v.refreshHidden(m); } v.applyMats(); v.emit('visibility'); mark(); return; }
  const was = isoOn() ? iso.was : new Map([...v.models.values()].map(m => [m.id, { h: new Set(m.hidden), on: m.visible }])); for (const id of map.keys()) v.models.get(id).visible = true;
  v.isolate(map); v.applyMats(); iso = { k, was, now: new Map([...v.models.values()].map(m => [m.id, [m.hidden, m.hidden.size]])) }; v.fit(false); mark(); v.emit('visibility');
}
const prev3 = previa({ v, host: $('#stage'), el, svg, T, N, medida: x => fmtM(x), aoFechar: () => drawRows() });
const verPrevia = (n, y) => { const ids = idsOf(n); if (ids.length) prev3.mostra(chave(n), v.models.get(n.d.id), ids, n.label, y); };
// Prévia sempre ativa: ligada, aparece quando o mouse para sobre um item da árvore e some quando ele sai. Desligada, só pelo botão de cada item
let preSempre = false; try { preSempre = !D2 && localStorage.getItem('previa-sempre') === '1'; } catch { /* começa desligada */ }
let tPrev = 0; const somePrev = () => { if (!preSempre) return; clearTimeout(tPrev); tPrev = setTimeout(() => prev3.esconde(), 220); };
function pairaPrev(n, linha) {
  if (!preSempre) return; clearTimeout(tPrev); const m = v.models.get(n.d.id); if (D2 || !m || m.plan) return; const ids = idsOf(n), k = chave(n); if (!ids.length || ids.length > 30000) { somePrev(); return; } if (prev3.aberta && prev3.chave === k) return;
  tPrev = setTimeout(() => { if (!linha.isConnected && !flat.some(f => f[0] === n) || document.querySelector('.menu,dialog[open]')) return; verPrevia(n, linha.isConnected ? linha.getBoundingClientRect().top - $('#stage').getBoundingClientRect().top : undefined); const b = prev3.box; if (b && !b.onpointerenter) { b.onpointerenter = () => clearTimeout(tPrev); b.onpointerleave = e => { if (!e.buttons) somePrev(); }; } }, prev3.aberta ? 90 : ids.length > 3000 ? 600 : 280);
}
// Cor de um galho ou de uma peça
const corNo = n => { if (n.ck?.[0] === corV) return n.ck[1]; const m = v.models.get(n.d.id), ids = m.tintas.size ? idsOf(n) : [], h = ids.length ? m.tintas.get(ids[0]) || '' : '', x = h && ids.every(e => m.tintas.get(e) === h) ? h : ''; n.ck = [corV, x]; return x; };
// Opacidade de um galho ou de uma peça: 1 é normal, 0 quer dizer misturado
const veuNo = n => { const m = v.models.get(n.d.id); if (m.plan) return n.model ? m.plan.alpha : 1; if (!m.vidros.size) return 1; if (n.vk?.[0] === corV) return n.vk[1]; const ids = idsOf(n), a = m.vidros.get(ids[0]) || 1, x = ids.every(e => (m.vidros.get(e) || 1) === a) ? a : 0; n.vk = [corV, x]; return x; };
function veuMenu(at, n) {
  const m = v.models.get(n.d.id), ids = idsOf(n), a0 = veuNo(n); let guardou = false, espera = 0, alvo = 1;
  const poe = () => { espera = 0; if (!v.models.has(m.id)) return; if (m.plan) { m.plan.alpha = alvo; v.applyMats(); mark(); drawRows(); return; } if (!guardou) { guardou = true; history.push(Object.assign([], { vidros: { id: m.id, was: ids.map(e => [e, m.vidros.get(e) || null]) } })); } v.setVidros(m, ids.map(e => [e, alvo])); corV++; mark(); if (v.selection.size) { fromTree = true; v.select(null); if (n.id > 0) props(n.d, n.id); } drawRows(); sync(); };
  const t0 = Math.round((1 - (a0 || 1)) * 100), num = el('b', { textContent: a0 ? t0 + '%' : T('vários') }), faixa = el('input', { type: 'range', min: 0, max: 90, step: 5, value: t0, ariaLabel: T('Transparência') }), quer = (p, ja) => { alvo = Math.round(100 - p) / 100; faixa.value = p; num.textContent = p + '%'; clearTimeout(espera); if (ja) poe(); else espera = setTimeout(poe, ids.length > 3000 ? 220 : 40); };
  faixa.oninput = () => quer(Number(faixa.value)); menu(at, []); const b = document.querySelector('.menu'); b.classList.add('cores', 'veu'); b.onclick = e => e.stopPropagation();
  b.append(el('label', {}, el('span', {}, T('Transparência'), num), faixa), el('div', { className: 'niv' }, ...[0, 25, 50, 75, 90].map(p => el('button', { className: 'line', textContent: p + '%', onclick: () => quer(p, true) }))));
  const q = b.getBoundingClientRect(); if (q.bottom > innerHeight - 4) b.style.top = Math.max(4, at.getBoundingClientRect().top - q.height - 4) + 'px'; if (q.right > innerWidth - 4) b.style.left = Math.max(4, innerWidth - q.width - 6) + 'px';
}
function paleta(at, n) {
  const m = v.models.get(n.d.id), ids = idsOf(n), atual = n.model ? (m.tintas.size ? '' : m.color) : corNo(n);
  const set = k => {
    document.querySelector('.menu')?.remove(); const was = (n.model ? [...m.tintas.keys()] : ids).map(e => [e, m.tintas.get(e) || null]); history.push(Object.assign([], { tintas: { id: m.id, was, color: n.model ? m.color || null : undefined } }));
    v.setTintas(m, was.map(([e]) => [e, n.model ? null : k])); if (n.model) v.setColor(m, k); corV++; mark(); if (prev3.aberta && prev3.chave === chave(n)) verPrevia(n); if (v.selection.size) { fromTree = true; v.select(null); if (n.id > 0) props(n.d, n.id); } paintModels(); drawTree();
  };
  menu(at, []); const b = document.querySelector('.menu'); b.classList.add('cores'); b.onclick = e => e.stopPropagation();
  b.append(el('div', { className: 'pal' }, ...CORES.map(([k, t]) => el('button', { className: atual === k ? 'sel' : '', title: T(t), ariaLabel: T(t), style: `background:${k}`, onclick: () => set(k) })),
    el('label', { className: 'line' }, T('Outra cor'), el('input', { type: 'color', value: atual || '#e07b1f', onchange: e => set(e.target.value) })), el('button', { className: 'line txt', textContent: T('Cor original'), disabled: n.model ? !m.color && !m.tintas.size : !ids.some(e => m.tintas.has(e)), onclick: () => set(null) })));
  const q = b.getBoundingClientRect(); if (q.bottom > innerHeight - 4) b.style.top = Math.max(4, at.getBoundingClientRect().top - q.height - 4) + 'px';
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
    const m = v.models.get(n.d.id), ids = idsOf(n), set = v.selection.get(n.d.id), sup = m.supr.size > 0 && ids.length > 0 && ids.every(e => m.supr.has(e)), off = !m.visible || (ids.length > 0 && ids.every(e => m.hidden.has(e) || m.supr.has(e)));
    const r = el('div', { className: 'row' + (n.id != null && set?.has(n.id) ? ' sel' : '') + (noAt && noAt === chave(n) ? ' at' : '') + (sup ? ' sup' : ''), title: n.kind ? `${n.label} (${n.kind})` : n.label });
    Object.assign(r.style, { position: 'absolute', top: (a + i) * H + 'px', left: 0, right: 0, paddingLeft: l * 13 + 'px' });
    r.append(n.kids.length && !hits ? el('button', { className: 'tw', textContent: n.open ? '▾' : '▸', ariaLabel: n.open ? T('Recolher') : T('Expandir'), onclick: e => { e.stopPropagation(); n.open = !n.open; drawTree(); } }) : el('span', { className: 'tw' }));
    if (!D2 && !m.plan && ids.length) { const x = estado(n); r.append(el('input', { type: 'checkbox', className: 'mk', checked: x === 2, indeterminate: x === 1, title: T('Marcar para exportar'), ariaLabel: T('Marcar para exportar') + ': ' + n.label, onclick: e => { e.stopPropagation(); tick([n], x !== 2); }, ondblclick: e => e.stopPropagation() })); }
    r.append(eye(off, () => { if (sup) { suprime([[m, ids]], false); return; } if (off) m.visible = true; v.setHidden(m, ids, !off); v.applyMats(); mark(); v.emit('visibility'); }), el('span', { className: 't', textContent: n.label }), el('span', { className: 'c', textContent: n.count ? N(n.count) : hits ? n.kind : '' }));
    if (ids.length) {
      const k = chave(n), on = isoOn(k), cor = m.plan ? '' : corNo(n), ac = (c, t, d, fn) => el('button', { className: 'eye ac' + c, title: t, ariaLabel: t, onclick: e => { e.stopPropagation(); fn(e.currentTarget); }, ondblclick: e => e.stopPropagation() }, svg(d));
      if (cor) r.append(el('i', { className: 'pt', style: `background:${cor}` })); const veu = D2 ? 1 : veuNo(n); if (veu !== 1) r.append(el('i', { className: 'pv', textContent: veu ? Math.round((1 - veu) * 100) + '%' : '~', title: T('Transparência') }));
      // Do mais usado ao menos usado; o que não couber sem esconder o nome vai para os três pontos
      const X = [['', T('Zoom neste item'), 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z|M15.5 15.5L21 21|M10.5 7.5v6|M7.5 10.5h6', () => { noAt = k; fromTree = true; v.select(n.d.id, ids); if (n.id > 0) props(n.d, n.id); v.fit(); }]];
      if (!D2) X.push([on ? ' liga' : '', on ? T('Voltar ao que estava à vista') : T('Isolar este item'), 'M12 7l5 2.8v5L12 17.6 7 14.8v-5z|M3 7V3h4|M17 3h4v4|M21 17v4h-4|M7 21H3v-4', () => { noAt = k; isola(k, new Map([[n.d.id, new Set(ids)]])); }]);
      if (!D2 && !m.plan) {
        X.push(['', T('Peso e baricentro deste item'), 'M5 20h14l-2.500-10h-9z|M12 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', () => { noAt = k; fromTree = true; v.select(n.d.id, ids); if (n.id > 0) props(n.d, n.id); pes.abre(); }]);
        if (!n.model) X.push([sup ? ' liga' : '', sup ? T('Reativar este item') : T('Suprimir este item'), sup ? 'M5 12h14|M12 5v14' : 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M5.600 5.600l12.800 12.800', () => { noAt = k; suprime([[m, ids]], !sup); }]);
        if (!preSempre) X.push([prev3.chave === k ? ' liga' : '', T('Prévia deste item'), 'M3 5h18v14H3z|M12 8l3.500 2v4L12 16l-3.500-2v-4z|M8.500 10l3.500 2 3.500-2|M12 12v4', () => { noAt = k; prev3.chave === k ? prev3.esconde() : verPrevia(n); drawRows(); }]);
        X.push(['', T('Cor deste item'), 'M12 3s6 6.6 6 11a6 6 0 0 1-12 0c0-4.400 6-11 6-11z', at => { noAt = k; paleta(at, n); }]);
      }
      if (!D2 && (!m.plan || n.model)) X.push(['', T('Transparência deste item'), 'M4 4h11v11H4z|M9 9h11v11H9z|M9 15l6-6|M12 15l3-3', at => { noAt = k; veuMenu(at, n); }]);
      const cabe = Math.floor((list.clientWidth - l * 13 - 58 - Math.min(110, 14 + n.label.length * 7)) / 22), vis = X.length <= cabe ? X.length : Math.max(2, cabe - 1), resto = X.slice(vis); r.append(...X.slice(0, vis).map(x => ac(...x)));
      if (resto.length) r.append(ac('', T('Mais opções deste item'), 'M5 12h.1|M12 12h.1|M19 12h.1', at => { noAt = k; menu(at, resto.map(x => [x[1], () => setTimeout(() => x[3](at))])); }));
    }
    r.onpointerenter = e => { if (e.pointerType === 'mouse' && !e.buttons) pairaPrev(n, r); };
    r.oncontextmenu = e => { e.preventDefault(); if (!ids.length) return; if (preSempre) prev3.esconde(); clearTimeout(tPrev); noAt = chave(n); fromTree = true; const s = v.selection.get(n.d.id); if (!(s && ids.every(x => s.has(x)))) v.select(n.d.id, ids); if (n.id > 0) props(n.d, n.id); v.on.ctx(e.clientX, e.clientY, null, null); };
    r.onclick = e => { noAt = chave(n); if (prev3.aberta && ids.length && !m.plan && !preSempre) verPrevia(n); fromTree = true; const soma = e.ctrlKey || e.metaKey; if (ids.length) v.select(n.d.id, ids, soma); if (n.id > 0 && !(soma && [...v.selection.values()].reduce((q, x) => q + x.size, 0) > 1)) props(n.d, n.id); };
    r.ondblclick = () => { if (ids.length) v.fit(); };
    return r;
  }));
}
let fromTree = false;
pane.addEventListener('scroll', () => drawRows()); pane.addEventListener('pointerleave', somePrev);
if (!D2) {
  const b = el('button', { id: 'preS', type: 'button', className: 'eye' }, svg('M3 5h18v14H3z|M12 8l3.500 2v4L12 16l-3.500-2v-4z|M8.500 10l3.500 2 3.500-2|M12 12v4')), pinta = () => { b.classList.toggle('liga', preSempre); b.setAttribute('aria-pressed', preSempre); b.title = b.ariaLabel = preSempre ? T('Prévia sempre ativa: ligada. Pare o mouse sobre um item da árvore para ver só ele') : T('Prévia sempre ativa: mostrar o item ao passar o mouse na árvore'); }; $('.search').append(b); pinta(); document.addEventListener('idioma', pinta);
  b.onclick = () => { preSempre = !preSempre; try { localStorage.setItem('previa-sempre', preSempre ? '1' : '0'); } catch { /* vale só agora */ } clearTimeout(tPrev); prev3.esconde(); pinta(); drawRows(); };
} new ResizeObserver(() => { if (!pane.hidden) drawRows(); }).observe(pane);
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
  drawRows(el('div', { className: 'res' }, el('span', { textContent: hits.length ? P(hits.length, 'encontrado', 'encontrados') : T('Nenhum elemento encontrado. Tente parte do nome ou da classe.') }), ...(hits.length ? [el('button', { className: 'line', textContent: T('Selecionar todos'), onclick: () => v.setSelection(map()) }), el('button', { className: 'line', textContent: T('Isolar'), onclick: () => { v.isolate(map()); v.fit(false); mark(); } }), D2 ? null : el('button', { className: 'line', textContent: T('Marcar todos'), title: T('Marcar para exportar'), onclick: () => tick(hits.filter(n => !v.models.get(n.d.id).plan), true) })] : [])));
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
  box.append(el('p', { className: 'note file', textContent: d.name, title: d.name }));
  if (v.models.get(d.id).items.has(id)) { const eq = same(d, id), n = [...eq.values()].reduce((a, b) => a + b.size, 0); if (n > 1) box.append(el('div', { className: 'btns' }, el('button', { className: 'line', textContent: T('Selecionar os {0} iguais', N(n)), title: T('Mesma classe e mesmo nome'), onclick: () => v.setSelection(eq) }))); }
  // s.sys: títulos e rótulos do próprio programa; os do arquivo aparecem como estão
  const tag = a => (a === 'GlobalId' ? a : a.replace(/^(.*?)( \d+)?$/, (_, t, n) => T(t) + (n || ''))), item = v.models.get(d.id).items.has(id), ed = (d.edits && d.edits.get(id)) || new Map(), text = b => (b && b.m !== undefined ? fmtM(b.m) : b && b.k ? T(b.k) : String(b ?? ''));
  if (item) box.append(el('div', { className: 'btns' }, el('button', { className: 'line' + (editing ? ' on' : ''), textContent: editing ? T('Concluir edição') : T('Editar'), onclick: () => { editing = !editing; props(d, id); } }), ed.size ? el('button', { className: 'line', textContent: T('Desfazer edições'), onclick: () => { setProps([[d, id, null]]); } }) : null));
  if (editing && item) box.append(addForm(() => [[d, id]], data.filter(s => !s.sys || s.raw).map(s => s.name)));
  const cell = (key, val, can) => { const e = ed.get(key), now = e ?? val; if (!editing || !can) return el('td', { textContent: now, className: e !== undefined ? 'ed' : '', title: e !== undefined ? T('Editado. Valor original: {0}', val || '–') : '' });
    return el('td', {}, el('input', { type: 'text', value: now, ariaLabel: key[0] === '§' ? T(key.split(SEP)[1]) : key.split(SEP)[1], onchange: x => setProps([[d, id, key, x.target.value === val ? undefined : x.target.value]], true) })); };
  const used = new Set(), edited = (g, sys) => [...ed].filter(([k]) => !used.has(k) && k.split(SEP)[0] === g).map(([k]) => { used.add(k); const n = k.split(SEP)[1]; return { a: sys ? tag(n) : n, key: k, val: '', can: true }; });
  const row = x => el('tr', {}, el('td', { textContent: x.a, title: x.from || '' }), cell(x.key, x.val, x.can)), groups = data.map(s => {
    const own = s.sys && !s.raw, g = own ? (s.name === 'Identificação' ? '§' : '§' + s.name) : s.name, rows = s.rows.map(([a, b]) => { const key = g + SEP + a; used.add(key); return { a: own ? tag(a) : a, key, val: text(b), can: own ? s.name === 'Identificação' && canEdit(d, a) : !(b && b.m !== undefined && s.sys) }; });
    if (!s.sys || s.name === 'Identificação') rows.push(...edited(own ? '§' : s.name, s.sys)); return { own, title: (s.sys ? T(s.name) : s.name) + (s.ofType ? T(' (do tipo)') : ''), rows };
  });
  const extra = new Set([...ed.keys()].filter(k => !used.has(k)).map(k => k.split(SEP)[0])); for (const g of extra) groups.push({ title: g, rows: edited(g), open: true });
  const top = groups.filter(g => g.own), rest = groups.filter(g => !g.own && g.rows.length), main = mainProps(rest, new Set(top.flatMap(g => g.rows.map(r => r.val))));
  for (const g of top) box.append(el('h3', { textContent: g.title }), el('table', {}, ...g.rows.map(row)));
  if (!D2 && !v.models.get(d.id).plan) box.append(pes.el);
  if (main.length) box.append(el('h3', { textContent: T('Principais') }), el('table', {}, ...main.map(row)));
  if (rest.length) {
    const all = el('button', { className: 'lk', onclick: () => { const on = list.some(x => !x.open); list.forEach(x => { x.open = on; }); } }), name = () => { all.textContent = list.every(x => x.open) ? T('Recolher tudo') : T('Abrir tudo'); };
    const list = rest.map(g => { const t = el('details', { className: 'grp', open: !!g.open || editing || openG.has(g.title) || g.rows.some(r => ed.has(r.key)) }, el('summary', {}, el('span', { textContent: g.title, title: g.title }), el('small', { textContent: N(g.rows.length) })), el('table', {}, ...g.rows.map(row))); t.ontoggle = () => { if (editing) return name(); t.open ? openG.add(g.title) : openG.delete(g.title); name(); }; return t; });
    name(); box.append(el('div', { className: 'rest' }, el('h3', { textContent: T('Outras propriedades ({0})', N(rest.reduce((n, g) => n + g.rows.length, 0))) }), all), ...list);
  }
}
// O que costuma interessar primeiro, achado pelo nome em qualquer grupo do arquivo (português, inglês, italiano, espanhol, alemão e francês)
const openG = new Set(), KEYS = ['material(e|i|s|es)?|materiale? .*|.* material(e)?|matériau|werkstoff', 'type|tipo|typ|type name|family( and type| name)?|fam[ií]lia( e tipo)?|famiglia( e tipo)?|familie|famille|object ?type|tipo d[ei] oggetto|tipo d[eo] objeto', 'mark|type mark|marca|tag|tag ?number|contrassegno|position|posizione|posi[cç][aã]o', 'part ?number|item ?number|c[oó]digo|codice|code|article|articolo|artikel',
  'descri(ption|zione|[cç][aã]o|pci[oó]n)|beschreibung|t[ií]tulo|title|titolo', 'layer|camada|livello layer|capa|calque', 'system ?name|nome (do )?sistema|system|sistema|line ?number|linea|linha|pipeline', 'system ?type|service|servizio|servi[cç]o|spec(ification)?', 'size|nominal ?(size|diameter)|(outside |inside |outer )?diameter|di[aâ]metro|durchmesser|diam[eè]tre|dn|dimensione', 'thickness|wall ?thickness|spessore|espessura|espesor|dicke|[eé]paisseur|profile?|perfil|profilo|section|sezione',
  'length|cut ?length|lunghezza|comprimento|longitud|l[aä]nge|longueur', 'width|larghezza|largura|anchura|breite|largeur', 'height|altezza|altura|h[oö]he|hauteur', '(gross|net)?(side)? ?area|superficie|[aá]rea|fl[aä]che|surface', '(gross|net)? ?volume|volumen', '(gross|net)? ?weight|mass|massa|peso|gewicht|poids|masa', 'level|base (level|constraint)|schedule level|reference level|livello|n[ií]vel|pavimento|piano|ebene|niveau', 'manufacturer|fabricante|produttore|hersteller|fabricant', 'model|modello|modelo', 'load ?bearing|portante|fire ?rating|resist[eê]n(cia|za) al? fuoco|status|stato', 'revision|revis[aã]o|revisione'].map(x => new RegExp(`^(${x})$`, 'i'));
function mainProps(groups, seen) {
  const out = [], names = new Set();
  for (const re of KEYS) { let hit = null; for (const g of groups) { hit = g.rows.find(r => { const a = r.a.trim(), x = r.val.trim(); return re.test(a) && x && x !== '0' && !seen.has(r.val) && !names.has(a.toLowerCase()) && x.replace(/\s/g, '').toLowerCase() !== a.replace(/\s/g, '').toLowerCase() && !/^(n\/?a|none|null|undefined|-+|–)$/i.test(x); }); if (hit) { out.push({ ...hit, from: g.title }); names.add(hit.a.trim().toLowerCase()); seen.add(hit.val); break; } } if (out.length === 12) break; }
  return out;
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
function afterEdit(ds, quiet) { co.mudouF(); for (const d of ds) { d.tab = null; d.cols = null; if (!d.els0) d.els0 = new Map(); const ids = new Set([...(d.edits?.keys() || []), ...d.els0.keys()]); for (const id of ids) { const e = d.els[id], n = d.edits?.get(id)?.get('§' + SEP + 'Nome'); if (!e) continue; if (!d.els0.has(id)) d.els0.set(id, [e[1], d.names?.[id]]); const [a, b] = d.els0.get(id); e[1] = n ?? a; if (d.names) d.names[id] = n ?? b; } } mark(); sync(); paintTree([...nodeOf.values()].filter(n => n.open && n.id != null).map(n => n.d.id + ':' + n.id)); if (!quiet) selected(true); }
function addForm(targets, groups = []) {
  const inp = (i, ph, list) => { const e = el('input', { type: 'text', value: lastAdd[i], placeholder: ph, ariaLabel: ph, oninput: x => { lastAdd[i] = x.target.value; }, onkeydown: x => { if (x.key === 'Enter') go(); } }); if (list) e.setAttribute('list', list); return e; };
  const go = () => { const [g, n, val] = lastAdd.map(x => x.trim()); if (!n) { toast(T('Escreva o nome da propriedade.'), true); return; } const l = targets(); lastAdd = [g, '', '']; setProps(l.map(([d, id]) => [d, id, (g || T('Dados')) + SEP + n, val])); toast(T('Propriedade gravada em {0}.', P(l.length, 'elemento', 'elementos'))); };
  return el('div', { className: 'addp' }, el('h3', { textContent: T('Adicionar propriedade') }), el('datalist', { id: 'dlg' }, ...[...new Set(groups)].map(g => el('option', { value: g }))), inp(0, T('Grupo'), 'dlg'), inp(1, T('Nome da propriedade')), inp(2, T('Valor')), el('button', { className: 'primary', textContent: T('Gravar'), onclick: go }));
}
function selected(keep) {
  if (!fromTree) noAt = '';
  pesq.touched();
  let n = 0, one = null; for (const [id, s] of v.selection) { n += s.size; one = [id, [...s][0]]; }
  const box = $('#p-props');
  if (n === 1) { if (keep !== true && $('#p-cortes').hidden && v.tool !== 'mover') showR('props'); props(docs.get(one[0]), one[1]); }
  else { req++; box.replaceChildren(el('p', { className: 'note', textContent: n ? T('{0} elementos selecionados. Use Ocultar, Isolar ou Apagar, ou selecione apenas um para ver as propriedades.', N(n)) : T('Clique em um elemento do modelo para ver as propriedades.') })); if (n && !D2) box.append(pes.el); if (n) box.append(addForm(() => [...v.selection].flatMap(([k, s]) => [...s].map(e => [docs.get(k), e])))); if (!n && !D2 && v.models.size) box.append(pes.el); }
  markCards(); paintMover(); if (!pane.hidden) { if (fromTree || !n) drawRows(); else reveal(); } fromTree = false; if (!$('#p-cortes').hidden) paintPlanes(); sync();
}
// Botão direito parado: comandos para o que está embaixo do ponteiro ou para a seleção. Arrastar com ele continua deslocando a vista
const noSel = () => { const [id, s] = [...v.selection][0] || []; return v.selection.size === 1 && s?.size && docs.get(id) ? { d: docs.get(id), id: s.size === 1 ? [...s][0] : -1, all: [...s], kids: [], label: '' } : null; };
// Marcas da árvore pela seleção: somam às que já existem. Servem para juntar várias seleções e exportar de uma vez
const jaMarcada = () => [...v.selection].some(([k, s]) => { const d = docs.get(k); if (!d?.tick?.size) return false; for (const e of s) if (d.tick.has(e)) return true; return false; });
function marcaSel(liga) {
  let n = 0; for (const [k, s] of v.selection) { const d = docs.get(k), m = v.models.get(k); if (!d || !m || m.plan || m.boneco) continue; const t = new Set(d.tick || []); for (const e of s) if (m.items.has(e) && !m.deleted.has(e)) { liga ? t.add(e) : t.delete(e); n++; } d.tick = t.size ? t : null; }
  if (!n) return; tickV++; showL('arvore'); $('#left').abre?.(); drawTree(); reveal(); barTick();
}
v.on.ctx = (X, Y, x, y) => {
  if (document.querySelector('dialog[open]')) return; const at = { getBoundingClientRect: () => ({ left: X, right: X, top: Y, bottom: Y }) }, item = ([t, k, fn, off, cls]) => el('button', { type: 'button', className: cls || '', disabled: !!off, onclick: () => { document.querySelector('.menu')?.remove(); fn(); } }, el('span', { textContent: t }), k ? el('kbd', { textContent: k }) : null);
  const poe = grupos => { menu(at, []); const m = document.querySelector('.menu'); m.classList.add('ctx'); grupos.filter(g => g.length).forEach((g, i) => { if (i) m.append(el('hr')); m.append(...g.filter(Boolean).map(item)); }); const q = m.getBoundingClientRect(); m.style.maxHeight = innerHeight - 12 + 'px'; m.style.top = Math.max(4, Math.min(Y, innerHeight - m.getBoundingClientRect().height - 6)) + 'px'; m.style.left = Math.max(4, Math.min(X, innerWidth - q.width - 6)) + 'px'; m.style.right = 'auto'; };
  // No meio de uma medida ou de outro comando, o menu é o do comando. Com a Janela, só enquanto o retângulo está aberto
  const jan = v.tool === 'janela'; if (jan ? v.marq?.open : !/^(select|mover)$/.test(v.tool)) { poe([[[T('Voltar um ponto'), 'Backspace', () => v.voltaPonto(), !v.draft.length || !/^(poli|area|menos|volume|edlinha)$/.test(v.tool)], [T('Terminar'), 'Enter', () => v.closeArea(), v.draft.length < 2 || !/^(poli|area|menos|volume|edlinha)$/.test(v.tool)], [T('Cancelar'), 'Esc', () => { v.draft = []; v.setTool('select'); v.redraw(); hint(); }]]]); return; }
  const h = x === null ? null : v.pick(x, y); if (h && !v.selection.get(h.m.id)?.has(h.id) && !(jan && v.selection.size)) v.click(x, y, false); else if (!h && v.selection.size && !D2) { /* fora das peças: vale a seleção que já existe */ }
  const tem = v.selection.size > 0, n1 = noSel(), n = [...v.selection.values()].reduce((a, q) => a + q.size, 0), volt = suprN() ? [[T('Reativar suprimidos ({0})', N(suprN())), '', reativa]] : [], geral = [[T('Mostrar tudo'), 'T', () => B.all.click()], ...volt, [tem ? T('Enquadrar a seleção') : T('Enquadrar tudo'), 'F', () => v.fit()], [T('Desfazer'), 'Ctrl+Z', () => undo(), !history.length]];
  if (!tem) { poe([geral, D2 ? [] : [[T('Vista isométrica'), '', () => v.view('iso')], [T('De cima (planta)'), '', () => v.view('cima')], [T('Frente'), '', () => v.view('frente')], [v.ortho ? T('Perspectiva') : T('Ortogonal'), 'O', () => B.orto.click()]], [[T('Selecionar tudo'), '', () => v.setSelection(new Map([...v.models.values()].filter(m => m.visible).map(m => [m.id, new Set([...m.items.keys()].filter(e => !v.off(m, e)))])))]]]); return; }
  const [uid, us] = [...v.selection][0], um = n === 1 ? [docs.get(uid), [...us][0]] : null, iguais = um && same(...um), verdeP = () => { showR('props'); $('#right').abre?.(); };
  poe([[[T('Ocultar'), 'Tab', hideSel], [T('Isolar'), 'I', () => { v.isolate(); mark(); }], D2 ? null : [T('Suprimir'), 'Ctrl+E', suprSel], [T('Mostrar tudo'), 'T', () => B.all.click()], ...volt],
    D2 ? [[T('Mover'), 'V', () => ed2.comeca('mover')], [T('Copiar'), 'Ctrl+C', () => ed2.comeca('copiar')], [T('Girar'), '', () => ed2.comeca('girar')], [T('Escalar'), '', () => ed2.comeca('escalar')]] : [[T('Mover ou girar'), 'V', () => v.setTool('mover')], [T('Escalar…'), '', escalaPecas], [T('Cor…'), '', () => paleta(at, n1), !n1], [T('Transparência…'), '', () => veuMenu(at, n1), !n1], [T('Tubo vazado…'), '', () => tub.daSelecao()], [T('Caixa de corte na seleção'), 'B', () => newBox(true)]],
    [D2 ? null : [T('Peso e baricentro'), '', () => pes.abre(true)], D2 ? null : [T('Informar peso…'), '', () => pes.digita()], [T('Propriedades'), '', verdeP], [T('Mostrar na árvore'), '', () => { showL('arvore'); $('#left').abre?.(); reveal(); }], iguais && [...iguais.values()].reduce((a, q) => a + q.size, 0) > 1 ? [T('Selecionar iguais'), '', () => v.setSelection(iguais)] : null],
    D2 ? [] : [[T('Marcar na árvore'), '', () => marcaSel(true)], jaMarcada() ? [T('Desmarcar na árvore'), '', () => marcaSel(false)] : null, [T('Exportar a seleção…'), '', () => exportDlg(new Map([...v.selection].map(([k, q]) => [k, new Set([...q].filter(e => !v.models.get(k).deleted.has(e)))]).filter(([k, q]) => q.size && !v.models.get(k).plan && !v.models.get(k).boneco)))]],
    [[T('Enquadrar a seleção'), 'F', () => v.fit()], [T('Salvar como conjunto'), '', () => { co.addSet(`${T('Seleção')} (${N(n)})`, new Map([...v.selection].map(([k, s]) => [k, new Set(s)]))); toast(T('Conjunto salvo na aba Conjuntos.')); }], [T('Limpar a seleção'), '', () => v.select(null)], [T('Desfazer'), 'Ctrl+Z', () => undo(), !history.length]], [[T('Apagar'), 'Delete', () => { if (!D2 || ed2.editaveis()) eraseSel(); }, false, 'perigo']]]);
};
// Tab esconde a seleção ou a peça embaixo do mouse; Shift+Tab traz de volta a que está escondida ali ou, sem nenhuma, a última. Como no SolidWorks
const escondidas = [], mouse = { x: 0, y: 0, em: false }; $('#view').addEventListener('pointermove', e => { const b = $('#view').getBoundingClientRect(); Object.assign(mouse, { x: e.clientX - b.left, y: e.clientY - b.top, em: true }); }); $('#view').addEventListener('pointerleave', () => { mouse.em = false; });
function esconde(l) { l = l.map(([m, ids]) => [m.id, [...ids].filter(e => m.items.has(e) && !m.hidden.has(e))]).filter(x => x[1].length); if (!l.length) return; escondidas.push(l); if (escondidas.length > 200) escondidas.shift(); for (const [k, ids] of l) v.setHidden(v.models.get(k), ids, true); mark(); v.emit('visibility'); }
function hideSel() { if (v.selection.size) { const l = [...v.selection].map(([k, s]) => [v.models.get(k), s]); v.select(null); esconde(l); } }
function tabEsconde() { if (v.selection.size) { hideSel(); return; } const h = mouse.em && v.pick(mouse.x, mouse.y); if (h) esconde([[h.m, h.m.plan?.irmaos?.get(h.id) || [h.id]]]); }
function tabVolta() {
  const h = mouse.em && v.pickOculta(mouse.x, mouse.y); if (h) { v.setHidden(h.m, h.m.plan?.irmaos?.get(h.id) || [h.id], false); mark(); v.emit('visibility'); return; }
  while (escondidas.length) { const l = escondidas.pop().map(([k, ids]) => [v.models.get(k), ids]).filter(([m]) => m).map(([m, ids]) => [m, ids.filter(e => m.hidden.has(e))]).filter(x => x[1].length); if (!l.length) continue; for (const [m, ids] of l) v.setHidden(m, ids, false); mark(); v.emit('visibility'); return; }
}

/* ---------- escalar peças ---------- */
// Um modelo inteiro usa a escala do modelo; uma parte dele muda só as peças escolhidas
function escalaPecas() {
  if (v.selection.size === 1) { const [id, s] = [...v.selection][0], m = v.models.get(id); if (v.whole(m, s)) { esc1.open(m); return; } }
  const sel = new Map([...v.selection].map(([k, s]) => [k, new Set(s)])), n = [...sel.values()].reduce((a, s) => a + s.size, 0), b = new Box3(); for (const [k, s] of sel) v.itemsBox(v.models.get(k), s, b); if (b.isEmpty()) return;
  const S = Math.max(...b.getSize(new Vector3()).toArray()), c = b.getCenter(new Vector3()), num = t => { t = t.trim().replace(/\s/g, ''); const x = Number(/,\d*$/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t); return x > 0 && Number.isFinite(x) ? x : null; }, mostra = x => String(+x.toPrecision(7)).replace('.', nf(1.5, 1)[1]); let f = 1, fixo = 'centro';
  const msg = el('p', { className: 'note' }), quer = (x, de) => { f = x && x > 1e-6 && x < 1e6 ? x : null; if (de !== fa) fa.value = mostra(f ?? 1); if (de !== ta) ta.value = mostra(S * (f ?? 1) * unit.f); go.disabled = !f || Math.abs(f - 1) < 1e-9; msg.textContent = f ? T('Maior lado: {0} → {1}', fmtM(S), fmtM(S * f)) : T('Digite um número maior que zero.'); };
  const fa = el('input', { type: 'text', inputMode: 'decimal', value: '1', oninput: () => quer(num(fa.value), fa) }), ta = el('input', { type: 'text', inputMode: 'decimal', value: mostra(S * unit.f), oninput: () => { const x = num(ta.value); quer(x && x / unit.f / S, ta); } });
  const go = el('button', { type: 'button', className: 'primary', disabled: true, textContent: T('Aplicar'), onclick: async () => {
    go.disabled = true; msg.textContent = T('Escalando…'); await new Promise(r => setTimeout(r, 30)); const p = fixo === 'base' ? new Vector3(c.x, c.y, b.min.z) : c, was = v.escalaSel(sel, f, p); d.close(); pes.mudou(); history.push(Object.assign([], { moves: was })); mark(); paintMover(); paintModels(); sync(); toast(T('{0}. Ctrl+Z desfaz.', P(n, 'peça escalada', 'peças escaladas')));
  } }), rad = (k, t) => el('label', {}, el('input', { type: 'radio', name: 'fixoP', checked: fixo === k, onchange: () => { fixo = k; } }), el('span', { textContent: t })), campo = (t, x, u) => el('label', { className: 'fld' }, el('span', { textContent: t }), x, u ? el('small', { textContent: u }) : null);
  const d = el('dialog', { className: 'escala' }, el('h2', { textContent: T('Escalar a seleção') }), el('p', { className: 'note', textContent: P(n, 'elemento', 'elementos') }), campo(T('Fator'), fa), campo(T('Maior lado'), ta, unit.name), el('h3', { textContent: T('O que fica parado') }), rad('centro', T('O centro da seleção')), rad('base', T('O centro da base da seleção')), msg, el('div', { className: 'btns end' }, el('button', { type: 'button', className: 'line', textContent: T('Cancelar'), onclick: () => d.close() }), go));
  d.onkeydown = e => { if (e.key === 'Enter' && e.target.type === 'text' && !go.disabled) { e.preventDefault(); go.click(); } }; d.onclose = () => d.remove(); document.body.append(d); d.showModal(); msg.textContent = T('Maior lado: {0}', fmtM(S)); fa.select();
}

/* ---------- mover peças ---------- */
let mv = { d: [0, 0, 0], ax: 2, g: 90 };
function applyMove(M, was = v.moveState(v.selection)) { if (M) { v.transform(v.selection, M); v.settle(); } pes.mudou(); history.push(Object.assign([], { moves: was })); mark(); ed2?.moveu(); paintMover(); paintModels(); sync(); }
const around = (c, ax, deg) => new Matrix4().makeTranslation(c).multiply(new Matrix4().makeRotationAxis(new Vector3().setComponent(ax, 1), deg * Math.PI / 180)).multiply(new Matrix4().makeTranslation(c.clone().negate()));
function paintMover() {
  if (D2) { ed2.painel(); return; }
  const box = $('#mover'), on = v.tool === 'mover' || v.tool === 'moverp'; box.hidden = !on; if (!on) return; const n = [...v.selection.values()].reduce((s, x) => s + x.size, 0), any = v.moveState(v.selection).some(x => x[2]), all = [...v.selection].every(([id, s]) => v.whole(v.models.get(id), s)), what = !all ? P(n, 'elemento', 'elementos') : v.selection.size === 1 ? docs.get([...v.selection.keys()][0]).name : P(v.selection.size, 'modelo', 'modelos');
  box.replaceChildren(el('div', { className: 'mt' }, el('b', { textContent: n ? T('Mover {0}', what) : T('Mover peças') }), el('button', { textContent: '×', title: T('Fechar'), ariaLabel: T('Fechar'), onclick: () => v.setTool('select') })));
  if (!n) { box.append(el('p', { className: 'note', textContent: T('Clique nas peças no modelo (Ctrl para somar) ou escolha na Árvore. Para mover um modelo inteiro, clique no nome dele em Modelos. Depois arraste as setas.') })); return; }
  const inp = (t, val, set) => el('label', {}, t, el('input', { type: 'number', step: 'any', value: val, onchange: e => set(Number(e.target.value) || 0), onkeydown: e => { if (e.key === 'Enter') { set(Number(e.target.value) || 0); go(); } } })), go = () => { if (mv.d.some(Boolean)) applyMove(new Matrix4().makeTranslation(...mv.d)); };
  box.append(el('div', { className: 'row3' }, ...ordem().map(i => inp(`${letra(i)} (${unit.name})`, +(mv.d[i] * unit.f * sinal(i)).toFixed(4) || 0, x => { mv.d[i] = x / unit.f * sinal(i); }))), el('div', { className: 'btns' }, el('button', { className: 'line', textContent: T('Mover'), onclick: go }), el('button', { className: 'line', textContent: T('Por dois pontos'), onclick: () => v.setTool('moverp') })));
  const s = el('select', { ariaLabel: T('Eixo'), onchange: e => { mv.ax = +e.target.value; } }, ...ordem().map(i => el('option', { value: i, textContent: T('Eixo {0}', letra(i)) }))); s.value = mv.ax; const spin = () => { if (mv.g % 360) applyMove(around(v.selCenter(), mv.ax, mv.g * sinal(mv.ax))); };
  box.append(el('div', { className: 'spin' }, s, el('input', { type: 'number', step: 'any', value: mv.g, ariaLabel: T('Graus'), title: T('Graus'), onchange: e => { mv.g = Number(e.target.value) || 0; }, onkeydown: e => { if (e.key === 'Enter') { mv.g = Number(e.target.value) || 0; spin(); } } }), el('button', { className: 'line', textContent: T('Girar'), onclick: spin })));
  if (any) box.append(el('button', { className: 'line', textContent: T('Voltar à posição original'), onclick: () => { const was = v.moveState(v.selection); v.setMoveState(was.map(x => [x[0], x[1], null])); applyMove(null, was); } }));
}
v.on.moving = (ax, d) => { $('#hint').hidden = false; $('#hint').textContent = `${letra(ax)} ${d * sinal(ax) >= 0 ? '+' : ''}${fmtM(d * sinal(ax))}`; };
v.on.moved = was => { hint(); applyMove(null, was); };
v.on.movepts = (d, de) => { if (D2 && ed2.copiando()) { ed2.copiaPara(d, de); return; } if (D2) { v.setTool('select'); if (!ed2.editaveis()) return; } else v.setTool('mover'); applyMove(new Matrix4().makeTranslation(d)); };

/* ---------- medidas, cortes e vistas ---------- */
const NAMES = { dist: 'Distância', ang: 'Ângulo', coord: 'Coordenada', area: 'Área', poli: 'Comprimento', raio: 'Raio' };
function cleanMeasures() {
  if (v.measures.length) { history.push({ measures: v.measures }); v.measures = []; mark(); }
  v.draft = []; v.snap = null; hint(); v.redraw(); paintMeasures();
}
function paintMeasures() {
  sync();
  const box = $('#p-medidas'); box.replaceChildren(el('div', { className: 'unit' }, T('Unidade'), unitBox()));
  if (!v.measures.length) { box.append(el('p', { className: 'note', textContent: T(D2 ? 'Use Distância, Ângulo, Área ou Coordenada na barra e clique nos pontos.' : 'Use Distância, Trajeto, Ângulo, Área ou Coordenada na barra e clique nos pontos.') })); return; }
  box.append(el('div', { className: 'btns' }, el('button', { className: 'line', textContent: T('Apagar todas'), onclick: () => cleanMeasures() })));
  if (v.measures.some(m => m.kind === 'dist')) box.append(el('label', { className: 'line' }, el('input', { type: 'checkbox', checked: v.deltas, onchange: e => { v.deltas = e.target.checked; try { localStorage.setItem(D2 ? 'deltas2' : 'deltas', v.deltas ? 1 : 0); } catch { /* vale só agora */ } v.redraw(); } }), ' ' + T('Mostrar X, Y e Z na tela')));
  const ar = v.measures.filter(m => m.kind === 'area' && m.on !== false); if (ar.length > 1) box.append(el('p', { className: 'tot', textContent: T('Total das áreas: {0}', fmtA(ar.reduce((s, m) => s + Viewer.value(m) * (m.neg ? -1 : 1), 0))) }));
  v.measures.forEach((m, i) => {
    const t = [], p = m.pts;
    if (m.kind === 'dist') { const w = [0, 1, 2].map(k => p[1][k] - p[0][k]), [dx, dy, dz] = mostrado(w); t.push(`ΔX ${fmtM(dx)}`, `ΔY ${fmtM(dy)}`, D2 && !dz ? '' : `ΔZ ${fmtM(dz)}`, T('Horizontal {0}', fmtM(Math.hypot(w[0], w[1]))), D2 ? T('Ângulo com o eixo X: {0}°', nf((Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360, 2)) : ''); }
    if (m.kind === 'raio') t.push(`Ø ${fmtM(Viewer.value(m) * 2)}`, T('Circunferência {0}', fmtM(Viewer.value(m) * 2 * Math.PI)), T('Área do círculo {0}', fmtA(Math.PI * Viewer.value(m) ** 2)));
    if (m.kind === 'poli') t.push(T('{0} trechos', N(p.length - 1)), ...p.slice(1, 201).map((q, j) => `${j + 1}: ${fmtM(Math.hypot(q[0] - p[j][0], q[1] - p[j][1], q[2] - p[j][2]))}`));
    if (m.kind === 'area' && m.h) t.push(T('Altura {0}', fmtM(Math.abs(m.h))), T('Volume {0}', fmtV(Viewer.value(m) * Math.abs(m.h))));
    if (m.kind === 'area') t.push(T('Perímetro {0}', fmtM(Viewer.perimeter(m))));
    if (m.kind === 'coord') { const c = mostrado(p[0]); t.push(`X ${fmtN(c[0])}  Y ${fmtN(c[1])}  Z ${fmtN(c[2])}${unit.s}`); const g = v.toGeo(p[0]); if (g) t.push(`E ${nf(g[0])}  N ${nf(g[1])}  ${T('Cota')} ${nf(g[2])} m`, v.ref.map.crs); }
    const c = el('div', { className: 'card' }, eye(m.on === false, () => { m.on = m.on === false; v.redraw(); mark(); paintMeasures(); }), el('div', { className: 'm' }, el('div', { className: 'v', textContent: m.kind === 'coord' ? T(NAMES.coord) : `${T(m.kind === 'poli' && p.length > 3 && p[0].every((x, k) => Math.abs(x - p.at(-1)[k]) < 1e-9) ? 'Perímetro' : NAMES[m.kind])} ${m.kind === 'poli' ? fmtM(Viewer.value(m)) : v.labels(m)[0]}` }), ...t.filter(Boolean).map(s => el('div', { className: 'd', textContent: s }))), trash(() => { v.measures.splice(i, 1); v.redraw(); mark(); paintMeasures(); }));
    c.onmouseenter = () => { m.hot = true; v.redraw(); }; c.onmouseleave = () => { delete m.hot; v.redraw(); }; box.append(c);
  });
}
function cleanCuts() {
  if (!v.planes.length && !v.box) return; history.push({ cuts: { box: boxState(), planes: planeState() } });
  v.planes = []; v.box = null; v.applyPlanes(); if (v.tool === 'corte') v.setTool('select'); mark(); paintPlanes(); v.redraw();
}
function paintPlanes() {
  sync();
  const box = $('#p-cortes'), has = v.models.size > 0; box.replaceChildren();
  const b = (t, fn, dis = !has) => el('button', { className: 'line', textContent: t, disabled: dis, onclick: fn });
  if (v.planes.length || v.box) box.append(el('div', { className: 'btns' }, el('button', { className: 'line', textContent: T('Limpar cortes'), onclick: () => cleanCuts() })));
  box.append(el('h3', { textContent: T('Caixa de corte') }));
  if (!v.box) box.append(el('div', { className: 'btns' }, b(T('Em todo o modelo'), () => newBox(false)), b(T('Na seleção'), () => newBox(true), !v.selection.size)), el('p', { className: 'note', textContent: T('Mostra só o que está dentro da caixa. Arraste as setas de cada face no modelo.') }));
  else {
    const k = v.box, all = v.bounds(), S = v.ref.origin, m = el('div', { className: 'm' });
    for (const ax of ordem()) for (const side of sinal(ax) < 0 ? [1, 0] : [0, 1]) {
      const get = () => (side ? k.max : k.min).getComponent(ax), lo = Math.min(all.min.getComponent(ax) - v.slack(.05), get()), hi = Math.max(all.max.getComponent(ax) + v.slack(.05), get());
      const val = el('span'), show = () => { val.textContent = fmtM((get() + S[ax]) * sinal(ax)); }; show();
      const r = el('input', { type: 'range', min: lo, max: hi, step: 'any', value: get(), disabled: !k.on, ariaLabel: `${letra(ax)} ${side === (sinal(ax) > 0 ? 1 : 0) ? T('máx.') : T('mín.')}`, oninput: e => { v.moveFace(ax, side, Number(e.target.value)); show(); mark(); } });
      if (sinal(ax) < 0) r.style.direction = 'rtl'; r.sync = () => { r.value = get(); show(); };
      m.append(el('label', { className: 'rng' }, el('span', { textContent: `${letra(ax)} ${side === (sinal(ax) > 0 ? 1 : 0) ? T('máx.') : T('mín.')}` }), r, val));
    }
    box.append(el('div', { className: 'card' }, eye(!k.on, () => { k.on = !k.on; v.applyPlanes(); mark(); paintPlanes(); }), m, trash(() => { v.box = null; v.applyPlanes(); mark(); paintPlanes(); })),
      el('div', { className: 'btns', style: 'margin-top:8px' }, b(k.grips ? T('Esconder alças') : T('Mostrar alças'), () => { k.grips = !k.grips; v.redraw(); paintPlanes(); }), b(T('Ajustar à seleção'), () => newBox(true), !v.selection.size), b(T('Recomeçar'), () => newBox(false)), b(T('Apagar o que está fora'), () => erase([...v.models.values()].map(m => [m, v.outsideBox(m)])))));
  }
  const add = (t, n) => b(t, () => addCut(n));
  box.append(el('h3', { textContent: T('Planos de corte') }), el('div', { className: 'btns' }, b(T('Pela face'), () => tool('corte')), add(T('Horizontal'), [0, 0, -1]), add(T('Em X'), [-1, 0, 0]), add(T('Em Y').replace(/Y/, letra(1)), [0, -1, 0])));
  if (!v.planes.length) box.append(el('p', { className: 'note', textContent: T('Crie um plano e arraste o controle para movê-lo.') }));
  v.planes.forEach((k, i) => {
    const n = k.plane.normal, ax = Math.abs(n.z) > .999 ? 2 : Math.abs(n.x) > .999 ? 0 : Math.abs(n.y) > .999 ? 1 : -1, [lo, hi] = v.planeRange(k), info = el('div', { className: 'd' });
    const show = () => { const p = -k.plane.constant; info.textContent = ax < 0 ? T('Posição {0}', fmtM(p - lo)) : `${letra(ax)} = ${fmtM((p * n.getComponent(ax) + v.ref.origin[ax]) * sinal(ax))}`; }; show();
    box.append(el('div', { className: 'card' }, eye(!k.on, () => { k.on = !k.on; v.applyPlanes(); mark(); paintPlanes(); }), el('div', { className: 'm' }, el('div', { className: 'v', textContent: ax === 2 ? T('Corte horizontal') : ax < 0 ? T('Corte pela face') : T('Corte em {0}', letra(ax)) }), el('input', { type: 'range', min: lo, max: hi, step: 'any', value: -k.plane.constant, ariaLabel: T('Posição do corte'), oninput: e => { k.plane.constant = -Number(e.target.value); v.applyPlanes(); show(); mark(); } }), info),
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
const porCor = m => { if (!m.tintas.size) return undefined; const o = {}; for (const [e, h] of m.tintas) (o[h] ||= []).push(e); return o; };
const porVeu = m => { if (!m.vidros.size) return undefined; const o = {}; for (const [e, a] of m.vidros) (o[a] ||= []).push(e); return o; };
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

/* ---------- imagens anotadas ---------- */
const shotsN = () => { setTimeout(fitBar); if (B.gal) B.gal.lastChild.textContent = T('Galeria') + (shots.length ? ` (${shots.length})` : ''); };
async function capture() {
  if (!v.models.size || document.querySelector('dialog[open]')) return; const url = await new Promise(async ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(new Blob([await v.image()], { type: 'image/png' })); });
  let n = shots.length + 1; while (shots.some(s => s.name === T('Imagem {0}', n))) n++; const s = { name: T('Imagem {0}', n), note: '', url, shapes: [] };
  await annotate(s, { el, svg, toast, fresh: true, keep: async a => { s.shapes = a; s.th = await thumb(url, a); shots.push(s); mark(); shotsN(); toast(T('Imagem guardada na galeria. Quando terminar, abra a Galeria para exportar tudo junto.')); } });
}
function gallery() {
  if (document.querySelector('dialog[open]')) return; const skip = new Set(), grid = el('div', { className: 'gal' }), msg = el('span', { className: 'note' }), chosen = () => shots.filter(s => !skip.has(s));
  const run = f => async () => { msg.textContent = T('Exportando…'); pdf.disabled = pngs.disabled = true; try { msg.textContent = (await f(chosen())) || ''; } catch (e) { msg.textContent = T('Não foi possível exportar: {0}', errText(e)); } upd(); };
  const pdf = el('button', { className: 'primary', textContent: T('Exportar em um PDF'), onclick: run(async l => { const pages = []; for (const s of l) pages.push({ title: s.name, note: s.note, jpg: await flatten(s.url, s.shapes, 'image/jpeg') }); const p = await window.pc.saveReport(T('imagens') + '.pdf', makePdf(pages)); return p && T('Arquivo salvo em {0}.', p); }) });
  const pngs = el('button', { className: 'line', textContent: T('Exportar em PNG'), onclick: run(async l => { const dir = await window.pc.pickDir(); if (!dir) return; let i = 0; for (const s of l) await window.pc.saveShot(dir, `${String(++i).padStart(2, '0')} ${s.name}`, await flatten(s.url, s.shapes)); return T('{0} imagens salvas em {1}.', l.length, dir); }) });
  const upd = () => { pdf.disabled = pngs.disabled = !chosen().length; shotsN(); }, move = (i, k) => { const [s] = shots.splice(i, 1); shots.splice(i + k, 0, s); mark(); paint(); };
  const paint = () => {
    grid.replaceChildren(...shots.map((s, i) => { const th = el('img', { alt: '', src: s.th || '' }); if (!s.th) thumb(s.url, s.shapes).then(u => { s.th = th.src = u; });
      const edit = () => { d.close(); annotate(s, { el, svg, toast, keep: async a => { if (JSON.stringify(a) !== JSON.stringify(s.shapes)) { s.shapes = a; s.th = await thumb(s.url, a); mark(); } } }).then(gallery); };
      return el('div', { className: 'shot' }, el('button', { className: 'th', title: T('Abrir e editar as anotações'), ariaLabel: T('Abrir e editar as anotações'), onclick: edit }, th),
        el('div', { className: 'row' }, el('input', { type: 'checkbox', checked: !skip.has(s), title: T('Incluir na exportação'), ariaLabel: T('Incluir na exportação'), onchange: e => { e.target.checked ? skip.delete(s) : skip.add(s); upd(); } }), el('input', { type: 'text', value: s.name, ariaLabel: T('Nome da imagem'), onchange: e => { s.name = e.target.value.trim() || s.name; e.target.value = s.name; mark(); } })),
        el('textarea', { rows: 2, value: s.note || '', placeholder: T('Comentário'), ariaLabel: T('Comentário'), onchange: e => { s.note = e.target.value; mark(); } }),
        el('div', { className: 'row' }, el('button', { className: 'line', textContent: T('Editar'), onclick: edit }), el('span', { style: 'flex:1' }), el('button', { textContent: '←', title: T('Mover para antes'), ariaLabel: T('Mover para antes'), disabled: !i, onclick: () => move(i, -1) }), el('button', { textContent: '→', title: T('Mover para depois'), ariaLabel: T('Mover para depois'), disabled: i === shots.length - 1, onclick: () => move(i, 1) }), trash(() => { shots.splice(i, 1); mark(); paint(); }))); }));
    if (!shots.length) grid.append(el('p', { className: 'note', textContent: T('Nenhuma imagem ainda. Use Imagem na barra para capturar a vista e anotar.') })); upd();
  };
  const d = el('dialog', { className: 'galeria' }, el('h2', { textContent: T('Galeria de imagens') }), el('p', { className: 'note', textContent: T('As anotações continuam editáveis. Salve o projeto para guardar a galeria.') }), grid, el('div', { className: 'btns end' }, msg, el('button', { className: 'line', textContent: T('Fechar'), onclick: () => d.close() }), pngs, pdf));
  d.onclose = () => d.remove(); paint(); document.body.append(d); d.showModal();
}
// Só aceita o que o próprio editor grava
const okShot = s => s && typeof s.url === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(s.url) && Array.isArray(s.shapes) && s.shapes.every(a => /^(text|note|arrow|line|pen|mark|oval|rect|cloud|num|blur)$/.test(a.k) && /^#[0-9a-f]{6}$/.test(a.c) && [0, 1, 2].includes(a.w) && Array.isArray(a.p) && a.p.length >= (/^(text|num|pen|mark)$/.test(a.k) ? 1 : 2) && a.p.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)) && (a.t === undefined || typeof a.t === 'string'));

/* ---------- versão nova do arquivo ---------- */
// Tudo o que foi feito num modelo, com o retrato das peças mexidas para achá-las na próxima leitura
function foto(d) {
  const m = v.models.get(d.id), usa = new Set([...m.tintas.keys(), ...m.vidros.keys(), ...m.moves.keys(), ...m.hidden, ...m.deleted, ...m.supr, ...(d.edits?.keys() || []), ...(d.mat?.keys() || []), ...(d.pesoM?.keys() || []), ...(d.tubM?.keys() || []), ...(v.selection.get(d.id) || []), ...views.flatMap(w => w.vis?.[d.id]?.hidden || [])]);
  const c = co.state([...v.models.keys()]), k = [...v.models.keys()].indexOf(d.id); for (const x of c.sets) for (const [i, l] of x.ids || []) if (i === k) l.forEach(e => usa.add(e)); for (const x of c.clash?.list || []) for (const [i, e] of [x.a, x.b]) if (i === k) usa.add(e);
  return { path: d.path, at: d.at, off: m.off, rot3: m.rot3, scale: m.scale !== 1 ? m.scale : undefined, origem: m.origin, giro: m.rot3.some(Boolean) ? m.c0.toArray().map((x, j) => x + m.origin[j]) : undefined, moves: [...m.moves].map(([e, D]) => [e, [...D.elements]]), edits: d.edits?.size ? [...d.edits].map(([e, x]) => [e, [...x]]) : undefined, plan: planState(m), d2: D2 ? d.st : undefined, yup: m.yup, color: m.color || null, tintas: porCor(m), vidros: porVeu(m), materiais: pes.porMat(d), pesos: pes.porPeso(d), paredes: tub.porModelo(d), suprimidos: m.supr.size ? [...m.supr] : undefined, unit: d.unit || undefined, visible: m.visible, hidden: [...m.hidden], ocultasDoArquivo: d.hidden?.length && d.hidden.every(e => m.hidden.has(e)) ? true : undefined, deleted: [...m.deleted], cad: D2 ? ed2.estado(d) : undefined, retrato: d.path === BONECO ? undefined : retrato(d, m, usa) };
}
const nAlt = (d, m) => { const h = new Set(d.hidden || []); return new Set([...m.tintas.keys(), ...m.vidros.keys(), ...m.moves.keys(), ...m.deleted, ...m.supr, ...[...m.hidden].filter(e => !h.has(e)), ...(d.edits?.keys() || []), ...(d.mat?.keys() || []), ...(d.pesoM?.keys() || []), ...(d.tubM?.keys() || [])]).size + (m.color ? 1 : 0); };
const soDesenho = () => { for (let i = history.length - 1; i >= 0; i--) { const h = history[i]; if (!(h.marks || h.notes || h.measures || h.cuts) || h.scale) history.splice(i, 1); } }; // desfazer do que é das peças não vale para as novas
async function atualizaDoc(d, path = d.path) {
  if (loading || switching) { toast(T('Espere os arquivos terminarem de abrir.')); return; }
  if (D2) { const a = d2.atual; d2.guarda(); for (const x of [...docs.values()].filter(x => x.path === d.path && v.models.has(x.id))) await troca(x, path, a); } else await troca(d, path);
}
async function troca(d, path, ativo) {
  if (!v.models.has(d.id) || d.atualizando) return; const agora = d.base && path === d.path ? await window.pc.vigVe(Object.keys(d.base)).catch(() => null) : null; if (!v.models.has(d.id) || d.atualizando) return;
  // Peças alteradas com a montagem aberta: só elas são lidas do próprio arquivo
  const opt = { ...foto(d), path, troca: true, mudadas: agora ? [...new Set([...(d.mudadas || []), ...Object.keys(d.base).filter(f => f !== d.path && agora[f] && agora[f] !== d.base[f])])] : undefined }, mexidas = nAlt(d, v.models.get(d.id)), ordem = [...v.models.keys()], c0 = co.state(ordem); d.atualizando = true; paintModels(); let n;
  try { n = await load(path, opt); } catch { d.atualizando = false; parados = parados.filter(x => x.opt !== opt); paintModels(); if (docs.has(d.id)) toast(T('A versão que já estava aberta continua como estava.')); return; }
  if (!docs.has(d.id)) { close(n.id); return; } const nd = docs.get(n.id), par = nd.par || new Map(), muda = l => (l || []).map(e => par.get(e)).filter(e => e !== undefined), sel = muda([...(v.selection.get(d.id) || [])]), k = ordem.indexOf(d.id); nd.adj = d.adj; nd.altA = d.altA; nd.tick = d.tick; nd.troca = false; if (!D2 && d.st) nd.st = d.st;
  if (D2) { nd.st = d.st; if (ativo === d.id) d2.ativa(n.id, d2.atual === n.id); d2.solta(d.id); }
  for (const w of views) if (w.vis?.[d.id]) { w.vis[n.id] = { ...w.vis[d.id], hidden: muda(w.vis[d.id].hidden) }; delete w.vis[d.id]; }
  d.worker?.terminate(); docs.delete(d.id); v.removeModel(d.id); ordem[k] = n.id; for (const M of [docs, v.models]) { const t = [...M], pos = x => { const i = ordem.indexOf(x[0]); return i < 0 ? 1e9 : i; }; t.sort((a, b) => pos(a) - pos(b)); M.clear(); t.forEach(([a, b]) => M.set(a, b)); }
  for (const s of c0.sets) if (s.ids) s.ids = s.ids.map(([i, l]) => [i, i === k ? muda(l) : l]).filter(x => x[1].length); if (c0.clash) c0.clash.list = c0.clash.list.map(x => ({ ...x, a: x.a[0] === k ? [k, par.get(x.a[1])] : x.a, b: x.b[0] === k ? [k, par.get(x.b[1])] : x.b })).filter(x => x.a[1] !== undefined && x.b[1] !== undefined);
  if (c0.sets.length || c0.clash) co.restore(c0, ordem); else co.drop(); soDesenho(); if (sel.length) v.setSelection(new Map([...v.selection, [n.id, new Set(sel)]])); if (D2 && ativo !== d.id) d2.ativa(d2.atual); pes.mudou(); mark(); paintAll(); selected(true); v.redraw();
  d.avisoT?.remove(); toast(T('{0} atualizado.', nd.name) + (mexidas ? ' ' + (nd.perdidas ? T('O que você fez foi mantido, menos em {0}, que não encontrei na versão nova.', P(nd.perdidas, 'peça', 'peças')) : T('O que você fez foi mantido.')) : ''), nd.perdidas ? 'alerta' : false);
}
async function substitui(d) { const [p] = await window.pc.pick(D2 ? 'desenhos' : 'locate'); if (p && docs.has(d.id)) atualizaDoc(d, p); }
function limpaDoc(d) {
  const m = v.models.get(d.id), g = el('dialog', { className: 'about' }, el('h2', { textContent: T('Limpar alterações') }), el('p', { textContent: D2 ? T('Desfaz todas as edições feitas aqui em "{0}" e abre o desenho de novo. Não dá para desfazer.', d.name) : T('Volta as peças de "{0}" a como vieram no arquivo: cores, transparência, peças movidas, ocultas, suprimidas e apagadas, propriedades, materiais, pesos e espessuras de tubo. A posição e a escala do modelo ficam. Não dá para desfazer.', d.name) }),
    el('div', { className: 'btns end' }, el('button', { className: 'line', textContent: T('Cancelar'), onclick: () => g.close() }), el('button', { className: 'primary', textContent: T('Limpar'), onclick: () => { g.close(); if (docs.has(d.id)) faz(); } })));
  const faz = () => {
    if (D2) { const p = d.path; [...docs.values()].filter(x => x.path === p).forEach(x => close(x.id)); setTimeout(() => d2.abre(p), 80); return; }
    if (m.trocas?.size) v.desvaza(m); v.setMoveState([...m.moves.keys()].map(e => [m.id, e, null])); v.setTintas(m, [...m.tintas.keys()].map(e => [e, null])); v.setVidros(m, [...m.vidros.keys()].map(e => [e, null])); if (m.color) v.setColor(m, null); v.setDeleted(m, [...m.deleted], false); v.setSupr(m, [...m.supr], false); m.hidden = new Set((d.hidden || []).filter(e => m.items.has(e))); v.refreshHidden(m);
    d.mat?.clear(); d.pesoM?.clear(); d.pesoG?.clear(); d.tubM?.clear(); if (d.edits?.size) { d.edits.clear(); afterEdit([d]); } soDesenho(); corV++; v.applyMats(); tub.refaz(m); pes.mudou(); mark(); paintAll(); selected(true); v.redraw(); toast(T('{0} voltou a como veio no arquivo.', d.name));
  };
  g.onclose = () => g.remove(); document.body.append(g); g.showModal();
}
// De tempos em tempos compara data e tamanho dos arquivos abertos com os da leitura. Só avisa quando duas olhadas seguidas dão o mesmo, para não pegar o arquivo no meio da gravação
let olhando = false; async function olha() {
  if (olhando || document.hidden) return; olhando = true; try {
    const l = [...docs.values()].filter(d => d.base && v.models.has(d.id) && !d.atualizando); if (!l.length) return; const agora = await window.pc.vigVe([...new Set(l.flatMap(d => Object.keys(d.base)))]); let novo = false;
    for (const d of l) { const ch = Object.keys(d.base).filter(f => agora[f] && d.base[f] && agora[f] !== d.base[f]), k = ch.map(f => f + agora[f]).join('\n'); if (k !== d.visto) { d.visto = k; continue; } const n = ch.length ? ch.map(f => f.split(/[\\/]/).pop()) : null; if ((n || []).join() === (d.mudou || []).join()) continue; if (n && !d.mudou) d.avisoT = toast(T('"{0}" mudou no disco. Clique em Atualizar no cartão dele, em Modelos, para carregar a versão nova.', d.name), 'alerta'); d.mudou = n; novo = true; }
    if (novo) paintModels();
  } catch { /* tenta na próxima */ } finally { olhando = false; }
}
(async () => { for (;;) { const t = performance.now(); await olha(); await new Promise(r => setTimeout(r, Math.max(4000, (performance.now() - t) * 15))); } })(); window.addEventListener('focus', () => { olha(); setTimeout(olha, 900); });
const mudouJa = async d => { const b = d.base; if (!b?.[d.path]) return false; const x = (await window.pc.vigVe([d.path]))[d.path]; return !!x && x !== b[d.path]; };

/* ---------- projeto ---------- */
async function save() {
  if (!v.models.size || loading) return;
  if (D2) d2.guarda(); const order = [...v.models.keys()];
  const data = { app: 'Prosperus View', version: 1, modo: D2 ? '2d' : undefined, ref: v.ref, cam: v.camState(), planes: planeState(), box: boxState(), style: v.style, measures: v.measures.map(({ kind, pts, on, neg, h }) => ({ kind, pts, on, neg, h })), marks: pts.state(), notes: rev.state(), esconde: mos.state(), vertical: VERT.y ? 'y' : undefined,
    models: visState().map((s, i) => { const f = foto(docs.get(order[i])); return { ...f, retrato: f.retrato?.length ? JSON.stringify(f.retrato) : undefined, visible: s.on, hidden: s.hidden }; }),
    views: views.map(w => ({ ...w, vis: w.vis && order.map(id => w.vis[id] || null) })), shots: shots.map(({ name, note, url, shapes }) => ({ name, note, url, shapes })), ...co.state(order), materiais: pes.estado(), grupos: pes.grupos(), tubos: tub.estado() };
  try { const p = await window.pc.saveProject(projectPath, data); if (p) { projectPath = p; mark(false); title(); toast(T('Projeto salvo. Ele aponta para os arquivos originais, que continuam onde estão.')); } }
  catch (e) { toast(T('Não foi possível salvar o projeto nesse local.'), true); }
}
async function openProject(path) {
  if (loading) return;
  if (dirty && !confirm(T('O projeto atual tem alterações não salvas. Abrir outro mesmo assim?'))) return;
  if (!path) [path] = await window.pc.pick('project'); if (!path) return;
  let d; try { d = await window.pc.readProject(path); if (!Array.isArray(d.models) || !d.ref) throw 0; } catch { toast(T('Esse arquivo não é um projeto válido do Prosperus View.'), true); return; }
  if (!!D2 !== (d.modo === '2d')) { D2 ? window.pc.abrir3d([path]) : window.pc.lote.abrir([path]); toast(D2 ? T('Este projeto é de modelos 3D e foi para a outra janela.') : T('Este projeto é de desenhos 2D e foi para o ambiente 2D.')); return; }
  parados = []; for (const id of [...docs.keys()]) { docs.get(id).worker?.terminate(); docs.delete(id); v.removeModel(id); }
  v.setTool('select'); v.selection.clear(); history.length = 0; v.ref = d.ref; VERT.y = d.vertical === 'y'; const ids = []; let lost = 0;
  const paths = []; for (const m of d.models) { let p = m.path === BONECO && Array.isArray(m.at) && m.at.length === 3 && m.at.every(Number.isFinite) ? BONECO : m.found; if (!p) { toast(T('Arquivo não encontrado: {0}. Indique onde ele está.', m.path)); [p] = await window.pc.pick('locate'); } paths.push(p); }
  for (const r of await Promise.allSettled(d.models.map((m, i) => (paths[i] ? load(paths[i], m) : Promise.reject(0))))) { if (r.status === 'fulfilled') ids.push(r.value.id); else { ids.push(null); lost++; } }
  if (!v.models.size) { v.ref = null; paintAll(); toast(T('Nenhum modelo do projeto pôde ser aberto.'), true); return; }
  v.measures = d.measures || []; pts.restore(d.marks); rev.restore(d.notes); mos.restore(d.esconde); setBox(d.box); setPlanes(d.planes);
  // O arquivo pode ter mudado desde que o projeto foi salvo: conjuntos, interferências e vistas passam para os números novos das peças
  const pares = ids.map(i => (i ? docs.get(i).par : null)), novoN = ([i, e]) => [i, pares[i] ? pares[i].get(e) : e]; for (const x of Array.isArray(d.sets) ? d.sets : []) if (Array.isArray(x.ids)) x.ids = x.ids.map(([i, l]) => [i, pares[i] ? l.map(e => pares[i].get(e)).filter(e => e !== undefined) : l]); if (Array.isArray(d.clash?.list)) d.clash.list = d.clash.list.filter(c => Array.isArray(c?.a) && Array.isArray(c?.b)).map(c => ({ ...c, a: novoN(c.a), b: novoN(c.b) }));
  for (const i of ids) { const x = i && docs.get(i); if (x?.perdidas) toast(T('"{0}" mudou desde que o projeto foi salvo. O que você fez foi mantido, menos em {1}, que não encontrei na versão nova.', x.name, P(x.perdidas, 'peça', 'peças')), 'alerta'); }
  co.restore(d, ids); pes.traz(d.materiais); pes.trazG(d.grupos); tub.restaura(d.tubos);
  views = (d.views || []).map(w => ({ ...w, vis: w.vis && Object.fromEntries((w.vis || []).map((s, i) => [ids[i], s && pares[i] ? { ...s, hidden: (s.hidden || []).map(e => pares[i].get(e)).filter(e => e !== undefined) } : s]).filter(([a, b]) => a && b)) }));
  shots = (Array.isArray(d.shots) ? d.shots : []).filter(okShot).map(s => ({ name: String(s.name || ''), note: String(s.note || ''), url: s.url, shapes: s.shapes })); shotsN();
  if (d.style) { v.setStyle(d.style); sync(); } v.setCam(d.cam); projectPath = path; dirty = true; mark(false); if (lost) mark(); paintAll();
}

/* ---------- exportar e converter ---------- */
let nuvemMax = 1e7; // pontos que saem no NWD
const stem = n => n.replace(/\.\w+$/, '');
function exportDlg(soSel = null) {
  if (!v.models.size || loading) return;
  const all = [...v.models.values()].filter(m => !m.plan && !m.boneco); if (!all.length) return; const painted = all.some(m => m.color || m.tintas.size), tk = soSel || marcados(), d = el('dialog', { className: 'exp' }, el('h2', { textContent: T('Exportar ou converter') })); if ([...v.models.values()].some(m => m.plan)) d.append(el('p', { className: 'note', textContent: T('As plantas 2D são só referência e não entram na exportação.') }));
  const rad = (name, t, on) => { const r = el('input', { type: 'radio', name, checked: on, onchange: () => upd() }); return [r, el('label', {}, r, el('span', { textContent: t }))]; };
  const checks = all.map(m => el('input', { type: 'checkbox', checked: true, onchange: () => upd() })), cor = el('input', { type: 'checkbox', checked: true }), vis = el('input', { type: 'checkbox', onchange: () => upd() });
  const shown = m => m.visible && (!m.hidden.size || [...m.items.keys()].some(e => !v.off(m, e)));
  const [, ifcL] = rad('fmt', T('IFC: mantém propriedades, classes e geometria original'), true), [step, stepL] = rad('fmt', T('STEP: só a geometria, em faces planas, com nomes e cores'), false), [dwg, dwgL] = rad('fmt', T('DWG: malhas 3D para AutoCAD, com camadas e cores'), false), [nwd, nwdL] = rad('fmt', T('NWD: para o Navisworks, com árvore, cores e propriedades'), false), [nwc, nwcL] = rad('fmt', T('NWC: cache do Navisworks, para anexar no Manage ou Simulate'), false);
  const [, oneL] = rad('modo', T('Juntar tudo em um arquivo'), true), [two, twoL] = rad('modo', T('Dois arquivos: modelos IFC em um e STEP ou DWG em outro'), false), [each, eachL] = rad('modo', T('Um arquivo para cada modelo'), false);
  const modes = el('div', { className: 'sep' }, oneL, twoL, eachL), note = el('p', { className: 'note' });
  const only = el('input', { type: 'checkbox', checked: tk.size > 0, onchange: () => upd() }), kv = new Map(), kept = m => { const k = m.id + ':' + vis.checked; if (!kv.has(k)) kv.set(k, new Set([...(tk.get(m.id) || [])].filter(e => !m.supr.has(e) && (!vis.checked || !m.hidden.has(e))))); return kv.get(k); }, tris = m => (only.checked ? [...kept(m)].reduce((s, e) => s + m.items.get(e).reduce((q, p) => q + p[2], 0), 0) / 3 : docs.get(m.id).tris);
  const picked = () => all.filter((m, i) => checks[i].checked && (!vis.checked || (only.checked ? m.visible : shown(m))) && (!only.checked || kept(m).size)), mixed = l => l.some(m => m.step) && l.some(m => !m.step);
  // Modelo que não cabe folgado na memória: sai pelo disco, mais devagar
  const enorme = l => l.some(m => m.eco) || l.reduce((n, m) => n + tris(m), 0) > 4e6 || l.reduce((n, m) => n + m.items.size, 0) > 1.5e5, aviso = el('p', { className: 'av demora', hidden: true });
  const upd = () => {
    { const g = enorme(picked()); aviso.hidden = !g; if (g) aviso.textContent = T('Modelo muito grande: o programa vai usar o disco como memória, e a exportação pode levar vários minutos.') + (dwg.checked ? ' ' + T('Se não couber em um DWG só, ele sai em vários arquivos.') : ''); }
    all.forEach((m, i) => { checks[i].disabled = only.checked && !tk.has(m.id); }); const l = picked(), T3 = l.reduce((n, m) => n + tris(m), 0); go.disabled = !l.length; batBox.hidden = !bat.checked; if (bat.checked) levels(l); modes.hidden = l.length < 2 || bat.checked; twoL.hidden = !mixed(l);
    note.textContent = (only.checked ? T(soSel ? 'Saem só os elementos selecionados: {0}. ' : 'Saem só os elementos marcados na árvore: {0}. ', N(l.reduce((n, m) => n + kept(m).size, 0))) : '') + (step.checked ? T('No STEP, curvas viram faces planas e as propriedades não são levadas. ') + (T3 > 2e6 ? T('Este conjunto é grande demais para STEP: o arquivo pode ter centenas de MB e outros programas podem não abrir. Prefira IFC ou DWG, que ficam várias vezes menores, ou marque só o necessário. ') : T3 > 100000 ? T('Este conjunto é muito detalhado: o arquivo pode passar de 50 MB e demorar para abrir em outros programas; marque só o necessário. ') : '') : dwg.checked ? T('No DWG, as peças saem como malhas, não como sólidos editáveis. ') : l.some(m => m.step) ? T('Peças STEP e DWG entram no IFC como elementos genéricos, com faces planas. ') : '') + (vis.checked ? T('Elementos ocultos não saem; os cortados saem inteiros. ') : only.checked ? T(soSel ? 'Saem também os selecionados que estão ocultos ou cortados. ' : 'Saem também os marcados que estão ocultos ou cortados. ') : T('Os modelos saem na posição em que estão na tela, inclusive elementos ocultos ou cortados. ')) + (l.some(m => m.deleted.size) ? T('Os elementos apagados não saem. ') : '') + T('Os originais não são alterados.');
  };
  if (tk.size) d.append(el('label', {}, only, el('b', { textContent: soSel ? T('Somente a seleção') : T('Somente os marcados na árvore') }), el('small', { textContent: N([...tk.values()].reduce((s, x) => s + x.size, 0)) })), el('div', { className: 'sep' }));
  d.append(...all.map((m, i) => el('label', {}, checks[i], el('span', { textContent: m.name }), el('small', { textContent: docs.get(m.id).schema }))), el('div', { className: 'sep' }, ifcL, stepL, dwgL, nwdL, nwcL), modes);
  const nuvSel = el('select', { ariaLabel: T('Pontos das nuvens'), onchange: () => { nuvemMax = +nuvSel.value; } }, ...[[3e6, 'Até 3 milhões (leve)'], [1e7, 'Até 10 milhões'], [3e7, 'Até 30 milhões'], [0, 'Todos os carregados']].map(([k, t]) => el('option', { value: k, textContent: T(t) }))); nuvSel.value = nuvemMax; const nuvBox = el('label', { className: 'fld' }, el('span', { textContent: T('Pontos das nuvens no NWD ou NWC') }), nuvSel); if (all.some(m => m.nuvens)) d.append(nuvBox);
  d.append(el('label', { className: 'sep' }, vis, el('span', { textContent: T('Somente o que está visível') })));
  // Lotes
  const bat = el('input', { type: 'checkbox', onchange: () => upd() }), lim = el('input', { type: 'number', min: 1, max: 4000, step: 1, value: 50, ariaLabel: T('Tamanho máximo de cada arquivo (MB)') }), how = el('select', { ariaLabel: T('Separar') }), batBox = el('div', { className: 'lote' }, el('label', { className: 'fld' }, el('span', { textContent: T('Tamanho máximo de cada arquivo (MB)') }), lim), el('label', { className: 'fld' }, el('span', { textContent: T('Separar') }), how), el('p', { className: 'note', textContent: T('Segue a árvore do projeto original e nunca corta uma peça. Os arquivos saem numa pasta nova, com os nomes 1.1, 1.2, 2.1…, e um índice em CSV diz o que há em cada um.') }));
  d.append(el('label', {}, bat, el('span', { textContent: T('Dividir em lotes') })), batBox); let sig = '';
  const levels = l => { const s = l.map(m => m.id).join() + vis.checked + only.checked; if (s === sig) return; sig = s; const was = how.value, R = l.map(m => lotTree(m, vis.checked, only.checked && kept(m))), opt = [['0', T('Juntar segmentos vizinhos até o limite')]]; let last = 0; for (let k = 1; k <= 5; k++) { const S = R.flatMap(r => nivel(r, k)); if (S.length === last) continue; last = S.length; if (S.length < 2) continue; if (S.length > 3000) break; opt.push([String(k), T('Um arquivo por segmento: {0} ({1}…)', N(S.length), S.slice(0, 2).map(n => n.name).filter(Boolean).join(', ').slice(0, 50))]); } how.replaceChildren(...opt.map(([k, t]) => el('option', { value: k, textContent: t }))); if (opt.some(o => o[0] === was)) how.value = was; };
  if (painted) d.append(el('label', {}, cor, el('span', { textContent: T('Levar as cores que escolhi') })));
  const bar = el('div', { className: 'bar', hidden: true }, el('i')), msg = el('p', { className: 'err', hidden: true });
  const go = el('button', { className: 'primary', textContent: T('Exportar') }), no = el('button', { className: 'line', textContent: T('Cancelar'), onclick: () => (ctl ? ctl.cancel() : d.close()) }); let ctl = null;
  go.onclick = async () => {
    msg.hidden = true; const t0 = Date.now(), list = picked(), fmt = nwd.checked ? 'nwd' : nwc.checked ? 'nwc' : dwg.checked ? 'dwg' : step.checked ? 'step' : 'ifc', ext = '.' + fmt; go.disabled = true;
    if (bat.checked) {
      const mb = Number(lim.value); if (!(mb >= 1)) { go.disabled = false; msg.hidden = false; msg.textContent = T('Digite o tamanho máximo, a partir de 1 MB.'); return; }
      let halt = false, r = null; ctl = { cancel() { halt = true; no.disabled = true; ctl.stop?.(); }, get halt() { return halt; } }; bar.hidden = false; note.textContent = T('Exportando…'); diag('exportar em lotes', { formato: fmt, limiteMB: mb, modelos: list.length });
      try { r = await exportLots(list, fmt, mb * 1e6, Number(how.value), painted && cor.checked, vis.checked, ctl, only.checked && kept, (p, n) => { bar.firstChild.style.width = p * 100 + '%'; note.textContent = T('{0} arquivos prontos…', n); }); if (r) { toast(T('{0} arquivos salvos em {1}.', r.files, r.dir) + (r.over ? ' ' + T('{0} deles passam do limite, porque têm uma peça só, que não dá para dividir.', r.over) : '')); if (r.notes.length) toast(r.notes.join(' '), 'alerta'); diag('exportado em lotes', { arquivos: r.files, segundos: Math.round((Date.now() - t0) / 1000) }); d.close(); } }
      catch (e) { if (!halt) diag('falhou ao exportar', { formato: fmt, msg: errText(e).slice(0, 400), pilha: String(e?.stack || '').slice(0, 700) }); msg.hidden = false; msg.textContent = halt ? T('Exportação interrompida. Os arquivos já prontos ficaram na pasta.') : T('Não foi possível exportar: {0}', errText(e)); }
      ctl = null; no.disabled = false; bar.hidden = true; upd(); return;
    }
    const sets = list.length > 1 && each.checked ? list.map(m => [m]) : two.checked && mixed(list) ? [list.filter(m => !m.step), list.filter(m => m.step)] : [list], saved = [], notes = new Set(); diag('exportar', { formato: fmt, modelos: list.map(m => known.get(m.name)), triangulos: list.reduce((n, m) => n + docs.get(m.id).tris, 0), heapMB: heap() });
    try {
      const dir = sets.length > 1 ? await window.pc.pickDir() : null;
      if (sets.length === 1 || dir) for (const l of sets) {
        const name = (l.length === 1 ? stem(l[0].name) + (only.checked ? (soSel ? T('-selecionados') : T('-marcados')) : sets.length === 1 && l[0].name.toLowerCase().endsWith(ext) ? T('-exportado') : '') : l.length === list.length ? T('modelos-juntos') : l[0].step ? T('steps-juntos') : T('ifcs-juntos')) + ext;
        const r = await exportSet(l, list, name, dir, fmt, painted && cor.checked, vis.checked, p => { const q = (saved.length + p) / sets.length * 100; bar.hidden = false; bar.firstChild.style.width = q + '%'; no.onclick = () => pararExp.stop?.(); note.textContent = T('Exportando… {0}%', Math.floor(q)); }, only.checked ? { de: kept, max: Infinity, ok: () => true, ctl: {} } : undefined);
        if (!r) break; saved.push(r.path); r.notes.forEach(n => notes.add(n));
      }
      if (saved.length) { diag('exportado', { formato: fmt, segundos: Math.round((Date.now() - t0) / 1000), heapMB: heap() }); toast((saved.length > 1 ? T('{0} arquivos salvos em {1}.', saved.length, dir) : T('Arquivo salvo em {0}.', saved[0]))); if (notes.size) toast([...notes].join(' '), 'alerta'); d.close(); }
    } catch (e) { diag('falhou ao exportar', { formato: fmt, msg: errText(e).slice(0, 400), pilha: String(e?.stack || '').slice(0, 700), heapMB: heap() }); msg.hidden = false; msg.textContent = T('Não foi possível exportar: {0}', errText(e)) + (saved.length ? T(' Já salvos: {0}.', saved.map(p => p.split(/[\\/]/).pop()).join(', ')) : ''); }
    no.disabled = false; no.onclick = () => (ctl ? ctl.cancel() : d.close()); bar.hidden = true; upd();
  };
  d.oncancel = e => { if (no.disabled || ctl) e.preventDefault(); };
  upd(); d.append(note, aviso, bar, msg, el('div', { className: 'btns end' }, no, go)); d.onclose = () => d.remove(); document.body.append(d); d.showModal();
}
// Árvore do modelo só com o que vai sair, pesada pelos triângulos
function lotTree(m, seen, so) { const d = docs.get(m.id), has = e => m.items.has(e) && !v.fora(m, e) && !(so && !so.has(e)) && !(seen && m.hidden.has(e)); return podar(d.tree, has, e => m.items.get(e).reduce((s, p) => s + p[2], 0) / 3, e => (d.names && d.names[e]) || d.els[e]?.[1] || (d.els[e] ? cls(d.els[e][0]) : ''), [...m.items.keys()].filter(has)); }
async function exportLots(list, fmt, max, level, colors, seen, ctl, de, progress) {
  const root = await window.pc.pickDir(); if (!root) return null; const dir = await window.pc.makeDir(root, (list.length === 1 ? stem(list[0].name) : T('modelos')) + ' - ' + T('lotes')), rows = [], notes = new Set(), trees = list.map(m => lotTree(m, seen, de && de(m))), total = trees.reduce((s, t) => s + t.w, 0) || 1; let gone = 0, files = 0, over = 0; progress(0, 0);
  for (const [i, m] of list.entries()) {
    const t = trees[i], d = docs.get(m.id); if (!t.w) continue; const segs = level ? nivel(t, level) : nivel(t, 1), ratio = fmt === 'ifc' && !m.step ? 60 : { ifc: 25, step: 110, dwg: 15, nwd: 12, nwc: 12 }[fmt], tag = n => (level && n.length === 1 && n[0].name ? ' ' + n[0].name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim().slice(0, 60) : '');
    const parent = new Map(); if (level) for (const s of segs) for (const e of pecas([s])) parent.set(e, s);
    const r = await lotes(segs, { max, ratio, juntar: !level, onDone: n => { gone += n.reduce((s, x) => s + x.w, 0); files++; progress(gone / total, files); },
      write: async (nodes, limit, no, good) => {
        if (ctl.halt) throw E('interrompido.'); const ids = pecas(nodes), keep = new Set(ids), seg = level && parent.get(ids[0]), name = `${stem(m.name)} ${no}${tag(seg ? [seg] : nodes)}.${fmt}`, w = nodes.reduce((s, x) => s + x.w, 0);
        const x = await exportSet([m], list, name, dir, fmt, colors, seen, p => progress((gone + w * p) / total, files), { keep, max: limit, ok: good, ctl }); if (!x) throw E('falha ao montar o arquivo.'); if (x.over) return null; if (x.redo) return false; x.notes.forEach(n => notes.add(n));
        rows.push([x.path.split(/[\\/]/).pop(), m.name, (seg ? [seg] : nodes).map(n => n.name || '–').slice(0, 40).join(' | ') + (nodes.length > 40 ? ` | +${nodes.length - 40}` : ''), ids.length, x.size / 1e6]); return x.size;
      } });
    over += r.over;
  }
  if (!files) throw E('nada para exportar.');
  const q = s => { s = String(s); if (/^[=+@\t\r-]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  await window.pc.saveIndex(dir, T('indice') + '.csv', strToU8('\ufeff' + [[T('Arquivo'), T('Modelo'), T('Segmentos'), T('Elementos'), 'MB'].map(q).join(';'), ...rows.map(r => [q(r[0]), q(r[1]), q(r[2]), r[3], '"' + r[4].toLocaleString(loc(), { maximumFractionDigits: 2, useGrouping: false }) + '"'].join(';'))].join('\r\n')));
  return { dir, files, over, notes: [...notes] };
}
// Propriedades de algumas peças, pedidas pelo gravador conforme ele avança
async function setsFor(d, ids) { const out = {}, nav = isNav(d.path) || d.edits?.size, t = nav ? await co.rowsOf(d, ids) : null; for (const id of ids) out[id] = [...(d.info?.[id]?.length ? [{ name: 'DWG', rows: d.info[id] }] : []), ...(d.dados?.[id]?.length ? [{ name: d.dadosNome || 'SolidWorks', rows: d.dados[id] }] : []), ...(t ? co.groups(t.get(id) || []) : [])]; return out; }
// group: tudo o que sai junto; dá o mesmo referencial a todos os arquivos, para que encaixem
// lot: { keep (ou de: modelo => peças), max, ok, ctl } grava só essas peças e desiste (devolve over) se o arquivo passar de max
// Peso, grupo e material escolhidos vão como propriedades no IFC, NWD e NWC, e este programa os lê de volta. Entram só durante a gravação
async function exportSet(models, ...a) {
  const volta = []; if (/^(ifc|nw[cd])$/.test(a[3])) for (const m of models) { const d = docs.get(m.id), x = d && !m.plan && !m.boneco ? pes.grava(d) : null; if (!x?.size) continue; const e = new Map([...(d.edits || [])].map(([k, y]) => [k, new Map(y)])); for (const [id, y] of x) { const z = e.get(id) || new Map(); for (const [k, val] of y) z.set(k, val); e.set(id, z); } volta.push([d, d.edits, d.tab]); d.edits = e; d.tab = null; }
  try { return await exportSet0(models, ...a); } finally { for (const [d, e, t] of volta) { d.edits = e; d.tab = t; } }
}
// Árvore em lista: [número, quantos filhos], na ordem em que aparece
function achata(t) { let a = new Float64Array(4096), n = 0; const pilha = [t]; while (pilha.length) { const x = pilha.pop(); if (n + 2 > a.length) { const b = new Float64Array(a.length * 2); b.set(a); a = b; } a[n++] = x.id; a[n++] = x.c.length; for (let i = x.c.length - 1; i >= 0; i--) pilha.push(x.c[i]); } return a.slice(0, n); }
const pararExp = {};
async function exportSet0(models, group, name, dir, fmt, colors, seen, progress, lot) {
  const nw = /^nw/.test(fmt), semMalha = m => m.nuvens && !m.chunks.length, foraN = nw ? 0 : models.filter(m => m.nuvens).length; if (foraN) { models = models.filter(m => !semMalha(m)); group = group.filter(m => !semMalha(m)); if (!models.length) throw E('nuvem de pontos só pode ser exportada em NWD ou NWC.'); }
  const step = fmt === 'step', faces = fmt !== 'ifc', fica = m => (lot.de ? lot.de(m) : lot.keep);
  const gi = group.filter(m => !m.step), frame = gi.find(m => m.map) || gi[0] || group[0];
  const ifc = models.filter(m => !m.step), base = ifc.find(m => m.map) || ifc[0] || models[0], order = [base, ...models.filter(m => m !== base)];
  const fams = new Set(ifc.map(m => docs.get(m.id).schema.toUpperCase()).map(s => (s.startsWith('IFC2X') ? 'IFC2X3' : s.startsWith('IFC4X') ? 'IFC4X3' : 'IFC4')));
  const path = await window.pc.ifcBegin(name, [...docs.values()].map(d => d.path), dir); if (!path) return null;
  let ok = false, size = 0, nDwg = 1; progress(0); const w = new Worker('worker-juntar.js');
  try {
    let escaladas = 0; const list = [], move = [], notes = []; if (foraN) notes.push(T('As nuvens de pontos ficaram de fora: elas só saem em NWD e NWC.')); const totN = nw ? models.reduce((s, m) => s + (m.nuvens || []).reduce((q, x) => q + x.n, 0), 0) : 0, fN = Math.min(1, (nuvemMax || Infinity) / (totN || 1)); let shift = [0, 0, 0];
    if (step && v.ref.origin.some(x => Math.abs(x) > 10000)) { shift = v.ref.origin.slice(); notes.push(T('O modelo está longe da origem, o que programas de CAD não aceitam bem; no STEP ele foi deslocado em X {0}, Y {1} e Z {2} m.', nf(-shift[0], 0), nf(-shift[1], 0), nf(-shift[2], 0))); }
    // DWG que não cabe na memória: fecha este arquivo e continua em outro, na mesma pasta
    const pasta = path.replace(/[\\/][^\\/]*$/, ''), outro = async () => { await window.pc.ifcEnd(true); nDwg++; if (!await window.pc.ifcBegin(path.split(/[\\/]/).pop().replace(/\.dwg$/i, '') + `-parte${nDwg}.dwg`, [...docs.values()].map(d => d.path), pasta)) throw E('falha ao montar o arquivo.'); };
    const teto = fmt === 'dwg' && !(lot && Number.isFinite(lot.max)) ? Math.round(Math.max(3e5, Math.min(2.2e6, (await window.pc.ram())[0] / 6000))) : 0;
    const cpus = nw ? Math.max(1, Math.min(8, NCPU - 1, Math.floor(((await window.pc.ram())[0] / 1e9 - 1) / .35))) : 1;
    const geo = async m => { const M = v.models.get(m.id), c = M.chunks[m.i], x = c.eco && !c.mem ? await c.read() : c, { pos, idx, col } = x; return { pos, idx, col: colors ? v.pintado(M, c, col, idx) : col }; };
    // Propriedades de um lote de itens da árvore, para o NWD
    const fichas = async ({ id, ids }) => { const d = docs.get(id), M = v.models.get(id), R = await co.rowsOf(d, ids.filter(e => M.items.has(e))); return ids.map(e => (R.has(e) ? co.groups(R.get(e)) : [])); };
    for (const m of order) {
      const d = docs.get(m.id), keep = lot && fica(m), tinta = colors && m.tintas.size > 0, ids = lot ? [...keep] : [...m.items.keys()], gone = lot ? new Set([...m.items.keys()].filter(e => !keep.has(e))) : seen ? new Set([...m.deleted, ...m.supr, ...[...m.hidden].filter(e => faces || !/^IfcSpace$/i.test(d.els[e][0]))]) : m.supr.size ? new Set([...m.deleted, ...m.supr]) : m.deleted, l = { name: m.name, T: v.exportT(m, frame), color: colors && !tinta ? m.color || null : null }, label = id => (d.names && d.names[id]) || d.els[id][1] || cls(d.els[id][0]);
      if (faces || m.step) Object.assign(l, { id: m.id, sets: !faces && (!!d.info || !!d.dados || isNav(d.path) || !!d.edits?.size), origin: m.origin, chunks: m.chunks.flatMap((c, at) => { if (lot) { let any = false; for (let i = 0; i < c.items.length && !any; i += 3) any = keep.has(c.items[i]); if (!any) return []; } return [{ at, items: c.items, n: c.eco ? c.ni : c.idx.length, ...(nw && c.eco && !c.pin && !(colors && (m.tintas.size || m.vidros.size)) ? { url: new URL('/_geo/' + c.key, location.href).href, map: { pos: c.map.pos, idx: c.map.idx, col: c.map.col } } : {}) }]; }), skip: m.fant?.size ? new Set([...gone, ...m.fant]) : gone, weld: !!d.info, ...(nw ? {} : { names: Object.fromEntries(ids.map(id => [id, label(id)])),
        layers: Object.fromEntries(ids.map(id => [id, d.info ? d.els[id][3] : `${stem(m.name)}${m.step ? '' : '_' + d.els[id][0].replace(/^ifc/i, '')}`])) }) });
      else { if (await mudouJa(d)) throw E('o arquivo "{0}" mudou no disco depois de aberto. Clique em Atualizar no cartão dele e exporte de novo.', d.name); l.bytes = await readBytes(d.path, undefined, m.id); if (tinta) { l.color = m.color || null; l.tintas = [...m.tintas].filter(([e]) => !gone.has(e)); } l.remove = lot ? removedLot(m, keep) : removed(m, gone); l.edits = d.edits ? [...d.edits].filter(([e]) => !gone.has(e)).map(([e, x]) => [e, [...x]]) : []; l.origin = m.origin; l.scale = m.scale; l.move = [...m.moves].filter(([e]) => !gone.has(e)).map(([e, D]) => { const [k, esc] = v.rigida(m, e, D); if (esc) escaladas++; return [e, k]; }); move.push(l.bytes.buffer); }
      if (nw) {
        l.arv = achata(d.tree); l.nomes = []; l.tipos = []; l.tipo = []; const nt = new Map(); for (let i = 0; i < l.arv.length; i += 2) { const e = l.arv[i], x = d.els[e] || ['', ''], k = x[0] || ''; if (!nt.has(k)) { nt.set(k, l.tipos.length); l.tipos.push(k); } l.tipo.push(nt.get(k)); l.nomes.push(m.items.has(e) && d.els[e] ? label(e) : x[1] || k); }
        // Um NWD sozinho é gravado a partir do próprio original: só muda o que foi mexido
        if (fmt === 'nwd' && order.length === 1 && /\.nwd$/i.test(d.path) && !m.fant?.size && !m.trocas?.size && !(lot && Number.isFinite(lot.max)) && !await mudouJa(d)) {
          const bytes = await readBytes(d.path, undefined, m.id).catch(() => null), livre = (await window.pc.ram())[0]; if (bytes && livre > bytes.length * 7 + 5e8) { const h0 = (d.hidden || []).filter(e => m.items.has(e)), igual = h0.length === m.hidden.size && h0.every(e => m.hidden.has(e)); move.push(bytes.buffer);
            l.cru = { bytes, gone, limpa: !!lot, ocultas: igual ? null : new Set(m.hidden), edicoes: [...(d.edits || [])].map(([e, x]) => [e, [...x].map(([q, val]) => { const [g, n] = q.split('\u0001'); return g === '§' ? [T('Identificação'), T(n), val] : [g, n, val]; })]), moves: new Map([...m.moves].map(([e, D]) => [e, [...D.elements]])), tintas: colors ? new Map(m.tintas) : null, vidros: colors ? new Map(m.vidros) : null, cor: colors ? m.color || null : null, unit: d.unit || null, T: l.T, origin: m.origin }; }
        }
        if (!seen && m.hidden.size) l.ocultas = new Set(m.hidden);
        if (isNav(d.path) && d.worker) { const c = new MessageChannel(); d.worker.postMessage({ t: 'canal', porta: c.port1 }, [c.port1]); l.porta = c.port2; move.push(c.port2); l.yn = [T('Sim'), T('Não')]; if (d.edits?.size) l.edicoes = new Map([...d.edits].map(([e, x]) => [e, [...x].map(([q, val]) => { const [g, n] = q.split('\u0001'); return g === '§' ? [T('Identificação'), T(n), val] : [g, n, val]; })])); }
      } if (nw && m.nuvens) l.nuvens = m.nuvens.filter(x => !gone.has(x.id)).map(x => { const n = Math.max(1, Math.round(x.n * fN)), pos = x.pos.slice(0, n * 4), cor = x.cor.slice(0, n * 4), t = m.tintas.get(x.id); if (colors && t) { const h = [1, 3, 5].map(i => parseInt(t.slice(i, i + 2), 16)); for (let i = 0; i < cor.length; i++) if (i % 4 < 3) cor[i] = h[i % 4]; } move.push(pos.buffer, cor.buffer); return { id: x.id, n, min: x.min, tam: x.tam, pos, cor, D: m.moves.get(x.id)?.elements.slice() }; });
      list.push(l);
    }
    const rep = await new Promise((yes, no) => {
      pararExp.stop = () => no(E('interrompido.')); if (lot) lot.ctl.stop = pararExp.stop;
      w.onerror = e => no(e.message ? new Error(e.message) : E('falha ao montar o arquivo.'));
      w.onmessage = ({ data: m }) => {
        const reply = data => w.postMessage({ t: 'reply', k: m.k, data });
        if (m.t === 'progress') progress(m.p); else if (m.t === 'nota') diag('nwd pelo caminho comum', m.x); else if (m.t === 'chunk') { size += m.c.length; if (lot && size > lot.max) { yes(null); return; } window.pc.ifcChunk(m.c).then(() => reply(), no); } else if (m.t === 'sets') setsFor(docs.get(m.id), m.ids).then(reply, no); else if (m.t === 'geo') geo(m).then(reply, no); else if (m.t === 'fichas') fichas(m).then(reply, no); else if (m.t === 'outro') outro().then(reply, no); else if (m.t === 'done') yes(m.rep); else no(new Error(m.msg));
      };
      w.postMessage({ list, fmt, teto, cpus, wasm: new URL('./', location.href).href, shift, fam: fams.size === 1 ? [...fams][0] : 'IFC4', fileName: path.split(/[\\/]/).pop() }, move);
    });
    if (!rep) return { over: true }; if (rep.nota) diag('nwd a partir do original', { ...rep.nota, fora: rep.perdidos }); if (rep.nota?.perdeSobrep) notes.push(T('Algumas cores ou transparências trocadas dentro do Navisworks podem ter ficado de fora.')); if (rep.perdidos?.length) notes.push(T('As vistas salvas e os conjuntos do Navisworks ficaram de fora, porque o modelo foi editado.'));
    if (lot && !lot.ok(size)) return { redo: true };
    if (nDwg > 1) notes.push(T('O modelo não cabe em um DWG só e saiu em {0} arquivos, na mesma pasta e na mesma posição.', N(nDwg)));
    if (step && rep.surfaces) notes.push(T('Tudo foi exportado: {0} corpos como sólidos e {1} como superfícies, porque já são abertos no arquivo de origem.', N(rep.solids), N(rep.surfaces)));
    if (!/^(ifc|nw[cd])$/.test(fmt) && models.some(m => docs.get(m.id).edits?.size)) notes.push(T('As propriedades editadas só saem em IFC, NWD e NWC.'));
    if (fmt === 'ifc' && models.some(m => !m.step && m.trocas?.size)) notes.push(T('Os tubos dos modelos IFC saem maciços, como no arquivo original. Vazados, eles saem em NWD, NWC, DWG e STEP.')); if (escaladas) notes.push(T('{0} no tamanho original: o IFC não guarda escala por peça. Para levar a escala, exporte em outro formato.', P(escaladas, 'peça saiu', 'peças saíram'))); if (rep.unmoved) notes.push(T('{0} peças movidas voltaram à posição original no IFC, porque estão presas a um grid.', N(rep.unmoved)));
    if (!faces && rep.converted.length) notes.push(T('Convertido de IFC2X3 para IFC4: {0}.', rep.converted.join(', ')));
    if (!faces && rep.dropped) notes.push(T('{0} registros sem equivalente no IFC4 ficaram de fora.', N(rep.dropped)));
    ok = true; return { path, notes, size };
  } finally { w.terminate(); await window.pc.ifcEnd(ok); }
}

/* ---------- eventos ---------- */
function paintAll() { co.paintSets(); co.paintClash(); paintModels(); paintTree(); paintMeasures(); paintPts(); paintRev(); paintPlanes(); paintViews(); paintUnits(); selected(); sync(); title(); }
v.cores = Math.max(1, Math.min(6, NCPU - 1)); v.on.edges = n => { document.body.classList.toggle('calc', n > 0); if (n) $('#st').textContent = T('calculando as arestas'); else sync(); };
v.on.heavy = n => { if (!v.told) { v.told = true; toast(T('Modelo muito grande ({0} milhões de triângulos): as arestas ficaram desligadas para economizar memória. Para ligar, use Visual.', nf(n / 1e6, 0))); } };
v.on.select = k => { pes.mudou(); if (v.selection.size && co.active()) co.clear(); selected(k); if (!$('#p-conjuntos').hidden) co.paintSets(); };
v.on.visibility = () => { paintModels(); drawTree(); sync(); };
v.on.measures = () => { mark(); showR('medidas'); paintMeasures(); };
v.on.planes = () => { mark(); showR('cortes'); paintPlanes(); };
v.on.box = () => { mark(); document.querySelectorAll('#p-cortes .rng input').forEach(r => r.sync()); };
v.on.align = (m, d) => { m.off = [m.off[0] + d.x, m.off[1] + d.y, m.off[2] + d.z]; replace(m); v.setTool('select'); toast(T('"{0}" foi movido {1}.', m.name, fmtM(d.length()))); };
const HINT = { boneco: ['Clique no piso, no ponto onde a pessoa vai ficar'], ednota: ['Clique onde o texto deve começar'], ednotas: ['Clique no ponto para onde a seta aponta', 'Clique onde fica o texto'], edcola: ['Clique onde colar'], edlinha: ['Clique no primeiro ponto da linha', 'Clique no ponto seguinte, ou digite a distância', 'Clique no ponto seguinte; Enter termina, clicar no primeiro ponto fecha'], edbase: ['Clique no ponto base, que fica parado'], edref: ['Clique no primeiro ponto da medida conhecida', 'Clique no segundo ponto da medida conhecida'], rapida: ['Passe o mouse para ver as distâncias livres; clique para guardar'], poli: ['Clique no primeiro ponto', 'Clique nos pontos seguintes. Enter ou duplo clique termina, clicar no primeiro ponto fecha o perímetro, Backspace volta um ponto'], raio: ['Clique num círculo ou arco'], linhas: ['Clique na primeira linha e depois na segunda'], objeto: ['Clique no contorno: fechado dá a área, aberto dá o comprimento'], menos: ['Clique no primeiro canto da área', 'Clique no canto seguinte', 'Clique no canto seguinte', 'Clique no canto seguinte, ou no primeiro para fechar (Enter ou duplo clique também fecham)'], volume: ['Clique no primeiro canto da base', 'Clique no canto seguinte', 'Clique no canto seguinte', 'Clique no canto seguinte, ou no primeiro para fechar (Enter ou duplo clique também fecham). Depois vem a altura.'], topo: ['Clique num ponto do modelo que esteja na altura do topo'], area: ['Clique no primeiro canto da área', 'Clique no canto seguinte', 'Clique no canto seguinte', 'Clique no canto seguinte, ou no primeiro para fechar (Enter ou duplo clique também fecham)'], nivel: ['Clique no ponto do modelo que dá a altura da planta'], janela: ['Para a direita (azul): só o que está inteiro dentro. Para a esquerda (verde): tudo o que tocar. Ctrl soma, Shift tira, Delete apaga.'], dist: ['Clique no primeiro ponto', 'Clique no segundo ponto'], ang: ['Clique no início do primeiro lado', 'Clique no vértice do ângulo', 'Clique no fim do segundo lado'], coord: ['Clique no ponto que quer ler'], corte: ['Clique na face por onde quer cortar'], escala: ['Clique no primeiro ponto da medida conhecida', 'Clique no segundo ponto'], eixo: ['Clique no primeiro ponto da linha infinita. Esc termina.', 'Clique num segundo ponto para dar a direção'], ponto: ['Clique onde quer criar o ponto. Esc termina.'], revisar: ['Clique no ponto do modelo que quer comentar. Esc cancela.'], piquete: ['Clique onde quer cravar o piquete. Esc termina.'], moverp: ['Clique no ponto da peça que serve de referência', 'Clique onde esse ponto deve ficar'], alinhar: ['Clique em um ponto do modelo que vai se mover', 'Clique onde esse ponto deve ficar'] };
const hint = () => { const h = HINT[v.tool]; $('#hint').hidden = !h; if (h) $('#hint').textContent = T(h[Math.min(v.draft.length, h.length - 1)]); };
v.on.tool = () => { mos.usa(v.tool); hint(); ed2?.ferramenta(); sync(); paintMover(); }; v.on.draft = () => { hint(); sync(); };
v.on.hover = (p, kind) => {
  if (!p) { $('#coord').textContent = ''; return; } const g = v.toGeo(p); p = mostrado(p);
  $('#coord').textContent = `${kind && kind !== 'face' ? (ed2 ? ed2.nomeSnap(kind) : T(kind)) + '   ' : ''}X ${fmtN(p[0])}   Y ${fmtN(p[1])}   Z ${fmtN(p[2])}${unit.s}${g ? `   |   E ${nf(g[0])}   N ${nf(g[1])}   ${T('Cota')} ${nf(g[2])} m` : ''}`;
};
$('#open0').onclick = pickModels;
addEventListener('keydown', e => {
  if (D2 && document.body.dataset.tela !== 'desenho') return;
  if (e.ctrlKey && e.key.toLowerCase() === 'o') { e.preventDefault(); pickModels(); return; }
  if (e.ctrlKey && e.key.toLowerCase() === 'f') { e.preventDefault(); if (!document.querySelector('dialog[open]')) { pesq.open(); sync(); } return; }
  // Com o mouse sobre o desenho, Tab é do modelo; fora dele, e nos campos e janelas, continua passando de um botão a outro
  if (e.key === 'Tab' && !e.ctrlKey && !e.altKey && v.models.size && (mouse.em || (v.selection.size && e.target === document.body)) && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && !document.querySelector('dialog[open],.menu')) { e.preventDefault(); e.shiftKey ? tabVolta() : tabEsconde(); return; }
  if (e.ctrlKey && e.key.toLowerCase() === 'e' && !D2 && !/INPUT|TEXTAREA/.test(e.target.tagName) && !document.querySelector('dialog[open]')) { e.preventDefault(); if (e.shiftKey) reativa(); else suprSel(); return; }
  if (e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); save(); return; }
  if (D2 && e.ctrlKey && /^[cxv]$/i.test(e.key) && !/INPUT|TEXTAREA/.test(e.target.tagName) && !document.querySelector('dialog[open]')) { if (ed2.area(e.key.toLowerCase())) e.preventDefault(); return; }
  if (e.ctrlKey && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA/.test(e.target.tagName)) { e.preventDefault(); undo(); return; }
  if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== 'range' || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
  if (/^Arrow/.test(e.key)) { if (e.target.type === 'range' || !v.models.size) return; e.preventDefault(); v.glide(e.key, true, e.shiftKey); return; }
  if (e.key === 'Escape') { if (v.marq) { v.marq = null; v.redraw(); } else if (v.draft.length) { v.draft = []; v.redraw(); hint(); } else if (v.tool !== 'select') v.setTool('select'); else if (ed2?.fecha()) return; else if (co.active()) co.clear(); else v.select(null); return; }
  if (D2 && (e.key === 'F8' || e.key === 'F10')) { e.preventDefault(); ed2.guia(e.key === 'F8' ? 'orto' : 'polar'); return; }
  if (D2 && /^[\d.,]$/.test(e.key) && ed2.digita(e.key)) { e.preventDefault(); return; }
  if (D2 && e.key === 'F3') { e.preventDefault(); ed2.alterna(); return; }
  if (e.key === 'Delete') { if (!D2 || (v.selection.size && ed2.editaveis())) eraseSel(); return; }
  if (D2 && v.models.size && e.key.toLowerCase() === 'v') { ed2.comeca('mover'); return; }
  if (!D2 && v.models.size && e.key.toLowerCase() === 'x') { showR('cortes'); tool('corte'); return; }
  if (!D2 && v.models.size && e.key.toLowerCase() === 'b') { newBox(v.selection.size > 0); return; }
  if (e.key === 'Enter' && v.closeArea()) return; if (e.key === 'Backspace' && v.voltaPonto()) { e.preventDefault(); return; }
  if (D2 && /^[xber]$/i.test(e.key)) return;
  if (v.models.size && e.key.toLowerCase() === 'm') { if (e.shiftKey) { if (!B.clean.disabled) B.clean.click(); } else tool('dist'); return; }
  const k = { j: 'win', a: 'area', d: 'dist', k: 'traj', g: 'ang', c: 'coord', l: 'uncut', p: 'pts', n: 'rev', v: 'move', h: 'hide', i: 'iso', t: 'all', f: 'fit', o: 'orto' }[e.key.toLowerCase()];
  if (v.models.size && /^[er]$/i.test(e.key)) { const r = e.key.toLowerCase() === 'r'; setStyle(r ? (v.style === 'raiox' ? 'arestas' : 'raiox') : seen() === 'arestas' ? 'sombra' : 'arestas'); return; }
  if (k && !B[k].disabled && !FORA.has(k)) B[k].click();
});
addEventListener('keyup', e => { if (/^Arrow/.test(e.key)) v.glide(e.key, false, e.shiftKey); }); addEventListener('blur', () => v.glide(null, false));
let depth = 0;
addEventListener('dragenter', e => { e.preventDefault(); if (e.dataTransfer?.types.includes('text/x-prosperus')) return; depth++; document.body.classList.add('drop'); });
addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; document.body.classList.remove('drop'); } });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); depth = 0; document.body.classList.remove('drop'); const l = [...e.dataTransfer.files].map(f => window.pc.pathOf(f)).filter(Boolean); if (D2 && window.__ger && !$('#lote').hidden) { if (l.length) window.__ger.solta(l); } else openFiles(l); });
// Trocar o idioma numa janela troca também na outra (3D e 2D)
window.pc.onIdioma(l => { if (LANGS[l] && l !== lang()) changeLang(l); });
window.__missing = missing; window.__lang = changeLang; window.__open = openFiles; window.__save = save;
{ let l = window.pc.system.slice(0, 2).toLowerCase(); try { l = localStorage.getItem('idioma') || l; } catch { /* usa o do sistema */ } setLang(LANGS[l] ? l : 'en'); }
try { v.deltas = (localStorage.getItem(D2 ? 'deltas2' : 'deltas') ?? (D2 ? '0' : '1')) === '1'; } catch { v.deltas = !D2; }
paintStatic(); showL('modelos'); showR('props'); v.setTool('select'); paintAll();
window.__docs = docs; if (D2) window.__ed = ed2; if (D2) { window.__tela = d2.ir; d2.monta(); } window.pc.onOpen(openFiles);
window.pc.ready().then(f => f.length && openFiles(f));
