// Peças e montagens do SolidWorks: monta a cena com as malhas gravadas nos próprios arquivos
import { abrir, arvore, erro, guardadas, peca, propriedades, tela, vezes } from './solidworks.js';
import { repetidas, reparte } from './sw-corpos.js';
import { acharEm } from './achar.js';
import { setEco } from './malha.js';
import { novaCena, corpo, fecha } from './cena.js';

const post = (m, t) => self.postMessage(m, t || []), GRUPO = 1e8, CINZA = [202, 209, 238], sem = s => s.replace(/@[^/]*/g, ''), base = p => String(p).split(/[\\/]/).pop();
const info = new Map(), pedidos = new Map(); let nPed = 0;
// Peças que não têm malha dentro da montagem são lidas da pasta dela
const pede = (arq, modo) => new Promise(ok => { const k = ++nPed; pedidos.set(k, ok); post({ t: 'vizinho', k, arq, modo }); });
// Tamanho e quantidade de pontos: diz se duas malhas da mesma peça são diferentes
const medida = l => { const b = [1 / 0, 1 / 0, 1 / 0, -1 / 0, -1 / 0, -1 / 0]; let n = 0; for (const f of l) { const P = f.pos; n += P.length; for (let i = 0; i < P.length; i++) { const j = i % 3; if (P[i] < b[j]) b[j] = P[i]; if (P[i] > b[j + 3]) b[j + 3] = P[i]; } } return { b, n }; };

// A mesma peça aparece muitas vezes na montagem: a divisão em corpos é feita uma vez só
const divisoes = new WeakMap(), divide = (g, q) => { let D = divisoes.get(g); if (!D) divisoes.set(g, (D = reparte(g.faces, q.corpos.map(c => c.n)).map(([a, z]) => ({ a, z, fora: new Set(repetidas(g.faces.slice(a, z))) })))); return D; };
/** Junta as faces guardadas com os corpos e cores da montagem: [{ nome, material, faces }] */
function junta(g, q) {
  const antes = g.antes.at(-1), cor = (f, i, c) => { const a = q?.faces.get(i) || (f.cor && f) || (c?.cor && c) || q?.geral || antes || { cor: CINZA, alfa: 1 }; return { ...f, cor: a.cor, alfa: a.alfa }; };
  if (!q || q.n !== g.faces.length || !q.corpos.length) return [{ nome: '', material: '', faces: g.faces.map((f, i) => cor(f, -1, null)) }];
  const D = divide(g, q); return D.map(({ a, z, fora }, j) => { const c = q.corpos[j]; return { nome: c.nome, material: c.material, faces: g.faces.slice(a, z).map((f, i) => (fora.has(i) ? null : cor(f, a + i, c))).filter(Boolean) }; });
}
async function carrega(d) {
  setEco(d.eco); post({ t: 'progress', p: .05, stage: 'lendo o SolidWorks' }); const arq = abrir(d.bytes), cena = Object.assign(novaCena(), { chapas: [0, 0, 0] }), els = {}, dados = {}, hidden = [], faltam = new Set(), config = new Set(); let id = 0, grupos = 0, count = 0;
  const nomeArq = d.nome.replace(/\.[^.]+$/, ''), prop = propriedades(arq);
  const poe = (corpos, M, nome, linhas, oculto) => {
    const l = []; for (const c of corpos) { const k = id + 1, g = cena.chapas; if (oculto) cena.chapas = null; const b = corpo(cena, k, c.faces, M); cena.chapas = g; if (!b) continue; id = k; count++; l.push(k); els[k] = ['Peça', corpos.length > 1 && c.nome ? c.nome : nome, '', '']; info.set(k, { b, rows: [...linhas, ...(c.nome ? [['Corpo', c.nome]] : []), ...(c.material ? [['Material', c.material]] : [])] }); dados[k] = info.get(k).rows; if (oculto) hidden.push(k); }
    if (!l.length) return null; if (l.length === 1) { els[l[0]][1] = nome; return { id: l[0], c: [] }; }
    const g = GRUPO + ++grupos; els[g] = ['Conjunto', nome, '', '']; info.set(g, { rows: linhas }); return { id: g, c: l.map(x => ({ id: x, c: [] })) };
  };
  let raiz = null, listaNovas = []; const arv = arvore(arq);
  if (!arv) {
    const cs = peca(arq); if (!cs) throw erro('o arquivo não tem a malha de tela gravada. Abra no SolidWorks, reconstrua com Ctrl+Q e salve de novo.');
    raiz = poe(cs, null, nomeArq, [['Arquivo', d.nome], ...prop]); raiz = raiz && { id: 0, c: [raiz] };
  } else {
    const cache = guardadas(arq), cores = new Map([...tela(arq)].map(([k, x]) => [sem(k), x])), lidos = new Map(), total = (f => f(f, arv.filhos))((f, l) => l.reduce((s, x) => s + (x.montagem ? f(f, x.filhos) : 1), 0)) || 1; let feitos = 0;
    // Arquivo da peça: embutido na montagem ou na pasta dela
    const acha = (a, n) => { const k = a?.nomes.find(k => base(k).toLowerCase() === n.toLowerCase()); return k ? a.abre(k) : null; }, abertas = new Map();
    // Submontagem de onde a peça vem: as peças importadas ficam embutidas nela, e não na montagem principal
    const montagem = async x => { const n = base(x.arq), chave = x.arq.toLowerCase(); if (!abertas.has(chave)) { let a = null; try { const by = acha(arq, n) || await pede(x.arq); if (by) { a = abrir(by); if (!a.nomes.some(k => /ImportedComp\//.test(k))) a = null; } } catch { /* sem ela */ } abertas.set(chave, a); if (abertas.size > 40) abertas.delete(abertas.keys().next().value); } return abertas.get(chave); };
    const doArquivo = async (x, pais) => {
      const n = base(x.arq), chave = x.arq.toLowerCase(); if (!n) return null; if (lidos.has(chave)) return lidos.get(chave); let r = null;
      try { let by = acha(arq, n) || await pede(x.arq); for (let i = pais.length - 1; !by && i >= 0; i--) by = acha(await montagem(pais[i]), n); if (by) { const a = abrir(by); r = { corpos: peca(a), rows: propriedades(a), config: a.config }; } } catch { /* conta como ausente */ }
      lidos.set(chave, r); return r;
    };
    // A montagem é mostrada como foi salva, igual ao eDrawings: a data das peças não diz nada, porque copiar e sincronizar também a mudam.
    // Só a peça alterada com a montagem aberta aqui vem do arquivo dela, na mesma configuração, com os nomes e as cores da montagem
    const novas = new Map(), vistas = new Set(), recentes = new Set(), mudadas = new Set((d.mudadas || []).map(x => base(x).toLowerCase())), nova = async (x, g, q) => {
      const n = base(x.arq), c = x.arq.toLowerCase(); if (!n) return null; if (!mudadas.has(n.toLowerCase())) { if (!vistas.has(c)) { vistas.add(c); await pede(x.arq, 'vigia'); } return null; }
      if (!novas.has(c)) { let r = null; try { const by = await pede(x.arq, 'novo'); if (by) { const a = abrir(by); r = { corpos: peca(a), config: a.config }; } } catch { /* vale a da montagem */ } novas.set(c, r); } const r = novas.get(c); if (!r?.corpos || r.config !== x.config) return null;
      const A = medida(g.faces), B = medida(r.corpos.flatMap(c => c.faces)); if (A.n === B.n && A.b.every((q, i) => Math.abs(q - B.b[i]) < 1e-6)) return null; recentes.add(n);
      const v = junta(g, q), par = v.length === r.corpos.length, maior = l => { const m = new Map(); for (const f of l) { const k = f.cor.join() + '|' + f.alfa; m.set(k, [(m.get(k)?.[0] || 0) + f.idx.length, f]); } return [...m.values()].sort((a, b) => b[0] - a[0])[0]?.[1]; }, todas = maior(v.flatMap(c => c.faces));
      return r.corpos.map((c, i) => { const y = par ? v[i] : null, igual = y?.faces.length === c.faces.length, m = (y && maior(y.faces)) || todas; return { nome: y?.nome || c.nome, material: y?.material || c.material, faces: c.faces.map((f, j) => { const o = igual ? y.faces[j] : m; return o ? { ...f, cor: o.cor, alfa: o.alfa } : f; }) }; });
    };
    const anda = async (l, M, oculto, pais = []) => {
      const s = [];
      for (const x of l) {
        const T = M ? vezes(x.M, M) : x.M, esc = oculto || x.oculto, linhas = [['Arquivo', base(x.arq)], ...(x.config ? [['Configuração', x.config]] : [])];
        if (x.montagem) { const c = await anda(x.filhos, T, esc, [...pais, x]); if (c.length) { const g = GRUPO + ++grupos; els[g] = ['Conjunto', x.nome, '', '']; info.set(g, { rows: linhas }); s.push({ id: g, c }); } continue; }
        const g = cache.de(x.caminho); let corpos = null;
        if (g) { const q = cores.get(sem(x.caminho)) || cores.get(cache.dono(x.caminho) || ''); corpos = await nova(x, g, q) || junta(g, q); }
        else { const r = await doArquivo(x, pais); if (r?.corpos) { corpos = r.corpos; linhas.push(...r.rows); if (r.config && x.config && r.config !== x.config) config.add(x.nome); } else if (!esc) faltam.add(base(x.arq) || x.nome); }
        if (corpos) { const n = poe(corpos, T, x.nome, linhas, esc); if (n) s.push(n); }
        if (++feitos % 25 === 0) post({ t: 'progress', p: .1 + .85 * feitos / total, stage: 'montando a geometria' });
      }
      return s;
    };
    const c = await anda(arv.filhos, null, false); listaNovas = [...recentes]; if (c.length) { const g = GRUPO + ++grupos; els[g] = ['Conjunto', nomeArq, '', '']; info.set(g, { rows: [['Arquivo', d.nome], ...(arv.config ? [['Configuração', arv.config]] : []), ...prop] }); raiz = { id: 0, c: [{ id: g, c }] }; }
    if (!raiz && faltam.size) throw erro(['as peças desta montagem não foram encontradas. Deixe os arquivos SLDPRT na mesma pasta, ou abra a montagem no SolidWorks e salve de novo. Faltou: {0}', [...faltam].slice(0, 4).join(', ')].join('\u0001'));
  }
  if (!raiz) throw erro('o arquivo não tem geometria 3D para mostrar.');
  fecha(cena);
  post({ t: 'done', origin: cena.origem, tris: cena.tris, count, tree: raiz, els, unit: 1, map: null, hidden, yup: !(arv && cena.chapas[2] > cena.chapas[1] * 1.5), chapas: cena.chapas, dados, faltam: [...faltam], outraConfig: [...config], recentes: listaNovas, schema: arq.ano ? `SolidWorks ${arq.ano}` : 'SolidWorks' });
}
const props = (id, name) => { const x = info.get(id) || { rows: [] }, b = x.b; return [{ sys: true, name: 'Identificação', rows: [['Classe', { k: b ? 'Peça SolidWorks' : 'Conjunto SolidWorks' }], ['Nome', name || '']] }, ...(x.rows.length ? [{ name: 'SolidWorks', rows: x.rows }] : []), ...(b ? [{ sys: true, name: 'Dimensões gerais', rows: ['X', 'Y', 'Z'].map((a, j) => [`Em ${a}`, { m: b[1][j] - b[0][j] }]) }] : [])]; };
self.onmessage = async ({ data: d }) => {
  try {
    if (d.t === 'load') await carrega(d);
    else if (d.t === 'vizinho') { pedidos.get(d.k)?.(d.bytes); pedidos.delete(d.k); }
    else if (d.t === 'props') post({ t: 'props', req: d.req, data: props(d.id, d.name) });
    else if (d.t === 'find') post({ t: 'props', req: d.req, data: Object.fromEntries(d.ids.map(i => [i, acharEm(d.q, props(i, d.names[i]))]).filter(x => x[1].length)) });
    else if (d.t === 'table') post({ t: 'props', req: d.req, data: Object.fromEntries(d.ids.map(i => [i, props(i, d.names[i])])) });
  } catch (e) { post({ t: 'error', req: d.req, msg: String((e && e.message) || e) }); }
};
