//! Desenho 2D: planta como referência e folhas para PDF. Tudo sai achatado em caminhos, na ordem de desenho.
use acadrust::objects::ObjectType;
use acadrust::render::{self, CompileOptions, DisplaySpace, SolidStyle, StandardVisualStyle, VisualStyleRequest};
use acadrust::types::Vector3;
use acadrust::{CadDocument, DwgReadOptions, DwgReader, DxfReader, EntityType, Handle};
use serde_json::{json, Value};
use std::collections::HashMap;
use wasm_bindgen::prelude::*;

thread_local! { static FONTES: std::cell::RefCell<HashMap<String, std::sync::Arc<[u8]>>> = std::cell::RefCell::new(HashMap::new()); }
#[wasm_bindgen]
pub fn guardar_fonte(chave: String, bytes: Vec<u8>) { FONTES.with(|f| f.borrow_mut().insert(chave, bytes.into())); }
#[wasm_bindgen]
pub struct Desenho { doc: CadDocument, fonts: Vec<(String, std::sync::Arc<[u8]>)>, solids: usize, xrefs: Vec<(String, Vec<u8>)>, fontes: Vec<(String, CadDocument)> }

/// Caminhos: `rows` tem 6 números por caminho: tipo (0 linha, 1 triângulos, 2 contorno cheio), estilo, entidade, início, pontos, fechado
#[wasm_bindgen]
pub struct Folha { meta: String, pts: Vec<f64>, rows: Vec<u32>, rgba: Vec<u8> }
#[wasm_bindgen]
impl Folha {
    pub fn meta(&self) -> String { self.meta.clone() }
    pub fn pts(&self) -> Vec<f64> { self.pts.clone() }
    pub fn rows(&self) -> Vec<u32> { self.rows.clone() }
    pub fn rgba(&self) -> Vec<u8> { self.rgba.clone() }
}

fn metres(code: i16) -> Option<f64> {
    Some(match code { 1 => 0.0254, 2 => 0.3048, 4 => 0.001, 5 => 0.01, 6 => 1.0, 7 => 1000.0, 8 => 2.54e-8, 9 => 2.54e-5, 10 => 0.9144, 13 => 1e-6, 14 => 0.1, _ => return None })
}
fn abrir(bytes: Vec<u8>, dxf: bool) -> Result<CadDocument, String> {
    if dxf { return DxfReader::from_reader(std::io::Cursor::new(bytes)).and_then(|r| r.read()).map_err(|e| e.to_string()); }
    let mut o = DwgReadOptions::default(); o.skip_roundtrip_data = true;
    let c = std::io::Cursor::new(bytes);
    match DwgReader::from_stream_with_options(c.clone(), o.clone()).read() {
        Ok(d) => Ok(d),
        Err(first) => { o.failsafe = true; DwgReader::from_stream_with_options(c, o).read().map_err(|_| first.to_string()) }
    }
}

// Curvas amostradas aqui, finas o bastante para o papel
fn amostrar(curves: &[render::Curve], deg: f64, pts: &mut Vec<f64>) {
    for (i, c) in curves.iter().enumerate() {
        let (n, f): (usize, Box<dyn Fn(f64) -> Vector3 + '_>) = match c {
            render::Curve::Line { start, end } => (1, Box::new(move |t| *start + (*end - *start) * t)),
            render::Curve::Elliptic { center, u, v, start, sweep } => ((sweep.abs().to_degrees() / deg).ceil().clamp(1.0, 400.0) as usize, Box::new(move |t| { let a = start + sweep * t; *center + *u * a.cos() + *v * a.sin() })),
            render::Curve::Cubic { p0, p1, p2, p3, weights: w } => ((40.0 / deg).ceil() as usize, Box::new(move |t| { let u = 1.0 - t; let b = [u * u * u * w[0], 3.0 * u * u * t * w[1], 3.0 * u * t * t * w[2], t * t * t * w[3]]; (*p0 * b[0] + *p1 * b[1] + *p2 * b[2] + *p3 * b[3]) * (1.0 / (b[0] + b[1] + b[2] + b[3])) })),
        };
        for k in (if i == 0 { 0 } else { 1 })..=n { let p = f(k as f64 / n as f64); pts.extend([p.x, p.y]) }
    }
}
// Letra em triângulos, para a tela: contornos dentro de contornos são furos
fn encher(at: &[Vec<[f64; 2]>]) -> Vec<[f64; 2]> {
    let c: Vec<&Vec<[f64; 2]>> = at.iter().filter(|l| l.len() > 2).collect(); let dentro = |p: [f64; 2], l: &[[f64; 2]]| { let mut o = false; let mut j = l.len() - 1; for i in 0..l.len() { if (l[i][1] > p[1]) != (l[j][1] > p[1]) && p[0] < (l[j][0] - l[i][0]) * (p[1] - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0] { o = !o } j = i } o };
    let area = |l: &[[f64; 2]]| (0..l.len()).map(|i| { let q = l[(i + 1) % l.len()]; l[i][0] * q[1] - q[0] * l[i][1] }).sum::<f64>().abs();
    let mae: Vec<Option<usize>> = (0..c.len()).map(|i| { let f: Vec<usize> = (0..c.len()).filter(|&j| j != i && dentro(c[i][0], c[j])).collect(); if f.len() % 2 == 0 { None } else { f.into_iter().min_by(|a, b| area(c[*a]).total_cmp(&area(c[*b]))) } }).collect(); let mut out = Vec::new();
    for i in 0..c.len() { if mae[i].is_some() { continue } let mut v: Vec<[f64; 2]> = c[i].clone(); let mut h: Vec<u32> = Vec::new(); for j in 0..c.len() { if mae[j] == Some(i) { h.push(v.len() as u32); v.extend(c[j].iter()); } } let mut t: Vec<u32> = Vec::new(); earcut::Earcut::new().earcut(v.iter().copied(), &h, &mut t); out.extend(t.into_iter().map(|k| v[k as usize])); }
    out
}
struct Contorno { at: Vec<Vec<[f64; 2]>>, tol: f64 }
impl Contorno {
    fn last(&self) -> [f64; 2] { self.at.last().and_then(|c| c.last()).copied().unwrap_or([0.0; 2]) }
    fn curve(&mut self, n: usize, f: impl Fn(f64) -> [f64; 2]) { for i in 1..=n { let p = f(i as f64 / n as f64); if let Some(c) = self.at.last_mut() { c.push(p) } } }
    fn steps(&self, len: f64) -> usize { ((len / self.tol).sqrt().ceil() as usize).clamp(2, 10) }
}
impl ttf_parser::OutlineBuilder for Contorno {
    fn move_to(&mut self, x: f32, y: f32) { self.at.push(vec![[x as f64, y as f64]]); }
    fn line_to(&mut self, x: f32, y: f32) { if let Some(c) = self.at.last_mut() { c.push([x as f64, y as f64]) } }
    fn quad_to(&mut self, x1: f32, y1: f32, x: f32, y: f32) {
        let a = self.last(); let (b, c) = ([x1 as f64, y1 as f64], [x as f64, y as f64]); let n = self.steps((a[0] - 2.0 * b[0] + c[0]).hypot(a[1] - 2.0 * b[1] + c[1]));
        self.curve(n, |t| { let u = 1.0 - t; std::array::from_fn(|k| u * u * a[k] + 2.0 * u * t * b[k] + t * t * c[k]) });
    }
    fn curve_to(&mut self, x1: f32, y1: f32, x2: f32, y2: f32, x: f32, y: f32) {
        let a = self.last(); let (b, c, d) = ([x1 as f64, y1 as f64], [x2 as f64, y2 as f64], [x as f64, y as f64]); let n = self.steps((a[0] - b[0] - c[0] + d[0]).hypot(a[1] - b[1] - c[1] + d[1]) * 1.5);
        self.curve(n, |t| { let u = 1.0 - t; std::array::from_fn(|k| u * u * u * a[k] + 3.0 * u * u * t * b[k] + 3.0 * u * t * t * c[k] + t * t * t * d[k]) });
    }
    fn close(&mut self) {}
}

#[wasm_bindgen]
impl Desenho {
    #[wasm_bindgen(constructor)]
    pub fn new(bytes: Vec<u8>, dxf: bool) -> Result<Desenho, JsError> { Desenho::ler(bytes, dxf).map_err(|e| JsError::new(&e)) }
    /// Nome e conteúdo de uma fonte (TTF ou SHX) que o desenho pede
    pub fn font(&mut self, name: String, bytes: Vec<u8>) { self.fonts.push((name, bytes.into())); }
    /// Fonte já guardada por `guardar_fonte`: a mesma cópia serve a todos os desenhos
    pub fn usa(&mut self, name: String, chave: &str) -> bool { match FONTES.with(|f| f.borrow().get(chave).cloned()) { Some(b) => { self.fonts.push((name, b)); true } None => false } }
    /// Desenho de uma referência externa, pelo caminho que está gravado neste
    pub fn xref(&mut self, name: String, bytes: Vec<u8>) { self.xrefs.push((name, bytes)); }
    pub fn info(&self) -> String { self.resumo() }
    pub fn sheet(&self, name: &str, plot: bool) -> Folha { self.folha(name, plot) }
}
impl Desenho {
    pub fn ler(bytes: Vec<u8>, dxf: bool) -> Result<Desenho, String> { // sólidos e malhas 3D são o assunto do modo 3D; aqui só atrasariam o desenho
        let mut doc = abrir(bytes, dxf)?; let del: Vec<Handle> = doc.entities().filter(|e| matches!(e, EntityType::Solid3D(_) | EntityType::Body(_) | EntityType::Region(_) | EntityType::Surface(_) | EntityType::Mesh(_) | EntityType::PolyfaceMesh(_) | EntityType::PolygonMesh(_))).map(|e| e.common().handle).collect();
        let solids = del.len(); drop(doc.remove_entities(del)); Ok(Desenho { doc, fonts: Vec::new(), solids, xrefs: Vec::new(), fontes: Vec::new() }) }
    pub fn resumo(&self) -> String {
        let d = &self.doc; let code = d.header.insertion_units;
        let mut l: Vec<(i16, Value)> = d.objects.values().filter_map(|o| match o { ObjectType::Layout(l) => {
            let block = d.block_records.iter().find(|b| b.handle == l.block_record); let model = l.name.eq_ignore_ascii_case("model");
            let n = block.map_or(0, |b| b.entity_handles.iter().filter(|h| !matches!(d.get_entity(**h), Some(EntityType::Viewport(v)) if v.id == 1)).count());
            Some((l.tab_order, json!({ "name": l.name, "model": model, "n": n, "w": l.paper_width, "h": l.paper_height, "rot": l.plot_rotation, "inch": l.plot_paper_units == 0, "type": l.plot_type, "size": l.paper_size, "ctb": l.plot_style_sheet,
                "m": [l.plot_margin_left, l.plot_margin_bottom, l.plot_margin_right, l.plot_margin_top], "win": [l.plot_window_min_x, l.plot_window_min_y, l.plot_window_max_x, l.plot_window_max_y], "org": [l.plot_origin_x, l.plot_origin_y],
                "sf": l.plot_scale_factor, "std": l.plot_flags.use_standard_scale, "scale": [l.plot_scale_numerator, l.plot_scale_denominator], "fit": l.plot_flags.use_standard_scale && l.plot_scale_type == 0, "center": l.plot_flags.plot_centered, "lw": l.plot_flags.print_lineweights, "pens": l.plot_flags.plot_plot_styles, "tab": l.tab_order, "ext": [l.min_extents.0, l.min_extents.1, l.max_extents.0, l.max_extents.1], "lim": [l.min_limits.0, l.min_limits.1, l.max_limits.0, l.max_limits.1] }))) } _ => None }).collect();
        l.sort_by_key(|x| x.0); if l.is_empty() { l.push((0, json!({ "name": "Model", "model": true, "n": 1, "w": 0, "h": 0 }))) }
        let layers: Vec<Value> = d.layers.iter().map(|l| { let c = l.color.rgb().unwrap_or((255, 255, 255)); json!([l.name, l.is_off() || l.is_frozen(), [c.0, c.1, c.2], l.is_locked(), l.is_plottable, l.color.index() == Some(7), l.is_off(), l.is_frozen()]) }).collect();
        let xr: Vec<Value> = d.block_records.iter().filter(|b| b.flags.is_xref && !b.flags.is_xref_unloaded && !b.xref_path.is_empty()).map(|b| json!([b.name, b.xref_path])).collect();
        let im: Vec<&str> = d.objects.values().filter_map(|o| match o { ObjectType::ImageDefinition(i) => Some(i.file_name.as_str()), _ => None }).collect();
        let si = &d.summary_info; let props: Vec<Value> = [("Título", &si.title), ("Assunto", &si.subject), ("Autor", &si.author), ("Palavras-chave", &si.keywords), ("Comentários", &si.comments), ("Número da revisão", &si.revision_number)].iter().filter(|x| !x.1.trim().is_empty()).map(|x| json!([x.0, x.1, true])).chain(si.custom_properties.iter().filter(|x| !x.1.trim().is_empty()).map(|x| json!([x.0, x.1, false]))).collect();
        // Escala de cota e de tipo de linha: em arquivos de CAD 2D costumam ser a escala da folha
        let cotas: Vec<Value> = d.entities().filter_map(|e| match e { EntityType::Dimension(q) => { let b = q.base(); let k = d.dim_styles.get(&b.style_name).map_or(1.0, |s| s.dimscale); (k > 0.0 && (k - 1.0).abs() > 1e-9).then(|| json!([b.definition_point.x, b.definition_point.y, k])) } _ => None }).take(4000).collect();
        // Última vista do modelo, para plotar "o que está na tela"
        let vista = d.vports.iter().find(|v| v.name.eq_ignore_ascii_case("*Active")).filter(|v| v.view_height > 0.0 && v.aspect_ratio > 0.0).map(|v| { let (x, y, h, w) = (v.view_center.x + v.view_target.x, v.view_center.y + v.view_target.y, v.view_height / 2.0, v.view_height * v.aspect_ratio / 2.0); json!([x - w, y - h, x + w, y + h]) });
        json!({ "vista": vista, "lt": d.header.linetype_scale, "dim": d.header.dim_scale, "cotas": cotas, "props": props, "xrefs": xr, "images": im, "model_lim": [d.header.model_space_limits_min.x, d.header.model_space_limits_min.y, d.header.model_space_limits_max.x, d.header.model_space_limits_max.y], "version": d.version.as_str(), "solids": self.solids, "units": code, "known": metres(code).is_some(), "k": metres(code).unwrap_or(0.001), "sheets": l.into_iter().map(|x| x.1).collect::<Vec<_>>(), "layers": layers }).to_string()
    }
    /// plot: como sai no papel, sem as camadas marcadas para não imprimir
    pub fn folha(&self, name: &str, plot: bool) -> Folha { self.folha_de(&self.doc, name, plot) }
    fn folha_de(&self, doc: &CadDocument, name: &str, plot: bool) -> Folha {
        let scene = render::compile(doc, &CompileOptions {
            space: if name.eq_ignore_ascii_case("model") { DisplaySpace::Model } else { DisplaySpace::Layout(name.to_string()) }, font_files: self.fonts.clone(), xref_files: self.xrefs.clone(), skip_non_plot_layers: plot, include_hidden_layers: !plot,
            visual_style: VisualStyleRequest::Standard(StandardVisualStyle::Wireframe2D), solid_style: SolidStyle::Wireframe, linetypes: Some(true), max_vertices: Some(30_000_000), max_hatch_pattern_lines: Some(30_000), ..Default::default()
        });
        let (mut pts, mut rows) = (Vec::<f64>::new(), Vec::<(u32, [u32; 6])>::new());
        let mut styles: Vec<Value> = Vec::new(); let mut sid: HashMap<([u8; 3], bool, u32, u32, bool), u32> = HashMap::new();
        let mut ents: Vec<Value> = Vec::new(); let mut eid: HashMap<(Handle, String), u32> = HashMap::new(); let casa = casa_de(doc, name);
        let daqui: std::collections::HashSet<Handle> = casa.and_then(|h| doc.block_records.iter().find(|b| b.handle == h)).map(|b| b.entity_handles.iter().copied().collect()).unwrap_or_default();
        let mut style = |rgb: [u8; 3], aci7: bool, op: f32, lw: f64, bg: bool| -> u32 { let k = (rgb, aci7, (op * 100.0) as u32, (lw * 1000.0).max(0.0) as u32, bg); *sid.entry(k).or_insert_with(|| { styles.push(json!([rgb[0], rgb[1], rgb[2], aci7, k.2 as f64 / 100.0, k.3 as f64 / 1000.0, bg])); (styles.len() - 1) as u32 }) };
        // Atributo do carimbo pertence à inserção do bloco
        let mut dono: HashMap<Handle, (Handle, usize)> = HashMap::new(); for e in doc.entities() { if let EntityType::Insert(i) = e { for (n, a) in i.attributes.iter().enumerate() { if a.common.handle.value() != 0 { dono.insert(a.common.handle, (i.common.handle, n)); } } } }
        let mut ent = |s: &render::EntityRef, layer: &str| -> u32 {
            let top = s.insert_path.first().copied().unwrap_or_else(|| dono.get(&s.handle).map_or(s.handle, |d| d.0));
            let own = doc.get_entity(top).map(|e| e.common().layer.clone()).filter(|l| !l.is_empty()); let camada = if layer.is_empty() { own.clone().unwrap_or_else(|| "0".into()) } else { layer.to_string() };
            *eid.entry((top, camada.clone())).or_insert_with(|| {
                let e = doc.get_entity(top); let ins = if daqui.contains(&top) { match e { Some(EntityType::Insert(i)) => Some([i.insert_point.x, i.insert_point.y]), Some(EntityType::Text(t)) => Some([t.insertion_point.x, t.insertion_point.y]), Some(EntityType::MText(t)) => Some([t.insertion_point.x, t.insertion_point.y]), Some(EntityType::Point(p)) => Some([p.location.x, p.location.y]), _ => None } } else { None }; let block = match e { Some(EntityType::Insert(i)) => Some(json!([i.block_name, i.attributes.iter().filter(|a| !a.value.trim().is_empty()).map(|a| json!([a.tag, a.value])).collect::<Vec<_>>()])), _ => None };
                let text = match e { Some(EntityType::Text(t)) => Some(t.value.clone()), Some(EntityType::MText(t)) => Some(t.value.clone()), _ => None };
                ents.push(json!([format!("{:X}", top.value()), e.map_or("?", |e| e.as_entity().entity_type()), camada, block, text, ins, daqui.contains(&top), own.as_deref().map_or(true, |l| l == camada)])); (ents.len() - 1) as u32 })
        };
        let mut texts: Vec<(String, String, [f64; 4], f64)> = Vec::new(); let mut tid: HashMap<(Handle, usize), usize> = HashMap::new();
        let mut text = |s: &render::EntityRef, p: &[f64]| {
            let k = (s.handle, s.insert_path.as_ptr() as usize); let i = match tid.get(&k) { Some(i) => *i, None => {
                let found = match doc.get_entity(s.handle) { Some(EntityType::Text(t)) => Some((String::new(), t.value.clone())), Some(EntityType::MText(t)) => Some((String::new(), t.value.clone())), Some(EntityType::AttributeEntity(a)) => Some((a.tag.clone(), a.value.clone())), _ => dono.get(&s.handle).and_then(|(h, n)| match doc.get_entity(*h) { Some(EntityType::Insert(i)) => i.attributes.get(*n).map(|a| (a.tag.clone(), a.value.clone())), _ => None }) };
                let i = match found { Some((t, v)) if !v.trim().is_empty() && texts.len() < 20000 => { texts.push((t, v, [f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY], if s.insert_path.is_empty() { match doc.get_entity(s.handle) { Some(EntityType::Text(x)) => x.height, Some(EntityType::MText(x)) => x.height, _ => 0.0 } } else { 0.0 })); texts.len() - 1 } _ => usize::MAX }; tid.insert(k, i); i } };
            if i != usize::MAX { let b = &mut texts[i].2; for q in p.chunks_exact(2) { if q[0].is_finite() { b[0] = b[0].min(q[0]); b[1] = b[1].min(q[1]); b[2] = b[2].max(q[0]); b[3] = b[3].max(q[1]); } } }
        };
        for s in &scene.strokes {
            if s.points.is_empty() || matches!(s.path, render::DrawPath::Infinite) { continue }
            let st = style(s.style.rgb, s.style.aci7, s.style.opacity, s.style.lineweight_mm, false); let e = ent(&s.source, &s.style.layer); let a = pts.len() / 2;
            if s.curves.is_empty() { for p in &s.points { pts.extend([p.x, p.y]) } } else { amostrar(&s.curves, if plot { 2.5 } else { 3.0 }, &mut pts) }
            text(&s.source, &pts[a * 2..]);
            rows.push((s.order, [0, st, e, a as u32, (pts.len() / 2 - a) as u32, s.closed as u32]));
        }
        for f in &scene.fills {
            if f.triangles.is_empty() { continue } let rgb = f.vertex_rgb.first().copied().unwrap_or(f.style.rgb);
            let st = style(rgb, f.style.aci7 && f.vertex_rgb.is_empty(), f.style.opacity, 0.0, f.background); let e = ent(&f.source, &f.style.layer); let a = pts.len() / 2; for p in &f.triangles { pts.extend([p.x, p.y]) }
            rows.push((f.order, [1, st, e, a as u32, f.triangles.len() as u32, 0]));
        }
        // Texto TrueType vira contorno cheio: o PDF fica igual em qualquer computador
        let faces: HashMap<&str, ttf_parser::Face> = scene.fonts.iter().filter_map(|(n, b)| Some((n.as_str(), ttf_parser::Face::parse(b, 0).ok()?))).collect();
        let mut glyphs: HashMap<(&str, char), (Vec<Vec<[f64; 2]>>, f64)> = HashMap::new(); let kind = if plot { 2 } else { 1 };
        for g in &scene.glyphs {
            let e = ent(&g.source, ""); let st = style(g.rgb, g.aci7, g.opacity, 0.0, false);
            let Some((key, face)) = faces.get_key_value(g.font.as_str()) else {
                for s in render::glyph_run_strokes(g) { let st = style(g.rgb, g.aci7, g.opacity, 0.0, false); let a = pts.len() / 2; for p in &s.points { pts.extend([p.x, p.y]) } rows.push((g.order, [0, st, e, a as u32, s.points.len() as u32, s.closed as u32])); } continue };
            let up = face.units_per_em() as f64; let cap = face.glyph_index('H').and_then(|i| face.glyph_bounding_box(i)).map_or(0.716, |b| b.height() as f64 / up); let cap = if cap > 0.3 && cap < 1.0 { cap } else { 0.716 };
            let k = g.height / cap / up; let wf = g.width_factor.abs();
            let run: Vec<char> = g.text.chars().collect();
            for c in &run { glyphs.entry((*key, *c)).or_insert_with(|| { let mut o = Contorno { at: Vec::new(), tol: if plot { up / 60.0 } else { up / 20.0 } }; let i = face.glyph_index(*c).unwrap_or(ttf_parser::GlyphId(0)); let adv = face.glyph_hor_advance(i).unwrap_or(0) as f64; if !c.is_whitespace() { face.outline_glyph(i, &mut o); } if !plot { let t = encher(&o.at); o.at = if t.is_empty() { Vec::new() } else { vec![t] }; } (o.at, adv) }); }
            let width: f64 = run.iter().map(|c| glyphs[&(*key, *c)].1).sum::<f64>() * k * wf;
            let sx = match g.horizontal { 1 | 4 => -width * 0.5, 2 => -width, _ => 0.0 }; let sy = match g.vertical { 2 | 4 => -g.height * 0.5, 3 => -g.height, _ => if g.horizontal == 4 { -g.height * 0.5 } else { 0.0 } };
            let mut pen = 0.0;
            for c in &run {
                let (cont, adv) = &glyphs[&(*key, *c)];
                // um caractere por caminho; contornos separados por NaN, para os furos das letras
                if !cont.is_empty() {
                    let a = pts.len() / 2;
                    for (i, l) in cont.iter().enumerate() {
                        if i > 0 { pts.extend([f64::NAN, f64::NAN]) }
                        for p in l { let mut x = pen + p[0] * k * wf + sx; let mut y = p[1] * k + sy; if g.backward { x = -x } if g.upside_down { y = -y } x += y * g.oblique.tan(); let q: Vector3 = g.anchor + g.axis_x * x + g.axis_y * y; pts.extend([q.x, q.y]); }
                    }
                    text(&g.source, &pts[a * 2..]);
                    rows.push((g.order, [kind, st, e, a as u32, (pts.len() / 2 - a) as u32, 1]));
                }
                pen += adv * k * wf;
            }
        }
        // Imagens: triângulos de recorte (tipo 3) e a matriz que leva a imagem (0..1, topo em v = 0) ao desenho
        let mut rgba: Vec<u8> = Vec::new(); let mut pics: Vec<Value> = Vec::new();
        for p in &scene.pictures {
            if p.triangles.len() < 3 || p.uvs.len() < 3 || p.width == 0 || p.height == 0 { continue }
            let (t, u) = (&p.triangles, &p.uvs); let (du1, dv1, du2, dv2) = ((u[1][0] - u[0][0]) as f64, (u[1][1] - u[0][1]) as f64, (u[2][0] - u[0][0]) as f64, (u[2][1] - u[0][1]) as f64); let det = du1 * dv2 - du2 * dv1; if det.abs() < 1e-12 { continue }
            let (a, b) = (t[1] - t[0], t[2] - t[0]); let eu = (a * dv2 - b * dv1) * (1.0 / det); let ev = (b * du1 - a * du2) * (1.0 / det); let o = t[0] - eu * u[0][0] as f64 - ev * u[0][1] as f64;
            let e = ent(&p.source, ""); let at = pts.len() / 2; for q in t { pts.extend([q.x, q.y]) } let st = style([255, 255, 255], false, p.opacity, 0.0, false);
            rows.push((p.order, [3, st, e, at as u32, t.len() as u32, pics.len() as u32])); pics.push(json!([p.width, p.height, rgba.len(), eu.x, eu.y, ev.x, ev.y, o.x, o.y])); rgba.extend(&p.rgba);
        }
        rows.sort_by_key(|r| r.0);
        let mut lost: HashMap<String, u32> = HashMap::new(); for s in &scene.skipped { if s.reason.contains("not plotted") || s.reason.contains("layer") || s.reason.contains("invisible") { continue } *lost.entry(format!("{}: {}", s.kind, s.reason)).or_default() += 1; }
        let meta = json!({ "styles": styles, "ents": ents, "texts": texts.iter().map(|t| json!([t.0, t.1, t.2, t.3])).collect::<Vec<_>>(), "fonts": scene.missing_fonts, "lost": lost, "pics": pics, "cut": scene.skipped.iter().any(|s| s.reason == render::VERTEX_BUDGET_EXCEEDED), "upm": scene.sheet_units_per_mm }).to_string();
        Folha { meta, pts, rgba, rows: rows.into_iter().flat_map(|r| r.1).collect() }
    }
}
impl Folha { pub fn json(&self) -> &str { &self.meta } pub fn n(&self) -> (usize, usize) { (self.pts.len() / 2, self.rows.len() / 6) } }

/// Tabela de penas CTB: por cor (1 a 255), cor de saída, espessura em mm, intensidade e pontas
#[wasm_bindgen]
pub fn penas(name: &str, bytes: &[u8]) -> Result<String, JsError> { ler_penas(name, bytes).map_err(|e| JsError::new(&e)) }
pub fn ler_penas(name: &str, bytes: &[u8]) -> Result<String, String> {
    let t = acadrust::plot_style::PlotStyleTable::from_bytes(name, bytes).map_err(|e| e.to_string())?;
    let l: Vec<Value> = (0..=255u8).map(|i| json!([t.resolve_color(i).map(|c| c.map(|x| (x * 255.0).round() as u8)), t.resolve_lineweight(i), t.resolve_screening(i)])).collect();
    Ok(json!({ "stb": t.is_stb, "name": t.name, "pens": l }).to_string())
}
/// Paleta padrão de 255 cores do CAD
#[wasm_bindgen]
pub fn paleta() -> Vec<u8> { (0..=255u8).flat_map(|i| { let c = acadrust::types::aci_to_rgb(i).unwrap_or((0, 0, 0)); [c.0, c.1, c.2] }).collect() }

/* ---------- conversão de versão ---------- */
#[wasm_bindgen]
pub struct Convertido { rel: String, bytes: Vec<u8> }
#[wasm_bindgen]
impl Convertido { pub fn rel(&self) -> String { self.rel.clone() } pub fn bytes(&self) -> Vec<u8> { self.bytes.clone() } }

fn contar(d: &CadDocument) -> HashMap<String, usize> {
    let mut m: HashMap<String, usize> = HashMap::new();
    for e in d.entities() { *m.entry(e.as_entity().entity_type().to_string()).or_default() += 1; }
    m.insert("LAYER".into(), d.layers.iter().count()); m.insert("BLOCK_RECORD".into(), d.block_records.iter().count()); m.insert("LTYPE".into(), d.line_types.iter().count()); m.insert("STYLE".into(), d.text_styles.iter().count()); m.insert("DIMSTYLE".into(), d.dim_styles.iter().count());
    m.insert("OBJETO ESPECIAL".into(), d.objects.values().filter(|o| matches!(o, ObjectType::Unknown { .. })).count()); m.insert("LAYOUT".into(), d.objects.values().filter(|o| matches!(o, ObjectType::Layout(_))).count()); m
}
fn inteiro(bytes: Vec<u8>, dxf: bool) -> Result<CadDocument, String> {
    if dxf { return DxfReader::from_reader(std::io::Cursor::new(bytes)).and_then(|r| r.read()).map_err(|e| e.to_string()); }
    let c = std::io::Cursor::new(bytes); match DwgReader::from_stream_with_options(c.clone(), DwgReadOptions::default()).read() { Ok(d) => Ok(d), Err(first) => { let mut o = DwgReadOptions::default(); o.failsafe = true; DwgReader::from_stream_with_options(c, o).read().map_err(|_| first.to_string()) } }
}
/// Grava em outra versão, relê o que gravou e compara a contagem de tudo
#[wasm_bindgen]
pub fn converter(bytes: Vec<u8>, dxf: bool, version: &str, to_dxf: bool, fix: bool) -> Result<Convertido, JsError> { mudar(bytes, dxf, version, to_dxf, fix, "", &Vec::new()).map(|(rel, bytes)| Convertido { rel, bytes }).map_err(|e| JsError::new(&e)) }
pub fn mudar(bytes: Vec<u8>, dxf: bool, version: &str, to_dxf: bool, fix: bool, ops: &str, fontes: &Fontes) -> Result<(String, Vec<u8>), String> {
    use acadrust::types::DxfVersion as V;
    let v = match version { "AC1009" => V::AC1009, "AC1014" => V::AC1014, "AC1015" => V::AC1015, "AC1018" => V::AC1018, "AC1021" => V::AC1021, "AC1024" => V::AC1024, "AC1027" => V::AC1027, "AC1032" => V::AC1032, _ if version.is_empty() => V::AC1032, _ => return Err("versão desconhecida.".into()) };
    let mut doc = inteiro(bytes, dxf)?; let from = doc.version.as_str(); let v = if version.is_empty() { if doc.version < V::AC1015 { V::AC1015 } else { doc.version } } else { v }; let feito = if ops.is_empty() { Value::Null } else { editar(&mut doc, ops, fontes)? }; let mut fixed = 0; if fix { fixed = doc.repair().actions.len(); }
    let muda = !to_dxf && doc.version != v; let (le, lo) = if muda { doc.drop_version_locked(v) } else { Default::default() }; let soma = |l: Vec<String>| { let mut m: std::collections::BTreeMap<String, usize> = Default::default(); for n in l { *m.entry(n).or_default() += 1 } m }; let (le, lo) = (soma(le), soma(lo));
    let before = contar(&doc); doc.version = v;
    let out = if to_dxf { acadrust::DxfWriter::new(&doc).write_to_vec().map_err(|e| e.to_string())? } else { let mut o = std::io::Cursor::new(Vec::new()); acadrust::DwgWriter::write_to_writer(&mut o, &doc).map_err(|e| e.to_string())?; o.into_inner() };
    drop(doc); let back = inteiro(out.clone(), to_dxf).map_err(|e| format!("o arquivo gravado não pôde ser relido: {e}"))?; let after = contar(&back);
    let mut keys: Vec<&String> = before.keys().chain(after.keys()).collect(); keys.sort(); keys.dedup();
    let diff: Vec<Value> = keys.iter().filter_map(|k| { let (a, b) = (before.get(*k).copied().unwrap_or(0), after.get(*k).copied().unwrap_or(0)); (a != b).then(|| json!([k, a, b])) }).collect();
    Ok((json!({ "from": from, "to": back.version.as_str(), "total": before.values().sum::<usize>(), "diff": diff, "fixed": fixed, "ents": le, "objs": lo, "feito": feito }).to_string(), out))
}

/* ---------- edição ---------- */
fn alca(v: &Value) -> Option<Handle> { u64::from_str_radix(v.as_str()?, 16).ok().map(Handle::new) }
fn por_camada(doc: &mut CadDocument, h: Handle, nome: &str) -> bool {
    let Some(l) = doc.layers.get(nome).map(|l| (l.name.clone(), l.handle)) else { return false }; let Some(e) = doc.get_entity_mut(h) else { return false };
    let c = e.common_mut(); c.layer = l.0; c.layer_handle = Some(l.1); c.raw_record = None; true
}
// Cópia de propriedades, como o pincel do CAD: gerais sempre; de texto, cota e hachura entre objetos do mesmo tipo
fn pincel(doc: &mut CadDocument, para: Handle, de: Handle) -> bool {
    let Some(o) = doc.get_entity(de).cloned() else { return false }; let Some(e) = doc.get_entity_mut(para) else { return false };
    { let (a, c) = (o.common().clone(), e.common_mut()); c.layer = a.layer; c.layer_handle = a.layer_handle; c.color = a.color; c.color_name = a.color_name; c.color_book_handle = a.color_book_handle; c.line_weight = a.line_weight; c.linetype = a.linetype; c.linetype_handle = a.linetype_handle; c.linetype_scale = a.linetype_scale; c.transparency = a.transparency; c.raw_record = None; }
    let mut cota = false;
    match (&o, e) {
        (EntityType::Text(a), EntityType::Text(b)) => { b.style = a.style.clone(); b.height = a.height; b.width_factor = a.width_factor; b.oblique_angle = a.oblique_angle }
        (EntityType::MText(a), EntityType::MText(b)) => { b.style = a.style.clone(); b.height = a.height }
        (EntityType::Text(a), EntityType::MText(b)) => { b.style = a.style.clone(); b.height = a.height }
        (EntityType::MText(a), EntityType::Text(b)) => { b.style = a.style.clone(); b.height = a.height }
        (EntityType::Dimension(a), EntityType::Dimension(b)) => { cota = a.base().style_name != b.base().style_name; b.base_mut().style_name = a.base().style_name.clone(); }
        (EntityType::Leader(a), EntityType::Leader(b)) => b.dimension_style = a.dimension_style.clone(),
        (EntityType::Hatch(a), EntityType::Hatch(b)) => { b.pattern = a.pattern.clone(); b.is_solid = a.is_solid; b.pattern_type = a.pattern_type; b.pattern_angle = a.pattern_angle; b.pattern_scale = a.pattern_scale; b.is_double = a.is_double; b.gradient_color = a.gradient_color.clone() }
        _ => {}
    }
    if cota { let _ = doc.build_dimension_block(para); } true
}
fn mover(doc: &mut CadDocument, h: Handle, m: &[f64]) -> bool {
    use acadrust::types::{Matrix4, Transform}; let k = (m[0] * m[0] + m[1] * m[1]).sqrt(); if m.len() != 6 || !m.iter().all(|x| x.is_finite()) || k < 1e-12 { return false }
    let t = Transform::from_matrix(Matrix4 { m: [[m[0], m[2], 0.0, m[4]], [m[1], m[3], 0.0, m[5]], [0.0, 0.0, k, 0.0], [0.0, 0.0, 0.0, 1.0]] }); let so_anda = (m[0] - 1.0).abs() < 1e-9 && m[1].abs() < 1e-9;
    let bloco = match doc.get_entity_mut(h) { None => return false, Some(e) => { let antes = if let EntityType::Dimension(d) = &*e { Some((d.base().block_name.clone(), d.base().insertion_point)) } else { None }; e.apply_transform(&t); e.common_mut().raw_record = None; antes } };
    // A cota guarda um desenho pronto: refaz com a medida nova ou, se não der, transforma o que existe
    if let (Some((nome, ponto)), false) = (bloco, so_anda) { if doc.build_dimension_block(h).is_err() {
        let l: Vec<Handle> = doc.block_records.get(&nome).map(|b| b.entity_handles.clone()).unwrap_or_default(); for x in l { if let Some(e) = doc.get_entity_mut(x) { e.apply_transform(&t); e.common_mut().raw_record = None; } }
        if let Some(EntityType::Dimension(d)) = doc.get_entity_mut(h) { d.base_mut().insertion_point = ponto; } } }
    true
}
pub type Fontes = Vec<(String, CadDocument)>;
// Tira tudo que prende o objeto ao lugar de onde veio
fn limpa(doc: &mut CadDocument, e: &mut EntityType) {
    fn c(c: &mut acadrust::entities::EntityCommon) { c.handle = Handle::NULL; c.owner_handle = Handle::NULL; c.reactors.clear(); c.xdictionary_handle = None; c.raw_record = None; c.layer_handle = None; c.linetype_handle = None; }
    c(e.common_mut()); match e {
        EntityType::Insert(i) => { for a in &mut i.attributes { c(&mut a.common); a.common.handle = doc.allocate_handle(); } i.seqend_handle = None; i.view_rep_handle = None; }
        EntityType::Hatch(h) => { h.is_associative = false; for p in &mut h.paths { p.boundary_handles.clear(); } }
        EntityType::Leader(l) => l.annotation_handle = Handle::NULL,
        EntityType::Polyline2D(p) => { p.seqend_handle = None; for v in &mut p.vertices { v.handle = doc.allocate_handle(); } }
        EntityType::Polyline3D(p) => { p.seqend_handle = None; for v in &mut p.vertices { v.handle = doc.allocate_handle(); } }
        _ => {}
    }
}
// Copia do outro desenho o que o objeto usa e não existe neste
fn traz(doc: &mut CadDocument, de: &CadDocument, c: &mut acadrust::entities::EntityCommon) {
    if doc.layers.get(&c.layer).is_none() { if let Some(l) = de.layers.get(&c.layer) { let mut n = l.clone(); n.handle = doc.allocate_handle(); n.material = Handle::NULL; n.plotstyle_handle = Handle::NULL; n.xref_block_record_handle = Handle::NULL; tipo_linha(doc, de, &n.line_type.clone()); doc.layers.add_or_replace(n); } else { c.layer = "0".into(); } }
    tipo_linha(doc, de, &c.linetype.clone()); c.color_book_handle = None;
}
fn tipo_linha(doc: &mut CadDocument, de: &CadDocument, nome: &str) { if !nome.is_empty() && doc.line_types.get(nome).is_none() { if let Some(t) = de.line_types.get(nome) { let mut n = t.clone(); n.handle = doc.allocate_handle(); doc.line_types.add_or_replace(n); } } }
fn estilo(doc: &mut CadDocument, de: &CadDocument, nome: &str) { if !nome.is_empty() && doc.text_styles.get(nome).is_none() { if let Some(t) = de.text_styles.get(nome) { let mut n = t.clone(); n.handle = doc.allocate_handle(); doc.text_styles.add_or_replace(n); } } }
fn estilo_cota(doc: &mut CadDocument, de: &CadDocument, nome: &str) { if doc.dim_styles.get(nome).is_none() { if let Some(t) = de.dim_styles.get(nome) { let txt = de.text_styles.iter().find(|s| s.handle == t.dimtxsty_handle).map(|s| s.name.clone()); if let Some(x) = &txt { estilo(doc, de, x); } let mut n = acadrust::tables::DimStyle::new(nome); let h = doc.allocate_handle(); let (a, b) = (t.clone(), n.clone()); n = a; n.dimblk = b.dimblk; n.dimblk1 = b.dimblk1; n.dimblk2 = b.dimblk2; n.dimldrblk = b.dimldrblk; n.handle = h; n.dimtxsty_handle = txt.and_then(|x| doc.text_styles.get(&x).map(|s| s.handle)).unwrap_or(Handle::NULL); doc.dim_styles.add_or_replace(n); } } }
fn adapta(doc: &mut CadDocument, de: &CadDocument, e: &mut EntityType, fundo: usize) -> bool {
    traz(doc, de, e.common_mut()); match e {
        EntityType::Line(_) | EntityType::LwPolyline(_) | EntityType::Polyline2D(_) | EntityType::Polyline3D(_) | EntityType::Arc(_) | EntityType::Circle(_) | EntityType::Ellipse(_) | EntityType::Spline(_) | EntityType::Hatch(_) | EntityType::Solid(_) | EntityType::Point(_) => true,
        EntityType::Text(t) => { estilo(doc, de, &t.style.clone()); true } EntityType::MText(t) => { estilo(doc, de, &t.style.clone()); true } EntityType::AttributeDefinition(t) => { estilo(doc, de, &t.text_style.clone()); true }
        EntityType::Leader(l) => { estilo_cota(doc, de, &l.dimension_style.clone()); true }
        EntityType::Dimension(d) => { estilo_cota(doc, de, &d.base().style_name.clone()); if d.base().block_name.is_empty() { return true } match bloco(doc, de, &d.base().block_name.clone(), "*D", fundo + 1) { Some(n) => { d.base_mut().block_name = n; true } None => false } }
        EntityType::Insert(i) => { for a in &mut i.attributes { traz(doc, de, &mut a.common); estilo(doc, de, &a.text_style.clone()); } match bloco(doc, de, &i.block_name.clone(), if i.block_name.starts_with('*') { "*U" } else { "" }, fundo + 1) { Some(n) => { i.block_name = n; true } None => false } }
        _ => false,
    }
}
// Definição de bloco: a que já existe com o nome vale; blocos anônimos (cotas, dinâmicos) ganham nome novo
fn bloco(doc: &mut CadDocument, de: &CadDocument, nome: &str, anonimo: &str, fundo: usize) -> Option<String> {
    if fundo > 24 { return None } if anonimo.is_empty() && doc.block_records.get(nome).is_some() { return Some(nome.to_string()) } let o = de.block_records.get(nome)?; if o.flags.is_xref { return None }
    let novo = if anonimo.is_empty() { nome.to_string() } else { let n = doc.block_records.iter().filter_map(|b| b.name.strip_prefix(anonimo)?.parse::<u64>().ok()).max().map_or(1, |n| n + 1); format!("{anonimo}{n}") };
    let mut b = acadrust::tables::BlockRecord::new(novo.clone()); b.handle = doc.allocate_handle(); b.block_entity_handle = doc.allocate_handle(); b.block_end_handle = doc.allocate_handle(); b.flags.anonymous = !anonimo.is_empty(); b.units = o.units; b.explodable = o.explodable; b.base_point = o.base_point; b.description = o.description.clone(); let dono = b.handle; let filhos = o.entity_handles.clone(); doc.block_records.add(b).ok()?;
    for h in filhos { let Some(mut e) = de.get_entity(h).cloned() else { continue }; limpa(doc, &mut e); if adapta(doc, de, &mut e, fundo) { e.common_mut().owner_handle = dono; let _ = doc.add_entity(e); } } Some(novo)
}
fn inclui(doc: &mut CadDocument, e: EntityType, espaco: &str) -> Option<Handle> { if espaco.eq_ignore_ascii_case("model") { doc.add_entity(e).ok() } else { let n = doc.objects.values().find_map(|o| match o { ObjectType::Layout(l) if l.name.eq_ignore_ascii_case(espaco) => Some(l.name.clone()), _ => None })?; doc.add_entity_to_layout(e, &n).ok() } }
fn seis(v: &Value) -> Option<Vec<f64>> { let m: Vec<f64> = v.as_array()?.iter().filter_map(|x| x.as_f64()).collect(); (m.len() == 6 && m.iter().all(|x| x.is_finite())).then_some(m) }
fn copia(doc: &mut CadDocument, de: Handle, m: &[f64], fonte: Option<&CadDocument>, espaco: &str) -> Option<Handle> {
    let mut e = fonte.map_or_else(|| doc.get_entity(de), |d| d.get_entity(de)).cloned()?; if matches!(e, EntityType::Viewport(_)) { return None } limpa(doc, &mut e);
    if let Some(d) = fonte { if !adapta(doc, d, &mut e, 0) { return None } } else if let EntityType::Dimension(d) = &mut e { let n = d.base().block_name.clone(); if !n.is_empty() { let eu = doc.clone(); d.base_mut().block_name = bloco(doc, &eu, &n, "*D", 1).unwrap_or_default(); } }
    let h = inclui(doc, e, espaco)?; mover(doc, h, m); Some(h)
}
fn camada_de(doc: &CadDocument, v: &Value) -> String { v["camada"].as_str().and_then(|n| doc.layers.get(n)).map_or_else(|| "0".into(), |l| l.name.clone()) }
fn aplicar(doc: &mut CadDocument, espaco: &str, seq: &[Value], t: &mut HashMap<String, Handle>, fontes: &Fontes) -> (usize, usize) {
    let (mut ok, mut falhou) = (0, 0); for x in seq {
        let quem = |v: &Value, t: &HashMap<String, Handle>| v.as_str().and_then(|s| t.get(s).copied()).or_else(|| alca(v)); let tok = x[0].as_str().unwrap_or("").to_string();
        let feito = match x[1].as_str().unwrap_or("") {
            "copia" => { let f = match x[4].as_str() { Some(p) => match fontes.iter().find(|f| f.0 == p) { Some(f) => Some(&f.1), None => { falhou += 1; continue } }, None => None }; match (if f.is_some() { alca(&x[2]) } else { quem(&x[2], t) }, seis(&x[3])) { (Some(d), Some(m)) => copia(doc, d, &m, f, espaco).map(|h| { t.insert(tok, h); }).is_some(), _ => false } }
            "nota" => { let v = &x[2]; let h = v["h"].as_f64().unwrap_or(2.5).max(1e-6); let mut e = acadrust::entities::MText::new(); e.value = v["texto"].as_str().unwrap_or("").to_string(); e.insertion_point = Vector3::new(v["x"].as_f64().unwrap_or(0.0), v["y"].as_f64().unwrap_or(0.0), 0.0); e.height = h; e.rectangle_width = 0.0; e.style = v["estilo"].as_str().and_then(|n| doc.text_styles.get(n)).or_else(|| doc.text_styles.iter().find(|s| s.handle == doc.header.current_text_style_handle || (doc.header.current_text_style_handle.value() == 0 && s.name == doc.header.current_text_style_name))).map_or_else(|| "Standard".into(), |s| s.name.clone());
                if v["direita"].as_bool() == Some(true) { e.attachment_point = acadrust::entities::mtext::AttachmentPoint::MiddleRight } else if v["meio"].as_bool() == Some(true) { e.attachment_point = acadrust::entities::mtext::AttachmentPoint::MiddleLeft } e.common.layer = camada_de(doc, v); inclui(doc, EntityType::MText(Box::new(e)), espaco).map(|h| { t.insert(tok, h); }).is_some() }
            "linha" => { let v = &x[2]; let p: Vec<acadrust::types::Vector2> = v["pts"].as_array().map(|a| a.iter().filter_map(|q| Some(acadrust::types::Vector2::new(q[0].as_f64()?, q[1].as_f64()?))).collect()).unwrap_or_default(); if p.len() < 2 { false } else { let mut e = acadrust::entities::LwPolyline::from_points(p); e.is_closed = v["fecha"].as_bool() == Some(true); if let Some(s) = v["seta"].as_f64() { if let Some(q) = e.vertices.first_mut() { q.start_width = 0.0; q.end_width = s; } } e.common.layer = camada_de(doc, v); inclui(doc, EntityType::LwPolyline(e), espaco).map(|h| { t.insert(tok, h); }).is_some() } }
            "pincel" => match (quem(&x[0], t), quem(&x[2], t)) { (Some(a), Some(b)) => pincel(doc, a, b), _ => false },
            "camada" => match (quem(&x[0], t), x[2].as_str()) { (Some(a), Some(n)) => por_camada(doc, a, n), _ => false },
            "texto" => match (quem(&x[0], t), x[2].as_str()) { (Some(h), Some(v)) => { let r = match doc.get_entity_mut(h) { Some(e) => { e.common_mut().raw_record = None; match e { EntityType::Text(q) => { q.value = v.replace(['\n', '\r'], " "); 1 } EntityType::MText(q) => { q.value = v.to_string(); 1 } EntityType::AttributeDefinition(q) => { q.default_value = v.to_string(); 1 } EntityType::Dimension(d) => { d.base_mut().text = v.to_string(); d.base_mut().user_text = (!v.is_empty()).then(|| v.to_string()); 2 } _ => 0 } } None => 0 }; if r == 2 { doc.build_dimension_block(h).is_ok() } else { r == 1 } } _ => false },
            "atributo" => match (quem(&x[0], t), x[2].as_u64(), x[3].as_str()) { (Some(h), Some(n), Some(v)) => match doc.get_entity_mut(h) { Some(EntityType::Insert(i)) => { i.common.raw_record = None; match i.attributes.get_mut(n as usize) { Some(a) => { a.common.raw_record = None; a.value = v.to_string(); if let Some(m) = &mut a.embedded_mtext { m.value = v.to_string(); } a.single_line_value = None; true } None => false } } _ => false }, _ => false },
            _ => false,
        }; if feito { ok += 1 } else { falhou += 1 }
    } (ok, falhou)
}
fn camadas_novas(doc: &mut CadDocument, l: &[Value]) -> usize {
    let mut n = 0; for l in l {
        let nome = l["nome"].as_str().unwrap_or("").trim().to_string(); if nome.is_empty() { continue } if doc.layers.get(&nome).is_none() { let mut n = acadrust::tables::Layer::new(nome.clone()); n.handle = doc.allocate_handle(); doc.layers.add_or_replace(n); }
        if let Some(c) = doc.layers.get_mut(&nome) {
            if let Some(b) = l["desligada"].as_bool() { c.flags.off = b } if let Some(b) = l["congelada"].as_bool() { c.flags.frozen = b } if let Some(b) = l["travada"].as_bool() { c.flags.locked = b } if let Some(b) = l["imprime"].as_bool() { c.is_plottable = b }
            if let Some(q) = l["cor"].as_array() { let q: Vec<u8> = q.iter().filter_map(|x| x.as_u64().map(|x| x.min(255) as u8)).collect(); if q.len() == 3 { c.color = match (1..=255u8).find(|i| acadrust::types::aci_to_rgb(*i) == Some((q[0], q[1], q[2]))) { Some(i) => acadrust::types::Color::Index(i), None => acadrust::types::Color::Rgb { r: q[0], g: q[1], b: q[2] } }; c.color_name = None; c.book_name = None; } }
        } n += 1;
    } n
}
pub fn editar(doc: &mut CadDocument, ops: &str, fontes: &Fontes) -> Result<Value, String> {
    let o: Value = serde_json::from_str(ops).map_err(|e| e.to_string())?; let vazio = Vec::new(); let mut ok = camadas_novas(doc, o["camadas"].as_array().unwrap_or(&vazio)); let mut falhou = 0;
    for e in o["espacos"].as_array().unwrap_or(&vazio) {
        let mut t: HashMap<String, Handle> = HashMap::new(); let l = |k: &str| e[k].as_array().cloned().unwrap_or_default(); let (a, b) = aplicar(doc, e["nome"].as_str().unwrap_or("Model"), &l("seq"), &mut t, fontes); ok += a; falhou += b; let quem = |v: &Value| v.as_str().and_then(|s| t.get(s).copied()).or_else(|| alca(v));
        for x in l("mover") { if quem(&x[0]).zip(seis(&x[1])).is_some_and(|(h, m)| mover(doc, h, &m)) { ok += 1 } else { falhou += 1 } }
        let del: Vec<Handle> = l("apagar").iter().filter_map(|v| quem(v)).collect(); let n = del.iter().filter(|h| doc.get_entity(**h).is_some()).count(); let q = del.len(); drop(doc.remove_entities(del)); ok += n; falhou += q - n;
    }
    Ok(json!({ "ok": ok, "falhou": falhou }))
}
#[wasm_bindgen]
impl Desenho {
    /// Outro desenho, de onde vieram objetos colados
    pub fn fonte(&mut self, nome: String, bytes: Vec<u8>, dxf: bool) -> Result<(), JsError> { let d = Desenho::ler(bytes, dxf).map_err(|e| JsError::new(&e))?; self.fontes.retain(|f| f.0 != nome); self.fontes.push((nome, d.doc)); Ok(()) }
    /// Só os objetos pedidos, já com as edições; no fim do meta vai a lista [identificador, handle]
    pub fn previa(&self, espaco: &str, camadas: &str, seq: &str, alvos: &str) -> Result<Folha, JsError> { self.ver(espaco, camadas, seq, alvos).map_err(|e| JsError::new(&e)) }
    /// Textos que podem ser corrigidos: [tipo, texto, altura, atributos [etiqueta, valor]]
    pub fn textos(&self, espaco: &str, camadas: &str, seq: &str, alvo: &str) -> Result<String, JsError> {
        let (doc, t) = self.com(espaco, camadas, seq).map_err(|e| JsError::new(&e))?; let h = t.get(alvo).copied().or_else(|| alca(&json!(alvo)));
        Ok(match h.and_then(|h| doc.get_entity(h)) { Some(EntityType::Text(x)) => json!(["texto", x.value, x.height, []]), Some(EntityType::MText(x)) => json!(["paragrafo", x.value, x.height, []]), Some(EntityType::AttributeDefinition(x)) => json!(["texto", x.default_value, x.height, []]), Some(EntityType::Dimension(d)) => json!(["cota", d.base().user_text.clone().unwrap_or_else(|| d.base().text.clone()), d.base().actual_measurement, []]), Some(EntityType::Insert(i)) => json!(["bloco", i.block_name, 0, i.attributes.iter().map(|a| json!([a.tag, a.value, a.flags.invisible])).collect::<Vec<_>>()]), _ => json!(null) }.to_string())
    }
    pub fn estilos(&self) -> String { json!([self.doc.text_styles.iter().map(|s| s.name.clone()).collect::<Vec<_>>(), self.doc.header.text_height, self.doc.header.current_text_style_name, self.doc.header.dim_text_height * self.doc.header.dim_scale]).to_string() }
}
impl Desenho {
    pub fn com(&self, espaco: &str, camadas: &str, seq: &str) -> Result<(CadDocument, HashMap<String, Handle>), String> { let c: Vec<Value> = serde_json::from_str(camadas).map_err(|e| e.to_string())?; let s: Vec<Value> = serde_json::from_str(seq).map_err(|e| e.to_string())?; let mut doc = self.doc.clone(); let mut t = HashMap::new(); camadas_novas(&mut doc, &c); aplicar(&mut doc, espaco, &s, &mut t, &self.fontes); Ok((doc, t)) }
    pub fn ver(&self, espaco: &str, camadas: &str, seq: &str, alvos: &str) -> Result<Folha, String> {
        let (mut doc, t) = self.com(espaco, camadas, seq)?; let a: Vec<String> = serde_json::from_str(alvos).map_err(|e| e.to_string())?; let l: Vec<(String, Handle)> = a.into_iter().filter_map(|n| { let h = t.get(&n).copied().or_else(|| alca(&json!(n)))?; doc.get_entity(h).map(|_| (n, h)) }).collect();
        let casa = casa_de(&doc, espaco).ok_or("folha não encontrada.")?; if let Some(b) = doc.block_records.iter_mut().find(|b| b.handle == casa) { b.entity_handles = l.iter().map(|x| x.1).collect(); }
        let mut f = self.folha_de(&doc, espaco, false); let nomes: Vec<Value> = l.iter().map(|x| json!([x.0, format!("{:X}", x.1.value())])).collect(); let mut m: Value = serde_json::from_str(&f.meta).map_err(|e| e.to_string())?; m["alvos"] = json!(nomes); f.meta = m.to_string(); Ok(f)
    }
}
fn casa_de(doc: &CadDocument, name: &str) -> Option<Handle> { if name.eq_ignore_ascii_case("model") { doc.block_records.iter().find(|b| b.name.eq_ignore_ascii_case("*Model_Space")).map(|b| b.handle) } else { doc.objects.values().find_map(|o| match o { ObjectType::Layout(l) if l.name.eq_ignore_ascii_case(name) => Some(l.block_record), _ => None }) } }
/// Grava as edições; os desenhos de onde se colou algo entram antes, com `fonte`
#[wasm_bindgen]
pub struct Gravador { fontes: Fontes }
#[wasm_bindgen]
impl Gravador {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Gravador { Gravador { fontes: Vec::new() } }
    pub fn fonte(&mut self, nome: String, bytes: Vec<u8>, dxf: bool) -> Result<(), JsError> { let d = abrir(bytes, dxf).map_err(|e| JsError::new(&e))?; self.fontes.push((nome, d)); Ok(()) }
    pub fn gravar(&self, bytes: Vec<u8>, dxf: bool, version: &str, to_dxf: bool, ops: &str) -> Result<Convertido, JsError> { mudar(bytes, dxf, version, to_dxf, false, ops, &self.fontes).map(|(rel, bytes)| Convertido { rel, bytes }).map_err(|e| JsError::new(&e)) }
}
