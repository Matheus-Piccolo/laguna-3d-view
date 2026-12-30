// Anotações de revisão no próprio modelo: um marcador preso a um ponto 3D, com tipo, texto e situação
import { strToU8 } from 'fflate';
export const TIPOS = { comentario: ['#1769d2', '…', 'Comentário', 'Comment'], duvida: ['#8450b8', '?', 'Dúvida', 'Request'], alerta: ['#e08600', '!', 'Alerta', 'Warning'], erro: ['#d02a2a', '×', 'Erro', 'Error'], ok: ['#1a8f43', '✓', 'Aprovado', 'Approval'], info: ['#0f8a8a', 'i', 'Informação', 'Information'] };
const MAX = 2000;
export const okNote = n => n && Object.hasOwn(TIPOS, n.kind) && Array.isArray(n.p) && n.p.length === 3 && n.p.every(Number.isFinite);
const okCam = c => (c && Array.isArray(c.p) && c.p.length === 3 && c.p.every(Number.isFinite) && Array.isArray(c.q) && c.q.length === 4 && c.q.every(Number.isFinite) && Number.isFinite(c.viewH) ? { p: c.p, q: c.q, ortho: !!c.ortho, viewH: c.viewH } : null);

export function revisao(ctx) {
  const { v, el, T, toast, menu, trash, eye, loc, N, mark, push, repaint, errText, bcf, nameOf, jpeg, makePdf } = ctx; let kind = 'comentario', busy = false, shown = 200;
  const seal = k => el('i', { className: 'rv', style: `background:${TIPOS[k][0]}`, textContent: TIPOS[k][1] }), num = n => v.notes.indexOf(n) + 1, day = d => new Date(d).toLocaleDateString(loc());
  const snap = () => push(v.notes.map(n => ({ ...n, p: [...n.p], hot: false }))), done = () => { mark(); v.redraw(); repaint(); };
  const start = k => { kind = k; v.setTool('revisar'); };
  // Ficha: tipo, texto e situação
  function form(n, fresh) {
    return new Promise(ok => {
      let k = n.kind, res = null; const tx = el('textarea', { rows: 4, value: n.text, maxLength: 2000, placeholder: T('Escreva a observação'), ariaLabel: T('Observação') }), kinds = Object.keys(TIPOS).map(t => el('button', { type: 'button', className: 'line tp', onclick: () => { k = t; upd(); } }, seal(t), T(TIPOS[t][2]))), st = el('input', { type: 'checkbox', checked: n.done }), upd = () => kinds.forEach((b, i) => { const on = Object.keys(TIPOS)[i] === k; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); });
      const d = el('dialog', { className: 'rev' }, el('h2', { textContent: fresh ? T('Nova anotação') : T('Anotação {0}', num(n)) }), n.part ? el('p', { className: 'note file', textContent: n.part, title: n.part }) : null, el('div', { className: 'tipos' }, ...kinds), tx, el('label', {}, st, el('span', { textContent: T('Resolvida') })),
        el('div', { className: 'btns end' }, fresh ? null : el('button', { type: 'button', className: 'line', textContent: T('Excluir'), onclick: () => { res = 'del'; d.close(); } }), el('button', { type: 'button', className: 'line', textContent: T('Cancelar'), onclick: () => d.close() }), el('button', { type: 'button', className: 'primary', textContent: fresh ? T('Criar') : T('Aplicar'), onclick: () => { res = { kind: k, text: tx.value.trim(), done: st.checked }; d.close(); } })));
      d.onkeydown = e => { if (e.key === 'Enter' && e.ctrlKey) d.querySelector('.primary').click(); }; upd(); d.onclose = () => { d.remove(); ok(res); }; document.body.append(d); d.showModal(); tx.focus();
    });
  }
  async function add(p, hit) {
    if (v.notes.length >= MAX) { toast(T('O limite é de {0} anotações.', N(MAX))); return; } const n = { kind, text: '', p, done: false, date: Date.now(), cam: v.camState(), part: hit ? nameOf(hit) : '' }; n.hot = true; v.notes.push(n); v.redraw();
    const r = await form(n, true); n.hot = false; v.notes = v.notes.filter(x => x !== n); if (!r) { v.redraw(); return; } snap(); v.notes.push(Object.assign(n, r)); kind = r.kind; done();
  }
  async function edit(n) { if (document.querySelector('dialog[open]')) return; const r = await form(n); if (!r) return; snap(); if (r === 'del') v.notes = v.notes.filter(x => x !== n); else Object.assign(n, r); done(); }
  v.on.note = edit; const go = n => { if (n.cam) v.setCam(n.cam); else v.lookAt(n.p, v.slack(2.5)); };
  const line = s => s.replace(/\s+/g, ' ').trim(), head = n => `${num(n)}. ${T(TIPOS[n.kind][2])}`, stat = n => (n.done ? T('Resolvida') : T('Aberta'));
  // Cada anotação vira uma imagem com a câmera de quando foi criada
  async function save(fmt) {
    const l = v.notes.filter(n => !(v.hideDone && n.done)); if (!l.length || busy) return; busy = true; repaint(); const cam = v.camState(), sel = v.selection, was = v.notes; let bytes;
    try {
      if (fmt === 'csv') { const q = s => { s = String(s); if (/^[=+@\t\r]|^-(?![\d.,]+$)/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }, x = n => q(n.toLocaleString(loc(), { maximumFractionDigits: 4, useGrouping: false })); bytes = strToU8('\ufeff' + [[T('Nº'), T('Tipo'), T('Situação'), T('Observação'), T('Elemento'), 'X (m)', 'Y (m)', 'Z (m)', T('Data')].map(q).join(';'), ...l.map(n => [num(n), q(T(TIPOS[n.kind][2])), q(stat(n)), q(n.text), q(n.part), ...n.p.map(x), q(day(n.date))].join(';'))].join('\r\n')); }
      else {
        const out = []; v.setSelection(new Map()); for (const n of l) { const no = num(n); go(n); v.notes = [n]; v.noteNo = no; const b = await v.image(); v.notes = was; if (fmt === 'pdf') out.push({ title: `${no}. ${T(TIPOS[n.kind][2])} – ${stat(n)}`, note: [n.text, n.part && T('Elemento') + ': ' + n.part, day(n.date)].filter(Boolean).join('\n'), jpg: await jpeg(b) }); else out.push({ title: line(n.text).slice(0, 80) || T(TIPOS[n.kind][2]), text: n.text || T(TIPOS[n.kind][2]), note: n.part, status: n.done ? 'Closed' : 'Open', type: TIPOS[n.kind][3], cam: v.camState(), img: b }); }
        bytes = fmt === 'pdf' ? makePdf(out) : bcf(out);
      }
    } catch (e) { toast(T('Não foi possível exportar: {0}', errText(e)), true); return; } finally { v.notes = was; v.noteNo = 0; v.setSelection(sel); v.setCam(cam); busy = false; repaint(); }
    try { const p = await window.pc.saveReport(T('revisao') + (fmt === 'bcf' ? '.bcfzip' : '.' + fmt), bytes); if (p) toast(T('Arquivo salvo em {0}.', p)); } catch (e) { toast(T('Não foi possível exportar: {0}', errText(e)), true); }
  }
  const wipe = () => { const n = v.notes.length; if (!n) return; snap(); v.notes = []; done(); toast(T('{0} anotações apagadas. Ctrl+Z desfaz.', N(n))); };
  const exps = () => [[T('Relatório em PDF, com imagens'), () => save('pdf')], [T('BCF, para outros programas'), () => save('bcf')], [T('Planilha CSV'), () => save('csv')]];
  const bar = at => { menu(at, [...Object.keys(TIPOS).map(k => [T(TIPOS[k][2]), () => start(k)]), [v.shortNotes ? T('Mostrar textos na tela') : T('Esconder textos da tela'), () => { v.shortNotes = !v.shortNotes; v.redraw(); }], ...exps().map(([t, f]) => [t, f, !v.notes.length]), [v.notes.length ? T('Apagar todas as anotações ({0})', N(v.notes.length)) : T('Apagar todas as anotações'), wipe, !v.notes.length]]); [...document.querySelectorAll('.menu button')].at(-1).classList.add('del'); [...document.querySelectorAll('.menu button')].slice(0, 6).forEach((b, i) => b.prepend(seal(Object.keys(TIPOS)[i]))); };
  function panel(box) {
    box.replaceChildren(); const has = v.models.size > 0, b = (t, fn, dis) => el('button', { className: 'line', textContent: t, disabled: dis || !has || busy, onclick: fn });
    box.append(el('div', { className: 'btns tipos' }, ...Object.keys(TIPOS).map(k => { const x = b('', () => start(k)); x.append(seal(k), T(TIPOS[k][2])); return x; })));
    if (!v.notes.length) { box.append(el('p', { className: 'note', textContent: T('Escolha um tipo e clique no modelo para deixar uma observação presa àquele ponto. Elas ficam no projeto e saem em PDF, BCF ou CSV.') })); return; }
    const open = v.notes.filter(n => !n.done).length; box.append(el('p', { className: 'note', textContent: T('{0} abertas, {1} resolvidas', N(open), N(v.notes.length - open)) }), el('label', { className: 'chk' }, el('input', { type: 'checkbox', checked: !!v.hideDone, onchange: e => { v.hideDone = e.target.checked; v.redraw(); repaint(); } }), el('span', { textContent: T('Esconder as resolvidas') })), el('div', { className: 'btns' }, b(busy ? T('Exportando…') : T('Exportar'), e => menu(e.currentTarget, exps())), b(T('Apagar todas'), wipe)));
    const l = v.notes.filter(n => !(v.hideDone && n.done)); l.slice(0, shown).forEach(n => {
      const c = el('div', { className: 'card' + (n.done ? ' done' : '') }, eye(n.on === false, () => { n.on = n.on === false; done(); }), el('div', { className: 'm' }, el('button', { className: 'v lk2', title: T('Ir até a anotação'), onclick: () => go(n) }, seal(n.kind), head(n)), n.text ? el('div', { className: 'd tx', textContent: n.text }) : null, el('div', { className: 'd', textContent: [n.part, stat(n), day(n.date)].filter(Boolean).join(' · ') })), el('button', { className: 'line', textContent: T('Editar'), onclick: () => edit(n) }), trash(() => { snap(); v.notes = v.notes.filter(x => x !== n); done(); }));
      c.onmouseenter = () => { n.hot = true; v.redraw(); }; c.onmouseleave = () => { n.hot = false; v.redraw(); }; box.append(c);
    }); if (l.length > shown) box.append(b(T('Mostrar mais'), () => { shown += 200; repaint(); }));
  }
  return { bar, panel, add, start, state: () => v.notes.map(({ kind, text, p, done, date, cam, part, on }) => ({ kind, text, p, done, date, cam, part, on })), restore: l => { v.notes = (Array.isArray(l) ? l : []).filter(okNote).slice(0, MAX).map(n => ({ kind: n.kind, text: String(n.text || '').slice(0, 2000), p: n.p, done: !!n.done, date: Number.isFinite(n.date) ? n.date : Date.now(), cam: okCam(n.cam), part: String(n.part || '').slice(0, 300), on: n.on })); } };
}
