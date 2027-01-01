// Atualização pela internet: uma consulta por dia ao GitHub, que não leva nenhum dado do computador ou dos arquivos. Vem ligada e desliga em Sobre
const { app, ipcMain, BrowserWindow } = require('electron'), path = require('path'), fs = require('original-fs'), https = require('https'), crypto = require('crypto'), zlib = require('zlib'), os = require('os'), { spawn, execFile } = require('child_process'), { pipeline } = require('stream/promises'), { Transform } = require('stream');
const { confere, maior, temChave } = require('./main-assina.js'), VERSAO = require('./package.json').version, CASA = 'https://github.com/Matheus-Piccolo/prosperus-view/releases';
const pasta = path.join(app.getPath('userData'), 'atualizacao'), nota = path.join(pasta, 'ativa.json'), prefF = path.join(app.getPath('userData'), 'atualizar.json'), DIA = 864e5;
module.exports = log => {
  let pref = {}; try { pref = JSON.parse(fs.readFileSync(prefF, 'utf8')) || {}; } catch { /* primeira vez */ } const grava = () => { try { fs.writeFileSync(prefF, JSON.stringify(pref)); } catch { /* vale só agora */ } };
  const ligada = () => pref.quer !== false, dia = t => { const d = new Date(t); return Math.floor((t - d.getTimezoneOffset() * 6e4) / DIA); };
  // O aviso aparece assim que a versão sai e, se a pessoa deixar para depois, volta dia sim, dia não
  const vez = () => !!nova && (pref.avisada !== nova.versao || dia(Date.now()) - dia(pref.avisou || 0) >= 2 || dia(Date.now()) < dia(pref.avisou || 0));
  let nova = null, selo = null, pronta = false, baixando = null, adiada = false; const avisa = (c, x) => { for (const w of BrowserWindow.getAllWindows()) w.webContents.send(c, x); };
  const estado = () => ({ pode: temChave() && process.platform === 'win32' || !!process.env.PROSPERUS_TESTE && temChave(), quer: ligada(), avisar: vez(), versao: VERSAO, pronta, baixando: !!baixando, nova: nova && !adiada ? { versao: nova.versao, notas: nova.notas, tamanho: pacote() ? nova.pacote.tamanho : nova.instalador.tamanho, inteira: !pacote() } : null }), pacote = () => nova.electron === process.versions.electron;
  // Só segue endereços do GitHub, e só por conexão segura
  const certo = u => { const x = new URL(u); return x.protocol === 'https:' && (x.hostname === 'github.com' || x.hostname.endsWith('.githubusercontent.com')); };
  const pega = (u, sinal, n = 0) => new Promise((ok, no) => { if (n > 5 || !certo(u)) return no(new Error('endereço')); const r = https.get(u, { headers: { 'User-Agent': 'ProsperusView' }, signal: sinal, timeout: 20000 }, s => { if ([301, 302, 303, 307, 308].includes(s.statusCode)) { s.resume(); pega(new URL(s.headers.location, u).href, sinal, n + 1).then(ok, no); return; } if (s.statusCode !== 200) { s.resume(); no(new Error('HTTP ' + s.statusCode)); return; } ok(s); }); r.on('timeout', () => r.destroy(new Error('tempo'))); r.on('error', no); });
  async function procura() {
    const s = await pega(CASA + '/latest/download/versao.json'); let t = ''; for await (const c of s) { t += c; if (t.length > 2e5) throw new Error('tamanho'); }
    const x = JSON.parse(t), d = confere(x); pref.ultima = Date.now(); pref.selo = x; grava(); if (!maior(d.versao, VERSAO)) { nova = null; return null; } nova = d; selo = x; return d;
  }
  // Entre uma consulta e outra, o que o GitHub respondeu da última vez continua valendo
  function guardada() { try { const d = confere(pref.selo); if (!maior(d.versao, VERSAO)) return false; nova = d; selo = pref.selo; return true; } catch { return false; } }
  const mede = (h, max, passo) => { let n = 0; return new Transform({ transform(c, _e, ok) { n += c.length; if (n > max) return ok(new Error('tamanho')); h.update(c); passo?.(n); ok(null, c); } }); };
  async function baixa() {
    if (!nova) throw new Error('nada'); const d = nova, inteira = !pacote(), a = inteira ? d.instalador : d.pacote, h1 = crypto.createHash('sha512'), h2 = crypto.createHash('sha512'); let ult = 0; const passo = n => { const p = n / a.tamanho; if (p - ult > .01 || p >= 1) { ult = p; avisa('atu-prog', p); } };
    baixando = new AbortController(); const dir = inteira ? path.join(os.tmpdir(), 'prosperus-atualiza') : pasta; fs.mkdirSync(dir, { recursive: true }); const fim = inteira ? path.join(dir, `Prosperus-View-${d.versao}.exe`) : path.join(dir, `${d.versao}.asar`), meio = fim + '.parte';
    try {
      const s = await pega(`${CASA}/download/v${d.versao}/${a.nome}`, baixando.signal);
      if (inteira) await pipeline(s, mede(h1, a.tamanho, passo), fs.createWriteStream(meio), { signal: baixando.signal }); else await pipeline(s, mede(h1, a.tamanho, passo), zlib.createBrotliDecompress({ params: { [zlib.constants.BROTLI_DECODER_PARAM_LARGE_WINDOW]: 1 } }), mede(h2, d.asar.tamanho), fs.createWriteStream(meio), { signal: baixando.signal });
      if (h1.digest('hex') !== a.sha512 || (!inteira && h2.digest('hex') !== d.asar.sha512)) throw new Error('arquivo diferente do assinado'); fs.rmSync(fim, { force: true }); fs.renameSync(meio, fim); if (!inteira) fs.writeFileSync(nota, JSON.stringify({ selo, falhas: 0 })); pronta = inteira ? fim : true; log('atualizacao baixada', { versao: d.versao });
    } finally { baixando = null; try { fs.rmSync(meio, { force: true }); } catch { /* sobra um pedaço */ } }
  }
  let volta = 0; app.on('will-quit', () => { if (!volta || Date.now() - volta > 3e4) return; if (typeof pronta === 'string') spawn(pronta, [], { detached: true, stdio: 'ignore' }).unref(); else app.relaunch(); });
  ipcMain.handle('atu-estado', estado); ipcMain.handle('atu-quer', async (_e, q) => { pref.quer = !!q; grava(); if (q) await procura().catch(e => log('atualizacao', { msg: e.message })); return estado(); });
  ipcMain.handle('atu-procura', async () => { adiada = false; await procura(); if (nova) pref.avisada = ''; return estado(); }); ipcMain.handle('atu-baixa', async () => { await baixa(); return estado(); }); ipcMain.handle('atu-para', () => { baixando?.abort(); }); ipcMain.handle('atu-depois', () => { adiada = true; }); ipcMain.handle('atu-vista', () => { if (nova && vez()) { pref.avisada = nova.versao; pref.avisou = Date.now(); grava(); } });
  ipcMain.handle('atu-reinicia', () => { volta = Date.now(); app.quit(); });
  // Consulta uma vez por dia, em silêncio; sem internet, tenta de novo na próxima hora
  const diaria = async () => { if (!estado().pode || !ligada()) return; const faz = Date.now() - (pref.ultima || 0); try { if (faz >= 0 && faz < DIA) guardada(); else await procura(); } catch (e) { log('atualizacao', { msg: e.message }); guardada(); } if (nova && !pronta && !baixando && vez()) { adiada = false; avisa('atu-nova', estado()); } };
  let ja = false;
  return {
    // A janela abriu: a versão nova está boa. Apaga as anteriores e acerta o número que o Windows mostra
    abriu() { if (ja) return; ja = true; try { if (fs.existsSync(nota)) { const n = JSON.parse(fs.readFileSync(nota, 'utf8')), d = confere(n.selo); if (d.versao === VERSAO) { if (n.falhas) fs.writeFileSync(nota, JSON.stringify({ ...n, falhas: 0 })); for (const f of fs.readdirSync(pasta)) if (f !== 'ativa.json' && f !== VERSAO + '.asar') fs.rmSync(path.join(pasta, f), { force: true }); if (process.platform === 'win32') execFile('reg', ['add', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\ProsperusView', '/v', 'DisplayVersion', '/d', VERSAO, '/f'], () => {}); } } } catch (e) { log('atualizacao', { msg: e.message }); } setTimeout(diaria, 4000); setInterval(diaria, 36e5).unref(); },
  };
};
