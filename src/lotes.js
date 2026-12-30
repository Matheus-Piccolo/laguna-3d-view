// Divide um modelo em lotes seguindo a árvore do projeto original: nenhum galho é cortado se couber inteiro, e nenhuma peça é partida
/** tree: { id, c }; has(id): a peça sai na exportação; tris(id): triângulos; label(id): nome. Devolve a árvore só com o que sai, já pesada */
export function podar(tree, has, tris, label, rest = []) {
  const seen = new Set(), go = t => { const c = []; for (const k of t.c) { const n = go(k); if (n) c.push(n); } const own = has(t.id) && !seen.has(t.id); if (own) seen.add(t.id); if (!own && !c.length) return null; const w = (own ? tris(t.id) + 40 : 0) + c.reduce((s, k) => s + k.w, 0); return { id: t.id, own, c, w, name: label(t.id) || '' }; };
  const root = go(tree) || { id: 0, own: false, c: [], w: 0, name: '' }; for (const id of rest) if (!seen.has(id)) { const w = tris(id) + 40; root.c.push({ id, own: true, c: [], w, name: label(id) || '' }); root.w += w; }
  return root;
}
// Desce enquanto só há um galho: é ali que o projeto começa a se dividir
const start = root => { let n = root; while (!n.own && n.c.length === 1 && n.c[0].c.length) n = n.c[0]; return n; };
/** Segmentos de um nível da árvore (1 = primeira divisão) */
export function nivel(root, k) { let l = [start(root)]; for (let i = 0; i < k; i++) { const next = []; let deeper = false; for (const n of l) if (n.c.length) { if (n.own) next.push({ ...n, c: [], w: n.w - n.c.reduce((s, x) => s + x.w, 0) }); next.push(...n.c); deeper = true; } else next.push(n); if (!deeper) break; l = next; } return l; }
export const pecas = (nodes, out = []) => { const go = n => { if (n.own) out.push(n.id); n.c.forEach(go); }; nodes.forEach(go); return out; };
const kids = n => [...(n.own ? [{ ...n, c: [], w: n.w - n.c.reduce((s, x) => s + x.w, 0) }] : []), ...n.c];
/**
 * segs: segmentos em ordem; max: bytes; ratio: bytes por unidade de peso (estimativa inicial); juntar: segmentos pequenos dividem um arquivo
 * write(nodes, limite, numero, ficou) grava um lote; devolve bytes, null se passou do limite ou false se foi só para medir; ficou(bytes) decide se o arquivo vale
 */
export async function lotes(segs, { max, ratio, juntar, write, onDone = () => {} }) {
  const goal = max * .93, out = []; let r = ratio, tuned = false, i = 0, N = 0, over = 0;
  const learn = (size, w) => { const now = size / w; r = tuned ? Math.max(now, (r + now) / 2) : now; r *= 1.03; tuned = true; };
  // Primeiro arquivo muito menor que o limite: serve só para medir, e é refeito maior
  const keep = (w, more) => size => { if (!tuned && more && size < max * .45) { learn(size, w); return false; } return true; };
  const take = (l, from, cap = Infinity) => { const p = []; let w = 0; for (let j = from; j < l.length && p.length < cap; j++) { if (p.length && (w + l[j].w) * r > goal) break; p.push(l[j]); w += l[j].w; } return [p, w]; };
  const done = (nodes, size, no) => { out.push({ no, nodes, size }); onDone(nodes, size); };
  while (i < segs.length) {
    const [p, w] = take(segs, i, juntar ? Infinity : 1); if (!(p.length === 1 && w * r > goal && kids(p[0]).length > 1)) {
      const size = await write(p, max, `${N + 1}.1`, keep(w, juntar && i + p.length < segs.length)); if (size === false) continue;
      if (size !== null) { N++; learn(size, w); done(p, size, `${N}.1`); i += p.length; continue; }
      r = Math.max(r * 1.5, max / w); tuned = true; if (p.length > 1) continue;
    }
    // Segmento maior que o limite: entra nos galhos dele, em ordem
    N++; let part = 0, U = kids(p[0]); if (U.length < 2 && !U[0]?.c.length) U = [{ ...p[0], alone: true }];
    while (U.length) {
      const [q, w2] = take(U, 0), one = q.length === 1 ? q[0] : null; if (one && !one.alone && w2 * r > goal && one.c.length) { U.splice(0, 1, ...kids(one)); continue; }
      const last = one && (one.alone || !one.c.length), size = await write(q, last ? Infinity : max, `${N}.${part + 1}`, keep(w2, q.length < U.length && !last)); if (size === false) continue;
      if (size === null) { r = Math.max(r * 1.5, max / w2); tuned = true; if (one) U.splice(0, 1, ...kids(one)); continue; }
      if (last && size > max) over++; learn(size, w2); part++; done(q, size, `${N}.${part}`); U.splice(0, q.length);
    }
    i++;
  }
  return { files: out, over };
}
