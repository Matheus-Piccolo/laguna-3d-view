const { app, BrowserWindow, ipcMain, dialog: dialogo, protocol, Menu, shell, clipboard, ClipboardItem } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const fss = require('fs');
const os = require('os');
const VERSAO = require('./package.json').version; // app.getVersion() daria a do instalador, mesmo rodando a atualização

// Mesmos textos da interface; a tela avisa quando o idioma muda
const DIC = require('./src/idiomas.json');
let lang = 'pt';
const T = k => (lang === 'pt' || !DIC[k] ? k : DIC[k][['it', 'en', 'es', 'de', 'fr'].indexOf(lang)]);
const UI = path.join(__dirname, 'ui');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' };
const CSP = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'";
// O OpenCASCADE cria funções ao iniciar; a permissão vale só para esse worker, que não tem acesso à tela nem à rede
const STEP_CSP = CSP.replace("'wasm-unsafe-eval'", "'wasm-unsafe-eval' 'unsafe-eval'");
const isModel = p => /\.(ifc|ifczip|stp|step|dwg|dxf|nwd|nwc|nwf|sldprt|sldasm|ipt|iam|rvm|rvt|e57|las|laz|ply|pts|ptx|xyz|asc)$/i.test(p), isNuvem = p => /\.(e57|las|laz|ply|pts|ptx|xyz|asc)$/i.test(p);
const isProject = p => /\.vifc$/i.test(p);

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

// As janelas não usam rede: bloqueia qualquer contato externo do Chromium. Só main-atualiza.js consulta o GitHub, se a pessoa aceitar
// Em notebooks com duas placas, usa a dedicada (NVIDIA ou AMD)
app.commandLine.appendSwitch('force_high_performance_gpu');
// Sem isto o Chromium desenha pelo processador quando o driver está na lista de drivers antigos dele
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND');
app.commandLine.appendSwitch('no-proxy-server');
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-background-networking');
// Os diálogos abrem sobre a janela que pediu: 3D ou 2D
let quem = null; const h0 = ipcMain.handle.bind(ipcMain); ipcMain.handle = (c, f) => h0(c, (e, ...a) => { quem = BrowserWindow.fromWebContents(e.sender); return f(e, ...a); });
const alvo = w => (w && w === win && quem && !quem.isDestroyed() ? quem : w || (quem && !quem.isDestroyed() ? quem : undefined)), dialog = Object.fromEntries(['showOpenDialog', 'showSaveDialog', 'showMessageBox', 'showMessageBoxSync'].map(k => [k, (w, o) => { const p = k === 'showMessageBoxSync' ? w : alvo(w); return p ? dialogo[k](p, o) : dialogo[k](o); }]));
let atu = null, ready0 = false, win, lote, dirty = false, ready = false, pending = [];
const fromArgs = (argv, cwd) => argv.slice(1).filter(a => isModel(a) || isProject(a)).map(a => path.resolve(cwd, a));
const deliver = files => {
  if (!files.length) return;
  if (ready && win) win.webContents.send('open-files', files); else pending.push(...files);
};

// Nomes anteriores do programa: traz o idioma e a unidade escolhidos
try { const f = require('fs'), novo = path.join(app.getPath('userData'), 'Local Storage'), velho = ['laguna-3d-view', 'vincula', 'visualizador-ifc'].map(n => path.join(app.getPath('appData'), n, 'Local Storage')).find(p => f.existsSync(p)); if (velho && !f.existsSync(novo)) { f.cpSync(velho, novo, { recursive: true }); const l = path.join(velho, '..', 'lote.json'); if (f.existsSync(l)) f.copyFileSync(l, path.join(app.getPath('userData'), 'lote.json')); } } catch { /* começa com as preferências padrão */ }
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_e, argv, cwd) => {
    if (argv.includes('--2d')) { lote?.abrir(); return; } if (!win && ready0) janela(); if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
    deliver(fromArgs(argv, cwd));
  });
  pending = fromArgs(process.argv, process.cwd());
  app.whenReady().then(start);
  app.on('window-all-closed', () => app.quit());
}

/* ---------- registro técnico, só neste computador ---------- */
let logs = [], gpu = '', prev = '', reloads = 0, crashed = null; const LOG = () => path.join(app.getPath('userData'), 'registro.log');
const scrub = s => String(s).replace(/[A-Za-z]:\\[^"'\n]*|\\\\[^"'\n]*|(?:file:\/\/|\/(?:home|Users|mnt|media)\/)[^"'\s)]*/g, '<caminho>').replace(/[^\s"'<>]+\.(ifc|ifczip|stp|step|dwg|dxf|nwd|nwc|nwf|sldprt|sldasm|ipt|iam|rvm|rvt|e57|las|laz|ply|pts|ptx|xyz|asc|vifc)\b/gi, (m, e) => `<arquivo>.${e.toLowerCase()}`);
const usage = () => { try { const m = app.getAppMetrics(), mb = t => Math.max(0, ...m.filter(p => p.type === t).map(p => Math.round(p.memory.workingSetSize / 1024))); return `tela ${mb('Tab')} MB, video ${mb('GPU')} MB, livre ${Math.round(os.freemem() / 2 ** 20)} MB`; } catch { return ''; } };
function log(what, x) {
  const line = scrub(`${new Date().toISOString().slice(0, 19)} ${what} ${x && Object.keys(x).length ? JSON.stringify(x) : ''} | ${usage()}`).slice(0, 2500); logs.push(line); if (logs.length > 600) logs.splice(0, 200);
  try { fss.appendFileSync(LOG(), line + '\n'); } catch { /* sem registro em disco */ }
}
const report = () => [`Prosperus View ${VERSAO} - relatório técnico`, `Sistema: ${os.type()} ${os.release()} ${os.arch()}`, `Processador: ${os.cpus()[0]?.model || '?'} (${os.availableParallelism()} núcleos)`, `Memória: ${Math.round(os.totalmem() / 2 ** 30)} GB`, `Vídeo: ${gpu || '?'}`, `Electron ${process.versions.electron}, Chromium ${process.versions.chrome}, idioma ${lang}`, '', '--- sessão anterior ---', prev || '(vazia)', '', '--- esta sessão ---', ...logs, ''].join('\r\n');
async function saveLog() {
  const r = await dialog.showSaveDialog(win, { title: T('Salvar relatório de erro'), defaultPath: `prosperus-view-${T('relatorio')}-${new Date().toISOString().slice(0, 10)}.txt`, filters: [{ name: T('Texto'), extensions: ['txt'] }] }); if (r.canceled) return null;
  await fs.writeFile(r.filePath, '\ufeff' + report()); return r.filePath;
}
ipcMain.on('diag', (_e, what, x) => log(String(what).slice(0, 60), x && typeof x === 'object' ? x : {}));
ipcMain.handle('save-log', () => saveLog());
async function gone(d) {
  log('A TELA PAROU', { motivo: d.reason, codigo: d.exitCode }); ready = false; dirty = false; if (d.reason === 'clean-exit') return; const o = out; out = null; if (o) { await o.h.close().catch(() => {}); await fs.rm(o.tmp, { force: true }).catch(() => {}); }
  const mem = /oom|memory/i.test(d.reason) || [-536870904, 3758096392, 133, 5, -2147483645].includes(d.exitCode);
  for (;;) {
    const r = await dialog.showMessageBox(win, { type: 'error', buttons: [T('Salvar relatório de erro'), T('Reabrir o programa'), T('Fechar')], defaultId: 0, cancelId: 1, noLink: true, title: 'Prosperus View', message: mem ? T('Faltou memória para continuar.') : T('O programa parou de funcionar.'), detail: T('Os arquivos originais não foram alterados. O relatório traz só dados técnicos, sem nomes de arquivos nem dados do projeto, e fica no seu computador até você enviar.') + (mem ? '\n\n' + T('Se o modelo for muito grande, feche os outros modelos antes de abrir, ou divida o arquivo em partes.') : '') });
    if (r.response === 0) { const p = await saveLog().catch(() => null); if (p) shell.showItemInFolder(p); continue; }
    if (r.response === 2) return app.quit(); break;
  }
  if (++reloads > 20) return app.quit(); win.loadURL('app://ui/index.html');
}

function start() {
  try { prev = fss.readFileSync(LOG(), 'utf8').slice(-60000); } catch { /* primeira vez */ } try { fss.writeFileSync(LOG(), ''); } catch { /* sem registro em disco */ }
  log('inicio', { versao: VERSAO }); app.getGPUInfo('complete').then(i => { gpu = (i.auxAttributes?.glRenderer || (i.gpuDevice || []).map(g => g.deviceString || `${g.vendorId}:${g.deviceId}`).join(', ')) || ''; }).catch(() => {});
  app.on('child-process-gone', (_e, d) => { if (d.reason !== 'clean-exit') log('processo parou', { tipo: d.type, motivo: d.reason, codigo: d.exitCode }); });
  Menu.setApplicationMenu(null); geoClean();
  protocol.handle('app', async req => {
    const geo = /^\/_geo\/([\w-]{1,60})$/.exec(new URL(req.url).pathname);
    if (geo) try {
      if (req.method === 'POST') { const b = Buffer.from(await req.arrayBuffer()); await fs.mkdir(TMP(), { recursive: true, mode: 0o700 }); await fs.writeFile(geoFile(geo[1]), b, { mode: 0o600 }); return new Response(''); }
      return new Response(await fs.readFile(geoFile(geo[1])), { headers: { 'content-type': 'application/octet-stream' } });
    } catch { return new Response('', { status: 500 }); }
    const f = path.normalize(path.join(UI, decodeURIComponent(new URL(req.url).pathname)));
    if (!f.startsWith(UI + path.sep)) return new Response('', { status: 403 });
    try {
      return new Response(await fs.readFile(f), { headers: { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'content-security-policy': /worker-(step|inventor)\.js$/.test(f) ? STEP_CSP : CSP } });
    } catch { return new Response('', { status: 404 }); }
  });
  ready0 = true; require('./main-abrir.js')(); atu = require('./main-atualiza.js')(log); lote = require('./main-lote.js')({ T, log, webPreferences: prefs }); if (process.argv.includes('--2d')) lote.abrir(); else janela();
}
const prefs = () => ({ preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, additionalArguments: [`--idioma-sistema=${app.getPreferredSystemLanguages()[0] || app.getLocale()}`, `--maquina=${os.availableParallelism()},${Math.round(os.totalmem() / 2 ** 30)}`], spellcheck: false });
function janela() {
  win = new BrowserWindow({
    width: 1400, height: 880, minWidth: 900, minHeight: 600, show: false, backgroundColor: '#eef1f4', title: 'Prosperus View',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: prefs(),
  });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.webContents.on('render-process-gone', (_e, d) => gone(d)); win.on('unresponsive', () => log('sem resposta')); win.on('responsive', () => log('voltou a responder'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('before-input-event', (_e, i) => { if (i.type === 'keyDown' && i.key === 'F12') win.webContents.toggleDevTools(); });
  win.on('close', e => {
    if (!dirty) return;
    const r = dialog.showMessageBoxSync(win, { type: 'question', buttons: [T('Sair sem salvar'), T('Voltar')], defaultId: 1, cancelId: 1, title: 'Prosperus View', message: T('O projeto tem alterações não salvas.'), detail: T('Medidas, vistas, cores, posições e elementos apagados serão perdidos. Os arquivos originais não são alterados.') });
    if (r === 1) e.preventDefault();
  });
  win.loadURL('app://ui/index.html');
  win.on('closed', () => { win = null; ready = false; dirty = false; });
}

const do2 = e => !!lote?.win && e.sender === lote.win.webContents;
ipcMain.on('abrir-3d', (_e, files) => { const l = (Array.isArray(files) ? files : []).map(String).filter(p => isModel(p) || isProject(p)); if (!win) { pending.push(...l); janela(); return; } if (win.isMinimized()) win.restore(); win.focus(); deliver(l); });
ipcMain.handle('ready', e => { atu?.abriu(); if (do2(e)) return lote.pronto(); ready = true; const p = pending; pending = []; return p; });
ipcMain.handle('lang', (_e, l) => { if (['pt', 'it', 'en', 'es', 'de', 'fr'].includes(l) && l !== lang) { lang = l; for (const w of BrowserWindow.getAllWindows()) if (w.webContents !== _e.sender) w.webContents.send('idioma', l); } });
// Só estes endereços podem ser abertos fora do programa
const LINKS = { versoes: 'https://github.com/Matheus-Piccolo/prosperus-view/releases/latest', github: 'https://github.com/Matheus-Piccolo/prosperus-view', linkedin: 'https://it.linkedin.com/in/matheus-goncalves-piccolo-48473a252' };
ipcMain.handle('link', (_e, k) => { if (Object.hasOwn(LINKS, k)) return shell.openExternal(LINKS[k]); });
ipcMain.handle('version', () => VERSAO);
// Relatar problema: abre no navegador o formulário do GitHub já preenchido. Quem confirma o envio é a pessoa, na conta dela; o programa não tem chave nem envia nada
ipcMain.handle('relato-texto', () => { const r = report().replace(/\r/g, ''), i = r.indexOf('--- sessão anterior'), c = r.slice(0, i), l = r.slice(i); return c + (l.length > 45000 ? '(…)\n' + l.slice(-45000) : l); });
ipcMain.handle('relato-abre', (_e, titulo, corpo) => {
  const u = (t, c) => `${LINKS.github}/issues/new?title=${encodeURIComponent(t)}&body=${encodeURIComponent(c)}`, corta = (s, n) => [...s].slice(0, n).join(''); titulo = corta(String(titulo || ''), 90); let c = String(corpo || ''), n = [...c].length;
  while (u(titulo, c).length > 2000 && n > 0) { n -= 40; c = corta(String(corpo), Math.max(0, n)) + '…'; } return shell.openExternal(u(titulo, c)); // o Windows só aceita endereços de até 2081 letras
});
ipcMain.handle('dirty', (_e, d) => { if (do2(_e)) lote.dirty.v = !!d; else dirty = !!d; });
ipcMain.handle('pick', async (_e, kind) => {
  const r = await dialog.showOpenDialog(win, kind === 'project'
    ? { title: T('Abrir projeto'), filters: [{ name: T('Projeto do Prosperus View'), extensions: ['vifc'] }], properties: ['openFile'] }
    : { title: kind === 'locate' ? T('Localizar o arquivo') : /^(planta|desenhos)$/.test(kind) ? T('Escolher desenhos 2D') : T('Abrir modelos'), filters: [/^(planta|desenhos)$/.test(kind) ? { name: 'DWG, DXF', extensions: ['dwg', 'dxf'] } : { name: T('Modelos IFC, STEP, DWG, Navisworks, SolidWorks, Inventor, Revit e RVM'), extensions: ['ifc', 'ifczip', 'stp', 'step', 'dwg', 'dxf', 'nwd', 'nwc', 'sldprt', 'sldasm', 'ipt', 'iam', 'rvm', 'rvt', 'e57', 'las', 'laz', 'ply', 'pts', 'ptx', 'xyz', 'asc'] }], properties: kind === 'locate' ? ['openFile'] : ['openFile', 'multiSelections'] });
  return r.canceled ? [] : r.filePaths;
});
// Versão dos arquivos abertos: data e tamanho no momento da leitura, também das peças que a montagem traz. O programa compara de tempos em tempos para avisar quando algo mudou no disco
const vig = new Map(), vistos = new Set(), chaveV = (e, p) => `${e.sender.id}|${p}`, selo = async p => { try { const s = await fs.stat(p); return s.isFile() && s.size ? `${Math.round(s.mtimeMs)}|${s.size}` : null; } catch { return null; } }, anota = async (e, dono, f) => { const m = vig.get(chaveV(e, dono)); if (m && !(f in m)) { m[f] = await selo(f); vistos.add(f); } };
ipcMain.handle('vig-comeca', async (e, p) => { if (!isModel(p)) return; vig.set(chaveV(e, p), {}); await anota(e, p, p); });
ipcMain.handle('vig-base', (e, p) => ({ ...vig.get(chaveV(e, p)) }));
ipcMain.handle('vig-ve', async (_e, l) => { const o = {}; l = (Array.isArray(l) ? l : []).filter(f => vistos.has(f)); for (let i = 0; i < l.length; i += 32) await Promise.all(l.slice(i, i + 32).map(async f => { o[f] = await selo(f); })); return o; });
ipcMain.handle('read-model', async (_e, p) => {
  if (!isModel(p)) throw new Error('formato não aceito.');
  if ((await fs.stat(p)).size >= 2 ** 31 - 1) throw new Error('o arquivo passa de 2 GB, o limite para abrir.');
  return fs.readFile(p);
});
// Peça de uma montagem do SolidWorks: ao lado dela, nas subpastas do caminho gravado ou no próprio caminho, só em disco com letra (nunca \\\\servidor)
// modo 'vigia': só passa a vigiar a peça. modo 'novo': devolve a peça se ela foi gravada depois da montagem
ipcMain.handle('sw-vizinho', async (_e, montagem, gravado, modo) => {
  const le = async c => { await anota(_e, montagem, c); if (modo === 'vigia') return null; if (modo === 'novo') try { if ((await fs.stat(c)).mtimeMs < (await fs.stat(montagem)).mtimeMs + 2000) return null; } catch { return null; } return fs.readFile(c); };
  const inv = /\.iam$/i.test(montagem); if (!(inv ? /\.i(pt|am)$/i : /\.sldasm$/i.test(montagem) ? /\.sld(prt|asm)$/i : /$^/).test(gravado)) return null; if (inv) gravado = String(gravado).split('*').pop(); const p = String(gravado).split(/[\\/]+/).filter(x => x && x !== '.' && x !== '..' && !/^[A-Za-z]:$/.test(x)), dir = path.dirname(montagem), l = [];
  for (const d of [dir, path.dirname(dir)]) for (let k = Math.min(5, p.length); k >= 1; k--) l.push(path.join(d, ...p.slice(-k))); // do caminho mais completo para o nome sozinho: pastas diferentes podem ter peças de mesmo nome
  // Pastas de projeto mais acima: só com pelo menos uma pasta do caminho gravado, para não pegar outra peça de mesmo nome
  for (let d = path.dirname(path.dirname(dir)), q = 0; q < 3 && d !== path.dirname(d); q++, d = path.dirname(d)) for (let k = Math.min(6, p.length); k >= 2; k--) l.push(path.join(d, ...p.slice(-k)));
  if (/^[A-Za-z]:\\/.test(gravado)) l.push(path.normalize(gravado));
  // Caminho de rede: só na mesma pasta compartilhada em que a montagem está
  const rede = x => /^\\\\([^\\?.][^\\]*\\[^\\]+)\\/.exec(path.win32.normalize(String(x)))?.[1].toLowerCase(); if (rede(gravado) && rede(gravado) === rede(montagem)) l.push(path.normalize(gravado));
  for (const c of l) try { const s = await fs.stat(c); if (s.isFile() && s.size < 1e9) return await le(c); } catch { /* tenta o próximo */ }
  // Inventor: o projeto espalha as peças em subpastas (Workgroups, Libraries); procura pelo nome abaixo da pasta da montagem
  if (inv) {
    const chave = x => x.toLowerCase().normalize('NFC');
    if (pastaInv?.dir !== dir || Date.now() - pastaInv.t > 6e4) { const m = new Map(); let n = 0; const anda = async (q, k) => { let e = []; try { e = await fs.readdir(q, { withFileTypes: true }); } catch { return; } for (const x of e) { if (++n > 40000) return; const c = path.join(q, x.name); if (x.isDirectory()) { if (k < 6 && !/^(OldVersions|\.git|node_modules)$/i.test(x.name)) await anda(c, k + 1); } else if (/\.i(pt|am)$/i.test(x.name)) { const y = chave(x.name); if (m.has(y)) m.get(y).push(c); else m.set(y, [c]); } } }; await anda(dir, 0); pastaInv = { dir, m, t: Date.now() }; }
    // Com nomes repetidos em pastas diferentes, vale o que tem mais pastas em comum com o caminho gravado
    const casa = c => { const q = c.split(/[\\/]+/); let i = 1; while (i <= p.length && i <= q.length && chave(q.at(-i)) === chave(p.at(-i))) i++; return i; }, c = (pastaInv.m.get(chave(p.at(-1) || '')) || []).slice().sort((a, b) => casa(b) - casa(a))[0]; if (c) try { return await le(c); } catch { /* sem ela */ }
  }
  return null;
}); let pastaInv = null;
// Atributos do AVEVA: arquivo de mesmo nome, ao lado do RVM
ipcMain.handle('rvm-att', async (_e, p) => { if (!/\.rvm$/i.test(p)) return null; for (const e of ['.att', '.txt', '.attrib', '.ATT', '.TXT']) try { const f = p.replace(/\.rvm$/i, e), s = await fs.stat(f); if (s.isFile() && s.size < 5e8) { await anota(_e, p, f); return await fs.readFile(f); } } catch { /* tenta a próxima extensão */ } return null; });
// Nuvens de pontos podem passar de 2 GB: são lidas aos pedaços
ipcMain.handle('trecho-tam', async (_e, p) => { if (!isNuvem(p)) throw new Error('formato não aceito.'); return (await fs.stat(p)).size; });
ipcMain.handle('trecho', async (_e, p, o, n) => { if (!isNuvem(p) || !(o >= 0) || !(n > 0) || n > 1 << 26) throw new Error('formato não aceito.'); const h = await fs.open(p, 'r'); try { const b = new Uint8Array(n); let k = 0; while (k < n) { const r = await h.read(b, k, n - k, o + k); if (!r.bytesRead) break; k += r.bytesRead; } return k === n ? b : b.slice(0, k); } finally { await h.close(); } });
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
    const r = await dialog.showSaveDialog(win, { title: T('Salvar projeto'), defaultPath: T('projeto') + '.vifc', filters: [{ name: T('Projeto do Prosperus View'), extensions: ['vifc'] }] });
    if (r.canceled) return null;
    p = r.filePath;
  }
  if (!isProject(p)) p += '.vifc';
  for (const m of data.models) if (m.path !== '<boneco>') m.rel = path.relative(path.dirname(p), m.path);
  await fs.writeFile(p, JSON.stringify(data, null, 1));
  return p;
});
// Modo econômico: geometria em arquivos temporários deste programa, apagados ao fechar o modelo, ao sair e ao abrir
const TMP = () => path.join(app.getPath('temp'), 'prosperus-view'), geoFile = k => { if (!/^[\w-]{1,60}$/.test(k)) throw new Error('nome inválido.'); return path.join(TMP(), k + '.geo'); };
const geoClean = (re = /./) => { try { for (const f of fss.readdirSync(TMP())) if (/\.geo$/.test(f) && re.test(f)) fss.rmSync(path.join(TMP(), f), { force: true }); } catch { /* pasta ainda não existe */ } };
ipcMain.on('geo-now', (e, k) => { try { e.returnValue = fss.readFileSync(geoFile(k)); } catch { e.returnValue = null; } });
ipcMain.handle('ram', () => [os.freemem(), os.totalmem()]);
ipcMain.handle('geo-drop', (_e, id) => (/^\w{1,20}$/.test(id) ? geoClean(new RegExp(`^${id}-`)) : /^[\w-]{1,60}$/.test(id) && geoClean(new RegExp(`^${id}\\.geo$`))));
app.on('will-quit', () => geoClean());
ipcMain.handle('copy-image', (_e, bytes) => clipboard.write([new ClipboardItem({ 'image/png': new Blob([bytes], { type: 'image/png' }) })]));
// Imagens da galeria, numa pasta escolhida; nunca substitui o que já existe
ipcMain.handle('save-shot', async (_e, dir, name, bytes) => {
  const st = String(name).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '').slice(0, 120) || 'imagem'; let p = path.join(dir, st + '.png');
  for (let n = 2; await fs.access(p).then(() => true, () => false); n++) p = path.join(dir, `${st}-${n}.png`);
  await fs.writeFile(p, bytes); return p;
});

// Fontes que um desenho pede: as que a pessoa adicionou, ao lado dele, nas do Windows e nas dos programas de CAD instalados.
// As que não existem são trocadas pelas fontes livres que vêm com o programa, com as mesmas larguras das de costume. Nada é baixado
const FACE = { 'arial narrow': 'arialn', 'times new roman': 'times', 'courier new': 'cour', 'century gothic': 'gothic', 'comic sans ms': 'comic', 'trebuchet ms': 'trebuc', 'lucida console': 'lucon', 'segoe ui': 'segoeui', 'arial unicode ms': 'arialuni', 'arial black': 'ariblk', 'microsoft sans serif': 'micross' };
// A pasta de fontes da pessoa: Documentos\Prosperus View\Fontes, ou outra que ela escolher
const CFGF = () => path.join(app.getPath('userData'), 'fontes.json'); let pastaF = ''; const pastaFontes = () => { if (!pastaF) { try { pastaF = JSON.parse(fss.readFileSync(CFGF(), 'utf8')).pasta || ''; } catch { /* ainda não escolheu */ } pastaF ||= path.join(app.getPath('documents'), 'Prosperus View', T('Fontes')); } return pastaF; };
async function listaFontes() { const out = new Map(), olha = async (d, n) => { let l; try { l = await fs.readdir(d, { withFileTypes: true }); } catch { return; } for (const x of l) { const p = path.join(d, x.name); if (x.isDirectory()) { if (n) await olha(p, n - 1); } else if (/\.(shx|ttf|ttc|otf)$/i.test(x.name) && out.size < 5000 && !out.has(x.name.toLowerCase())) out.set(x.name.toLowerCase(), p); } }; await olha(pastaFontes(), 3); await olha(path.join(app.getPath('userData'), 'fontes'), 1); return out; }
const LIVRES = path.join(__dirname, 'ui', 'fontes'), CADS = /autodesk|bricsys|zwsoft|gstar|draftsight|dassault|nanosoft|nanocad|progecad|progesoft|graebert|ares|solidworks|tekla|trimble|aveva|bentley|intergraph|hexagon|corel/i;
const SIMILAR = [[/^(monotxt|txt)/, 'txt'], [/^(isocp|isoct|iso)/, 'estreita'], [/^romand/, 'romand'], [/^(romanc|times|bold)/, 'romanc'], [/^romant/, 'romant'], [/^italicc?\d*$/, 'italicc'], [/^italict/, 'italict'], [/^scripts/, 'scripts'], [/^scriptc/, 'scriptc'], [/^goth/, 'gothice'], [/^greeks/, 'greeks'], [/^greekc/, 'greekc'], [/^cyril/, 'cyrillic']];
let cadDirs = null;
async function pastasCad() {
  const out = [], olha = async (d, n) => { let l; try { l = await fs.readdir(d, { withFileTypes: true }); } catch { return; } for (const x of l) if (x.isDirectory()) { const p = path.join(d, x.name); if (/^(fonts?|fonti|support|shx)$/i.test(x.name)) out.push(p); if (n > 0 && !/^(sample|help|webservices|locale|bin)/i.test(x.name)) await olha(p, n - 1); } };
  for (const b of new Set([process.env.ProgramFiles || 'C:\\Program Files', process.env['ProgramFiles(x86)'], process.env.ProgramData, process.env.APPDATA].filter(Boolean))) { let l = []; try { l = await fs.readdir(b); } catch { continue; } for (const v of l) if (CADS.test(v)) await olha(path.join(b, v), 3); } return out.slice(0, 200);
}
ipcMain.handle('fonts', async (_e, names, file) => {
  const fontes = {}, trocas = {}, W = path.join(process.env.SystemRoot || 'C:\\Windows', 'Fonts'), minhas = await listaFontes(), perto = [path.dirname(String(file)), W, path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'Windows', 'Fonts')];
  for (const raw of (Array.isArray(names) ? names : []).slice(0, 60)) {
    const forma = /\?shape$/.test(raw), n = path.basename(String(raw).replace(/\?shape$/, '').replace(/\\/g, '/')).toLowerCase(), ext = path.extname(n), temExt = /^\.(ttf|ttc|otf|shx|shp)$/.test(ext); if (!n || (ext && !temExt && !FACE[n])) continue; const tries = temExt ? [n] : [FACE[n] && FACE[n] + '.ttf', n + '.shx', n + '.ttf', n.replace(/\s+/g, '') + '.ttf'].filter(Boolean), le = async (p, k) => { try { const s = await fs.stat(p); if (!s.isFile() || s.size > 5e7) return false; fontes[k] = await fs.readFile(p); return true; } catch { return false; } };
    const k = t => (temExt ? n : n + path.extname(t)), busca = async dirs => { for (const t of tries) for (const d of dirs) if (await le(path.join(d, t), k(t))) return true; return false; };
    let ok = false; for (const t of tries) if (minhas.has(t) && await le(minhas.get(t), k(t))) { ok = true; break; } if (ok || await busca(perto) || await busca(await (cadDirs ||= pastasCad()))) continue;
    if (forma) { trocas[n] = ''; continue; }
    if (/^\.(ttf|ttc|otf)$/.test(ext) || FACE[n] || /\s/.test(n) || (!temExt && !/^simplex/.test(n) && !SIMILAR.some(x => x[0].test(n)))) { trocas[n] = await le(path.join(W, 'arial.ttf'), temExt ? n : n + '.ttf') ? 'Arial' : ''; continue; }
    const st = temExt ? path.basename(n, ext) : n, l = SIMILAR.find(x => x[0].test(st))?.[1] || 'simplex'; trocas[n] = await le(path.join(LIVRES, l + '.shx'), temExt ? n : n + '.shx') ? { txt: 'Txt', estreita: 'Simplex' }[l] || l[0].toUpperCase() + l.slice(1) : '';
  }
  return { fontes, trocas };
});
ipcMain.handle('font-dir', async (_e, op) => {
  const d = pastaFontes(); if (op === 'escolher') { const r = await dialog.showOpenDialog(win, { title: T('Escolher a pasta de fontes'), defaultPath: fss.existsSync(d) ? d : undefined, properties: ['openDirectory', 'createDirectory'] }); if (!r.canceled) { pastaF = r.filePaths[0]; await fs.writeFile(CFGF(), JSON.stringify({ pasta: pastaF })); } }
  if (op === 'abrir') { await fs.mkdir(d, { recursive: true }); await shell.openPath(d); }
  const l = await listaFontes(); return { pasta: pastaFontes(), n: l.size, marca: pastaFontes() + '|' + (await Promise.all([...l].map(async ([k, p]) => { try { const s = await fs.stat(p); return k + s.size + '.' + Math.round(s.mtimeMs); } catch { return k; } }))).join() };
});

// Relatórios: só estes tipos, sempre no lugar que a pessoa escolher
ipcMain.handle('pick-text', async () => {
  const r = await dialog.showOpenDialog(win, { title: T('Importar lista de pontos'), filters: [{ name: 'CSV, TXT', extensions: ['csv', 'txt', 'pts', 'xyz'] }], properties: ['openFile'] }); if (r.canceled) return null;
  const p = r.filePaths[0]; if ((await fs.stat(p)).size > 2e7) throw new Error('arquivo grande demais.'); const b = await fs.readFile(p); let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { t = new TextDecoder('windows-1252').decode(b); } return { name: path.basename(p), text: t };
});
ipcMain.handle('save-report', async (_e, name, bytes) => {
  const ext = path.extname(name).slice(1), kind = { bcfzip: 'BCF', html: 'HTML', csv: 'CSV', pdf: 'PDF', dxf: 'DXF' }[ext]; if (!kind) throw new Error('formato não aceito.');
  const r = await dialog.showSaveDialog(win, { title: T('Exportar'), defaultPath: path.basename(name), filters: [{ name: kind, extensions: [ext] }] }); if (r.canceled) return null;
  await fs.writeFile(r.filePath, bytes); return r.filePath;
});

// Exportação em partes, gravada num arquivo temporário e renomeada só quando termina
let out = null;
ipcMain.handle('pick-dir', async () => { const r = await dialog.showOpenDialog(win, { title: T('Escolher a pasta dos arquivos'), buttonLabel: T('Salvar nesta pasta'), properties: ['openDirectory', 'createDirectory'] }); return r.canceled ? null : r.filePaths[0]; });
// Exportação em lotes: uma pasta nova para os arquivos e o índice
ipcMain.handle('make-dir', async (_e, dir, name) => { const st = String(name).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '').slice(0, 100) || 'lotes'; for (let n = 1; ; n++) { const p = path.join(dir, n > 1 ? `${st}-${n}` : st); try { await fs.mkdir(p); return p; } catch (e) { if (e.code !== 'EEXIST') throw e; } } });
ipcMain.handle('save-index', async (_e, dir, name, bytes) => { const p = path.join(dir, path.basename(name)); if (!/\.csv$/i.test(p)) throw new Error('formato não aceito.'); await fs.writeFile(p, bytes, { flag: 'wx' }); return p; });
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
