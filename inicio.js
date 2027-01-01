// Primeiro arquivo a rodar. Se houver uma versão mais nova, baixada pelo próprio programa e conferida, abre por ela; se ela falhar duas vezes seguidas, volta à instalada
const { app } = require('electron'), path = require('path'), fs = require('original-fs'), { confere, maior } = require('./main-assina.js');
const minha = require('./package.json').version, pasta = path.join(app.getPath('userData'), 'atualizacao'), nota = path.join(pasta, 'ativa.json');
let alvo = './main.js';
try {
  if (fs.existsSync(nota)) {
    const n = JSON.parse(fs.readFileSync(nota, 'utf8')), d = confere(n.selo), arq = path.join(pasta, `${d.versao}.asar`);
    if (maior(d.versao, minha) && d.electron === process.versions.electron && fs.statSync(arq).size === d.asar.tamanho && (n.falhas || 0) < 2) { fs.writeFileSync(nota, JSON.stringify({ ...n, falhas: (n.falhas || 0) + 1 })); alvo = path.join(arq, 'main.js'); }
    else if (!maior(d.versao, minha)) fs.rmSync(pasta, { recursive: true, force: true }); // o instalador já trouxe uma igual ou mais nova
  }
} catch { alvo = './main.js'; }
try { require(alvo); } catch (e) { if (alvo === './main.js') throw e; try { fs.rmSync(nota, { force: true }); } catch { /* fica para a próxima */ } app.relaunch(); app.exit(0); }
