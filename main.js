const { app, BrowserWindow, ipcMain, dialog, protocol, Menu, shell } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const os = require('os');

// Mesmos textos da interface; a tela avisa quando o idioma muda
const DIC = require('./src/idiomas.json');
let lang = 'pt';
const T = k => (lang === 'pt' || !DIC[k] ? k : DIC[k][['it', 'en', 'es', 'de', 'fr'].indexOf(lang)]);
const UI = path.join(__dirname, 'ui');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' };
const CSP = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'";
// O OpenCASCADE cria funções ao iniciar; a permissão vale só para esse worker, que não tem acesso à tela nem à rede
const STEP_CSP = CSP.replace("'wasm-unsafe-eval'", "'wasm-unsafe-eval' 'unsafe-eval'");
const isModel = p => /\.(ifc|ifczip|stp|step|dwg|dxf|nwd|nwc|nwf)$/i.test(p);
const isProject = p => /\.vifc$/i.test(p);

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

// O programa não usa rede: bloqueia qualquer contato externo do Chromium
// Em notebooks com duas placas, usa a dedicada (NVIDIA ou AMD)
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND');
app.commandLine.appendSwitch('no-proxy-server');
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-background-networking');
let win, dirty = false, ready = false, pending = [];
const fromArgs = (argv, cwd) => argv.slice(1).filter(a => isModel(a) || isProject(a)).map(a => path.resolve(cwd, a));
const deliver = files => {
  if (!files.length) return;
  if (ready && win) win.webContents.send('open-files', files); else pending.push(...files);
};

// Nomes anteriores do programa: traz o idioma e a unidade escolhidos
try { const f = require('fs'), novo = path.join(app.getPath('userData'), 'Local Storage'), velho = ['vincula', 'visualizador-ifc'].map(n => path.join(app.getPath('appData'), n, 'Local Storage')).find(p => f.existsSync(p)); if (velho && !f.existsSync(novo)) f.cpSync(velho, novo, { recursive: true }); } catch { /* começa com as preferências padrão */ }
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_e, argv, cwd) => {
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
    deliver(fromArgs(argv, cwd));
  });
  pending = fromArgs(process.argv, process.cwd());
  app.whenReady().then(start);
  app.on('window-all-closed', () => app.quit());
}

function start() {
  Menu.setApplicationMenu(null);
  protocol.handle('app', async req => {
    const f = path.normalize(path.join(UI, decodeURIComponent(new URL(req.url).pathname)));
    if (!f.startsWith(UI + path.sep)) return new Response('', { status: 403 });
    try {
      return new Response(await fs.readFile(f), { headers: { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'content-security-policy': /worker-step\.js$/.test(f) ? STEP_CSP : CSP } });
    } catch { return new Response('', { status: 404 }); }
  });
  win = new BrowserWindow({
    width: 1400, height: 880, minWidth: 900, minHeight: 600, show: false, backgroundColor: '#eef1f4', title: 'Laguna 3D View',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, additionalArguments: [`--idioma-sistema=${app.getPreferredSystemLanguages()[0] || app.getLocale()}`, `--maquina=${os.availableParallelism()},${Math.round(os.totalmem() / 2 ** 30)}`], spellcheck: false },
  });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('before-input-event', (_e, i) => { if (i.type === 'keyDown' && i.key === 'F12') win.webContents.toggleDevTools(); });
  win.on('close', e => {
    if (!dirty) return;
    const r = dialog.showMessageBoxSync(win, { type: 'question', buttons: [T('Sair sem salvar'), T('Voltar')], defaultId: 1, cancelId: 1, title: 'Laguna 3D View', message: T('O projeto tem alterações não salvas.'), detail: T('Medidas, vistas, cores, posições e elementos apagados serão perdidos. Os arquivos originais não são alterados.') });
    if (r === 1) e.preventDefault();
  });
  win.loadURL('app://ui/index.html');
}

ipcMain.handle('ready', () => { ready = true; const p = pending; pending = []; return p; });
ipcMain.handle('lang', (_e, l) => { if (['pt', 'it', 'en', 'es', 'de', 'fr'].includes(l)) lang = l; });
// Só estes dois endereços podem ser abertos fora do programa
const LINKS = { github: 'https://github.com/Matheus-Piccolo/laguna-3d-view', linkedin: 'https://it.linkedin.com/in/matheus-goncalves-piccolo-48473a252' };
ipcMain.handle('link', (_e, k) => { if (Object.hasOwn(LINKS, k)) return shell.openExternal(LINKS[k]); });
ipcMain.handle('version', () => app.getVersion());
ipcMain.handle('dirty', (_e, d) => { dirty = !!d; });
ipcMain.handle('pick', async (_e, kind) => {
  const r = await dialog.showOpenDialog(win, kind === 'project'
    ? { title: T('Abrir projeto'), filters: [{ name: T('Projeto do Laguna 3D View'), extensions: ['vifc'] }], properties: ['openFile'] }
    : { title: kind === 'locate' ? T('Localizar o arquivo') : T('Abrir modelos'), filters: [{ name: T('Modelos IFC, STEP, DWG e Navisworks'), extensions: ['ifc', 'ifczip', 'stp', 'step', 'dwg', 'dxf', 'nwd', 'nwc'] }], properties: kind === 'locate' ? ['openFile'] : ['openFile', 'multiSelections'] });
  return r.canceled ? [] : r.filePaths;
});
ipcMain.handle('read-model', async (_e, p) => {
  if (!isModel(p)) throw new Error('formato não aceito.');
  return new Uint8Array(await fs.readFile(p));
});
ipcMain.handle('read-project', async (_e, p) => {
  if (!isProject(p)) throw new Error('formato não aceito.');
  const data = JSON.parse(await fs.readFile(p, 'utf8')), dir = path.dirname(p);
  // Procura primeiro ao lado do projeto, para funcionar quando a pasta muda de lugar
  for (const m of data.models || []) {
    let found = null;
    for (const c of [m.rel && path.resolve(dir, m.rel), m.path]) {
      if (c && isModel(c)) { try { await fs.access(c); found = c; break; } catch { /* tenta o próximo */ } }
    }
    m.found = found;
  }
  return data;
});
ipcMain.handle('save-project', async (_e, p, data) => {
  if (!p) {
    const r = await dialog.showSaveDialog(win, { title: T('Salvar projeto'), defaultPath: T('projeto') + '.vifc', filters: [{ name: T('Projeto do Laguna 3D View'), extensions: ['vifc'] }] });
    if (r.canceled) return null;
    p = r.filePath;
  }
  if (!isProject(p)) p += '.vifc';
  for (const m of data.models) m.rel = path.relative(path.dirname(p), m.path);
  await fs.writeFile(p, JSON.stringify(data, null, 1));
  return p;
});
ipcMain.handle('save-image', async (_e, bytes) => {
  const r = await dialog.showSaveDialog(win, { title: T('Salvar imagem'), defaultPath: T('vista') + '.png', filters: [{ name: T('Imagem PNG'), extensions: ['png'] }] });
  if (r.canceled) return null;
  await fs.writeFile(r.filePath, bytes);
  return r.filePath;
});

// Relatórios: só estes tipos, sempre no lugar que a pessoa escolher
ipcMain.handle('save-report', async (_e, name, bytes) => {
  const ext = path.extname(name).slice(1), kind = { bcfzip: 'BCF', html: 'HTML', csv: 'CSV' }[ext]; if (!kind) throw new Error('formato não aceito.');
  const r = await dialog.showSaveDialog(win, { title: T('Exportar'), defaultPath: path.basename(name), filters: [{ name: kind, extensions: [ext] }] }); if (r.canceled) return null;
  await fs.writeFile(r.filePath, bytes); return r.filePath;
});

// Exportação em partes, gravada num arquivo temporário e renomeada só quando termina
let out = null;
ipcMain.handle('pick-dir', async () => { const r = await dialog.showOpenDialog(win, { title: T('Escolher a pasta dos arquivos'), buttonLabel: T('Salvar nesta pasta'), properties: ['openDirectory', 'createDirectory'] }); return r.canceled ? null : r.filePaths[0]; });
ipcMain.handle('ifc-begin', async (_e, name, busy, dir) => {
  const ext = (/\.(step|dwg|nwc|nwd)$/i.exec(name) || ['.ifc'])[0].toLowerCase(); let p;
  if (dir) {
    // Na exportação para uma pasta, nunca substitui o que já existe
    const st = path.basename(name, ext); p = path.join(dir, path.basename(name));
    for (let n = 2; await fs.access(p).then(() => true, () => false); n++) p = path.join(dir, `${st}-${n}${ext}`);
  } else {
    const r = await dialog.showSaveDialog(win, { title: T('Exportar'), defaultPath: name, filters: [ext === '.ifc' ? { name: T('Modelo IFC'), extensions: ['ifc'] } : ext === '.nwd' ? { name: 'Navisworks', extensions: ['nwd'] } : ext === '.nwc' ? { name: T('Cache do Navisworks'), extensions: ['nwc'] } : ext === '.dwg' ? { name: T('Modelo DWG'), extensions: ['dwg'] } : { name: T('Modelo STEP'), extensions: ['step', 'stp'] }] });
    if (r.canceled) return null;
    p = ({ '.ifc': /\.ifc$/i, '.dwg': /\.dwg$/i, '.nwc': /\.nwc$/i, '.nwd': /\.nwd$/i }[ext] || /\.(step|stp)$/i).test(r.filePath) ? r.filePath : r.filePath + ext;
  }
  if (busy.some(b => path.resolve(b).toLowerCase() === path.resolve(p).toLowerCase())) throw new Error('esse arquivo está aberto no programa. Escolha outro nome.');
  const tmp = p + '.parcial'; out = { p, tmp, h: await fs.open(tmp, 'w') };
  return p;
});
ipcMain.handle('ifc-chunk', async (_e, bytes) => { if (out) await out.h.writeFile(bytes); });
ipcMain.handle('ifc-end', async (_e, ok) => {
  const o = out; out = null; if (!o) return;
  await o.h.close(); if (ok) await fs.rename(o.tmp, o.p); else await fs.rm(o.tmp, { force: true });
});
