// Biblioteca de materiais: densidade em kg/m³ e os nomes que cada um costuma ter nos arquivos. A ordem importa: o mais específico vem antes
export const PADRAO = 'aco';
export const BASE = [
  ['inox304', 'Aço inox 304', 7930, /\binox|\brvs\b|roestvast|stainless|edelstahl|nirosta|inossidabile|inoxydable|inoxidable|\b(aisi ?|ss ?|sus ?)?(301|302|303|304l?|310|321|347)\b|\b1\.4(301|307|541|401|404|571)\b|\bx\d+ ?cr ?ni|\ba182 ?f3|\ba312\b|\btp3\d\d/],
  ['inox316', 'Aço inox 316', 8000, /\b(aisi ?|ss ?|sus ?)?316(l|ti)?\b|\b1\.4(401|404|571|435)\b/],
  ['ferrofundido', 'Ferro fundido', 7200, /ferro fundido|cast iron|iron,? cast|gietijzer|ghisa|gusseisen|\bfonte\b|hierro fundido|fundicion|\bgg ?\d{2}\b|\bggg ?\d{2}\b|\ben-gj/],
  ['concretoarmado', 'Concreto armado', 2500, /(concreto|calcestruzzo|cemento|hormigon|beton).*(armado|armato|arme|gewapend)|gewapend beton|reinforced concrete|stahlbeton|\bprecast|pre-?moldado|prefabbricat/],
  ['bloco', 'Bloco de concreto', 1400, /bloco de concreto|concrete (block|masonry)|masonry - concrete|blocchi? (di|in) calcestruzzo|\bcmu\b|gasbeton|aerated|cellular concrete/],
  ['isolante', 'Isolante (lã mineral)', 100, /insulation|isolante|isolament|dammung|warmedamm|isolation|aislamiento|aislante|rock ?wool|mineral ?wool|la mineral|la de rocha|la de vidro|lana di roccia|lana minerale|glass ?wool|\beps\b|\bxps\b|polystyrene|styrofoam|isopor|thermal barrier/],
  ['aco', 'Aço carbono', 7850, /\baco\b|\bsteel\b|\bacciaio\b|\bstahl\b|\bstaal\b|\w+staal\b|\biron\b|\bferro\b|\b(gr|gr\.|class|classe|grade|cl)\.? ?(4\.6|4\.8|5\.6|5\.8|6\.8|8\.8|10\.9|12\.9)\b|^(4\.6|4\.8|5\.6|5\.8|6\.8|8\.8|10\.9|12\.9)$|\bacier\b|\bacero\b|\bs(185|235|275|355|420|450|460|690)\w*\b|\bst ?(33|35|37|44|45|52)\b|\ba(36|53|105|106|179|193|194|216|234|283|307|325|333|350|490|500|501|514|516|572|588|992)\b|\bfe ?(360|430|510)\b|\bastm a\d+|\b(sae|aisi) ?(10|11|12|41|43|86)\d\d\b|\bp(235|265|355)\w*\b|\bc ?45\b|\b42crmo4\b|\bweld|\bmetal - steel|galvani[sz]ed|galvanizad|zincato/],
  ['aluminio', 'Alumínio', 2700, /alum[ií]n|\balu\b|\ben ?aw\b|\b(6061|6063|6082|5083|5754|7075)\b|\balmg/],
  ['cobre', 'Cobre', 8960, /\bcobre\b|copper|\brame\b|kupfer|cuivre|\bcu-?dhp\b/],
  ['bronze', 'Bronze', 8800, /bronze|bronzo|\bcusn/],
  ['latao', 'Latão', 8500, /\blatao\b|brass|ottone|messing|laiton|\blaton\b|\bcuzn/],
  ['titanio', 'Titânio', 4510, /titan/],
  ['chumbo', 'Chumbo', 11340, /\bchumbo\b|\blead\b|\bpiombo\b|\bblei\b|\bplomb\b|\bplomo\b/],
  ['pvc', 'PVC', 1400, /\b[uc]?-?pvc\b/],
  ['pead', 'Polietileno (PEAD)', 950, /\b(hd)?pe(ad)?( ?(80|100))?\b|polyethyl|polietilen|polyathylen/],
  ['pp', 'Polipropileno (PP)', 905, /\bpp(-?r)?\b|polyprop|polipropilen/],
  ['nylon', 'Nylon', 1140, /nylon|nailon|\bpa ?(6|66|12)\b|polyamid|poliam/],
  ['ptfe', 'PTFE', 2200, /\bptfe\b|teflon/],
  ['abs', 'ABS', 1050, /\babs\b/],
  ['prfv', 'Fibra de vidro (PRFV)', 1850, /\bprfv\b|\bgrp\b|\bfrp\b|\bgfk\b|vetroresina|fib(er|re) ?glass|fibra de vidr|fibra di vetro/],
  ['borracha', 'Borracha', 1200, /borracha|rubber|\bgomma\b|gummi|caoutchouc|\bgoma\b|\bepdm\b|\bnbr\b|neoprene/],
  ['vidro', 'Vidro', 2500, /\bvidro\b|\bglass\b|\bglazing|\bvetro\b|\bglas\b|\bverre\b|\bvidrio\b/],
  ['madeira', 'Madeira', 600, /madeira|\bwood\b|timber|\blegno\b|\bholz\b|\bbois\b|\bmadera\b|\bpine\b|\boak\b|\bbirch\b|plywood|compensad|\bmdf\b|\bosb\b|\bglulam\b/],
  ['gesso', 'Gesso acartonado', 800, /gesso|gypsum|cartongesso|gips|platre|\byeso\b|drywall|plaster/],
  ['ceramica', 'Cerâmica', 2000, /ceramic|keramik|\btile\b|\bfliese|porcelan/],
  ['alvenaria', 'Alvenaria de tijolo', 1800, /alvenaria|tijolo|\bbrick|masonry(?!.*grout)|mattone|laterizio|muratura|mauerwerk|ziegel|brique|ladrillo|kalksandsteen|kalksandstein|baksteen/],
  ['cimento', 'Cimento e argamassa', 2100, /\bciment|\bcement|\bzement|\bgrout\b|\bscreed\b|argamassa|mortar|mortero|mortier|\bmortel\b|\bmalta\b|\bestrich\b|\bmassetto\b|contrapiso/],
  ['concreto', 'Concreto', 2400, /concret|calcestruzzo|\bbeton|hormigon|\bc(20|25|30|35|40|45|50)\/\d\d\b|\bcls\b/],
  ['zinco', 'Zinco', 7140, /\bzinco\b|\bzinc\b|\bzink\b/], ['niquel', 'Níquel', 8900, /niquel|\bnickel\b|\bnichel\b|inconel|monel|hastelloy/], ['pedra', 'Granito e mármore', 2700, /granit|marmor|marble|marmo\b|marbre|\bstone\b|\bpedra\b|\bpietra\b|\bpiedra\b|\bstein\b/],
  ['acrilico', 'Acrílico e policarbonato', 1200, /acrilic|acrylic|\bpmma\b|plexiglas|policarbonat|polycarbonat/], ['ar', 'Ar (camada vazia)', 1.2, /\bair (space|layer|gap|cavity)|\bair\b|camada de ar|\baria\b|luftschicht|lame d.air|\bcavity\b|camara de aire/],
  ['plastico', 'Plástico (genérico)', 1200, /plastic|plastico|kunststoff|plastique|plastica\b/], ['asfalto', 'Asfalto', 2300, /asfalt|asphalt/], ['terra', 'Solo', 1700, /\bsolo\b|\bsoil\b|\bearth\b|\bterreno\b|\bterra\b/], ['agua', 'Água', 1000, /\bagua\b|\bwater\b(?!.*(vap|proof|barrier))|\bacqua\b|\bwasser\b/],
];
export const limpo = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[_\s]+/g, ' ').trim();
const NADA = /^(-+|n\/?a|none|nenhum|default|padrao|undefined|unset|not specified|nao especificado|<.*>|\?+|material|by ?layer|generic|generico|generique|allgemein|(lege|leeg)\b.*|geen|0)?$/;
export const vazio = s => NADA.test(limpo(s));
/** Material da biblioteca para um nome do arquivo, ou '' se não reconhecer. lib: lista em uso; elos: ligações que a pessoa já fez */
export function reconhece(nome, lib, elos = {}) {
  const n = limpo(nome); if (!n || vazio(n)) return ''; if (elos[n] && lib.some(m => m.k === elos[n])) return elos[n]; const igual = lib.find(m => limpo(m.n) === n); if (igual) return igual.k;
  if (/\b316/.test(n) || /\b1\.4(401|404|571|435)\b/.test(n)) return lib.some(m => m.k === 'inox316') ? 'inox316' : ''; for (const [k, , , re] of BASE) if (re.test(n) && lib.some(m => m.k === k)) return k; return '';
}
// Nas propriedades de uma peça, o que diz o material: [{ nome, esp }]. esp: espessura da camada, quando há várias
const CHAVE = /^(structural |estrutural )?(material|materials|materiale|materiali|materiais|materiau|werkstoff|materiaal)( name| grade| type| description| code| estrutural| strutturale)?( \d+)?$|^(nome|nome do|nome del|nome da|name of|tipo de|tipo di|type of) material(e|i)?$|^(steel grade|material spec(ification)?|classe do material|qualita|stahlgute|bauteilwerkstoff)$/;
// Densidade declarada ao lado do material. 1000 kg/m³ é o valor de fábrica do Inventor para peça sem material
const densidade = g => { for (const [a, b] of g.rows) if (/^(densidade|density|densita|densidad|dichte|densite)$/.test(limpo(a))) { const m = /^([\d.]+) kg\/m³$/.exec(String(b)), x = m ? Number(m[1]) : 0; return x > 0 && Math.abs(x - 1000) > 1 ? x : 0; } return 0; };
export function doArquivo(grupos) {
  const nosso = grupos?.find(g => g.name === 'Prosperus View' && !g.sys); if (nosso && grupos.length > 1) { const r = doArquivo([nosso]); if (r.length) return r; }
  const out = []; for (const g of grupos || []) if (g.name === 'Materiais' && g.sys) for (const [, v] of g.rows) { const m = /^(.*?)(?: \(([\d.,]+)[^)]*\))?$/.exec(String(v)); if (m && !vazio(m[1])) out.push({ nome: m[1], esp: m[2] ? parseFloat(m[2].replace(/,/g, '')) || 0 : 0 }); } if (out.length) return out;
  for (const g of grupos || []) for (const [a, b] of g.rows) { const v = b && b.k ? b.k : b; if (typeof v !== 'string' || v.length > 119 || !CHAVE.test(limpo(a)) || /^[-\d.,\s]+$/.test(v)) continue; const dens = densidade(g); if (!vazio(v) || dens) return [{ nome: v.trim(), esp: 0, ...(dens ? { dens } : {}) }]; }
  // Navisworks: a aba Material guarda a aparência; só vale quando o nome diz mesmo o que é
  for (const g of grupos || []) if (/^(material|materiale|materiau|werkstoff)\b/.test(limpo(g.name))) for (const [a, b] of g.rows) if (/^(name|nome|nom|nombre)$/.test(limpo(a)) && typeof b === 'string' && !vazio(b)) return [{ nome: b.trim(), esp: 0, aparencia: true }];
  return [];
}
