// Lê peças e montagens do SolidWorks (2015 em diante) sem o SolidWorks: usa a malha de tela que ele grava no arquivo.
// Fatos do formato: projeto cadmpeg (docs/formats/sldprt.md, CC BY 4.0) e sldprt-export (MIT). As cores por face foram decifradas aqui.
import { inflateSync } from 'fflate';

const T32 = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = T32[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
const u16 = (b, p) => b[p] | b[p + 1] << 8, u32 = (b, p) => (b[p] | b[p + 1] << 8 | b[p + 2] << 16 | b[p + 3] << 24) >>> 0;
const utf16 = new TextDecoder('utf-16le'), utf8 = new TextDecoder(), latin = new TextDecoder('latin1');
const acha = (b, s, p = 0, fim = b.length) => { fora: while ((p = b.indexOf(s[0], p)) >= 0 && p + s.length <= fim) { for (let i = 1; i < s.length; i++) if (b[p + i] !== s[i]) { p++; continue fora; } return p; } return -1; };
const asc = s => Uint8Array.from(s, c => c.charCodeAt(0));
export const erro = (m, x) => Object.assign(new Error(m), x);

/** Índice dos blocos comprimidos; o conteúdo só é aberto quando alguém pede, e é conferido pelo CRC */
export function abrir(b) {
  if (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) throw erro('este arquivo é de uma versão do SolidWorks anterior a 2015. Abra e salve no SolidWorks atual, ou exporte em STEP.');
  const m = new Map(), SIG = [0x14, 0, 6, 0, 8, 0]; let p = 0;
  while ((p = acha(b, SIG, p)) >= 0) {
    const c = u32(b, p + 14), u = u32(b, p + 18), n = u32(b, p + 22), a = p + 26 + n; if (p + 26 > b.length || !n || n > 4096 || a + c > b.length || !u) { p++; continue; }
    const nome = utf8.decode(b.slice(p + 26, a).map(x => x >> 4 | (x & 15) << 4)).replace(/\0/g, ''); if (!/^[^\x00-\x1f\ufffd]+$/.test(nome)) { p++; continue; }
    if (!m.has(nome)) m.set(nome, []); m.get(nome).push([a, c, u, u32(b, p + 10)]); p = a;
  }
  if (!m.size) throw erro('o conteúdo não é de um arquivo SolidWorks válido.');
  const abre = nome => { for (const [a, c, u, crc] of m.get(nome) || []) { try { const d = inflateSync(b.subarray(a, a + c), { out: new Uint8Array(u) }); if (crc32(d) === crc) return d; } catch { /* tenta a próxima cópia */ } } return null; };
  const v = [...m.keys()].map(k => /^_MO_VERSION_(\d+)\//.exec(k)).filter(Boolean).map(x => +x[1]).sort((a, b) => b - a)[0] || 0;
  let config = ''; { const f = abre('swXmlContents/Features'); if (f) for (const x of utf8.decode(f).matchAll(/<swConfiguration\s[^>]*>/g)) if (/swMostRecentConfiguration="YES"/.test(x[0])) config = xmlEnt(/swName="([^"]*)"/.exec(x[0])?.[1] || ''); }
  return { abre, config, nomes: [...m.keys()], ano: v ? Math.floor(v / 1000) + 2007 : 0 };
}

/* ---------- malhas de tela ---------- */
const DESC = [[4, 8], [12, 100], [12, 100], [4, 8], [4, 8], [1, 8]], INI = [4, 0, 0, 0, 8, 0, 0, 0, 2, 0, 0, 0];
function tabela(b, at) {
  let p = at; const o = [];
  for (const [s, k] of DESC) {
    const n = p + 16 > b.length || u32(b, p) !== s || u32(b, p + 4) !== k || u32(b, p + 8) !== 2 ? -1 : u32(b, p + 12);
    if (n < 0 || p + 16 + n * s > b.length) { if (o.length < 3) return null; o.length = 3; break; } o.push([p + 16, n]); p += 16 + n * s; // os três últimos são opcionais
  }
  if (o.length === 3) p = o[2][0] + 12 * o[2][1];
  const nt = o[0][1]; if (!nt || o[2][1] && o[2][1] !== o[1][1]) return null;
  let t = 0; for (let i = 0; i < nt; i++) { const n = u32(b, o[0][0] + 4 * i); if (n < 3) return null; t += n; }
  return t === o[1][1] ? { at, fim: p, o, nt, nv: t } : null;
}
function tabelas(b, p, fim, max = Infinity) { const l = []; while (l.length < max && (p = acha(b, INI, p, fim)) >= 0) { const t = tabela(b, p); if (!t || t.fim > fim) { p++; continue; } l.push(t); p = t.fim; } return l; }
/** Aparências gravadas entre duas posições: [{ p, cor, alfa, nivel }]; nível 1 é a da face, como o SolidWorks mostra; CORPO é a do corpo inteiro */
const CORPO = 0xffffffff;
function aparencias(b, p, fim) {
  const o = [], M = [0xff, 0xfe, 0xff], dv = new DataView(b.buffer, b.byteOffset, b.byteLength), ini = p, fimS = q => (b[q] === 255 && b[q + 1] === 254 && b[q + 2] === 255 && b[q + 3] < 255 ? q + 4 + 2 * b[q + 3] : -1);
  while ((p = acha(b, M, p, fim)) >= 0) {
    const q = fimS(p), r = q < 0 ? -1 : fimS(q), a = p - 12; p += 3; if (r < 0 || a < ini || b[a + 3] || b[a + 11] || r + 48 > b.length) continue;
    const f = [0, 1, 2, 3, 4, 5].map(i => dv.getFloat64(r + 8 * i, true)); if (!f.every(x => x >= 0 && x <= 1) || f[0] + f[1] < .001) continue;
    o.push({ p: a, fim: r, cor: [b[a], b[a + 1], b[a + 2]], alfa: 1 - f[4], nivel: a > 32 ? u32(b, latin.decode(b.subarray(a - 20, a)) === 'moVisualProperties_c' ? a - 30 : a - 6) : 0 }); p = r;
  }
  // Aparência da biblioteca (alumínio polido, plástico…): a cor mostrada é a dela, gravada depois do nome
  o.forEach((x, i) => { const F = o[i + 1]?.p || Math.min(fim, x.fim + 1500); let q = x.fim; while ((q = acha(b, M, q, F)) >= 0) { const r = fimS(q); if (r > q + 6) { const v = r + 9 < b.length ? dv.getFloat32(r + 5, true) : 0; if (b[r] < 16 && !b[r + 4] && v > 0 && v <= 1) x.cor = [b[r + 1], b[r + 2], b[r + 3]]; break; } q = r > 0 ? r : q + 3; } });
  return o;
}
const CINZA = [202, 209, 238];
function monta(b, ts, padrao, fim) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return ts.map((t, i) => {
    const ap = aparencias(b, t.fim, ts[i + 1]?.at ?? fim).find(x => x.nivel === 1), pos = new Float32Array(t.nv * 3), nrm = t.o[2][1] ? new Float32Array(t.nv * 3) : null, idx = new Uint32Array((t.nv - 2 * t.nt) * 3); let k = 0, a = 0;
    for (let j = 0; j < pos.length; j++) { pos[j] = dv.getFloat32(t.o[1][0] + 4 * j, true) * 1000; if (nrm) nrm[j] = dv.getFloat32(t.o[2][0] + 4 * j, true); }
    for (let s = 0; s < t.nt; s++) { const n = u32(b, t.o[0][0] + 4 * s); for (let j = 0; j < n - 2; j++) { idx[k++] = a + j; idx[k++] = a + j + (j & 1 ? 2 : 1); idx[k++] = a + j + (j & 1 ? 1 : 2); } a += n; }
    return { pos, nrm, idx, cor: ap?.cor || padrao.cor, alfa: ap ? ap.alfa : padrao.alfa };
  });
}
/** Peça: [{ nome, faces }], um por corpo */
export function peca(arq) {
  const b = arq.abre('Contents/DisplayLists'); if (!b) return null; const ts = tabelas(b, 0, b.length); if (!ts.length) return null;
  const padrao = aparencias(b, 0, ts[0].at).at(-1) || { cor: CINZA, alfa: 1 }, fs = monta(b, ts, { cor: null, alfa: 1 }, b.length);
  // Cada corpo começa com a etiqueta da classe e quantas faces tem; as malhas de planos e eixos, no fim do arquivo, ficam de fora
  const C = asc('uoTempBodyTessData_c'), c0 = acha(b, C), cortes = [], ref = cores(b);
  ts.forEach((t, i) => { const n = i ? proximo(b, ts[i - 1].fim, t.at) : c0 >= 0 ? u16(b, c0 + C.length) : ts.length; if (n) cortes.push([i, n]); });
  return cortes.map(([i, n], k) => { const j = Math.min(i + n, cortes[k + 1]?.[0] ?? ts.length), a = ts[i].at, z = ts[j]?.at ?? b.length, faces = fs.slice(i, j); return { nome: pinta(b, a, ts[j - 1].fim, z, faces, padrao, ref), material: material(b, a, z), faces }; });
}
// Cor repetida: em vez de gravar de novo, o arquivo aponta para o número de uma já gravada, que é a última antes do primeiro uso
function cores(b) { const nova = [], num = new Map(); return { nova: (p, x) => { nova.push([p, x]); }, de: (n, p) => { if (!num.has(n)) { let u = null; for (const [q, x] of nova) if (q < p) u = x; num.set(n, u); } return num.get(n); } }; }
/** Cor do corpo entre a (primeira face), u (fim da última) e z (próximo corpo) */
function corDoCorpo(b, a, u, z, ref) {
  const l = aparencias(b, a, z).filter(x => x.nivel === CORPO); for (const x of l) ref.nova(x.p, x); if (l.length) return l.find(x => x.p >= u) || l[0];
  for (let p = a; (p = acha(b, [255, 255, 255, 255], p, z)) >= 0; p += 4) { const n = u16(b, p + 4); if (u32(b, p - 4) < 16 && n && n < 0x7fff) { const x = ref.de(n, p); if (x) return x; } }
  return u === Infinity ? null : aparencias(b, u, z).find(x => x.nivel === 1 && x.p > u + 64) || null; // ou logo depois da última face
}
// A cor do corpo vale para as faces sem cor própria
function pinta(b, a, u, z, faces, padrao, ref) { const c = corDoCorpo(b, a, u, z, ref); for (const f of faces) if (!f.cor) { f.cor = (c || padrao).cor; f.alfa = (c || padrao).alfa; } return corpoNome(b, u, z); }
// O nome do corpo é o primeiro texto depois da última face que não seja identificador interno nem material
const corpoNome = (b, a, z) => { for (let p = a; (p = acha(b, [0xff, 0xfe, 0xff], p, z)) >= 0; p += 3) { const n = b[p + 3]; if (n && n < 255 && p + 4 + 2 * n <= z) { const t = utf16.decode(b.subarray(p + 4, p + 4 + 2 * n)); if (!/_c,|\n/.test(t)) return /\||^texture$/.test(t) ? '' : t; } } return ''; };
// Material gravado com a aparência: "biblioteca|nome|número"
const material = (b, a, z) => { for (let p = a; (p = acha(b, [0xff, 0xfe, 0xff], p, z)) >= 0; p += 3) { const n = b[p + 3]; if (n > 3 && n < 255 && p + 4 + 2 * n <= z) { const m = /^[^|\n]+\|([^|\n]+)\|\d+$/.exec(utf16.decode(b.subarray(p + 4, p + 4 + 2 * n))); if (m) return m[1]; } } return ''; };
// Antes da primeira face de outro corpo: etiqueta da classe do corpo, contagem, etiqueta da classe da face (as duas com o bit alto)
function proximo(b, a, z) { for (let p = z - 40; p > Math.max(a, z - 60); p--) if (b[p + 1] === 0x80 && b[p + 5] === 0x80 && b[p + 4] - b[p] === 2) return u16(b, p + 2); return 0; }

/* ---------- montagem ---------- */
const xmlEnt = s => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
function xml(s) { const raiz = { n: '', a: {}, f: [] }, pilha = [raiz]; for (const m of s.matchAll(/<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g)) { if (m[1]) { pilha.length > 1 && pilha.pop(); continue; } const x = { n: m[2].replace(/^.*:/, ''), a: {}, f: [] }; for (const q of m[3].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) x.a[q[1]] = xmlEnt(q[2] ?? q[3]); pilha.at(-1).f.push(x); if (!m[4]) pilha.push(x); } return raiz; }
export const vezes = (a, b) => { const o = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[i * 4 + j] += a[i * 4 + k] * b[k * 4 + j]; return o; };
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
/** Árvore da configuração salva por último: { nome, filhos: [{ nome, caminho, arq, config, caixa, M, oculto, filhos }], suprimidos } */
export function arvore(arq) {
  const b = arq.abre('swXmlContents/COMPINSTANCETREE'); if (!b) return null; const top = xml(utf8.decode(b)).f.find(x => x.n === 'swSolidWorks'), parte = n => top?.f.find(x => x.n === n)?.f || [];
  const arqs = new Map(parte('swHeader').map(x => [x.a.id, x.a])), mods = new Map(parte('swModelList').map(x => [x.a.id, x])), cfs = parte('swConfigurationList').filter(x => x.n === 'swConfiguration'), cf = cfs.find(x => x.a.swMostRecentConfiguration === 'YES') || cfs[0], raiz = cf && mods.get(cf.a.swModelRef); if (!raiz) return null;
  let suprimidos = 0; const anda = (mod, cam, fundo) => mod.f.filter(x => x.n === 'swReference').map(({ a }) => {
    if (a.swSuppressed === 'YES') { suprimidos++; return null; } const f = mods.get(a.swModelRef); if (!f || fundo > 40) return null;
    const M = (a.swTransform || '').trim().split(/\s+/).map(Number), passo = `${a.swComponentName || a.swName}-${a.swReferenceNumber}@${mod.a.swName}`, c = cam ? cam + '/' + passo : passo, F = arqs.get(f.a.swFileRef) || {};
    return { nome: `${a.swComponentName || a.swName}-${a.swReferenceNumber}`, caminho: c, arq: F.swPath || '', virtual: a.swIsVirtualComponent === 'YES', config: a.swConfigurationName || '', caixa: (f.a.swBoundingBox || '').split(/\s+/).map(Number), M: M.length === 16 && M.every(Number.isFinite) ? M : ID, oculto: a.swHidden === 'YES', montagem: F.swDocType === 'ASSEMBLY', filhos: anda(f, c, fundo + 1) };
  }).filter(Boolean);
  const filhos = anda(raiz, '', 0); return { nome: raiz.a.swName, config: cf.a.swName || '', filhos, suprimidos };
}
/** Malhas dos componentes guardadas na própria montagem: caminho da instância -> faces */
export function guardadas(arq) {
  const b = arq.abre('FaceTessellations/Directory'), sai = new Map(); if (!b || u32(b, 0) !== 2) return { de: () => null, chave: () => null, dono: () => null, n: 0 }; const n = u32(b, 8), M = [0xff, 0xfe, 0xff];
  const ents = []; let p = 16; const semDono = s => s.replace(/@[^/]*/g, '');
  const str = () => { let l = b[p + 3]; p += 4; if (l === 255) { l = u16(b, p); p += 2; if (l === 65535) { l = u32(b, p); p += 4; } } p += 2 * l; return utf16.decode(b.subarray(p - 2 * l, p)); }, hex = (a, z) => String.fromCharCode(...b.subarray(a, z)), marca = () => b[p] === 255 && b[p + 1] === 254 && b[p + 2] === 255;
  for (let i = 0; i < n && p < b.length; i++) {
    if (!marca()) break; const nome = str(); p += 12; const alias = hex(p, p + 8), id = hex(p + 8, p + 16); p += 16; for (let j = 0; j < 8 && !marca(); j++) p += 4; if (!marca()) break;
    const bloco = str(), ix = u32(b, p); p += 8 + 12 * u32(b, p + 4) + 4; ents.push({ nome: semDono(nome), alias, id, bloco, i: ix });
  }
  const porNome = new Map(ents.map(e => [e.nome, e])), porId = new Map(ents.map(e => [e.id, e])), blocos = new Map();
  const abre = bl => { if (blocos.has(bl)) return blocos.get(bl); const d = arq.abre('FaceTessellations/' + bl), r = new Map(); blocos.clear(); blocos.set(bl, r); if (!d) return r;
    const l = ents.filter(e => e.bloco === bl).map(e => { const mk = [e.i & 255, e.i >> 8 & 255, e.i >> 16 & 255, e.i >>> 24, ...Array.from(e.id, c => c.charCodeAt(0))], a = acha(d, mk); return a < 0 || acha(d, mk, a + 1) >= 0 ? null : { a, e, n: u32(d, a + 12) }; }).filter(Boolean).sort((x, y) => x.a - y.a);
    l.forEach((x, i) => { const fim = l[i + 1]?.a ?? d.length, ts = tabelas(d, x.a + 16, fim, x.n); if (x.n && ts.length === x.n) r.set(x.e.id, { d, ts, fim, a: x.a }); }); return r; };
  const acheSe = nome => { let e = porNome.get(semDono(nome)); const v = new Set(); while (e && !e.bloco && !v.has(e.id)) { v.add(e.id); e = porId.get(e.alias); } return e && e.bloco ? e : null; };
  return { n: ents.length, chave: nome => acheSe(nome)?.id || null, dono: nome => acheSe(nome)?.nome || null, de: nome => { const e = acheSe(nome); if (!e) return null; if (sai.has(e.id)) return sai.get(e.id); const x = abre(e.bloco).get(e.id); const r = x ? { faces: monta(x.d, x.ts, { cor: null, alfa: 1 }, x.fim), antes: aparencias(x.d, x.a, x.ts[0].at) } : null; sai.set(e.id, r); return r; } };
}
/** Cores e corpos dos componentes na montagem: caminho -> { n, corpos: [{ nome, n, cor, alfa }], faces: Map(face -> aparência), propria } */
export function tela(arq) {
  const b = arq.abre('Contents/DisplayLists'), sai = new Map(), F = asc('uoTempFaceTessData_c'), B = asc('uoTempBodyTessData_c'), f0 = b ? acha(b, F) : -1, b0 = b ? acha(b, B) : -1; if (f0 < 0 || b0 < 0) return sai;
  // Cada face começa com a etiqueta da sua classe, a quantidade de cores e o nível (-1 = nenhuma)
  const K = [255, 255, 255, 255], cont = new Map(); for (let p = f0; (p = acha(b, K, p)) >= 0; p += 4) if (b[p - 5] === 0x80 && u32(b, p - 4) < 16) { const t = u16(b, p - 6); cont.set(t, (cont.get(t) || 0) + 1); }
  const tag = [...cont].sort((x, y) => y[1] - x[1])[0]?.[0], nomes = []; for (let p = 0; (p = acha(b, [0xff, 0xfe, 0xff], p)) >= 0; p += 3) { const n = b[p + 3], c = p; let q = p + 4, m = n; if (n === 255) { m = u16(b, q); q += 2; } if (m < 3 || m > 2000 || b[q + 1] === 0xff) continue; const t = utf16.decode(b.subarray(q, q + 2 * m)); if (/^[^\\:\n]+-\d+@[^\\:\n]+$/.test(t)) nomes.push([c, t]); }
  const ref = cores(b); nomes.forEach(([p, nome], i) => {
    const z = nomes[i + 1]?.[0] ?? b.length, fs = []; if (f0 > p && f0 < z) fs.push(f0 + F.length); if (tag) for (let q = p; (q = acha(b, [tag & 255, tag >> 8], q, z)) >= 0; q += 2) { const n = u32(b, q + 2), l = u32(b, q + 6); if (n && n < 16 && (l === CORPO || l > 0 && l < 16) && q + 2 !== f0 + F.length) fs.push(q + 2); }
    if (!fs.length) return; fs.sort((x, y) => x - y); const faces = new Map(), corpos = []; let k = 0;
    fs.forEach((q, j) => { const a = aparencias(b, q, fs[j + 1] ?? z).find(x => x.nivel === 1 && x.p < q + 64); if (a) faces.set(j, a); });
    while (k < fs.length) { const q = fs[k], n = q === f0 + F.length ? u16(b, b0 + B.length) : u16(b, q - 6) === tag - 2 ? u16(b, q - 4) : 0; if (!n || k + n > fs.length) { corpos.length = 0; break; } const u = fs[k + n - 1], w = fs[k + n] ?? z, c = corDoCorpo(b, q, Infinity, k + n < fs.length ? w : u + 64, ref); corpos.push({ n, nome: corpoNome(b, u + 40, w), material: material(b, q, w), cor: c?.cor || null, alfa: c ? c.alfa : 1 }); k += n; }
    const u = fs.at(-1), geral = aparencias(b, u + 64, z).find(x => x.nivel === CORPO || x.nivel === 1); if (geral) ref.nova(geral.p, geral); // a cor da peça inteira vem no fim
    if (geral) for (const c of corpos) if (!c.cor) { c.cor = geral.cor; c.alfa = geral.alfa; }
    sai.set(nome, { n: fs.length, corpos, faces, geral });
  });
  return sai;
}
export const caixa = fs => { const b = [1 / 0, 1 / 0, 1 / 0, -1 / 0, -1 / 0, -1 / 0]; for (const f of fs) for (let i = 0; i < f.pos.length; i += 3) for (let j = 0; j < 3; j++) { const x = f.pos[i + j]; if (x < b[j]) b[j] = x; if (x > b[j + 3]) b[j + 3] = x; } return b; };

/** Propriedades personalizadas do arquivo e da configuração: [[nome, valor]] */
export function propriedades(arq) {
  const o = new Map(), cfg = arq.nomes.filter(n => /^docProps\/Config-\d+-Properties\.xml$/.test(n));
  for (const n of ['docProps/custom.xml', ...(cfg.length === 1 ? cfg : [])]) { const b = arq.abre(n); if (!b) continue; for (const m of utf8.decode(b).matchAll(/<property\s[^>]*?name="([^"]+)"[^>]*>\s*<vt:\w+>([^<]*)</g)) if (m[2].trim()) o.set(xmlEnt(m[1]), xmlEnt(m[2]).trim()); }
  return [...o];
}
