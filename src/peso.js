// Peso e baricentro das peças selecionadas, com biblioteca de materiais. Tudo é calculado neste computador, a partir da malha
import { BASE, PADRAO, reconhece, doArquivo, limpo } from './materiais.js';
import { mostrado, letra, ordem } from './eixos.js';
const FORA = /^Ifc(Space|OpeningElement|OpeningStandardCase|VirtualElement|Annotation|Grid|SpatialZone|Site)$/i, LIMITE = 5000, ROTULOS = 200;
export function peso(ctx) {
  const { v, docs, el, T, N, nf, toast, errText, mark, unit, fmtM, fmtV, nameOf, push, sync, trash } = ctx;
  const le = (k, p) => { try { return JSON.parse(localStorage.getItem(k)) || p; } catch { return p; } }, guarda = (k, x) => { try { localStorage.setItem(k, JSON.stringify(x)); } catch { /* vale só agora */ } };
  let cfg = le('materiais', {}), elos = le('materiais-elos', {}), vez = 0, res = null, espera = 0, mostraCG = false, mostraCada = false, macicas = false, parcelas = true, req = 9e6, tudo = false, ocupado = '';
  const caixa = el('section', { id: 'peso', ariaLabel: T('Peso e baricentro') });
  const lib = () => [...BASE.filter(b => !cfg.fora?.includes(b[0])).map(([k, n, d]) => ({ k, n: T(n), d: cfg.mod?.[k] || d, base: true })), ...(cfg.novos || [])];
  const doc = id => docs.get(id), kgT = kg => { const f = (x, u) => x.toLocaleString(document.documentElement.lang || undefined, { maximumFractionDigits: x < 1 ? 3 : x < 100 ? 2 : x < 10000 ? 1 : 0 }) + ' ' + u; return unit().imp ? `${f(kg / .45359237, 'lb')} (${f(kg, 'kg')})` : kg >= 1e4 ? `${f(kg, 'kg')} (${nf(kg / 1000, 2)} t)` : f(kg, 'kg'); };
  const volT = x => (x >= .01 || !x ? fmtV(x) : unit().imp ? nf(x / 1.6387064e-5, 2) + ' in³' : nf(x * 1e6, x < 1e-5 ? 3 : 1) + ' cm³');
  /* ---------- geometria ---------- */
  let w = null, pend = new Map(), nk = 0;
  const conta = (P, n) => new Promise((ok, no) => { if (!w) { w = new Worker('worker-peso.js'); w.onmessage = ({ data: m }) => { pend.get(m.k)?.[0](m.out); pend.delete(m.k); }; w.onerror = e => { for (const p of pend.values()) p[1](new Error(e.message || 'memory')); pend.clear(); w = null; }; } const k = ++nk; pend.set(k, [ok, no]); w.postMessage({ k, P, n }, [P.buffer]); });
  const chave = (m, id) => m.scale + '|' + (m.moves.get(id)?.elements.join() || '');
  async function geometria(m, ids, passo, vale) {
    const C = (m.pesoC ||= new Map()), falta = ids.filter(id => C.get(id)?.key !== chave(m, id)), perto = new Map(); let feito = ids.length - falta.length;
    const dado = async c => { if (!c.eco) return c; if (c.mem) return c.mem; let d = perto.get(c); if (!d) { d = await c.read(); perto.set(c, d); if (perto.size > 6) perto.delete(perto.keys().next().value); } return d; };
    const pos = new Map(m.chunks.map((c, i) => [c, i])); falta.sort((a, b) => (pos.get(m.items.get(a)[0]?.[0]) ?? 0) - (pos.get(m.items.get(b)[0]?.[0]) ?? 0));
    for (let i = 0; i < falta.length;) {
      const lote = [], n = []; let soma = 0; while (i < falta.length && soma < 1.8e6 && lote.length < 4000) { const p = m.items.get(falta[i]), k = p.reduce((a, x) => a + x[2], 0) * 3; lote.push(falta[i++]); n.push(k); soma += k; }
      const P = new Float32Array(soma); let a = 0; for (const id of lote) for (const [c, s, q] of m.items.get(id)) { const d = await dado(c); if (!vale()) return false; for (let j = s; j < s + q; j++) { const o = d.idx[j] * 3; P[a++] = d.pos[o]; P[a++] = d.pos[o + 1]; P[a++] = d.pos[o + 2]; } }
      const out = await conta(P, n); if (!vale()) return false; out.forEach((r, j) => C.set(lote[j], { ...r, key: chave(m, lote[j]) })); feito += lote.length; passo(feito); await new Promise(r => setTimeout(r));
    }
    return true;
  }
  /* ---------- material ---------- */
  const pede = (d, ids) => new Promise(ok => { const my = ++req; d.reqs.set(my, ok); d.worker.postMessage({ t: 'table', req: my, ids, names: Object.fromEntries(ids.map(i => [i, d.els[i]?.[1]])), loc: 'en-US', yn: ['Yes', 'No'] }); });
  // Peso e grupo gravados por este programa num NWD, NWC ou IFC exportado
  function lido(d, id, sets) {
    const g = sets?.find(x => x.name === 'Prosperus View' && !x.sys); if (!g) return; let gr = ''; for (const [a, b] of g.rows) { const n = limpo(a), t = String(b ?? ''); if (/^(peso|weight|gewicht|poids) \(kg\)$/.test(n)) { const x = Number(t.replace(',', '.')); if (x >= 0) (d.pesoA ||= new Map()).set(id, x); } else if (/^(grupo|gruppo|group|gruppe|groupe)$/.test(n) && t) gr = t.slice(0, 80); }
    if (gr && d.pesoA?.has(id) && !d.pesoG?.has(id)) { const k = 'arq' + [...gr].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36) + d.id.replace(/\W/g, ''); nomesG.set(k, nomesG.get(k) || gr); (d.pesoG ||= new Map()).set(id, k); }
  }
  // O que a pessoa informou, para ir nas propriedades do arquivo exportado: Map(peça -> Map(chave -> valor))
  function grava(d) {
    const o = new Map(), L = lib(), poe = (id, a, b) => { if (!o.has(id)) o.set(id, new Map()); o.get(id).set('Prosperus View\u0001' + a, String(b)); };
    for (const [id, k] of d.mat || []) { const m = L.find(x => x.k === k); if (m) { poe(id, T('Material'), m.n); poe(id, T('Densidade'), `${m.d} kg/m³`); } }
    for (const mapa of [d.pesoA, d.pesoM]) for (const [id, kg] of mapa || []) { poe(id, T('Peso') + ' (kg)', +kg.toPrecision(7)); const g = nomesG.get(d.pesoG?.get(id)); if (g) poe(id, T('Grupo'), g); } return o;
  }
  async function materiais(d, ids, vale) {
    const C = (d.matC ||= new Map()), falta = ids.filter(i => !C.has(i)); if (!d.worker) return; for (let i = 0; i < falta.length; i += 1000) { const l = falta.slice(i, i + 1000), t = await pede(d, l); if (!vale()) return; for (const id of l) { C.set(id, doArquivo(t?.[id])); lido(d, id, t?.[id]); } }
    // Sem material na peça: vale o do conjunto a que ela pertence
    const vazios = ids.filter(i => !C.get(i)?.length); if (!vazios.length || !d.tree) return; if (!d.pais) { d.pais = new Map(); const f = [d.tree]; while (f.length) { const n = f.pop(); for (const k of n.c || []) { d.pais.set(k.id, n.id); f.push(k); } } }
    const sobe = new Map(); for (const id of vazios) { let p = d.pais.get(id); for (let k = 0; k < 4 && p > 0; k++, p = d.pais.get(p)) { if (!sobe.has(id)) sobe.set(id, []); sobe.get(id).push(p); } }
    const P = [...new Set([...sobe.values()].flat())].filter(p => !C.has(p)); for (let i = 0; i < P.length; i += 1000) { const l = P.slice(i, i + 1000), t = await pede(d, l); if (!vale()) return; for (const id of l) C.set(id, doArquivo(t?.[id])); }
    for (const [id, l] of sobe) { const p = l.find(x => C.get(x)?.length); if (p !== undefined) C.set(id, C.get(p)); }
  }
  const editado = (d, id) => { for (const [k, x] of d.edits?.get(id) || []) { const r = doArquivo([{ name: '', rows: [[k.split(/[\u0000-\u001f§]+/).pop(), String(x)]] }]); if (r.length) return r; } return null; };
  function material(d, id, L) {
    const M = k => L.find(m => m.k === k), pad = M(PADRAO) || { k: PADRAO, n: T('Aço carbono'), d: 7850 }, meu = M(d.mat?.get(id)); if (meu) return { de: 'pessoa', k: meu.k, d: meu.d, nome: (editado(d, id) || d.matC?.get(id) || []).map(x => x.nome).join(' + ') };
    const l = editado(d, id) || d.matC?.get(id) || []; if (!l.length) return { de: 'falta', k: pad.k, d: pad.d, nome: '' };
    const meuArq = l.length === 1 && l[0].dens; if (meuArq) { const k = M(reconhece(l[0].nome, L, elos)); return { de: 'arquivo', k: k?.k || '', d: meuArq, nome: l[0].nome, densArq: true }; }
    const nome = l.map(x => x.nome).filter((x, i, a) => a.indexOf(x) === i).join(' + '), r = l.map(x => [M(reconhece(x.nome, L, elos)), x.esp]).filter(x => x[0]);
    if (!r.length) return l[0].aparencia ? { de: 'falta', k: pad.k, d: pad.d, nome: '' } : { de: 'estranho', k: pad.k, d: pad.d, nome };
    if (r.length === 1 && l.length === 1) return { de: 'arquivo', k: r[0][0].k, d: r[0][0].d, nome }; const esp = r.every(x => x[1] > 0), S = r.reduce((a, x) => a + (esp ? x[1] : 1), 0);
    return { de: 'camadas', k: r.length === 1 ? r[0][0].k : '', d: r.reduce((a, x) => a + x[0].d * (esp ? x[1] : 1), 0) / S, nome, aprox: !esp || r.length < l.length };
  }
  // Uma linha por peça. O volume de um corpo aberto só vale quando a sobra é conhecida (SolidWorks) ou quando a pessoa pede
  function linha(m, d, id, L) {
    const g = m.pesoC.get(id), q = material(d, id, L), tapa = g.aberta && g.vt > 0 && (/^SolidWorks/.test(d.schema) || macicas), aberta = g.aberta && !tapa, vol = aberta ? 0 : tapa ? g.vt : g.v, c = v.toWorld(v.pivot.clone().fromArray(tapa ? g.ct : g.c).applyMatrix4(m.group.matrixWorld)), calc = vol * q.d, meu = d.pesoM?.get(id) ?? d.pesoA?.get(id);
    return { m, d, id, v: vol, c, aberta: aberta && meu === undefined, solta: g.aberta && g.vt > 0, aprox: meu === undefined && (g.aprox || tapa || q.aprox), de: q.de, k: q.k, nome: q.nome, dens: q.d, densArq: q.densArq, calc, meu: meu !== undefined, arq: d.pesoM?.get(id) === undefined && meu !== undefined, kg: meu ?? calc };
  }
  // Para o filtro: material e peso de muitas peças de uma vez
  async function mede(m, d, ids, geo, vale, passo = () => {}) { await materiais(d, ids, vale); if (geo) await geometria(m, ids, passo, vale); if (!vale()) return null; const L = lib(); return new Map(ids.map(id => { if (geo) return [id, linha(m, d, id, L)]; const q = material(d, id, L); return [id, q]; })); }
  const nomeMat = q => (q.de === 'falta' ? '' : q.de === 'pessoa' ? lib().find(m => m.k === q.k)?.n || '' : q.de === 'camadas' ? q.nome.split(' + ') : q.nome);
  /* ---------- cálculo ---------- */
  function alvo() {
    const out = [], poe = (m, ids) => { if (!m || m.plan || m.boneco) return; const d = doc(m.id), l = [...ids].filter(e => m.items.get(e)?.length && !v.off(m, e) && !FORA.test(d.els[e]?.[0] || '')); if (l.length) out.push([m, d, l]); };
    if (tudo) for (const m of v.models.values()) { if (m.visible) poe(m, m.items.keys()); } else for (const [id, s] of v.selection) poe(v.models.get(id), s); return out;
  }
  async function calcula() {
    const my = ++vez, vale = () => my === vez, A = alvo(), total = A.reduce((n, x) => n + x[2].length, 0); res = null; if (!total) { ocupado = ''; pinta(); return; } ocupado = T('Calculando…'); pinta();
    try {
      let antes = 0; for (const [m, d, ids] of A) { await materiais(d, ids, vale); if (!vale()) return; if (!(await geometria(m, ids, n => { ocupado = T('Calculando… {0}%', Math.round((antes + n) / total * 100)); const s = caixa.querySelector('.anda'); if (s) s.textContent = ocupado; }, vale))) return; antes += ids.length; }
      const L = lib(), linhas = []; for (const [m, d, ids] of A) for (const id of ids) linhas.push(linha(m, d, id, L));
      const S = linhas.filter(x => !x.aberta), kg = S.reduce((a, x) => a + x.kg, 0), vol = S.reduce((a, x) => a + x.v, 0), cg = kg > 0 ? [0, 1, 2].map(k => S.reduce((a, x) => a + x.kg * x.c[k], 0) / kg) : null;
      const G = new Map(); for (const x of linhas) { const k = [x.de === 'arquivo' || x.de === 'pessoa' ? 'ok' : x.de, x.k, x.de === 'arquivo' ? '' : x.nome].join('|'); let g = G.get(k); if (!g) G.set(k, (g = { de: x.de, k: x.k, nomes: new Set(), l: [], kg: 0 })); if (x.nome) g.nomes.add(x.nome); g.l.push(x); g.kg += x.kg; }
      res = { linhas, kg, vol, cg, grupos: [...G.values()].sort((a, b) => (/falta|estranho/.test(b.de) - /falta|estranho/.test(a.de)) || b.kg - a.kg), falta: linhas.filter(x => x.de === 'falta'), estranho: linhas.filter(x => x.de === 'estranho'), abertas: linhas.filter(x => x.aberta), meus: linhas.filter(x => x.meu) }; ocupado = '';
    } catch (e) { if (!vale()) return; ocupado = ''; res = { erro: errText(e) }; }
    pinta();
  }
  /* ---------- trocar material ---------- */
  // Grupos: várias peças que formam uma máquina ou um conjunto, com um peso só. d.pesoG: peça -> grupo; nomesG: grupo -> nome
  const nomesG = new Map(), doGrupo = k => { const o = []; for (const d of docs.values()) for (const [id, g] of d.pesoG || []) { const m = v.models.get(d.id); if (g === k && m?.items.has(id) && !m.deleted.has(id)) o.push({ d, m, id, kg: d.pesoM?.get(id) ?? d.pesoA?.get(id) ?? 0 }); } return o; };
  const novoG = () => { const k = 'g' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36); let n = 1; const usados = new Set([...nomesG.values()]); while (usados.has(T('Grupo {0}', n))) n++; nomesG.set(k, T('Grupo {0}', n)); return k; };
  // Desfazer guarda o material e o peso informado de cada peça: [documento, peça, material, peso, grupo]
  const antes = l => l.map(x => [x.d.id, x.id, x.d.mat?.get(x.id) || null, x.d.pesoM?.get(x.id) ?? null, x.d.pesoG?.get(x.id) || null]);
  function atribui(linhas, k) {
    push(antes(linhas)); for (const x of linhas) { x.d.mat ||= new Map(); k ? x.d.mat.set(x.id, k) : x.d.mat.delete(x.id); if (k && x.de === 'estranho' && x.nome && !x.nome.includes(' + ')) elos[limpo(x.nome)] = k; }
    guarda('materiais-elos', elos); mark(); sync(); calcula();
  }
  // Peso informado pela pessoa. Com várias peças, o total é repartido na proporção do que cada uma pesa
  function informa(linhas, kg) {
    push(antes(linhas)); const S = linhas.reduce((a, x) => a + x.kg, 0), gs = new Set(linhas.map(x => x.d.pesoG?.get(x.id))), g = linhas.length < 2 || kg === null ? null : gs.size === 1 && [...gs][0] && doGrupo([...gs][0]).length === linhas.length ? [...gs][0] : novoG();
    for (const x of linhas) { x.d.pesoM ||= new Map(); x.d.pesoG ||= new Map(); if (kg === null) { x.d.pesoM.delete(x.id); x.d.pesoG.delete(x.id); continue; } x.d.pesoM.set(x.id, S > 0 ? kg * x.kg / S : kg / linhas.length); if (g) x.d.pesoG.set(x.id, g); } mark(); sync(); calcula();
  }
  // Volta ao calculado mesmo quando o peso veio gravado no arquivo
  function deixa(l) { push(antes(l)); for (const x of l) { x.d.pesoM ||= new Map(); x.d.pesoM.set(x.id, x.calc); x.d.pesoG?.delete(x.id); } mark(); sync(); calcula(); }
  function volta(was) { for (const [d, id, k, kg, g] of was) { const x = doc(d); if (!x) continue; x.mat ||= new Map(); x.pesoM ||= new Map(); x.pesoG ||= new Map(); k ? x.mat.set(id, k) : x.mat.delete(id); kg !== null && kg !== undefined ? x.pesoM.set(id, kg) : x.pesoM.delete(id); g ? x.pesoG.set(id, g) : x.pesoG.delete(id); } mark(); mudou(true); }
  const escolha = (atual, fn, dica) => { const s = el('select', { ariaLabel: T('Material'), onchange: () => { const k = s.value; if (k === '+') { s.value = atual || ''; biblioteca(n => fn(n)); } else if (k === '-') fn(null); else if (k) fn(k); } }, ...(atual && lib().some(m => m.k === atual) ? [] : [el('option', { value: '', textContent: dica || T('Vários materiais') })]), ...lib().map(m => el('option', { value: m.k, textContent: `${m.n} (${N(m.d)})`, selected: m.k === atual })), el('option', { value: '+', textContent: T('Outro material…') })); return s; };
  /* ---------- biblioteca ---------- */
  function biblioteca(depois) {
    const d = el('dialog', { className: 'mats' }), corpo = el('tbody'), nome = el('input', { type: 'text', placeholder: T('Nome do material'), ariaLabel: T('Nome do material') }), dens = el('input', { type: 'number', min: 1, step: 'any', placeholder: 'kg/m³', ariaLabel: T('Densidade') });
    const grava = () => { guarda('materiais', cfg); lista(); }, lista = () => corpo.replaceChildren(...lib().map(m => el('tr', {}, el('td', { textContent: m.n }), el('td', {}, el('input', { type: 'number', min: 1, step: 'any', value: m.d, ariaLabel: T('Densidade') + ': ' + m.n, onchange: e => { const x = Number(e.target.value); if (!(x > 0)) { e.target.value = m.d; return; } if (m.base) (cfg.mod ||= {})[m.k] = x; else cfg.novos.find(y => y.k === m.k).d = x; grava(); } })), el('td', {}, m.base ? '' : trash(() => { cfg.novos = cfg.novos.filter(y => y.k !== m.k); grava(); })))));
    const soma = () => { const n = nome.value.trim(), x = Number(dens.value); if (!n || !(x > 0)) { (n ? dens : nome).focus(); return; } const k = 'm' + Date.now().toString(36); (cfg.novos ||= []).push({ k, n, d: x }); nome.value = dens.value = ''; grava(); if (depois) { d.close(); depois(k); } else corpo.lastElementChild.scrollIntoView({ block: 'nearest' }); };
    dens.onkeydown = nome.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); soma(); } e.stopPropagation(); }; lista();
    d.append(el('h2', { textContent: T('Biblioteca de materiais') }), el('p', { className: 'note', textContent: T('Densidade em kg/m³. Os valores são típicos: ajuste para o material real quando precisar de precisão. Vale para todos os projetos neste computador.') }), el('div', { className: 'rol' }, el('table', {}, corpo)), el('div', { className: 'novo' }, nome, dens, el('button', { type: 'button', className: 'line', textContent: T('Adicionar'), onclick: soma })), el('div', { className: 'btns end' }, el('button', { type: 'button', className: 'line', textContent: T('Valores originais'), onclick: () => { cfg.mod = {}; grava(); } }), el('button', { type: 'button', className: 'primary', textContent: T('Fechar'), onclick: () => d.close() })));
    d.onclose = () => { d.remove(); mudou(true); }; document.body.append(d); d.showModal(); if (depois) nome.focus();
  }
  /* ---------- relatório ---------- */
  async function csv() {
    const L = lib(), n = x => String(+x.toFixed(6)).replace('.', nf(.5, 1)[1]), q = s => '"' + String(s ?? '').replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"', sep = ';', ORD = ordem(), DE = { pessoa: T('escolhido'), arquivo: T('do arquivo'), camadas: T('camadas do arquivo'), falta: T('sem material: aço por padrão'), estranho: T('não reconhecido: aço por padrão') };
    const rows = [[T('Arquivo'), T('Componente'), T('Material'), T('Origem do material'), T('Densidade') + ' (kg/m³)', 'Volume (m³)', T('Peso') + ' (kg)', T('Grupo'), ...ORD.map(i => `${letra(i)} (m)`), T('Observação')].map(q).join(sep)];
    for (const x of res.linhas) { const c = mostrado(x.c); rows.push([q(x.d.name), q(nameOf(x.d, x.id)), q(L.find(m => m.k === x.k)?.n || x.nome), q(DE[x.de]), x.meu ? '' : n(x.dens), n(x.v), n(x.kg), q(nomeG(x)), ...c.map(n), q(x.meu ? T('peso informado por você') : x.aberta ? T('sem volume fechado') : x.aprox ? T('aproximado') : '')].join(sep)); }
    if (res.cg) { const c = mostrado(res.cg); rows.push([q(T('Total')), '', '', '', '', n(res.vol), n(res.kg), '', ...c.map(n), ''].join(sep)); }
    try { const p = await window.pc.saveReport(T('peso') + '.csv', new TextEncoder().encode('\ufeff' + rows.join('\r\n'))); if (p) toast(T('Arquivo salvo em {0}.', p)); } catch (e) { toast(T('Não foi possível exportar: {0}', errText(e)), true); }
  }
  /* ---------- painel ---------- */
  const nomeG = x => nomesG.get(x.d.pesoG?.get(x.id)) || '';
  const seleciona = l => { const o = new Map(); for (const x of l) { if (!o.has(x.m.id)) o.set(x.m.id, new Set()); o.get(x.m.id).add(x.id); } tudo = false; v.setSelection(o); };
  const lk = (t, f) => el('button', { type: 'button', className: 'lk', textContent: t, onclick: f });
  function marcas() { v.cgs = []; if (res?.cg) { if (mostraCada && res.linhas.length > 1) for (const x of res.linhas.slice(0, ROTULOS)) if (!x.aberta) v.cgs.push({ p: x.c, t: res.linhas.length <= 40 ? kgT(x.kg) : '' }); if (mostraCG) v.cgs.push({ p: res.cg, t: kgT(res.kg), g: true }); } v.redraw(); }
  const linhaT = (a, ...b) => el('tr', {}, el('td', { textContent: a }), el('td', {}, ...b.filter(x => x !== null && x !== undefined && x !== false)));
  // De onde veio o material que entrou na conta
  function origem(g) {
    const todo = [...g.nomes].slice(0, 3).join(', ') + (g.nomes.size > 3 ? '…' : ''), n = todo.length > 110 ? todo.slice(0, 108) + '…' : todo, ruim = /falta|estranho/.test(g.de), t = { arquivo: T('Veio do arquivo original: {0}', n), camadas: T('Veio do arquivo original, em camadas: {0}', n), pessoa: n ? T('Escolhido por você. No arquivo: {0}', n) : T('Escolhido por você. O arquivo não informa.'), falta: T('Colocado pelo programa: o arquivo não informa o material.'), estranho: T('Colocado pelo programa: não reconheci “{0}”, que está no arquivo.', n) }[g.de];
    return el('span', { className: 'org' + (ruim ? ' ruim' : ''), role: ruim ? 'alert' : null, title: todo, textContent: (ruim ? '⚠ ' : '') + t });
  }
  function campoPeso(l) {
    const imp = unit().imp, f = imp ? .45359237 : 1, soma = l.reduce((a, x) => a + x.kg, 0), calc = l.reduce((a, x) => a + x.calc, 0), meu = l.some(x => x.meu), x = soma / f, inp = el('input', { type: 'text', inputMode: 'decimal', className: meu ? 'meu' : '', value: soma > 0 ? x.toLocaleString(document.documentElement.lang || undefined, { maximumFractionDigits: x < 1 ? 4 : x < 1000 ? 2 : 1, useGrouping: false }) : '', placeholder: '–', ariaLabel: T('Peso'), title: l.length > 1 ? T('Digite outro total para trocar. Ele é repartido entre os componentes na proporção do peso de cada um.') : T('Digite outro valor para trocar o peso deste componente') });
    const vale = () => { const t = inp.value.trim().replace(/\s/g, ''), n = Number(/,\d*$/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t); if (!t) { if (meu) informa(l, null); else pinta(); return; } if (!(n >= 0) || !Number.isFinite(n)) { pinta(); return; } if (Math.abs(n * f - soma) > Math.max(1e-9, soma * 1e-6)) informa(l, n * f); };
    inp.dataset.v = inp.value; inp.onchange = () => { if (inp.value !== inp.dataset.v) vale(); }; inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') inp.blur(); if (e.key === 'Escape') { inp.value = inp.dataset.v; inp.blur(); } };
    return [el('span', { className: 'kg' }, inp, imp ? 'lb' : 'kg', !imp && soma >= 1e4 ? el('small', { textContent: nf(soma / 1000, 2) + ' t' }) : null), meu ? el('small', { className: 'org' }, l.some(x => x.meu && !x.arq) ? T('Peso informado por você. ') : T('Peso gravado no arquivo por este programa. '), lk(T('Voltar ao calculado ({0})', kgT(calc)), () => (l.some(x => x.arq) ? deixa(l) : informa(l.filter(x => x.meu), null)))) : l.length > 1 ? el('small', { className: 'org', textContent: T('É uma máquina ou um conjunto? Digite o peso real e ele vale para o grupo.') }) : null];
  }
  function pinta() {
    const C = [el('h3', { textContent: T('Peso e baricentro') })], add = (...x) => C.push(...x.filter(Boolean)), bib = () => lk(T('Materiais…'), () => biblioteca());
    caixa.hidden = !v.models.size || [...v.models.values()].every(m => m.plan); if (caixa.contains(document.activeElement) && document.activeElement.matches('input[type=text]') && ocupado) return;
    if (ocupado) add(el('p', { className: 'note anda', textContent: ocupado }), el('div', { className: 'btns' }, el('button', { className: 'line', textContent: T('Parar'), onclick: () => { vez++; ocupado = ''; tudo = false; pinta(); } })));
    else if (res?.erro) add(el('p', { className: 'err', textContent: T('Não foi possível calcular: {0}', res.erro) }));
    else if (!res) { const n = [...v.selection.values()].reduce((a, s) => a + s.size, 0); add(el('p', { className: 'note', textContent: n ? (n > LIMITE ? T('{0} componentes selecionados. O cálculo pode levar alguns minutos.', N(n)) : [...v.selection].every(([k, q]) => [...q].every(e => v.models.get(k)?.supr.has(e))) ? T('Componente suprimido: não entra no peso.') : T('A seleção não tem componentes sólidos para calcular.')) : T('Selecione um ou mais componentes para ver o peso e o baricentro.') }), el('div', { className: 'btns' }, n > LIMITE ? el('button', { className: 'primary', textContent: T('Calcular a seleção'), onclick: calcula }) : null, n ? null : el('button', { className: 'line', textContent: T('Calcular tudo o que está visível'), onclick: () => { tudo = true; calcula(); } }), el('button', { className: 'line', textContent: T('Materiais…'), onclick: () => biblioteca() })));
      // Sem seleção: os pesos que a pessoa informou, para achar e conferir
      if (!n) { const gs = new Set(), soltas = []; for (const d of docs.values()) for (const [id, kg] of d.pesoM || []) { const g = d.pesoG?.get(id), m = v.models.get(d.id); if (g) gs.add(g); else if (m?.items.has(id) && !m.deleted.has(id)) soltas.push({ d, m, id, kg }); }
        const L = [...gs].map(g => [nomesG.get(g) || T('Grupo'), doGrupo(g)]).filter(x => x[1].length).concat(soltas.slice(0, 200).map(x => [nameOf(x.d, x.id), [x]])); if (L.length) add(el('h3', { textContent: T('Pesos informados por você') }), el('table', { className: 'gr inf' }, ...L.map(([t, l]) => el('tr', {}, el('td', {}, lk(t || '–', () => { seleciona(l); v.fit(); })), el('td', { textContent: l.length > 1 ? N(l.length) : '' }), el('td', { textContent: kgT(l.reduce((a, x) => a + x.kg, 0)).replace(/ \(.*\)$/, '') }))))); } }
    else {
      const n = res.linhas.length, c = res.cg && mostrado(res.cg), g0 = res.grupos[0], um = res.grupos.length === 1, D = [];
      if (n > 1) add(el('p', { className: 'note', textContent: T(tudo ? '{0} componentes visíveis' : '{0} componentes selecionados', N(n)) }));
      D.push(linhaT(n > 1 ? T('Peso total') : T('Peso'), ...campoPeso(res.linhas)));
      const gk = new Set(res.linhas.map(x => x.d.pesoG?.get(x.id)).filter(Boolean)); if (gk.size === 1) {
        const k = [...gk][0], todas = doGrupo(k), fora = todas.length > res.linhas.filter(x => x.d.pesoG?.get(x.id) === k).length;
        D.push(linhaT(T('Grupo'), el('input', { type: 'text', className: 'ng', value: nomesG.get(k) || '', ariaLabel: T('Nome do grupo'), title: T('Clique para dar um nome ao grupo'), onchange: e => { const t = e.target.value.trim().slice(0, 80); if (t) { nomesG.set(k, t); mark(); } else e.target.value = nomesG.get(k) || ''; }, onkeydown: e => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); } }), fora ? lk(T('Selecionar o grupo inteiro: {0} componentes, {1}', N(todas.length), kgT(todas.reduce((a, x) => a + x.kg, 0))), () => seleciona(todas)) : null));
      }
      if (um) D.push(linhaT(T('Material'), escolha(g0.k, k => atribui(g0.l, k), g0.de === 'camadas' ? T('Camadas') : g0.k ? '' : [...g0.nomes][0]), origem(g0), /falta|estranho/.test(g0.de) ? el('small', { className: 'org', textContent: T('Considerei aço carbono. Se for outro, troque acima.') }) : null, res.linhas.some(x => x.de === 'pessoa') ? lk(T('Voltar ao do arquivo'), () => atribui(res.linhas.filter(x => x.de === 'pessoa'), null)) : null));
      const ds = new Set(res.linhas.map(x => Math.round(x.dens * 10) / 10)); if (ds.size === 1 && !res.meus.length) D.push(linhaT(T('Densidade'), `${N([...ds][0])} kg/m³`, res.linhas.every(x => x.densArq) ? el('small', { className: 'org', textContent: T('do arquivo original') }) : null));
      if (n === 1) { const x = res.linhas[0], tb = ctx.tubo?.(x.d, x.id); if (tb) D.push(linhaT(T('Tubo'), tb.t ? T('Vazado. {0}', tb.texto) : tb.de === 'pessoa' ? T('Maciço') : T('Maciço: o arquivo não informa a espessura'), el('small', { className: 'org', textContent: { diametros: T('Dos diâmetros externo e interno do arquivo'), parede: T('Da espessura informada no arquivo'), schedule: T('Do schedule informado no arquivo'), nome: T('Do nome da peça no arquivo'), pessoa: T('Escolhida por você'), vizinho: T('Do tubo ligado a esta conexão'), linha: T('Do código da linha: {0}', tb.lido) }[tb.de] || '' }), tb.cl ? el('small', { className: 'org', textContent: T('Classe {0} no código da linha', tb.cl) }) : null, lk(T('Trocar a espessura'), () => ctx.tuboEdita()), el('br'), lk(T('Espessuras por classe…'), () => ctx.tuboClasses()))); }
      D.push(linhaT(T('Volume'), res.vol > 0 ? volT(res.vol) : '–')); if (c) ordem().forEach((i, j) => D.push(linhaT(T('Baricentro') + ' ' + letra(i), fmtM(c[j])))); add(el('table', { className: 'pz' }, ...D));
      if (!um) {
        const ruins = res.falta.length + res.estranho.length; if (ruins) add(el('p', { className: 'org ruim', role: 'alert' }, '⚠ ' + (ruins === 1 ? T('Um componente sem material conhecido no arquivo. Considerei aço carbono; troque na lista se for outro.') : T('{0} componentes sem material conhecido no arquivo. Considerei aço carbono; troque na lista se for outro.', N(ruins))) + ' ', lk(T('Selecionar estes'), () => seleciona([...res.falta, ...res.estranho]))));
        add(el('table', { className: 'gr' }, ...res.grupos.slice(0, 40).map(g => el('tr', { className: /falta|estranho/.test(g.de) ? 'ruim' : '' }, el('td', {}, escolha(g.k, k => atribui(g.l, k), g.de === 'camadas' ? T('Camadas') : g.k ? '' : [...g.nomes][0]), origem(g)), el('td', {}, lk(N(g.l.length), () => seleciona(g.l))), el('td', { textContent: kgT(g.kg).replace(/ \(.*\)$/, '') })))));
        const meus = res.linhas.filter(x => x.de === 'pessoa'); if (meus.length) add(lk(T('Voltar ao do arquivo'), () => atribui(meus, null)));
      }
      // Cada parcela da soma, com o x para tirar; poucas peças cabem na tela
      if (n > 1 && n <= 40 && !tudo) add(el('details', { className: 'parc', open: parcelas, ontoggle: e => { parcelas = e.target.open; } }, el('summary', { textContent: T('Peças somadas ({0})', N(n)) }), el('table', { className: 'gr inf' }, ...res.linhas.map(x => el('tr', {}, el('td', { textContent: nameOf(x.d, x.id) || '–', title: nameOf(x.d, x.id) || '' }), el('td', { textContent: x.aberta ? '–' : kgT(x.kg).replace(/ \(.*\)$/, '') }), el('td', {}, el('button', { type: 'button', className: 'tira', textContent: '×', title: T('Tirar da soma'), ariaLabel: T('Tirar da soma') + ': ' + (nameOf(x.d, x.id) || ''), onclick: () => v.select(x.m.id, [x.id], true) })))))));
      if (n < 3 && !tudo) add(el('p', { className: 'note', textContent: T('Ctrl + clique, na tela ou na árvore, soma mais peças. De novo na mesma peça, tira.') }));
      if (res.abertas.length) { const pode = res.abertas.filter(x => x.solta).length; add(el('p', { className: 'av' }, n === 1 ? T('Este componente não forma um sólido fechado, por isso não tem peso calculado.') : T('{0} componentes não formam um sólido fechado e ficaram fora do peso.', N(res.abertas.length)), ' ', n > res.abertas.length ? lk(T('Selecionar estes'), () => seleciona(res.abertas)) : null, ' ', pode ? lk(T('Considerar como maciço (aproximado)'), () => { macicas = true; calcula(); }) : null)); }
      const ap = res.linhas.filter(x => x.aprox && !x.aberta).length; if (ap) add(el('p', { className: 'av' }, n === 1 ? T('Peso aproximado: há camadas sem espessura ou falhas na malha.') : T('{0} componentes têm peso aproximado, por causa de camadas sem espessura ou falhas na malha.', N(ap)), ' ', macicas ? lk(T('Deixar os abertos de fora'), () => { macicas = false; calcula(); }) : null));
      if (c) add(el('div', { className: 'ops' }, el('label', {}, el('input', { type: 'checkbox', checked: mostraCG, onchange: e => { mostraCG = e.target.checked; marcas(); sync(); } }), T('Baricentro na tela')), n > 1 ? el('label', {}, el('input', { type: 'checkbox', checked: mostraCada, onchange: e => { mostraCada = e.target.checked; marcas(); } }), T('O de cada componente')) : null));
      add(el('div', { className: 'ops' }, c ? lk(T('Criar ponto'), () => { v.emit('mark', 'ponto', res.cg); }) : null, lk('CSV', csv), bib()));
      add(el('p', { className: 'note fim', textContent: T('Calculado pelo volume do modelo. Confira antes de usar em içamento ou transporte.') }));
    }
    caixa.replaceChildren(...C); marcas();
  }
  // Botão da barra: leva ao painel e mostra o baricentro na tela; de novo, tira a marca
  // Peso informado pelo menu: uma peça, ou o total de uma máquina com muitas
  function digita() {
    const n = [...v.selection.values()].reduce((a, s) => a + s.size, 0), imp = unit().imp, i = el('input', { type: 'text', inputMode: 'decimal' }), d = el('dialog', { id: 'dpeso' }, el('h2', { textContent: T('Informar peso') }), el('p', { className: 'note', textContent: n > 1 ? T('Digite o peso real dos {0} componentes juntos. Ele vale para o grupo e é repartido entre eles.', N(n)) : T('Digite o peso real deste componente.') }), n > LIMITE ? el('p', { className: 'note', textContent: T('{0} componentes selecionados. O cálculo pode levar alguns minutos.', N(n)) }) : '',
      el('label', { className: 'fld' }, el('span', { textContent: `${T('Peso')} (${imp ? 'lb' : 'kg'})` }), i), el('div', { className: 'btns end' }, el('button', { type: 'button', className: 'line', textContent: T('Cancelar'), onclick: () => d.close() }), el('button', { type: 'button', className: 'primary', textContent: T('Aplicar'), onclick: async () => {
        const t = i.value.trim().replace(/\s/g, ''), x = Number(/,\d*$/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t); if (!t || !(x >= 0) || !Number.isFinite(x)) { i.focus(); return; } d.close(); tudo = false; mostraCG = true; ctx.vaiAo(); clearTimeout(espera); if (!res?.linhas || ocupado) await calcula();
        if (res?.linhas?.length && !ocupado) informa(res.linhas, x * (imp ? .45359237 : 1)); else if (!ocupado) toast(T('A seleção não tem componentes sólidos para calcular.'));
      } })));
    d.onkeydown = e => { if (e.key === 'Enter' && e.target === i) { e.preventDefault(); d.querySelector('.primary').click(); } }; d.onclose = () => d.remove(); document.body.append(d); d.showModal(); i.focus();
  }
  // ja: pedido direto pelo menu; calcula mesmo uma seleção grande
  function abre(ja) { mostraCG = true; ctx.vaiAo(); if (!res && !ocupado) { if (ja === true && v.selection.size) { tudo = false; clearTimeout(espera); calcula(); } else mudou(true); } else pinta(); sync(); requestAnimationFrame(() => caixa.scrollIntoView({ block: 'nearest' })); }
  function fecha() { mostraCG = mostraCada = false; if (tudo) { vez++; tudo = false; res = null; ocupado = ''; } pinta(); sync(); }
  // A seleção mudou, ou algo na cena: refaz a conta
  function mudou(ja) { vez++; clearTimeout(espera); if (v.selection.size) tudo = false; const n = [...v.selection.values()].reduce((a, s) => a + s.size, 0); if (!tudo && (!n || n > LIMITE)) { res = null; ocupado = ''; pinta(); return; } if (ja !== true) { res = null; ocupado = T('Calculando…'); pinta(); } espera = setTimeout(calcula, ja === true ? 0 : 120); }
  const porMat = d => { if (!d?.mat?.size) return undefined; const o = {}; for (const [id, k] of d.mat) (o[k] ||= []).push(id); return o; };
  const porPeso = d => (d?.pesoM?.size ? [...d.pesoM].map(([id, kg]) => { const g = d.pesoG?.get(id); return [id, +kg.toPrecision(9), ...(g ? [g] : [])]; }) : undefined);
  const restaura = (d, o, p) => { d.pesoM = new Map((Array.isArray(p) ? p : []).filter(x => Array.isArray(x) && Number.isFinite(x[1]) && x[1] >= 0).map(x => [x[0], x[1]])); d.pesoG = new Map((Array.isArray(p) ? p : []).filter(x => Array.isArray(x) && /^\w{1,40}$/.test(x[2])).map(x => [x[0], x[2]])); d.mat = new Map(); for (const [k, l] of Object.entries(o || {})) if (/^\w{1,40}$/.test(k) && Array.isArray(l)) for (const id of l) d.mat.set(id, k); };
  const estado = () => { const u = new Set([...docs.values()].flatMap(d => [...(d.mat?.values() || [])])), l = (cfg.novos || []).filter(m => u.has(m.k)); return l.length ? l : undefined; };
  const traz = l => { for (const m of Array.isArray(l) ? l : []) if (/^\w{1,40}$/.test(m?.k) && typeof m.n === 'string' && m.d > 0 && !(cfg.novos ||= []).some(x => x.k === m.k)) cfg.novos.push({ k: m.k, n: m.n.slice(0, 80), d: +m.d }); };
  const grupos = () => { const u = new Set([...docs.values()].flatMap(d => [...(d.pesoG?.values() || [])])), l = [...nomesG].filter(([k]) => u.has(k)); return l.length ? l : undefined; };
  const trazG = l => { for (const x of Array.isArray(l) ? l : []) if (Array.isArray(x) && /^\w{1,40}$/.test(x[0]) && typeof x[1] === 'string') nomesG.set(x[0], x[1].slice(0, 80)); pinta(); };
  return { atribui, nomeGrupo: (d, id) => nomesG.get(d.pesoG?.get(id)) || '', grava, grupos, trazG, abre, digita, fecha, alterna: () => (mostraCG ? fecha() : abre()), aberto: () => mostraCG, el: caixa, mudou, volta, porMat, porPeso, mede, nomeMat, lib, restaura, estado, traz, pinta, get res() { return res; } };
}
