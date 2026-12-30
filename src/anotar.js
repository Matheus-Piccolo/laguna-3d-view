// Editor da imagem capturada. Cada anotação é um objeto independente: dá para selecionar, mover, esticar, mudar a cor, reescrever ou apagar a qualquer momento.
// A imagem original nunca é alterada; as anotações só se juntam a ela no PNG salvo ou copiado.
import { T } from './idioma.js';
const COLORS = ['#e02020', '#f08a00', '#f5d000', '#1a9b46', '#1769d2', '#15202b', '#ffffff'];
const NAMES = () => [T('Vermelho'), T('Laranja'), T('Amarelo'), T('Verde'), T('Azul'), T('Preto'), T('Branco')];
const TOOLS = () => [
  ['sel', T('Selecionar'), 'M5 3l14 8-6 1.6L10 19z'], ['text', T('Texto'), 'M5 6V4h14v2|M12 4v16|M9 20h6'], ['note', T('Comentário'), 'M9 4h12v9H12l-3 3z|M9 16l-6 5|M12 8h6'],
  ['arrow', T('Seta'), 'M4 20L20 4|M11 4h9v9'], ['line', T('Linha'), 'M4 20L20 4'], ['pen', T('Mão livre'), 'M3 17c3-9 6-11 7-8s-3 9 0 9 4-8 7-8 1 5 4 5'], ['mark', T('Marca-texto'), 'M4 20h16|M7 15l8-11 4 3-8 11H7z'],
  ['oval', T('Círculo'), 'M12 5c5 0 9 3 9 7s-4 7-9 7-9-3-9-7 4-7 9-7z'], ['rect', T('Retângulo'), 'M3 6h18v12H3z'], ['cloud', T('Nuvem'), 'M7 8a3 3 0 0 1 5-2 3 3 0 0 1 5 1 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-5 1 3 3 0 0 1-5-1 3 3 0 0 1-2-5 3 3 0 0 1 2-4z'],
  ['num', T('Número'), 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M10 9l2.5-1.5V17'], ['blur', T('Borrar'), 'M4 4h4v4H4z|M12 4h4v4h-4z|M8 8h4v4H8z|M16 8h4v4h-4z|M4 12h4v4H4z|M12 12h4v4h-4z|M8 16h4v4H8z|M16 16h4v4h-4z']];
const BOXY = new Set(['oval', 'rect', 'cloud', 'blur']), FREE = new Set(['pen', 'mark']), WORDS = new Set(['text', 'note']), FONT = 'px "Segoe UI",system-ui,sans-serif', LH = 1.3;
const hyp = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), clone = x => JSON.parse(JSON.stringify(x)), ink = c => (c === '#ffffff' || c === '#f5d000' ? '#15202b' : '#ffffff');
const box = s => { const x = s.p.map(p => p[0]), y = s.p.map(p => p[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
const ruler = document.createElement('canvas').getContext('2d');

/** u: espessura de referência, proporcional à imagem */
const wide = (s, u) => u * [1.6, 3, 5.5][s.w], size = (s, u) => u * [13, 18, 28][s.w];
// Retângulo ocupado pelas letras (com a margem da caixa, no comentário)
function words(s, u) {
  const f = size(s, u); ruler.font = '600 ' + f + FONT; const l = (s.t || ' ').split('\n'), w = Math.max(f, ...l.map(x => ruler.measureText(x).width)), pad = s.k === 'note' ? f * .5 : f * .15, [x, y] = s.k === 'note' ? s.p[1] : s.p[0];
  return { f, l, pad, r: [x, y, x + w + 2 * pad, y + l.length * f * LH + 2 * pad] };
}
const radius = (s, u) => u * [12, 16, 24][s.w];
function bounds(s, u) { if (s.k === 'num') { const r = radius(s, u), [x, y] = s.p[0]; return [x - r, y - r, x + r, y + r]; } if (WORDS.has(s.k)) return words(s, u).r; return box(s); }
function head(g, a, b, w) { const an = Math.atan2(b[1] - a[1], b[0] - a[0]), L = Math.min(w * 5, Math.max(w * 2.5, hyp(a, b) * .6)); g.beginPath(); g.moveTo(...b); for (const d of [.42, -.42]) g.lineTo(b[0] - L * Math.cos(an + d), b[1] - L * Math.sin(an + d)); g.closePath(); g.fill(); return [b[0] - L * .7 * Math.cos(an), b[1] - L * .7 * Math.sin(an)]; }
function draw(g, s, u, base, hide) {
  const w = wide(s, u), [a, b] = s.p; g.save(); g.lineWidth = w; g.strokeStyle = g.fillStyle = s.c; g.lineCap = g.lineJoin = 'round';
  if (FREE.has(s.k)) {
    if (s.k === 'mark') { g.globalCompositeOperation = 'multiply'; g.globalAlpha = .55; g.lineWidth = w * 6; }
    g.beginPath(); g.moveTo(...a); for (let i = 1; i < s.p.length - 1; i++) { const p = s.p[i], q = s.p[i + 1]; g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); } g.lineTo(...s.p.at(-1)); g.stroke();
  } else if (s.k === 'line' || s.k === 'arrow') { const e = s.k === 'arrow' ? head(g, a, b, w) : b; g.beginPath(); g.moveTo(...a); g.lineTo(...e); g.stroke(); }
  else if (BOXY.has(s.k)) {
    const [x, y, X, Y] = box(s);
    if (s.k === 'blur') { // só na cópia que sai; a imagem guardada continua inteira para poder desfazer
      const n = Math.max(u * 9, 6), cw = Math.max(1, Math.round((X - x) / n)), ch = Math.max(1, Math.round((Y - y) / n)), t = document.createElement('canvas'); t.width = cw; t.height = ch; const q = t.getContext('2d', { willReadFrequently: true }); q.imageSmoothingQuality = 'high'; if (X > x && Y > y) { q.drawImage(base, x, y, X - x, Y - y, 0, 0, cw, ch); g.imageSmoothingEnabled = false; g.drawImage(t, x, y, X - x, Y - y); }
    } else if (s.k === 'rect') g.strokeRect(x, y, X - x, Y - y);
    else if (s.k === 'oval') { g.beginPath(); g.ellipse((x + X) / 2, (y + Y) / 2, (X - x) / 2, (Y - y) / 2, 0, 0, 7); g.stroke(); }
    else { // nuvem de revisão: arcos para fora ao longo do contorno
      const step = u * [16, 22, 32][s.w], c = [[x, y], [X, y], [X, Y], [x, Y]]; g.beginPath(); g.moveTo(x, y);
      for (let i = 0; i < 4; i++) { const p = c[i], q = c[(i + 1) % 4], L = hyp(p, q), n = Math.max(1, Math.round(L / step)), an = Math.atan2(q[1] - p[1], q[0] - p[0]); for (let k = 0; k < n; k++) { const m = (k + .5) / n; if (L) g.arc(p[0] + (q[0] - p[0]) * m, p[1] + (q[1] - p[1]) * m, L / n / 2, an + Math.PI, an + 2 * Math.PI); } }
      g.closePath(); g.stroke();
    }
  } else if (s.k === 'num') { const r = radius(s, u); g.beginPath(); g.arc(...a, r, 0, 7); g.fill(); g.lineWidth = r * .14; g.strokeStyle = ink(s.c); g.stroke(); g.fillStyle = ink(s.c); g.font = '700 ' + r * (String(s.n).length > 1 ? 1 : 1.25) + FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s.n, a[0], a[1] + r * .06); }
  else {
    const { f, l, pad, r } = words(s, u); g.font = '600 ' + f + FONT; g.textBaseline = 'middle';
    if (s.k === 'note') {
      const c = [Math.max(r[0], Math.min(r[2], a[0])), Math.max(r[1], Math.min(r[3], a[1]))]; if (hyp(c, a) > w * 2) { const from = [(c[0] * 3 + (r[0] + r[2]) / 2) / 4, (c[1] * 3 + (r[1] + r[3]) / 2) / 4], e = head(g, from, a, w); g.beginPath(); g.moveTo(...from); g.lineTo(...e); g.stroke(); }
      g.beginPath(); g.roundRect(r[0], r[1], r[2] - r[0], r[3] - r[1], f * .3); g.fillStyle = ink(s.c) === '#ffffff' ? '#ffffff' : '#15202b'; g.fill(); g.stroke(); g.fillStyle = s.c === '#e02020' || ink(s.c) !== '#ffffff' ? s.c : '#15202b';
    }
    if (!hide) l.forEach((x, i) => { const y = r[1] + pad + (i + .5) * f * LH; if (s.k === 'text') { g.lineWidth = f * .22; g.strokeStyle = ink(s.c); g.strokeText(x, r[0] + pad, y); } g.fillText(x, r[0] + pad, y); });
  }
  g.restore();
}
const seg = (p, a, b) => { const d = [b[0] - a[0], b[1] - a[1]], L = d[0] ** 2 + d[1] ** 2, t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / L)) : 0; return hyp(p, [a[0] + t * d[0], a[1] + t * d[1]]); };
// 2 = em cima do traço, 1 = dentro da forma
function hit(s, p, u, tol) {
  const [x, y, X, Y] = bounds(s, u), t = tol + wide(s, u) / 2, inside = p[0] >= x - t && p[0] <= X + t && p[1] >= y - t && p[1] <= Y + t;
  if (s.k === 'num' || s.k === 'text' || s.k === 'blur') return inside ? 2 : 0; if (s.k === 'note') return inside || seg(p, s.p[0], [(x + X) / 2, (y + Y) / 2]) < t ? 2 : 0;
  if (!BOXY.has(s.k)) { const k = s.k === 'mark' ? t * 3 : t; if (s.p.length === 1) return hyp(p, s.p[0]) < k ? 2 : 0; for (let i = 1; i < s.p.length; i++) if (seg(p, s.p[i - 1], s.p[i]) < k) return 2; return 0; }
  if (!inside) return 0; if (s.k === 'oval') { const rx = (X - x) / 2 || 1, ry = (Y - y) / 2 || 1, d = Math.hypot((p[0] - x - rx) / rx, (p[1] - y - ry) / ry); return Math.abs(d - 1) * Math.min(rx, ry) < t ? 2 : d < 1 ? 1 : 0; }
  return Math.min(p[0] - x, X - p[0], p[1] - y, Y - p[1]) < t * (s.k === 'cloud' ? 3 : 1) ? 2 : 1;
}
/** Junta imagem e anotações num PNG */
export async function flatten(url, shapes, type = 'image/png') { const im = await load(url), c = paint(im, shapes), b = new Uint8Array(await (await new Promise(r => c.toBlob(r, type, .92))).arrayBuffer()); b.w = im.width; b.h = im.height; return b; }
export async function thumb(url, shapes) { const c = paint(await load(url), shapes), t = document.createElement('canvas'); t.width = 480; t.height = Math.round(480 * c.height / c.width); const g = t.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, t.width, t.height); return t.toDataURL('image/jpeg', .85); }
const load = url => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; }), unit = im => Math.max(im.width, im.height) / 1000;
function paint(im, shapes, c = document.createElement('canvas'), skip) { if (c.width !== im.width || c.height !== im.height) { c.width = im.width; c.height = im.height; } const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0); for (const s of shapes.filter(s => s.k === 'blur')) draw(g, s, unit(im), im); for (const s of shapes) if (s.k !== 'blur') draw(g, s, unit(im), im, s === skip); return c; }

/** Abre o editor. shot: { url, shapes }. keep(shapes) é chamado ao sair. */
export async function annotate(shot, { el, svg, toast, keep, fresh }) {
  const im = await load(shot.url), u = unit(im); let shapes = clone(shot.shapes || []), sel = null, tool = 'sel', col = COLORS[0], w = 1, picked = false, drag = null, writing = null, lost = false; const back = [], fwd = [];
  const cv = el('canvas', { className: 'an-cv' }), over = el('canvas', { className: 'an-ov' }), page = el('div', { className: 'an-page' }, cv, over), stage = el('div', { className: 'an-stage' }, page), hint = el('span', { className: 'note' });
  const snap = () => { back.push(JSON.stringify(shapes)); if (back.length > 200) back.shift(); fwd.length = 0; };
  const step = (a, b) => { if (!a.length) return; done(); b.push(JSON.stringify(shapes)); shapes = JSON.parse(a.pop()); sel = null; show(); };
  const scale = () => cv.getBoundingClientRect().width / im.width, at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * im.width, (e.clientY - r.top) / r.height * im.height]; };
  const grips = s => (!s || FREE.has(s.k) || s.k === 'num' || s.k === 'text' ? [] : s.k === 'note' ? [[s.p[0], 0]] : BOXY.has(s.k) ? [[s.p[0], 0], [s.p[1], 1], [[s.p[0][0], s.p[1][1]], 2], [[s.p[1][0], s.p[0][1]], 3]] : [[s.p[0], 0], [s.p[1], 1]]);
  const key = (t, icon, label, f) => el('button', { type: 'button', title: label, onclick: f }, svg(icon), el('span', { textContent: label }));
  const toolB = new Map(TOOLS().map(([k, n, d]) => [k, key(k, d, n, () => { done(); tool = k; if (k !== 'sel') sel = null; show(); })]));
  const colB = COLORS.map((c, i) => el('button', { type: 'button', className: 'sw', title: NAMES()[i], ariaLabel: NAMES()[i], style: `--c:${c}`, onclick: () => { col = c; picked = true; restyle('c', c); } }));
  const widB = [T('Fino'), T('Médio'), T('Grosso')].map((n, i) => el('button', { type: 'button', className: 'wd', title: n, ariaLabel: n, onclick: () => { w = i; restyle('w', i); } }, el('i', { style: `height:${[2, 4, 7][i]}px` })));
  const undoB = key(0, 'M8 6L4 10l4 4|M4 10h10a5 5 0 0 1 0 10h-3', T('Desfazer'), () => step(back, fwd)), redoB = key(0, 'M16 6l4 4-4 4|M20 10H10a5 5 0 0 0 0 10h3', T('Refazer'), () => step(fwd, back)), delB = key(0, 'M5 7h14|M9 7V4h6v3|M7 7l1 13h8l1-13', T('Apagar'), () => erase());
  const restyle = (k, x) => { if (writing) { writing.s[k] = x; writing.fit(); } else if (sel && tool === 'sel') { snap(); sel[k] = x; } show(); };
  const erase = () => { if (!sel) return; snap(); shapes = shapes.filter(s => s !== sel); sel = null; show(); };
  const png = () => { done(); return flatten(shot.url, shapes); };
  const d = el('dialog', { className: 'anota', ariaLabel: T('Anotar imagem') },
    el('div', { className: 'an-bar' }, el('div', { className: 'g' }, ...toolB.values()), el('div', { className: 'g' }, ...colB), el('div', { className: 'g' }, ...widB), el('div', { className: 'g' }, undoB, redoB, delB)), stage,
    el('div', { className: 'an-end' }, hint, el('button', { type: 'button', className: 'line', textContent: T('Copiar imagem'), onclick: async () => { await window.pc.copyImage(await png()); hint.textContent = T('Imagem copiada.'); } }),
      el('button', { type: 'button', className: 'line', textContent: fresh ? T('Descartar') : T('Cancelar'), onclick: () => { lost = true; close(); } }), el('button', { type: 'button', className: 'primary', textContent: fresh ? T('Guardar na galeria') : T('Concluir'), onclick: () => close() })));
  const close = () => { done(); d.close(); };
  function show() {
    paint(im, shapes, cv, writing?.s); const k = Math.max(.01, scale()), r = window.devicePixelRatio || 1; over.width = Math.round(im.width * k * r); over.height = Math.round(im.height * k * r); const g = over.getContext('2d'); g.scale(r, r);
    if (sel && !writing) { const b = bounds(sel, u).map(x => x * k), m = 5; g.setLineDash([5, 4]); g.lineWidth = 1.5; g.strokeStyle = '#0b5f8f'; g.strokeRect(b[0] - m, b[1] - m, b[2] - b[0] + 2 * m, b[3] - b[1] + 2 * m); g.setLineDash([]); g.fillStyle = '#fff'; for (const [p] of grips(sel)) { g.beginPath(); g.arc(p[0] * k, p[1] * k, 5.5, 0, 7); g.fill(); g.stroke(); } }
    const cur = writing?.s || (tool === 'sel' ? sel : null); for (const [t, b] of toolB) { b.classList.toggle('on', t === tool); b.setAttribute('aria-pressed', t === tool); } colB.forEach((b, i) => b.classList.toggle('on', COLORS[i] === (cur ? cur.c : col))); widB.forEach((b, i) => b.classList.toggle('on', i === (cur ? cur.w : w)));
    undoB.disabled = !back.length; redoB.disabled = !fwd.length; delB.disabled = !sel; over.style.cursor = tool === 'sel' ? 'default' : WORDS.has(tool) ? 'text' : 'crosshair';
    hint.textContent = writing ? T('Escreva e clique fora para terminar. Enter pula linha.') : sel ? T('Arraste para mover e use os pontos para esticar.') + (WORDS.has(sel.k) ? ' ' + T('Dois cliques para reescrever.') : '') : tool === 'sel' ? T('Clique em uma anotação para editar.') : tool === 'note' ? T('Arraste do ponto comentado até onde o texto deve ficar.') : WORDS.has(tool) || tool === 'num' ? T('Clique na imagem.') : T('Arraste sobre a imagem.');
  }
  // Texto digitado direto sobre a imagem
  function write(s, fresh) {
    const a = el('textarea', { className: 'an-tx', spellcheck: false, value: s.t || '', ariaLabel: T('Texto') }), before = s.t || '', fit = () => { s.t = a.value; const k = scale(), { f, pad, r } = words(s, u); Object.assign(a.style, { left: r[0] * k + 'px', top: r[1] * k + 'px', width: (r[2] - r[0] + f) * k + 'px', height: (r[3] - r[1]) * k + 'px', padding: pad * k + 'px', fontSize: f * k + 'px', color: s.k === 'note' && s.c !== '#e02020' && ink(s.c) === '#ffffff' ? '#15202b' : s.c, background: ink(s.c) === '#ffffff' ? '#fffffff2' : '#15202bf2' }); };
    a.oninput = () => { fit(); show(); }; writing = { s, a, fit, fresh, before }; sel = s; page.append(a); fit(); show(); a.focus(); a.select(); setTimeout(() => { if (writing?.a === a && document.activeElement !== a) a.focus(); });
  }
  function done() {
    if (!writing) return; const { s, a, fresh, before } = writing; writing = null; s.t = a.value.replace(/\s+$/, ''); a.remove(); const now = s.t;
    if (!now) { shapes = shapes.filter(x => x !== s); sel = null; if (fresh) back.pop(); else { s.t = before; back.push(JSON.stringify([...shapes, s])); } } else if (!fresh && now !== before) { s.t = before; snap(); s.t = now; }
    show();
  }
  over.onpointerdown = e => {
    if (e.button) return; e.preventDefault(); if (writing) { done(); return; } const p = at(e), k = scale(), tol = 7 / k; over.setPointerCapture(e.pointerId);
    if (sel) { const h = grips(sel).find(([q]) => hyp(q, p) < 11 / k); if (h) { drag = { m: 'grip', i: h[1], s: sel, o: clone(sel.p), at: p }; return; } }
    if (tool === 'sel') { const l = [...shapes].reverse(), s = l.find(s => s === sel && hit(s, p, u, tol)) || l.find(s => hit(s, p, u, tol) === 2) || l.find(s => hit(s, p, u, tol)); sel = s || null; drag = s ? { m: 'move', s, o: clone(s.p), at: p } : null; show(); return; }
    const s = { k: tool, c: tool === 'mark' && !picked ? '#f5d000' : col, w, p: [p] }; if (tool === 'num') s.n = Math.max(0, ...shapes.filter(x => x.k === 'num').map(x => x.n)) + 1; else if (tool !== 'text' && !FREE.has(tool)) s.p.push(p.slice());
    snap(); shapes.push(s); if (tool === 'num') { sel = s; tool = 'num'; show(); return; } if (tool === 'text') { tool = 'sel'; write(s, true); return; } drag = { m: 'new', s, at: p }; show();
  };
  over.onpointermove = e => {
    if (!drag) { if (tool === 'sel') { const p = at(e), t = 7 / scale(); over.style.cursor = sel && grips(sel).some(([q]) => hyp(q, p) < 11 / scale()) ? 'crosshair' : shapes.some(s => hit(s, p, u, t)) ? 'move' : 'default'; } return; }
    let p = at(e); const { s, o } = drag;
    if (drag.m === 'move') { const dx = p[0] - drag.at[0], dy = p[1] - drag.at[1]; if (!drag.on) { if (Math.hypot(dx, dy) * scale() < 3) return; drag.on = true; snap(); }
      s.p = o.map((q, i) => (s.k === 'note' && i === 0 ? q : [q[0] + dx, q[1] + dy])); } // o comentário anda e a seta continua no mesmo ponto
    else {
      const other = drag.m === 'new' ? s.p[0] : s.p[drag.i === 0 ? 1 : 0]; if (e.shiftKey && !FREE.has(s.k) && s.k !== 'note' && !(drag.i > 1)) { const dx = p[0] - other[0], dy = p[1] - other[1]; if (BOXY.has(s.k)) { const m = Math.max(Math.abs(dx), Math.abs(dy)); p = [other[0] + m * (Math.sign(dx) || 1), other[1] + m * (Math.sign(dy) || 1)]; } else { const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * Math.PI / 12, L = Math.hypot(dx, dy); p = [other[0] + L * Math.cos(a), other[1] + L * Math.sin(a)]; } }
      if (drag.m === 'grip') { if (!drag.on) { drag.on = true; snap(); } if (drag.i < 2) s.p[drag.i] = p; else if (drag.i === 2) { s.p[0] = [p[0], s.p[0][1]]; s.p[1] = [s.p[1][0], p[1]]; } else { s.p[1] = [p[0], s.p[1][1]]; s.p[0] = [s.p[0][0], p[1]]; } }
      else if (FREE.has(s.k)) { if (hyp(s.p.at(-1), p) * scale() > 2) s.p.push(p); } else s.p[1] = p;
    }
    show();
  };
  over.onpointerup = over.onpointercancel = () => {
    if (!drag) return; const { m, s } = drag; drag = null; if (m !== 'new') { show(); return; }
    if (s.k === 'note') { if (hyp(s.p[0], s.p[1]) * scale() < 12) s.p[1] = [s.p[0][0] + u * 45, s.p[0][1] - u * 60]; tool = 'sel'; write(s, true); return; }
    if (!FREE.has(s.k) && hyp(s.p[0], s.p[1]) * scale() < 5) { shapes.pop(); back.pop(); show(); return; } // clique sem arrastar
    if (FREE.has(s.k)) s.p = s.p.map(p => p.map(x => Math.round(x * 10) / 10)); else sel = s; show();
  };
  over.ondblclick = e => { const p = at(e), s = [...shapes].reverse().find(s => WORDS.has(s.k) && hit(s, p, u, 4)); if (s) { drag = null; tool = 'sel'; write(s); } };
  // Na janela inteira: ao clicar no desenho o foco sai do diálogo
  const keys = e => {
    e.stopPropagation(); const c = e.ctrlKey && e.key.toLowerCase(); if (writing) { if (e.key === 'Escape' || (e.ctrlKey && e.key === 'Enter')) { e.preventDefault(); done(); } return; }
    if (c === 'z' && !e.shiftKey) step(back, fwd); else if (c === 'y' || (c === 'z' && e.shiftKey)) step(fwd, back); else if (c === 'd' && sel) { snap(); const s = clone(sel); s.p = s.p.map(p => p.map(x => x + u * 15)); if (s.k === 'num') s.n = Math.max(...shapes.filter(x => x.k === 'num').map(x => x.n)) + 1; shapes.push(s); sel = s; show(); }
    else if (e.key === 'Delete' || (e.key === 'Backspace' && sel)) erase(); else if (e.key === 'Escape') { if (sel || tool !== 'sel') { sel = null; tool = 'sel'; show(); } else close(); }
    else if (sel && /^Arrow/.test(e.key)) { snap(); const q = (e.shiftKey ? 10 : 1) * u, dx = e.key === 'ArrowLeft' ? -q : e.key === 'ArrowRight' ? q : 0, dy = e.key === 'ArrowUp' ? -q : e.key === 'ArrowDown' ? q : 0; sel.p = sel.p.map(p => [p[0] + dx, p[1] + dy]); show(); } else return; e.preventDefault();
  }; addEventListener('keydown', keys, true);
  d.oncancel = e => e.preventDefault();
  const fit = () => { const r = stage.getBoundingClientRect(), k = Math.min((r.width - 32) / im.width, (r.height - 32) / im.height); page.style.width = im.width * k + 'px'; page.style.height = im.height * k + 'px'; writing?.fit(); show(); }, ro = new ResizeObserver(fit);
  document.body.append(d); d.showModal(); ro.observe(stage); fit();
  window.__anota = () => ({ shapes, sel, back: back.length }); // usado nos testes
  await new Promise(r => { d.onclose = r; }); ro.disconnect(); removeEventListener('keydown', keys, true); d.remove(); if (!lost) await keep(shapes);
}
