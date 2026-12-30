// Nome dos arquivos a partir dos dados do desenho: projeto, revisão, número da folha e padrões
export const natural = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), undefined, { numeric: true, sensitivity: 'base' });
const lim = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s_.\-:/]+/g, ' ').trim().toLowerCase();
const PRE = '(?:n|no|nr|num|numero|number|cod|codice|codigo)?\\s?[º°o]?\\s?(?:d[aeo]l?|of|der)?\\s?', SUF = '\\s?(?:n|no|nr|num|numero|number|atual|current|attuale|cod|codice|codigo|id)?[º°o]?\\s?\\d?';
const TAGS = { num: ['folha|fl|fls|prancha|sheet|sht|foglio|tavola|tav|hoja|lamina|blatt|blattnr|feuille|planche|sheetno|sheetnumber'], rev: ['rev|revisao|revision|revisione|revnr|revno|indice|index|ind|edizione|emissao'], projeto: ['proj|projeto|projetto|progetto|project|projekt|proyecto|projet|projno|commessa|job|jobno|obra|contrato|ordine|os'] };
const RE = Object.fromEntries(Object.entries(TAGS).map(([k, [t]]) => [k, new RegExp(`^${PRE}(?:${t})${SUF}$`)]));
const bom = { num: v => v.length <= 24 && /\d/.test(v), rev: v => v.length <= 6 && !/^[-_.]+$/.test(v), projeto: v => v.length <= 80 && !/^[-_.]+$/.test(v) };
/** Procura o valor de um campo nos atributos do carimbo e, se não achar, no nome do arquivo */
export function adivinhar(campo, attrs, nome) {
  for (const [t, v] of Object.entries(attrs || {})) if (RE[campo].test(lim(t)) && bom[campo](v)) return { v, de: t }; const s = String(nome || '').replace(/\.[^.]+$/, '');
  const m = campo === 'rev' ? /(?:^|[^a-z])rev(?:is[aã]o|ision|isione)?[ ._-]*([A-Z]|\d{1,3}|[A-Z]\d{1,2})(?![A-Za-z0-9])/i.exec(s) : campo === 'num' ? /(?:^|[^a-z])(?:sheet|sht|folha|fl|foglio|tav(?:ola)?|prancha|hoja|blatt)[ ._-]*(\d{1,4}[A-Za-z]?)(?![A-Za-z0-9])/i.exec(s) : null; return m ? { v: m[1], de: '' } : null;
}
/** Textos dentro de uma área do carimbo, de cima para baixo. area: [x0,y0,x1,y1] em mm a partir do canto inferior direito */
export function naArea(texts, area) { const l = (texts || []).filter(([, x, y]) => x >= area[0] && x <= area[2] && y >= area[1] && y <= area[3]); l.sort((a, b) => (Math.abs(a[2] - b[2]) > 1.5 ? b[2] - a[2] : a[1] - b[1])); return l.map(t => t[0]).join(' ').trim().slice(0, 160); }
/** Preenche {campos}; um trecho [entre colchetes] some quando o campo dele está vazio */
export function montarNome(pat, get) {
  const put = s => { let vazio = false, tem = false; const r = s.replace(/\{([^{}]+)\}/g, (_, k) => { const v = get(k.trim()); tem = true; if (v === undefined || v === null || v === '') { vazio = true; return ''; } return String(v); }); return [r, tem && vazio]; };
  return put(pat.replace(/\[([^[\]]*)\]/g, (_, t) => { const [r, v] = put(t); return v ? '' : r.replace(/[{}]/g, ''); }))[0].replace(/\s+/g, ' ').trim();
}
export const limpo = s => String(s).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '').trim();
