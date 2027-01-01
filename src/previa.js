// Prévia de um item da árvore: uma janelinha com só aquela peça ou galho, sem mexer na vista principal
import * as THREE from 'three';

const TETO = 1.2e6; // triângulos; num galho maior entram as peças maiores
/** Junta as malhas das peças pedidas, com as cores da tela, no referencial do modelo */
async function malha(v, m, ids, vivo) {
  let l = [...ids].map(e => { const p = m.items.get(e) || []; return { p, n: p.reduce((s, x) => s + x[2], 0) / 3 }; }).filter(x => x.n); const total = l.length, soma = l.reduce((s, x) => s + x.n, 0);
  if (soma > TETO) { const vol = x => { const b = v.itemsBox(m, [x.e]); return b.isEmpty() ? 0 : b.min.distanceTo(b.max); }; l = [...ids].map(e => ({ e, p: m.items.get(e) || [] })).map(x => ({ ...x, n: x.p.reduce((s, q) => s + q[2], 0) / 3 })).filter(x => x.n); for (const x of l) x.d = vol(x); l.sort((a, b) => b.d - a.d); let t = 0; l = l.filter(x => (t + x.n <= TETO ? ((t += x.n), true) : false)); }
  const por = new Map(); for (const x of l) for (const p of x.p) por.has(p[0]) ? por.get(p[0]).push(p) : por.set(p[0], [p]);
  const sai = [false, true].map(() => ({ pos: [], nrm: [], col: [], idx: [], nv: 0, ni: 0 }));
  for (const [c, ps] of por) {
    const d = c.eco && !c.pin ? await c.warm() || c : c; if (!vivo()) return null; const pos = d.pos, nrm = d.nrm, idx = d.idx, col = v.pintado(m, c, d.col, idx), o = sai[c.transp ? 1 : 0];
    for (const [, s, n] of ps) { let a = Infinity, b = -1; for (let i = s; i < s + n; i++) { const k = idx[i]; if (k < a) a = k; if (k > b) b = k; } b++; const x = new Uint32Array(n); for (let i = 0; i < n; i++) x[i] = idx[s + i] - a + o.nv; o.pos.push(pos.slice(a * 3, b * 3)); o.nrm.push(nrm.slice(a * 4, b * 4)); o.col.push(col.slice(a * 4, b * 4)); o.idx.push(x); o.nv += b - a; o.ni += n; }
  }
  const cola = (A, l, n) => { const r = new A(n); let k = 0; for (const x of l) { r.set(x, k); k += x.length; } return r; };
  return { total, mostra: l.length, partes: sai.map((o, i) => (o.ni ? { transp: !!i, pos: cola(Float32Array, o.pos, o.nv * 3), nrm: cola(Int8Array, o.nrm, o.nv * 4), col: cola(Uint8Array, o.col, o.nv * 4), idx: cola(Uint32Array, o.idx, o.ni) } : null)).filter(Boolean) };
}

export function previa({ v, host, el, svg, T, N, medida, aoFechar, id = 'previa' }) {
  let box = null, R, cena, cam, grupo, alvo = new THREE.Vector3(), raio = 1, th = 0, ph = 0, dist = 1, vez = 0, chave = null, pedido = 0, tit, info, tela;
  const desenha = () => { if (pedido || !box) return; pedido = requestAnimationFrame(() => { pedido = 0; if (!box) return; const p = new THREE.Vector3(Math.cos(ph) * Math.cos(th), Math.cos(ph) * Math.sin(th), Math.sin(ph)); cam.position.copy(alvo).addScaledVector(p, dist); cam.near = Math.max(dist - raio * 3, dist / 500); cam.far = dist + raio * 4; cam.up.set(0, 0, 1); cam.lookAt(alvo); cam.updateProjectionMatrix(); cena.sol.position.copy(cam.position).add(new THREE.Vector3(0, 0, raio)); cena.sol.target.position.copy(alvo); cena.sol.target.updateMatrixWorld(); R.render(cena, cam); }); };
  const limpa = () => { if (!grupo) return; grupo.traverse(x => { x.geometry?.dispose(); x.material?.dispose(); }); grupo.removeFromParent(); grupo = null; };
  // Some sem desmontar: ao passar o mouse pela árvore ela vai e vem muitas vezes
  const esconde = () => { vez++; chave = null; if (box) { box.hidden = true; limpa(); } };
  const volta = () => { th = -2.2; ph = .5; const t = Math.tan(cam.fov / 2 * Math.PI / 180) * Math.min(1, cam.aspect); dist = raio / Math.sin(Math.atan(t)) * 1.06; alvo.set(0, 0, 0); desenha(); };
  const mede = () => { if (!box) return; const w = tela.clientWidth, h = tela.clientHeight; if (!w || !h) return; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); desenha(); };
  function monta() {
    tela = el('canvas', { tabIndex: 0 }); tit = el('b'); info = el('small');
    box = el('div', { id }, el('div', { className: 'cab' }, tit, el('button', { className: 'eye', title: T('Enquadrar'), ariaLabel: T('Enquadrar'), onclick: volta }, svg('M3 8V3h5|M16 3h5v5|M21 16v5h-5|M8 21H3v-5')), el('button', { className: 'eye', title: T('Fechar'), ariaLabel: T('Fechar'), onclick: () => { esconde(); aoFechar?.(); } }, svg('M5 5l14 14|M19 5L5 19'))), tela, info); host.append(box);
    R = new THREE.WebGLRenderer({ canvas: tela, antialias: true }); R.setPixelRatio(Math.min(2, devicePixelRatio)); cena = new THREE.Scene(); cena.background = new THREE.Color('#f7f9fa'); cam = new THREE.PerspectiveCamera(35, 1, .01, 100);
    cena.add(new THREE.HemisphereLight('#ffffff', '#9aa3ad', 2.1)); cena.sol = new THREE.DirectionalLight('#ffffff', 1.5); cena.add(cena.sol, cena.sol.target);
    let p = null; tela.onpointerdown = e => { p = [e.clientX, e.clientY, e.button]; tela.setPointerCapture(e.pointerId); }; tela.onpointerup = tela.onpointercancel = () => { p = null; }; tela.oncontextmenu = e => e.preventDefault();
    tela.onpointermove = e => { if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; if (p[2] === 0) { th -= dx * .01; ph = Math.max(-1.55, Math.min(1.55, ph + dy * .01)); } else { const k = 2 * dist * Math.tan(cam.fov / 2 * Math.PI / 180) / tela.clientHeight, x = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), y = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1); alvo.addScaledVector(x, -dx * k).addScaledVector(y, dy * k); } desenha(); };
    tela.addEventListener('wheel', e => { e.preventDefault(); dist = Math.max(raio * .02, Math.min(raio * 40, dist * Math.exp(e.deltaY * .001))); desenha(); }, { passive: false }); tela.ondblclick = volta;
    new ResizeObserver(mede).observe(tela); mede();
  }
  function fecha() { vez++; chave = null; if (!box) return; limpa(); R.dispose(); R.forceContextLoss(); box.remove(); box = null; }
  async function mostra(k, m, ids, nome, y) {
    const my = ++vez; chave = k; if (!box) monta(); box.hidden = false; if (y !== undefined) box.style.top = Math.max(12, Math.min(host.clientHeight - box.offsetHeight - 12, y - 60)) + 'px'; tit.textContent = nome; tit.title = nome; info.textContent = T('Montando a prévia…');
    let d; try { d = await malha(v, m, ids, () => my === vez); } catch (e) { console.error(e); if (my === vez) info.textContent = T('Não foi possível montar a prévia.'); return; } if (!d || my !== vez || !box) return;
    poe(d, m.group.quaternion);
  }
  // Partes já prontas, de um arquivo que ainda não foi aberto; devolve a imagem para a miniatura
  async function bruta(d) { vez++; if (!box) monta(); box.querySelector('.cab').hidden = true; mede(); poe(d, d.yup ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2) : new THREE.Quaternion()); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); if (!box) return null; const p = new THREE.Vector3(Math.cos(ph) * Math.cos(th), Math.cos(ph) * Math.sin(th), Math.sin(ph)); cam.position.copy(alvo).addScaledVector(p, dist); R.render(cena, cam); const c = document.createElement('canvas'), k = Math.min(1, 480 / Math.max(tela.width, tela.height)); c.width = Math.max(1, tela.width * k); c.height = Math.max(1, tela.height * k); c.getContext('2d').drawImage(tela, 0, 0, c.width, c.height); return c.toDataURL('image/png'); }
  function poe(d, giro) {
    limpa(); grupo = new THREE.Group(); const gira = new THREE.Group(); gira.quaternion.copy(giro); grupo.add(gira);
    for (const p of d.partes) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.nrm, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(p.col, 4, true)); g.setIndex(new THREE.BufferAttribute(p.idx, 1)); const x = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: p.transp, depthWrite: !p.transp })); x.renderOrder = p.transp ? 1 : 0; gira.add(x); }
    cena.add(grupo); grupo.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(grupo, true), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()); grupo.position.copy(c).negate(); grupo.updateMatrixWorld(true); raio = Math.max(1e-4, s.length() / 2);
    info.textContent = [s.x, s.y, s.z].map(medida).join(' × ') + (d.mostra < d.total ? ' · ' + T('prévia parcial: as {0} maiores peças de {1}', N(d.mostra), N(d.total)) : ''); volta();
  }
  return { mostra, bruta, fecha, esconde, get box() { return box; }, get chave() { return chave; }, get aberta() { return !!box && !box.hidden; }, _: () => ({ grupo, cam, R }) };
}
