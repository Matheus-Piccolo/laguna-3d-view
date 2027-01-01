const { contextBridge, ipcRenderer, webUtils } = require('electron');
const call = c => (...a) => ipcRenderer.invoke(c, ...a);
contextBridge.exposeInMainWorld('pc', {
  system: (process.argv.find(a => a.startsWith('--idioma-sistema=')) || '=en').split('=')[1], lang: call('lang'), link: call('link'),
  machine: ((process.argv.find(a => a.startsWith('--maquina=')) || '=4,8').split('=')[1]).split(',').map(Number),
  ready: call('ready'), diag: (a, b) => ipcRenderer.send('diag', a, b), saveLog: call('save-log'), relatoTexto: call('relato-texto'), relatoAbre: call('relato-abre'), version: call('version'), vigComeca: call('vig-comeca'), vigBase: call('vig-base'), vigVe: call('vig-ve'), dirty: call('dirty'), pick: call('pick'),
  abrir3d: files => ipcRenderer.send('abrir-3d', files || []),
  readModel: call('read-model'), swVizinho: call('sw-vizinho'), rvmAtt: call('rvm-att'), trecho: call('trecho'), trechoTam: call('trecho-tam'), abrirLugares: call('abrir-lugares'), abrirLista: call('abrir-lista'), abrirMini: call('abrir-mini'), abrirUsou: call('abrir-usou'), abrirFavoritos: call('abrir-favoritos'), abrirGuarda: call('abrir-guarda'), readProject: call('read-project'),
  saveProject: call('save-project'), saveShot: call('save-shot'), lote: { abrir: (files, tela) => ipcRenderer.send('lote-abrir', files || [], tela || ''), onTela: cb => { ipcRenderer.on('lote-tela', (_e, t) => cb(t)); }, ...Object.fromEntries(['inicio', 'pasta', 'arquivos', 'listar', 'ler', 'refs', 'penas', 'pena-nova', 'pena', 'gravar', 'mostrar', 'salvar-lista', 'abrir-lista', 'salvar-plot', 'abrir-plot', 'salvar-dwg', 'gravar-dwg', 'impressoras', 'imprimir'].map(c => [c.replace(/-(\w)/g, (_, x) => x.toUpperCase()), call('lote-' + c)])) }, fonts: call('fonts'), fontDir: call('font-dir'), copyImage: call('copy-image'), saveReport: call('save-report'),
  geoDrop: call('geo-drop'), ram: call('ram'), geoNow: k => { const b = ipcRenderer.sendSync('geo-now', k); if (!b) throw new Error('arquivo temporário não encontrado.'); return b; },
  pickDir: call('pick-dir'), makeDir: call('make-dir'), saveIndex: call('save-index'), pickText: call('pick-text'), ifcBegin: call('ifc-begin'), ifcChunk: call('ifc-chunk'), ifcEnd: call('ifc-end'),
  atu: { ...Object.fromEntries(['estado', 'quer', 'procura', 'baixa', 'para', 'depois', 'vista', 'reinicia'].map(k => [k, call('atu-' + k)])), aoSaber: cb => { ipcRenderer.on('atu-nova', (_e, x) => cb(x)); }, aoAndar: cb => { ipcRenderer.on('atu-prog', (_e, p) => cb(p)); } },
  pathOf: f => webUtils.getPathForFile(f),
  onIdioma: cb => { ipcRenderer.on('idioma', (_e, l) => cb(l)); },
  onOpen: cb => { ipcRenderer.on('open-files', (_e, files) => cb(files)); },
});
