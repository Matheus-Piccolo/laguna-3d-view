// Cada peça selecionável é o elemento do projeto, ou a folha quando não há elemento. A mesma regra serve para mostrar e para gravar
export function pecasNav(top, frags, geo) {
  const list = [null], walk = (n, up) => { const k = { id: list.length, n, up, kids: [] }; list.push(k); for (const c of n.kids || []) k.kids.push(walk(c, k)); return k; }, tops = (top || []).map(n => walk(n, null));
  const leafOf = new Map(), solid = f => { const k = geo.kind(f.rec); return k === 94 || k === 96 || k === 104 || k === 105; }, used = new Set(); for (const f of frags) if (solid(f)) used.add(f.seq);
  const loose = k => { let c = 0; for (const q of k.kids) if (!q.n.x) c += q.kids.length ? loose(q) : used.has(q.id) ? 1 : 0; return c; };
  const assign = (k, e) => { if (k.n.x && (!k.kids.length || loose(k) <= 60)) e = k; else if (k.n.x) e = null; if (!k.kids.length) { if (used.has(k.id)) leafOf.set(k.id, e || k); } for (const c of k.kids) assign(c, e); }; tops.forEach(k => assign(k, null));
  return { list, tops, leafOf, solid, used };
}
