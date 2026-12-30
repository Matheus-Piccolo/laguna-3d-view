// Arestas de um bloco: as reais (cantos e bordas) sempre aparecem; as de superfícies curvas só quando viram contorno na tela
self.onmessage = ({ data: { k, pos, idx, items } }) => {
  try {
    const out = []; let P = new Float32Array(1 << 16), NA = new Int8Array(87384), NB = new Int8Array(87384), np = 0; const room = () => { if ((np + 2) * 3 <= P.length) return; const g = (a, n) => { const b = new a.constructor(n); b.set(a); return b; }; P = g(P, P.length * 2); NA = g(NA, NA.length * 2); NB = g(NB, NB.length * 2); }; let max = 0; for (let i = 0; i < items.length; i += 3) max = Math.max(max, items[i + 2]);
    let cap = 16; while (cap < max * 2) cap *= 2; const slot = new Int32Array(cap), used = new Int32Array(max), id = new Int32Array(max), rep = new Int32Array(max);
    let ec = 16; while (ec < max * 2) ec *= 2; const eslot = new Int32Array(ec), eu = new Int32Array(max), ea = new Int32Array(max), eb = new Int32Array(max), ef = new Int32Array(max), eg = new Int32Array(max), N = new Float32Array(max), thin = new Int8Array(max);
    for (let it = 0; it < items.length; it += 3) {
      const s = items[it + 1], n = items[it + 2]; let nv = 0, ne = 0;
      for (let i = 0; i < n; i++) { // solda os vértices pela posição, a 0,05 mm
        const q = idx[s + i] * 3, x = Math.round(pos[q] * 2e4), y = Math.round(pos[q + 1] * 2e4), z = Math.round(pos[q + 2] * 2e4); let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (cap - 1);
        for (;;) { const v = slot[h]; if (!v) { slot[h] = nv + 1; used[nv] = h; rep[nv] = q; id[i] = nv++; break; } const r = rep[v - 1]; if (Math.round(pos[r] * 2e4) === x && Math.round(pos[r + 1] * 2e4) === y && Math.round(pos[r + 2] * 2e4) === z) { id[i] = v - 1; break; } h = (h + 1) & (cap - 1); }
      }
      for (let t = 0; t < n; t += 3) {
        const a = id[t], b = id[t + 1], c = id[t + 2]; thin[t] = -1; if (a === b || b === c || a === c) { N[t] = N[t + 1] = N[t + 2] = 0; continue; }
        const A = rep[a], B = rep[b], C = rep[c], ux = pos[B] - pos[A], uy = pos[B + 1] - pos[A + 1], uz = pos[B + 2] - pos[A + 2], vx = pos[C] - pos[A], vy = pos[C + 1] - pos[A + 1], vz = pos[C + 2] - pos[A + 2]; const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1; N[t] = nx / l; N[t + 1] = ny / l; N[t + 2] = nz / l;
        const L = [Math.hypot(ux, uy, uz), Math.hypot(vx - ux, vy - uy, vz - uz), Math.hypot(vx, vy, vz)], j0 = L[0] >= L[1] && L[0] >= L[2] ? 0 : L[1] >= L[2] ? 1 : 2; if (l / L[j0] < 1e-4) thin[t] = j0;
        for (let j = 0; j < 3; j++) { const p = id[t + j], q = id[t + (j + 1) % 3], lo = p < q ? p : q, hi = p < q ? q : p; let h = (Math.imul(lo, 73856093) ^ Math.imul(hi, 19349663)) & (ec - 1);
          for (;;) { const e = eslot[h]; if (!e) { eslot[h] = ne + 1; eu[ne] = h; ea[ne] = lo; eb[ne] = hi; ef[ne] = t; eg[ne++] = -1; break; } if (ea[e - 1] === lo && eb[e - 1] === hi) { eg[e - 1] = eg[e - 1] === -1 ? t : -2; break; } h = (h + 1) & (ec - 1); } }
      }
      // Triângulo muito fino não tem direção confiável: herda a da face vizinha pelo lado comprido
      for (let pass = 0; pass < 3; pass++) for (let e = 0; e < ne; e++) if (eg[e] >= 0) for (const [t, o] of [[ef[e], eg[e]], [eg[e], ef[e]]]) { const j = thin[t]; if (j < 0 || thin[o] >= 0) continue; const p = id[t + j], q = id[t + (j + 1) % 3]; if ((p === ea[e] && q === eb[e]) || (q === ea[e] && p === eb[e])) { N[t] = N[o]; N[t + 1] = N[o + 1]; N[t + 2] = N[o + 2]; thin[t] = -1; } }
      const from = np;
      for (let e = 0; e < ne; e++) {
        const f = ef[e], g = eg[e]; let hard = g < 0, d = 1; if (g >= 0) { d = N[f] * N[g] + N[f + 1] * N[g + 1] + N[f + 2] * N[g + 2]; if (Math.abs(d) > .99995) continue; hard = Math.abs(d) < .87; }
        room(); for (const v of [ea[e], eb[e]]) { const r = rep[v], u = np * 3, w = np++ * 4; P[u] = pos[r]; P[u + 1] = pos[r + 1]; P[u + 2] = pos[r + 2]; if (!hard) { const s = d < 0 ? -1 : 1; for (let k = 0; k < 3; k++) { NA[w + k] = N[f + k] * 127; NB[w + k] = N[g + k] * 127 * s; } } }
      }
      out.push(items[it], from, np - from); for (let i = 0; i < nv; i++) slot[used[i]] = 0; for (let i = 0; i < ne; i++) eslot[eu[i]] = 0;
    }
    const m = { k, p: P.slice(0, np * 3), a: NA.slice(0, np * 4), b: NB.slice(0, np * 4), items: Uint32Array.from(out) }; self.postMessage(m, [m.p.buffer, m.a.buffer, m.b.buffer, m.items.buffer]);
  } catch (e) { self.postMessage({ k, error: String((e && e.message) || e) }); }
};
