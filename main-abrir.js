// Janela de abrir própria: pastas, miniaturas e lugares recentes. Só lê; nada sai do computador
const path = require('path'), fs = require('fs/promises'), fss = require('fs'), os = require('os'), zlib = require('zlib'), crypto = require('crypto');
const { app, ipcMain, nativeImage } = require('electron');
const ACEITA = { models: /\.(ifc|ifczip|stp|step|dwg|dxf|nwd|nwc|sldprt|sldasm|ipt|iam|rvm|rvt|e57|las|laz|ply|pts|ptx|xyz|asc|vifc)$/i, desenhos: /\.(dwg|dxf|vifc)$/i };

module.exports = () => {
  const REC = () => path.join(app.getPath('userData'), 'abrir.json'), PASTA = () => path.join(app.getPath('userData'), 'miniaturas');
  const le = () => { try { const d = JSON.parse(fss.readFileSync(REC(), 'utf8')); return { pastas: (d.pastas || []).filter(x => typeof x === 'string').slice(0, 10), ultima: typeof d.ultima === 'string' ? d.ultima : '', favoritos: (Array.isArray(d.favoritos) ? d.favoritos : []).filter(x => x && typeof x.p === 'string').slice(0, 100).map(x => ({ p: x.p, n: String(x.n || '').slice(0, 80) })) }; } catch { return { pastas: [], ultima: '', favoritos: [] }; } };
  const grava = async d => { const t = REC() + '.novo'; await fs.writeFile(t, JSON.stringify(d)); await fs.rename(t, REC()); };
  const cabe = async (f, ms) => Promise.race([f, new Promise(r => setTimeout(() => r(null), ms))]);
  const eh = async p => { try { return (await fs.stat(p)).isDirectory(); } catch { return false; } };
  ipcMain.handle('abrir-lugares', async () => {
    const r = le(), l = []; for (const [k, n] of [['desktop', 'Área de trabalho'], ['documents', 'Documentos'], ['downloads', 'Downloads'], ['home', 'Pasta pessoal']]) { try { const p = app.getPath(k); if (await eh(p)) l.push({ n, p }); } catch { /* esta pasta não existe aqui */ } }
    // Nuvens instaladas: o Windows marca estas pastas como especiais, então vale o que elas são de fato, não o tipo que a listagem diz
    const nuvem = [], poe = async (p, n) => { p = p && path.normalize(String(p)).replace(/[\\/]+$/, ''); if (!p || nuvem.some(x => x.p.toLowerCase() === p.toLowerCase()) || !(await cabe(eh(p), 1500))) return; nuvem.push({ n: n || path.basename(p), p, fixo: true }); };
    for (const b of [process.env.LOCALAPPDATA, process.env.APPDATA]) if (b) try { const j = JSON.parse(await fs.readFile(path.join(b, 'Dropbox', 'info.json'), 'utf8')); for (const x of Object.values(j)) if (x?.path) await poe(x.path); } catch { /* sem Dropbox */ }
    for (const k of ['OneDrive', 'OneDriveCommercial', 'OneDriveConsumer']) await poe(process.env[k]);
    try { for (const n of await fs.readdir(os.homedir())) if (/^(OneDrive|Dropbox|Google Drive|GoogleDrive|My Drive|Meu Drive|iCloudDrive|Box)\b/i.test(n)) await poe(path.join(os.homedir(), n)); } catch { /* sem acesso */ }
    const discos = process.platform === 'win32' ? (await Promise.all([...'CDEFGHIJKLMNOPQRSTUVWXYZ'].map(async c => ((await cabe(eh(c + ':\\'), 700)) ? { n: c + ':', p: c + ':\\' } : null)))).filter(Boolean) : [{ n: '/', p: '/' }];
    const rec = (await Promise.all(r.pastas.map(async p => ((await cabe(eh(p), 700)) ? p : null)))).filter(Boolean); return { favoritos: r.favoritos, lugares: l, nuvem, discos, recentes: rec, ultima: rec.includes(r.ultima) ? r.ultima : l[0]?.p || os.homedir() };
  });
  ipcMain.handle('abrir-lista', async (_e, dir, kind) => {
    dir = path.resolve(String(dir)); const re = ACEITA[kind] || ACEITA.models, l = await fs.readdir(dir, { withFileTypes: true }), pastas = [], arqs = [];
    await Promise.all(l.map(async x => { if (/^[.$]|^(System Volume Information|desktop\.ini)$/i.test(x.name) || x.name.startsWith('~$')) return; const p = path.join(dir, x.name); let d = x.isDirectory(); if (!d && !x.isFile()) d = await eh(p); if (d) { pastas.push({ nome: x.name, p }); return; } if (!re.test(x.name)) return; try { const s = await fs.stat(p); arqs.push({ nome: x.name, p, tam: s.size, data: s.mtimeMs }); } catch { /* sem acesso */ } }));
    const pai = path.dirname(dir); return { dir, pai: pai === dir ? null : pai, sep: path.sep, pastas, arqs };
  });
  ipcMain.handle('abrir-usou', async (_e, p) => { const d = path.dirname(String(p)), r = le(); await grava({ ...r, ultima: d, pastas: [d, ...r.pastas.filter(x => x !== d)].slice(0, 10) }).catch(() => {}); });
  ipcMain.handle('abrir-favoritos', async (_e, l) => { await grava({ ...le(), favoritos: (Array.isArray(l) ? l : []).slice(0, 100).map(x => ({ p: String(x.p), n: String(x.n || '').slice(0, 80) })) }); return le().favoritos; });

  /* ---------- miniaturas ---------- */
  const chave = s => crypto.createHash('sha1').update(s).digest('hex'), guarda = async p => { const s = await fs.stat(p); return path.join(PASTA(), chave(`${p.toLowerCase()}|${s.size}|${Math.round(s.mtimeMs)}`) + '.png'); };
  const trecho = async (p, a, n) => { const h = await fs.open(p, 'r'); try { const b = Buffer.alloc(n), r = await h.read(b, 0, n, a); return b.subarray(0, r.bytesRead); } finally { await h.close(); } };
  const NOME = Buffer.from([...Buffer.from('PreviewPNG')].map(x => x >> 4 | (x & 15) << 4));
  // SolidWorks: o índice no fim do arquivo diz onde está a prévia em PNG; os outros registros com esse nome são falsos
  async function solidworks(p) {
    const { size } = await fs.stat(p); for (const n of [1 << 20, 1 << 24]) {
      const b = await trecho(p, Math.max(0, size - n), Math.min(n, size)); for (let q = b.length; q > 0 && (q = b.lastIndexOf(NOME, q - 1)) >= 4;) {
        const o = b.readUInt32LE(q - 4); if (o < 1 || o + 48 > size) continue; const h = await trecho(p, o + 12, 36); if (h.readUInt32LE(0) !== 0x60014 || h.readUInt32LE(22) !== NOME.length || h.compare(NOME, 0, NOME.length, 26, 36)) continue;
        const c = h.readUInt32LE(14), u = h.readUInt32LE(18); if (!c || c > 2e7 || u > 5e7) continue; try { return zlib.inflateRawSync(await trecho(p, o + 48, c), { maxOutputLength: 5e7 }); } catch { /* registro falso */ }
      } if (n >= size) break;
    } return null;
  }
  // DWG guarda um bitmap ou PNG, com o endereço no cabeçalho
  async function dwg(p) {
    const h = await trecho(p, 0, 32); if (h.toString('latin1', 0, 4) !== 'AC10') return null; const o = h.readUInt32LE(13); if (!o) return null; const t = await trecho(p, o, 200); if (t.length < 30) return null; const n = t[20];
    for (let i = 0; i < n && 30 + i * 9 <= t.length; i++) { const k = t[21 + i * 9], a = t.readUInt32LE(22 + i * 9), s = t.readUInt32LE(26 + i * 9); if ((k !== 2 && k !== 6) || !s || s > 2e7) continue; const d = await trecho(p, a, s); if (k === 6) return d;
      const cab = d.readUInt32LE(0), bits = d.readUInt16LE(14), cores = d.readUInt32LE(32) || (bits <= 8 ? 1 << bits : 0), f = Buffer.alloc(14); f.write('BM', 0, 'latin1'); f.writeUInt32LE(14 + d.length, 2); f.writeUInt32LE(14 + cab + cores * 4, 10); return Buffer.concat([f, d]); }
    return null;
  }
  // Revit: OLE com o PNG dentro de RevitPreview4.0
  async function revit(p) {
    const s = await fs.stat(p), h = await trecho(p, 0, 512); if (h.length < 512 || h.readUInt32LE(0) !== 0xe011cfd0) return null; const tam = 1 << h.readUInt16LE(30), mini = 1 << h.readUInt16LE(32), corte = h.readUInt32LE(56); if (tam > 4096 || mini > 512) return null;
    const setor = i => trecho(p, (i + 1) * tam, tam), dif = []; for (let i = 0; i < 109; i++) { const x = h.readUInt32LE(76 + 4 * i); if (x < 0xfffffff0) dif.push(x); } let d = h.readUInt32LE(68); for (let v = 0; d < 0xfffffff0 && v < 2000; v++) { const b = await setor(d); for (let i = 0; i < tam / 4 - 1; i++) { const x = b.readUInt32LE(4 * i); if (x < 0xfffffff0) dif.push(x); } d = b.readUInt32LE(tam - 4); }
    const fat = new Map(), prox = async (lista, i) => { const k = Math.floor(i / (tam / 4)); if (k >= lista.length) return 0xffffffff; const ch = lista[k]; if (!fat.has(ch)) fat.set(ch, await setor(ch)); return fat.get(ch).readUInt32LE(4 * (i % (tam / 4))); };
    const corrente = async (i, max) => { const l = []; for (; i < 0xfffffff0 && l.length * tam < max && l.length < 40000; i = await prox(dif, i)) l.push(i); return l; }, conteudo = async (i, n) => Buffer.concat(await Promise.all((await corrente(i, n)).map(setor)));
    const dir = await conteudo(h.readUInt32LE(48), Math.min(s.size, 4e6)); let raiz = null, alvo = null; for (let i = 0; i + 128 <= dir.length; i += 128) { const n = dir.readUInt16LE(i + 64); if (n < 2 || n > 64) continue; const nm = dir.toString('utf16le', i, i + n - 2), e = { i: dir.readUInt32LE(i + 116), n: dir.readUInt32LE(i + 120) }; if (dir[i + 66] === 5) raiz = e; else if (/^RevitPreview/.test(nm)) alvo = e; }
    if (!alvo || alvo.n > 2e7) return null; let b; if (alvo.n >= corte) b = await conteudo(alvo.i, alvo.n); else { const mf = await corrente(h.readUInt32LE(60), 1e8), r = await conteudo(raiz.i, raiz.n), l = []; for (let i = alvo.i; i < 0xfffffff0 && l.length * mini < alvo.n; i = await prox(mf, i)) l.push(r.subarray(i * mini, (i + 1) * mini)); b = Buffer.concat(l); }
    const a = b.indexOf(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])); return a < 0 ? null : b.subarray(a, alvo.n);
  }
  // Nunca mais de 3 arquivos ao mesmo tempo: pastas de rede e da nuvem são lentas
  let ativos = 0; const fila = [], vez = () => new Promise(r => { fila.push(r); anda(); }), anda = () => { while (ativos < 3 && fila.length) { ativos++; fila.shift()(); } };
  // Imagem gravada vazia, de uma cor só, não ajuda: conta como se não existisse
  const vazia = i => { const s = i.getSize(), b = (s.width > 200 ? i.resize({ width: 200 }) : i).toBitmap(); let n = 0; for (let k = 4; k < b.length; k += 4) if (Math.abs(b[k] - b[0]) + Math.abs(b[k + 1] - b[1]) + Math.abs(b[k + 2] - b[2]) > 24) n++; return n < 12; };
  async function imagem(p, n) {
    // Arquivo que está só na nuvem não ocupa espaço no disco: a lista não o baixa, só quando a pessoa clica nele
    if (process.platform === 'win32' && n < 500) { const s = await fs.stat(p); if (s.blocks === 0 && s.size > 4096) return null; }
    const leitor = /\.sld(prt|asm)$/i.test(p) ? solidworks : /\.dwg$/i.test(p) ? dwg : /\.rvt$/i.test(p) ? revit : null;
    try { const b = leitor && await leitor(p); if (b) { const i = nativeImage.createFromBuffer(b); if (!i.isEmpty() && !vazia(i)) return i; } } catch { /* sem prévia gravada */ }
    try { const i = nativeImage.createFromPath(await guarda(p)); if (!i.isEmpty()) return i; } catch { /* ainda não foi vista aqui */ }
    if (process.platform === 'win32') try { const i = await cabe(nativeImage.createThumbnailFromPath(p, { width: n, height: n }), 6000); if (i && !i.isEmpty() && !vazia(i)) return i; } catch { /* o Windows não tem miniatura dele */ }
    return null;
  }
  ipcMain.handle('abrir-mini', async (_e, p, n) => { p = String(p); n = Math.min(1024, Math.max(32, +n || 160)); if (!ACEITA.models.test(p)) return null; await vez(); try { let i = await imagem(p, n); if (!i) return null; const s = i.getSize(); if (Math.max(s.width, s.height) > n) i = i.resize(s.width >= s.height ? { width: n, quality: 'best' } : { height: n, quality: 'best' }); return i.toDataURL(); } catch { return null; } finally { ativos--; anda(); } });
  // Guarda a imagem de um arquivo aberto, para a próxima vez. No máximo 400, as mais novas
  ipcMain.handle('abrir-guarda', async (_e, p, bytes) => { try { if (!ACEITA.models.test(p) || !bytes?.length || bytes.length > 3e6) return; const f = await guarda(String(p)); await fs.mkdir(PASTA(), { recursive: true }); await fs.writeFile(f, bytes); const l = await fs.readdir(PASTA()); if (l.length > 440) { const s = await Promise.all(l.map(async x => [x, (await fs.stat(path.join(PASTA(), x))).mtimeMs])); s.sort((a, b) => b[1] - a[1]); for (const [x] of s.slice(400)) await fs.rm(path.join(PASTA(), x), { force: true }); } } catch { /* a miniatura é só um conforto */ } });
};
