// Pesquisa nos metadados de todos os modelos abertos, com destaque das peças achadas no 3D
import { plain, combina } from './achar.js';
export function pesquisa(ctx) {
  const { v, docs, el, svg, T, N, P, cls, mark, saveSet, nameOf, errText, menu } = ctx; let box = null, hits = [], facet = '', cur = -1, run = 0, timer = 0, dim = true, exact = false, shown = 200, text = '', prop = '';
  const now = () => (facet ? hits.filter(h => h.m.some(x => label(x) === facet)) : hits), label = x => (x[0][0] === '\u0001' && !/\d$/.test(x[1]) ? T(x[1]) : x[1]), map = l => { const s = new Map(); for (const h of l) s.has(h.d.id) ? s.get(h.d.id).add(h.id) : s.set(h.d.id, new Set([h.id])); return s; };
  const paint3d = () => v.setDim(dim && !!box && v.selection.size > 0), all = fit => { cur = -1; v.setSelection(map(now())); paint3d(); if (fit && hits.length) v.fit(); draw(); };
  function pick(i) { const l = now(); if (!l.length) return; cur = (i + l.length) % l.length; if (cur >= shown) shown = cur + 100; ctx.mostra?.(l[cur].d.id); v.setSelection(map([l[cur]])); paint3d(); v.fit(); draw(); box.querySelector('.hit.on')?.scrollIntoView({ block: 'nearest' }); }
  // Percorre as peças em blocos, para a tela seguir livre e a busca poder ser trocada no meio
  async function go() {
    const my = ++run, q = { val: plain(text).trim(), prop: plain(prop).trim(), exact }; hits = []; facet = ''; cur = -1; shown = 200; if (q.val.length < 2 && !q.prop) { v.setSelection(new Map()); paint3d(); draw(); return; }
    const list = [...docs.values()].filter(d => v.models.has(d.id)), total = list.reduce((s, d) => s + v.models.get(d.id).items.size, 0) || 1; let done = 0; draw(0);
    try {
      for (const d of list) {
        const m = v.models.get(d.id), ids = [...m.items.keys()].filter(e => !m.deleted.has(e)), S = 1500;
        for (let i = 0; i < ids.length; i += S) {
          const part = ids.slice(i, i + S), r = await d.find(part, q); if (my !== run || !box) return;
          for (const id of part) {
            const o = [], e = d.els[id] || ['', '']; combina(q, '\u0001Identificação', [['Nome', nameOf(d, id)], ['Classe', cls(e[0])], ['GlobalId', /^[0-3][\w$]{21}$/.test(e[2] || '') ? e[2] : '']], o); const seen = new Set(o.map(x => x[1] + '|' + x[2])); for (const x of r[id] || []) if (!seen.has(x[1] + '|' + x[2])) o.push(x);
            for (const [k, val] of d.edits?.get(id) || []) { const [g, n] = k.split('\u0001'); combina(q, g, [[n, val]], o, 8); } if (o.length) hits.push({ d, id, m: o });
          } done += part.length; draw(done / total);
        }
      }
    } catch (e) { if (my === run) { draw(); box.querySelector('.st').textContent = errText(e); } return; } if (my === run) all(false);
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(go, 350); };
  const bold = s => { const n = plain(text).trim(), i = n ? plain(s).indexOf(n) : -1; if (i < 0 || plain(s).length !== s.length) return [s]; return [s.slice(0, i), el('b', { textContent: s.slice(i, i + n.length) }), s.slice(i + n.length)]; };
  function draw(p) {
    if (!box) return; const l = now(), busy = p !== undefined && p < 1, st = box.querySelector('.st'), has = l.length > 0; const bar = box.querySelector('.bar'); bar.hidden = !busy; bar.firstChild.style.width = (p || 0) * 100 + '%';
    st.textContent = busy ? T('Procurando… {0} encontrados', N(hits.length)) : !text.trim() && !prop.trim() ? T('Digite parte de um valor: material, código, linha, fabricante…') : !hits.length ? T('Nada encontrado nos metadados.') : cur >= 0 ? T('{0} de {1}', N(cur + 1), N(l.length)) : P(l.length, 'encontrado', 'encontrados'); for (const b of box.querySelectorAll('.need')) b.disabled = busy || !has;
    const f = box.querySelector('.facets'), cnt = new Map(); if (!busy) for (const h of hits) for (const k of new Set(h.m.map(label))) cnt.set(k, (cnt.get(k) || 0) + 1); const top = [...cnt].sort((a, b) => b[1] - a[1]).slice(0, 8); f.replaceChildren(...(top.length > 1 ? top.map(([k, n]) => el('button', { className: 'chip' + (k === facet ? ' on' : ''), title: k, onclick: () => { facet = facet === k ? '' : k; all(false); } }, el('span', { textContent: k }), el('small', { textContent: N(n) }))) : []));
    const ul = box.querySelector('.hits'), keep = ul.scrollTop; ul.replaceChildren(...(busy ? [] : l.slice(0, shown).map((h, i) => { const x = (facet && h.m.find(k => label(k) === facet)) || h.m[0]; return el('button', { className: 'hit' + (i === cur ? ' on' : ''), title: h.m.map(k => `${label(k)}: ${k[2]}`).join('\n'), onclick: () => pick(i) }, el('span', { className: 'n', textContent: nameOf(h.d, h.id) || '–' }), el('span', { className: 'p' }, label(x) + ': ', ...bold(x[2]))); })), ...(!busy && l.length > shown ? [el('button', { className: 'line', textContent: T('Mostrar mais'), onclick: () => { shown += 300; draw(); } })] : [])); ul.scrollTop = keep;
  }
  function open() {
    if (box) { box.querySelector('input').focus(); box.querySelector('input').select(); return; } if (!v.models.size) return;
    const inp = el('input', { type: 'text', value: text, placeholder: T('Pesquisar nos metadados'), ariaLabel: T('Pesquisar nos metadados'), oninput: e => { text = e.target.value; later(); } }), pr = el('input', { type: 'text', value: prop, placeholder: T('Só na propriedade (opcional)'), ariaLabel: T('Só na propriedade (opcional)'), oninput: e => { prop = e.target.value; later(); } });
    const act = (d, tip, fn) => el('button', { type: 'button', className: 'need', title: tip, ariaLabel: tip, onclick: fn }, svg(d)), chk = (t, val, fn) => el('label', {}, el('input', { type: 'checkbox', checked: val, onchange: e => fn(e.target.checked) }), el('span', { textContent: t }));
    box = el('div', { id: 'pesq', role: 'search' }, el('div', { className: 'mt' }, el('b', { textContent: T('Pesquisar') }), el('button', { textContent: '×', title: T('Fechar'), ariaLabel: T('Fechar'), onclick: close })), inp, pr, el('div', { className: 'ops' }, chk(T('Deixar o resto transparente'), dim, x => { dim = x; paint3d(); }), chk(T('Valor exato'), exact, x => { exact = x; go(); })),
      el('div', { className: 'nav' }, el('span', { className: 'st' }), act('M15 5l-7 7 7 7', T('Anterior (Shift+Enter)'), () => pick(cur < 0 ? now().length - 1 : cur - 1)), act('M9 5l7 7-7 7', T('Próximo (Enter)'), () => pick(cur + 1))), el('div', { className: 'bar', hidden: true }, el('i')), el('div', { className: 'facets' }),
      el('div', { className: 'btns' }, el('button', { className: 'line need', textContent: T('Destacar todos'), onclick: () => all(true) }), el('button', { className: 'line need', textContent: T('Isolar'), onclick: () => { v.isolate(map(now())); v.fit(false); mark(); } }), el('button', { className: 'line need', textContent: T('Salvar como conjunto'), onclick: () => saveSet([prop.trim(), text.trim()].filter(Boolean).join(': '), map(now())) })), el('div', { className: 'hits' }));
    box.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.key === 'Enter' && e.target.type === 'text') { e.preventDefault(); clearTimeout(timer); if (!hits.length) go(); else pick(e.shiftKey ? (cur < 0 ? now().length - 1 : cur - 1) : cur + 1); } });
    document.querySelector('#stage').append(box); v.padR = 342; inp.focus(); inp.select(); if (text || prop) go(); else draw();
  }
  function close() { run++; clearTimeout(timer); box?.remove(); box = null; v.padR = 0; v.setDim(false); }
  // Modelos mudaram ou a pessoa clicou em outra coisa: o destaque acompanha
  return { open, close, isOpen: () => !!box, toggle: () => (box ? close() : open()), changed: () => { if (!box) return; if (!v.models.size) { hits = []; close(); } else go(); }, touched: () => { if (box) paint3d(); } };
}
