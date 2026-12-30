"""Gera as fontes de traço do programa (formato SHX) a partir das letras Hershey, que são livres.
Uso: pip install Hershey-Fonts; python fontes.py"""
import os, struct
from HersheyFonts import HersheyFonts
K = 4  # unidades por unidade Hershey; maiúscula = 21 * K
AQUI = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fontes'); os.makedirs(AQUI, exist_ok=True)

def le(nome):
    h = HersheyFonts(); h.load_default_font(nome); o = {}
    for c, g in h.all_glyphs.items():
        if len(c) == 1 and 32 <= ord(c) < 127: o[c] = ([[(x - g.left_offset, 9 - y) for x, y in s] for s in g.strokes], g.char_width)
    return o

def caixa(t): xs = [p[0] for s in t for p in s]; ys = [p[1] for s in t for p in s]; return min(xs), min(ys), max(xs), max(ys)
def muda(t, kx=1, ky=1, dx=0, dy=0): return [[(x * kx + dx, y * ky + dy) for x, y in s] for s in t]
def circ(cx, cy, r): return [[(cx + r * a, cy + r * b) for a, b in ((1, 0), (.7, .7), (0, 1), (-.7, .7), (-1, 0), (-.7, -.7), (0, -1), (.7, -.7), (1, 0))]]

ACENTO = {'grave': [[(-3, 4), (1, 0)]], 'agudo': [[(3, 4), (-1, 0)]], 'circ': [[(-4, 0), (0, 4), (4, 0)]], 'til': [[(-5, 0), (-4, 2), (-2, 3), (2, 1), (4, 1), (5, 3)]], 'trema': [[(-4, 1), (-3, 2)], [(3, 1), (4, 2)]], 'anel': circ(0, 2, 2), 'caron': [[(-4, 4), (0, 0), (4, 4)]]}
COMP = {'À': 'A grave', 'Á': 'A agudo', 'Â': 'A circ', 'Ã': 'A til', 'Ä': 'A trema', 'Å': 'A anel', 'È': 'E grave', 'É': 'E agudo', 'Ê': 'E circ', 'Ë': 'E trema', 'Ì': 'I grave', 'Í': 'I agudo', 'Î': 'I circ', 'Ï': 'I trema', 'Ñ': 'N til', 'Ò': 'O grave', 'Ó': 'O agudo', 'Ô': 'O circ', 'Õ': 'O til', 'Ö': 'O trema', 'Ù': 'U grave', 'Ú': 'U agudo', 'Û': 'U circ', 'Ü': 'U trema', 'Ý': 'Y agudo', 'Š': 'S caron', 'Ž': 'Z caron', 'Č': 'C caron'}
COMP.update({k.lower(): v[0].lower() + v[1:] for k, v in list(COMP.items())})

def completa(o):
    n = dict(o); dig = lambda c: o[c]
    for c, v in COMP.items():
        b, a = v.split(); t, w = o[b]; t = [s for s in t if not (b in 'ij' and min(p[1] for p in s) > 14)]; x0, _, x1, y1 = caixa(t); n[c] = (t + muda(ACENTO[a], dx=(x0 + x1) / 2, dy=y1 + 2), w)
    for c, b in (('Ç', 'C'), ('ç', 'c')): t, w = o[b]; x0, _, x1, _ = caixa(t); m = (x0 + x1) / 2; n[c] = (t + [[(m, 0), (m - 1, -2), (m + 1, -3), (m + 1, -5), (m - 2, -6)]], w)
    for c, b in (('Ø', 'O'), ('ø', 'o')): t, w = o[b]; x0, y0, x1, y1 = caixa(t); n[c] = (t + [[(x0 - 1, y0 - 2), (x1 + 1, y1 + 2)]], w)
    n['∅'] = n['⌀'] = n['Ø']; n['\x81'] = n['Ø']
    n['°'] = n['\x7f'] = (circ(5, 18, 3), 10); n['±'] = n['\x80'] = ([[(3, 11), (19, 11)], [(11, 19), (11, 3)], [(3, 0), (19, 0)]], 22)
    for c, d in (('¹', '1'), ('²', '2'), ('³', '3'), ('ª', 'a'), ('º', 'o')): t, w = o[d]; n[c] = (muda(t, .55, .55, 0, 10), w * .6)
    for c, (a, b) in {'¼': '14', '½': '12', '¾': '34'}.items(): n[c] = (muda(o[a][0], .5, .5, 0, 10.5) + [[(4, 0), (17, 21)]] + muda(o[b][0], .5, .5, 11, 0), 23)
    n['×'] = ([[(4, 2), (18, 16)], [(18, 2), (4, 16)]], 22); n['÷'] = ([[(3, 9), (19, 9)], [(11, 16), (11, 15)], [(11, 3), (11, 2)]], 22)
    n['–'] = ([[(2, 9), (18, 9)]], 20); n['—'] = ([[(2, 9), (26, 9)]], 28); n['…'] = (sum((muda(o['.'][0], dx=k * 8) for k in range(3)), []), 28); n['•'] = n['·'] = (circ(5, 9, 1.5), 10)
    n['‘'] = n['’'] = n['´'] = o["'"]; n['“'] = n['”'] = o['"']; n['\xa0'] = o[' ']; n['‐'] = n['‑'] = o['-']; n['−'] = ([[(3, 9), (19, 9)]], 22)
    n['≤'] = ([[(18, 19), (4, 12), (18, 5)], [(4, 1), (18, 1)]], 22); n['≥'] = ([[(4, 19), (18, 12), (4, 5)], [(4, 1), (18, 1)]], 22); n['≠'] = ([[(3, 12), (19, 12)], [(3, 6), (19, 6)], [(6, 1), (16, 17)]], 22); n['≈'] = (muda(ACENTO['til'], 1.6, 1.6, 11, 10) + muda(ACENTO['til'], 1.6, 1.6, 11, 4), 22)
    n['Δ'] = n['∆'] = ([[(9, 21), (1, 0), (17, 0), (9, 21)]], 18); n['µ'] = n['μ'] = (o['u'][0] + [[(4, 5), (4, -7)]], o['u'][1]); n['Ω'] = n['Ω'] = ([[(3, 0), (8, 0), (4, 7), (3, 13), (5, 18), (9, 21), (13, 21), (17, 18), (19, 13), (18, 7), (14, 0), (19, 0)]], 22)
    n['§'] = (muda(o['S'][0], .7, .6, 2, 8) + muda(o['S'][0], .7, .6, 2, -2), 18); n['€'] = (o['C'][0] + [[(1, 12), (13, 12)], [(1, 9), (12, 9)]], o['C'][1]); n['ß'] = o['B']; n['«'] = ([[(9, 14), (3, 8), (9, 2)], [(16, 14), (10, 8), (16, 2)]], 19); n['»'] = ([[(3, 14), (9, 8), (3, 2)], [(10, 14), (16, 8), (10, 2)]], 19)
    return n

def grava(nome, o, desc):
    f = {}
    def bytes_de(t, w):
        b = bytearray([2]); at = (0, 0); q = lambda p: (round(p[0] * K), round(p[1] * K))
        def vai(pts):
            nonlocal at; b.append(9)
            for p in pts:
                while at != p: dx, dy = (max(-120, min(120, p[i] - at[i])) for i in (0, 1)); b.extend([dx & 255, dy & 255]); at = (at[0] + dx, at[1] + dy)
            b.extend([0, 0])
        for s in t:
            s = [q(p) for p in s]
            if s[0] != at: b.append(2); vai([s[0]])
            b.append(1); vai(s[1:]) if len(s) > 1 else None
        b.append(2); vai([(round(w * K), 0)]); b.append(0); return bytes(b)
    f[0] = desc.encode() + b'\0' + bytes([21 * K, 7 * K, 2, 0]); f[10] = b'lf\0' + bytes([2, 8, 0, (-34 * K) & 255 if 34 * K <= 128 else 128, 0]) if 34 * K <= 128 else b'lf\0' + bytes([2, 9, 0, (-17 * K) & 255, 0, (-17 * K) & 255, 0, 0, 0])
    for c, (t, w) in o.items(): f[ord(c)] = b'\0' + bytes_de(t, w)
    ks = sorted(f); out = b'AutoCAD-86 shapes 1.0\r\n\x1a' + struct.pack('<HHH', ks[0], ks[-1], len(ks)) + b''.join(struct.pack('<HH', k, len(f[k])) for k in ks) + b''.join(f[k] for k in ks) + b'EOF'
    open(os.path.join(AQUI, nome + '.shx'), 'wb').write(out); print(nome, len(ks), len(out))

def estica(o, kx): return {c: (muda(t, kx), w * kx) for c, (t, w) in o.items()}
# "txt": células de 4 com folga de 2 para altura 6
def txt(o):
    n = {}
    for c, (t, w) in o.items():
        if not t: n[c] = (t, 21); continue
        x0, _, x1, _ = caixa(t); l = x1 - x0; k = 14 / l if l > 9 else 1; n[c] = (muda(t, k, 1, -x0 * k), l * k + 7)
    return n
if __name__ == '__main__':
    s = completa(le('rowmans')); grava('simplex', s, 'Hershey simplex'); grava('estreita', estica(s, .82), 'Hershey simplex estreita'); grava('txt', txt(s), 'Hershey simplex 4x6')
    for n, h in dict(romand='rowmand', romanc='timesr', romant='timesrb', italicc='timesi', italict='timesib', scripts='scripts', scriptc='scriptc', gothice='gothiceng', greeks='greeks', greekc='greekc', cyrillic='cyrillic').items():
        try: grava(n, completa(le(h)) if h[:4] in ('rowm', 'time') else le(h), 'Hershey ' + h)
        except Exception as e: print('ERRO', n, repr(e))
