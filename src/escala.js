// Escalar um modelo inteiro: por fator, por tamanho final ou por uma medida conhecida
import { letra } from './eixos.js';
export function escala(ctx) {
  const { v, el, T, toast, unit, fmtM, nf, apply } = ctx, tidy = x => Number(x.toPrecision(10)); let last = null;
  const read = s => { s = String(s).trim().replace(/\s/g, ''); if (/,/.test(s) && /\./.test(s)) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, ''); else s = s.replace(',', '.'); const m = /^([\d.eE+-]+)\/([\d.eE+-]+)$/.exec(s), n = m ? m[1] / m[2] : Number(s); return n > 0 && Number.isFinite(n) ? n : null; };
  /** measured: distância em metros entre dois pontos clicados */
  function open(m, measured) {
    if (document.querySelector('dialog[open]')) return; const S = v.modelBox(m).getSize(v.pivot.clone()).toArray(), u = unit(); let k = null, keep = last?.keep || 'base';
    const show = x => (Math.abs(x) >= 1e6 || Math.abs(x) < 1e-3 ? x.toPrecision(6) : String(+x.toFixed(4))).replace('.', nf(1.5, 1)[1]), msg = el('p', { className: 'note' });
    const fator = el('input', { type: 'text', inputMode: 'decimal', value: '1', ariaLabel: T('Fator'), oninput: e => set(read(e.target.value), fator) });
    const dims = S.map((s, i) => el('input', { type: 'text', inputMode: 'decimal', value: show(s * u.f), disabled: !(s > 1e-9), ariaLabel: T('Tamanho em {0}', letra(i)), oninput: e => { const n = read(e.target.value); set(n && n / u.f / s, dims[i]); } }));
    const real = measured ? el('input', { type: 'text', inputMode: 'decimal', value: show(measured * u.f), ariaLabel: T('Medida real'), oninput: e => { const n = read(e.target.value); set(n && n / u.f / measured, real); } }) : null;
    const go = el('button', { type: 'button', className: 'primary', textContent: T('Aplicar'), disabled: true, onclick: async () => { const f = k; go.disabled = no.disabled = true; msg.textContent = T('Escalando…'); await new Promise(r => setTimeout(r, 30)); try { await apply(m, m.scale * f, keep); d.close(); toast(T('"{0}" agora tem {1} no maior lado. Ctrl+Z desfaz.', m.name, fmtM(Math.max(...S) * f))); } catch (e) { msg.textContent = String(e.message || e); no.disabled = false; } } });
    const no = el('button', { type: 'button', className: 'line', textContent: T('Cancelar'), onclick: () => d.close() });
    function set(x, from) {
      k = x && x > 1e-9 && x < 1e9 ? x : null; const f = k ?? 1; if (from !== fator) fator.value = show(tidy(f)); dims.forEach((e, i) => { if (from !== e) e.value = show(S[i] * f * u.f); }); if (real && from !== real) real.value = show(measured * f * u.f);
      go.disabled = !k || Math.abs(k - 1) < 1e-9; msg.textContent = !k ? T('Digite um número maior que zero.') : T('Maior lado: {0} → {1}', fmtM(Math.max(...S)), fmtM(Math.max(...S) * k));
    }
    const quick = [[1000, '× 1000', ''], [304.8, '× 304,8', ''], [25.4, '× 25,4', ''], [10, '× 10', ''], [.1, '÷ 10', ''], [1 / 25.4, '÷ 25,4', ''], [1 / 304.8, '÷ 304,8', ''], [.001, '÷ 1000', '']].map(([x, t]) => el('button', { type: 'button', className: 'line', textContent: t.replace(',', nf(1.5, 1)[1]), onclick: () => set(x) }));
    const rad = (val, t) => el('label', {}, el('input', { type: 'radio', name: 'keep', checked: keep === val, onchange: () => { keep = val; last = { keep }; } }), el('span', { textContent: t })), fld = (t, x, s) => el('label', { className: 'fld' }, el('span', { textContent: t }), x, s ? el('small', { textContent: s }) : null);
    const d = el('dialog', { className: 'escala' }, el('h2', { textContent: T('Escalar modelo') }), el('p', { className: 'note file', textContent: m.name, title: m.name }),
      fld(T('Fator'), fator), el('div', { className: 'btns quick' }, ...quick), el('h3', { textContent: T('Ou o tamanho final') }), ...dims.map((e, i) => fld(letra(i), e, u.name)),
      el('h3', { textContent: T('Ou por uma medida conhecida') }), real ? fld(T('Medida real'), real, u.name) : el('div', { className: 'btns' }, el('button', { type: 'button', className: 'line', textContent: T('Medir dois pontos no modelo'), onclick: () => { last = { keep, id: m.id }; d.close(); v.setTool('escala'); } })), real ? el('p', { className: 'note', textContent: T('Medido no modelo: {0}. Digite quanto essa medida deve ter.', fmtM(measured)) }) : null,
      el('h3', { textContent: T('O que fica parado') }), rad('base', T('O centro da base do modelo')), rad('origem', T('A origem do arquivo (melhor para corrigir unidade)')), msg,
      el('div', { className: 'btns end' }, Math.abs(m.scale - 1) > 1e-9 ? el('button', { type: 'button', className: 'line', textContent: T('Voltar ao tamanho original'), onclick: () => set(1 / m.scale) }) : null, no, go));
    d.oncancel = e => { if (no.disabled) e.preventDefault(); }; d.onclose = () => d.remove(); document.body.append(d); d.showModal(); (real || fator).focus(); (real || fator).select(); if (!real) msg.textContent = T('Maior lado: {0}', fmtM(Math.max(...S)));
  }
  v.on.scalepts = (m, dist) => { v.setTool('select'); const t = v.models.get(last?.id) || m; if (dist > 1e-7) open(t, dist); };
  return { open };
}
