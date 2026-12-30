// Painel único para mostrar ou esconder o que foi anotado: comentários (por tipo), piquetes, pontos, linhas infinitas e medidas
import { TIPOS } from './revisao.js';
export function mostra({ v, el, T, menu, mark, depois }) {
  const O = () => (v.oculto ||= new Set()), N = () => (v.tiposOff ||= new Set()), kinds = Object.keys(TIPOS);
  const G = [['piquete', 'Piquetes'], ['ponto', 'Pontos'], ['eixo', 'Linhas infinitas'], ['medida', 'Medidas']];
  const conta = k => (k === 'medida' ? v.measures.length : v.marks.filter(m => m.kind === k).length), algum = () => O().size > 0 || !!v.hideNotes || N().size > 0;
  const abre = at => {
    menu(at, []); const m = document.querySelector('.menu'); m.classList.add('mostra'); m.onclick = e => e.stopPropagation();
    const linha = (t, on, fn, n, cls = '', meio = false) => { const c = el('input', { type: 'checkbox', checked: on, onchange: () => { fn(c.checked); muda(); } }); c.indeterminate = meio; return el('label', { className: cls + (n === 0 ? ' zero' : '') }, c, ...(Array.isArray(t) ? t : [el('span', { textContent: t })]), n === undefined ? null : el('small', { textContent: String(n) })); };
    const tudo = on => { O().clear(); N().clear(); v.hideNotes = !on; if (!on) for (const [k] of G) O().add(k); };
    const pinta = () => { const off = algum(), nada = v.hideNotes && G.every(([k]) => O().has(k)); m.replaceChildren(el('b', { textContent: T('Mostrar na tela') }), linha(T('Tudo'), !off, tudo, undefined, 'tudo', off && !nada),
      ...G.map(([k, t]) => linha(T(t), !O().has(k), on => (on ? O().delete(k) : O().add(k)), conta(k))),
      linha(T('Comentários'), !v.hideNotes && !N().size, on => { v.hideNotes = !on; N().clear(); }, v.notes.length, '', !v.hideNotes && N().size > 0),
      ...kinds.map(k => linha([el('i', { className: 'rv', style: `background:${TIPOS[k][0]}`, textContent: TIPOS[k][1] }), el('span', { textContent: T(TIPOS[k][2]) })], !v.hideNotes && !N().has(k), on => { if (v.hideNotes) { v.hideNotes = false; for (const x of kinds) N().add(x); } on ? N().delete(k) : N().add(k); if (N().size === kinds.length) { v.hideNotes = true; N().clear(); } }, v.notes.filter(n => n.kind === k).length, 'sub'))); };
    const muda = () => { v.redraw(); mark(); depois(); pinta(); };
    pinta(); const r = at.getBoundingClientRect(), q = m.getBoundingClientRect(); if (q.bottom > innerHeight - 4) m.style.top = Math.max(4, innerHeight - q.height - 6) + 'px'; if (q.right > innerWidth - 4) { m.style.right = 'auto'; m.style.left = Math.max(4, Math.min(r.left, innerWidth - q.width - 6)) + 'px'; }
  };
  // Começou a criar algo que estava escondido: esse tipo volta a aparecer
  const usa = t => { const k = /^(ponto|piquete|eixo)$/.test(t) ? t : /^(dist|ang|coord|poli|area|menos|volume|raio|linhas|objeto|rapida)$/.test(t) ? 'medida' : ''; if (k && O().delete(k)) { v.redraw(); depois(); } };
  const state = () => (algum() ? { o: [...O()], n: !!v.hideNotes, t: [...N()] } : undefined), restore = d => { v.oculto = new Set((d?.o || []).filter(k => G.some(g => g[0] === k))); v.tiposOff = new Set((d?.t || []).filter(k => TIPOS[k])); v.hideNotes = !!d?.n; };
  return { abre, algum, usa, state, restore };
}
