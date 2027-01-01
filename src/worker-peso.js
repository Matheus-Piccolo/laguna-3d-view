// Peso: calcula volume e centro de cada peça fora da janela, para ela não travar
import { massa } from './massa.js';
self.onmessage = ({ data: { k, P, n } }) => { const out = []; let a = 0; for (const x of n) { let r; try { r = massa(P.subarray(a, a + x)); } catch { r = { v: 0, c: [0, 0, 0], aberta: true }; } out.push(r); a += x; } self.postMessage({ k, out }); };
