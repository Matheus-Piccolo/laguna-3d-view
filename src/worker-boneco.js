// Boneco de 1,80 m para dar noção de escala: corpo feito de anéis elípticos, em metros, com os pés em Z = 0 e virado para -Y
import { newChunk, finish, toLin } from './malha.js';

const post = (m, t) => self.postMessage(m, t || []), PELE = '#d8a583', CAMISA = '#0b5c8c', CALCA = '#3d4a57', SAPATO = '#22282e', CABELO = '#4a3628', LADOS = 28;
const PECAS = [
  // [cor, eixo, anéis [posição no eixo, centro a, centro b, raio a, raio b]]
  [CAMISA, 'z', [[.93, 0, 0, .05, .04], [.935, 0, 0, .160, .105], [1.0, 0, 0, .163, .108], [1.1, 0, -.002, .150, .103], [1.2, 0, -.004, .156, .110], [1.32, 0, -.004, .176, .118], [1.4, 0, 0, .182, .108], [1.45, 0, .006, .160, .088], [1.485, 0, .01, .105, .070], [1.505, 0, .012, .062, .060]]],
  [CALCA, 'z', [[.80, 0, 0, .06, .05], [.84, 0, 0, .150, .096], [.90, 0, .002, .168, .112], [.96, 0, .002, .161, .106], [.965, 0, 0, .05, .04]]],
  [PELE, 'z', [[1.47, 0, .012, .058, .058], [1.54, 0, .008, .054, .056], [1.6, 0, .002, .056, .062]]],
  [PELE, 'z', [[1.565, 0, -.022, .018, .016], [1.575, 0, -.02, .040, .040], [1.60, 0, -.014, .058, .070], [1.64, 0, -.006, .070, .086], [1.69, 0, 0, .076, .094], [1.73, 0, .002, .074, .092], [1.76, 0, .004, .062, .078], [1.783, 0, .005, .036, .046], [1.79, 0, .005, .01, .012]]],
  [CABELO, 'z', [[1.66, 0, .040, .05, .052], [1.70, 0, .022, .079, .083], [1.735, 0, .013, .081, .092], [1.765, 0, .009, .069, .084], [1.788, 0, .007, .044, .055], [1.8, 0, .006, .012, .014]]],
  ...[-1, 1].flatMap(s => [
    [CAMISA, 'z', [[1.12, s * .222, .004, .046, .050], [1.2, s * .216, .004, .050, .055], [1.32, s * .205, .004, .055, .060], [1.4, s * .188, .004, .056, .058], [1.44, s * .172, .005, .040, .044], [1.455, s * .16, .006, .012, .014]]],
    [PELE, 'z', [[.85, s * .252, -.034, .024, .027], [.93, s * .246, -.022, .031, .034], [1.04, s * .234, -.004, .038, .040], [1.13, s * .222, .004, .040, .043]]],
    [PELE, 'z', [[.665, s * .256, -.052, .008, .014], [.69, s * .257, -.052, .015, .032], [.75, s * .256, -.048, .019, .043], [.81, s * .254, -.040, .021, .036], [.86, s * .252, -.034, .023, .027]]],
    [CALCA, 'z', [[.075, s * .100, .012, .048, .056], [.12, s * .100, .012, .048, .056], [.32, s * .098, .016, .057, .064], [.48, s * .096, .004, .060, .066], [.66, s * .092, 0, .075, .083], [.80, s * .086, 0, .084, .096], [.88, s * .080, 0, .080, .098]]],
    [SAPATO, 'y', [[-.205, s * .106, .028, .018, .018], [-.19, s * .106, .032, .038, .032], [-.13, s * .106, .036, .050, .036], [-.05, s * .104, .045, .047, .045], [.03, s * .100, .052, .042, .052], [.075, s * .100, .046, .036, .046], [.09, s * .100, .040, .014, .025]]],
  ]),
];
function monta() {
  const c = newChunk(false), b = [[1 / 0, 1 / 0, 1 / 0], [-1 / 0, -1 / 0, -1 / 0]]; let nv = 0;
  for (const [cor, eixo, aneis] of PECAS) {
    const P = [], I = [], at = (t, a, r) => (eixo === 'z' ? [a, r, t] : [a, t, r]), lado = eixo === 'z' ? 1 : -1;
    // Curva suave entre os anéis dados
    const A = []; for (let i = 0; i < aneis.length - 1; i++) { const q = [aneis[Math.max(0, i - 1)], aneis[i], aneis[i + 1], aneis[Math.min(aneis.length - 1, i + 2)]], n = Math.max(1, Math.round(Math.abs(q[2][0] - q[1][0]) / .02)); for (let k = 0; k < n; k++) { const t = k / n; A.push(q[1].map((_, j) => { const d1 = (q[2][j] - q[0][j]) / ((q[2][0] - q[0][0]) || 1), d2 = (q[3][j] - q[1][j]) / ((q[3][0] - q[1][0]) || 1), L = q[2][0] - q[1][0], h = t * t * (3 - 2 * t), v = q[1][j] + (q[2][j] - q[1][j]) * h + L * (d1 * t * (1 - t) ** 2 - d2 * t * t * (1 - t)); return j < 3 ? v : Math.min(Math.max(v, Math.min(q[1][j], q[2][j])), Math.max(q[1][j], q[2][j])); })); } } A.push(aneis.at(-1));
    for (const [t, x, y, rx, ry] of A) for (let k = 0; k < LADOS; k++) { const g = k / LADOS * 2 * Math.PI, p = at(t, x + rx * Math.cos(g), y + ry * Math.sin(g)); if (p[2] < 0) p[2] = 0; P.push(...p); }
    const quad = (i, j, k, l) => (lado > 0 ? I.push(i, j, k, i, k, l) : I.push(i, k, j, i, l, k));
    for (let r = 0; r < A.length - 1; r++) for (let k = 0; k < LADOS; k++) { const n = (k + 1) % LADOS; quad(r * LADOS + k, r * LADOS + n, (r + 1) * LADOS + n, (r + 1) * LADOS + k); }
    for (const [r, s] of [[0, -1], [A.length - 1, 1]]) { const [t, x, y] = A[r], m = P.length / 3; P.push(...at(t, x, y)); for (let k = 0; k < LADOS; k++) { const i = r * LADOS + k, j = r * LADOS + (k + 1) % LADOS; s * lado > 0 ? I.push(m, i, j) : I.push(m, j, i); } }
    const N = new Float32Array(P.length); for (let k = 0; k < I.length; k += 3) { const [a, d, e] = [I[k] * 3, I[k + 1] * 3, I[k + 2] * 3], u = [0, 1, 2].map(j => P[d + j] - P[a + j]), v = [0, 1, 2].map(j => P[e + j] - P[a + j]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const q of [a, d, e]) for (let j = 0; j < 3; j++) N[q + j] += n[j]; }
    const rgb = [1, 3, 5].map(i => toLin(parseInt(cor.slice(i, i + 2), 16) / 255) * 255), n = P.length / 3; c.pos.need(P.length); c.nrm.need(n * 4); c.col.need(n * 4); c.idx.need(I.length);
    for (let i = 0; i < n; i++) { const l = 127 / (Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1); for (let j = 0; j < 3; j++) { const x = P[i * 3 + j]; c.pos.a[c.pos.n++] = x; if (x < b[0][j]) b[0][j] = x; if (x > b[1][j]) b[1][j] = x; c.nrm.a[c.nrm.n + j] = N[i * 3 + j] * l; c.col.a[c.col.n + j] = rgb[j]; } c.nrm.a[c.nrm.n + 3] = 0; c.col.a[c.col.n + 3] = 255; c.nrm.n += 4; c.col.n += 4; }
    for (const i of I) c.idx.a[c.idx.n++] = nv + i; nv += n;
  }
  c.items.push(1, 0, c.idx.n); const tris = c.idx.n / 3; finish(c, post); return { b, tris };
}
let dados;
const props = name => [{ sys: true, name: 'Identificação', rows: [['Nome', name || '']] }, { sys: true, name: 'Dimensões gerais', rows: ['X', 'Y', 'Z'].map((a, j) => [`Em ${a}`, { m: dados.b[1][j] - dados.b[0][j] }]) }];
self.onmessage = ({ data: d }) => {
  if (d.t === 'load') { dados = monta(); post({ t: 'done', origin: d.at, tris: dados.tris, count: 1, tree: { id: 0, c: [{ id: 1, c: [] }] }, els: { 1: ['Pessoa', d.nome, '', ''] }, unit: 1, map: null, boneco: true, schema: d.schema }); }
  else if (d.t === 'props') post({ t: 'props', req: d.req, data: props(d.name) });
  else if (d.t === 'find') post({ t: 'props', req: d.req, data: {} });
  else if (d.t === 'table') post({ t: 'props', req: d.req, data: Object.fromEntries(d.ids.map(i => [i, props(d.names[i])])) });
};
