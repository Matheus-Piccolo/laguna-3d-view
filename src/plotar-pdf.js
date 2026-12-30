// PDF vetorial das folhas 2D: linhas com espessura real, preenchimentos e textos em contorno
import { zlibSync, strToU8 } from 'fflate';
const PT = 72 / 25.4;
export const PAPEIS = { A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594], A0: [1189, 841] };
// Imagem do desenho pronta para o PDF: cor e, se houver, máscara de transparência
function imagem(f, n) { const [w, h, at] = f.pics[n], N = w * h, rgb = new Uint8Array(N * 3), a = new Uint8Array(N); let solid = true; for (let i = 0; i < N; i++) { const p = at + i * 4; rgb[i * 3] = f.rgba[p]; rgb[i * 3 + 1] = f.rgba[p + 1]; rgb[i * 3 + 2] = f.rgba[p + 2]; a[i] = f.rgba[p + 3]; if (a[i] !== 255) solid = false; } return { w, h, z: zlibSync(rgb, { level: 6 }), m: solid ? null : zlibSync(a, { level: 6 }) }; }
/** Une as caixas de todos os caminhos; pts em pares, NaN separa contornos */
export function caixa(pts, rows, styles) { const b = [1 / 0, 1 / 0, -1 / 0, -1 / 0]; for (let i = 0; i < rows.length; i += 6) { if (styles[rows[i + 1]][6]) continue; for (let k = rows[i + 3] * 2, e = k + rows[i + 4] * 2; k < e; k += 2) { const x = pts[k], y = pts[k + 1]; if (x < b[0]) b[0] = x; if (x > b[2]) b[2] = x; if (y < b[1]) b[1] = y; if (y > b[3]) b[3] = y; } } return b[0] <= b[2] ? b : null; }
/** Penas de fábrica, como monochrome.ctb e grayscale.ctb: [cor de saída ou null, espessura ou null, intensidade] */
export const PENAS = { mono: Array.from({ length: 256 }, () => [[0, 0, 0], null, 1]), cinza: Array.from({ length: 256 }, () => ['cinza', null, 1]), monocinza: Array.from({ length: 256 }, () => ['monocinza', null, 1]) };
/** Índice de cor do CAD a partir do RGB, para achar a pena */
export const indice = pal => { const m = new Map(); for (let i = 255; i > 0; i--) m.set(pal[i * 3] << 16 | pal[i * 3 + 1] << 8 | pal[i * 3 + 2], i); return m; };
/** Cor e espessura de saída de um estilo. st: [r,g,b, é a cor 7, opacidade, mm, fundo]; penas: tabela ou null */
export function tinta(st, penas, idx) {
  const [r, g, b, preto, , mm, fundo] = st; if (fundo) return { c: [1, 1, 1], w: 0 }; let c = preto ? [0, 0, 0] : [r / 255, g / 255, b / 255], w = mm; const p = penas && penas[preto ? 7 : idx?.get(r << 16 | g << 8 | b) || 0];
  if (penas === PENAS.mono) c = [0, 0, 0]; else if (penas === PENAS.monocinza) { const l = Math.max(...c), n = !preto && !idx?.has(r << 16 | g << 8 | b) && l - Math.min(...c) < .04 && l > .15 && l < .9; c = n ? [Math.min(l, .7), Math.min(l, .7), Math.min(l, .7)] : [0, 0, 0]; } else if (penas === PENAS.cinza) { const l = .3 * c[0] + .59 * c[1] + .11 * c[2]; c = [l, l, l]; } else if (p) { if (p[0]) c = p[0].map(x => x / 255); if (p[1] !== null) w = p[1]; if (p[2] < 1) c = c.map(x => 1 - (1 - x) * p[2]); }
  return { c, w };
}
/**
 * Desenha uma folha. f: { pts, rows, styles }; rect: região do desenho [x0,y0,x1,y1]; papel: [w,h] em mm; k: mm por unidade; dx, dy: canto da região no papel, em mm
 * o: { penas, idx, lw: usar espessuras, lwk: multiplicador, transp: usar transparência }. Devolve o texto, os níveis de transparência e as imagens usadas
 */
export function conteudo(f, { rect, papel, k, dx, dy }, o = {}) {
  const { pts, rows, styles } = f, S = k * PT, ox = dx * PT - rect[0] * S, oy = dy * PT - rect[1] * S, out = [], fx = x => (Math.round(x * 100) / 100).toString(), alphas = new Set(), imgs = [], ink = styles.map(x => tinta(x, o.penas, o.idx)); let last = '', open = 0, lastFill = '', lastA = 1;
  const X = i => fx(pts[i] * S + ox), Y = i => fx(pts[i + 1] * S + oy), rgb = c => c.map(x => (Math.round(x * 1000) / 1000).toString()).join(' ');
  const W = papel[0] * PT, H = papel[1] * PT, c0 = [Math.max(0, dx * PT), Math.max(0, dy * PT)], c1 = [Math.min(W, (dx + (rect[2] - rect[0]) * k) * PT), Math.min(H, (dy + (rect[3] - rect[1]) * k) * PT)];
  out.push(o.inv ? `q -1 0 0 -1 ${fx(W)} ${fx(H)} cm` : 'q'); out.push(`q ${fx(c0[0])} ${fx(c0[1])} ${fx(c1[0] - c0[0])} ${fx(c1[1] - c0[1])} re W n 1 J 1 j`);
  const flush = () => { if (open) { out.push('S'); open = 0; } }, alpha = a => { if (a === lastA) return; flush(); lastA = a; alphas.add(a); out.push(`/G${Math.round(a * 100)} gs`); };
  for (let i = 0; i < rows.length; i += 6) {
    const kind = rows[i], st = styles[rows[i + 1]], a = rows[i + 3] * 2, e = a + rows[i + 4] * 2; let x0 = 1 / 0, y0 = 1 / 0, x1 = -1 / 0, y1 = -1 / 0; for (let q = a; q < e; q += 2) { if (pts[q] < x0) x0 = pts[q]; if (pts[q] > x1) x1 = pts[q]; if (pts[q + 1] < y0) y0 = pts[q + 1]; if (pts[q + 1] > y1) y1 = pts[q + 1]; }
    if (!(x1 >= rect[0] && x0 <= rect[2] && y1 >= rect[1] && y0 <= rect[3])) continue; alpha(o.transp === false ? 1 : st[4]); const { c: C, w: mm } = ink[rows[i + 1]], c = rgb(C);
    if (kind === 3) { const g = f.pics[rows[i + 5]]; if (!g) continue; flush(); let s = 'q '; for (let q = a; q + 5 < e; q += 6) s += `${X(q)} ${Y(q)} m ${X(q + 2)} ${Y(q + 2)} l ${X(q + 4)} ${Y(q + 4)} l h `; const [, , , ux, uy, vx, vy, x, y] = g; out.push(`${s}W n ${[ux * S, uy * S, -vx * S, -vy * S, (x + vx) * S + ox, (y + vy) * S + oy].map(z => z.toFixed(4)).join(' ')} cm /I${imgs.length} Do Q`); imgs.push(rows[i + 5]); continue; }
    if (kind === 0) {
      const w = Math.max(.05, o.lw === false ? .1 : (mm || .13) * (o.lwk || 1)) * PT, key = c + '|' + fx(w); if (key !== last) { flush(); out.push(`${c} RG ${fx(w)} w`); last = key; }
      let s = `${X(a)} ${Y(a)} m`, px = X(a), py = Y(a), n = 0; for (let q = a + 2; q < e; q += 2) { const x = X(q), y = Y(q); if (x === px && y === py && !(q === e - 2 && !n)) continue; s += ` ${x} ${y} l`; px = x; py = y; n++; } if (!n) s += ` ${px} ${py} l`; if (rows[i + 5] && n > 1) s += ' h'; out.push(s); if (++open > 400) flush();
    } else {
      flush(); if (c !== lastFill) { out.push(`${c} rg`); lastFill = c; }
      if (kind === 1) { let s = ''; for (let q = a; q + 5 < e; q += 6) s += `${X(q)} ${Y(q)} m ${X(q + 2)} ${Y(q + 2)} l ${X(q + 4)} ${Y(q + 4)} l h `; out.push(s + (st[6] ? 'f' : `f`)); }
      else { let s = '', first = true; for (let q = a; q < e; q += 2) { if (pts[q] !== pts[q]) { s += 'h '; first = true; continue; } s += `${X(q)} ${Y(q)} ${first ? 'm' : 'l'} `; first = false; } out.push(s + 'h f'); }
    }
  }
  flush(); out.push('Q');
  // Carimbo de plotagem: uma linha pequena no canto de baixo do papel
  const car = o.carimbo ? { x: 4 * PT, y: 2.2 * PT, h: 2 * PT, t: o.carimbo } : null; if (o.cru) { out.push('Q'); return { texto: out.join('\n'), carimbo: car, imgs }; } if (car) out.push(`0 g BT /F1 ${fx(car.h)} Tf ${fx(car.x)} ${fx(car.y)} Td (${ansi(car.t)}) Tj ET`); out.push('Q'); return { fonte: !!car, z: zlibSync(strToU8(out.join('\n')), { level: 6 }), alphas: [...alphas], imgs: imgs.map(n => imagem(f, n)) };
}
// Texto do carimbo na codificação das fontes padrão do PDF
const ansi = s => [...String(s)].map(c => { const n = c.codePointAt(0); return n > 255 || n < 32 ? (/[–—]/.test(c) ? '-' : '?') : n > 126 || /[()\\]/.test(c) ? '\\' + n.toString(8).padStart(3, '0') : c; }).join('');
const xml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** A mesma página em SVG, para mandar à impressora em vetor. pngs: imagens usadas, na ordem */
export function emSvg({ texto, carimbo }, papel, pngs) {
  const W = papel[0] * PT, H = papel[1] * PT, out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" style="width:${papel[0]}mm;height:${papel[1]}mm"><g transform="matrix(1 0 0 -1 0 ${H})" stroke-linecap="round" stroke-linejoin="round">`], st = [], pilha = []; let d = [], cs = '#000', cf = '#000', w = 1, op = 1, ab = 0, clip = 0, clipe = false; const rgb = a => `rgb(${a.map(v => Math.round(v * 255)).join()})`;
  for (const l of texto.split('\n')) for (const k of l.split(' ')) switch (k) {
    case '': break; case 'q': pilha.push([ab, cs, cf, w, op]); ab = 0; break; case 'Q': out.push('</g>'.repeat(ab)); [ab, cs, cf, w, op] = pilha.pop(); d = []; break;
    case 'cm': out.push(`<g transform="matrix(${st.join(' ')})">`); ab++; st.length = 0; break; case 're': d.push(`M${st[0]} ${st[1]}h${st[2]}v${st[3]}h${-st[2]}z`); st.length = 0; break; case 'W': clipe = true; break;
    case 'n': if (clipe) { out.push(`<clipPath id="c${++clip}"><path d="${d.join('')}"/></clipPath><g clip-path="url(#c${clip})">`); ab++; clipe = false; } d = []; break;
    case 'm': d.push(`M${st[0]} ${st[1]}`); st.length = 0; break; case 'l': d.push(`L${st[0]} ${st[1]}`); st.length = 0; break; case 'h': d.push('z'); break;
    case 'RG': cs = rgb(st.map(Number)); st.length = 0; break; case 'rg': cf = rgb(st.map(Number)); st.length = 0; break; case 'w': w = st[0]; st.length = 0; break; case 'J': case 'j': st.length = 0; break; case 'gs': op = Number(st.pop().slice(2)) / 100; st.length = 0; break;
    case 'S': out.push(`<path d="${d.join('')}" fill="none" stroke="${cs}" stroke-width="${w}"${op < 1 ? ` stroke-opacity="${op}"` : ''}/>`); d = []; break; case 'f': out.push(`<path d="${d.join('')}" fill="${cf}"${op < 1 ? ` fill-opacity="${op}"` : ''}/>`); d = []; break;
    case 'Do': out.push(`<image width="1" height="1" preserveAspectRatio="none" transform="matrix(1 0 0 -1 0 1)"${op < 1 ? ` opacity="${op}"` : ''} href="${pngs[Number(st.pop().slice(2))]}"/>`); st.length = 0; break; default: st.push(k);
  }
  if (carimbo) { const vira = /^q -1 /.test(texto) ? ` transform="rotate(180 ${W / 2} ${H / 2})"` : ''; out.push(`</g><g${vira}><text x="${carimbo.x}" y="${H - carimbo.y}" font-family="Arial, Helvetica, sans-serif" font-size="${carimbo.h}">${xml(carimbo.t)}</text>`); }
  out.push('</g></svg>'); return out.join('');
}
const hex = s => '<FEFF' + [...String(s)].flatMap(c => { const n = c.codePointAt(0); return n > 65535 ? [55296 + ((n - 65536) >> 10), 56320 + ((n - 65536) & 1023)] : [n]; }).map(n => n.toString(16).toUpperCase().padStart(4, '0')).join('') + '>';
/** Monta o arquivo aos poucos: page() para cada folha e end() no final */
export class Pdf {
  constructor(title) { this.title = title; this.parts = []; this.at = []; this.len = 0; this.pages = []; this.n = 3; this.put('%PDF-1.5\n%\xe2\xe3\xcf\xd3\n'); }
  put(x) { const b = typeof x === 'string' ? Uint8Array.from(x, c => c.charCodeAt(0)) : x; this.parts.push(b); this.len += b.length; }
  obj(n, head, data) { this.at[n] = this.len; this.put(`${n} 0 obj\n${head}\n`); if (data) { this.put('stream\n'); this.put(data); this.put('\nendstream\n'); } this.put('endobj\n'); }
  page(name, papel, c) {
    const p = ++this.n, s = ++this.n, gs = c.alphas.map(a => `/G${Math.round(a * 100)} << /ca ${a} /CA ${a} >>`).join(' '), xo = c.imgs.map((m, i) => { const mask = m.m ? ++this.n : 0, k = ++this.n, dim = `/Type /XObject /Subtype /Image /Width ${m.w} /Height ${m.h} /BitsPerComponent 8 /Filter /FlateDecode`; if (mask) this.obj(mask, `<< ${dim} /ColorSpace /DeviceGray /Length ${m.m.length} >>`, m.m); this.obj(k, `<< ${dim} /ColorSpace /DeviceRGB /Length ${m.z.length}${mask ? ` /SMask ${mask} 0 R` : ''} >>`, m.z); return `/I${i} ${k} 0 R`; }).join(' ');
    this.obj(s, `<< /Length ${c.z.length} /Filter /FlateDecode >>`, c.z); this.obj(p, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${(papel[0] * PT).toFixed(2)} ${(papel[1] * PT).toFixed(2)}] /Resources << ${gs ? `/ExtGState << ${gs} >>` : ''} ${xo ? `/XObject << ${xo} >>` : ''} ${c.fonte ? '/Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >> >>' : ''} >> /Contents ${s} 0 R >>`); this.pages.push({ p, name });
  }
  end() {
    const N = this.pages.length, base = this.n + 1; this.obj(1, `<< /Type /Catalog /Pages 2 0 R /Outlines ${base} 0 R${N > 1 ? ' /PageMode /UseOutlines' : ''} >>`); this.obj(2, `<< /Type /Pages /Count ${N} /Kids [${this.pages.map(x => x.p + ' 0 R').join(' ')}] >>`); this.obj(3, `<< /Title ${hex(this.title)} /Producer (Prosperus View) >>`);
    this.obj(base, `<< /Type /Outlines /First ${base + 1} 0 R /Last ${base + N} 0 R /Count ${N} >>`); this.pages.forEach((x, i) => this.obj(base + 1 + i, `<< /Title ${hex(x.name)} /Parent ${base} 0 R /Dest [${x.p} 0 R /Fit]${i ? ` /Prev ${base + i} 0 R` : ''}${i < N - 1 ? ` /Next ${base + 2 + i} 0 R` : ''} >>`));
    const x = this.len, n = this.at.length; this.put(`xref\n0 ${n}\n0000000000 65535 f \n${this.at.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${n} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${x}\n%%EOF\n`);
    const out = new Uint8Array(this.len); let o = 0; for (const b of this.parts) { out.set(b, o); o += b.length; } this.parts = []; return out;
  }
}
const ok4 = r => r && r[2] - r[0] > 1e-6 && r[3] - r[1] > 1e-6;
/**
 * Página como o arquivo manda: { papel, rect, k, dx, dy } ou null se ele não diz o papel.
 * s: layout do arquivo; box: extensão do desenho; mm: milímetros por unidade do desenho
 */
export function paginaDoArquivo(s, box, mm) {
  const w = s.w, h = s.h; if (!(w > 10 && h > 10)) return null; const turn = s.rot === 1 || s.rot === 3, P = turn ? [h, w] : [w, h], u = s.model ? mm : s.inch ? 25.4 : 1, raw = s.std && s.sf > 0 ? s.sf : s.scale[1] > 0 && s.scale[0] > 0 ? s.scale[0] / s.scale[1] : 1, pu = s.inch ? 25.4 : 1, k = raw * pu, [ml, mb, mr, mt] = s.m, M = [[ml, mb, mr, mt], [mb, mr, mt, ml], [mr, mt, ml, mb], [mt, ml, mb, mr]][s.rot & 3]; void u;
  if (s.type === 5 && !s.model) {
    const L = s.lim, lw = (L[2] - L[0]) * k, lh = (L[3] - L[1]) * k, near = (a, b) => Math.abs(a - b) <= Math.max(1, b * .012); if (near(lw, P[0]) && near(lh, P[1])) return { papel: P, rect: L, k, dx: 0, dy: 0 }; if (near(lw, P[1]) && near(lh, P[0])) return { papel: [P[1], P[0]], rect: L, k, dx: 0, dy: 0 };
    return { papel: P, rect: [-M[0] / k, -M[1] / k, (P[0] - M[0]) / k, (P[1] - M[1]) / k], k, dx: 0, dy: 0 };
  }
  const area = s.type === 4 && ok4(s.win) ? s.win : s.type === 2 && ok4(s.lim) ? s.lim : box; if (!ok4(area)) return null; return encaixar(area, P, { marg: M, k: s.fit ? null : k, centro: s.center || s.fit, ox: s.org[0], oy: s.org[1] });
}
/** Põe uma região no papel. marg: [esq, baixo, dir, cima] em mm; k: mm por unidade ou null para ajustar */
export function encaixar(rect, papel, { marg = [0, 0, 0, 0], k = null, centro = true, ox = 0, oy = 0 } = {}) {
  const w = rect[2] - rect[0], h = rect[3] - rect[1], W = Math.max(1, papel[0] - marg[0] - marg[2]), H = Math.max(1, papel[1] - marg[1] - marg[3]), q = k || Math.min(W / w, H / h); return { papel, rect, k: q, dx: marg[0] + (centro ? (W - w * q) / 2 : ox), dy: marg[1] + (centro ? (H - h * q) / 2 : oy) };
}
export const TAMANHOS = { ...PAPEIS, A5: [210, 148], B1: [1000, 707], B2: [707, 500], B3: [500, 353], B4: [353, 250], 'A3+': [483, 329], 'A3 x 3': [891, 420], 'A4 x 3': [630, 297], 'A2 x 3': [1261, 594], 'A1 x 3': [1783, 841], 'A4 x 4': [841, 297], 'A4 x 5': [1051, 297], 'A3 x 4': [1189, 420], 'A3 x 5': [1486, 420], 'A3 x 6': [1783, 420], 'A2 x 4': [1682, 594], 'A2 x 5': [2102, 594], 'A0 x 2': [1682, 1189], 'A0 x 3': [2523, 1189], '4A0': [2378, 1682], Letter: [279.4, 215.9], Legal: [355.6, 215.9], 'ANSI B': [431.8, 279.4], 'ANSI C': [558.8, 431.8], 'ANSI D': [863.6, 558.8], 'ANSI E': [1117.6, 863.6], 'ARCH D': [914.4, 609.6], 'ARCH E1': [1066.8, 762] };
/**
 * Página final de uma folha. r: { kind, rect, sug }, s: layout do arquivo, box: extensão, mm: mm por unidade, c: configuração de página (campo vazio = do arquivo)
 */
export function pagina(r, s, box, mm, c = {}) {
  const file = r.kind === 'moldura' ? null : paginaDoArquivo(s, box, mm), lay = r.kind === 'layout', full = lay && file && s.type === 5 ? file.rect : null;
  const area = c.area === 'jan' && ok4(c.win) ? c.win : c.area === 'tela' && ok4(r.vista) ? r.vista : c.area === 'ext' ? box : c.area === 'lim' && ok4(s.lim) && !lay ? s.lim : c.area === 'lay' && full ? full : r.kind === 'moldura' ? r.rect : lay || c.area === '' || !c.area ? file?.rect || box : box, w = area[2] - area[0], h = area[3] - area[1];
  let papel = c.papel === 'custom' && c.w > 10 && c.h > 10 ? [c.w, c.h] : c.papel ? TAMANHOS[c.papel].slice() : file ? file.papel.slice() : (r.sug?.[2] || TAMANHOS[r.sug?.[0]] || PAPEIS.A3).slice(); const own = !c.papel && file && !c.area && !c.ori;
  if (c.ori === 'r') papel.sort((a, b) => a - b); else if (c.ori === 'p') papel.sort((a, b) => b - a); else if (c.papel !== 'custom' && !(r.sug?.[2] && !c.papel) && !own && !(file && !c.papel && !c.ori) || c.ori === 'auto') papel.sort((a, b) => (w >= h ? b - a : a - b));
  if (own && !c.esc && !c.pos && !c.marg) return file; const layout = area === full, marg = c.marg || (layout || r.kind === 'moldura' ? [0, 0, 0, 0] : [5, 5, 5, 5]), u = lay ? (s.inch ? 25.4 : 1) : mm, k = c.esc === 'num' && c.n > 0 && c.d > 0 ? c.n / c.d * u : c.esc === 'fit' || !file || !own ? null : file.k;
  return encaixar(area, papel, { marg, k, centro: c.pos !== 'off', ox: c.ox || 0, oy: c.oy || 0 });
}
