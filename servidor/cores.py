"""Cores tiradas da capa. Cada album pinta a propria tela: o campo sai da cor dominante, o texto sempre com contraste de leitura."""
import hashlib
import math


def _lin(c):
    c /= 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def _gama(c):
    c = 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055
    return c


def para_lch(rgb):
    r, g, b = (_lin(x) for x in rgb)
    l = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s
    A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s
    B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
    return L, math.hypot(A, B), math.degrees(math.atan2(B, A)) % 360


def _rgb_lin(L, C, H):
    a, b = C * math.cos(math.radians(H)), C * math.sin(math.radians(H))
    l, m, s = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, (L - 0.0894841775 * a - 1.2914855480 * b) ** 3
    return (4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
            -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)


def de_lch(L, C, H):
    """OKLCH -> rgb 0..255. Cor que nao existe na tela perde saturacao ate caber, sem mudar de tom."""
    while C > 0.001 and any(x < -0.0005 or x > 1.0005 for x in _rgb_lin(L, C, H)):
        C -= 0.004
    return tuple(round(255 * _gama(min(1, max(0, x)))) for x in _rgb_lin(L, max(0, C), H))


def hexa(rgb):
    return "#%02x%02x%02x" % tuple(rgb)


def luz(rgb):
    r, g, b = (_lin(x) for x in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contraste(a, b):
    a, b = sorted((luz(a), luz(b)), reverse=True)
    return (a + 0.05) / (b + 0.05)


def montar(L, C, H, outras=()):
    """Campo + texto + destaque + corpo do toca-discos, a partir da cor dominante e das outras cores da capa."""
    # meio-tom nao da leitura boa nem com preto nem com branco: vai para o lado mais perto
    L = max(0.73, min(0.92, L)) if L >= 0.58 else min(0.4, max(0.2, L))
    C = min(C, 0.17)
    claro = L > 0.5
    campo = de_lch(L, C, H)
    texto = de_lch(0.19, min(C, 0.05), H) if claro else de_lch(0.965, min(C, 0.022), H)
    t2 = texto
    for k in range(1, 60):                                 # texto secundario: o mais suave que ainda passa de 5:1
        q = tuple(round(t + (c - t) * k / 100) for t, c in zip(texto, campo))
        if contraste(q, campo) < 5:
            break
        t2 = q
    melhor, nota = texto, 0
    for l, c, h, peso in outras:                           # destaque: cor viva da propria capa que aparece bem sobre o campo
        for ll in (l, 0.3 if claro else 0.76):
            rgb = de_lch(ll, min(c, 0.2), h)
            ct = contraste(rgb, campo)
            n = min(ct, 6) * min(c, 0.2) * (0.6 + peso) * (1.0 if ll == l else 0.55)
            if c > 0.06 and ct >= 3.2 and n > nota:
                melhor, nota = rgb, n
    lf, cf, hf = para_lch(melhor)
    preto, branco = de_lch(0.17, min(cf, 0.04), hf), de_lch(0.985, min(cf, 0.012), hf)
    no = preto if contraste(preto, melhor) >= contraste(branco, melhor) else branco
    corpo = de_lch(min(0.95, L + 0.05) if claro else L + 0.1, C * (0.72 if claro else 1), H)
    corpo2 = de_lch(L - 0.12 if claro else L - 0.05, C, H)
    na = texto if contraste(texto, corpo) >= 4 else (de_lch(0.15, 0.02, H) if claro else de_lch(0.99, 0.01, H))
    return {"fundo": hexa(campo), "texto": hexa(texto), "texto2": hexa(t2), "forte": hexa(melhor), "no_forte": hexa(no),
            "corpo": hexa(corpo), "corpo2": hexa(corpo2), "na_corpo": hexa(na), "claro": claro}


def da_imagem(im):
    p = im.convert("RGB").resize((64, 64)).quantize(12)
    pal, total = p.getpalette(), 64 * 64
    cs = []
    for n, i in p.getcolors():
        l, c, h = para_lch(pal[i * 3:i * 3 + 3])
        cs.append((l, c, h, n / total))
    juntas = []
    for l, c, h, peso in sorted(cs, key=lambda x: -x[3]):  # tons quase iguais viram um so (ceu em degrade conta como uma cor)
        for j in juntas:
            dh = abs((h - j[2] + 180) % 360 - 180)
            if abs(l - j[0]) < 0.13 and abs(c - j[1]) < 0.06 and (dh < 24 or max(c, j[1]) < 0.035):
                j[3] += peso
                break
        else:
            juntas.append([l, c, h, peso])
    dom = max(juntas, key=lambda x: x[3] * (0.4 + min(x[1], 0.16) / 0.16))
    return montar(dom[0], dom[1], dom[2], [tuple(j) for j in juntas if j is not dom])


def do_nome(nome):
    h = hashlib.sha1(nome.encode("utf-8", "replace")).digest()
    H = h[0] * 360 / 256
    return montar(0.34 if h[1] % 2 else 0.8, 0.09 if h[1] % 2 else 0.12, H, [(0.75, 0.15, (H + 150) % 360, 0.4), (0.4, 0.13, (H + 200) % 360, 0.3)])
