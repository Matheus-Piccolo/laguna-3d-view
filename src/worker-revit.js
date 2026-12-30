// Converte um projeto do Revit em IFC, na memória e sem internet; daí em diante ele segue o caminho dos IFC
import init, { converte } from '../dwg/rvtwasm/rvtwasm.js';

const FASES = { 'schema-parse': .05, 'candidate-scan': .1, 'element-decode': .25, 'partition-scan': .45, 'partition-recovery': .6, 'saved-graphics': .75, 'saved-meshes': .85 };
self.onmessage = async ({ data: d }) => {
  try {
    await init({ module_or_path: d.wasm + 'rvtwasm.wasm' }); const r = converte(d.bytes, (f, n, t) => { const a = FASES[f] ?? .5; self.postMessage({ t: 'progress', p: a + (t ? .1 * Math.min(1, n / t) : 0) }); });
    const diag = JSON.parse(r.diag()), ifc = r.ifc(); 
    // Material sem cor definida chega como preto puro; em cinza dá para ver as faces
    { const P = new TextEncoder().encode('IFCCOLOURRGB($,0.000000,0.000000,0.000000)'), n = new TextEncoder().encode('0.620000,0.640000,0.660000'); for (let i = 0; (i = ifc.indexOf(0x52, i)) >= 0; i++) { let k = 0; while (k < 33 && ifc[i + k] === P[9 + k]) k++; if (k === 33) ifc.set(n, i + 6); } }
    self.postMessage({ t: 'done', ifc, diag }, [ifc.buffer]);
  } catch (e) { self.postMessage({ t: 'error', msg: String(e?.message || e) }); }
};
