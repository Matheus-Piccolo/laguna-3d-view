// Filtro avançado: condições sobre material, perfil, nome, cor, peso, medidas ou qualquer propriedade do arquivo
import { Color } from 'three';
const plano = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const limpaNome = s => plano(s).replace(/[_\-./]+/g, ' ').replace(/\s+/g, ' ').trim();
const PERFIL = /^(perfil|perfis|profile|profil|profilo|perfil metalico|profile ?name|nome (do |del )?(perfil|profilo)|section( ?(name|type|size|designation))?|section ?shape|sezione|seccion|secao|querschnitt|profilbezeichnung|profiel|profielnaam|cross ?section|section d'acier|profile type|profile string)$/;
const CAMADA = /^(layer|camada|livello|livello layer|capa|calque|layer name|nome da camada)$/, MARCA = /^(marca|mark|type mark|part mark|piece mark|assembly mark|tag|tag ?number|contrassegno|position|posizione|posicao|pos|part ?number|item ?number|codigo|codice)$/;
// Designações comuns escritas no nome ou na descrição da peça: HEA 200, IPE300, W12x26, L 50x50x5, RHS 100x50x4, Ø114.3x6.3…
const DESIG = /(?:^|[\s:_,;(/-])((?:HE ?[ABM]? ?|HE ?AA ?|HL ?|HD ?|HP ?|IPE ?A? ?|IPN ?|INP ?|UPN ?|UPE ?|UNP ?|UB ?|UC ?|PFC ?|RHS ?|SHS ?|CHS ?|HSS ?|QRO ?|RRO ?|ROR ?|TUB[OE]? ?|PIPE ?|W ?|WT ?|MC ?|C ?|L ?|T ?|U ?|PL ?|FL ?|FLT ?|BL ?|BPL ?|RD ?|D ?|CS ?|VS ?|CVS ?)\d+(?:[.,]\d+)?(?: ?[*xX×] ?\d+(?:[.,]\d+)?){0,3}(?: ?[ABM](?=$|[\s:_,;)]))?)(?=$|[\s:_,;)/-])/;
const serio = s => { const m = DESIG.exec(String(s || '')); if (!m) return ''; const t = m[1].trim().replace(/\s+/g, ' '); return /^(W|C|L|T|U|D|RD|PL|FL|BL|PIPE|TUB[OE]?|MC|WT|CS|VS|HD|HL|HP|UB|UC)\s?\d+([.,]\d+)?$/i.test(t) ? '' : t; };
export const CORN = [['Vermelho', 0, 1], ['Laranja', 28, 1], ['Amarelo', 52, 1], ['Verde', 120, 1], ['Turquesa', 178, 1], ['Azul', 220, 1], ['Roxo', 275, 1], ['Rosa', 325, 1]];
/** Nome da cor mais próxima, para listar cores como as pessoas falam */
export function nomeCor(hex) { const h = {}; new Color(hex).getHSL(h, 'srgb'); if (h.l < .12) return 'Preto'; if (h.l > .93) return 'Branco'; if (h.s < .13) return 'Cinza'; const g = h.h * 360; if (h.l < .45 && g > 12 && g < 48 && h.s < .75) return 'Marrom'; let m = null; for (const [n, x] of CORN) { const d = Math.min(Math.abs(g - x), 360 - Math.abs(g - x)); if (!m || d < m[1]) m = [n, d]; } return m[0]; }

export function filtro({ v, docs, T, N, cls, nameOf, pes, rowsOf, unit }) {
  const TXT = 'txt', NUM = 'num', campos = () => [['material', T('Material'), TXT], ['perfil', T('Perfil'), TXT], ['nome', T('Nome'), TXT], ['cor', T('Cor'), TXT], ['sit', T('Situação'), TXT], ['peso', T('Peso') + (unit().imp ? ' (lb)' : ' (kg)'), NUM], ['classe', T('Tipo de componente'), TXT], ['comp', T('Comprimento') + ` (${medida()[0]})`, NUM], ['volume', T('Volume') + ' (m³)', NUM], ['grupo', T('Grupo de peso'), TXT], ['pav', T('Pavimento'), TXT], ['marca', T('Marca'), TXT], ['camada', T('Camada'), TXT], ['arq', T('Arquivo'), TXT], ['prop', T('Outra propriedade…'), TXT]];
  const medida = () => ({ mm: ['mm', .001], cm: ['cm', .01], m: ['m', 1], pol: ['in', .0254], frac: ['in', .0254], pe: ['ft', .3048], pefrac: ['ft', .3048] }[unit().k] || ['mm', .001]);
  const tipo = f => campos().find(x => x[0] === f)?.[2] || TXT, lista = f => /^(material|perfil|cor|sit|grupo|classe|pav|marca|camada|arq)$/.test(f);
  const OPS = f => (tipo(f) === NUM ? [['mai', T('maior que')], ['men', T('menor que')], ['ent', T('entre')], ['ig', T('é igual a')]] : [...(f === 'nome' ? [] : [['um', T('é um destes')], ['nen', T('não é nenhum destes')]]), ...(f === 'cor' || f === 'sit' ? [] : [['tem', T('contém')], ['nao', T('não contém')], ['com', T('começa com')], ['ig', T('é igual a')], ...(f === 'prop' ? [['mai', T('maior que')], ['men', T('menor que')]] : []), ['ex', T('está preenchido')], ['vz', T('está vazio')]])]);
  const novo = (f = 'material') => ({ f, p: '', op: tipo(f) === NUM ? 'mai' : f === 'nome' ? 'tem' : 'um', v: '', v2: '', l: [] });
  const VAZIO = '';
  /* ---------- valores de cada campo ---------- */
  async function cores(m, vale) {
    const C = (m.corArq ||= new Map()), falta = [...m.items.keys()].filter(e => !C.has(e) && m.items.get(e).length), por = new Map(); for (const e of falta) { const p = m.items.get(e)[0]; por.has(p[0]) ? por.get(p[0]).push([e, p[1]]) : por.set(p[0], [[e, p[1]]]); } const c0 = new Color();
    for (const [c, l] of por) { const d = !c.eco ? c : c.mem || await c.read(); if (!vale()) return null; if (!d.col) continue; for (const [e, s] of l) { const o = d.idx[s] * 4; c0.setRGB(d.col[o] / 255, d.col[o + 1] / 255, d.col[o + 2] / 255); C.set(e, '#' + c0.getHexString()); } }
    return e => m.tintas.get(e) || m.color || C.get(e) || '';
  }
  const pavs = d => { if (d.pavs) return d.pavs; const o = new Map(), f = [[d.tree, '']]; while (f.length) { const [n, p] = f.pop(), e = d.els[n.id], q = e && /^IfcBuildingStorey$/i.test(e[0]) ? e[1] || cls(e[0]) : p; if (q && n.id > 0) o.set(n.id, q); for (const k of n.c || []) f.push([k, q]); } return (d.pavs = o); };
  // Texto de uma propriedade, lido aos poucos e guardado só para o campo pedido
  async function coluna(d, chave, acha, ids, vale, passo) {
    d.cols ||= new Map(); let C = d.cols.get(chave); if (C) return C; C = new Map(); const S = 1500;
    for (let i = 0; i < ids.length; i += S) { const l = ids.slice(i, i + S), r = await rowsOf(d, l); if (!vale()) return null; for (const id of l) { const x = acha(r.get(id) || [], id); if (x !== '') C.set(id, x); } passo((i + l.length) / ids.length); } d.cols.set(chave, C); return C;
  }
  async function valores(r, d, m, ids, vale, passo) {
    const f = r.f;
    if (f === 'nome') return id => nameOf(d, id); if (f === 'classe') return id => cls(d.els[id]?.[0] || ''); if (f === 'arq') return () => d.name; if (f === 'pav') { const p = pavs(d); return id => p.get(id) || VAZIO; }
    if (f === 'camada' || f === 'marca') { const dela = f === 'camada' ? !!d.info : !d.info && /\.ifc(zip)?$/i.test(d.path); if (dela) return id => d.els[id]?.[3] || VAZIO; const re = f === 'camada' ? CAMADA : MARCA, C = await coluna(d, '\u0001' + f, rows => rows.find(x => re.test(limpaNome(x[1])) && x[2].trim())?.[2].trim() || '', ids, vale, passo); return C && (id => C.get(id) || VAZIO); }
    if (f === 'cor') return cores(m, vale);
    if (f === 'material') { const M = await pes.mede(m, d, ids, false, vale); return M && (id => pes.nomeMat(M.get(id) || { de: 'falta' })); }
    if (f === 'grupo') return id => pes.nomeGrupo(d, id);
    // O que mudou na peça desde que o arquivo foi aberto. Uma peça pode ter várias situações
    if (f === 'sit') { const M = await pes.mede(m, d, ids, false, vale); return M && (id => { const o = [], q = M.get(id); if (m.supr.has(id)) o.push('Suprimido'); if (m.hidden.has(id)) o.push('Oculto'); if (d.pesoM?.has(id)) o.push('Peso alterado por você'); else if (d.pesoA?.has(id)) o.push('Peso gravado no arquivo'); if (q?.de === 'pessoa') o.push('Material escolhido por você'); if (q?.de === 'falta' || q?.de === 'estranho') o.push('Material colocado pelo programa'); if (m.trocas?.has(id)) o.push('Tubo vazado'); if (m.moves.has(id)) o.push('Movido'); if (m.tintas.has(id)) o.push('Cor alterada'); if (m.vidros.has(id)) o.push('Transparente'); if (d.edits?.has(id)) o.push('Propriedades editadas'); return o.length ? o : ['']; }); }
    if (f === 'peso' || f === 'volume') { const M = await pes.mede(m, d, ids.filter(i => m.items.get(i).length), true, vale, n => passo(n / ids.length)), k = f === 'peso' && unit().imp ? .45359237 : 1; return M && (id => { const x = M.get(id); return !x || x.aberta ? NaN : (f === 'peso' ? x.kg : x.v) / k; }); }
    if (f === 'comp') { const k = medida()[1], C = (m.compC ||= new Map()); let n = 0; for (const id of ids) { if (C.get(id)?.[1] !== m.scale) { const s = v.tamanho(m, id); C.set(id, [s, m.scale]); } if (++n % 4000 === 0) { passo(n / ids.length); await new Promise(q => setTimeout(q)); if (!vale()) return null; } } return id => C.get(id)[0] / k; }
    if (f === 'perfil') { const C = await coluna(d, '\u0001perfil', (rows, id) => { const h = rows.find(x => PERFIL.test(limpaNome(x[1])) && x[2].trim() && !/^[-\d.,\s]+$/.test(x[2])); if (h) return h[2].trim(); const e = d.els[id] || []; return serio(nameOf(d, id)) || serio(e[1]) || rows.filter(x => /^(descricao|description|descrizione|tipo do objeto|object type|type|tipo|reference|referencia|type name|name|nome)$/.test(limpaNome(x[1]))).map(x => serio(x[2])).find(Boolean) || ''; }, ids, vale, passo); return C && (id => C.get(id) || VAZIO); }
    const w = plano(r.p); if (!w) return () => VAZIO; const C = await coluna(d, w, rows => { const h = rows.find(x => plano(x[1]) === w || plano(x[0] + ' / ' + x[1]) === w); return h ? h[2] : ''; }, ids, vale, passo); return C && (id => C.get(id) || VAZIO);
  }
  const num = s => { const t = String(s).trim().replace(/\s/g, ''), m = /^-?\d+(?:[.,]\d+)*/.exec(t); if (!m) return NaN; const x = m[0]; return Number(/,\d+$/.test(x) ? x.replace(/\.(?=.*,)/g, '').replace(',', '.') : (x.match(/\./g) || []).length > 1 ? x.replace(/\./g, '') : x); };
  const mostra = (f, x) => (f === 'cor' ? (x ? T(nomeCor(x)) : T('(sem cor)')) : f === 'sit' ? (x ? T(x) : T('(sem alteração)')) : x === VAZIO ? (f === 'material' ? T('(o arquivo não informa)') : T('(vazio)')) : x), chave = (f, x) => (f === 'cor' ? (x ? nomeCor(x) : '') : x);
  // Peça em camadas tem mais de um material: basta um deles combinar; nas condições de exclusão, nenhum pode
  function passa(r, x) {
    if (Array.isArray(x)) return /^(nen|nao|dif|vz)$/.test(r.op) ? x.every(y => passa(r, y)) : x.some(y => passa(r, y));
    if (tipo(r.f) === NUM) { const a = num(r.v), b = num(r.v2); if (Number.isNaN(x) || Number.isNaN(a)) return false; if (r.op === 'ent') return !Number.isNaN(b) && x >= Math.min(a, b) && x <= Math.max(a, b); return r.op === 'mai' ? x > a : r.op === 'men' ? x < a : Math.abs(x - a) <= Math.max(1e-9, Math.abs(a) * .005); }
    if (r.op === 'um') return r.l.includes(chave(r.f, x)); if (r.op === 'nen') return !r.l.includes(chave(r.f, x)); const t = plano(x), w = plano(r.v);
    if (r.op === 'ex') return t !== ''; if (r.op === 'vz') return t === ''; if (r.op === 'mai' || r.op === 'men') { const a = num(x), b = num(r.v); return r.op === 'mai' ? a > b : a < b; }
    if (r.op === 'ig' || r.op === 'dif') { const a = num(x), b = num(r.v), eq = t === w || (/^-?[\d.,]+$/.test(w) && /^-?[\d.,]+(\s?\S{0,3})?$/.test(t) && Math.abs(a - b) < 1e-6); return r.op === 'ig' ? eq : !eq; }
    return r.op === 'tem' ? t.includes(w) : r.op === 'nao' ? !t.includes(w) : r.op === 'com' ? t.startsWith(w) : false;
  }
  const pronta = r => (r.f === 'prop' && !r.p.trim() ? false : /^(um|nen)$/.test(r.op) ? r.l.length > 0 : /^(ex|vz)$/.test(r.op) || (String(r.v).trim() !== '' && (r.op !== 'ent' || String(r.v2).trim() !== '')));
  const alvos = (visivel, supr) => [...docs.values()].filter(d => v.models.has(d.id)).map(d => { const m = v.models.get(d.id); return [d, m, visivel && !m.visible ? [] : [...m.items.keys()].filter(e => m.items.get(e).length + (m.nuvens ? 1 : 0) && !(supr ? m.deleted.has(e) : v.fora(m, e)) && !(visivel && v.off(m, e)))]; }).filter(x => x[2].length && !x[1].boneco);
  /** rs: condições; ou: basta uma. Devolve Map(modelo -> Set(peças)), ou null se foi interrompido */
  async function busca(rs, { ou = false, visivel = false, vale = () => true, passo = () => {} } = {}) {
    const R = rs.filter(pronta), out = new Map(), A = alvos(visivel, R.some(r => r.f === 'sit')), tot = A.reduce((n, x) => n + x[2].length, 0) * R.length || 1; let feito = 0;
    for (const [d, m, ids] of R.length ? A : []) {
      let l = ids; const achou = new Set(); // com "todas", cada condição só olha o que passou na anterior: as baratas primeiro
      const custo = r => ({ nome: 0, classe: 0, arq: 0, pav: 0, camada: 4, marca: 4, cor: 1, comp: 2, grupo: 0, sit: 3, material: 3, perfil: 4, prop: 4, peso: 6, volume: 6 }[r.f] ?? 5);
      for (const r of [...R].sort((a, b) => custo(a) - custo(b))) { const inteiro = /^(perfil|prop|marca|camada)$/.test(r.f) ? [...m.items.keys()].filter(e => !m.deleted.has(e)) : l; const f = l.length ? await valores(r, d, m, inteiro, vale, p => passo((feito + p * ids.length) / tot)) : () => ''; if (!f || !vale()) return null; const bom = l.filter(id => passa(r, f(id))); if (ou) bom.forEach(x => achou.add(x)); else l = bom; feito += ids.length; passo(feito / tot); }
      const S = ou ? achou : new Set(l); if (S.size) out.set(d.id, S);
    }
    return out;
  }
  /** Valores existentes de um campo, com a quantidade: [{ k, t, n, cor }] */
  async function existentes(r, { visivel = false, vale = () => true, passo = () => {} } = {}) {
    const M = new Map(), A = alvos(visivel, r.f === 'sit'), tot = A.reduce((n, x) => n + x[2].length, 0) || 1; let feito = 0;
    for (const [d, m, ids] of A) { const f = await valores(r, d, m, /^(perfil|prop|marca|camada)$/.test(r.f) ? [...m.items.keys()].filter(e => !m.deleted.has(e)) : ids, vale, p => passo((feito + p * ids.length) / tot)); if (!f || !vale()) return null; for (const id of ids) { const y = f(id); for (const x of Array.isArray(y) ? new Set(y) : [y]) { const k = chave(r.f, x); let g = M.get(k); if (!g) M.set(k, (g = { k, t: mostra(r.f, x), n: 0, cor: r.f === 'cor' ? x : '' })); g.n++; } } feito += ids.length; passo(feito / tot); }
    return [...M.values()].sort((a, b) => (a.k === '') - (b.k === '') || b.n - a.n || a.t.localeCompare(b.t));
  }
  // Nomes de propriedades que existem nos arquivos, lidos de uma amostra
  async function propriedades() { const S = new Set(); for (const [d, , ids] of alvos(false)) { const passo = Math.max(1, Math.floor(ids.length / 600)), l = ids.filter((_, i) => i % passo === 0).slice(0, 700), r = await rowsOf(d, l); for (const rows of r.values()) for (const x of rows) S.add(x[1]); } return [...S].sort((a, b) => a.localeCompare(b)); }
  // Condições de projetos antigos e as recebidas de um arquivo passam por aqui
  const arruma = r => { const f = campos().some(x => x[0] === r?.f) ? r.f : 'nome', op = { dif: f === 'prop' || f === 'nome' ? 'dif' : 'nao' }[r?.op] || r?.op; return { ...novo(f), op: OPS(f).some(x => x[0] === op) || op === 'dif' ? op : novo(f).op, p: String(r?.p ?? ''), v: String(r?.v ?? ''), v2: String(r?.v2 ?? ''), l: Array.isArray(r?.l) ? r.l.map(String) : [] }; };
  const resumo = r => { const c = campos().find(x => x[0] === r.f)[1].replace(/…$/, ''), o = [...OPS(r.f), ['dif', T('é diferente de')]].find(x => x[0] === r.op)?.[1] || ''; return `${r.f === 'prop' ? r.p : c} ${/^(um|nen)$/.test(r.op) ? (r.op === 'nen' ? '≠ ' : '') + r.l.slice(0, 2).map(x => (/^(cor|sit)$/.test(r.f) && x ? T(x) : x || T('(vazio)'))).join(', ') + (r.l.length > 2 ? '…' : '') : `${o} ${r.v}${r.op === 'ent' ? ' – ' + r.v2 : ''}`}`.trim(); };
  return { campos, OPS, tipo, lista, novo, pronta, busca, existentes, propriedades, arruma, resumo };
}
