// Le arquivos nativos de CAD (cadmpeg, Apache-2.0) e entrega STEP, avisos e ocorrencias da montagem
use cadmpeg_codec_inventor::InventorCodec;
use cadmpeg_codec_step::StepCodec;
use cadmpeg_ir::codec::write::{target::TargetRequest, EncodeInput, Encoder};
use cadmpeg_ir::{Codec, DecodeOptions};
use std::io::Cursor;
use wasm_bindgen::prelude::*;

/// Devolve [json, step]: json tem perdas, cobertura, ocorrencias e definicoes; step vem vazio quando nao ha geometria
#[wasm_bindgen]
pub fn inventor(bytes: &[u8]) -> Result<js_sys::Array, JsError> {
    let mut c = Cursor::new(bytes);
    let r = InventorCodec.decode(&mut c, &DecodeOptions::default()).map_err(|e| JsError::new(&format!("{e}")))?;
    let ir = r.ir();
    let j = serde_json::json!({ "fonte": ir.source, "relatorio": r.report(), "ocorrencias": ir.model.occurrences, "definicoes": ir.model.product_definitions, "corpos": ir.geometry.bodies.len(), "faces": ir.geometry.faces.len() });
    let out = js_sys::Array::new();
    out.push(&JsValue::from_str(&j.to_string()));
    let mut step = Vec::new();
    if !ir.geometry.faces.is_empty() {
        StepCodec::default().plan(EncodeInput::new(ir, None).with_target(TargetRequest::Explicit("step:ap214"))).map_err(|e| JsError::new(&format!("{e}")))?.write_to(&mut step).map_err(|e| JsError::new(&format!("{e}")))?;
    }
    out.push(&js_sys::Uint8Array::from(&step[..]));
    Ok(out)
}
