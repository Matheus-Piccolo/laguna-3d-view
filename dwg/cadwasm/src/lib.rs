//! Leitura e gravação de DWG/DXF 3D para o Visualizador IFC.
use acadrust::entities::polyface_mesh::{PolyfaceFace, PolyfaceMesh, PolyfaceVertex};
use acadrust::render::{self, CompileOptions, SolidStyle, StandardVisualStyle, VisualStyleRequest};
use acadrust::types::{Color, Vector3};
use acadrust::{CadDocument, DwgReadOptions, DwgReader, DwgWriter, DxfReader, EntityType, Handle};
use serde_json::{json, Value};
use std::collections::HashMap;
use wasm_bindgen::prelude::*;
pub mod desenho;

fn kind(e: &EntityType) -> &'static str {
    match e {
        EntityType::Solid3D(_) => "solid", EntityType::Body(_) => "solid", EntityType::Region(_) => "face",
        EntityType::Surface(_) => "face", EntityType::Face3D(_) => "face", EntityType::Mesh(_) => "mesh",
        EntityType::PolyfaceMesh(_) => "mesh", EntityType::PolygonMesh(_) => "mesh", EntityType::Insert(_) => "insert", _ => "",
    }
}
/// Metros por unidade do desenho ($INSUNITS); sem unidade vale milímetro.
fn metres(code: i16) -> Option<f64> {
    Some(match code { 1 => 0.0254, 2 => 0.3048, 4 => 0.001, 5 => 0.01, 6 => 1.0, 7 => 1000.0, 8 => 2.54e-8, 9 => 2.54e-5, 10 => 0.9144, 13 => 1e-6, 14 => 0.1, _ => return None })
}

#[wasm_bindgen]
pub struct Cad { meta: String, pos: Vec<f64>, nrm: Vec<i8>, idx: Vec<u32> }
#[wasm_bindgen]
impl Cad {
    pub fn meta(&self) -> String { self.meta.clone() }
    pub fn pos(&self) -> Vec<f64> { self.pos.clone() }
    pub fn nrm(&self) -> Vec<i8> { self.nrm.clone() }
    pub fn idx(&self) -> Vec<u32> { self.idx.clone() }
}

fn load(bytes: Vec<u8>, dxf: bool) -> Result<CadDocument, String> {
    if dxf { return DxfReader::from_reader(std::io::Cursor::new(bytes)).and_then(|r| r.read()).map_err(|e| e.to_string()); }
    let mut o = DwgReadOptions::default();
    o.skip_roundtrip_data = true; o.solids_only = true; o.defer_solid_reference_point = true;
    let c = std::io::Cursor::new(bytes);
    match DwgReader::from_stream_with_options(c.clone(), o.clone()).read() {
        Ok(d) => Ok(d),
        // arquivo com partes danificadas: recupera o que der
        Err(first) => { o.failsafe = true; DwgReader::from_stream_with_options(c, o).read().map_err(|_| first.to_string()) }
    }
}

/// Lê a parte `part` de `parts` do desenho. Tolerância em milímetros.
#[wasm_bindgen]
pub fn read_cad(bytes: Vec<u8>, dxf: bool, tol_mm: f64, part: usize, parts: usize) -> Result<Cad, JsError> {
    read(bytes, dxf, tol_mm, part, parts).map_err(|e| JsError::new(&e))
}
pub fn read(bytes: Vec<u8>, dxf: bool, tol_mm: f64, part: usize, parts: usize) -> Result<Cad, String> {
    let mut doc = load(bytes, dxf)?;
    // Divide o trabalho entre os processos; malhas prontas são rápidas e ficam todas no primeiro
    let mut n = 0usize; let mut del: Vec<Handle> = Vec::new();
    for e in doc.entities() {
        let k = kind(e);
        let keep = match k { "" => false, "insert" => true, "mesh" => part == 0, _ => { n += 1; n % parts == part } };
        if !keep { del.push(e.common().handle) }
    }
    drop(doc.remove_entities(del));
    let code = doc.header.insertion_units; let unit = metres(code); let k = unit.unwrap_or(0.001);
    let scene = render::compile(&doc, &CompileOptions {
        visual_style: VisualStyleRequest::Standard(StandardVisualStyle::GouraudShaded), solid_style: SolidStyle::ShadedWithEdges,
        chord_tolerance: Some(tol_mm * 0.001 / k), curve_samples: false, ..Default::default()
    });
    let (mut pos, mut nrm, mut idx) = (Vec::<f64>::new(), Vec::<i8>::new(), Vec::<u32>::new());
    let mut items: Vec<Value> = Vec::new(); let mut inserts: HashMap<Handle, ()> = HashMap::new();
    let mut weld: HashMap<([i64; 3], [i8; 3]), u32> = HashMap::new();
    let mut cur: Option<(Handle, std::sync::Arc<[Handle]>)> = None; let mut start = (0usize, 0usize); let mut head = json!(null);
    let flush = |items: &mut Vec<Value>, head: &mut Value, start: &mut (usize, usize), nv: usize, ni: usize| {
        if !head.is_null() && ni > start.1 { let mut h = head.take(); h["v"] = json!([start.0, nv - start.0]); h["i"] = json!([start.1, ni - start.1]); items.push(h); }
        *start = (nv, ni);
    };
    for f in &scene.fills {
        let Some(e) = doc.get_entity(f.source.handle) else { continue }; let kd = kind(e); if kd.is_empty() || kd == "insert" { continue }
        let key = (f.source.handle, f.source.insert_path.clone());
        if cur.as_ref() != Some(&key) {
            flush(&mut items, &mut head, &mut start, pos.len() / 3, idx.len()); weld.clear();
            let st = &f.style; let rgb = if st.aci7 { [190, 195, 200] } else { st.rgb };
            let named = f.source.insert_path.iter().filter_map(|h| doc.get_entity(*h)).chain(std::iter::once(e)).find_map(|e| e.common().extended_data.get_record("VISUALIZADOR_IFC"));
            let name = named.and_then(|r| r.values.iter().find_map(|v| match v { acadrust::xdata::XDataValue::String(s) => Some(s.clone()), _ => None }));
            for h in f.source.insert_path.iter() { inserts.insert(*h, ()); }
            head = json!({ "h": format!("{:X}", f.source.handle.value()), "k": kd, "t": e.as_entity().entity_type(), "l": st.layer, "c": format!("#{:02x}{:02x}{:02x}", rgb[0], rgb[1], rgb[2]), "o": st.opacity, "n": name,
                "p": f.source.insert_path.iter().map(|h| format!("{:X}", h.value())).collect::<Vec<_>>() });
            cur = Some(key);
        }
        for (t, tri) in f.triangles.chunks_exact(3).enumerate() {
            let face = (tri[1] - tri[0]).cross(&(tri[2] - tri[0])); let fl = face.length(); if !(fl > 0.0) { continue }
            let mut id = [0u32; 3];
            for j in 0..3 {
                let p = tri[j]; let nn = f.normals.get(t * 3 + j).copied().unwrap_or(face / fl); let l = nn.length().max(1e-30);
                let q = [(nn.x / l * 127.0) as i8, (nn.y / l * 127.0) as i8, (nn.z / l * 127.0) as i8];
                let g = [(p.x * 1e4).round() as i64, (p.y * 1e4).round() as i64, (p.z * 1e4).round() as i64];
                id[j] = *weld.entry((g, q)).or_insert_with(|| { pos.extend([p.x * k, p.y * k, p.z * k]); nrm.extend(q); (pos.len() / 3 - 1 - start.0) as u32 });
            }
            if id[0] != id[1] && id[1] != id[2] && id[0] != id[2] { idx.extend(id) }
        }
    }
    flush(&mut items, &mut head, &mut start, pos.len() / 3, idx.len());
    let blocks: serde_json::Map<String, Value> = inserts.keys().filter_map(|h| match doc.get_entity(*h) {
        Some(EntityType::Insert(i)) => Some((format!("{:X}", h.value()), json!({ "b": i.block_name, "l": i.common.layer,
            "a": i.attributes.iter().filter(|a| !a.value.trim().is_empty()).map(|a| json!([a.tag, a.value])).collect::<Vec<_>>() }))), _ => None }).collect();
    let lost: Vec<Value> = scene.fallbacks.iter().map(|f| json!([f.kind, format!("{:X}", f.source.handle.value())])).collect();
    let meta = json!({ "items": items, "blocks": blocks, "lost": lost, "units": code, "known": unit.is_some() }).to_string();
    Ok(Cad { meta, pos, nrm, idx })
}

/// Grava malhas (coordenadas em mm) em um DWG 2010. meta: [{ n, l, c, v:[início, qtd], i:[início, qtd] }]
#[wasm_bindgen]
pub fn write_dwg(meta: &str, pos: &[f64], idx: &[u32]) -> Result<Vec<u8>, JsError> { write(meta, pos, idx).map_err(|e| JsError::new(&e)) }
pub fn write(meta: &str, pos: &[f64], idx: &[u32]) -> Result<Vec<u8>, String> {
    let meta: Value = serde_json::from_str(meta).map_err(|e| e.to_string())?;
    let none = Vec::new(); let items = meta["items"].as_array().unwrap_or(&none); let ins = meta["ins"].as_array().unwrap_or(&none);
    let mut doc = CadDocument::with_version(acadrust::types::DxfVersion::AC1024);
    doc.header.insertion_units = 4;
    let _ = doc.app_ids.add(acadrust::tables::AppId::new("VISUALIZADOR_IFC"));
    let mut layers: std::collections::HashSet<String> = Default::default();
    let rgb = |s: &str| { let b = |i: usize| u8::from_str_radix(s.get(i..i + 2).unwrap_or("80"), 16).unwrap_or(128); Color::Rgb { r: b(1), g: b(3), b: b(5) } };
    let two = |v: &Value, k: &str| (v[k][0].as_u64().unwrap_or(0) as usize, v[k][1].as_u64().unwrap_or(0) as usize);
    // Peças repetidas: a malha fica uma vez só num bloco, e cada cópia é uma inserção
    let mut blocks: HashMap<u64, (String, Handle)> = HashMap::new();
    for it in items { if let Some(b) = it["b"].as_u64() { if !blocks.contains_key(&b) {
        let name = format!("LAGUNA_{b}"); let h = doc.allocate_handle(); let (h1, h2) = (doc.allocate_handle(), doc.allocate_handle());
        let mut rec = acadrust::tables::BlockRecord::new(name.clone()); rec.handle = h; rec.block_entity_handle = h1; rec.block_end_handle = h2; rec.units = 4;
        doc.block_records.add(rec).map_err(|e| e.to_string())?; blocks.insert(b, (name, h)); } } }
    let clean = |s: &str| -> String { s.chars().map(|c| if "<>/\\\":;?*|=`,".contains(c) || c.is_control() { '_' } else { c }).take(200).collect() };
    for it in items {
        let own = it["b"].as_u64().and_then(|b| blocks.get(&b)).map(|b| b.1);
        let (vs, vn) = two(it, "v"); let (is, inn) = two(it, "i"); let color = rgb(it["c"].as_str().unwrap_or("#808080"));
        let layer = if own.is_some() { "0".to_string() } else { clean(it["l"].as_str().unwrap_or("0")) };
        if layer != "0" && layers.insert(layer.clone()) { let mut l = acadrust::tables::Layer::new(layer.clone()); l.color = color; let _ = doc.layers.add(l); }
        let p = |i: usize| { let k = (vs + i) * 3; Vector3::new(pos[k], pos[k + 1], pos[k + 2]) };
        let tri = &idx[is..is + inn];
        // aresta entre triângulos quase coplanares sai invisível, para o AutoCAD não mostrar a malha interna
        let nor: Vec<Vector3> = tri.chunks_exact(3).map(|t| { let n = (p(t[1] as usize) - p(t[0] as usize)).cross(&(p(t[2] as usize) - p(t[0] as usize))); let l = n.length(); if l > 0.0 { n / l } else { n } }).collect();
        let mut edges: HashMap<(u32, u32), (u32, u32, u32)> = HashMap::new(); let ek = |a: u32, b: u32| if a < b { (a, b) } else { (b, a) };
        for (i, t) in tri.chunks_exact(3).enumerate() { for j in 0..3 { let e = edges.entry(ek(t[j], t[(j + 1) % 3])).or_insert((i as u32, u32::MAX, 0)); e.2 += 1; if e.2 == 2 { e.1 = i as u32 } } }
        let hidden = |a: u32, b: u32| edges.get(&ek(a, b)).is_some_and(|e| e.2 == 2 && nor[e.0 as usize].dot(&nor[e.1 as usize]) > 0.94);
        let _ = vn; let mut map: HashMap<u32, i16> = HashMap::new(); let mut m = PolyfaceMesh::new();
        let mut put = |m: &mut PolyfaceMesh| -> Result<(), String> {
            if m.faces.is_empty() { return Ok(()) } let mut out = std::mem::replace(m, PolyfaceMesh::new()); out.common.layer = layer.clone(); out.common.color = color; if let Some(h) = own { out.common.owner_handle = h; }
            if let Some(n) = it["n"].as_str().filter(|n| !n.is_empty()) { let mut r = acadrust::xdata::ExtendedDataRecord::new("VISUALIZADOR_IFC"); r.values.push(acadrust::xdata::XDataValue::String(n.chars().take(120).collect())); out.common.extended_data.add_record(r); }
            doc.add_entity(EntityType::PolyfaceMesh(out)).map(|_| ()).map_err(|e| e.to_string()) };
        for t in tri.chunks_exact(3) {
            if map.len() > 32000 { put(&mut m)?; map.clear(); }
            let v: Vec<i16> = t.iter().map(|&i| *map.entry(i).or_insert_with(|| { m.vertices.push(PolyfaceVertex::new(p(i as usize))); m.vertices.len() as i16 })).collect();
            m.faces.push(PolyfaceFace::triangle_with_visibility(v[0], v[1], v[2], hidden(t[0], t[1]), hidden(t[1], t[2]), hidden(t[2], t[0])));
        }
        put(&mut m)?;
    }
    for it in ins {
        let Some((name, _)) = it["b"].as_u64().and_then(|b| blocks.get(&b)) else { continue }; let m: Vec<f64> = it["m"].as_array().map(|a| a.iter().map(|x| x.as_f64().unwrap_or(0.0)).collect()).unwrap_or_default(); if m.len() != 12 { continue }
        // giro qualquer = direção normal + ângulo no plano dela, com o ponto no sistema da própria peça (OCS)
        let z = Vector3::new(m[2], m[5], m[8]); let x = Vector3::new(m[0], m[3], m[6]); let t = Vector3::new(m[9], m[10], m[11]);
        let ax = if z.x.abs() < 1.0 / 64.0 && z.y.abs() < 1.0 / 64.0 { Vector3::UNIT_Y.cross(&z) } else { Vector3::UNIT_Z.cross(&z) }; let ax = ax / ax.length(); let ay = z.cross(&ax);
        let mut e = acadrust::entities::Insert::new(name.clone(), Vector3::new(t.dot(&ax), t.dot(&ay), t.dot(&z))); e.normal = z; e.rotation = x.dot(&ay).atan2(x.dot(&ax));
        let layer = clean(it["l"].as_str().unwrap_or("0")); if layer != "0" && layers.insert(layer.clone()) { let mut l = acadrust::tables::Layer::new(layer.clone()); l.color = rgb(it["c"].as_str().unwrap_or("#808080")); let _ = doc.layers.add(l); }
        e.common.layer = layer;
        if let Some(n) = it["n"].as_str().filter(|n| !n.is_empty()) { let mut r = acadrust::xdata::ExtendedDataRecord::new("VISUALIZADOR_IFC"); r.values.push(acadrust::xdata::XDataValue::String(n.chars().take(120).collect())); e.common.extended_data.add_record(r); }
        doc.add_entity(EntityType::Insert(e)).map_err(|e| e.to_string())?;
    }
    let mut out = std::io::Cursor::new(Vec::new()); DwgWriter::write_to_writer(&mut out, &doc).map_err(|e| e.to_string())?; Ok(out.into_inner())
}
