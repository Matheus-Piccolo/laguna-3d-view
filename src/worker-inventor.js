// Peças e montagens do Autodesk Inventor: o sólido exato gravado no arquivo vira STEP na memória e segue para o OpenCASCADE.
// Só entra o que foi lido por completo: peça com superfície não reconhecida ou sólido aberto fica de fora, com aviso.
import occt from 'occt-import-js';
import init, { inventor } from '../dwg/cadnativo/cadnativo.js';
import { acharEm } from './achar.js';
import { setEco } from './malha.js';
import { fluxo, propriedadesOle } from './ole.js';
import { novaCena, corpo, fecha } from './cena.js';

const post = (m, t) => self.postMessage(m, t || []), GRUPO = 1e8, CINZA = [190, 196, 204], base = p => String(p).split(/[\\/*]/).pop(), semExt = n => n.replace(/\.[^.]+$/, '');
const erro = (...a) => new Error(a.join('\u0001')), info = new Map(), pedidos = new Map(); let nPed = 0, lib = null;
// O que a peça declara: material e densidade ficam na lista de propriedades do projeto
const declara = bytes => { try { const p = propriedadesOle(fluxo(bytes, '\u0005PypkizqiUjudbposAayal4qdGf')), m = p.get(20), d = p.get(61), o = []; if (typeof m === 'string' && m.trim()) o.push(['Material', m.trim()]); if (typeof d === 'number' && d >= .01 && d < 25) o.push(['Densidade', `${+(d * 1000).toPrecision(6)} kg/m³`]); return o; } catch { return []; } };
const pede = arq => new Promise(ok => { const k = ++nPed; pedidos.set(k, ok); post({ t: 'vizinho', k, arq }); });
const TOLERA = new Set(['geometry.pcurve-undecoded', 'geometry.support-chart-unresolved']), srgb = c => 255 * (c <= .0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - .055);
const vezes = (A, B) => { if (!B) return A; const R = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) R[i * 4 + j] += A[i * 4 + k] * B[k * 4 + j]; return R; };
const matriz = t => [t[0][0], t[1][0], t[2][0], 0, t[0][1], t[1][1], t[2][1], 0, t[0][2], t[1][2], t[2][2], 0, t[0][3] / 1000, t[1][3] / 1000, t[2][3] / 1000, 1];

/** Lê um arquivo: { json, corpos, falha }. falha: 'vazia' (sem sólido) ou 'parcial' (não dá para garantir a peça inteira) */
function le(bytes) {
  const [txt, step] = inventor(bytes), j = JSON.parse(txt), cod = (j.relatorio.losses || []).map(l => (typeof l.code === 'string' ? l.code : l.code?.value?.code || l.code?.value || '')).map(String), r = { j, corpos: null, falha: '' };
  if (j.ocorrencias.length || !j.faces) { if (!j.ocorrencias.length) r.falha = cod.includes('geometry.kernel-carrier-not-transferred') || !j.faces ? 'vazia' : ''; const c = j.relatorio.coverage || {}; if (j.ocorrencias.length && (c.assembly_occurrences_transferred ?? 0) < (c.assembly_occurrences ?? 0)) r.falha = 'parcial'; return r; }
  if (cod.some(c => c.startsWith('geometry.') && !TOLERA.has(c))) { r.falha = 'parcial'; return r; }
  const s = lib.ReadStepFile(step, { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio', linearDeflection: .0015, angularDeflection: .5 }); if (!s.success || !s.meshes.length) { r.falha = 'parcial'; return r; }
  const solido = new TextDecoder('latin1').decode(step).includes('MANIFOLD_SOLID_BREP('); let A = 0; const S = [0, 0, 0]; r.corpos = [];
  for (const m of s.meshes) {
    const P = m.attributes.position.array, I = m.index.array, N = m.attributes.normal?.array, geral = m.color ? m.color.map(srgb) : CINZA; if (!I.length) continue;
    for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3], u = [0, 1, 2].map(k => P[b + k] - P[a + k]), v = [0, 1, 2].map(k => P[c + k] - P[a + k]), w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; A += Math.hypot(...w); for (let k = 0; k < 3; k++) S[k] += w[k]; }
    const g = new Map(); for (const f of m.brep_faces || []) { if (f.last < f.first) { if (solido) r.falha = 'parcial'; continue; } const c = f.color ? f.color.map(srgb) : geral, k = c.map(Math.round).join(); let q = g.get(k); if (!q) g.set(k, q = { cor: c, idx: [] }); for (let t = f.first * 3; t < (f.last + 1) * 3; t++) q.idx.push(I[t]); }
    const faces = [...(g.size ? g.values() : [{ cor: geral, idx: I }])].map(q => { const novo = new Map(), pos = [], nrm = [], idx = q.idx.map ? Array.from(q.idx, i => { let n = novo.get(i); if (n === undefined) { n = novo.size; novo.set(i, n); pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); if (N) nrm.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); } return n; }) : []; return { pos, nrm: N ? nrm : null, idx, cor: q.cor, alfa: 1 }; });
    r.corpos.push({ nome: '', faces });
  }
  // Num sólido fechado as áreas orientadas se anulam; se sobra, falta alguma face
  if (solido && A && Math.hypot(...S) / A > 1e-3) r.falha = 'parcial'; if (r.falha) r.corpos = null; return r;
}
const versao = j => /20\d\d/.exec(JSON.stringify(j.fonte?.attributes || ''))?.[0] || '';

async function carrega(d) {
  setEco(d.eco); post({ t: 'progress', p: .04, stage: 'lendo o Inventor' }); [lib] = await Promise.all([occt({ locateFile: () => d.wasm + 'occt-import-js.wasm' }), init({ module_or_path: d.wasm + 'cadnativo.wasm' })]);
  let topo; try { topo = le(d.bytes); } catch (e) { throw erro('não foi possível ler este arquivo do Inventor ({0}). Exporte em STEP pelo Inventor e abra o STEP.', String(e?.message || e).slice(0, 120)); }
  const cena = Object.assign(novaCena(), { chapas: [0, 0, 0] }), els = {}, dados = {}, hidden = [], faltam = new Set(), parciais = new Set(), vazias = new Set(), lidos = new Map(); let id = 0, grupos = 0, count = 0, feitos = 0;
  const poe = (corpos, M, nome, linhas, oculto) => {
    const l = []; for (const c of corpos) { const k = id + 1, g = cena.chapas; if (oculto) cena.chapas = null; const b = corpo(cena, k, c.faces, M); cena.chapas = g; if (!b) continue; id = k; count++; l.push(k); els[k] = ['Peça', nome, '', '']; info.set(k, { b, rows: linhas }); dados[k] = linhas; if (oculto) hidden.push(k); }
    if (!l.length) return null; if (l.length === 1) return { id: l[0], c: [] }; l.forEach((k, i) => { els[k][1] = `${nome} [${i + 1}]`; });
    const g = GRUPO + ++grupos; els[g] = ['Conjunto', nome, '', '']; info.set(g, { rows: linhas }); return { id: g, c: l.map(x => ({ id: x, c: [] })) };
  };
  const arquivo = async arq => { const n = base(arq).toLowerCase(); if (lidos.has(n)) return lidos.get(n); let r = null; const by = await pede(arq); if (by) try { r = le(by); r.extra = declara(by); } catch { r = { falha: 'parcial' }; } lidos.set(n, r); return r; };
  const anda = async (j, M, oculto, nivel) => {
    const defs = new Map(j.definicoes.map(p => [p.id, p])), s = [];
    for (const o of j.ocorrencias) {
      const p = defs.get(o.prototype), arq = p?.storage?.path || '', n = base(arq), nome = o.name || semExt(n), T = vezes(matriz(o.transform), M), esc = oculto || o.visible === false || o.visibility === 'hidden', linhas = [['Arquivo', n]];
      const r = arq && await arquivo(arq); if (!r) { if (!esc) faltam.add(n || nome); continue; } if (r.falha) { if (!esc) (r.falha === 'vazia' ? vazias : parciais).add(n); continue; }
      if (r.j.ocorrencias.length) { if (nivel > 20) continue; const c = await anda(r.j, T, esc, nivel + 1); if (c.length) { const g = GRUPO + ++grupos; els[g] = ['Conjunto', nome, '', '']; info.set(g, { rows: linhas }); s.push({ id: g, c }); } }
      else if (r.corpos) { const q = poe(r.corpos, T, nome, [...linhas, ...(r.extra || [])], esc); if (q) s.push(q); }
      if (++feitos % 5 === 0) post({ t: 'progress', p: .1 + .85 * (1 - Math.exp(-feitos / 60)), stage: 'montando a geometria' });
    }
    return s;
  };
  const nomeArq = semExt(d.nome); let raiz = null; const conj = topo.j.ocorrencias.length > 0;
  if (!conj) {
    if (topo.falha === 'vazia') throw erro(/\.iam$/i.test(d.nome) ? 'a montagem está vazia ou guarda as peças de um jeito que ainda não é lido.' : 'o arquivo não tem um sólido gravado.');
    if (topo.falha) throw erro('esta peça tem superfícies que ainda não são lidas por completo, e por isso não foi aberta. Exporte em STEP pelo Inventor e abra o STEP.');
    const q = poe(topo.corpos, null, nomeArq, [['Arquivo', d.nome], ...declara(d.bytes)], false); raiz = q && { id: 0, c: [q] };
  } else {
    if (topo.falha) throw erro('só {0} dos {1} itens desta montagem puderam ser lidos, e por isso ela não foi aberta. Exporte em STEP pelo Inventor e abra o STEP.', topo.j.relatorio.coverage.assembly_occurrences_transferred, topo.j.relatorio.coverage.assembly_occurrences);
    const c = await anda(topo.j, null, false, 0);
    if (c.length) { const g = GRUPO + ++grupos; els[g] = ['Conjunto', nomeArq, '', '']; info.set(g, { rows: [['Arquivo', d.nome]] }); raiz = { id: 0, c: [{ id: g, c }] }; }
    else throw erro('as peças desta montagem não foram encontradas. Deixe os arquivos IPT e IAM na mesma pasta. Faltou: {0}', [...faltam, ...parciais, ...vazias].slice(0, 4).join(', '));
  }
  if (!raiz) throw erro('o arquivo não tem geometria 3D para mostrar.'); fecha(cena); const v = versao(topo.j);
  post({ t: 'done', origin: cena.origem, tris: cena.tris, count, tree: raiz, els, unit: 1, map: null, hidden, yup: !(conj && cena.chapas[2] > cena.chapas[1] * 1.5), chapas: cena.chapas, dados, dadosNome: 'Inventor', faltam: [...faltam], parciais: [...parciais], vazias: [...vazias], schema: v ? 'Inventor ' + v : 'Inventor' });
}
const props = (id, name) => { const x = info.get(id) || { rows: [] }, b = x.b; return [{ sys: true, name: 'Identificação', rows: [['Classe', { k: b ? 'Peça Inventor' : 'Conjunto Inventor' }], ['Nome', name || '']] }, ...(x.rows.length ? [{ name: 'Inventor', rows: x.rows }] : []), ...(b ? [{ sys: true, name: 'Dimensões gerais', rows: ['X', 'Y', 'Z'].map((a, j) => [`Em ${a}`, { m: b[1][j] - b[0][j] }]) }] : [])]; };
self.onmessage = async ({ data: d }) => {
  try {
    if (d.t === 'load') await carrega(d);
    else if (d.t === 'vizinho') { pedidos.get(d.k)?.(d.bytes); pedidos.delete(d.k); }
    else if (d.t === 'props') post({ t: 'props', req: d.req, data: props(d.id, d.name) });
    else if (d.t === 'find') post({ t: 'props', req: d.req, data: Object.fromEntries(d.ids.map(i => [i, acharEm(d.q, props(i, d.names[i]))]).filter(x => x[1].length)) });
    else if (d.t === 'table') post({ t: 'props', req: d.req, data: Object.fromEntries(d.ids.map(i => [i, props(i, d.names[i])])) });
  } catch (e) { post({ t: 'error', req: d.req, msg: String((e && e.message) || e) }); }
};
