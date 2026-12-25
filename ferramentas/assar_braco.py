"""Desenha o braco 3D (js/braco.js) em imagens prontas para a TV: servidor/static/tv/braco-TIPO-VISAO.webp e braco.json.
A caixa de TV do Igor (Mi Box S, Mali-450) nao roda o WebGL do braco. So precisa rodar de novo se o modelo do braco mudar.
Uso: python ferramentas/assar_braco.py     (precisa de Chrome, playwright e Pillow)

Cada conjunto (curvo ou reto, 45 graus ou de cima) tem o braco em varios angulos, a sombra dele (pequena, com ele encostado e erguido)
e a base parada. O tampo colorido embaixo da base e pintado pela TV, na cor do album."""
import base64
import io
import json
import math
import re
import shutil
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parent.parent / "servidor/static"
P, C, L, FORA, DENTRO, DESCANSO = (88.4, 18), (44, 53), 56, 34.2, 15.8, -1.5
D = math.hypot(P[0] - C[0], P[1] - C[1])
A0 = math.degrees(math.atan2(P[0] - C[0], C[1] - P[1]))
angulo = lambda f: A0 - math.degrees(math.acos((D * D + L * L - (FORA - (FORA - DENTRO) * f) ** 2) / (2 * D * L)))  # noqa: E731
a0, a1 = angulo(0), angulo(1)
n = math.ceil((a1 - a0) / 1.0)
ANGULOS = [DESCANSO + (a0 - DESCANSO) * k / 4 for k in range(4)] + [a0 + (a1 - a0) * k / n for k in range(n + 1)]
PX, W, H, FS = 10, 1160, 1160, 2           # pixels por u (TV 1080p usa perto de 9,7), tamanho do quadro, e quantas vezes maior desenha antes de reduzir
SOMBRA = 4                                 # a sombra e macia: guardada 4 vezes menor
VISOES = {"deitada": 50, "topo": 0}

JS = """async ({tipo, T, PX, W, H, FS, angulos}) => {
  let s = await (await fetch('/js/braco.js')).text();
  // a peca da cor do album fica de fora da base: a TV pinta
  s = s.replace("if(modo>1.5){ vec3 q=", "if(modo<.5&&vm>1.5&&vm<2.5) discard; if(modo>1.5){ vec3 q=");
  // desenha so uma parte por vez
  s = s.replace("this.ultimo = k;     // parado", "this.ultimo = '';     // parado").replace("g.uniform1f(u.modo, 0); g.uniform1f(u.forca, 1); peca('base', Mf); peca('braco', Mb);", "g.uniform1f(u.modo, 0); g.uniform1f(u.forca, 1); if (this.so === 'base') peca('base', Mf); if (this.so === 'braco') peca('braco', Mb);")
       .replace("for (const [z, no] of", "if (this.so === 'sombra' || this.so === 'sombraBase') for (const [z, no] of").replace("peca('baseLeve', Mf); peca('bracoLeve', Mb);", "peca(this.so === 'sombraBase' ? 'baseLeve' : 'bracoLeve', this.so === 'sombraBase' ? Mf : Mb);")
       .replace("if (e.disco && !this.leve) {", "if (e.disco && this.so === 'braco') {");
  if (!s.includes("this.so === 'base'") || !s.includes("vm<2.5) discard") || !s.includes("'sombraBase'")) throw new Error('braco.js mudou: ajuste este script');
  const { Braco } = await import(URL.createObjectURL(new Blob([s], { type: 'text/javascript' })));
  const cv = document.createElement('canvas'), b = Braco.cria(cv, tipo); if (!b) throw new Error('sem WebGL'); b.leve = false; b.cores('#7d7f86', '#4a4b52', '#f1ece0');
  const k = PX, esc = 1; b.tamanho(W * FS, H * FS, 1);
  const GRAU = Math.PI / 180, lim = (v) => Math.min(1, Math.max(0, v)), saida = [];
  const foto = async (so, a, h) => {
    b.so = so; const noDisco = lim((a - 8) / 6), inc = -1.5 + (-1.96 + 1.5) * noDisco + h * 4.2;
    b.desenha({ T, s: PX * FS, oy: 0, d: 330 * PX * FS * U, a, inc, disco: true, C: [44, 53], RD: 36.4, RP: 38, Zd: 4.25, Zp: 3.6, r0: -1.5 * GRAU });
    return cv.toDataURL('image/png').split(',')[1];
  };
  const U = T ? 1 / 1.0 : 1;       // a perspectiva da vitrola e 330 u da tela; a escala da cena deitada muda um pouco por tamanho (ver nota no vitrola da TV)
  saida.push(['base', 0, 0, await foto('base', 0, 0)], ['sombraBase', 0, 0, await foto('sombraBase', 0, 0)]);
  for (const a of angulos) { saida.push(['braco', a, 0, await foto('braco', a, 0)], ['sombra', a, 0, await foto('sombra', a, 0)], ['sombra', a, 1, await foto('sombra', a, 1)]); }
  return saida;
}"""


def empacota(ims):
    """Prateleiras simples, da mais alta para a mais baixa. Largura maxima de 2048 (placa de video de TV)."""
    x = y = alto = 0
    lugar = {}
    for i in sorted(range(len(ims)), key=lambda i: -ims[i].height):
        im = ims[i]
        if x + im.width + 2 > 2048:
            x, y, alto = 0, y + alto + 2, 0
        lugar[i] = (x, y)
        x += im.width + 2
        alto = max(alto, im.height)
    return lugar, (2048, y + alto)


def main():
    srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(RAIZ)))
    srv.RequestHandlerClass.log_message = lambda *a: None
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    info = {"px": PX, "sombra": SOMBRA, "angulos": [round(a, 4) for a in ANGULOS], "conjuntos": {}}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"), args=["--enable-unsafe-swiftshader"])
        pg = b.new_page()
        pg.goto("http://127.0.0.1:%d/icones/icone.svg" % srv.server_port)
        pg.goto("http://127.0.0.1:%d/manifest.webmanifest" % srv.server_port)
        for tipo in ("curvo", "reto"):
            for visao, T in VISOES.items():
                r = pg.evaluate(JS, {"tipo": tipo, "T": T, "PX": PX, "W": W, "H": H, "FS": FS, "angulos": ANGULOS})
                ims, meta = [], []
                for so, a, h, b64 in r:
                    im = Image.open(io.BytesIO(base64.b64decode(b64))).convert("RGBA")
                    # reduz com alfa pre-multiplicado, senao a borda fica escura
                    q = SOMBRA if so.startswith("sombra") else 1
                    pm = im.convert("RGBa").resize((W // q, H // q), Image.LANCZOS if q == 1 else Image.BOX).convert("RGBA")
                    cx = pm.getchannel("A").point(lambda v: 255 if v > 3 else 0).getbbox() or (0, 0, 1, 1)
                    ims.append(pm.crop(cx))
                    meta.append([so, a, h, cx[0] * q - W / 2, cx[1] * q - H / 2])
                lugar, tam = empacota(ims)
                folha = Image.new("RGBA", tam)
                quadros = {"braco": [], "sombra0": [], "sombra1": []}
                for i, (so, a, h, x, y) in enumerate(meta):
                    folha.paste(ims[i], lugar[i])
                    v = [*lugar[i], *ims[i].size, round(x), round(y)]             # onde esta na folha, tamanho, e onde fica a partir do centro da cena
                    if so == "base" or so == "sombraBase":
                        quadros[so] = v
                    else:
                        quadros["braco" if so == "braco" else "sombra%d" % h].append(v)
                nome = "braco-%s-%s" % (tipo, visao)
                folha.save(RAIZ / "tv" / (nome + ".webp"), quality=86, method=6, alpha_quality=92)
                info["conjuntos"][nome] = quadros
                print(nome, tam, len(ims), "quadros", (RAIZ / "tv" / (nome + ".webp")).stat().st_size // 1024, "KB")
        b.close()
    (RAIZ / "tv/braco.json").write_text(json.dumps(info, separators=(",", ":")))
    srv.shutdown()


if __name__ == "__main__":
    print(len(ANGULOS), "angulos de", round(ANGULOS[0], 2), "a", round(ANGULOS[-1], 2), "| primeiro sulco", round(a0, 2))
    main()
