// Procura um texto nas propriedades, dentro do processo que já tem os dados do arquivo
export const plain = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** q: { prop, val } já sem acentos; rows: [[nome, valor]]. Devolve até max pares que combinam */
export function combina(q, group, rows, out, max = 6) {
  for (const [a, b] of rows) {
    if (out.length >= max) return; const t = b && typeof b === 'object' ? (b.m !== undefined ? String(+b.m.toFixed(6)) : b.k || '') : String(b ?? ''); if (!t || (q.prop && !plain(a).includes(q.prop))) continue;
    if (q.val && !(q.exact ? plain(t).trim() === q.val : plain(t).includes(q.val))) continue; out.push([group, String(a), t]);
  }
}
/** sets: [{ sys, name, rows }] de uma peça */
export function acharEm(q, sets) { const out = []; for (const s of sets) if (!(s.sys && s.name === 'Dimensões gerais')) combina(q, s.sys ? '\u0001' + s.name : s.name, s.rows, out); return out; }
