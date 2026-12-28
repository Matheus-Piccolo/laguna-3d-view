const { contextBridge, ipcRenderer, webUtils } = require('electron');
const call = c => (...a) => ipcRenderer.invoke(c, ...a);
contextBridge.exposeInMainWorld('pc', {
  system: (process.argv.find(a => a.startsWith('--idioma-sistema=')) || '=en').split('=')[1], lang: call('lang'), link: call('link'),
  machine: ((process.argv.find(a => a.startsWith('--maquina=')) || '=4,8').split('=')[1]).split(',').map(Number),
  ready: call('ready'), version: call('version'), dirty: call('dirty'), pick: call('pick'),
  readModel: call('read-model'), readProject: call('read-project'),
  saveProject: call('save-project'), saveImage: call('save-image'), saveReport: call('save-report'),
  pickDir: call('pick-dir'), ifcBegin: call('ifc-begin'), ifcChunk: call('ifc-chunk'), ifcEnd: call('ifc-end'),
  pathOf: f => webUtils.getPathForFile(f),
  onOpen: cb => { ipcRenderer.on('open-files', (_e, files) => cb(files)); },
});
