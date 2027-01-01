// Larguras que a pessoa ajusta arrastando: painéis laterais e colunas das listas
import { T } from './idioma.js';
const le = k => { try { return JSON.parse(localStorage.getItem('larg-' + k)); } catch { return null; } };
const grava = (k, v) => { try { v === null ? localStorage.removeItem('larg-' + k) : localStorage.setItem('larg-' + k, JSON.stringify(v)); } catch { /* vale só para esta sessão */ } };
function arrasta(e, move, fim) {
  if (e.button) return; e.preventDefault(); e.stopPropagation(); const g = e.currentTarget, x0 = e.clientX; g.setPointerCapture(e.pointerId); g.classList.add('ativa'); document.body.classList.add('larg');
  const m = ev => move(ev.clientX - x0), f = () => { g.removeEventListener('pointermove', m); g.classList.remove('ativa'); document.body.classList.remove('larg'); fim?.(); };
  g.addEventListener('pointermove', m); g.addEventListener('lostpointercapture', f, { once: true });
}
/** Barra entre um painel e o meio da janela. lado: 1 se o painel fica à esquerda dela, -1 se fica à direita */
export function divisoria(painel, chave, lado, fim) {
  const d = document.createElement('div'), poe = w => { const max = Math.max(220, innerWidth * .45); painel.style.width = w ? Math.round(Math.min(max, Math.max(200, w))) + 'px' : ''; }, larg = () => painel.getBoundingClientRect().width, guarda = () => { grava(chave, painel.style.width ? parseInt(painel.style.width, 10) : null); fim?.(); };
  d.className = 'divi'; d.tabIndex = 0; d.setAttribute('role', 'separator'); d.setAttribute('aria-orientation', 'vertical'); d.title = d.ariaLabel = T('Arraste para ajustar a largura. Clique duplo volta ao tamanho padrão.');
  d.onpointerdown = e => { if (painel.classList.contains('rec')) return; const w = larg(); arrasta(e, dx => poe(w + dx * lado), guarda); }; d.ondblclick = () => { poe(0); guarda(); };
  d.onkeydown = e => { const s = { ArrowLeft: -16, ArrowRight: 16 }[e.key]; if (!s || painel.classList.contains('rec')) return; e.preventDefault(); e.stopPropagation(); poe(larg() + s * lado); guarda(); };
  // Recolher: o painel sai do lugar sem perder a largura, a aba aberta nem a posição da lista
  const b = document.createElement('button'); b.className = 'recolhe ' + (lado > 0 ? 'e' : 'd'); b.type = 'button'; b.onpointerdown = b.ondblclick = e => e.stopPropagation(); b.onkeydown = e => { if (/^Arrow| $|Enter/.test(e.key)) e.stopPropagation(); };
  const fecha = (on, salva = true) => { painel.classList.toggle('rec', on); d.classList.toggle('fechada', on); b.textContent = on === lado > 0 ? '\u203a' : '\u2039'; b.title = b.ariaLabel = on ? T('Mostrar o painel') : T('Recolher o painel'); b.setAttribute('aria-expanded', String(!on)); if (salva) { grava('rec-' + chave, on || null); fim?.(); } };
  b.onclick = e => { e.stopPropagation(); fecha(!painel.classList.contains('rec')); }; painel.abre = () => { if (painel.classList.contains('rec')) fecha(false); }; d.append(b);
  poe(le(chave)); fecha(!!le('rec-' + chave), false); return d;
}
/** Alças nas divisões do cabeçalho de uma lista. A última coluna ocupa a sobra */
export function colunas(tab, chave) {
  const cab = tab.querySelector('.ln.cab'), n = cab.children.length, vale = c => Array.isArray(c) && c.length === n && c.every(x => x > 0), MIN = i => (i < 2 ? 30 : 44);
  const poe = c => { if (!c) { tab.style.removeProperty('--cols'); tab.style.removeProperty('--min'); return; } tab.style.setProperty('--cols', c.slice(0, -1).map(x => x + 'px').join(' ') + ' minmax(90px,1fr)'); tab.style.setProperty('--min', c.slice(0, -1).reduce((a, x) => a + x + 7, 0) + 110 + 'px'); };
  let c = le(chave); if (!vale(c)) c = null; poe(c); const mede = () => c || [...cab.children].slice(0, n).map(x => Math.round(x.getBoundingClientRect().width));
  cab.lastElementChild.style.gridColumn = n; [...cab.children].slice(0, -1).forEach((cel, i) => {
    cel.style.gridColumn = i + 1; const g = document.createElement('i'); g.className = 'alca'; g.style.gridColumn = i + 1; g.title = T('Arraste para ajustar a largura. Clique duplo ajusta ao texto.');
    g.onclick = e => e.stopPropagation();
    g.onpointerdown = e => { c = mede().slice(); const w = c[i]; arrasta(e, dx => { c[i] = Math.max(MIN(i), Math.round(w + dx)); poe(c); }, () => grava(chave, c)); };
    g.ondblclick = () => { c = mede().slice(); c[i] = MIN(i); poe(c); let w = cel.scrollWidth; for (const l of tab.querySelectorAll('.tb .ln')) { const x = l.children[i]; if (!x) continue; const s = x.querySelector('select'); if (s) { const m = document.createElement('span'); m.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font:' + getComputedStyle(s).font; m.textContent = s.selectedOptions[0]?.textContent || ''; l.append(m); w = Math.max(w, m.offsetWidth + 56); m.remove(); } else w = Math.max(w, x.scrollWidth); } c[i] = Math.min(900, w + 10); poe(c); grava(chave, c); };
    cab.append(g);
  });
}
/** Campo de busca com alça na ponta direita: arrastar muda a largura, clique duplo volta ao padrão */
export function alargavel(campo, chave, min = 110, max = 900) {
  const cx = document.createElement('span'), g = document.createElement('i'), poe = w => { cx.style.width = w ? Math.round(Math.max(min, Math.min(max, w))) + 'px' : ''; }; cx.className = 'alarga'; g.title = T('Arraste para ajustar a largura. Clique duplo volta ao tamanho padrão.');
  g.onpointerdown = e => { const w = cx.getBoundingClientRect().width; arrasta(e, dx => poe(w + dx), () => grava(chave, parseInt(cx.style.width, 10) || null)); }; g.ondblclick = () => { poe(0); grava(chave, null); };
  poe(le(chave)); cx.append(campo, g); return cx;
}
