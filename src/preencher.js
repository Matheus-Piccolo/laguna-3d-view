// Copiar para baixo como nas planilhas: a alça no canto da célula, arrastada, preenche as linhas vizinhas
import { T } from './idioma.js';
/** Continua a sequência do número no fim do texto: 01 → 02, "Folha 9" → "Folha 10" */
export function segue(v, n) { const m = /^(.*?)(\d+)(\D*)$/s.exec(v); if (!m) return v; const x = Number(m[2]) + n; return x < 0 || !Number.isSafeInteger(x) ? v : m[1] + String(x).padStart(m[2].length, '0') + m[3]; }
/** cols: índice da coluna → chave. aplica(chave, linhas, de, até, repetir) */
export function preencher({ root, H, cols, total, livre, aplica }) {
  const g = document.createElement('i'), fx = document.createElement('div'); g.className = 'puxa'; fx.className = 'faixa'; fx.hidden = true; let at = null, drag = null;
  const tb = () => root.querySelector('.tb'), dentro = () => tb()?.firstChild, some = () => { at = null; g.remove(); };
  function poe(c) {
    if (drag || !livre()) return; const ln = c?.closest?.('.tb .ln'); if (!ln) return; let x = c; while (x && x.parentNode !== ln) x = x.parentNode; const col = [...ln.children].indexOf(x), k = cols[col]; if (!k) { if (!ln.contains(document.activeElement)) some(); return; }
    at = { k, i: Math.round(parseFloat(ln.style.top) / H), x: x.offsetLeft, w: x.offsetWidth }; g.title = k === 'num' || k === 'nome' ? T('Arraste para baixo para preencher; o número continua a sequência e Ctrl repete igual. Clique duplo preenche até o fim.') : T('Arraste para copiar para as outras linhas. Clique duplo copia até o fim.'); poeG();
  }
  const poeG = () => { const d = dentro(); if (!at || !d || at.i >= total()) { g.remove(); return; } g.style.left = at.x + at.w - 6 + 'px'; g.style.top = (at.i + 1) * H - 8 + 'px'; if (g.parentNode !== d) d.append(g); if (drag && fx.parentNode !== d) d.append(fx); };
  root.addEventListener('pointerover', e => { if (e.target !== g && e.target.closest?.('.tb') && !root.querySelector('.tb input[type=text]:focus')) poe(e.target); }); root.addEventListener('focusin', e => { if (e.target.closest?.('.tb')) poe(e.target); });
  root.addEventListener('pointerleave', () => { if (!drag && !root.querySelector('.tb input[type=text]:focus')) some(); });
  const firma = () => { const a = document.activeElement; if (a && root.contains(a) && a.tagName === 'INPUT') a.blur(); };
  g.addEventListener('pointerdown', e => {
    if (e.button || !at) return; e.preventDefault(); e.stopPropagation(); const s = { ...at }; firma(); at = s; let y = e.clientY, fim = s.i, mexeu = false;
    drag = s; document.body.classList.add('enche'); const pinta = () => { const d = dentro(); if (!d) return; fim = Math.max(0, Math.min(total() - 1, Math.floor((y - d.getBoundingClientRect().top) / H))); const a = Math.min(s.i, fim), z = Math.max(s.i, fim); fx.hidden = false; fx.style.cssText = `left:${s.x - 2}px;width:${s.w + 4}px;top:${a * H}px;height:${(z - a + 1) * H - 1}px`; poeG(); };
    const rola = setInterval(() => { const b = tb(); if (!b) return; const r = b.getBoundingClientRect(), v = y > r.bottom - 24 ? 14 : y < r.top + 24 ? -14 : 0; if (v) { b.scrollTop += v; pinta(); } }, 30);
    const move = ev => { y = ev.clientY; mexeu = true; pinta(); }, solta = ev => { fecha(); if (mexeu && fim !== s.i) aplica(s.k, s.i, fim, ev.ctrlKey); }, esc = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); fecha(); } };
    const fecha = () => { clearInterval(rola); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', solta); window.removeEventListener('pointercancel', fecha); window.removeEventListener('keydown', esc, true); drag = null; fx.hidden = true; fx.remove(); document.body.classList.remove('enche'); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', solta); window.addEventListener('pointercancel', fecha); window.addEventListener('keydown', esc, true); poeG();
  });
  g.addEventListener('click', e => e.stopPropagation()); g.addEventListener('dblclick', e => { e.stopPropagation(); if (at && at.i < total() - 1) aplica(at.k, at.i, total() - 1, e.ctrlKey); });
  return { refaz: poeG };
}
/** Mudar a ordem arrastando pela alça: a linha só anda para cima e para baixo */
export function arrastaLinha(e, n, { H, quantas, total, comeca, solta }) {
  if (e.button) return; e.preventDefault(); const tb = n.closest('.tb'), dentro = () => tb.firstChild, y0 = e.clientY, dy = y0 - n.getBoundingClientRect().top; let y = y0, g = null, alvo = null, para = -1, rola = 0;
  const poe = () => {
    const r = tb.getBoundingClientRect(), v = y > r.bottom - 26 ? 12 : y < r.top + 26 ? -12 : 0; if (v) tb.scrollTop += v;
    const d = dentro(), t = y - d.getBoundingClientRect().top; para = Math.max(0, Math.min(total(), Math.round((t - dy + H / 2) / H))); if (g.parentNode !== d) d.append(alvo, g); g.style.top = Math.max(0, Math.min((total() - 1) * H, t - dy)) + 'px'; alvo.style.top = para * H - 1 + 'px';
  };
  const inicia = () => { comeca(); g = n.cloneNode(true); g.className = 'ln leva'; g.querySelectorAll('select').forEach((s, i) => { s.value = n.querySelectorAll('select')[i].value; }); const q = quantas(); if (q > 1) { const c = document.createElement('b'); c.className = 'qt'; c.textContent = q; g.append(c); } alvo = document.createElement('div'); alvo.className = 'alvo'; document.body.classList.add('leva'); rola = setInterval(poe, 30); };
  const move = ev => { y = ev.clientY; if (!g) { if (Math.abs(y - y0) < 4) return; inicia(); } poe(); }, fim = () => { clearInterval(rola); g?.remove(); alvo?.remove(); document.body.classList.remove('leva'); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', fim); window.removeEventListener('keydown', esc, true); }, up = () => { const ok = !!g; fim(); if (ok) solta(para); }, esc = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); fim(); } };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', fim); window.addEventListener('keydown', esc, true);
}
