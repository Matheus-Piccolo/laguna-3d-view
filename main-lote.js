// Janela 2D: publicação em PDF e conversão de versões, com pastas de entrada e saída
const { BrowserWindow, ipcMain, dialog, shell, app } = require('electron');
const path = require('path'), fs = require('fs/promises'), fss = require('fs');
module.exports = ({ T, log, webPreferences }) => {
  let win = null; const CFG = () => path.join(app.getPath('userData'), 'lote.json'); let cfg = {}; try { cfg = JSON.parse(fss.readFileSync(CFG(), 'utf8')); } catch { /* primeira vez */ }
  const guarda = x => { Object.assign(cfg, x); fs.writeFile(CFG(), JSON.stringify(cfg)).catch(() => {}); };
  const low = p => path.resolve(p).toLowerCase(), fontes = new Set(), saidas = new Set(cfg.saida ? [low(cfg.saida)] : []), desenho = p => /\.(dwg|dxf)$/i.test(p);
  const dentro = (dir, p) => { const r = path.relative(dir, p); return r && !r.startsWith('..') && !path.isAbsolute(r); };
  const dirty = { v: false }; let pend = [], pronta = false, tela = '';
  const aceita = p => /\.(dwg|dxf|vifc)$/i.test(p);
  function abrir(files = [], t = '') {
    files = (Array.isArray(files) ? files : []).map(String).filter(aceita); if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.focus(); if (pronta) { if (files.length) win.webContents.send('open-files', files); if (/^(pdf|cv)$/.test(t)) win.webContents.send('lote-tela', t); } else { pend.push(...files); tela = t || tela; } return; } pend = files; tela = /^(pdf|cv)$/.test(t) ? t : ''; pronta = false; dirty.v = false;
    win = new BrowserWindow({ width: 1360, height: 860, minWidth: 1040, minHeight: 640, show: false, backgroundColor: '#eef1f4', title: 'Prosperus View 2D', icon: path.join(__dirname, 'build', 'icon.png'), webPreferences: webPreferences() });
    win.once('ready-to-show', () => { win.maximize(); win.show(); }); win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); win.webContents.on('will-navigate', e => e.preventDefault()); win.webContents.on('before-input-event', (_e, i) => { if (i.type === 'keyDown' && i.key === 'F12') win.webContents.toggleDevTools(); });
    win.webContents.on('render-process-gone', (_e, d) => { log('lote parou', { motivo: d.reason, codigo: d.exitCode }); if (win && !win.isDestroyed()) { dialog.showErrorBox('Prosperus View 2D', T('A janela parou de funcionar e será reaberta. Os arquivos originais não foram alterados.')); win.destroy(); win = null; abrir(); } });
    win.on('close', e => { if (!dirty.v) return; const r = dialog.showMessageBoxSync(win, { type: 'question', buttons: [T('Sair sem salvar'), T('Voltar')], defaultId: 1, cancelId: 1, title: 'Prosperus View 2D', message: T('O projeto tem alterações não salvas.'), detail: T('Medidas, anotações e vistas serão perdidas. Os arquivos originais não são alterados.') }); if (r === 1) e.preventDefault(); });
    win.on('closed', () => { win = null; }); win.loadURL('app://ui/index.html?modo=2d');
  }
  const ficha = async (p, base) => { const s = await fs.stat(p), h = await fs.open(p, 'r'), b = Buffer.alloc(6); try { await h.read(b, 0, 6, 0); } finally { await h.close(); } fontes.add(low(p)); return { path: p, rel: base ? path.relative(base, p) : path.basename(p), name: path.basename(p), size: s.size, mtime: s.mtimeMs, ver: /\.dxf$/i.test(p) ? 'DXF' : b.toString('latin1') }; };
  const on = (c, f) => ipcMain.handle('lote-' + c, (_e, ...a) => f(...a));
  ipcMain.on('lote-abrir', (_e, files, t) => abrir(files, t));
  on('inicio', () => ({ entrada: cfg.entrada || '', saida: cfg.saida || '', sub: !!cfg.sub, tela }));
  on('pasta', async kind => {
    const r = await dialog.showOpenDialog(win, { title: kind === 'saida' ? T('Pasta de saída') : T('Pasta com os desenhos'), defaultPath: cfg[kind] || undefined, properties: ['openDirectory', 'createDirectory'] }); if (r.canceled) return null; const d = r.filePaths[0];
    guarda({ [kind]: d }); if (kind === 'saida') saidas.add(low(d)); return d;
  });
  on('arquivos', async () => { const r = await dialog.showOpenDialog(win, { title: T('Escolher desenhos 2D'), defaultPath: cfg.entrada || undefined, filters: [{ name: 'DWG, DXF', extensions: ['dwg', 'dxf'] }], properties: ['openFile', 'multiSelections'] }); return r.canceled ? [] : r.filePaths; });
  // Lista os desenhos de uma pasta ou de caminhos soltos; pastas arrastadas também valem
  on('listar', async (paths, sub) => {
    const out = []; guarda({ sub: !!sub });
    const go = async (d, base, deep) => { let l; try { l = await fs.readdir(d, { withFileTypes: true }); } catch { return; } for (const e of l.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) { if (out.length >= 5000) return; const p = path.join(d, e.name); if (e.isDirectory()) { if (deep && !/^[.$]/.test(e.name)) await go(p, base, deep); } else if (desenho(e.name) && !e.name.startsWith('~$')) try { out.push(await ficha(p, base)); } catch { /* arquivo preso ou apagado */ } } };
    for (const p of (paths || []).slice(0, 5000)) { let s; try { s = await fs.stat(p); } catch { continue; } if (s.isDirectory()) await go(p, p, sub); else if (desenho(p)) out.push(await ficha(p)); } return out;
  });
  on('ler', async p => { if (!fontes.has(low(p))) throw new Error('arquivo fora da lista.'); if ((await fs.stat(p)).size >= 2 ** 31 - 1) throw new Error('o arquivo passa de 2 GB, o limite para abrir.'); return fs.readFile(p); });
  // Referências externas e imagens: no caminho gravado, relativo ao desenho, ou ao lado dele
  on('refs', async (base, xrefs, images) => {
    if (!fontes.has(low(base))) throw new Error('arquivo fora da lista.'); const dir = path.dirname(base), out = { xrefs: {}, images: {} }; let sum = 0;
    const acha = async (raw, re) => { const n = String(raw).replace(/\\/g, path.sep), b = n.split(/[\\/]/).pop(); if (!re.test(b)) return null; for (const c of [path.isAbsolute(n) || /^[a-z]:/i.test(raw) ? String(raw) : null, path.resolve(dir, n), path.join(dir, b)]) if (c) try { const s = await fs.stat(c); if (s.isFile() && (sum += s.size) < 4e8) return await fs.readFile(c); } catch { /* tenta o próximo */ } return null; };
    for (const x of (xrefs || []).slice(0, 100)) { const b = await acha(x, /\.(dwg|dxf)$/i); if (b) out.xrefs[x] = b; } for (const x of (images || []).slice(0, 200)) { const b = await acha(x, /\.(png|jpe?g|bmp|gif|tiff?)$/i); if (b) out.images[String(x).split(/[\\/]/).pop()] = b; } return out;
  });
  // Tabelas de penas: as do AutoCAD deste computador, as da pasta de entrada e as escolhidas
  const ctbs = new Set((cfg.ctb || []).map(low));
  on('penas', async pasta => {
    const out = new Map(), add = async (d, deep) => { let l; try { l = await fs.readdir(d, { withFileTypes: true }); } catch { return; } for (const e of l) { const p = path.join(d, e.name); if (e.isDirectory() && deep) await add(p, deep - 1); else if (/\.ctb$/i.test(e.name) && !out.has(e.name.toLowerCase())) { out.set(e.name.toLowerCase(), { name: e.name, path: p }); ctbs.add(low(p)); } } };
    for (const p of cfg.ctb || []) if (fss.existsSync(p)) out.set(path.basename(p).toLowerCase(), { name: path.basename(p), path: p }); if (pasta && low(pasta) === low(cfg.entrada || '')) await add(pasta, 0); if (process.env.APPDATA) await add(path.join(process.env.APPDATA, 'Autodesk'), 6); return [...out.values()];
  });
  on('pena-nova', async () => { const r = await dialog.showOpenDialog(win, { title: T('Escolher tabela de penas'), filters: [{ name: 'CTB', extensions: ['ctb'] }], properties: ['openFile', 'multiSelections'] }); if (r.canceled) return []; guarda({ ctb: [...new Set([...(cfg.ctb || []), ...r.filePaths])].slice(-60) }); r.filePaths.forEach(p => ctbs.add(low(p))); return r.filePaths.map(p => ({ name: path.basename(p), path: p })); });
  on('pena', async p => { if (!ctbs.has(low(p)) || (await fs.stat(p)).size > 5e6) throw new Error('arquivo fora da lista.'); return fs.readFile(p); });
  /** Grava só dentro da pasta de saída escolhida e nunca por cima de um desenho de entrada. modo: 'numerar', 'trocar' ou 'pular' */
  on('gravar', async (dir, rel, bytes, modo) => {
    if (!saidas.has(low(dir))) throw new Error('escolha a pasta de saída.'); const ext = path.extname(rel).toLowerCase(); if (!/^\.(pdf|dwg|dxf|csv)$/.test(ext)) throw new Error('formato não aceito.');
    const limpo = String(rel).split(/[\\/]/).map(s => s.replace(/[<>:"|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '').slice(0, 170)).filter(s => s && !/^\.+$/.test(s)); const nome = limpo.pop() || 'saida' + ext, st = nome.slice(0, -ext.length) || 'saida', pasta = path.join(dir, ...limpo); let p = path.join(pasta, st + ext); if (!dentro(dir, p)) throw new Error('nome inválido.');
    await fs.mkdir(pasta, { recursive: true }); const ha = q => fs.access(q).then(() => true, () => false);
    if (await ha(p)) { if (modo === 'pular') return { path: p, pulou: true }; if (modo !== 'trocar' || fontes.has(low(p))) for (let n = 2; await ha(p); n++) p = path.join(pasta, `${st}-${n}${ext}`); }
    const tmp = p + '.parcial'; await fs.writeFile(tmp, bytes); await fs.rename(tmp, p); return { path: p };
  });
  on('mostrar', d => { if (saidas.has(low(d))) return shell.openPath(d); });
  // Configurações de plotagem em um arquivo próprio, para levar a outro computador
  on('salvar-plot', async d => { const r = await dialog.showSaveDialog(win, { title: T('Salvar configurações de plotagem'), defaultPath: T('plotagem') + '.pvplot', filters: [{ name: T('Configurações de plotagem'), extensions: ['pvplot'] }] }); if (r.canceled) return null; const p = /\.pvplot$/i.test(r.filePath) ? r.filePath : r.filePath + '.pvplot'; await fs.writeFile(p, JSON.stringify(d, null, 1)); return p; });
  on('abrir-plot', async () => { const r = await dialog.showOpenDialog(win, { title: T('Carregar configurações de plotagem'), filters: [{ name: T('Configurações de plotagem'), extensions: ['pvplot', 'pvlote'] }], properties: ['openFile'] }); if (r.canceled) return null; if ((await fs.stat(r.filePaths[0])).size > 2e7) throw new Error('arquivo grande demais.'); try { const d = JSON.parse(await fs.readFile(r.filePaths[0], 'utf8')); return { plotagem: d.plotagem || d.presets }; } catch { return { plotagem: [] }; } });
  on('salvar-lista', async (data, name) => { const r = await dialog.showSaveDialog(win, { title: T('Salvar lista'), defaultPath: String(name).replace(/[<>:"/\\|?*]/g, '_') + '.pvlote', filters: [{ name: 'Prosperus View', extensions: ['pvlote'] }] }); if (r.canceled) return null; const p = /\.pvlote$/i.test(r.filePath) ? r.filePath : r.filePath + '.pvlote'; await fs.writeFile(p, JSON.stringify(data, null, 1)); return p; });
  on('abrir-lista', async () => { const r = await dialog.showOpenDialog(win, { title: T('Abrir lista'), filters: [{ name: 'Prosperus View', extensions: ['pvlote', 'laglote'] }], properties: ['openFile'] }); if (r.canceled) return null; const p = r.filePaths[0]; if ((await fs.stat(p)).size > 5e7) throw new Error('arquivo grande demais.'); return JSON.parse(await fs.readFile(p, 'utf8')); });
  // Edições do 2D: a pessoa escolhe o arquivo novo, que nunca pode ser um dos desenhos abertos
  const novos = new Set();
  on('salvar-dwg', async (src, name) => { const ext = /\.dxf$/i.test(name) ? 'dxf' : 'dwg', r = await dialog.showSaveDialog(win, { title: T('Salvar DWG com as edições'), defaultPath: path.join(path.dirname(String(src)), path.basename(String(name)).replace(/[<>:"|?*]/g, '_')), filters: [{ name: ext.toUpperCase(), extensions: [ext] }] }); if (r.canceled) return null; const p = r.filePath.toLowerCase().endsWith('.' + ext) ? r.filePath : `${r.filePath}.${ext}`; if (low(p) === low(src) || fontes.has(low(p))) throw new Error('escolha outro nome: o original não é alterado.'); novos.add(low(p)); return p; });
  on('gravar-dwg', async (p, bytes) => { if (!novos.delete(low(p)) || !/\.(dwg|dxf)$/i.test(p)) throw new Error('arquivo fora da lista.'); const tmp = p + '.parcial'; await fs.writeFile(tmp, bytes); await fs.rename(tmp, p); return p; });
  // Impressoras do Windows e impressão direta: a página chega em SVG e sai em vetor, sem abrir janela nenhuma
  const imps = new Set(); on('impressoras', async () => { const l = await win.webContents.getPrintersAsync().catch(() => []); l.forEach(p => imps.add(p.name)); return l.map(p => ({ name: p.name, nome: p.displayName || p.name, padrao: !!p.isDefault })); });
  const NORMA = { A0: [841, 1189], A1: [594, 841], A2: [420, 594], A3: [297, 420], A4: [210, 297], A5: [148, 210], Letter: [216, 279], Legal: [216, 356] };
  on('imprimir', async (imp, titulo, svg, papel, copias) => {
    if (!imps.has(imp)) throw new Error('impressora não encontrada.'); const [w, h] = papel.map(Number); if (!(w > 10 && h > 10 && w < 1e4 && h < 1e4) || !/^<svg /.test(svg)) throw new Error('formato não aceito.');
    const tmp = path.join(app.getPath('temp'), `prosperus-${process.pid}-${Date.now()}.html`), t = String(titulo).replace(/[&<>]/g, ' ').slice(0, 120); await fs.writeFile(tmp, `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><title>${t}</title><style>@page{size:${w}mm ${h}mm;margin:0}html,body{margin:0}svg{display:block}</style>${svg}`);
    const j = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true, contextIsolation: true } }); try {
      await j.loadFile(tmp); const lo = Math.min(w, h), hi = Math.max(w, h), nome = Object.keys(NORMA).find(k => Math.abs(NORMA[k][0] - lo) < 1.5 && Math.abs(NORMA[k][1] - hi) < 1.5);
      await new Promise((ok, no) => { const lim = setTimeout(() => no(new Error('a impressora não respondeu.')), 180000); j.webContents.print({ silent: true, printBackground: true, deviceName: imp, color: true, copies: Math.max(1, Math.min(99, Math.round(copias) || 1)), margins: { marginType: 'none' }, landscape: w > h, pageSize: nome || { width: Math.round(lo * 1000), height: Math.round(hi * 1000) } }, (certo, motivo) => { clearTimeout(lim); certo ? ok() : no(new Error(motivo || 'a impressora recusou a folha.')); }); }); return true;
    } finally { j.destroy(); fs.unlink(tmp).catch(() => {}); }
  });
  return { abrir, get win() { return win; }, dirty, pronto() { pronta = true; const p = pend; pend = []; return p; } };
};
