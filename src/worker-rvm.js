// RVM do AVEVA E3D, PDMS e Marine: hierarquia, formas, cores e, se houver, os atributos do ATT
import { ler, malha, atributos, erro } from './rvm.js';
import { acharEm } from './achar.js';
import { setEco } from './malha.js';
import { novaCena, corpo, fecha } from './cena.js';

const post = (m, t) => self.postMessage(m, t || []), GRUPO = 1e8, info = new Map();
function carrega(d) {
  setEco(d.eco); post({ t: 'progress', p: .03, stage: 'lendo o arquivo' }); const r = ler(d.bytes, p => post({ t: 'progress', p: .05 + .3 * p, stage: 'lendo o arquivo' })), at = d.att ? atributos(d.att) : new Map(), cena = novaCena(), els = {}, dados = {}; let id = 0, grupos = 0, count = 0, ruins = r.ruins, feitos = 0;
  const conta = l => l.reduce((s, g) => s + g.formas.length + conta(g.filhos), 0), total = conta(r.grupos) || 1;
  const anda = (g, pai) => {
    const c = pai ? pai + '\n' + g.nome : g.nome, rows = (at.get(c) || []).filter(x => x[1] !== '' && x[0] !== 'Name'), tipo = rows.find(x => /^type$/i.test(x[0]))?.[1]; let k = 0, b = null;
    if (g.formas.length) {
      const fs = []; for (const f of g.formas) { try { const m = malha(f); if (m.idx.length) fs.push([{ ...m, cor: g.cor, alfa: f.alfa }, f.M]); } catch { ruins++; } if (++feitos % 4000 === 0) post({ t: 'progress', p: .35 + .6 * feitos / total, stage: 'montando a geometria' }); }
      // A forma guarda metros; o montador da cena espera milímetros
      for (const [f, M] of fs) { const x = corpo(cena, id + 1, [f], M); if (x) b = b ? [b[0].map((v, j) => Math.min(v, x[0][j])), b[1].map((v, j) => Math.max(v, x[1][j]))] : x; }
      if (b) { k = ++id; count++; }
    }
    const filhos = g.filhos.map(x => anda(x, c)).filter(Boolean); g.formas = g.filhos = null; if (!k && !filhos.length) return null; const n = k || GRUPO + ++grupos;
    els[n] = [tipo || (k ? 'Peça' : 'Conjunto'), g.nome, '', '']; info.set(n, { b, rows }); if (k && rows.length) dados[k] = rows; return { id: n, c: filhos };
  };
  const c = r.grupos.map(g => anda(g, '')).filter(Boolean); if (!count) throw erro('o arquivo não tem geometria 3D para mostrar.'); fecha(cena);
  post({ t: 'done', origin: cena.origem, tris: cena.tris, count, tree: { id: 0, c }, els, unit: 1, map: null, malha: true, dados, dadosNome: 'AVEVA', semAtt: !at.size, ruins, schema: 'AVEVA RVM' });
}
const props = (id, name) => { const x = info.get(id) || { rows: [] }, b = x.b; return [{ sys: true, name: 'Identificação', rows: [['Nome', name || '']] }, ...(x.rows.length ? [{ name: 'AVEVA', rows: x.rows }] : []), ...(b ? [{ sys: true, name: 'Dimensões gerais', rows: ['X', 'Y', 'Z'].map((a, j) => [`Em ${a}`, { m: b[1][j] - b[0][j] }]) }] : [])]; };
self.onmessage = ({ data: d }) => {
  try {
    if (d.t === 'load') carrega(d); else if (d.t === 'props') post({ t: 'props', req: d.req, data: props(d.id, d.name) });
    else if (d.t === 'find') post({ t: 'props', req: d.req, data: Object.fromEntries(d.ids.map(i => [i, acharEm(d.q, props(i, d.names[i]))]).filter(x => x[1].length)) });
    else if (d.t === 'table') post({ t: 'props', req: d.req, data: Object.fromEntries(d.ids.map(i => [i, props(i, d.names[i])])) });
  } catch (e) { post({ t: 'error', req: d.req, msg: String((e && e.message) || e) }); }
};
