// Cor do CAD na tela: tons claros demais escurecem no fundo claro, e escuros demais clareiam no fundo escuro
import { toLin } from './malha.js';
const lum = c => .3 * c[0] + .59 * c[1] + .11 * c[2], fim = c => c.map(x => Math.round(toLin(Math.min(255, x) / 255) * 255));
export const claro = (rgb, auto) => { let c = auto ? [28, 34, 40] : rgb.slice(0, 3); const l = lum(c); if (l > 150) c = c.map(x => x * 110 / l * .95); return fim(c); };
export const escuro = (rgb, auto) => { let c = auto ? [240, 243, 246] : rgb.slice(0, 3); if (lum(c) < 70) c = c.map(x => 70 + x * .73); return fim(c); };
