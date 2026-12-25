"""Le a pasta de musicas (so leitura), entende as etiquetas e a qualidade de cada arquivo e junta as faixas em albuns.

Regras que importam:
- A pasta de musicas NUNCA e alterada. Capas reduzidas e o banco ficam em /data.
- Etiqueta ruim ou ausente (Bandcamp avulso): titulo, numero e artista saem do nome do arquivo e da pasta.
- O album guarda o mesmo id quando as etiquetas mudam ou os arquivos sao movidos: o lugar onde a pessoa parou nao se perde.
"""
import functools
import hashlib
import io
import json
import logging
import os
import re
import threading
import time
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

import mutagen
from PIL import Image, ImageOps

import cores

log = logging.getLogger("waveviwer")
EXT = {".flac", ".mp3", ".m4a", ".m4b", ".mp4", ".aac", ".ogg", ".oga", ".opus", ".wav", ".aif", ".aiff", ".aifc", ".wma", ".ape", ".wv"}
NATIVO = {"FLAC", "MP3", "AAC", "Opus", "Vorbis", "WAV"}       # o navegador toca direto; o resto o servidor converte para FLAC
SEM_PERDA = {"FLAC", "ALAC", "WAV", "AIFF", "APE", "WavPack"}
MIME = {"FLAC": "audio/flac", "MP3": "audio/mpeg", "AAC": "audio/mp4", "Opus": "audio/ogg", "Vorbis": "audio/ogg", "WAV": "audio/wav"}
IMAGENS = (".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp")
NOMES_CAPA = ("cover", "folder", "front", "capa", "album", "albumart", "artwork")
DISCO_RE = re.compile(r"^(?:cd|disc|disco|disk|vol|volume|lado|side)[\s._#-]*([0-9]{1,2}|[a-d])\b", re.I)
# "Album (Disc 1)", "Album [CD 2: Bonus]", "Album - Disco Dois", "Album CD1": o disco escrito no fim do nome do album ou da pasta
_QUAL = r"(\d{1,2}|one|two|three|four|um|dois|tr[eê]s|quatro|iv|i{1,3})"
DISCO_FIM = re.compile(r"^(.*?[^\s\-–—,:])\s*(?:[(\[]\s*(?:cd|dis[ck]o?)\s*[#.]?\s*%s\b[^)\]]*[)\]]|\s*[-–—,:]\s*(?:cd|dis[ck]o?)\s*#?\s*%s\b.*|\s(?:cd|dis[ck])\s*(\d{1,2}))\s*$" % (_QUAL, _QUAL), re.I)
_NUMERO = {"one": 1, "um": 1, "i": 1, "two": 2, "dois": 2, "ii": 2, "three": 3, "tres": 3, "iii": 3, "four": 4, "quatro": 4, "iv": 4}
Image.MAX_IMAGE_PIXELS = 120_000_000


def sem_acento(s):
    s = unicodedata.normalize("NFKD", s or "")
    return re.sub(r"\s+", " ", "".join(c for c in s if not unicodedata.combining(c)).casefold()).strip()


@functools.lru_cache(maxsize=20000)
def sem_disco(nome):
    """'Mellon Collie (Disc 2)' -> ('Mellon Collie', 2). Sem disco no nome: (nome, 0)."""
    m = DISCO_FIM.match(nome or "")
    if not m:
        return nome, 0
    q = sem_acento(m[2] or m[3] or m[4])
    return m[1], int(q) if q.isdigit() else _NUMERO[q]


def _num(v):
    m = re.match(r"\s*(\d{1,4})", str(v if v is not None else ""))
    return int(m[1]) if m else 0


def _ano(v):
    m = re.search(r"(1[89]|20)\d\d", str(v or ""))
    return int(m[0]) if m else 0


def nivel(codec, bits, hz):
    """hires = regra oficial (24 bits E 96 kHz ou mais); 24bits = acima do CD sem chegar la; cd = sem perda; perda = MP3, AAC..."""
    if codec not in SEM_PERDA:
        return "perda"
    if bits >= 24 and hz >= 96000:
        return "hires"
    return "24bits" if bits > 16 else "cd"


# ---------------- um arquivo ----------------
def _etiquetas(m):
    """Etiquetas de qualquer formato com os mesmos nomes. Nada disso confia no arquivo: tudo vira texto curto."""
    t, nome = m.tags, type(m).__name__
    out = {}
    if t is None:
        return out

    def poe(k, v):
        if isinstance(v, (list, tuple)):
            v = ", ".join(str(x) for x in v if str(x).strip())
        v = re.sub(r"[\x00-\x1f]+", " ", str(v if v is not None else "")).strip()[:300]
        if v:
            out[k] = v
    if nome == "MP4":
        for k, c in (("nome", "\xa9nam"), ("artista", "\xa9ART"), ("albumartista", "aART"), ("album", "\xa9alb"), ("ano", "\xa9day"), ("genero", "\xa9gen")):
            poe(k, t.get(c))
        for k, c in (("n", "trkn"), ("disco", "disk")):
            if t.get(c):
                poe(k, t[c][0][0])
        if t.get("cpil"):
            out["junta"] = "1"
    elif hasattr(t, "getall"):                                 # ID3: MP3, WAV, AIFF
        for k, cs in (("nome", ("TIT2",)), ("artista", ("TPE1",)), ("albumartista", ("TPE2",)), ("album", ("TALB",)), ("n", ("TRCK",)),
                      ("disco", ("TPOS",)), ("ano", ("TDRC", "TYER", "TDRL", "TDOR")), ("genero", ("TCON",)), ("junta", ("TCMP",))):
            for c in cs:
                f = t.getall(c)
                if f and k not in out:
                    poe(k, getattr(f[0], "genres", None) or [str(x) for x in f[0].text])
    else:                                                      # FLAC, Ogg, Opus, APE, WavPack, WMA
        baixo = {}
        for k in t.keys():
            v = t[k]
            baixo.setdefault(k.lower().replace("wm/", ""), v if isinstance(v, (list, tuple)) else getattr(v, "value", v))
        for k, cs in (("nome", ("title",)), ("artista", ("artist", "author")), ("albumartista", ("albumartist", "album artist", "album_artist")),
                      ("album", ("album", "albumtitle")), ("n", ("tracknumber", "track")), ("disco", ("discnumber", "disc", "partofset")),
                      ("ano", ("date", "year", "originaldate")), ("genero", ("genre",)), ("junta", ("compilation", "iscompilation"))):
            for c in cs:
                if c in baixo and k not in out:
                    v = baixo[c]
                    poe(k, str(v).split("\x00") if type(v).__name__ == "APETextValue" else v)
    return out


def _codec(m, ext):
    nome = type(m).__name__
    if nome == "MP4":
        return "ALAC" if str(getattr(m.info, "codec", "")).startswith("alac") else "AAC"
    return {"FLAC": "FLAC", "MP3": "MP3", "OggVorbis": "Vorbis", "OggOpus": "Opus", "OggFLAC": "FLAC", "WAVE": "WAV", "AIFF": "AIFF", "MonkeysAudio": "APE",
            "WavPack": "WavPack", "ASF": "WMA", "AAC": "AAC", "EasyMP3": "MP3"}.get(nome, ext[1:].upper())


def _do_nome(rel):
    """Titulo, numero, artista e album pelo nome do arquivo. 'Artista - Album - 01 Titulo' e o padrao do Bandcamp."""
    base = Path(rel).stem.replace("_", " ").strip()
    m = re.match(r"^(.+?) - (.+?) - (\d{1,3})[ .-]+(.+)$", base)
    if m:
        return {"artista": m[1].strip(), "album": m[2].strip(), "n": int(m[3]), "nome": m[4].strip()}
    m = re.match(r"^(?:(\d)-)?(\d{1,3})(?:\s*[-.)\]]+\s*|\s+)(.+)$", base)
    if m:
        d = {"n": int(m[2]), "nome": m[3].strip()}
        if m[1]:
            d["disco"] = int(m[1])
        return d
    return {"nome": base}


def _da_pasta(pasta):
    """'Artista - Album (2019) [FLAC 24-96]' -> artista, album, ano."""
    p = Path(pasta)
    s = p.name.replace("_", " ")
    ano = _ano((re.search(r"[(\[]?(?:1[89]|20)\d\d[)\]]?", s) or [""])[0])
    s = re.sub(r"[\[(][^\])]*(?:flac|mp3|web|khz|bit|320|v0|vinyl|\d{2}-\d{2,3})[^\])]*[\])]", "", s, flags=re.I)
    s = re.sub(r"\s*[(\[](?:1[89]|20)\d\d[)\]]\s*|^(?:1[89]|20)\d\d\s*-\s*", " ", s).strip(" -")
    m = re.match(r"^(.+?) - (.+)$", s)
    if m:
        return {"artista": m[1].strip(), "album": m[2].strip(), "ano": ano}
    pai = p.parent.name
    return {"artista": pai, "album": s or p.name, "ano": ano}


def raiz_de(rel):
    d = os.path.dirname(rel)
    if DISCO_RE.match(os.path.basename(d)):
        return os.path.dirname(d)
    nome, n = sem_disco(os.path.basename(d))                   # "Album CD1" e "Album CD2", lado a lado, sao o mesmo album
    return os.path.join(os.path.dirname(d), nome) if n else d


def disco_de(f):
    """Em que disco a faixa esta. Vale a etiqueta; quando ela falta ou diz 1 em tudo, vale o nome do album, da pasta ou do arquivo."""
    if f["disco"] > 1:
        return f["disco"]
    pasta = os.path.basename(os.path.dirname(f["rel"]))
    m = DISCO_RE.match(pasta)
    da_pasta = (int(m[1]) if m[1].isdigit() else "abcd".index(m[1].lower()) + 1) if m else sem_disco(pasta)[1]
    return sem_disco(f["et"]["album"])[1] or da_pasta or _do_nome(f["rel"]).get("disco", 0) or 1


def ler(cheio, rel):
    """Tudo o que se sabe de um arquivo. Devolve None se nao for musica que da para abrir."""
    ext = os.path.splitext(rel)[1].lower()
    m = mutagen.File(cheio)
    if m is None or not getattr(m, "info", None) or not getattr(m.info, "length", 0):
        return None
    codec, i = _codec(m, ext), m.info
    try:
        e = _etiquetas(m)
    except Exception:                                          # etiqueta quebrada nao impede de ouvir
        e = {}
    pelo_nome = _do_nome(rel)
    disco = _num(e.get("disco"))
    if not disco:
        d = DISCO_RE.match(os.path.basename(os.path.dirname(rel)))
        disco = (int(d[1]) if d[1].isdigit() else "abcd".index(d[1].lower()) + 1) if d else pelo_nome.get("disco", 0)
    kbps = round((getattr(i, "bitrate", 0) or 0) / 1000)
    if codec in SEM_PERDA:
        bits = int(getattr(i, "bits_per_sample", 0) or getattr(i, "sample_size", 0) or 16)
        if not kbps:
            kbps = round(os.path.getsize(cheio) * 8 / i.length / 1000)
    else:
        bits = 0                                               # MP3, AAC e Opus nao tem bits: e assim mesmo
    hz = int(getattr(i, "sample_rate", 0) or (48000 if codec == "Opus" else 0))
    if not kbps:
        kbps = round(os.path.getsize(cheio) * 8 / i.length / 1000)
    vbr = codec == "MP3" and "VBR" in str(getattr(i, "bitrate_mode", ""))
    return {"nome": e.get("nome") or pelo_nome["nome"], "artista": e.get("artista") or pelo_nome.get("artista", ""), "n": _num(e.get("n")) or pelo_nome.get("n", 0),
            "disco": disco or 1, "duracao": round(float(i.length), 3), "codec": codec, "bits": bits, "hz": hz, "kbps": kbps, "vbr": int(vbr),
            "canais": int(getattr(i, "channels", 2) or 2), "nivel": nivel(codec, bits, hz),
            "et": {"album": e.get("album") or pelo_nome.get("album", ""), "albumartista": e.get("albumartista", ""), "ano": _ano(e.get("ano")),
                   "genero": e.get("genero", "")[:80], "junta": e.get("junta", "") in ("1", "true", "True")}}


# ---------------- juntar em albuns ----------------
SEPARA = re.compile(r"\s*(?:[;,/&\u2022]|\(|\)|\[|\]|\b(?:feat|ft|featuring|with|part|participacao|com)\b\.?|\s[x+]\s)\s*", re.I)
VARIOS = {"varios", "varios artistas", "various", "various artists", "va", "v.a.", "varios interpretes"}


def nomes_de(artista):
    """'Gorillaz feat. De La Soul' -> ['gorillaz', 'de la soul']. O primeiro e o dono."""
    return [x for x in (y.strip(" .-") for y in SEPARA.split(sem_acento(artista))) if x] or ([sem_acento(artista)] if artista else [])


def dono_de(fs):
    """O artista que aparece em mais faixas; no empate, o que mais vezes vem primeiro."""
    em, frente = Counter(), Counter()
    for f in fs:
        ns = nomes_de(f["artista"])
        em.update(set(ns))
        frente.update(ns[:1])
    return max(em, key=lambda x: (em[x], frente[x], x)) if em else ""


def _numeros(fs):
    return [(f["disco"], f["n"]) for f in fs if f["n"]]


def _repete(fs):
    c = Counter(_numeros(fs))
    return bool(c) and max(c.values()) > 1


def _separar_copias(fs, chave):
    """Um album com pedacos em lugares diferentes e UM album. So fica separado o que e mesmo outro disco:
    copia das mesmas musicas (FLAC e MP3, normal e de luxo) ou outro album de nome igual (numeros que batem de frente)."""
    d = defaultdict(list)
    for f in fs:
        d[chave(f)].append(f)
    prontos = []
    for p in sorted(d.values(), key=lambda x: -len(x)):
        for alvo in prontos:
            tem, nums = {sem_acento(f["nome"]) for f in alvo}, set(_numeros(alvo))
            pequeno = len(p) * 2 < len(alvo)
            novas = [f for f in p if sem_acento(f["nome"]) not in tem]
            if not novas or (len(novas) < len(p) and not pequeno):
                continue
            batem = sum(x in nums for x in _numeros(novas))
            anos = {f["et"]["ano"] for f in alvo + novas if f["et"]["ano"]}
            if batem * 2 > len(_numeros(novas)) and not (pequeno and len(anos) < 2):
                continue
            alvo.extend(novas)
            p = [f for f in p if sem_acento(f["nome"]) in tem]
            break
        if p:
            prontos.append(p)
    return prontos


def _por_album(fs, titulos):
    """Todas as faixas com o mesmo nome de album -> um grupo por album de verdade. Quem canta em cada faixa nao divide o album."""
    grupos, sem_dono = defaultdict(list), defaultdict(list)
    for f in fs:
        aa = sem_acento(f["et"]["albumartista"])
        if aa in VARIOS or (f["et"]["junta"] and not aa):
            grupos[""].append(f)
        elif aa:
            grupos[nomes_de(aa)[0]].append(f)
        else:
            sem_dono[raiz_de(f["rel"])].append(f)
    onde = defaultdict(set)
    for k, g in grupos.items():
        for f in g:
            onde[raiz_de(f["rel"])].add(k)
    for r, g in sem_dono.items():                              # sem "artista do album": vale o da pasta; se nao ha, o artista que mais aparece
        if len(onde[r]) == 1:
            grupos[next(iter(onde[r]))].extend(g)
            continue
        while g:
            dono = dono_de(g)
            dele = [f for f in g if dono in nomes_de(f["artista"])] or g
            nums, tem = set(_numeros(dele)), {f["id"] for f in dele}
            dele = g if not _repete(g) else dele + [f for f in g if f["id"] not in tem and f["n"] and (f["disco"], f["n"]) not in nums]
            grupos[dono if len([f for f in dele if dono in nomes_de(f["artista"])]) * 2 >= len(dele) else ("pasta", r)].extend(dele)
            ids = {f["id"] for f in dele}
            g = [f for f in g if f["id"] not in ids]
    # etiqueta que pos o convidado como "artista do album": volta para o disco do dono
    for k in sorted(grupos, key=lambda x: len(grupos[x])):
        g = grupos[k]
        for k2 in sorted(grupos, key=lambda x: -len(grupos[x])):
            g2 = grupos[k2]
            if k2 == k or len(g2) < len(g) or not g2:
                continue
            citado = isinstance(k2, str) and k2 and all(k2 in nomes_de(f["artista"]) + nomes_de(f["et"]["albumartista"]) for f in g)
            raizes = {raiz_de(f["rel"]) for f in g + g2}
            if citado or (len(raizes) == 1 and len(titulos[next(iter(raizes))]) == 1 and not _repete(g + g2)):
                g2.extend(g)
                grupos[k] = []
                break
    return [g for g in grupos.values() if g]


def agrupar(faixas):
    """faixas: dicts com id, rel, nome, artista, disco, n, codec, et. Devolve listas de faixas, uma por album."""
    nomes, soltas, titulos = defaultdict(list), defaultdict(list), defaultdict(set)
    for f in faixas:
        f["disco"] = disco_de(f)
        r, alb = raiz_de(f["rel"]), sem_acento(sem_disco(f["et"]["album"])[0])
        titulos[r].add(alb)
        if alb:
            nomes[alb].append(f)
        else:
            soltas[r].append(f)
    grupos = [g for fs in nomes.values() for g in _por_album(fs, titulos)] + list(soltas.values())
    for chave in (lambda f: raiz_de(f["rel"]), lambda f: f["codec"]):
        grupos = [p for g in grupos for p in _separar_copias(g, chave)]

    def natural(f):
        return [int(x) if x.isdigit() else x for x in re.split(r"(\d+)", sem_acento(f["rel"]))]
    for g in grupos:
        centenas = {f["n"] // 100 for f in g}
        if len(centenas) > 1 and centenas == set(range(1, len(centenas) + 1)) and {f["disco"] for f in g} == {1}:      # 101, 102... 201, 202...
            for f in g:
                f["disco"] = f["n"] // 100
        g.sort(key=lambda f: (f["disco"], f["n"] or 9999, natural(f)))
    return grupos


def ficha(fs):
    """Nome, artista, ano e qualidade do album a partir das faixas."""
    def comum(vs):
        vs = [v for v in vs if v]
        return Counter(vs).most_common(1)[0][0] if vs else ""
    r = raiz_de(fs[0]["rel"])
    p = _da_pasta(r) if r else {"artista": "", "album": "", "ano": 0}
    nome = comum(sem_disco(f["et"]["album"])[0] for f in fs) or p["album"] or "Faixas soltas"
    aa = comum(f["et"]["albumartista"] for f in fs)
    if not aa:
        arts = {sem_acento(f["artista"]) for f in fs if f["artista"]}
        dono = dono_de(fs)
        dele = [f["artista"] for f in fs if dono and dono in nomes_de(f["artista"])]
        if len(arts) > 1 and len(dele) * 2 > len(fs) and not any(f["et"]["junta"] for f in fs):
            so = [a for a in dele if len(nomes_de(a)) == 1]     # "Gorillaz", e nao "Gorillaz feat. Fulano"
            aa = comum(so) or comum(dele)
    if not aa:
        aa = comum(f["artista"] for f in fs) if len(arts) == 1 else "Vários artistas" if len(arts) > 1 or any(f["et"]["junta"] for f in fs) else p["artista"]
    q = Counter((f["codec"], f["bits"], f["hz"], (0 if f["codec"] in SEM_PERDA else f["kbps"] if not f["vbr"] else round(f["kbps"], -1)), f["vbr"], f["nivel"]) for f in fs)
    ordem = {"hires": 0, "24bits": 1, "cd": 2, "perda": 3}
    grupos = sorted(q.items(), key=lambda x: (-x[1], ordem[x[0][5]]))
    # arquivos com perda que variam um pouco no kbps (AAC, VBR) viram uma linha com a media
    junto = {}
    for (codec, bits, hz, kbps, vbr, niv), n in grupos:
        k = (codec, bits, hz, niv, 0 if codec == "MP3" and not vbr else 1, kbps if codec == "MP3" and not vbr else 0)
        j = junto.setdefault(k, {"codec": codec, "bits": bits, "hz": hz, "kbps": 0, "vbr": vbr or (codec not in SEM_PERDA and codec != "MP3"), "nivel": niv, "n": 0})
        j["kbps"] = round((j["kbps"] * j["n"] + kbps * n) / (j["n"] + n))
        j["n"] += n
    qual = sorted(junto.values(), key=lambda x: (-x["n"], ordem[x["nivel"]]))
    pior = max((f["nivel"] for f in fs), key=lambda v: ordem[v])
    return {"nome": nome, "artista": aa or "Artista desconhecido", "ano": comum(f["et"]["ano"] for f in fs) or p["ano"] or 0, "genero": comum(f["et"]["genero"] for f in fs),
            "duracao": round(sum(f["duracao"] for f in fs), 3), "faixas_n": len(fs), "discos": len({f["disco"] for f in fs}), "nivel": pior, "qualidade": qual}


# ---------------- capa ----------------
def achar_capa(musica, fs):
    """Imagem da pasta do album; se nao houver, a que vem dentro do arquivo. Devolve (assinatura, funcao que le os bytes)."""
    pastas = []
    for d in [raiz_de(fs[0]["rel"])] + [os.path.dirname(f["rel"]) for f in fs]:
        if d and d not in pastas:
            pastas.append(d)
    for d in pastas[:6]:
        try:
            arqs = sorted(x for x in os.listdir(musica / d) if x.lower().endswith(IMAGENS) and not x.startswith("."))
        except OSError:
            continue

        def ponto(x):
            b = sem_acento(os.path.splitext(x)[0])
            return next((i for i, n in enumerate(NOMES_CAPA) if b.startswith(n)), 50 if "back" not in b and "cd" not in b else 90)
        arqs.sort(key=ponto)
        if arqs and (ponto(arqs[0]) < 50 or len(arqs) == 1):
            c = musica / d / arqs[0]
            st = c.stat()
            return "p:%s:%d:%d" % (d + "/" + arqs[0], st.st_mtime_ns, st.st_size), c.read_bytes
    f = fs[0]
    return "e:%s:%s:%s" % (f["rel"], f["mtime"], f["size"]), lambda: _embutida(musica, fs)


def _embutida(musica, fs):
    for f in fs[:3]:
        try:
            m = mutagen.File(musica / f["rel"])
            pics = list(getattr(m, "pictures", None) or [])
            if pics:
                pics.sort(key=lambda p: p.type != 3)
                return pics[0].data
            t = m.tags
            if t is None:
                continue
            if type(m).__name__ == "MP4" and t.get("covr"):
                return bytes(t["covr"][0])
            if hasattr(t, "getall") and t.getall("APIC"):
                return sorted(t.getall("APIC"), key=lambda p: p.type != 3)[0].data
            if "metadata_block_picture" in t:
                import base64
                from mutagen.flac import Picture
                return Picture(base64.b64decode(t["metadata_block_picture"][0])).data
            for k in t.keys():
                if k.lower().startswith("cover art"):
                    v = bytes(t[k].value)
                    return v[v.find(b"\0") + 1:]
        except Exception:
            continue
    return None


def salvar_capa(dados, pasta):
    im = ImageOps.exif_transpose(Image.open(io.BytesIO(dados)))
    im.load()
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        fundo = Image.new("RGB", im.size, "#ffffff")
        fundo.paste(im, mask=im.getchannel("A"))
        im = fundo
    im = im.convert("RGB")
    h = hashlib.sha1(dados).hexdigest()[:16]
    for suf, lado, q in (("g", 1200, 88), ("p", 420, 82)):
        dst = pasta / ("%s-%s.jpg" % (h, suf))
        if not dst.exists():
            c = im.copy()
            c.thumbnail((lado, lado), Image.LANCZOS)
            tmp = dst.with_suffix(".tmp")
            c.save(tmp, "JPEG", quality=q, progressive=True, subsampling=0 if suf == "g" else 2)
            os.replace(tmp, dst)
    return h, cores.da_imagem(im)


# ---------------- a varredura ----------------
class Varredura:
    def __init__(self, abrir, musica, capas):
        self.abrir, self.musica, self.capas = abrir, Path(musica), Path(capas)
        self.trava, self.estado = threading.Lock(), {"rodando": False, "fase": "", "feitas": 0, "total": 0, "erro": "", "terminou": 0, "problemas": []}

    def comecar(self, em_fundo=True):
        if not self.trava.acquire(blocking=False):
            return False
        self.estado.update(rodando=True, fase="procurando", feitas=0, total=0, erro="", problemas=[])

        def vai():
            try:
                self._varrer()
                self.estado["terminou"] = time.time()
            except Aviso as e:
                log.warning("varredura: %s", e)
                self.estado["erro"] = str(e)
            except Exception:
                log.exception("varredura")
                self.estado["erro"] = "A leitura da pasta parou por um erro. Tente de novo."
            finally:
                self.estado.update(rodando=False, fase="")
                self.trava.release()
        if em_fundo:
            threading.Thread(target=vai, daemon=True, name="varredura").start()
        else:
            vai()
        return True

    def _arquivos(self):
        for d, ds, fs in os.walk(self.musica):
            ds[:] = sorted(x for x in ds if not x.startswith((".", "@")) and x not in ("lost+found", "#recycle"))
            for f in fs:
                if os.path.splitext(f)[1].lower() in EXT and not f.startswith("."):
                    c = os.path.join(d, f)
                    try:
                        st = os.stat(c)
                        rel = os.path.relpath(c, self.musica)
                        rel.encode("utf-8")
                    except (OSError, UnicodeEncodeError):
                        self._problema(os.path.basename(c).encode("utf-8", "replace").decode(), "nome ou acesso ilegivel")
                        continue
                    yield rel, st.st_size, st.st_mtime_ns

    def _problema(self, rel, txt):
        if len(self.estado["problemas"]) < 200:
            self.estado["problemas"].append({"arquivo": rel, "motivo": txt})

    def _varrer(self):
        if not self.musica.is_dir():
            raise Aviso("Não achei a pasta de músicas.")
        achados = {rel: (tam, mt) for rel, tam, mt in self._arquivos()}
        db = self.abrir()
        try:
            velhas = {r["rel"]: r for r in db.execute("SELECT id, rel, size, mtime, sumiu, album_id, duracao FROM faixas")}
            primeira = not velhas
            if not achados and any(not r["sumiu"] for r in velhas.values()):
                raise Aviso("A pasta de músicas apareceu vazia. Deixei a biblioteca como estava, pois o disco pode estar desligado.")
            novos = [r for r, a in achados.items() if r not in velhas or velhas[r]["size"] != a[0] or velhas[r]["mtime"] != a[1]]
            self.estado.update(fase="lendo", total=len(novos))
            agora = time.time()
            # arquivo movido ou renomeado: mesmo tamanho e mesma data que um que sumiu. Mantem o id.
            sumidas = defaultdict(list)
            for rel, r in velhas.items():
                if rel not in achados:
                    sumidas[(r["size"], r["mtime"])].append(r["id"])
            for k, rel in enumerate(novos, 1):
                tam, mt = achados[rel]
                try:
                    f = ler(str(self.musica / rel), rel)
                    if f is None:
                        self._problema(rel, "nao parece musica")
                except Exception as e:
                    f = None
                    self._problema(rel, "arquivo com defeito (%s)" % type(e).__name__)
                if f:
                    cand = sumidas.get((tam, mt))
                    fid = velhas[rel]["id"] if rel in velhas else cand.pop() if cand else None
                    v = (rel, f["disco"], f["n"], f["nome"], f["artista"], f["duracao"], f["codec"], f["bits"], f["hz"], f["kbps"], f["vbr"], f["canais"], f["nivel"], tam, mt,
                         json.dumps(f["et"], ensure_ascii=False), sem_acento(f["nome"] + " " + f["artista"]))
                    if fid:
                        db.execute("UPDATE faixas SET rel=?,disco=?,n=?,nome=?,artista=?,duracao=?,codec=?,bits=?,hz=?,kbps=?,vbr=?,canais=?,nivel=?,size=?,mtime=?,et=?,busca=?,sumiu=0 WHERE id=?", v + (fid,))
                    else:
                        db.execute("INSERT INTO faixas(rel,disco,n,nome,artista,duracao,codec,bits,hz,kbps,vbr,canais,nivel,size,mtime,et,busca,chegou) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                                   v + (min(agora, mt / 1e9) if primeira else agora,))
                elif rel in velhas:
                    db.execute("UPDATE faixas SET sumiu=?, size=?, mtime=? WHERE id=?", (agora, tam, mt, velhas[rel]["id"]))
                self.estado["feitas"] = k
                if k % 20 == 0:                                 # solta o banco logo: quem esta ouvindo grava o lugar nesse meio tempo
                    db.commit()
                if primeira and k % 600 == 0:                   # na primeira vez os albuns ja vao aparecendo
                    self._montar(db, agora, capas=False)
            usados = {r[0] for r in db.execute("SELECT rel FROM faixas")}
            for rel, r in velhas.items():
                if rel in usados and rel not in achados and not r["sumiu"]:
                    db.execute("UPDATE faixas SET sumiu=? WHERE rel=?", (agora, rel))
                elif rel in achados and r["sumiu"] and rel not in novos:
                    db.execute("UPDATE faixas SET sumiu=0 WHERE rel=?", (rel,))
            db.commit()
            self.estado.update(fase="capas", feitas=0, total=0)
            self._montar(db, agora, capas=True)
        finally:
            db.close()

    def _montar(self, db, agora, capas):
        faixas = []
        for r in db.execute("SELECT * FROM faixas WHERE sumiu=0"):
            f = dict(r)
            f["et"] = json.loads(f["et"])
            faixas.append(f)
        grupos = agrupar(faixas)
        grupos.sort(key=lambda g: -len(g))
        atuais = {r["id"]: r for r in db.execute("SELECT * FROM albuns")}
        antes_de = defaultdict(list)                            # a ordem antiga de cada album, para levar junto onde cada um parou
        for f in sorted(faixas, key=lambda f: f["pos"]):
            if f["album_id"] in atuais:
                antes_de[f["album_id"]].append(f)
        foi = {}
        dono = {}
        for i, g in enumerate(grupos):                          # o album novo herda o id do antigo que tinha mais destas faixas
            for aid, n in Counter(f["album_id"] for f in g if f["album_id"] in atuais).items():
                if n > dono.get(aid, (0, 0))[1]:
                    dono[aid] = (i, n)
        herda = {}
        for aid, (i, n) in dono.items():
            if n > herda.get(i, (0, 0))[1]:
                herda[i] = (aid, n)
        vivos = set()
        self.estado["total"] = len(grupos)
        for i, g in enumerate(grupos):
            fi = ficha(g)
            v = (fi["nome"], fi["artista"], fi["ano"], fi["genero"], fi["duracao"], fi["faixas_n"], fi["discos"], fi["nivel"], json.dumps(fi["qualidade"]), sem_acento(fi["nome"] + " " + fi["artista"]),
                 sem_acento(fi["artista"]))
            aid = herda.get(i, (None,))[0]
            if aid:
                a = atuais[aid]
                if v != (a["nome"], a["artista"], a["ano"], a["genero"], a["duracao"], a["faixas_n"], a["discos"], a["nivel"], a["qualidade"], a["busca"], a["ordem"]):
                    db.execute("UPDATE albuns SET nome=?,artista=?,ano=?,genero=?,duracao=?,faixas_n=?,discos=?,nivel=?,qualidade=?,busca=?,ordem=? WHERE id=?", v + (aid,))
            else:
                aid = db.execute("INSERT INTO albuns(nome,artista,ano,genero,duracao,faixas_n,discos,nivel,qualidade,busca,ordem,chegou,capa,capa_src,cores) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'','',?)",
                                 v + (max(f["chegou"] for f in g), json.dumps(cores.do_nome(fi["nome"] + fi["artista"])))).lastrowid
            vivos.add(aid)
            for f in g:
                foi[f["id"]] = (aid, g)
            db.executemany("UPDATE faixas SET album_id=?, pos=?, disco_certo=? WHERE id=? AND (album_id IS NOT ? OR pos IS NOT ? OR disco_certo IS NOT ?)",
                           [(aid, p, f["disco"], f["id"], aid, p, f["disco"]) for p, f in enumerate(g)])
            if capas:
                db.commit()
                self._capa(db, aid, g, atuais.get(aid), fi)
                db.commit()
                self.estado["feitas"] = i + 1
        sem = [a for a in atuais if a not in vivos]
        db.executemany("UPDATE albuns SET faixas_n=0 WHERE id=?", [(a,) for a in sem])
        self._levar(db, antes_de, foi, vivos)
        # some de vez so depois de 60 dias fora do lugar: da tempo de religar um disco sem perder onde cada um parou
        velho = agora - 60 * 86400
        # o que alguem favoritou, deu nota, pos em playlist ou ouviu nunca some: se o arquivo voltar, volta tudo junto
        marcado = "(SELECT CAST(alvo AS INTEGER) FROM favoritos WHERE tipo='%s' UNION SELECT CAST(alvo AS INTEGER) FROM notas WHERE tipo='%s')"
        db.execute("DELETE FROM faixas WHERE sumiu>0 AND sumiu<? AND id NOT IN (SELECT faixa_id FROM playlist_faixas) AND id NOT IN " + marcado % ("faixa", "faixa"), (velho,))
        db.execute("DELETE FROM albuns WHERE faixas_n=0 AND id NOT IN (SELECT album_id FROM faixas WHERE album_id IS NOT NULL) AND id NOT IN (SELECT album_id FROM escutas) AND id NOT IN " + marcado % ("album", "album"))
        db.commit()

    def _levar(self, db, antes_de, foi, vivos):
        """Album que mudou de faixas ou se juntou a outro: onde cada um parou, favorito e nota vao junto."""
        for velho, fs in antes_de.items():
            destinos = {foi[f["id"]][0] for f in fs}
            novo = velho if velho in vivos else next(iter(destinos)) if len(destinos) == 1 else None
            if novo is None:
                continue
            g = next((foi[f["id"]][1] for f in fs if foi[f["id"]][0] == novo), None)
            if g is None or (novo == velho and [f["id"] for f in g] == [f["id"] for f in fs]):
                continue
            comeca, soma = {}, 0.0
            for f in g:
                comeca[f["id"]] = soma
                soma += f["duracao"]
            for e in db.execute("SELECT * FROM escutas WHERE album_id=? AND no_lobby=1", (velho,)).fetchall():
                longe, ate = 0.0, 0.0                           # "longe" era contado na ordem antiga: acha a musica e conta de novo
                for f in fs:
                    if e["longe"] > ate and f["id"] in comeca:
                        longe = max(longe, comeca[f["id"]] + min(f["duracao"], e["longe"] - ate))
                    ate += f["duracao"]
                if novo == velho:
                    db.execute("UPDATE escutas SET longe=? WHERE user_id=? AND album_id=?", (longe, e["user_id"], velho))
                elif e["faixa_id"] in comeca:
                    db.execute("INSERT OR IGNORE INTO escutas(user_id,album_id,faixa_id,pos,longe,no_lobby,comecou,mexeu) VALUES(?,?,?,?,?,1,?,?)",
                               (e["user_id"], novo, e["faixa_id"], e["pos"], longe, e["comecou"], e["mexeu"]))
            if novo != velho:
                for t in ("favoritos", "notas"):
                    db.execute("UPDATE OR IGNORE %s SET alvo=? WHERE tipo='album' AND alvo=?" % t, (str(novo), str(velho)))
                    db.execute("DELETE FROM %s WHERE tipo='album' AND alvo=?" % t, (str(velho),))
                db.execute("DELETE FROM escutas WHERE album_id=?", (velho,))
        db.commit()

    def _capa(self, db, aid, g, antes, fi):
        try:
            assin, le = achar_capa(self.musica, g)
            if antes is not None and antes["capa_src"] == assin and (not antes["capa"] or (self.capas / (antes["capa"] + "-g.jpg")).exists()):
                return
            dados = le()
            if dados:
                h, cor = salvar_capa(dados, self.capas)
            else:
                h, cor = "", cores.do_nome(fi["nome"] + fi["artista"])
            db.execute("UPDATE albuns SET capa=?, capa_src=?, cores=? WHERE id=?", (h, assin, json.dumps(cor), aid))
        except Exception as e:
            self._problema(g[0]["rel"], "capa com defeito (%s)" % type(e).__name__)
            db.execute("UPDATE albuns SET capa_src='erro' WHERE id=?", (aid,))


class Aviso(Exception):
    pass
