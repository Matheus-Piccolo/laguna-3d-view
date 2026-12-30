// PDF simples: uma página A4 deitada por imagem, com título e comentário
const WIN = { '€': 128, '‚': 130, '„': 132, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151 }, W = 842, H = 595, M = 36;
const str = s => '(' + [...s].map(c => { const n = WIN[c] || c.codePointAt(0); return n > 255 ? '?' : n < 32 || n > 126 || c === '(' || c === ')' || c === '\\' ? '\\' + n.toString(8).padStart(3, '0') : c; }).join('') + ')';
const ruler = document.createElement('canvas').getContext('2d');
function wrap(t, size, max) { ruler.font = size + 'px Helvetica,Arial,sans-serif'; const out = []; for (const l of t.split('\n')) { let a = ''; for (const w of l.split(' ')) { const b = a ? a + ' ' + w : w; if (a && ruler.measureText(b).width > max * .97) { out.push(a); a = w; } else a = b; } out.push(a); } return out; }
/** pages: [{ title, note, jpg (bytes com w e h) }] */
export function makePdf(pages) {
  const parts = [], at = []; let len = 0; const put = x => { const b = typeof x === 'string' ? Uint8Array.from(x, c => c.charCodeAt(0)) : x; parts.push(b); len += b.length; }, obj = (n, head, data) => { at[n] = len; put(`${n} 0 obj\n${head}\n`); if (data) { put('stream\n'); put(data); put('\nendstream\n'); } put('endobj\n'); };
  put('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'); obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 3} 0 R`).join(' ')}] >>`);
  obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'); obj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  pages.forEach((p, i) => {
    const n = 5 + i * 3, title = wrap(p.title, 15, W - 2 * M - 60)[0]; let note = p.note?.trim() ? wrap(p.note.trim(), 10.5, W - 2 * M) : []; if (note.length > 14) note = [...note.slice(0, 13), note[13] + '…'];
    const top = H - M - 26, low = M + (note.length ? note.length * 14 + 10 : 0), k = Math.min((W - 2 * M) / p.jpg.w, (top - low) / p.jpg.h), w = p.jpg.w * k, h = p.jpg.h * k, x = (W - w) / 2, y = top - h;
    let c = `BT /F1 15 Tf ${M} ${H - M - 12} Td ${str(title)} Tj ET\nBT /F2 9 Tf ${W - M - 34} ${H - M - 12} Td ${str(`${i + 1} / ${pages.length}`)} Tj ET\nq ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /I Do Q\n.6 w .8 G ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S\n`;
    note.forEach((l, j) => { c += `BT /F2 10.5 Tf ${M} ${(y - 18 - j * 14).toFixed(2)} Td ${str(l)} Tj ET\n`; });
    obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /I ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`); obj(n + 1, `<< /Length ${c.length} >>`, c);
    obj(n + 2, `<< /Type /XObject /Subtype /Image /Width ${p.jpg.w} /Height ${p.jpg.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpg.length} >>`, p.jpg);
  });
  const x = len, N = at.length; put(`xref\n0 ${N}\n0000000000 65535 f \n${at.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${N} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`);
  const out = new Uint8Array(len); let o = 0; for (const b of parts) { out.set(b, o); o += b.length; } return out;
}
