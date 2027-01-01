// Material que o STEP declara para cada produto: Map(nome do produto -> nome do material)
import { split } from './juntar.js';
const one = s => +((/#(\d+)/.exec(s || '') || [])[1] || 0), str = s => (s && s[0] === "'" ? s.slice(1, -1).replace(/''/g, "'").trim() : '');
export function materiaisStep(f) {
  const out = new Map(), ruim = new Set(), arg = id => { const i = f.at.get(id); return i === undefined ? null : split(f.raw(i)); }, tipo = id => f.types[f.at.get(id)] || '', props = new Map(), rel = [], des = [];
  f.types.forEach((t, i) => { if (t === 'PROPERTY_DEFINITION') { const a = split(f.raw(i)); if (/material/i.test(a[0]) && !/density|densi/i.test(a[1])) props.set(f.ids[i], one(a[2])); } else if (t === 'PROPERTY_DEFINITION_REPRESENTATION') rel.push(i); else if (t === 'MATERIAL_DESIGNATION') des.push(i); });
  const produto = (id, n = 0) => { const a = arg(id), t = tipo(id); if (!a || n > 5) return ''; if (t === 'PRODUCT') return str(a[1]) || str(a[0]); if (/^PRODUCT_DEFINITION_SHAPE|^PROPERTY_DEFINITION/.test(t)) return produto(one(a[2]), n + 1); if (/^PRODUCT_DEFINITION/.test(t)) return produto(one(a[2]), n + 1); return ''; };
  const poe = (alvo, m) => { const p = produto(alvo); if (!p || !m || ruim.has(p)) return; if (out.has(p) && out.get(p) !== m) { ruim.add(p); out.delete(p); } else out.set(p, m); };
  if (props.size) for (const i of rel) { const a = split(f.raw(i)), alvo = props.get(one(a[0])); if (!alvo) continue; const r = arg(one(a[1])); if (!r || /densi/i.test(r[0])) continue; for (const x of (r[1] || '').matchAll(/#(\d+)/g)) { if (tipo(+x[1]) !== 'DESCRIPTIVE_REPRESENTATION_ITEM') continue; const q = arg(+x[1]), nome = str(q[0]), desc = str(q[1]); const m = nome && !/^(material|name|material name|nome)$/i.test(nome) ? nome : desc; if (m) { poe(alvo, m); break; } } }
  for (const i of des) { const a = split(f.raw(i)); for (const x of (a[1] || '').matchAll(/#(\d+)/g)) poe(+x[1], str(a[0])); }
  return out;
}
