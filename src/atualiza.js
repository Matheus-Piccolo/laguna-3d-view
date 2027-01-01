// Avisos de versão nova: mostra o que mudou e baixa só o pacote pequeno
export function atualiza({ el, T, nf, toast, host }) {
  const A = window.pc.atu; let cx = null, e = null; const some = () => { cx?.remove(); cx = null; }, mb = n => nf(n / 1e6, n < 1e7 ? 1 : 0) + ' MB', bt = (t, f, c = 'line') => el('button', { type: 'button', className: c, textContent: t, onclick: f });
  const mostra = (...x) => { some(); cx = el('div', { id: 'atu', role: 'status' }, ...x); host.append(cx); };
  const erro = x => (/HTTP 404/.test(x) ? T('Ainda não há atualização publicada para esta forma de instalar.') : /assinatura|assinado|dados/.test(x) ? T('O pacote baixado não confere com a assinatura do autor e foi descartado.') : T('Não foi possível falar com o GitHub. Verifique a internet e tente de novo.'));
  function pinta() {
    if (e?.pronta) { mostra(el('b', { textContent: T('Atualização pronta') }), el('p', { textContent: T('Ela entra quando o programa abrir de novo. Se houver projeto sem salvar, o programa pergunta antes de fechar.') }), el('div', { className: 'btns' }, bt(T('Reiniciar agora'), () => A.reinicia(), 'primary'), bt(T('Depois'), some))); return; }
    if (!e?.nova) { some(); return; } A.vista(); const n = e.nova, L = String(n.notas || '').split('\n').map(x => x.replace(/^- /, '').trim()).filter(Boolean);
    mostra(el('b', { textContent: T('Versão {0} disponível', n.versao) }), el('p', { textContent: T('Você está na {0}. O download tem {1}.', e.versao, mb(n.tamanho)) + (n.inteira ? ' ' + T('Desta vez vai o instalador completo.') : '') }), L.length ? el('details', {}, el('summary', { textContent: T('O que mudou') }), el('ul', {}, ...L.map(t => el('li', { textContent: t })))) : null, el('div', { className: 'btns' }, bt(T('Atualizar'), baixa, 'primary'), bt(T('Depois'), () => { some(); A.depois(); })));
  }
  async function baixa() {
    let parou = false; const i = el('i'), t = el('span', { textContent: '0%' }); mostra(el('b', { textContent: T('Baixando a atualização…') }), el('div', { className: 'bar' }, i), el('div', { className: 'btns' }, t, bt(T('Parar'), () => { parou = true; A.para(); }))); anda = p => { i.style.width = p * 100 + '%'; t.textContent = Math.round(p * 100) + '%'; };
    try { e = await A.baixa(); pinta(); } catch (x) { if (parou) { pinta(); return; } some(); toast(erro(String(x?.message || x)), true); }
  }
  let anda = () => {}; A.aoAndar(p => anda(p)); A.aoSaber(x => { e = x; if (!cx) pinta(); });
  // Na janela "Sobre": ligar, desligar e procurar na hora
  async function sobre() {
    const s = await A.estado(); if (!s.pode) return null; const st = el('span', { className: 'note' });
    return el('div', { className: 'atu' }, el('label', {}, el('input', { type: 'checkbox', checked: s.quer === true, onchange: x => { A.quer(x.target.checked); } }), T('Avisar quando houver versão nova')), el('span', { className: 'note', textContent: T('O programa pergunta ao GitHub, no máximo uma vez por dia, qual é a última versão. Nenhum arquivo ou dado seu é enviado. O GitHub conta essas consultas, sem dizer quem fez, e vê o endereço de internet, como qualquer site.') }), el('button', { className: 'line', textContent: T('Procurar agora'), onclick: async x => { x.target.disabled = true; st.textContent = T('Procurando…'); try { e = await A.procura(); st.textContent = e.nova || e.pronta ? '' : T('Você já está na versão mais nova.'); if (e.nova || e.pronta) { document.querySelector('dialog[open]')?.close(); pinta(); } } catch (y) { st.textContent = erro(String(y?.message || y)); } x.target.disabled = false; } }), st);
  }
  (async () => { e = await A.estado(); if (e.pode && (e.pronta || (e.nova && e.avisar))) pinta(); })();
  return { sobre };
}
