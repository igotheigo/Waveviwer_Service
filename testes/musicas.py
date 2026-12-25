"""Cria uma pasta de musicas inventadas, com arquivos de audio de verdade em todos os formatos. Uso: musicas.criar(pasta, segundos)"""
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image, ImageDraw

# album: pasta, artista, nome, ano, formato, faixas, cores da capa, onde vai a capa, etiquetas?
ALBUNS = [
    ("Cais Norte/Maré Baixa (2021) [FLAC 24-96]", "Cais Norte", "Maré Baixa", 2021, "flac2496", ["Quebra-mar", "Sal nos Olhos", "Barco de Papel", "Farol", "Vazante"], "mare", "pasta", True),
    ("Dona Lírio - Quintal Elétrico", "Dona Lírio", "Quintal Elétrico", 2018, "flac2444", ["Folha Larga", "Limoeiro", "Curto-circuito", "Rede no Alpendre"], "quintal", "dentro", True),
    ("Os Insones/Rádio Madrugada", "Os Insones", "Rádio Madrugada", 1997, "mp3320", ["Sintonia", "Três da Manhã", "Ondas Curtas", "Locutor", "Fora do Ar", "Chiado"], "radio", "dentro", True),
    ("Barro & Vento/Olaria", "Barro & Vento", "Olaria", 2009, "mp3vbr", ["Torno", "Forno Alto", "Tijolo"], "olaria", "pasta", True),
    ("Lina Prado/Cidade Submersa", "Lina Prado", "Cidade Submersa", 2024, "aac", ["Primeiro Andar", "Escafandro", "Aquário", "Bolhas"], "cidade", "dentro", True),
    ("Trio Meridiano/Linha Zero", "Trio Meridiano", "Linha Zero", 1974, "alac", ["Equador", "Paralelo", "Fuso"], "linha", "dentro", True),
    ("Vale Sonoro - Céu de Barro", "Vale Sonoro", "Céu de Barro", 0, "flac1644", ["Zunido", "Poeira", "Abertura do Rio", "Mandacaru"], "ceu", "pasta", False),
    ("Neblina/Serra Dupla", "Neblina", "Serra Dupla", 2012, "flac1644", ["Subida", "Mirante"], "serra", "pasta", True),
    ("Cometa Manco/Misto Quente", "Cometa Manco", "Misto Quente", 2005, "misto", ["Chapa", "Queijo", "Guardanapo"], "misto", None, True),
]
# para os lados e os dois discos: poucos segundos por faixa
DUPLO = [("Trio Meridiano/Dois Andares", "Trio Meridiano", "Dois Andares", 1979, "flac1644", ["D1:Portão", "D1:Corredor", "D1:Escada", "D1:Varanda", "D2:Quarto", "D2:Janela", "D2:Sótão", "D2:Telhado"], "linha", "pasta", True),
         ("Neblina/Compacto", "Neblina", "Compacto", 2012, "flac1644", ["Subida", "Mirante", "Descida", "Vale"], "serra", "pasta", True)]
COD = {"flac2496": ("flac", ["-ar", "96000", "-sample_fmt", "s32", "-c:a", "flac"]), "flac2444": ("flac", ["-ar", "44100", "-sample_fmt", "s32", "-c:a", "flac"]), "flac1644": ("flac", ["-ar", "44100", "-sample_fmt", "s16", "-c:a", "flac"]),
       "flac24192": ("flac", ["-ar", "192000", "-sample_fmt", "s32", "-c:a", "flac"]),
       "mp3320": ("mp3", ["-ar", "44100", "-c:a", "libmp3lame", "-b:a", "320k"]), "mp3vbr": ("mp3", ["-ar", "44100", "-c:a", "libmp3lame", "-q:a", "2"]),
       "aac": ("m4a", ["-ar", "44100", "-c:a", "aac", "-b:a", "256k"]), "alac": ("m4a", ["-ar", "44100", "-sample_fmt", "s16p", "-c:a", "alac"]), "opus": ("opus", ["-ar", "48000", "-c:a", "libopus", "-b:a", "128k"]),
       "wav": ("wav", ["-ar", "44100", "-c:a", "pcm_s16le"]), "aiff": ("aiff", ["-ar", "48000", "-c:a", "pcm_s24be"])}


def capa(nome, dst, lado=900):
    im = Image.new("RGB", (lado, lado), "#fff")
    d, e = ImageDraw.Draw(im), lado / 600

    def c(x, y, r, cor):
        d.ellipse([(x - r) * e, (y - r) * e, (x + r) * e, (y + r) * e], fill=cor)

    def p(cor, *pts):
        d.polygon([(x * e, y * e) for x, y in pts], fill=cor)

    def r(x0, y0, x1, y1, cor):
        d.rectangle([x0 * e, y0 * e, x1 * e, y1 * e], fill=cor)
    import math
    if nome == "mare":
        r(0, 0, 600, 600, "#f6c89f"); c(300, 292, 168, "#ff7a59"); c(300, 292, 112, "#ffa07a")
        for y, cor in ((330, "#e8f0e4"), (385, "#5fa8a6"), (448, "#1f7484"), (516, "#0f4c5c")):
            p(cor, *[(x, y - 22 * math.sin(x / 48)) for x in range(0, 604, 4)], (600, 600), (0, 600))
    elif nome == "quintal":
        r(0, 0, 600, 600, "#f6a6b7")
        for a in (-64, -38, -12, 14, 40, 66):
            t = math.radians(a); pts = [(0, 0), (-52, -130), (-62, -250), (0, -464), (62, -250), (52, -130)]
            p("#1f6b4a", *[(300 + x * math.cos(t) - y * math.sin(t), 560 + x * math.sin(t) + y * math.cos(t)) for x, y in pts])
        c(170, 392, 50, "#ffd23f"); c(426, 348, 58, "#ffd23f"); c(298, 474, 66, "#ffd23f")
    elif nome == "radio":
        r(0, 0, 600, 600, "#f4c20d")
        for k in range(8, 0, -1):
            c(188, 420, 12 + 58 * k, "#1d1708"); c(188, 420, 12 + 58 * k - 26, "#f4c20d")
        c(188, 420, 34, "#e4442b"); c(468, 130, 74, "#f4f1e6")
    elif nome == "olaria":
        r(0, 0, 600, 600, "#b5482a")
        for i in range(8):
            for j in range(5):
                x = j * 150 - (75 if i % 2 else 0); r(x + 6, i * 75 + 6, x + 144, i * 75 + 69, ("#c9593a", "#a33d22", "#d8704f")[(i * 3 + j) % 3])
        c(300, 300, 130, "#f3e3cf"); c(300, 300, 62, "#2b1a14")
    elif nome == "cidade":
        r(0, 0, 600, 600, "#2a1f5c")
        for i, h in enumerate((260, 380, 180, 430, 300, 220, 350)):
            r(i * 86, 600 - h, i * 86 + 72, 600, ("#5a45b8", "#7b63e0", "#4a37a0")[i % 3])
        for x, y, q in ((90, 120, 26), (250, 80, 14), (430, 110, 34), (520, 60, 12), (330, 160, 18)):
            c(x, y, q, "#c8f06a")
    elif nome == "linha":
        r(0, 0, 600, 600, "#efe9dc"); r(0, 270, 600, 330, "#d1352b"); c(300, 300, 150, "#1c1c1c"); c(300, 300, 96, "#efe9dc"); r(0, 288, 600, 312, "#d1352b")
    elif nome == "ceu":
        for i in range(600):
            t = i / 600; r(0, i, 600, i + 1, "#%02x%02x%02x" % (int(238 - 70 * t), int(140 - 60 * t), int(78 - 40 * t)))
        c(420, 170, 84, "#ffe7b8"); p("#5b2415", (0, 600), (0, 430), (180, 300), (330, 440), (450, 360), (600, 470), (600, 600))
    elif nome == "serra":
        r(0, 0, 600, 600, "#cfe3df"); p("#8db8ae", (0, 600), (0, 360), (200, 170), (420, 400), (600, 260), (600, 600)); p("#3f7a6f", (0, 600), (0, 480), (260, 330), (600, 520), (600, 600))
    im.save(dst, quality=92)


def criar(raiz, segundos=6, albuns=None, extras=True):
    raiz = Path(raiz)
    raiz.mkdir(parents=True, exist_ok=True)
    tmp = raiz.parent / "capas-de-teste"
    tmp.mkdir(exist_ok=True)
    jobs = []
    for a, (pasta, art, nome, ano, fmt, faixas, cp, onde, tags) in enumerate(albuns or ALBUNS):
        d = raiz / pasta
        d.mkdir(parents=True, exist_ok=True)
        img = tmp / (str(cp) + ".jpg")
        if onde:
            capa(cp, img)
        if onde == "pasta":
            capa(cp, d / "cover.jpg")
        conta = {}
        for i, t in enumerate(faixas, 1):
            no_disco = int(t[1]) if t[:1] == "D" and t[2:3] == ":" else 0      # "D2:Nome" = disco 2, com os numeros recomecando
            t = t[3:] if no_disco else t
            conta[no_disco] = conta.get(no_disco, 0) + 1
            f = fmt if fmt != "misto" else ("flac1644" if i < 3 else "mp3320")
            ext, args = COD[f]
            sub = d / ("CD%d" % (1 if i == 1 else 2)) if nome == "Serra Dupla" else d
            sub.mkdir(exist_ok=True)
            arq = sub / (("%d-%02d - %s.%s" % (no_disco, conta[no_disco], t, ext)) if no_disco else ("%02d - %s.%s" % (i, t, ext)) if tags else "%s - %s - %02d %s.%s" % (art, nome, i, t, ext))
            dur = segundos * (1 + 0.13 * ((i * 7 + a) % 5))
            cmd = ["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=%d:sample_rate=48000:duration=%.2f,volume=0.5" % (180 + 40 * i + 25 * a, dur)]
            if onde == "dentro":
                cmd += ["-i", str(img), "-map", "0:a", "-map", "1:v", "-c:v", "copy", "-disposition:v", "attached_pic"]
            cmd += args + ["-ac", "2"]
            if tags:
                disco = i if nome == "Serra Dupla" else no_disco or 1
                for k, v in (("title", t), ("artist", art), ("album_artist", art), ("album", nome), ("date", ano), ("track", 1 if nome == "Serra Dupla" else conta[no_disco] if no_disco else "%d/%d" % (i, len(faixas))), ("disc", disco), ("genre", "Teste")):
                    cmd += ["-metadata", "%s=%s" % (k, v)]
            else:
                cmd += ["-map_metadata", "-1"]
            jobs.append(cmd + [str(arq)])
    with ThreadPoolExecutor(3) as ex:
        for r in ex.map(lambda c: subprocess.run(c, capture_output=True, text=True), jobs):
            if r.returncode:
                raise SystemExit(r.stderr)
    if extras:
        (raiz / "Os Insones/Rádio Madrugada/encarte.txt").write_text("nada")
        (raiz / "quebrada.mp3").write_bytes(b"isto nao e musica" * 50)
        (raiz / ".oculta").mkdir(exist_ok=True)
        (raiz / ".oculta" / "x.mp3").write_bytes(b"")
    return raiz


if __name__ == "__main__":
    import sys
    criar(sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else 6)
