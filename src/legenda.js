// Folhas desenhadas no modelo, mesmo explodidas e sem atributos: acha a moldura, lê a legenda e decide papel e escala.
// Tudo por regras e no próprio computador; nada do desenho sai daqui.
import { TAMANHOS, caixa } from './plotar-pdf.js';
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').toLowerCase().replace(/[\s_]+/g, ' ').trim();
const NUM = '(?: ?(?:n|no|nr|num|numero|number|id|code)?[.º°o]?)', PRE = '(?:(?:n|no|nr|num|numero|codice|codigo)[.º°o]? ?(?:d[aeio]l?|of|der)? ?)?';
const ROT = {
  escala: 'scale|escala|scala|massstab|masstab|echelle|esc', formato: 'size|format|formato|paper|paper size|sheet size|formato foglio|tamanho|papel|dim[.] foglio', rev: 'rev|revision|revisao|revisione|indice|index|indice di revisione', folha: 'sheet|sht|folha|fl|foglio|tavola|tav|hoja|lamina|blatt|feuille|page|pagina',
  desenho: 'dwg|drawing|drg|disegno|desenho|dibujo|plano|zeichnung|zeichnungs|dessin|plan|part|document|doc|codice|codigo|art|articolo', projeto: 'project|proj|projeto|progetto|proyecto|projekt|projet|commessa|job|contract|contrato|obra|ordine|order|ordem', titulo: 'title|titulo|titolo|titre|titel|description|descrizione|descricao|descripcion|denominazione|designation|benennung|oggetto|assunto',
  cliente: 'client|cliente|customer|kunde|committente', material: 'material|materiale|materia prima|werkstoff|matiere', peso: 'weight|peso|gewicht|poids|mass|massa', data: 'date|data|datum|fecha', autor: 'drawn|drawn by|disegnato|disegnato da|desenhado|desenhado por|dibujado|gezeichnet|dessine|drafter', marca: 'mark|marca|assembly|assembly mark|part mark|posizione|posicao',
};
const RS = Object.entries(ROT).map(([k, t]) => [k, new RegExp(`^${PRE}(?:${t})${NUM} ?[:=.]*$`), new RegExp(`^(${PRE}(?:${t})${NUM}) ?[:=.] ?(.+)$|^(${PRE}(?:${t})[.]?) (.+)$`)]);
const ESC = /(?:^|[^\d:/.,])(\d+(?:[.,]\d+)?) ?[:/] ?(\d+(?:[.,]\d+)?)(?![\d:/])/, FMT = /^(?:din |iso |uni )?(a[0-5])(?: ?[x×] ?(\d))?$/;
const VALE = { escala: v => ESC.test(v) || /^(nts|n t s|varias|varie|indicada|as shown|as noted)$/.test(norm(v)), formato: v => FMT.test(norm(v)) || /^(ansi|arch)? ?[a-e]1?$/i.test(v), rev: v => /^[A-Za-z0-9.\-]{1,5}$/.test(v) && !/^[.\-]+$/.test(v), folha: v => /\d/.test(v) && v.length <= 24, desenho: v => /\d/.test(v) && v.length >= 3 && v.length <= 60, projeto: v => v.length >= 2 && v.length <= 80, titulo: v => /[a-z]{3}/i.test(v), cliente: v => /[a-z]{2}/i.test(v), material: v => v.length >= 2, peso: v => /\d/.test(v) && v.length < 20, data: v => /\d/.test(v) && v.length < 24, autor: v => /^[^\d]{1,40}$/.test(v), marca: v => v.length <= 24 && /[a-z0-9]/i.test(v) };
export function escalaDe(t) { const m = ESC.exec(String(t || '')); if (!m) return null; const a = Number(m[1].replace(',', '.')), b = Number(m[2].replace(',', '.')); if (!(a > 0 && b > 0) || (a !== 1 && b !== 1) || b / a > 20000 || a / b > 100) return null; return b / a; }
const lim = t => String(t || '').replace(/\\P/g, ' ').replace(/\\[A-Za-z][^;\\]*;/g, '').replace(/[{}]/g, '').replace(/%%[uUoOkK]/g, '').replace(/%%[cC]/g, 'Ø').replace(/%%[dD]/g, '°').replace(/\b([nN][rR]?)~0/g, '$1°').replace(/\s+/g, ' ').trim();

/** Segmentos horizontais e verticais, já emendados: explodir costuma cortar a moldura em pedaços */
export function eixos(f, D) {
  const { pts, rows } = f, q = D * 2e-6, tol = D * 1e-5, H = new Map(), V = new Map(), min = D / 4000; let n = 0;
  const poe = (M, c, a, b) => { if (b - a < min || ++n > 6e5) return; const k = Math.round(c / tol); let l = M.get(k); if (!l) M.set(k, (l = [])); l.push([a, b, c]); };
  for (let i = 0; i < rows.length; i += 6) { if (rows[i] !== 0) continue; const a = rows[i + 3], m = rows[i + 4], u = rows[i + 5] ? m : m - 1; for (let j = 0; j < u; j++) { const p = (a + j) * 2, r = (a + (j + 1) % m) * 2, x0 = pts[p], y0 = pts[p + 1], x1 = pts[r], y1 = pts[r + 1]; if (Math.abs(y0 - y1) <= q * 2) poe(H, y0, Math.min(x0, x1), Math.max(x0, x1)); else if (Math.abs(x0 - x1) <= q * 2) poe(V, x0, Math.min(y0, y1), Math.max(y0, y1)); } }
  const emenda = M => { const o = new Map(); for (const [k, l] of M) { l.sort((a, b) => a[0] - b[0]); const s = []; for (const x of l) { const u = s.at(-1); if (u && x[0] <= u[1] + tol * 4) u[1] = Math.max(u[1], x[1]); else s.push(x.slice()); } o.set(k, s); } return o; };
  const h = emenda(H), v = emenda(V), folga = tol * 4;
  const acha = (l, a, b) => { if (!l) return false; let lo = 0, hi = l.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; l[m][0] <= a + folga ? (lo = m) : (hi = m - 1); } return l[lo][0] <= a + folga && l[lo][1] >= b - folga; };
  return { h, v, tol, cobre: (M, c, a, b) => { const k = Math.round(c / tol); return acha(M.get(k), a, b) || acha(M.get(k - 1), a, b) || acha(M.get(k + 1), a, b); } };
}
// Retângulos fechados por quatro linhas, mesmo que elas passem do canto ou sirvam a duas folhas vizinhas
function retangulos(E, D) {
  const out = new Map(), g = D * 2e-5, min = D / 400, lados = (M, O, deita) => { const G = new Map(); for (const l of M.values()) for (const s of l) if (s[1] - s[0] > min) { const k = Math.round(s[0] / g) + ',' + Math.round(s[1] / g); const a = G.get(k); a ? a.push(s) : G.set(k, [s]); } for (const l of G.values()) { if (l.length < 2) continue; l.sort((a, b) => a[2] - b[2]); const [a, b] = l[0]; for (let i = 0; i < l.length; i++) for (let j = i + 1, n = 0; j < l.length && n < 60; j++, n++) { const c = l[i][2], d = l[j][2]; if (d - c < min || !E.cobre(O, a, c, d) || !E.cobre(O, b, c, d)) continue; const r = deita ? [a, c, b, d] : [c, a, d, b]; out.set(r.map(x => Math.round(x / g)).join(), r); } } };
  lados(E.v, E.h, false); lados(E.h, E.v, true); return [...out.values()].sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]));
}
const dentro = (a, b, e = 0) => a[0] >= b[0] - e && a[1] >= b[1] - e && a[2] <= b[2] + e && a[3] <= b[3] + e;

// "Projeto / Job N°": o que vem depois da barra é outro rótulo, não o valor
const soRotulo = v => { const n = norm(v).replace(/^[\s\/|\-–.:]+/, ''); return !n || n.split(/ ?[\/|] ?/).every(p => !p || RS.some(([, so]) => so.test(p))); };
/** Pares rótulo e valor da legenda. T: [{ t, b: [x0,y0,x1,y1], h }] já dentro da folha */
export function lerLegenda(T, rect, E) {
  const W = rect[2] - rect[0], Hh = rect[3] - rect[1], achou = {}, ehRot = new Map(), rot = [];
  for (const x of T) { const n = norm(x.t); if (n.length > 90) continue; const dp = /^([^:=]*[\/|][^:=]*)[:=]\s*(\S.*)$/.exec(x.t); if (dp && soRotulo(dp[1])) { const k = RS.find(([, so]) => so.test(norm(dp[1]).split(/ ?[\/|] ?/)[0]))?.[0]; if (k && VALE[k](dp[2])) { rot.push([k, x, dp[2]]); ehRot.set(x, k); continue; } } for (const [k, so, com] of RS) { if (so.test(n) || (/[\/|]/.test(n) && so.test(n.split(/ ?[\/|] ?/)[0]) && soRotulo(n))) { rot.push([k, x, null]); ehRot.set(x, k); break; } const m = com.exec(n); if (m) { const r = (m[1] || m[3]).length, v = x.t.slice(r).replace(/^[\s:=.]+/, '').trim(); if (v && soRotulo(v) && /[a-z]{3}/i.test(v)) { rot.push([k, x, null]); ehRot.set(x, k); break; } if (v && VALE[k](v) && (m[1] || /^(escala|formato|rev|folha)$/.test(k))) { rot.push([k, x, v]); ehRot.set(x, k); break; } } } }
  const pedeNum = x => /(?:^| )(?:n|no|nr|num)[.°º]?$|(?:n|no|nr)[.°º]$/.test(norm(x.t)); const corta = (x0, y0, x1, y1) => { if (!E) return 0; let n = 0; const t = E.tol; if (Math.abs(x1 - x0) > t) for (const [k, l] of E.v) { const c = k * t; if (c > Math.min(x0, x1) + t && c < Math.max(x0, x1) - t) { const y = y0 + (y1 - y0) * (c - x0) / (x1 - x0); if (l.some(s => s[0] <= y && s[1] >= y)) n++; } } if (Math.abs(y1 - y0) > t) for (const [k, l] of E.h) { const c = k * t; if (c > Math.min(y0, y1) + t && c < Math.max(y0, y1) - t) { const x = x0 + (x1 - x0) * (c - y0) / (y1 - y0); if (l.some(s => s[0] <= x && s[1] >= x)) n++; } } return n; };
  // Códigos escritos um caractere por quadrinho viram um texto só: 0 | 1 → 01
  const soltos = T.filter(x => /^[A-Za-z0-9-]$/.test(x.t)).sort((a, b) => a.b[1] - b.b[1] || a.b[0] - b.b[0]), usados = new Set(), juntos = []; if (soltos.length > 1 && soltos.length < 400) for (const x of soltos) {
    if (usados.has(x)) continue; const fila = soltos.filter(y => !usados.has(y) && Math.abs(y.h - x.h) < x.h * .12 && Math.abs(y.b[1] - x.b[1]) < x.h * .25 && y.b[0] >= x.b[0]).sort((a, b) => a.b[0] - b.b[0]), g = [x]; for (const y of fila) { const u = g.at(-1); if (y === u || y.b[0] - u.b[2] < 0) continue; const m = u.b[3] - (u.b[3] - u.b[1]) * .08; if (y.b[0] - u.b[2] > x.h * 1.8 || corta((u.b[0] + u.b[2]) / 2, m, (y.b[0] + y.b[2]) / 2, m)) break; g.push(y); }
    if (g.length > 1) { g.forEach(y => usados.add(y)); juntos.push({ t: g.map(y => y.t).join(''), h: x.h, b: [g[0].b[0], g[0].b[1], g.at(-1).b[2], Math.max(...g.map(y => y.b[3]))] }); }
  } if (juntos.length) T = T.filter(x => !usados.has(x)).concat(juntos);
  for (const [k, x, v] of rot) {
    const [x0, y0, x1, y1] = x.b, h = x.h, ym = (y0 + y1) / 2, longe = ((rect[2] - x1) / W) * 3 + ((y0 - rect[1]) / Hh) * 5; let best = v ? { v, c: 0, t: x } : null;
    if (!best) for (const y of T) {
      if (y === x || ehRot.has(y) || y.h > h * 6 || y.h < h * .4) continue; const [a, b, c, d] = y.b, m = (b + d) / 2; let custo = null; const val = y.t.trim(); if (!VALE[k](val) || (/^[\/|]/.test(val) && soRotulo(val))) continue;
      if (Math.abs(m - ym) < Math.max(h, y.h) * .8 && a >= x1 - h * .5 && a - x1 < h * 16) custo = (a - x1) / h * .45; else if (d <= ym && y0 - d < h * 5 && a < x1 + h * 12 && c > x0 - h * 2) custo = Math.max(0, (y0 - d) / h) + Math.abs(a - x0) / h * .18; else if (b >= ym && b - y1 < h * 2.5 && a < x1 + h * 3 && c > x0 - h) custo = 4 + (b - y1) / h; if (custo === null) continue; if (k === 'projeto' && pedeNum(x) && !/\d/.test(val)) custo += 5; if (best && custo > best.c) continue;
      const px = Math.max(x0, Math.min(x1, a)), nx = a > x1 ? a : px; custo += corta(a > x1 ? x1 : px, ym, nx, m) * 2.2; if (!best || custo < best.c) best = { v: val, c: custo, t: y };
    }
    if (!best || best.c > 11) continue; const total = best.c + longe; let val = best.v; if (k === 'folha') { const m = /^([A-Za-z0-9.\-]*\d[A-Za-z0-9.\-]*)\s*(?:\/|of|di|de|von|sur)\s*\d+/i.exec(val); if (m) val = m[1]; } if (!achou[k] || total < achou[k].c) achou[k] = { v: val.slice(0, 160), c: total, r: lim(x.t.slice(0, v ? x.t.length - v.length : undefined)).replace(/[\s:=.]+$/, ''), b: best.t.b };
  }
  // Dois números de desenho, dois títulos: são várias folhas juntas, não uma
  const vezes = ['desenho', 'projeto', 'titulo', 'escala'].map(k => new Set(rot.filter(x => x[0] === k).map(x => Math.round(x[1].b[0] / W * 25) + ',' + Math.round(x[1].b[1] / Hh * 25))).size).filter(Boolean); Object.defineProperty(achou, 'varias', { value: vezes.length > 1 && vezes.every(n => n > 1) });
  return achou;
}
const COMUM = new Set([1, 2, 5, 10, 20, 25, 50, 100, 200, 500]), ESCALAS = [1, 2, 2.5, 5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000, 2000, 2500, 5000, .5, .2, .1], BASE = /^A[0-4]$/;
// Só a margem desenhada, sem a linha de corte: [esquerda, baixo, direita, cima]
const MARG = [[10, 10, 10, 10], [20, 10, 10, 10], [25, 10, 10, 10], [25, 7, 7, 7], [5, 5, 5, 5], [7, 7, 7, 7], [20, 5, 5, 5], [25, 5, 5, 5]];
/** Papéis possíveis de uma moldura, do mais provável ao menos. mm: milímetros por unidade do desenho */
export function papeis(rect, T, mm, leg, dentroDela, cad = {}, tams = TAMANHOS) {
  const w = (rect[2] - rect[0]) * mm, h = (rect[3] - rect[1]) * mm, out = new Map(); let fora = false; const W = rect[2] - rect[0], Hh = rect[3] - rect[1];
  const hs = T.filter(x => /[A-Za-z0-9]{2}/.test(x.t)).map(x => x.h * mm).filter(x => x > 0).sort((a, b) => a - b), p = hs.length >= 3 ? hs[Math.floor(hs.length * .2)] : 0, eLeg = escalaDe(leg.escala?.v), fLeg = FMT.exec(norm(leg.formato?.v)); const naLeg = b => b[0] > rect[0] + W * .4 && b[3] < rect[1] + Hh * .45;
  const soltas = new Map(); let fSolto = null; for (const x of T) { const e = escalaDe(x.t), z = naLeg(x.b); if (e && x.t.length < 40) soltas.set(e, Math.max(soltas.get(e) || 0, z ? 2 : .7)); const m = z && FMT.exec(norm(x.t)); if (m) fSolto = m; } const fmt = fLeg || fSolto, nomeF = fmt && fmt[1].toUpperCase() + (fmt[2] ? ` x ${fmt[2]}` : '');
  const dims = new Map(); for (const [x, y, k] of cad.cotas || []) if (x > rect[0] && x < rect[2] && y > rect[1] && y < rect[3]) dims.set(k, (dims.get(k) || 0) + 1); const cota = [...dims].sort((a, b) => b[1] - a[1])[0]?.[0] || 0, bate = (a, b) => a > 0 && a !== 1 && Math.abs(a / b - 1) < .01;
  const nota = (nome, e, extra) => {
    let s = extra + (COMUM.has(e) ? 0 : -1.5) + (BASE.test(nome) ? 0 : /^A/.test(nome) ? -.8 : -1.2) + (e < 1 ? -1 : 0);
    if (eLeg) s += Math.abs(eLeg / e - 1) < .01 ? 5 : e === 1 ? 1 : 0; else if (soltas.size) s += Math.max(0, ...[...soltas].map(([k, x]) => (Math.abs(k / e - 1) < .01 ? x : 0))); if (nomeF) s += nomeF === nome ? (fLeg ? 5 : 3) : -3;
    // Só ajudam em arquivos de CAD 2D; nas exportações de CAD 3D valem 1 e não contam
    if (bate(cota, e)) s += 3; if (bate(cad.dim, e)) s += 1.2; if (bate(cad.lt, e) || bate(cad.lt * 2, e)) s += .8;
    if (p) { const t = p / e; s += Math.max(-5, 2.5 - 2 * Math.abs(Math.log2(t / 2.5))) - (t < 1.4 ? 1.5 : 0); }
    if (dentroDela) { const m = dentroDela.map(x => x * mm / e), o = Math.min(m[1], m[2], m[3]), perto = (a, b) => Math.abs(a - b) < Math.max(.6, b * .07); if (perto(o, 10)) s += 1.2; else if (perto(o, 5) || perto(o, 7)) s += .5; else if (o < 3.5 || o > 26) s -= 1; if (perto(m[0], 20) || perto(m[0], 25)) s += .8; } return s;
  };
  const poe = (nome, e, P, s, r) => { const k = nome + '|' + e, u = out.get(k); if (!u || u.s < s) out.set(k, { nome, e, papel: P.map(x => Math.round(x * 10) / 10), s, rect: r }); };
  for (const [nome, [a, b]] of Object.entries(tams)) for (const P of [[a, b], [b, a]]) for (const e of ESCALAS) {
    const x = w / e, y = h / e, d = Math.max(Math.abs(x - P[0]) / P[0], Math.abs(y - P[1]) / P[1]); if (Math.abs(x - P[0]) <= Math.max(1.2, P[0] * .008) && Math.abs(y - P[1]) <= Math.max(1.2, P[1] * .008)) { poe(nome, e, P, nota(nome, e, -d * 60), rect); continue; }
    if (!BASE.test(nome) || T.length < 4 || dentroDela) continue; for (const m of MARG) { const ex = Math.abs(x + m[0] + m[2] - P[0]), ey = Math.abs(y + m[1] + m[3] - P[1]); if (ex > 1 || ey > 1) continue; const u = e / mm; poe(nome, e, P, nota(nome, e, -1.6 - ex * .3 - ey * .3), [rect[0] - m[0] * u, rect[1] - m[1] * u, rect[2] + m[2] * u, rect[3] + m[3] * u]); }
  }
  const r = Math.max(w, h) / Math.min(w, h);
  // Proporção de folha A numa escala fora do comum: o formato sai da altura dos textos
  if (!out.size && Math.abs(r / Math.SQRT2 - 1) < .02) for (const n of ['A4', 'A3', 'A2', 'A1', 'A0']) { const [a, b] = TAMANHOS[n], e = Math.max(w, h) / a; fora = true, poe(n, Math.round(e * 100) / 100, w >= h ? [a, b] : [b, a], nota(n, e, -2), rect); }
  // Papel de rolo, fora de qualquer padrão, mas com a escala escrita na legenda
  if (!out.size && eLeg && T.length >= 8) { const P = [w / eLeg, h / eLeg]; if (Math.min(...P) > 180 && Math.min(...P) < 1250 && Math.max(...P) < 6000) poe('', eLeg, P, 2.5, rect); }
  const l = [...out.values()].sort((a, b) => b.s - a.s); if (l[0] && cota && !bate(cota, l[0].e) && l.some(x => bate(cota, x.e)) || (fora && l[0])) l[0].briga = true; return l;
}
/** Molduras de um desenho no modelo, na ordem de leitura, cada uma com papel, escala, legenda e as outras opções */
/** Só as folhas ISO A, com as alongadas, ou todas as normas */
export const normas = todas => (todas ? TAMANHOS : Object.fromEntries(Object.entries(TAMANHOS).filter(([k]) => /^A[0-4]( x \d)?$/.test(k))));
export function folhasNoModelo(f, mm0, cad, todas) {
  const tams = normas(todas);
  const B = caixa(f.pts, f.rows, f.styles); if (!B) return []; const D = Math.max(B[2] - B[0], B[3] - B[1]), E = eixos(f, D), R = retangulos(E, D).slice(0, 3000), C = [];
  for (let i = 0; i < f.rows.length; i += 6) { const a = f.rows[i + 3] * 2, n = f.rows[i + 4], c = [1 / 0, 1 / 0, -1 / 0, -1 / 0]; for (let k = a; k < a + n * 2; k += 2) { if (f.pts[k] < c[0]) c[0] = f.pts[k]; if (f.pts[k] > c[2]) c[2] = f.pts[k]; if (f.pts[k + 1] < c[1]) c[1] = f.pts[k + 1]; if (f.pts[k + 1] > c[3]) c[3] = f.pts[k + 1]; } C.push((c[0] + c[2]) / 2, (c[1] + c[3]) / 2, Math.max(c[2] - c[0], c[3] - c[1])); }
  const T = f.texts.map(([, t, b, h]) => ({ t: lim(t), b, h: h > 0 ? h : lim(t).length < 3 ? Math.abs(b[3] - b[1]) : Math.min(b[2] - b[0], b[3] - b[1]) })).filter(x => x.t && Number.isFinite(x.b[0])), eps = D * 2e-5;
  // Conta rápida, antes de olhar o conteúdo: esse tamanho pode ser uma folha?
  const cabe = (w, h) => { const L = Math.max(w, h), l = Math.min(w, h); if (Math.abs(L / l / Math.SQRT2 - 1) < .02) return true; for (const [n, [a, b]] of Object.entries(tams)) for (const e of ESCALAS) { const x = L / e, y = l / e; if (Math.abs(x - a) <= Math.max(1.2, a * .008) && Math.abs(y - b) <= Math.max(1.2, b * .008)) return true; if (BASE.test(n) && x > a - 46 && x < a - 9 && y > b - 46 && y < b - 9) return true; } return false; };
  const cruzam = (a, b) => { const x = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), y = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); return x > eps && y > eps && x * y > .05 * Math.min((a[2] - a[0]) * (a[3] - a[1]), (b[2] - b[0]) * (b[3] - b[1])); };
  const vale = [], analisa = (r, mm) => { const L = T.filter(x => { const a = (x.b[0] + x.b[2]) / 2, b = (x.b[1] + x.b[3]) / 2; return a > r[0] && a < r[2] && b > r[1] && b < r[3]; }); let n = 0; for (let i = 0; i < C.length && n < 4; i += 3) if (C[i] > r[0] && C[i] < r[2] && C[i + 1] > r[1] && C[i + 1] < r[3]) n++; if (n < 4) return null; const W = r[2] - r[0], Hh = r[3] - r[1]; const q = R.find(x => x !== r && dentro(x, r, -eps) && x[2] - x[0] > W * .86 && x[3] - x[1] > Hh * .8), leg = lerLegenda(L, r, L.length ? E : null), ops = papeis(r, L, mm, leg, q ? [q[0] - r[0], q[1] - r[1], r[2] - q[2], r[3] - q[3]] : null, cad, tams); return ops.length ? { rect: r, L, leg, ops } : null; };
  for (const mm of [...new Set([mm0, 1])]) {
    let olhei = 0; for (const [i, r] of R.entries()) { if (olhei > 600) break; if (i > 40 && !cabe((r[2] - r[0]) * mm, (r[3] - r[1]) * mm)) continue; if (vale.some(o => dentro(r, o.rect, eps) || dentro(r, o.ops[0].rect, eps) || cruzam(r, o.rect))) continue; const w = (r[2] - r[0]) * mm, h = (r[3] - r[1]) * mm; if (Math.min(w, h) < 14) continue; olhei++; const o = analisa(r, mm); if (!o || o.leg.varias) continue; const b = o.ops[0], A = Math.abs(Math.max(w, h) / Math.min(w, h) / Math.SQRT2 - 1) < .02; if ((!A && b.s < 1.5) || (A && b.s < -6)) continue; o.mm = mm; vale.push(o); }
    if (vale.length) break;
  }
  // Uma caixa em volta de várias folhas não é folha
  for (const o of vale.slice()) { const d = R.filter(r => r !== o.rect && dentro(r, o.rect, eps) && (r[2] - r[0]) * (r[3] - r[1]) < (o.rect[2] - o.rect[0]) * (o.rect[3] - o.rect[1]) * .95 && (r[2] - r[0]) * (r[3] - r[1]) > (o.rect[2] - o.rect[0]) * (o.rect[3] - o.rect[1]) * .02), sub = [], AO = (o.rect[2] - o.rect[0]) * (o.rect[3] - o.rect[1]), AA = x => (x.rect[2] - x.rect[0]) * (x.rect[3] - x.rect[1]); for (const r of d.slice(0, 200)) { if (sub.some(s => dentro(r, s.rect, eps) || cruzam(r, s.rect))) continue; if (!cabe((r[2] - r[0]) * o.mm, (r[3] - r[1]) * o.mm)) continue; const x = analisa(r, o.mm); if (x && x.ops[0].s > 1.5 && (x.leg.escala || x.leg.folha || x.leg.titulo || x.leg.desenho)) { x.mm = o.mm; sub.push(x); } } const soma = sub.reduce((s, x) => s + AA(x), 0), forte = sub.filter(x => x.ops[0].s > Math.max(4, o.ops[0].s + 1.5)); if (forte.length > 1 && o.ops[0].s <= 6 && soma <= AO * .8) sub.splice(0, sub.length, ...forte); else if (soma < AO * .8) continue; if (sub.length > 1) vale.splice(vale.indexOf(o), 1, ...sub); }
  const big = Math.max(0, ...vale.map(o => o.rect[2] - o.rect[0])), out = vale.filter(o => o.rect[2] - o.rect[0] >= big / 40 || Object.keys(o.leg).length > 1).map(o => { const [a, b] = o.ops; return { rect: a.rect, sug: [a.nome, a.e, a.papel], certo: !a.briga && (!b || a.s - b.s >= 1.5 && (o.L.length >= 3 || !!o.leg.escala || !!o.leg.formato)), ops: o.ops.filter(x => x.s > a.s - 9).slice(0, 8).map(x => [x.nome, x.e, x.papel, x.rect]), leg: Object.fromEntries(Object.entries(o.leg).map(([k, x]) => [k, [x.v, x.r]])), semTexto: !o.L.length }; });
  // Leitura natural: fileiras de cima para baixo, cada uma da esquerda para a direita, mesmo com folhas de tamanhos diferentes
  out.sort((a, b) => b.rect[3] - a.rect[3]); const fila = []; for (const o of out) { const l = fila.find(g => { const y0 = Math.max(g.y0, o.rect[1]), y1 = Math.min(g.y1, o.rect[3]); return y1 - y0 > Math.min(g.y1 - g.y0, o.rect[3] - o.rect[1]) * .5; }); if (l) l.l.push(o); else fila.push({ y0: o.rect[1], y1: o.rect[3], l: [o] }); }
  return fila.flatMap(g => g.l.sort((a, b) => a.rect[0] - b.rect[0]));
}
