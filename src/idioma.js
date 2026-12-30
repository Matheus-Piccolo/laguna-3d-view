// Textos da interface. A chave é o texto em português; idiomas.json traz italiano, inglês, espanhol, alemão e francês.
import DIC from './idiomas.json';

export const LANGS = { pt: ['Português', 'pt-BR'], it: ['Italiano', 'it-IT'], en: ['English', 'en-GB'], es: ['Español', 'es-ES'], de: ['Deutsch', 'de-DE'], fr: ['Français', 'fr-FR'] };
const COL = { it: 0, en: 1, es: 2, de: 3, fr: 4 };
let cur = 'pt';
export const lang = () => cur, loc = () => LANGS[cur][1];
export const setLang = l => { if (LANGS[l]) cur = l; };
export const fill = (s, a) => s.replace(/\{(\d)\}/g, (_, i) => a[i]);
export const missing = new Set(); // usado nos testes
export function T(k, ...a) {
  const e = DIC[k]; if (!e) missing.add(k);
  const s = cur === 'pt' || !e ? k : e[COL[cur]]; return a.length ? fill(s, a) : s;
}
// Um texto num idioma escolhido, diferente do da tela
export const em = (l, k) => (l === 'pt' || !DIC[k] || !(l in COL) ? k : DIC[k][COL[l]]);
export const N = n => n.toLocaleString(loc());
export const P = (n, one, many) => `${N(n)} ${T(n === 1 ? one : many)}`;
// Erros vindos dos leitores: "chave\u0001parâmetro\u0001parâmetro"
export const E = (k, ...a) => new Error([k, ...a].join('\u0001'));
export function errText(e) {
  const [k, ...a] = String((e && e.message) || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '').split('\u0001');
  return k in DIC ? T(k, ...a) : k;
}
