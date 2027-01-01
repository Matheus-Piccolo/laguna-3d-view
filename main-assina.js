// Confere a assinatura das atualizações. A chave pública vai no programa; a secreta só existe no GitHub do autor
const fs = require('fs'), path = require('path'), crypto = require('crypto');
let chave = null; try { chave = crypto.createPublicKey(fs.readFileSync(path.join(__dirname, 'atualizacao.pub'))); } catch { /* sem chave, sem atualização */ }
const V = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/, H = /^[0-9a-f]{128}$/, arq = a => a && /^[\w.-]{1,80}$/.test(a.nome) && H.test(a.sha512) && a.tamanho > 0 && a.tamanho < 6e8;
/** selo: { dados: texto JSON, ass: base64 }. Devolve os dados, ou falha se a assinatura não for a do autor */
function confere(selo) {
  if (!chave) throw new Error('sem chave'); if (typeof selo?.dados !== 'string' || !crypto.verify('sha256', Buffer.from(selo.dados), chave, Buffer.from(String(selo.ass), 'base64'))) throw new Error('assinatura');
  const d = JSON.parse(selo.dados); if (!V.test(d.versao) || !V.test(d.electron) || !arq(d.pacote) || !arq(d.instalador) || !H.test(d.asar?.sha512) || !(d.asar.tamanho > 0)) throw new Error('dados'); return d;
}
const maior = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
module.exports = { confere, maior, temChave: () => !!chave };
