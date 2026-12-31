// Converte um projeto do Revit em IFC4 com a biblioteca rvt (Apache-2.0)
use rvt::RevitFile;
use rvt::control::{ProgressEvent, WalkerControl};
use rvt::ifc::step_writer::{StepOptions, write_step_to};
use rvt::ifc::{ExportOptions, ExportQualityMode, run_export_with_limits_and_control};
use rvt::reader::OpenLimits;
use std::cell::RefCell;
use wasm_bindgen::prelude::*;

thread_local!(static AVISA: RefCell<Option<js_sys::Function>> = const { RefCell::new(None) });
fn avisa(e: ProgressEvent) {
    AVISA.with(|a| if let Some(f) = a.borrow().as_ref() {
        let t = e.total.map_or(JsValue::NULL, |t| JsValue::from_f64(t as f64));
        let _ = f.call3(&JsValue::NULL, &JsValue::from_str(e.stage.as_str()), &JsValue::from_f64(e.done as f64), &t);
    });
}
#[wasm_bindgen]
pub struct Saida { ifc: Vec<u8>, diag: String }
#[wasm_bindgen]
impl Saida {
    pub fn ifc(&mut self) -> Vec<u8> { std::mem::take(&mut self.ifc) }
    pub fn diag(&self) -> String { self.diag.clone() }
}
fn erro<E: std::fmt::Display>(e: E) -> JsValue { JsValue::from_str(&e.to_string()) }

#[wasm_bindgen]
pub fn converte(bytes: Vec<u8>, progresso: Option<js_sys::Function>) -> Result<Saida, JsValue> {
    std::panic::set_hook(Box::new(|i| wasm_bindgen::throw_str(&format!("panic: {i}"))));
    AVISA.with(|a| *a.borrow_mut() = progresso);
    let mut f = RevitFile::open_bytes_with_limits(bytes, OpenLimits::default()).map_err(erro)?;
    let o = ExportOptions::default().with_mode(ExportQualityMode::parse("geometry").map_err(erro)?);
    let r = run_export_with_limits_and_control(&mut f, &o, rvt::walker::WalkerLimits::default(), &WalkerControl::new().with_progress(avisa)).map_err(erro)?;
    let diag = serde_json::to_string(&r.diagnostics).map_err(erro)?;
    let mut ifc = Vec::new();
    write_step_to(&r.model, &StepOptions::default(), &mut ifc).map_err(erro)?;
    Ok(Saida { ifc, diag })
}
