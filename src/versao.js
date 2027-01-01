// Leva o que foi feito num arquivo para uma versão nova dele. O número de cada peça muda a cada leitura, então a peça é reconhecida pelo identificador do arquivo (GlobalId, handle),
// pelo caminho de nomes na árvore ou pelo lugar que ela ocupa. Na dúvida ela fica sem par: melhor avisar que se perdeu do que pintar ou ocultar a peça errada
import { Matrix4 } from 'three';
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), PERTO = 5e-4;
/** Nº de triângulos e centro da peça como veio no arquivo, em metros, sem o que foi movido aqui */
export function lugar(m, id) {
  const partes = m.trocas?.get(id)?.partes || m.items.get(id); if (!partes?.length) return null; const a = [1 / 0, 1 / 0, 1 / 0], b = [-1 / 0, -1 / 0, -1 / 0], poe = (P, k) => { for (let j = 0; j < 3; j++) { const x = P[k + j]; if (x < a[j]) a[j] = x; if (x > b[j]) b[j] = x; } }; let n = 0;
  const o = m.orig.get(id); for (const [c, s, q, i] of partes) { n += q; if (o) continue; if (c.eco && !c.pin) { const f = c.info; if (f[i * 7] <= f[i * 7 + 3]) { poe(f, i * 7); poe(f, i * 7 + 3); } } else for (let k = s; k < s + q; k++) poe(c.pos, c.idx[k] * 3); }
  for (const x of o || []) for (let k = 0; k < x.pos.length; k += 3) poe(x.pos, k); return a[0] > b[0] ? { n, c: null } : { n, c: a.map((x, j) => +(((x + b[j]) / 2 + m.origin[j]) / m.scale).toFixed(5)) };
}
// Chaves de todas as peças e conjuntos do arquivo
function chaves(d) {
  const base = d.path.split(/[\\/]/).pop().replace(/\.\w+$/, ''), out = new Map(), n2 = new Map(), nome = id => { const x = d.els0?.has(id) ? d.els0.get(id)[0] : d.els[id]?.[1]; return !x || x === base || x === d.name ? '' : x; };
  const pilha = [[d.tree, '']]; while (pilha.length) {
    const [t, cam] = pilha.pop(), e = d.els[t.id], nm = nome(t.id); if (e) { const k3 = e[0] + '\u0001' + nm + '\u0001' + (e[3] || ''), k2 = cam + '\u0002' + k3, i = n2.get(k2) || 0; n2.set(k2, i + 1); out.set(t.id, [String(d.chv?.[t.id] || (e[2] && e[2].length > 8 ? e[2] : '')), k2, k3, i]); }
    const c = cam + '/' + nm; for (let i = t.c.length - 1; i >= 0; i--) pilha.push([t.c[i], c]);
  }
  return { out, n2 };
}
/** Retrato das peças mexidas: [id, chave própria, caminho, nome, ordem, quantas iguais, triângulos, centro] */
export function retrato(d, m, ids) { if (!ids.size) return []; const { out, n2 } = chaves(d), l = []; for (const id of ids) { const k = out.get(id); if (!k) continue; const g = m.items.has(id) ? lugar(m, id) : null; l.push([id, ...k, n2.get(k[1]), g?.n || 0, g?.c || null]); } return l; }
/** Map: número antigo -> número na versão nova. Quem não está no Map não foi encontrado */
export function casa(velhas, d, m) {
  const { out, n2 } = chaves(d), I = [new Map(), new Map(), new Map()], par = new Map(), usada = new Set(), lg = new Map(), L = id => { let x = lg.get(id); if (x === undefined) lg.set(id, (x = m.items.has(id) ? lugar(m, id) : null)); return x; };
  for (const [id, k] of out) for (let j = 0; j < 3; j++) if (k[j]) { const q = I[j].get(k[j]); q ? q.push(id) : I[j].set(k[j], [id]); }
  const poe = (o, id) => { par.set(o[0], id); usada.add(id); }, falta = () => velhas.filter(o => !par.has(o[0])), sofre = o => (o[1] && I[0].size ? 1 : 0), mesma = (o, id) => !!L(id)?.c === !!o[7];
  // O GlobalId vale sozinho. O handle do DWG só com o mesmo lugar ou, depois, com o mesmo nome: um DWG gravado do zero reaproveita os números em outras peças
  const direto = f => { for (const o of falta()) { const c = o[1] && I[0].get(o[1]); if (c?.length === 1 && !usada.has(c[0]) && f(o, c[0])) poe(o, c[0]); } }; direto((o, id) => !d.chv || (o[7] && L(id)?.c && dist(L(id).c, o[7]) < PERTO));
  for (const j of [0, 1, 2]) for (const o of falta()) { if (!o[7]) continue; const c = (I[j].get(o[j + 1]) || []).filter(id => !usada.has(id) && L(id)?.c && dist(L(id).c, o[7]) < PERTO); if (c.length) poe(o, c.includes(o[0]) ? o[0] : c.find(id => L(id).n === o[6]) ?? c[0]); }
  direto((o, id) => out.get(id)[2] === o[3]);
  // Mudou de lugar ou de tamanho: vale a ordem entre as de mesmo nome, desde que a quantidade delas seja a mesma
  for (const j of [1, 2]) for (const o of falta()) { const c = I[j].get(o[j + 1]) || [], nm = o[3].split('\u0001')[1]; if (j === 1 ? c.length !== o[5] || (sofre(o) && (c.length > 1 || !nm)) : c.length !== 1 || o[5] !== 1 || !nm) continue; const id = c[j === 1 ? o[4] : 0]; if (id !== undefined && !usada.has(id) && mesma(o, id)) poe(o, id); }
  // Trocou de nome, mas é a mesma forma no mesmo lugar
  const resto = falta().filter(o => o[7] && o[6]); if (resto.length) { const G = new Map(), cel = (c, n) => c.map(x => Math.round(x * 100)).join() + '|' + n; for (const id of m.items.keys()) if (!usada.has(id)) { const g = L(id); if (g?.c) { const k = cel(g.c, g.n); G.has(k) ? G.get(k).push(id) : G.set(k, [id]); } }
    for (const o of resto) { let a = null; for (const dx of [-.005, .005]) for (const dy of [-.005, .005]) for (const dz of [-.005, .005]) for (const id of G.get(cel([o[7][0] + dx, o[7][1] + dy, o[7][2] + dz], o[6])) || []) if (a === null && !usada.has(id) && dist(L(id).c, o[7]) < PERTO) a = id; if (a !== null) poe(o, a); } }
  return par;
}
/** Passa o estado guardado de um modelo para os números da versão nova */
export function adapta(opt, par, d, m) {
  const l = x => (Array.isArray(x) ? x.map(e => par.get(e)).filter(e => e !== undefined) : x), g = o => o && Object.fromEntries(Object.entries(o).map(([k, x]) => [k, l(x)])), p = x => (Array.isArray(x) ? x.filter(y => par.has(y[0])).map(y => [par.get(y[0]), ...y.slice(1)]) : x);
  const o1 = opt.origem, dif = o1 ? [0, 1, 2].map(j => o1[j] - m.origin[j]) : null, ida = dif && new Matrix4().makeTranslation(...dif), volta = dif && new Matrix4().makeTranslation(...dif.map(x => -x));
  if (opt.giro) m.c0.set(...[0, 1, 2].map(j => opt.giro[j] - m.origin[j])); // gira em torno do mesmo ponto, mesmo que o modelo tenha crescido
  const hid = l(opt.hidden), extra = opt.ocultasDoArquivo ? (d.hidden || []).filter(e => !hid?.includes(e)) : [];
  return { ...opt, tintas: g(opt.tintas), vidros: g(opt.vidros), materiais: g(opt.materiais), pesos: p(opt.pesos), paredes: p(opt.paredes), edits: p(opt.edits), suprimidos: l(opt.suprimidos), deleted: l(opt.deleted), hidden: hid && [...hid, ...extra],
    moves: p(opt.moves)?.map(([e, D]) => [e, dif && Array.isArray(D) && D.length === 16 ? ida.clone().multiply(new Matrix4().fromArray(D)).multiply(volta).toArray() : D]) };
}
