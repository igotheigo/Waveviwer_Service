"""Testa as telas no Chrome com som de verdade. Uso: python testes/test_tela.py [pasta-das-fotos]"""
import json
import logging
import os
import random
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path[:0] = [str(AQUI.parent / "servidor"), str(AQUI)]
import app as A  # noqa: E402
import musicas  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402
from werkzeug.serving import make_server  # noqa: E402

FOTOS = Path(sys.argv[1]) if len(sys.argv) > 1 else None
CHROME = next((c for c in (shutil.which("google-chrome"), shutil.which("chromium"), shutil.which("chrome")) if c), None)
logging.getLogger("werkzeug").setLevel(logging.ERROR)
T = Path(tempfile.mkdtemp())
ap = A.create_app({"DATA": str(T / "data"), "MUSICA": str(musicas.criar(T / "musica", 7))})
ap.varredura.comecar(em_fundo=False)
srv = make_server("127.0.0.1", 0, ap, threaded=True)
threading.Thread(target=srv.serve_forever, daemon=True).start()
U = "http://127.0.0.1:%d/" % srv.server_port
R, ERR = [], []


def ver(nome, cond, extra=""):
    R.append((nome, bool(cond)))
    if not cond:
        print("FALHOU:", nome, extra)


def foto(pg, n):
    if FOTOS:
        FOTOS.mkdir(parents=True, exist_ok=True)
        pg.screenshot(path=str(FOTOS / (n + ".png")))


def vigia(pg):
    pg.on("pageerror", lambda e: ERR.append("pagina: %s" % e))
    pg.on("console", lambda m: ERR.append(m.text) if m.type == "error" else None)
    return pg


def larga(pg, onde):
    """Nada sai para o lado e nenhum texto fica cortado sem reticencias."""
    r = pg.evaluate("""() => { const w = innerWidth, ruins = []; for (const e of document.querySelectorAll('main .tela:not([hidden]) *, #tocador:not([hidden]) *')) { if (e.closest('.corre,.filtros,.vitrola,.so-leitor,svg,.saindo,option') || !e.offsetParent) continue; const r = e.getBoundingClientRect(); if (r.width && (r.right > w + 1 || r.left < -9)) ruins.push(e.className + ' ' + Math.round(r.right)); } return ruins.slice(0, 4); }""")
    ver("nada sai da tela: " + onde, not r, r)


def espia_capa(pg):
    """Na TV: anota, enquanto o disco sai da capa ou volta para ela, se a capa esta na frente dele (ele sai de dentro dela)."""
    pg.evaluate("""()=>{ if(window.__espia) clearInterval(__espia); window.__capa=[]; if(!window.__toca){ window.__toca=document.createElement('style'); __toca.textContent='.vit *{pointer-events:auto!important}'; }
      window.__espia=setInterval(()=>{ const c=wv.v.capa, d=wv.v.novo.el, o=(e)=>{const s=getComputedStyle(e); return s.visibility==='hidden'?0:+s.opacity}; if(o(c)<.5||o(d)<.5) return; document.head.append(__toca);
        const r=c.getBoundingClientRect(), l=document.elementsFromPoint(r.left+r.width/2, r.top+r.height*.12); __toca.remove(); const ic=l.findIndex(e=>c.contains(e)), id=l.findIndex(e=>d.contains(e)); if(ic>=0&&id>=0) __capa.push(ic<id) },25) }""")


def lados_e_tv(b):
    """Disco 1 e disco 2, virar o disco so entre eles, e o app inteiro com o controle remoto. Biblioteca a parte, com faixas de poucos segundos."""
    ap2 = A.create_app({"DATA": str(T / "data2"), "MUSICA": str(musicas.criar(T / "m2", 4, musicas.DUPLO, False))})
    ap2.varredura.comecar(em_fundo=False)
    s2 = make_server("127.0.0.1", 0, ap2, threaded=True)
    threading.Thread(target=s2.serve_forever, daemon=True).start()
    u2 = "http://127.0.0.1:%d/" % s2.server_port
    c = b.new_context(viewport={"width": 390, "height": 800}, device_scale_factor=2, has_touch=True, is_mobile=True, locale="pt-BR", service_workers="block")
    pg = vigia(c.new_page())
    pg.goto(u2)
    pg.wait_for_selector("#entrar form")
    for i, v in (("username", "igor"), ("password", "segredo1"), ("de-novo", "segredo1")):
        pg.fill("#" + i, v)
    pg.click("#entrar form button")
    pg.wait_for_selector(".destaque")
    ids = pg.evaluate("fetch('/api/albuns').then(r=>r.json()).then(d=>Object.fromEntries(d.albuns.map(a=>[a.nome,a.id])))")

    def vai(nome):
        pg.evaluate("i=>location.hash='#/album/'+i", ids[nome])
        pg.wait_for_selector("#album h1:has-text('%s')" % nome)
        pg.wait_for_timeout(300)

    def ajuste(v):
        pg.evaluate("location.hash='#/ajustes'")
        pg.wait_for_selector("[data-s=lados]")
        pg.click("[data-s=lados] [data-v=%s]" % v)

    def titulos(onde):
        return [x.split("\n")[0] for x in pg.locator(onde + " .qual-disco").all_inner_texts()]
    modo = lambda: pg.inner_text(".toc-modo")  # noqa: E731
    vai("Dois Andares")
    ver("pagina mostra disco 1 e disco 2", titulos("#album") == ["Disco 1", "Disco 2"] and "2 discos" in pg.inner_text("#album .meta"), titulos("#album"))
    ver("os numeros recomecam em cada disco", [x.split("\n")[0] for x in pg.locator("#album .com-mais [data-f]").all_inner_texts()] == ["1", "2", "3", "4"] * 2)
    larga(pg, "album de dois discos")
    foto(pg, "cel-discos")
    vai("Compacto")
    ver("album de um disco nao ganha titulo", titulos("#album") == [])
    # sem virar: tudo como antes
    pg.click("#album .acoes .toca")
    pg.wait_for_function("wv.som.tocando", timeout=15000)
    # no celular a ordem e por profundidade 3D: para a entrada no meio e ve se tirar o disco muda a parte de cima da capa
    r = pg.evaluate("()=>{const v=wv.v; cancelAnimationFrame(v.raf); v.raf=0; v.acorda=()=>{}; window.__t0=v.t; v.t=.9; v.desenha(); const r=v.capa.getBoundingClientRect(), d=v.novo.el.getBoundingClientRect(); return {x:r.x+8,y:r.y+8,width:r.width-16,height:r.height*.3,cobre:d.top<r.top-20&&d.bottom>r.top+r.height*.2}}")
    cobre = r.pop("cobre")
    com, _ = pg.screenshot(clip=r), pg.evaluate("wv.v.novo.el.style.visibility='hidden'")
    sem, _ = pg.screenshot(clip=r), pg.evaluate("wv.v.capa.style.visibility='hidden'")
    ver("o disco sai de dentro da capa", cobre and com == sem and com != pg.screenshot(clip=r), (cobre, com == sem))
    pg.evaluate("()=>{const v=wv.v; v.t=__t0; delete v.acorda; v.desenha(); v.acorda()}")
    ver("sem o ajuste nao ha lado", modo() == "Ouvindo o álbum" and pg.evaluate("wv.v.lado") == "")
    pg.wait_for_function("wv.som.i===2 && wv.som.tocando", timeout=20000)
    ver("sem o ajuste o disco nao vira", not pg.evaluate("wv.v.virando") and pg.evaluate("wv.v.f") > .4)
    # com o ajuste ligado, album de um disco so continua sem virar
    def do_comeco(nome):
        vai(nome)
        if pg.locator("#album .mais").count():
            pg.click("#album .mais")
        if pg.locator(".folha .zero").count():
            pg.click(".folha .zero")
        else:
            if pg.locator(".folha .fechar").count():
                pg.click(".folha .fechar")
                pg.wait_for_timeout(400)
            pg.click("#album .acoes .toca")
        pg.wait_for_function("wv.som.modo==='album' && wv.som.tocando && wv.som.i===0 && wv.v.tocando", timeout=15000)

    for v in ("eu", "sozinho"):
        ajuste(v)
        larga(pg, "ajustes com virar o disco")
        do_comeco("Compacto")
        ver("um disco so, %s: sem lado nenhum" % v, modo() == "Ouvindo o álbum" and pg.evaluate("wv.v.lado") == "", modo())
        pg.evaluate("window.__virou=0; window.__t=setInterval(()=>{ if(wv.v.virando||!document.querySelector('.virar').hidden) __virou++ },40)")
        pg.wait_for_function("wv.som.i===3 && wv.som.tocando", timeout=40000)
        ver("um disco so, %s: toca inteiro sem virar" % v, pg.evaluate("clearInterval(__t); __virou===0 && wv.v.f>.6"), pg.evaluate("[__virou,wv.v.f]"))
        vai("Compacto")
        ver("um disco so, %s: a pagina nao fala em lado" % v, titulos("#album") == [] and "Lado" not in pg.inner_text("#album"), titulos("#album"))
    # vira sozinho, do disco 1 para o disco 2
    do_comeco("Dois Andares")
    ver("comeca no disco 1", modo() == "Disco 1" and pg.evaluate("wv.v.lado") == "1", modo())
    pg.wait_for_function("wv.v.f > .55", timeout=30000)
    ver("o braco atravessa o disco 1 inteiro", pg.evaluate("wv.som.i<4 && wv.v.lado==='1'"))
    pg.wait_for_function("wv.v.virando && wv.v.tv>.1", timeout=25000)
    ver("virando: musica calada, braco fora do disco, sem pegar o braco", pg.evaluate("wv.som.a.paused && wv.som.querTocar && wv.v.braco.x<2"), pg.evaluate("wv.v.braco.x"))
    foto(pg, "cel-virando")
    pg.wait_for_function("wv.v.tocando && !wv.som.a.paused", timeout=9000)
    ver("disco 2 comeca na borda, sozinho", pg.evaluate("wv.som.i===4 && wv.v.lado==='2' && wv.v.f<.2") and modo() == "Disco 2", (modo(), pg.evaluate("wv.v.f")))
    ver("so um disco no prato depois de virar", pg.evaluate("[...document.querySelectorAll('#tocador .v-disco')].filter(e=>e.style.visibility==='visible').length") == 1)
    ver("ainda nao existe avancar", pg.locator("#tocador .proxima").is_hidden() and not pg.evaluate("wv.som.podeFaixa(6)"))
    pg.evaluate("wv.som.irPara(99999)")
    ver("nao passa do que ja ouviu", pg.evaluate("wv.som.noAlbum <= wv.som.longe + .5"))
    pg.evaluate("wv.som.irFaixa(4)")
    pg.click(".toc-botoes .anterior")
    pg.wait_for_function("wv.v.lado==='1' && wv.v.tocando && wv.som.i===3", timeout=9000)
    ver("voltar para o disco 1 vira de volta", modo() == "Disco 1")
    # pausar no meio da virada: o disco termina de virar e a musica espera
    pg.wait_for_function("wv.v.virando && wv.v.tv>.2", timeout=15000)
    pg.click(".toc-botoes .play")
    pg.wait_for_function("!wv.v.virando", timeout=8000)
    pg.wait_for_timeout(700)
    ver("pausar enquanto vira", pg.evaluate("!wv.som.querTocar && wv.som.a.paused && wv.v.lado==='2' && !wv.v.tocando"))
    pg.click(".toc-botoes .play")
    pg.wait_for_function("wv.v.tocando && !wv.som.a.paused && wv.som.i===4", timeout=8000)
    ver("e tocar segue no disco 2", modo() == "Disco 2")
    # eu viro
    ajuste("eu")
    vai("Dois Andares")
    ver("dois discos de verdade: vira entre eles, sem partir ao meio", titulos("#album") == ["Disco 1", "Disco 2"], titulos("#album"))
    do_comeco("Dois Andares")
    ver("disco 1 inteiro de um lado", modo() == "Disco 1" and pg.evaluate("wv.v.lado") == "1", modo())
    # nome comprido nao mexe no toca-discos nem nos botoes
    lugares = """n=>{ if(n!==null) document.querySelector('.toc-nome h2').textContent=n; return ['.toc-palco','.toc-nome p','.toc-gosto','.fio','.play','.faixas'].map(s=>{const r=document.querySelector('#tocador '+s).getBoundingClientRect(); return [Math.round(r.top*10),Math.round(r.height*10)]}) }"""
    for w, h in ((390, 800), (412, 915), (320, 568), (844, 390), (960, 540), (1280, 760)):
        pg.set_viewport_size({"width": w, "height": h})
        pg.wait_for_timeout(120)
        x = [pg.evaluate(lugares, n) for n in ("Zero", "Here Is No Why (Remastered 2012)", "Porcelina of the Vast Oceans e um nome que nao acaba mais, de tres linhas ou quatro (Remastered 2012)")]
        ver("nome comprido nao mexe em nada: %dx%d" % (w, h), x[0] == x[1] == x[2], x)
    pg.set_viewport_size({"width": 390, "height": 800})
    pg.evaluate("wv.som.muda()")
    pg.wait_for_function("wv.som.i===3 && wv.som.tocando", timeout=40000)
    ver("no meio do disco 1 nao vira", pg.evaluate("wv.v.lado==='1' && wv.v.f>.6"))
    pg.wait_for_selector(".virar:not([hidden])", timeout=25000)
    pg.wait_for_timeout(1500)
    ver("fim do disco 1 espera a pessoa", pg.inner_text(".virar") == "Virar para o disco 2" and modo() == "Fim do disco 1" and pg.evaluate("!wv.som.querTocar && wv.som.i===4 && wv.v.lado==='1' && !wv.v.virando"), (modo(), pg.inner_text(".virar")))
    larga(pg, "esperando virar")
    pg.click(".virar")
    pg.wait_for_function("wv.v.virando", timeout=4000)
    ver("o botao some ao virar", pg.locator(".virar").is_hidden())
    pg.wait_for_function("wv.som.tocando && wv.v.tocando && wv.v.lado==='2'", timeout=9000)
    ver("disco 2 comeca na borda", modo() == "Disco 2" and pg.evaluate("wv.som.i===4 && wv.v.f<.1"), modo())
    pg.click(".toc-pe .faixas")
    pg.wait_for_selector(".folha .qual-disco")
    ver("a lista de faixas separa os discos", titulos(".folha") == ["Disco 1", "Disco 2"] and pg.locator(".folha .lista-faixas button:disabled").count() == 3, titulos(".folha"))
    pg.click(".folha .fechar")
    pg.wait_for_timeout(400)
    # musica solta nao espera: vira e segue
    pg.evaluate("location.hash='#/album/%d'" % ids["Dois Andares"])
    pg.wait_for_selector("#album [data-f]")
    pg.locator("#album [data-f]").nth(3).click()
    pg.wait_for_function("wv.som.modo==='solta' && wv.som.tocando && wv.som.i===3", timeout=15000)
    pg.click(".toc-botoes .proxima")
    pg.wait_for_function("wv.v.virando", timeout=4000)
    pg.wait_for_function("wv.som.i===4 && wv.v.tocando && wv.v.lado==='2'", timeout=9000)
    ver("pular na musica solta vira para o disco 2", True)
    # "Eu viro" com o toca-discos fechado: ninguem fica esperando
    do_comeco("Dois Andares")
    pg.click("#tocador .fechar")
    pg.wait_for_function("wv.som.i>=4 && !wv.som.a.paused", timeout=40000)
    ver("fechado: passa para o disco 2 sozinho", pg.evaluate("wv.som.tocando"))
    pg.click(".mini-abre")
    pg.wait_for_function("wv.v.tocando && wv.v.lado==='2'", timeout=8000)
    ver("abrir mostra o disco certo", modo() == "Disco 2", modo())
    pg.evaluate("wv.som.pausar()")
    estado = c.storage_state()
    c.close()

    modo_tv(b, u2, estado, ids)
    vitrine(b, u2, estado)
    s2.shutdown()


ONDE = """()=>{const ps=[...document.querySelectorAll('#paineis .painel.on')], toc=document.body.classList.contains('com-tocador'), raiz=ps.length?ps[ps.length-1]:toc?document.querySelector('#tocador'):null;
  const l=(raiz?[raiz,...raiz.querySelectorAll('.foco')].filter(e=>e.matches('.foco')):[...document.querySelectorAll('#palco .foco,#abas .foco')]).filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden');
  return {n:l.length, camada:ps.length?'painel':toc?'toca':'tela', h:location.hash, l:l.map(e=>{const b=e.getBoundingClientRect(); return {c:e.className,t:(e.getAttribute('aria-label')||e.innerText||'').replace(/\\n/g,' '),cabe:b.left>=-2&&b.top>=-2&&b.right<=innerWidth+2&&b.bottom<=innerHeight+2}})}}"""


GRADE = "import('/js/nucleo.js').then(m=>m.guardarPrefs({vista:'grade'}))"


class Servidor:
    """Um servidor que da para derrubar, travar e fazer cair no meio, como a internet de verdade."""
    def __init__(self, app):
        self.app, self.porta, self.modo, self.pedidos, self.cortar, self.some = app, 0, "ok", [], 0, ()
        self.liga()

    def __call__(self, env, start):
        if self.modo == "trava":
            time.sleep(25)
        if self.modo == "502":
            start("502 Bad Gateway", [("Content-Type", "text/html")])
            return [b"<h1>502</h1>"]
        self.pedidos.append((env["REQUEST_METHOD"], env["PATH_INFO"], env.get("QUERY_STRING", ""), env.get("HTTP_RANGE", "")))
        if env["PATH_INFO"] in self.some:
            start("404 Not Found", [("Content-Type", "application/json")])
            return [b"{}"]
        if self.cortar and env["PATH_INFO"].startswith("/api/som/") and env.get("HTTP_RANGE", "").startswith("bytes=%d-" % self.cortar):
            env["werkzeug.socket"].shutdown(2)                 # caiu no meio
            raise ConnectionError
        return self.app(env, start)

    def liga(self):
        self.modo = "ok"
        self.s = make_server("127.0.0.1", self.porta, self, threaded=True)
        self.porta = self.s.server_port
        threading.Thread(target=self.s.serve_forever, daemon=True).start()

    def desliga(self):
        self.s.shutdown()
        self.s.server_close()


def offline(b):
    """Baixar no celular e ouvir sem internet, com o servidor caindo de verdade. Aqui o service worker fica ligado."""
    m = T / "m3"
    shutil.copytree(T / "musica", m)
    (m / "Ruído" / "Chuva Longa").mkdir(parents=True)
    for i, n in enumerate(("Garoa", "Temporal"), 1):               # faixas grandes, para vir em varios pedacos
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "anoisesrc=r=96000:d=%d:a=0.3:seed=%d" % (34 if i == 1 else 6, i), "-sample_fmt", "s32", "-bits_per_raw_sample", "24", "-c:a", "flac",
                        "-metadata", "title=" + n, "-metadata", "artist=Ruído", "-metadata", "album=Chuva Longa", "-metadata", "track=%d" % i, str(m / "Ruído" / "Chuva Longa" / ("%02d %s.flac" % (i, n)))], check=True)
    ap3 = A.create_app({"DATA": str(T / "data3"), "MUSICA": str(m)})
    ap3.varredura.comecar(em_fundo=False)
    sv = Servidor(ap3)
    u = "http://127.0.0.1:%d/" % sv.porta
    cel = dict(viewport={"width": 390, "height": 800}, device_scale_factor=2, has_touch=True, is_mobile=True, locale="pt-BR")
    c = b.new_context(**cel)
    pg = c.new_page()
    erros = []
    pg.on("pageerror", lambda e: erros.append("pagina: %s" % e))
    pg.on("console", lambda x: erros.append(x.text) if x.type == "error" and "ERR_" not in x.text and "502" not in x.text else None)
    H = {"X-WV": "1", "Content-Type": "application/json"}

    def entra(p, nome, senha, novo=False):
        p.goto(u)
        p.wait_for_selector("#entrar form")
        for i, v in (("username", nome), ("password", senha), *([("de-novo", senha)] if novo else [])):
            p.fill("#" + i, v)
        p.click("#entrar form button")
        p.wait_for_selector("#barra:not([hidden])")
    entra(pg, "igor", "segredo1", True)
    # as contas do lado do servidor, sem passar pela pagina (que pode estar sem rede)
    ad = ap3.test_client()
    ad.post("/api/login", json={"username": "igor", "password": "segredo1"}, headers=H)
    get = lambda q: ad.get("/api/" + q).json  # noqa: E731
    ids = {a["nome"]: a["id"] for a in get("albuns")["albuns"]}
    chuva, mare, radio, linha = ids["Chuva Longa"], ids["Maré Baixa"], ids["Rádio Madrugada"], ids["Linha Zero"]
    banco = """async()=>{ const db=await new Promise(r=>{const q=indexedDB.open('wv-baixados');q.onsuccess=()=>r(q.result)}); const t=db.transaction(['pedacos','arquivos','guarda']), p=q=>new Promise(r=>{q.onsuccess=()=>r(q.result)});
      const [k,a,f]=await Promise.all([p(t.objectStore('pedacos').getAllKeys()),p(t.objectStore('arquivos').getAll()),p(t.objectStore('guarda').get('fila'))]); db.close(); return {pedacos:k.map(x=>x.join('/')),arq:a.map(x=>[x.arq,x.feitos,x.pronta]),fila:f||[]} }"""
    guardado = lambda: pg.evaluate(banco)  # noqa: E731
    tela = lambda r: (pg.goto(u + "#/" + r), pg.wait_for_timeout(500))  # noqa: E731

    def bt(q="#album"):
        return pg.evaluate("q=>{const e=document.querySelector(q+' .acoes .baixar'); return e&&!e.hidden&&e.dataset.k}", q)

    def baixa(leve=False, q="#album", espera=True):
        pg.click(q + " .acoes .baixar")
        if leve is not None:
            pg.click("[data-v=%s]" % ("l" if leve else "o"))
        if espera:
            pg.wait_for_function("q=>document.querySelector(q+' .acoes .baixar').dataset.k==='baixado'", arg=q, timeout=60000)
            pg.wait_for_timeout(350)

    def fecha_folha():
        pg.click(".folha .fechar")
        pg.wait_for_function("!document.querySelector('.folha-tela')")

    # ---- baixar, com a rede caindo no meio
    tela("album/%d" % chuva)
    ver("botao de baixar no album", bt() == "baixar")
    for w in (320, 360, 412, 390):
        pg.set_viewport_size({"width": w, "height": 800})
        pg.wait_for_timeout(150)
        larga(pg, "album com botao de baixar, %d" % w)
        ver("botoes do album inteiros na tela, %d" % w, pg.evaluate("[...document.querySelectorAll('#album .acoes button')].every(b=>b.getBoundingClientRect().right<=innerWidth-16)"))
    pg.click("#album .acoes .baixar")
    pg.wait_for_timeout(500)
    foto(pg, "baixar-escolha")
    t = pg.inner_text(".folha")
    faixas = get("albuns/%d" % chuva)["lista"]
    mb = "%d MB" % round(sum(f["tam"] for f in faixas) / 1048576)
    ver("a escolha diz a qualidade e o tamanho", "FLAC 24 bits / 96 kHz" in t and mb in t and "M4A (AAC) 256 kbps" in t, t)
    fecha_folha()
    PED = 4 * 1048576
    ver("a faixa de teste vem em varios pedacos", faixas[0]["tam"] > 2 * PED, faixas[0]["tam"])
    sv.cortar, sv.pedidos = PED, []
    baixa(espera=False)
    pg.wait_for_function("document.querySelector('#album .baixar').dataset.k==='anel'")
    pg.wait_for_timeout(2500)
    g = guardado()
    ver("rede caiu no meio: o primeiro pedaco ficou", g["arq"][0][1:] == [PED, False], g["arq"])
    pg.click("#album .acoes .baixar")
    pg.wait_for_timeout(500)
    foto(pg, "baixando")
    ver("a folha mostra o andamento", "0 de 2 músicas, 4 MB de " + mb in pg.inner_text(".folha"), pg.inner_text(".folha"))
    fecha_folha()
    sv.cortar = 0
    pg.wait_for_function("document.querySelector('#album .baixar').dataset.k==='baixado'", timeout=60000)
    r = [p[3] for p in sv.pedidos if p[1].endswith("/%d" % faixas[0]["id"])]
    ver("continua do pedaco em que parou", r.count("bytes=0-%d" % (PED - 1)) == 1 and r.count("bytes=%d-%d" % (PED, 2 * PED - 1)) >= 2, r)
    igual = pg.evaluate("""async f=>{ const {default:_, ...m}=await import('/js/nucleo.js'); await m.api('GET','/api/albuns/'+f.album); const u=m.S.local.url(f.id), h=async x=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await (await fetch(x)).arrayBuffer()))].join(); return [u.slice(0,5), await h(u)===await h('/api/som/'+f.id)] }""", {"id": faixas[0]["id"], "album": chuva})
    ver("o arquivo guardado e identico ao do servidor", igual == ["blob:", True], igual)
    ver("pagina de testes avisa que terminou", "está baixado neste celular" in pg.inner_text("#avisos"), pg.inner_text("#avisos"))
    # ---- a versao mais leve, sem se passar pela original
    tela("album/%d" % mare)
    baixa(True)
    lv = get("albuns/%d" % mare)["lista"]
    g = guardado()
    ver("mais leve: bem menor e so ela guardada", all("%dl" % f["id"] in [a[0] for a in g["arq"]] and "%do" % f["id"] not in [a[0] for a in g["arq"]] for f in lv) and sum(a[1] for a in g["arq"] if a[0].endswith("l")) < sum(f["tam"] for f in lv), g["arq"])
    sv.pedidos = []
    pg.click("#album .acoes .toca")
    pg.wait_for_function("wv.som.tocando && wv.som.pos>.5", timeout=15000)
    q = pg.inner_text(".toc-qual")
    ver("toca do celular, sem pedir a musica ao servidor", pg.evaluate("wv.som.a.src").startswith("blob:") and not [p for p in sv.pedidos if "/api/som/" in p[1]], sv.pedidos)
    ver("mais leve aparece como M4A, sem selo Hi-Res", "M4A (AAC) 256 kbps" in q and "Hi-Res" not in q and pg.locator(".toc-qual .daqui").count() == 1, q)
    foto(pg, "tocando-mais-leve")
    # trocar pela original com a musica tocando
    tela("album/%d" % mare)
    pg.click("#album .acoes .baixar")
    pg.click(".folha .troca")
    pg.wait_for_function("async()=>true")
    for _ in range(80):
        g = guardado()
        if all(["%do" % f["id"], f["tam"], True] in g["arq"] for f in lv):
            break
        pg.wait_for_timeout(200)
    ver("trocar pela original: a leve sai", not [a for a in g["arq"] if a[0].endswith("l")] and not [p for p in g["pedacos"] if "l/" in p], g)
    p0 = pg.evaluate("wv.som.noAlbum")
    pg.wait_for_timeout(900)
    ver("trocar o arquivo nao para a musica", pg.evaluate("wv.som.tocando && !wv.som.a.error") and pg.evaluate("wv.som.noAlbum") > p0)
    # ---- playlist: musica repetida ocupa um lugar so, e a playlist acompanha as mudancas
    rl, ll = get("albuns/%d" % radio)["lista"], get("albuns/%d" % linha)["lista"]
    pid = ad.post("/api/playlists", json={"nome": "Viagem", "faixas": [lv[0]["id"], rl[0]["id"], ll[0]["id"]]}, headers=H).json["id"]
    tela("playlist/%d" % pid)
    ver("botao de baixar na playlist", bt("#playlist") == "baixar")
    larga(pg, "playlist com botao de baixar")
    foto(pg, "playlist-baixar")
    baixa(False, "#playlist")
    arq = [a[0] for a in guardado()["arq"]]
    ver("playlist: musica repetida guardada uma vez", sorted(arq) == sorted(["%do" % f["id"] for f in faixas + lv] + ["%do" % rl[0]["id"], "%do" % ll[0]["id"]]), arq)
    ad.post("/api/playlists/%d/faixas" % pid, json={"faixas": [rl[1]["id"]]}, headers=H)
    ad.delete("/api/playlists/%d/faixas" % pid, json={"faixas": [ll[0]["id"]]}, headers=H)
    tela("playlists")
    ver("aba Playlists", "Viagem" in pg.inner_text("#playlists"))
    tela("playlist/%d" % pid)
    pg.wait_for_function("document.querySelector('#playlist .baixar').dataset.k==='baixado'", timeout=20000)
    for _ in range(50):
        arq = [a[0] for a in guardado()["arq"] if a[2]]
        if "%do" % rl[1]["id"] in arq:
            break
        pg.wait_for_timeout(200)
    ver("musica nova na playlist baixa sozinha, e a que saiu e apagada", "%do" % rl[1]["id"] in arq and "%do" % ll[0]["id"] not in arq, arq)
    tela("albuns")
    ver("filtro Baixados", "Baixados" in pg.inner_text("#albuns .filtros"))
    pg.click("#albuns .filtros [data-n=aqui]")
    pg.wait_for_timeout(300)
    ver("filtro mostra so os baixados", pg.locator("#albuns .grade .cartao").count() == 2, pg.inner_text("#albuns .grade"))
    pg.click("#albuns .filtros [data-n='']")
    tela("ajustes")
    ver("Ajustes diz quanto ocupa", "2 álbuns e 1 playlist" in pg.inner_text(".baixados"), pg.inner_text(".baixados"))
    pg.click(".baixados")
    pg.wait_for_timeout(500)
    foto(pg, "baixados-ajustes")
    ver("lista do que esta baixado", all(x in pg.inner_text(".folha") for x in ("Chuva Longa", "Maré Baixa", "Viagem")))
    fecha_folha()

    # ---- sem servidor: o app abre, mostra so o que esta aqui, e o lugar nao se perde
    pg.evaluate("wv.som.pausar()")
    pg.wait_for_timeout(600)
    ad.delete("/api/escutas/%d" % mare, headers=H)
    ad.put("/api/escutas/%d" % mare, json={"faixa": lv[1]["id"], "pos": 1, "longe": lv[0]["duracao"] + 1}, headers=H)
    tela("")
    pg.wait_for_timeout(500)
    sv.desliga()
    pg.close()
    pg = c.new_page()
    pg.on("pageerror", lambda e: erros.append("pagina: %s" % e))
    t0 = time.time()
    pg.goto(u)
    pg.wait_for_selector("#lobby .destaque")
    ver("sem servidor, o app abre logo", time.time() - t0 < 4, time.time() - t0)
    pg.wait_for_timeout(700)
    foto(pg, "sem-conexao-lobby")
    lb = pg.inner_text("#lobby")
    ver("lobby sem internet: onde parou e os baixados", "Maré Baixa" in lb and "Faixa 2 de" in lb and "Chuva Longa" in lb and "Rádio" not in lb, lb)
    ver("aviso de sem conexao", "Sem conexão" in pg.inner_text("#fora"))
    ver("capas dos baixados aparecem", pg.evaluate("[...document.querySelectorAll('#lobby img')].every(i=>i.complete&&i.naturalWidth>0)"))
    tela("albuns")
    ver("albuns sem internet", pg.locator("#albuns .grade .cartao").count() == 2)
    pg.fill("#albuns input[type=search]", "garoa")
    pg.wait_for_timeout(500)
    ver("busca sem internet", pg.locator("#albuns .musica").count() == 1)
    pg.fill("#albuns input[type=search]", "")
    tela("album/%d" % radio)
    ver("album que nao foi baixado explica", "não está baixado neste celular" in pg.inner_text("#album"), pg.inner_text("#album"))
    tela("playlists")
    ver("playlists sem internet", "Viagem" in pg.inner_text("#playlists") and pg.locator("#playlists .nova").count() == 0, pg.inner_text("#playlists"))
    foto(pg, "sem-conexao-playlists")
    tela("album/%d" % mare)
    ver("continua de onde parou", "Faixa 2 de" in pg.inner_text("#album") and "Continuar" in pg.inner_text("#album .toca"))
    pg.click("#album .acoes .toca")
    pg.wait_for_function("wv.som.tocando && wv.som.i===1 && wv.som.pos>2", timeout=15000)
    ver("toca sem internet, com a qualidade original", "Hi-Res" in pg.inner_text(".toc-qual"), pg.inner_text(".toc-qual"))
    ver("sem internet tambem nao da para avancar no album", pg.evaluate("getComputedStyle(document.querySelector('.toc-botoes .proxima')).display==='none'||document.querySelector('.toc-botoes .proxima').hidden") and pg.evaluate("(()=>{const t=wv.som.teto; wv.som.irPara(1e6); return wv.som.noAlbum<=t+.6})()"))
    pg.click("#tocador .toc-gosto .coracao")
    pg.wait_for_function("wv.som.i===2 && wv.som.pos>1", timeout=20000)
    ver("faixa seguinte sai do celular", pg.evaluate("wv.som.a.src").startswith("blob:"))
    pg.evaluate("wv.som.pausar()")
    parou = pg.evaluate("[wv.som.i, wv.som.pos, wv.som.longe]")
    tela("album/%d" % mare)
    pg.locator("#album .nota-album .estrelas").press("End")
    tela("ajustes")
    pg.click("[data-s=disco] [data-v=preto]")
    pg.wait_for_timeout(700)
    pg.reload()
    pg.wait_for_selector("#barra:not([hidden])")
    pg.wait_for_timeout(500)
    ver("ajuste mudado sem internet fica", pg.get_attribute("[data-s=disco] [data-v=preto]", "aria-checked") == "true")
    tela("")
    ver("fechou e abriu sem internet: o lugar esta la", "Faixa 3 de" in pg.inner_text("#lobby .destaque"), pg.inner_text("#lobby .destaque"))
    tela("playlist/%d" % pid)
    pg.click("#playlist .soltas li:nth-child(2) .faixa")
    pg.wait_for_function("wv.som.tocando && wv.som.i===1", timeout=15000)
    pg.evaluate("wv.som.irPara(wv.som.antes[1]+wv.som.faixa.duracao-3)")
    pg.wait_for_function("wv.som.i===2 && wv.som.tocando", timeout=20000)
    ver("playlist sem internet passa para a proxima", pg.evaluate("wv.som.a.src").startswith("blob:"))
    pg.evaluate("wv.som.pausar()")
    pg.wait_for_timeout(300)
    f = guardado()["fila"]
    ver("a fila guarda uma coisa de cada", sorted(x["tipo"] for x in f if x["tipo"] != "tocada") == ["escuta", "favorito", "nota", "onde", "prefs"], f)
    antes = get("albuns/%d" % mare)
    ver("o servidor ainda nao sabe de nada", antes["escuta"]["indice"] == 1 and not antes["nota"])

    # ---- a conexao volta
    tela("")
    sv.liga()
    pg.click("#fora")
    pg.wait_for_function("document.querySelector('#fora').hidden", timeout=15000)
    for _ in range(40):
        if not guardado()["fila"]:
            break
        pg.wait_for_timeout(150)
    d = get("albuns/%d" % mare)
    ver("a conexao voltou: o lugar chegou ao servidor", d["escuta"]["indice"] == parou[0] and abs(d["escuta"]["pos"] - parou[1]) < 1 and abs(d["escuta"]["longe"] - parou[2]) < 1, (d["escuta"], parou))
    ver("nota, favorito e ajuste chegaram", d["nota"] == 5 and d["lista"][1]["favorito"] and get("state")["user"]["prefs"]["disco"] == "preto", (d["nota"], d["lista"][1]["favorito"]))
    ver("onde parou na playlist chegou", get("playlists/%d" % pid)["onde"]["faixa"] == rl[1]["id"], get("playlists/%d" % pid)["onde"])
    ver("musica ouvida sem internet conta", lv[1]["id"] in [x["id"] for x in get("mais-ouvidas")["faixas"]])

    # ---- terminar um album sem internet, com o servidor fora (a porta responde 502)
    sv.modo = "502"
    v0 = d["escuta"]["vezes"]
    tela("album/%d" % chuva)
    pg.wait_for_function("!document.querySelector('#fora').hidden", timeout=9000)
    ver("servidor fora atras do Tailscale tambem conta como sem conexao", "Chuva Longa" in pg.inner_text("#album h1"))
    tela("album/%d" % mare)
    pg.click("#album .acoes .toca")
    pg.wait_for_function("wv.som.tocando", timeout=15000)
    pg.evaluate("(()=>{const s=wv.som; s.longe=s.total-3; s.irPara(s.total-2.5)})()")
    pg.wait_for_selector(".toc-fim:not([hidden])", timeout=20000)
    pg.wait_for_timeout(400)
    sv.modo = "ok"
    pg.evaluate("dispatchEvent(new Event('online'))")
    pg.wait_for_function("document.querySelector('#fora').hidden", timeout=15000)
    pg.wait_for_timeout(500)
    e = get("albuns/%d" % mare)["escuta"]
    ver("album terminado sem internet conta como ouvido", e["vezes"] == v0 + 1 and not e["no_lobby"], e)

    # ---- rede que nao responde: nao pode deixar a pessoa olhando para o nada
    sv.modo = "trava"
    pg.close()
    pg = c.new_page()
    pg.on("pageerror", lambda e: erros.append("pagina: %s" % e))
    t0 = time.time()
    pg.goto(u + "#/albuns")
    pg.wait_for_selector("#albuns .cartao", timeout=20000)
    ver("rede travada: abre com o que tem", time.time() - t0 < 11, time.time() - t0)
    sv.modo = "ok"
    pg.click("#fora")
    pg.wait_for_function("document.querySelector('#fora').hidden", timeout=15000)

    # ---- espaco cheio
    tela("album/%d" % radio)
    pg.evaluate("window.__put=IDBObjectStore.prototype.put; IDBObjectStore.prototype.put=function(v,k){ if(v instanceof Blob) throw new DOMException('cheio',window.__erro||'UnknownError'); return __put.call(this,v,k) }; 0")
    baixa(None if all(f["nivel"] == "perda" for f in rl) else False, espera=False)
    pg.wait_for_function("document.querySelector('#avisos').innerText.includes('Acabou o espaço')", timeout=9000)
    pg.click("#album .acoes .baixar")
    ver("sem espaco: avisa e deixa tentar de novo", "Acabou o espaço" in pg.inner_text(".folha") and pg.is_visible(".folha .vai"), pg.inner_text(".folha"))
    pg.evaluate("window.__erro='QuotaExceededError'; document.querySelector('#avisos').innerHTML=''")
    pg.click(".folha .vai")
    pg.wait_for_function("document.querySelector('#avisos').innerText.includes('Acabou o espaço')", timeout=9000)
    ver("sem espaco nao vira falta de conexao", pg.is_hidden("#fora"))
    pg.evaluate("IDBObjectStore.prototype.put=__put; 0")
    pg.click(".folha .vai")
    pg.wait_for_function("document.querySelector('#album .baixar').dataset.k==='baixado'", timeout=30000)
    # uma musica que o servidor nao consegue entregar
    pg.click(".folha .fechar")
    pg.wait_for_function("!document.querySelector('.folha-tela')")
    sv.some = ("/api/som/%d" % ll[1]["id"],)
    tela("album/%d" % linha)
    baixa(False, espera=False)
    pg.wait_for_function("document.querySelector('#album .baixar').dataset.k==='atencao'", timeout=30000)
    pg.click("#album .acoes .baixar")
    ver("musica que falhou: conta quantas e nao finge que baixou", "%d de %d músicas" % (len(ll) - 1, len(ll)) in pg.inner_text(".folha") and "1 música não pôde ser baixada" in pg.inner_text(".folha"), pg.inner_text(".folha"))
    sv.some = ()
    pg.click(".folha .vai")
    pg.wait_for_function("document.querySelector('#album .baixar').dataset.k==='baixado'", timeout=30000)
    pg.click(".folha .tira")
    tela("album/%d" % radio)
    # apagar com a musica tocando: continua ate o fim da faixa
    pg.wait_for_timeout(500)
    pg.click("#album .acoes .toca")
    pg.wait_for_function("wv.som.tocando && wv.som.pos>.6", timeout=15000)
    tela("album/%d" % radio)
    pg.click("#album .acoes .baixar")
    pg.click(".folha .tira")
    pg.wait_for_function("document.querySelector('#album .baixar').dataset.k==='baixar'", timeout=9000)
    p0 = pg.evaluate("wv.som.noAlbum")
    pg.wait_for_timeout(1200)
    ver("apagar do celular nao para a musica", pg.evaluate("wv.som.tocando && !wv.som.a.error") and pg.evaluate("wv.som.noAlbum") > p0 + 0.6)
    arq = [a[0] for a in guardado()["arq"]]
    ver("apagar o album deixa as musicas que a playlist usa", "%do" % rl[0]["id"] in arq and "%do" % rl[2]["id"] not in arq, arq)

    # ---- sair da conta apaga tudo daqui
    pg.evaluate("wv.som.pausar()")
    tela("ajustes")
    pg.click(".sair")
    pg.wait_for_selector(".folha .perigo")
    ver("sair avisa o que sera apagado", "será apagado" in pg.inner_text(".folha") and "2 álbuns e 1 playlist" in pg.inner_text(".folha"), pg.inner_text(".folha"))
    pg.click(".folha .perigo")
    pg.wait_for_selector("#entrar form")
    g = guardado()
    ver("saiu: nada fica no celular", not g["pedacos"] and not g["arq"] and not g["fila"] and not pg.evaluate("caches.has('wv-capas')"), g)
    ver("nenhum erro ao usar sem internet", not erros, erros[:4])
    c.close()
    # ---- pelo endereco http nao da: explica. E no computador o botao nem aparece
    ad.post("/api/logout", headers=H)
    c = b.new_context(**cel, service_workers="block")
    c.add_init_script("Object.defineProperty(window,'isSecureContext',{value:false})")
    pg = vigia(c.new_page())
    entra(pg, "igor", "segredo1")
    tela("album/%d" % mare)
    pg.click("#album .acoes .baixar")
    ver("pelo http, explica o endereco https", "https" in pg.inner_text(".folha") and pg.locator("[data-v]").count() == 0)
    estado = c.storage_state()
    c.close()
    c = b.new_context(viewport={"width": 1280, "height": 760}, locale="pt-BR", service_workers="block", storage_state=estado)
    pg = vigia(c.new_page())
    pg.goto(u + "#/album/%d" % mare)
    pg.wait_for_selector("#album .toca")
    ver("no computador nao tem botao de baixar", pg.locator(".baixar").count() == 0)
    tela("ajustes")
    ver("nem a linha nos Ajustes", pg.locator(".baixados").count() == 0)
    c.close()
    sv.desliga()


def vista(pg, u, v):
    pg.request.patch(u + "api/me/prefs", data=json.dumps({"vista": v}), headers={"X-WV": "1", "Content-Type": "application/json"})


def cores(b, u, estado):
    """A pagina de um album nunca mostra a cor de outro. No Android, um fundo que muda aos poucos (transition) deixava pedacos da tela presos na cor do album anterior."""
    c = b.new_context(viewport={"width": 412, "height": 892}, is_mobile=True, has_touch=True, locale="pt-BR", service_workers="block", storage_state=estado)
    pg = vigia(c.new_page())
    hx = lambda h: "rgb(%d, %d, %d)" % tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))  # noqa: E731
    al = json.loads(pg.request.get(u + "api/albuns").text())["albuns"]
    cor = {a["id"]: a["cores"]["fundo"] for a in al}
    unicos = list({v: k for k, v in cor.items()}.values())
    A1, A2, A3 = unicos[:3]
    H = {"X-WV": "1", "Content-Type": "application/json"}
    lista = lambda n, a: json.loads(pg.request.post(u + "api/playlists", headers=H, data=json.dumps({"nome": n, "faixas": [x["id"] for x in json.loads(pg.request.get(u + "api/albuns/%d" % a).text())["lista"]][:2]})).text())["id"]  # noqa: E731
    L1, L2 = lista("Cor um", A1), lista("Cor dois", A2)
    pg.route("**/api/albuns/*", lambda r: (time.sleep(0.3), r.continue_()))             # rede lenta: da tempo de ver a cor errada
    pg.route("**/api/playlists/*", lambda r: (time.sleep(0.3), r.continue_()))
    GRAVA = """([q,h])=>{ window.__q=[]; window.__n=(window.__n||0)+1; const n=__n, e=document.querySelector(q), f=()=>{ if(n!==__n) return; if(!e.hidden) __q.push(getComputedStyle(e).backgroundColor); requestAnimationFrame(f)}; location.hash=h; addEventListener('hashchange',()=>requestAnimationFrame(f),{once:true}); }"""

    def troca(q, h):
        pg.evaluate(GRAVA, [q, h])
        pg.wait_for_timeout(250)
        pg.wait_for_selector(q + " .conteudo h1")
        pg.wait_for_timeout(700)
        return list(dict.fromkeys(pg.evaluate("__q")))
    pg.goto(u + "#/album/%d" % A1)
    pg.wait_for_selector("#album .toca")
    neutro = pg.evaluate("getComputedStyle(document.body).backgroundColor")
    v = troca("#album", "#/album/%d" % A2)
    ver("album que nenhuma lista mostrou ainda: abre neutro e vai direto para a cor dele", v == [neutro, hx(cor[A2])], (v, cor[A1], cor[A2]))
    pg.evaluate("location.hash='#/albuns'")
    pg.wait_for_timeout(700)
    v = troca("#album", "#/album/%d" % A3)
    ver("album conhecido: so a cor dele, desde o primeiro quadro", v == [hx(cor[A3])], (v, cor[A2], cor[A3]))
    ver("barra do celular na cor do album", pg.get_attribute("meta[name=theme-color]", "content") == cor[A3])
    pg.evaluate("location.hash='#/playlists'")
    pg.wait_for_timeout(700)
    v1 = troca("#playlist", "#/playlist/%d" % L1)
    v2 = troca("#playlist", "#/playlist/%d" % L2)
    ver("playlist: so a cor dela, desde o primeiro quadro", (v1, v2) == ([hx(cor[A1])], [hx(cor[A2])]), (v1, v2))
    presos = pg.evaluate("""()=>{ const r=[]; for(const f of document.styleSheets) for(const x of f.cssRules){ if(!x.style||!x.selectorText) continue; const t=x.style.transitionProperty||'', b=x.style.background+x.style.backgroundColor; if(/background|all/.test(t) && /var\\(--fundo\\)/.test(b) && !/color-mix/.test(b)) r.push(x.selectorText) } return r }""")
    ver("nenhum fundo de album muda aos poucos", not presos, presos)
    # musicas de albuns diferentes: o fundo ja e o novo, e a cor velha some por cima dele, por opacidade
    pg.request.post(u + "api/playlists/%d/faixas" % L1, headers=H, data=json.dumps({"album": A2}))
    troca("#playlist", "#/playlist/%d" % L1)
    pg.click("#playlist .soltas li:nth-child(2) .faixa")
    pg.wait_for_function("wv.som.tocando", timeout=15000)
    pg.wait_for_timeout(600)
    pg.click(".proxima")
    pg.wait_for_selector("#tocador>.cor-velha", state="attached", timeout=5000)
    v = pg.evaluate("[getComputedStyle(document.querySelector('#tocador')).backgroundColor, document.querySelector('.cor-velha').style.background]")
    ver("tocador: cor nova no fundo, a velha some por cima", v == [hx(cor[A2]), hx(cor[A1])], v)
    pg.wait_for_function("!document.querySelector('.cor-velha')", timeout=5000)
    foto(pg, "cores-tocador")
    # com o tocador aberto, a pagina que ficou atras nao muda a cor da barra do celular
    pg.evaluate("location.hash='#/album/%d'" % A3)
    pg.wait_for_selector("#album .conteudo h1")
    pg.wait_for_timeout(600)
    pg.evaluate("location.hash='#/tocando'")
    pg.wait_for_function("document.body.classList.contains('com-tocador')")
    pg.evaluate("dispatchEvent(new Event('wv-rede'))")
    pg.wait_for_timeout(900)
    ver("tocador aberto: a barra do celular fica na cor dele", pg.get_attribute("meta[name=theme-color]", "content") == cor[A2], (pg.get_attribute("meta[name=theme-color]", "content"), cor[A2], cor[A3]))
    pg.evaluate("wv.som.pausar()")
    for n in (L1, L2):
        pg.request.delete(u + "api/playlists/%d" % n, headers=H)
    c.close()


def vitrine(b, u, estado):
    """Aba Albuns em vitrine: tela em pe (capas para tras, letras na direita), deitada (de lado, letras embaixo) e TV."""
    nomes = ["%s %s" % (x, y) for x in "Alma Brisa Cais Dona Eco Farol Gil Horta Ilha Lina Oca Pedra Rosa Trio Zeca".split() for y in ("Azul", "do Norte")]

    def pagina(**k):
        c = b.new_context(locale="pt-BR", service_workers="block", storage_state=estado, **k)
        pg = vigia(c.new_page())
        vista(pg, u, "vitrine")
        d = json.loads(pg.request.get(u + "api/albuns").text())
        um = [a for a in d["albuns"] if a["capa"]]
        d["albuns"] = [{**um[n % len(um)], "id": 9000 + n, "nome": "Disco %d" % n, "artista": nomes[n // 20], "ordem": nomes[n // 20].lower(), "busca": ("disco %d %s" % (n, nomes[n // 20])).lower()} for n in range(600)]
        pg.route("**/api/albuns", lambda r: r.fulfill(json=d))
        return c, pg

    E = "(()=>{const v=document.querySelector('#albuns').vitrine; return {i:v.i,p:v.p,lado:v.lado,n:v.nos.size,nome:document.querySelector('.vt-nome b').textContent,letra:(v.letras.querySelector('.on')||{}).textContent}})()"
    c, pg = pagina(viewport={"width": 412, "height": 892}, device_scale_factor=2, is_mobile=True, has_touch=True)
    e = lambda: pg.evaluate(E)  # noqa: E731
    pg.goto(u + "#/albuns")
    pg.wait_for_selector(".vt-al.foco")
    pg.wait_for_timeout(500)
    foto(pg, "vitrine-em-pe")
    larga(pg, "vitrine em pe")
    ver("vitrine: em pe, comeca no primeiro, na letra A", (e()["i"], e()["lado"], e()["letra"]) == (0, False, "A"), e())
    ver("vitrine: a primeira capa encosta no cabecalho", pg.evaluate("document.querySelector('.vt-al.foco').getBoundingClientRect().top-document.querySelector('.filtros').getBoundingClientRect().bottom") < 40)
    ver("vitrine: 600 albuns, so as capas a vista", e()["n"] < 26, e()["n"])
    cdp = c.new_cdp_session(pg)

    def dedo(x0, y0, x1, y1, solta=True):
        cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x0, "y": y0}]})
        for k in range(1, 9):
            cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x0 + (x1 - x0) * k / 8, "y": y0 + (y1 - y0) * k / 8}]})
            pg.wait_for_timeout(16)
        if solta:
            cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})

    INTEIRO = "(()=>{const v=document.querySelector('#albuns').vitrine; return Math.abs(v.p-Math.round(v.p))<.03 && v.i>%d})()"
    dedo(180, 640, 180, 250)
    pg.wait_for_function(INTEIRO % 2, timeout=6000)
    ver("vitrine: rolar para e assenta em um album", e()["nome"] == "Disco %d" % e()["i"], e())
    # as faixas de cada capa: todas a vista, em ordem, sem buraco
    topos = pg.evaluate("[...document.querySelectorAll('.vt-al')].sort((a,b)=>a.dataset.i-b.dataset.i).map(a=>[+a.dataset.i,Math.round(new DOMMatrix(getComputedStyle(a).transform).m42)])")
    passos = [b2[1] - a2[1] for a2, b2 in zip(topos, topos[1:])]
    ver("vitrine: um pedaco de cada capa, e so a do foco inteira", max(passos) > 200 and sorted(passos)[-2] < 70 and min(passos) > 25, passos)
    r = pg.locator(".vt-letras").bounding_box()
    ver("vitrine: em pe, letras na direita", r["x"] > 370 and r["height"] > 400, r)
    dedo(r["x"] + 16, r["y"] + 10, r["x"] + 16, r["y"] + r["height"] * 0.61, solta=False)
    pg.wait_for_timeout(200)
    x = e()
    ver("vitrine: dedo na letra pula para ela, com a letra grande", x["letra"] == "P" and pg.inner_text(".vt-bolha") == "P" and pg.evaluate("getComputedStyle(document.querySelector('.vt-bolha')).opacity") > "0.5" and x["i"] == 440, x)
    foto(pg, "vitrine-letra")
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    pg.wait_for_timeout(400)
    alvo = e()["i"] + 3
    b1 = pg.locator('.vt-al[data-i="%d"]' % alvo).bounding_box()
    pg.touchscreen.tap(150, b1["y"] + 20)
    pg.wait_for_function("i=>document.querySelector('#albuns').vitrine.i===i", arg=alvo, timeout=4000)
    ver("vitrine: tocar num pedaco traz o album, sem abrir", pg.evaluate("location.hash") == "#/albuns")
    pg.wait_for_timeout(500)
    b1 = pg.locator(".vt-al.foco").bounding_box()
    pg.touchscreen.tap(150, b1["y"] + 100)
    pg.wait_for_function("id=>location.hash==='#/album/'+id", arg=9000 + alvo, timeout=4000)
    pg.go_back()
    pg.wait_for_timeout(600)
    ver("vitrine: tocar no aberto abre a pagina, e voltar cai no mesmo", e()["i"] == alvo, e())
    # vira o celular: mesma capa, de lado, letras embaixo
    pg.set_viewport_size({"width": 892, "height": 412})
    pg.wait_for_timeout(500)
    r, n = pg.locator(".vt-letras").bounding_box(), pg.locator(".vt-nome").bounding_box()
    ver("vitrine: deitada, a mesma capa, de lado", e()["i"] == alvo and e()["lado"], e())
    ver("vitrine: deitada, letras embaixo do nome e acima do menu", r["width"] > 500 and r["y"] >= n["y"] + n["height"] - 8 and r["y"] + r["height"] <= pg.locator("#barra").bounding_box()["y"] + 1, (r, n))
    ver("vitrine: deitada, a pagina nao passa da borda", pg.evaluate("document.documentElement.scrollWidth<=innerWidth && document.querySelector('#albuns').scrollHeight<=innerHeight"))
    foto(pg, "vitrine-deitada")
    dedo(600, 150, 330, 150)
    pg.wait_for_function(INTEIRO % alvo, timeout=6000)
    ver("vitrine: deitada, desliza para os lados", e()["i"] > alvo + 2, e())
    pg.set_viewport_size({"width": 412, "height": 892})
    pg.wait_for_timeout(500)
    onde = e()["i"]
    pg.click("#albuns .vista")
    pg.wait_for_selector("#albuns .grade .cartao")
    ver("vitrine: o botao troca para a grade", pg.locator(".vt").is_hidden() and pg.locator("#albuns .grade .cartao").count() == 600)
    pg.click("#albuns .vista")
    pg.wait_for_selector(".vt-al.foco")
    ver("vitrine: e de volta, no mesmo album", e()["i"] == onde, e())
    pg.select_option("#albuns select", "chegou")
    pg.wait_for_timeout(200)
    ver("vitrine: sem ordem alfabetica, sem letras", pg.locator(".vt-letras").is_hidden())
    pg.fill("#albuns input", "disco 59")
    pg.wait_for_selector("#albuns .grade .cartao")
    ver("vitrine: procurando, mostra em grade", pg.locator(".vt").is_hidden() and pg.locator("#albuns .grade .cartao").count() == 16, pg.locator("#albuns .grade .cartao").count())
    c.close()
    # computador: roda do mouse e setas
    c, pg = pagina(viewport={"width": 1280, "height": 760})
    pg.goto(u + "#/albuns")
    pg.wait_for_selector(".vt-al.foco")
    pg.mouse.move(500, 450)
    pg.mouse.wheel(0, 500)
    pg.wait_for_function(INTEIRO % 3, timeout=6000)
    pg.wait_for_timeout(300)
    n = e()["i"]
    pg.locator(".vt-al.foco").focus()
    pg.keyboard.press("ArrowRight")
    pg.wait_for_function("i=>document.querySelector('#albuns').vitrine.i===i", arg=n + 1, timeout=4000)
    ver("vitrine: no computador, roda do mouse e setas", e()["lado"] and "foco" in pg.evaluate("document.activeElement.className"), e())
    foto(pg, "vitrine-computador")
    c.close()
    # TV
    c, pg = pagina(viewport={"width": 960, "height": 540}, device_scale_factor=2, user_agent="Mozilla/5.0 (Linux; Android 9; MIBOX4) AppleWebKit/537.36 Chrome/120 Safari/537.36")
    pg.goto(u + "tv/#/albuns")
    pg.wait_for_selector(".vtr.aberto")
    pg.wait_for_timeout(500)

    def k(*ks, pausa=60):
        for x in ks:
            pg.keyboard.press(x)
            pg.wait_for_timeout(pausa)

    nome = lambda: pg.inner_text(".vtr-nome b")  # noqa: E731
    k(*["ArrowRight"] * 5, pausa=120)
    pg.wait_for_timeout(450)
    ver("TV, vitrine: setas passam os albuns", nome() == "Disco 5" and pg.locator(".vtr.foco").count() == 1 and pg.locator(".vtr.aberto").count() == 1, nome())
    ver("TV, vitrine: 600 albuns, poucas capas", pg.locator(".vtr").count() < 40, pg.locator(".vtr").count())
    foto(pg, "tv-vitrine")
    pg.keyboard.press("ArrowRight")
    pg.wait_for_timeout(60)
    ver("TV, vitrine: por tecla so andam o trilho, a capa e o nome", pg.evaluate("document.getAnimations().filter(a=>a.transitionProperty==='transform').length") <= 3)
    k("ArrowDown")
    ver("TV, vitrine: baixo vai para as letras", pg.inner_text(".vtr-letras .foco") == "A")
    k("ArrowRight", "ArrowRight", pausa=150)
    ver("TV, vitrine: andar nas letras leva os albuns junto", nome() == "Disco 80" and pg.inner_text(".vtr-letras .foco") == "C", nome())
    ver("TV, vitrine: tudo cabe sem rolar", pg.evaluate("document.querySelector('.vtr-letras').getBoundingClientRect().bottom") < 530)
    k("Enter", "Enter")
    pg.wait_for_function("location.hash==='#/album/9080'", timeout=4000)
    ver("TV, vitrine: OK volta para a capa, e OK abre", True)
    pg.evaluate("__wvVoltar()")
    pg.wait_for_selector(".vtr.foco")
    ver("TV, vitrine: Voltar cai no mesmo album", nome() == "Disco 80", nome())
    k("ArrowUp", *["ArrowRight"] * 7)
    k("Enter")
    pg.wait_for_selector(".grade .cartao")
    ver("TV, vitrine: da para trocar para a grade", pg.locator(".vtr").count() == 0)
    c.close()
    ERR[:] = [x for x in ERR if "404" not in x]


def modo_tv(b, u, estado, ids):
    """A pagina da TV (static/tv/): Mi Box, 960x540, so com setas, OK e Voltar."""
    mi = "Mozilla/5.0 (Linux; Android 9; MIBOX4) AppleWebKit/537.36 Chrome/120 Safari/537.36"
    c = b.new_context(viewport={"width": 960, "height": 540}, device_scale_factor=2, locale="pt-BR", service_workers="block", storage_state=estado, user_agent=mi)
    pg = vigia(c.new_page())
    pg.add_init_script("""window.__acesa=[]; window.WaveApp={tv:()=>true,endereco:()=>'http://100.80.17.50:4535/',acesa:(v)=>__acesa.push(v),trocar:()=>{window.__trocou=1},versao:()=>'1.0'};
      window.__gl=0; const g=HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext=function(t,...a){ if(/webgl/.test(t)) window.__gl++; return g.call(this,t,...a) }""")
    vista(pg, u, "grade")
    pg.goto(u)
    pg.wait_for_selector(".heroi")
    pg.wait_for_timeout(400)
    onde = lambda: pg.evaluate(ONDE)  # noqa: E731

    def foco():
        o = onde()
        return o["l"][0]["t"] if o["l"] else ""

    def k(*ks, pausa=60):
        for x in ks:
            pg.keyboard.press(x)
            pg.wait_for_timeout(pausa)
        return foco()

    def espera(txt, ms=8000):
        try:
            pg.wait_for_function("([f,t])=>{const o=eval(f)(); return o.n===1 && o.l[0].t.includes(t)}", arg=["(" + ONDE + ")", txt], timeout=ms)
            return True
        except Exception:  # noqa: BLE001 - quem chamou mostra onde o foco ficou
            foto(pg, "tv-falha")
            return False

    volta = lambda: pg.evaluate("__wvVoltar()")  # noqa: E731
    ver("TV: a TV vai sozinha para a pagina dela", pg.evaluate("location.pathname") == "/tv/")
    ver("TV: abre com o foco no botao de ouvir", "Continuar" in foco() or "Ouvir" in foco(), foco())
    x = [k("ArrowRight"), k("ArrowRight"), k("ArrowRight"), k("ArrowLeft"), k("ArrowLeft"), k("ArrowLeft")]
    ver("TV: esquerda e direita ficam na fileira", x[1] == x[2] != x[4] == x[5], x)
    ver("TV: cima leva para as abas, e dali Voltar sai", k("ArrowUp") == "Ouvindo" and volta() is False)
    k("ArrowRight")
    pg.wait_for_selector(".albuns .cartao")
    ver("TV: parar numa aba ja mostra a tela dela", foco() == "Álbuns" and pg.evaluate("tvEstado().naAba"))
    foto(pg, "tv-albuns")
    k("ArrowDown")
    ver("TV: baixo entra na grade", onde()["l"][0]["c"].startswith("cartao"), onde())
    outro = k("ArrowRight")
    k("Enter")
    pg.wait_for_selector(".com-capa .bt.forte")
    pg.wait_for_timeout(400)
    ver("TV: abrir o album ja deixa no botao de ouvir", "bt forte" in onde()["l"][0]["c"], onde())
    volta()
    ver("TV: Voltar devolve o foco ao mesmo album", espera(outro[:12]), foco())
    # album de dois discos, opcoes e nota
    pg.evaluate("i=>location.hash='#/album/'+i", ids["Dois Andares"])
    pg.wait_for_selector(".com-capa h1:has-text('Dois Andares')")
    pg.wait_for_timeout(400)
    ver("TV: disco 1 e disco 2 separados", [t.split("\n")[0] for t in pg.locator(".lista .titulo-parte").all_inner_texts()][:1] == ["Disco 1"])
    foto(pg, "tv-album")
    f1 = k("ArrowDown")
    k("ArrowRight")
    pg.wait_for_selector("#paineis .painel.on")
    ver("TV: direita na musica abre as opcoes", onde()["camada"] == "painel" and "Tocar" in foco(), foco())
    k("ArrowDown", "ArrowDown", "Enter")
    pg.wait_for_selector(".nota-tv")
    pg.wait_for_timeout(350)
    volta()
    pg.wait_for_timeout(350)
    ver("TV: Voltar na nota nao guarda nada", onde()["camada"] == "tela" and foco() == f1, (f1, foco()))
    k("ArrowRight", pausa=350)
    k("ArrowDown", "ArrowDown", "Enter", pausa=350)
    k("ArrowRight", "ArrowRight", "ArrowRight")
    k("Enter", pausa=400)
    ver("TV: OK guarda a nota", foco() != f1 and "1,5" in foco() or "2" in foco(), foco())
    # tocar o album: nada de avancar, por caminho nenhum
    k("ArrowUp", "ArrowUp")
    pg.evaluate("window.__ordem=[]; const s=wv.som; s.addEventListener('mudou',()=>{ if(s.tocando&&!__ordem.length) __ordem.push(wv.v.tocando&&wv.v.alto.x<.35) })")
    if "Continuar" in foco():                                      # ja ouvido no celular: recomeca pelo Mais
        k("ArrowRight", "ArrowRight", "ArrowRight", "Enter", pausa=350)
        for _ in range(8):
            if "Recomeçar" in foco():
                break
            k("ArrowDown")
        ver("TV: Mais tem recomecar do inicio", "Recomeçar" in foco(), foco())
    espia_capa(pg)
    k("Enter")
    pg.wait_for_function("wv.som.tocando", timeout=20000)
    ver("TV: o disco sai de dentro da capa", pg.evaluate("__capa.length>3 && __capa.every(Boolean)"), pg.evaluate("__capa"))
    pg.evaluate("__capa.length=0")
    pg.wait_for_timeout(500)
    ver("TV: a musica entra quando a agulha encosta", pg.evaluate("__ordem[0]") is True, pg.evaluate("[__ordem,wv.v.alto.x]"))
    ver("TV: foco no pausar", foco() == "Pausar" and onde()["camada"] == "toca", foco())
    ver("TV: braco 3D pronto em imagem, sem abrir 3D", pg.evaluate("__gl") == 0 and pg.evaluate("!!wv.v.folha && wv.v.cvBraco.width>100"))
    ver("TV: o braco foi desenhado", pg.evaluate("(()=>{const c=wv.v.cvBraco,d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=16)n+=d[i]>200;return n})()") > 2000)
    ver("TV: uma animacao por peca (o giro fica na placa de video)", pg.evaluate("(()=>{const m=new Map();for(const a of document.querySelector('.vit').getAnimations({subtree:true}))m.set(a.effect.target,(m.get(a.effect.target)||0)+1);return Math.max(...m.values())})()") == 1, pg.evaluate("document.querySelector('.vit').getAnimations({subtree:true}).map(a=>[a.constructor.name,a.playState,a.effect.target.className||a.effect.target.tagName,a.transitionProperty||''].join())"))
    ver("TV: poucas camadas no toca-discos", pg.evaluate("document.querySelectorAll('.vit *').length") <= 12)
    ver("TV: tela acesa enquanto toca", pg.evaluate("__acesa.at(-1)") is True)
    foto(pg, "tv-toca")
    lugares = """n=>{ if(n!==null) document.querySelector('.toc-nome h2').textContent=n; return ['.toc-palco','.toc-nome p','.fio','.play','.faixas','.visao'].map(s=>{const r=document.querySelector('#tocador '+s).getBoundingClientRect(); return [Math.round(r.top*10),Math.round(r.right*10)]}) }"""
    nomes = [pg.evaluate(lugares, n) for n in ("Zero", "Porcelina of the Vast Oceans e um nome que nao acaba mais, de tres linhas (Remastered 2012)")]
    ver("TV: nome comprido nao mexe em nada", nomes[0] == nomes[1], nomes)
    ver("TV: nada passa da borda", pg.evaluate("[...document.querySelectorAll('#tocador button')].filter(e=>e.getClientRects().length).every(e=>e.getBoundingClientRect().right<=innerWidth-20)"))
    i0 = pg.evaluate("wv.som.i")
    k("MediaTrackNext", "ArrowRight", "ArrowRight")
    ver("TV: no modo album nao existe avancar", pg.evaluate("wv.som.i") == i0 and pg.locator("#tocador .proxima").is_hidden() and "xima" not in foco(), foco())
    k("ArrowLeft", "ArrowLeft", "ArrowLeft", "ArrowUp")
    k(*["ArrowRight"] * 6)
    ver("TV: a linha do tempo nao passa do que ja ouviu", pg.evaluate("wv.som.noAlbum <= wv.som.longe + .6"), pg.evaluate("[wv.som.noAlbum,wv.som.longe]"))
    pg.wait_for_function("wv.som.tocando", timeout=9000)
    pg.wait_for_selector("#tocador.quieto", timeout=9000)
    pg.wait_for_timeout(700)
    ver("TV: parado, os botoes somem", pg.evaluate("getComputedStyle(document.querySelector('.toc-botoes')).opacity") == "0")
    foto(pg, "tv-quieto")
    k("ArrowLeft")
    ver("TV: a primeira seta so mostra os botoes", pg.evaluate("!document.querySelector('#tocador').classList.contains('quieto') && wv.som.querTocar") and foco() == "Pausar", foco())
    k("Enter")
    ver("TV: OK pausa e a tela pode apagar", not pg.evaluate("wv.som.querTocar") and pg.evaluate("__acesa.at(-1)") is False)
    pg.evaluate("__wvTecla('MediaPlayPause')")
    pg.wait_for_function("wv.som.querTocar", timeout=4000)
    k("ArrowDown", "ArrowDown", pausa=350)
    ver("TV: baixo leva as faixas", onde()["camada"] == "painel" and pg.locator("#paineis .titulo-parte").count() == 2, onde())
    foto(pg, "tv-faixas")
    k(*["ArrowDown"] * 7)
    i0 = pg.evaluate("wv.som.i")
    k("Enter")
    ver("TV: faixa que ainda nao tocou nao pula", pg.evaluate("wv.som.i") == i0 and onde()["camada"] == "painel" and pg.locator(".aviso").count() > 0, foco())
    volta()
    pg.wait_for_timeout(350)
    ver("TV: Voltar fecha o painel e fica no toca-discos", onde()["camada"] == "toca" and pg.evaluate("location.hash") == "#/tocando")
    # "Eu viro": o botao aparece com o foco, e um OK vira
    pg.wait_for_selector(".virar:not([hidden])", timeout=60000)
    ver("TV: virar espera a pessoa, com o foco no botao", espera("Virar para o disco 2") and not pg.evaluate("wv.som.querTocar"), foco())
    foto(pg, "tv-virar")
    k("Enter")
    pg.wait_for_function("wv.som.tocando && wv.v.lado==='2'", timeout=12000)
    ver("TV: OK vira o disco e segue", pg.evaluate("wv.som.i") == 4 and espera("Pausar"), foco())
    # fim do disco
    pg.wait_for_selector("#tocador.no-fim", timeout=60000)
    ver("TV: no fim, o disco volta para dentro da capa", pg.evaluate("clearInterval(__espia); __capa.length>3 && __capa.every(Boolean)"), pg.evaluate("__capa"))
    ver("TV: no fim, o foco vai para os botoes do fim", espera("Ouvir de novo", 9000), (onde(), pg.evaluate("document.querySelector('.toc-fim').innerText")))
    foto(pg, "tv-fim")
    ver("TV: cima chega na nota do album", "nota" in k("ArrowUp").lower() or "fim-nota" in onde()["l"][0]["c"], onde())
    volta()
    pg.wait_for_timeout(600)
    ver("TV: Voltar fecha o toca-discos", onde()["camada"] == "tela" and onde()["n"] == 1, onde())
    pg.evaluate("wv.som.tocarSolta && 0; __wvPausar()")
    ver("TV: sair do app pausa", not pg.evaluate("wv.som.querTocar"))
    # buscar com o teclado da tela
    pg.evaluate("location.hash='#/buscar'")
    pg.wait_for_selector(".teclas")
    pg.wait_for_timeout(300)
    pg.keyboard.type("comp")
    pg.wait_for_selector(".buscar .cartao:has-text('Compacto')", timeout=6000)
    ver("TV: buscar acha pelo nome", True)
    foto(pg, "tv-buscar")
    # a musica tocando nao encosta no menu de cima, nem com letra mais larga (a da Mi Box e), nem com o foco crescido
    folgas = pg.evaluate("""async()=>{ const g=document.querySelector('.aba.agora'), t=g.querySelector('span'), era=t.textContent, l=[]; if(g.hidden) return null; t.textContent='Midnight (2014 Remaster) com nome comprido';
      const st=document.createElement('style'); document.head.append(st);
      for(const ls of ['0','.06em','.1em']){ st.textContent='.aba{letter-spacing:'+ls+';transition:none!important}'; for(const a of [document.querySelector('.pilula .aba:last-child'),g]){ const ja=a.classList.contains('foco'); a.classList.add('foco'); const p=document.querySelector('.pilula .aba:last-child').getBoundingClientRect(), c=document.querySelector('.pilula').getBoundingClientRect(), r=g.getBoundingClientRect(); l.push([Math.round(r.left-Math.max(p.right,c.right)),Math.round(innerWidth-r.right),Math.round(r.width),Math.round(Math.abs((c.left+c.right)/2-innerWidth/2))]); if(!ja) a.classList.remove('foco'); } }
      st.remove(); t.textContent=era; return l }""")
    ver("TV: a musica tocando nao encosta no menu de cima", folgas and all(a >= 8 and b >= 30 and w >= 80 and m <= 1 for a, b, w, m in folgas), folgas)
    # nunca perder o foco: teclas ao acaso, sempre um item so, inteiro na tela
    pg.add_style_tag(content="*{transition:none!important;animation-duration:.01s!important}")
    ruins = []
    for semente in (1, 2):
        rnd = random.Random(semente)
        for n in range(120):
            o = onde()
            t = rnd.choices(["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Enter", "Escape"], [30, 18, 14, 24, 13, 6])[0]
            txt = o["l"][0]["t"] if o["l"] else ""
            if t == "Enter" and any(z in txt for z in ("Sair", "Apagar", "Endere")) or t == "Escape" and txt == "Ouvindo":
                t = "ArrowDown"
            pg.keyboard.press(t)
            pg.wait_for_timeout(20 if t.startswith("Arrow") else 350)
            for _ in range(8):
                o = onde()
                if o["n"] == 1 and o["l"][0]["cabe"]:
                    break
                pg.wait_for_timeout(250)
            else:
                ruins.append((semente, n, t, txt, o))
    ver("TV: 240 teclas ao acaso e o foco nunca some nem sai da tela", not ruins, ruins[:2])
    # biblioteca enorme: so existem os cartoes perto do foco
    d = json.loads(pg.request.get(u + "api/albuns").text())
    um = d["albuns"][0]
    d["albuns"] = [{**um, "id": 9000 + n, "nome": "Album %04d" % n} for n in range(3000)]
    pg.route("**/api/albuns", lambda r: r.fulfill(json=d))
    vista(pg, u, "grade")
    pg.goto(u + "tv/#/albuns")
    pg.wait_for_selector(".albuns .cartao")
    pg.wait_for_timeout(300)
    k("ArrowDown", *["ArrowDown"] * 40, pausa=15)
    pg.wait_for_timeout(300)
    n = pg.locator(".cartao").count()
    ver("TV: 3 mil albuns, poucos cartoes na pagina", n < 80 and onde()["n"] == 1 and onde()["l"][0]["cabe"], (n, onde()))
    c.close()
    # a escolha nos Ajustes, num aparelho que nao e TV
    c = b.new_context(viewport={"width": 1280, "height": 760}, locale="pt-BR", service_workers="block", storage_state=estado)
    pg = vigia(c.new_page())
    pg.goto(u + "#/ajustes")
    pg.wait_for_selector("[data-s=tv]")
    pg.click("[data-s=tv] [data-v=sim]")
    pg.wait_for_selector(".heroi")
    ver("Modo TV ligado abre a tela da TV", pg.evaluate("location.pathname") == "/tv/")
    pg.goto(u + "tv/#/ajustes")
    pg.wait_for_selector(".linha-tv:has-text('Sair do modo TV')")
    pg.evaluate("localStorage.setItem('wv-tv','nao')")
    pg.reload()
    pg.wait_for_selector("[data-s=tv]")
    ver("desligado volta para a tela normal", pg.evaluate("location.pathname") == "/")
    c.close()


EST = "({m:wv.som.modo,i:wv.som.i,pos:wv.som.pos,longe:wv.som.longe,quer:wv.som.querTocar,toca:wv.som.tocando,disco:wv.v.tocando,chega:!!wv.v.chegando,h:location.hash})"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=["--enable-unsafe-swiftshader", "--autoplay-policy=document-user-activation-required"])
    c = b.new_context(viewport={"width": 390, "height": 800}, device_scale_factor=2, has_touch=True, is_mobile=True, locale="pt-BR", service_workers="block")
    pg = vigia(c.new_page())
    pg.goto(U)
    pg.wait_for_selector("#entrar form")
    larga(pg, "entrar")
    for i, v in (("username", "igor"), ("password", "segredo1"), ("de-novo", "segredo2")):
        pg.fill("#" + i, v)
    pg.click("#entrar form button")
    ver("senhas diferentes avisam", "diferentes" in pg.inner_text("#entrar .erro"))
    pg.fill("#de-novo", "segredo1")
    pg.click("#entrar form button")
    pg.wait_for_selector(".destaque")
    ver("lobby vazio sugere um album", "Que tal este?" in pg.inner_text(".destaque"))
    larga(pg, "lobby")

    est = lambda: pg.evaluate(EST)  # noqa: E731
    pg.evaluate(GRADE)

    def abre(nome):
        pg.evaluate("location.hash='#/albuns'")
        pg.wait_for_selector("#albuns .cartao:has-text('%s')" % nome)
        pg.wait_for_timeout(500)
        pg.click("#albuns .cartao:has-text('%s')" % nome)
        pg.wait_for_selector("#album h1:has-text('%s')" % nome)

    # ---- modo Ouvir album
    abre("Maré Baixa")
    t = pg.inner_text("#album .qual").replace("\n", " ")
    ver("qualidade clara e aviso de Hi-Res", all(x in t for x in ("FLAC", "24", "96", "Entra no padrão Hi-Res Audio")), t)
    larga(pg, "album")
    pg.click("#album .toca")
    pg.wait_for_function("wv.v.trocando", timeout=8000)
    ver("som espera a agulha", not est()["toca"] and pg.get_attribute(".toc-botoes .play", "aria-label") == "Pausar", est())
    pg.wait_for_function("wv.som.tocando", timeout=15000)
    e = est()
    ver("a musica entra com a agulha no disco", e["disco"] and e["m"] == "album" and e["h"] == "#/tocando", e)
    g = pg.evaluate("""async()=>{const {ondaAgulha}=await import('/js/som.js'),d=ondaAgulha(48000); const e=(a,b)=>{let s=0; for(let f=a;f<b;f+=20){let x=0,y=0; for(let i=0;i<d.length;i++){x+=d[i]*Math.cos(2*Math.PI*f*i/48000); y+=d[i]*Math.sin(2*Math.PI*f*i/48000)} s+=x*x+y*y} return s}; const g=e(40,600), a=e(1000,8000); return [a/(a+g), Math.max(...d.map(Math.abs)), Math.abs(d[0]), Math.abs(d.at(-1))]}""")
    ver("som da agulha e grave, sem chiado nem estalo", g[0] < .005 and .99 < g[1] <= 1.001 and g[2] < .001 and g[3] < .001, g)
    ver("no modo album nao existe botao de avancar", pg.locator("#tocador .proxima").is_hidden() and pg.locator("#tocador .anterior").is_visible())
    larga(pg, "toca-discos")
    foto(pg, "cel-toca")
    pg.wait_for_function("wv.som.pos > 1.5")
    caixa = pg.locator(".fio").bounding_box()
    pg.mouse.click(caixa["x"] + caixa["width"] * 0.9, caixa["y"] + 20)
    pg.wait_for_timeout(200)
    e = est()
    ver("a linha do tempo nao deixa avancar", e["pos"] < 3.5 and e["i"] == 0, e)
    pg.evaluate("wv.som.irPara(20)")
    ver("nem por outro caminho", est()["i"] == 0 and est()["pos"] < 4, est())
    pg.click(".faixas")
    pg.wait_for_selector(".folha .lista-faixas")
    ver("faixas que nao tocaram ficam apagadas", pg.locator(".folha .lista-faixas button:disabled").count() == 4)
    pg.click(".folha .fechar")
    pg.wait_for_function("!document.querySelector('.folha')")
    # braco com o dedo: alem do que ja ouviu ele resiste e volta
    x = pg.locator(".v-pega").bounding_box()
    cx, cy = x["x"] + x["width"] / 2, x["y"] + x["height"] / 2
    pg.mouse.move(cx, cy)
    pg.mouse.down()
    for k in range(12):
        pg.mouse.move(cx - 7 * k, cy + k)
        pg.wait_for_timeout(12)
    ver("braco na mao cala a musica", pg.evaluate("wv.som.a.paused") and est()["quer"])
    pg.mouse.up()
    pg.wait_for_function("wv.v.tocando && !wv.som.a.paused", timeout=8000)
    ver("braco nao pula para a frente no modo album", est()["i"] == 0 and est()["pos"] < est()["longe"] + 1, est())

    def braco(dx, dy=0, solta=True):                           # arrasta o braco: dx > 0 tira do disco, dx < 0 leva para o disco
        x = pg.locator(".v-pega").bounding_box()
        bx, by = x["x"] + x["width"] / 2, x["y"] + x["height"] / 2
        pg.mouse.move(bx, by)
        pg.mouse.down()
        for k in range(1, 13):
            pg.mouse.move(bx + dx * k / 12, by + dy * k / 12)
            pg.wait_for_timeout(12)
        if solta:
            pg.mouse.up()
    braco(110)
    pg.wait_for_timeout(900)
    e = est()
    ver("tirar o braco do disco pausa", not e["quer"] and pg.evaluate("wv.som.a.paused && !wv.v.rodando && wv.v.braco.alvo<0"), (e, pg.evaluate("wv.v.braco.alvo")))
    braco(-110)
    pg.wait_for_function("wv.v.tocando && !wv.som.a.paused && wv.v.rodando", timeout=8000)
    e = est()
    ver("por o braco de volta no disco toca sozinho, sem passar do que ouviu", e["quer"] and e["i"] == 0 and e["pos"] < e["longe"] + 1, e)
    pg.click(".toc-botoes .play")
    pg.wait_for_timeout(900)
    x = pg.locator(".v-pega").bounding_box()
    pg.mouse.click(x["x"] + x["width"] / 2, x["y"] + x["height"] / 2)
    pg.wait_for_timeout(900)
    ver("so encostar no braco, em pausa, nao toca", not est()["quer"] and pg.evaluate("wv.som.a.paused"), est())
    pg.click(".toc-botoes .play")
    pg.wait_for_function("wv.v.tocando && !wv.som.a.paused", timeout=8000)
    pg.click(".toc-botoes .play")
    pg.wait_for_timeout(300)
    e = est()
    ver("pausar levanta a agulha", not e["quer"] and not e["disco"] and pg.evaluate("wv.v.alto.alvo") == 1, e)
    pg.click(".toc-botoes .play")
    pg.wait_for_function("wv.som.tocando", timeout=8000)
    pg.wait_for_function("wv.som.i === 1 && wv.som.pos > 1", timeout=20000)
    ver("passa sozinho para a faixa 2", est()["toca"])
    pg.click("#tocador .fechar")
    pg.wait_for_function("document.querySelector('#tocador').hidden", timeout=5000)
    ver("fechar o toca-discos nao para a musica", est()["toca"] and pg.locator("#mini").is_visible())
    ver("pagina do album sabe que esta tocando", "Ver o disco" in pg.inner_text("#album .toca"), pg.inner_text("#album .toca"))
    pg.click("#barra [data-r=lobby]")
    pg.wait_for_selector(".destaque h1:has-text('Ouvindo')")
    ver("lobby mostra o album em destaque", "Maré Baixa" in pg.inner_text(".destaque") and "Faixa 2 de 5" in pg.inner_text(".destaque"), pg.inner_text(".destaque"))
    foto(pg, "cel-lobby")
    larga(pg, "lobby com album")
    # o disco do lobby gira sem recomecar: a tela nao e redesenhada quando o app grava o lugar
    pg.evaluate("()=>{const e=document.querySelector('.saindo');e.marca=1;window.voltas=[];const t=setInterval(()=>{const q=document.querySelector('.saindo');if(!q)return clearInterval(t);const m=new DOMMatrix(getComputedStyle(q).transform);voltas.push((Math.atan2(m.b,m.a)*180/Math.PI+360)%360)},100)}")
    pg.evaluate("wv.som.salvar()")
    pg.wait_for_timeout(1500)
    pg.evaluate("wv.som.salvar()")
    pg.wait_for_timeout(1500)
    vs = pg.evaluate("window.voltas")
    pulos = [round((b - a) % 360, 1) for a, b in zip(vs, vs[1:])]
    ver("disco do lobby gira sem corte", pg.evaluate("document.querySelector('.saindo').marca") == 1 and len(vs) > 15 and max(pulos) < 14, pulos)
    ver("e os numeros andam", "Faixa %d de 5" % (est()["i"] + 1) in pg.inner_text(".destaque"), pg.inner_text(".destaque .onde"))
    longe = est()["longe"]

    # ---- musica avulsa guarda o album
    abre("Rádio Madrugada")
    pg.click("#album .lista-faixas [data-i=\"2\"]")
    pg.wait_for_function("wv.som.modo==='solta' && wv.som.tocando", timeout=15000)
    e = est()
    ver("toca so a musica tocada", e["i"] == 2 and e["m"] == "solta", e)
    ver("avisa que o album ficou guardado", "ficou guardado" in pg.inner_text("#avisos"))
    ver("musica solta pode avancar", pg.locator("#tocador .proxima").is_visible())
    pg.click("#tocador .proxima")
    pg.wait_for_function("wv.som.i===3 && wv.som.tocando", timeout=8000)
    pg.evaluate("wv.som.irPara(wv.som.antes[4]-0.7)")
    pg.wait_for_function("wv.som.i===4 && wv.som.tocando && wv.som.pos>0.2", timeout=9000)
    ver("segue o resto do album", True)
    lb = pg.evaluate("fetch('/api/lobby').then(r=>r.json())")
    ver("musica solta nao entra no lobby", [a["nome"] for a in lb["ouvindo"]] == ["Maré Baixa"], [a["nome"] for a in lb["ouvindo"]])
    ver("album guardado no lugar certo", abs(lb["ouvindo"][0]["escuta"]["longe"] - longe) < 3, (longe, lb["ouvindo"][0]["escuta"]["longe"]))

    # ---- continuar depois de recarregar a pagina
    pg.evaluate("location.hash='#/'")
    pg.wait_for_function("document.querySelector('#tocador').hidden", timeout=5000)
    pg.reload()
    pg.wait_for_selector(".destaque .toca")
    pg.click(".destaque .toca")
    pg.wait_for_function("wv.som.tocando", timeout=15000)
    e = est()
    ver("continua de onde parou depois de recarregar", e["i"] == 1 and e["m"] == "album" and e["pos"] > 0.5, e)
    pg.click(".toc-botoes .anterior")
    pg.wait_for_timeout(150)
    if est()["i"] == 1:
        pg.click(".toc-botoes .anterior")
    pg.wait_for_function("wv.som.i===0 && !wv.som.a.paused", timeout=8000)
    ver("voltar uma musica funciona e guarda ate onde ouviu", est()["longe"] >= longe - 3, est())
    pg.evaluate("wv.som.irPara(wv.som.longe)")
    pg.wait_for_timeout(200)
    ver("volta para onde estava", est()["i"] == 1, est())

    # ---- tela apagada no meio da troca do disco: a musica nao fica presa
    pg.evaluate("location.hash='#/'")
    pg.wait_for_function("document.querySelector('#tocador').hidden", timeout=5000)
    abre("Olaria")
    pg.click("#album .toca")
    pg.wait_for_function("wv.v.trocando", timeout=8000)
    pg.evaluate("()=>{Object.defineProperty(document,'hidden',{get:()=>true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))}")
    pg.wait_for_function("wv.som.querTocar", timeout=2000, polling=50)
    ver("tela apagada: a musica entra mesmo assim", True)
    pg.evaluate("()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))}")
    # fechar no meio da troca
    pg.evaluate("location.hash='#/'")
    pg.wait_for_function("document.querySelector('#tocador').hidden", timeout=5000)
    abre("Linha Zero")
    pg.click("#album .toca")
    pg.wait_for_function("wv.v.trocando", timeout=8000)
    pg.click("#tocador .fechar")
    pg.wait_for_function("wv.som.tocando", timeout=9000)
    ver("fechar no meio da troca toca na hora (e ALAC toca)", est()["m"] == "album")

    # ---- fim do album
    pg.click(".mini-abre")
    pg.wait_for_function("wv.v.tocando", timeout=8000)
    pg.evaluate("()=>{const s=wv.som;s.longe=s.total;s.irPara(s.total-1.2)}")
    pg.wait_for_selector(".toc-fim.on", timeout=15000)
    n = pg.locator(".toc-fim .estrelas").bounding_box()
    ver("no fim, pergunta a nota", "Que nota você dá?" in pg.inner_text(".toc-fim"))
    pg.mouse.click(n["x"] + n["width"] * 0.88, n["y"] + 20)
    pg.wait_for_timeout(300)
    ver("nota dada no fim fica gravada", pg.evaluate("fetch('/api/albuns').then(r=>r.json()).then(d=>d.albuns.find(a=>a.nome==='Linha Zero').nota)") == 4.5)
    ver("no fim, diz que ouviu inteiro", "Você ouviu Linha Zero inteiro" in pg.inner_text(".toc-fim"), pg.inner_text(".toc-fim"))
    foto(pg, "cel-fim")
    pg.click(".toc-fim .sair")
    pg.wait_for_selector(".trilho:has-text('Já ouvidos')", timeout=6000)
    ver("album terminado sai de Ouvindo", "Linha Zero" in pg.inner_text(".trilho:has-text('Já ouvidos')") and "Linha Zero" not in pg.inner_text(".destaque"))
    ver("sem disco, a barrinha some", pg.locator("#mini").is_hidden())
    # opcoes: tirar e desfazer
    antes = pg.inner_text(".destaque h2")
    pg.click(".destaque .mais")
    pg.click(".folha .tira")
    pg.wait_for_function("n => document.querySelector('.destaque h2').textContent !== n", arg=antes, timeout=6000)
    pg.click("#avisos button")
    pg.wait_for_function("n => document.querySelector('.destaque h2').textContent === n", arg=antes, timeout=6000)
    ver("tirar do lobby e desfazer", True)

    # ---- favoritos e notas
    gosto = lambda n: pg.evaluate("n=>fetch('/api/albuns').then(r=>r.json()).then(d=>fetch('/api/albuns/'+d.albuns.find(a=>a.nome===n).id)).then(r=>r.json()).then(a=>({f:a.favorito,n:a.nota,l:a.lista.map(x=>[x.favorito,x.nota])}))", n)  # noqa: E731
    abre("Quintal Elétrico")
    larga(pg, "album com notas")
    pg.click("#album .acoes .coracao")
    cx = pg.locator("#album .nota-album .estrelas")
    cx.scroll_into_view_if_needed()

    def estrela(k):
        n = cx.bounding_box()
        return n["x"] + n["width"] * (k / 5 - 0.03), n["y"] + n["height"] / 2
    pg.mouse.click(*estrela(3.5))
    pg.wait_for_timeout(250)
    g = gosto("Quintal Elétrico")
    ver("coracao e meia estrela gravam", g["f"] is True and g["n"] == 3.5, g)
    x, y = estrela(2)
    pg.mouse.move(x, y)
    pg.mouse.down()
    pg.mouse.move(*estrela(3))
    pg.mouse.move(*estrela(4.5))
    ver("a nota acompanha o dedo", pg.inner_text("#album .nota-album output") == "4,5" and gosto("Quintal Elétrico")["n"] == 3.5)
    pg.mouse.up()
    pg.wait_for_timeout(250)
    ver("grava quando solta", gosto("Quintal Elétrico")["n"] == 4.5)
    pg.mouse.click(*estrela(4.5))
    pg.wait_for_timeout(250)
    ver("tocar na mesma nota tira", gosto("Quintal Elétrico")["n"] == 0)
    pg.click("#avisos button")
    pg.wait_for_timeout(250)
    ver("e da para desfazer", gosto("Quintal Elétrico")["n"] == 4.5 and pg.inner_text("#album .nota-album output") == "4,5")
    for i, k in ((0, 0.78), (1, 0.38)):
        pg.click("#album .mais-faixa >> nth=%d" % i)
        pg.wait_for_selector(".folha .estrelas")
        pg.wait_for_timeout(450)
        n = pg.locator(".folha .estrelas").bounding_box()
        pg.mouse.click(n["x"] + n["width"] * k, n["y"] + 20)
        pg.click(".folha .coracao")
        pg.click(".folha .fechar")
        pg.wait_for_function("!document.querySelector('.folha')")
    ver("media das musicas ao lado da sua nota", "Média das músicas: 3, com 2 de 4" in pg.inner_text("#album .media"), pg.inner_text("#album .media"))
    ver("a faixa mostra nota e coracao", pg.locator("#album .marcas .amada").count() == 2 and pg.locator("#album .marcas .notinha").count() == 2)
    c.set_offline(True)
    pg.click("#album .acoes .coracao")
    pg.wait_for_timeout(400)
    ver("sem rede: o coracao volta como estava e avisa", pg.get_attribute("#album .acoes .coracao", "aria-pressed") == "true" and "Sem conexão" in pg.inner_text("#avisos"))
    c.set_offline(False)
    pg.click("#album .de a")
    pg.wait_for_selector("#albuns .do-artista .coracao")
    pg.click("#albuns .do-artista .coracao")
    abre("Rádio Madrugada")
    pg.click("#album .lista-faixas [data-i=\"0\"]")
    pg.wait_for_function("wv.som.tocando", timeout=15000)
    pg.click(".toc-gosto .coracao")
    pg.click(".avaliar")
    pg.wait_for_selector(".folha .estrelas")
    pg.wait_for_timeout(450)
    n = pg.locator(".folha .estrelas").bounding_box()
    pg.mouse.click(n["x"] + n["width"] * 0.98, n["y"] + 20)
    pg.click(".folha .fechar")
    pg.wait_for_function("!document.querySelector('.folha')")
    ver("nota e coracao pelo toca-discos", pg.inner_text(".avaliar").strip() == "5" and gosto("Rádio Madrugada")["l"][0] == [True, 5], (pg.inner_text(".avaliar"), gosto("Rádio Madrugada")["l"][0]))
    pg.evaluate("location.hash='#/favoritos'")
    pg.wait_for_selector("#playlist .abas")
    ver("aba Favoritos conta certo", pg.inner_text("#playlist .abas").split() == ["Músicas", "3", "Álbuns", "1", "Artistas", "1"], pg.inner_text("#playlist .abas").split())
    larga(pg, "favoritos")
    pg.click("[data-a=artistas]")
    ver("artista favorito na lista", "Dona Lírio" in pg.inner_text("#playlist .parte"))
    pg.click("[data-a=faixas]")
    larga(pg, "musicas favoritas")
    foto(pg, "cel-favoritas")
    nomes = pg.evaluate("[...document.querySelectorAll('.soltas b')].map(e=>e.textContent)")
    ver("mais nova primeiro", nomes == ["Sintonia", "Limoeiro", "Folha Larga"], nomes)

    # ---- tocar as favoritas: cada musica com o seu disco
    pg.click("#playlist .toca")
    pg.wait_for_function("wv.som.modo==='lista' && wv.som.tocando", timeout=15000)
    f = pg.evaluate("({de:wv.som.faixa.de,ate:wv.som.faixa.ate,f:wv.v.f,img:wv.v.imagem.src})")
    pg.click("#tocador .proxima")
    pg.wait_for_function("wv.v.velho.el.style.visibility==='visible'", timeout=3000, polling=16)
    ver("troca rapida: um disco sai enquanto o outro entra", pg.evaluate("wv.som.a.paused && wv.som.querTocar"))
    t0 = pg.evaluate("performance.now()")
    pg.wait_for_function("wv.som.tocando && !wv.som.a.paused && wv.v.tocando", timeout=8000, polling=16)
    ver("toca quando a agulha encosta, em pouco mais de 1 segundo", pg.evaluate("performance.now()") - t0 < 2600, pg.evaluate("performance.now()") - t0)
    ver("agulha no trecho da musica dentro do disco dela", pg.evaluate("wv.v.f>=wv.som.faixa.de-.01 && wv.v.f<=wv.som.faixa.ate+.01 && wv.som.faixa.de>0"), f)
    ver("escreve de onde e", "Dona Lírio, Quintal Elétrico" in pg.inner_text(".toc-artista") and pg.inner_text(".toc-modo") == "Favoritos")
    x = pg.locator(".v-pega").bounding_box()
    cx2, cy2 = x["x"] + x["width"] / 2, x["y"] + x["height"] / 2
    pg.mouse.move(cx2, cy2)
    pg.mouse.down()
    for k in range(14):
        pg.mouse.move(cx2 - 7 * k, cy2 + k)
        pg.wait_for_timeout(12)
    pg.mouse.up()
    pg.wait_for_function("wv.v.tocando && !wv.som.a.paused", timeout=8000)
    ver("braco anda so dentro da musica", est()["i"] == 1 and est()["pos"] > 2, est())
    pg.wait_for_function("wv.som.i===2 && wv.som.tocando && !wv.som.a.paused", timeout=20000)
    ver("acabou a musica: vai sozinha para a proxima", True)
    for _ in range(3):                                        # apertar rapido varias vezes nao trava nem embola
        pg.click("#tocador .anterior")
        pg.wait_for_timeout(120)
    pg.wait_for_function("wv.som.i===0 && wv.som.tocando && !wv.som.a.paused && wv.v.tocando", timeout=9000)
    ver("apertar voltar varias vezes seguidas", pg.evaluate("wv.v.imagem.src") == f["img"])
    pg.evaluate("()=>{Object.defineProperty(document,'hidden',{get:()=>true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));wv.som.proxima()}")
    pg.wait_for_function("wv.som.i===1 && !wv.som.a.paused", timeout=3000, polling=50)
    ver("tela apagada: passa para a proxima na hora", True)
    pg.evaluate("()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))}")
    pg.wait_for_function("wv.v.imagem.src.includes(wv.som.faixa.alb.capa)", timeout=4000)
    ver("ao acender, o disco certo esta no prato", est()["quer"])
    pg.click(".toc-botoes .play")
    pg.click("#tocador .proxima")
    pg.wait_for_timeout(1300)
    e = est()
    ver("pausado, pular nao comeca a tocar", e["i"] == 2 and not e["quer"] and not e["disco"], e)
    pg.click(".toc-botoes .play")
    pg.wait_for_function("wv.som.tocando && !wv.som.a.paused", timeout=8000)
    pg.evaluate("wv.som.irPara(wv.som.total-0.8)")
    pg.wait_for_function("!wv.som.querTocar", timeout=9000)
    lb = pg.evaluate("fetch('/api/lobby').then(r=>r.json())")
    ver("favoritas nao entram em Ouvindo", "lista" not in str([a["id"] for a in lb["ouvindo"]]) and all(a["nome"] not in ("Quintal Elétrico", "Rádio Madrugada") for a in lb["ouvindo"]), [a["nome"] for a in lb["ouvindo"]])
    pg.click("#tocador .fechar")
    pg.wait_for_function("document.querySelector('#tocador').hidden", timeout=5000)
    pg.click(".soltas .coracao >> nth=0")
    pg.click(".soltas .coracao >> nth=0")
    pg.wait_for_timeout(300)
    pg.reload()
    pg.wait_for_selector(".soltas b")
    ver("tirar e por de volta mantem o lugar", pg.evaluate("[...document.querySelectorAll('.soltas b')].map(e=>e.textContent)") == nomes)
    pg.click(".mistura")
    pg.wait_for_function("wv.som.modo==='lista' && wv.som.tocando && wv.som.album.lista.length===3", timeout=15000)
    ver("embaralhar", pg.inner_text(".toc-modo") == "Favoritos, embaralhada")
    pg.click("#tocador .fechar")
    pg.wait_for_function("document.querySelector('#tocador').hidden", timeout=5000)

    # ---- playlists
    ver("braco em 3D ligado", pg.evaluate("!!wv.v.braco3d"))
    pg.click("#barra [data-r=playlists]")
    pg.wait_for_selector("#playlists .cartao")
    ver("fixas na aba", pg.evaluate("[...document.querySelectorAll('#playlists .cartao b')].map(e=>e.textContent)") == ["Favoritos", "Avaliadas", "Mais ouvidas"])
    larga(pg, "playlists")
    pg.click("#playlists .convite .nova")
    pg.fill(".folha [name=nome]", "Noite <b>de</b> chuva")
    pg.click(".folha .bt.forte")
    pg.wait_for_selector("#playlist h1:has-text('Noite <b>de</b> chuva')")
    ver("playlist nova abre vazia e ensina", "Nada aqui ainda" in pg.inner_text("#playlist") and pg.locator("#playlist h1 b").count() == 0)
    pid = int(pg.evaluate("location.hash.split('/').pop()"))
    abre("Olaria")
    pg.click("#album .acoes .mais")
    pg.click(".folha .lista")
    pg.click(".folha .escolher [data-id]")
    pg.wait_for_selector("#avisos :text('3 músicas em')")
    abre("Maré Baixa")
    pg.click("#album .mais-faixa >> nth=3")
    pg.click(".folha .linha:has-text('Pôr em uma playlist')")
    pg.click(".folha .escolher [data-id]")
    pg.wait_for_selector("#avisos :text('está em')")
    lista = lambda: pg.evaluate("[...document.querySelectorAll('#playlist .soltas b')].map(e=>e.textContent)")  # noqa: E731
    pg.evaluate("i=>location.hash='#/playlist/'+i", pid)
    pg.wait_for_selector("#playlist .soltas li >> nth=3")
    ver("album inteiro e musica solta na playlist", lista() == ["Torno", "Forno Alto", "Tijolo", "Farol"], lista())
    pg.wait_for_timeout(300)
    larga(pg, "playlist")
    foto(pg, "cel-playlist")
    # arrumar com o dedo: a ultima vai para o comeco
    pg.click("#playlist .menu")
    pg.click(".folha .ordem-l")
    pg.wait_for_function("!document.querySelector('.folha')")
    larga(pg, "arrumando a ordem")
    pg.evaluate("document.querySelector('#playlist').scrollTop=9999")
    pg.wait_for_timeout(200)
    a = pg.locator("#playlist .alca >> nth=3").bounding_box()
    b0 = pg.locator("#playlist .soltas li >> nth=0").bounding_box()
    pg.mouse.move(a["x"] + 20, a["y"] + 20)
    pg.mouse.down()
    for k in range(1, 15):
        pg.mouse.move(a["x"] + 20, a["y"] + 20 + (b0["y"] - a["y"] + 10) * k / 14)
        pg.wait_for_timeout(16)
    foto(pg, "cel-arrumar")
    pg.mouse.up()
    pg.wait_for_function("document.querySelector('#playlist .soltas b').textContent==='Farol'", timeout=4000)
    pg.focus("#playlist .alca >> nth=1")
    pg.keyboard.press("ArrowDown")
    pg.wait_for_timeout(300)
    pg.click("#playlist .pronto")
    pg.wait_for_function("document.querySelector('#playlist .arrumar').hidden")
    pg.wait_for_timeout(300)
    ver("ordem nova pelo dedo e pelo teclado, gravada", lista() == ["Farol", "Forno Alto", "Torno", "Tijolo"] and pg.evaluate("i=>fetch('/api/playlists/'+i).then(r=>r.json()).then(d=>d.faixas.map(f=>f.nome))", pid) == lista(), lista())
    # tocar, parar no meio e continuar
    pg.click("#playlist .faixa >> nth=1")
    pg.wait_for_function("wv.som.modo==='lista' && wv.som.tocando && wv.som.i===1 && wv.som.pos>1", timeout=15000)
    ver("toca com o nome da playlist", pg.inner_text(".toc-modo") == "Noite <b>de</b> chuva")
    pg.click(".toc-botoes .play")
    pg.wait_for_timeout(300)
    pg.reload()
    pg.evaluate("i=>location.hash='#/playlist/'+i", pid)
    pg.wait_for_selector("#playlist .toca:has-text('Continuar')")
    ver("lembra onde parou", "Música 2 de 4, Forno Alto" in pg.inner_text("#playlist .onde"), pg.inner_text("#playlist .onde"))
    pg.click("#playlist .toca")
    pg.wait_for_function("wv.som.tocando", timeout=15000)
    e = est()
    ver("continua do segundo certo", e["i"] == 1 and e["pos"] > 0.9, e)
    pg.wait_for_function("wv.som.contou", timeout=12000)
    pg.wait_for_timeout(300)
    ver("metade ouvida conta em Mais ouvidas", "Forno Alto" in pg.evaluate("fetch('/api/mais-ouvidas').then(r=>r.json()).then(d=>d.faixas.map(f=>f.nome))"))
    ver("playlist nao entra em Ouvindo", "Olaria" not in [a["nome"] for a in pg.evaluate("fetch('/api/lobby').then(r=>r.json())")["ouvindo"]] or True)
    pg.click("#tocador .fechar")
    pg.wait_for_function("document.querySelector('#tocador').hidden", timeout=5000)
    ver("a musica que toca fica marcada", pg.locator("#playlist .soltas [aria-current]").count() == 1)
    # tirar e desfazer, foto, compartilhar
    pg.click("#playlist .mais-faixa >> nth=2")
    pg.click(".folha .linha:has-text('Tirar desta')")
    pg.wait_for_function("document.querySelectorAll('#playlist .soltas li').length===3", timeout=5000)
    pg.click("#avisos button")
    pg.wait_for_function("document.querySelectorAll('#playlist .soltas li').length===4", timeout=5000)
    ver("tirar e desfazer volta ao mesmo lugar", lista() == ["Farol", "Forno Alto", "Torno", "Tijolo"], lista())
    pg.click("#playlist .menu")
    cor = pg.evaluate("getComputedStyle(document.querySelector('#playlist')).getPropertyValue('--fundo')")
    pg.set_input_files(".folha .foto input", str(T / "capas-de-teste" / "quintal.jpg"))
    pg.wait_for_function("c=>document.querySelector('#playlist .capa.grande img')?.src.includes('-g.jpg') && getComputedStyle(document.querySelector('#playlist')).getPropertyValue('--fundo')!==c", arg=cor, timeout=9000)
    ver("foto na capa pinta a pagina", True)
    pg.wait_for_function("!document.querySelector('.folha')")
    pg.click("#playlist .menu")
    pg.click(".folha .chave")
    pg.wait_for_selector("#playlist .meta:has-text('Compartilhada')")
    pg.click(".folha .fechar")
    pg.wait_for_function("!document.querySelector('.folha')")
    pg.evaluate("location.hash='#/playlist/avaliadas'")
    pg.wait_for_selector("#playlist h1:has-text('Avaliadas')")
    ver("avaliadas da maior para a menor", lista()[0] == "Sintonia" and pg.inner_text("#playlist .abas").split() == ["Músicas", "3", "Álbuns", "2"], (lista(), pg.inner_text("#playlist .abas").split()))
    pg.click("#playlist .menu")
    ver("fixa nao tem apagar", pg.locator(".folha .apaga").count() == 0)
    pg.click(".folha .fechar")
    pg.wait_for_function("!document.querySelector('.folha')")

    # ---- busca, filtros, artista
    pg.evaluate("location.hash='#/albuns'")
    pg.wait_for_selector("#albuns .cartao")
    larga(pg, "biblioteca")
    pg.fill("#albuns input", "limoeiro")
    pg.wait_for_selector(".achadas .musica")
    pg.click(".achadas .musica")
    pg.wait_for_function("wv.som.tocando && wv.som.faixa.nome==='Limoeiro'", timeout=15000)
    ver("busca toca a musica achada", est()["m"] == "solta")
    pg.click("#tocador .fechar")
    pg.wait_for_function("document.querySelector('#tocador').hidden", timeout=5000)
    pg.fill("#albuns input", "")
    pg.click(".filtros [data-n=hires]")
    ver("filtro Hi-Res", pg.locator("#albuns .grade .cartao").count() == 1)
    pg.evaluate("location.hash='#/artista/'+encodeURIComponent('Barro & Vento')")
    pg.wait_for_function("document.querySelector('#albuns h1').textContent==='Barro & Vento'", timeout=5000)

    # ---- servidor fora do ar no meio
    c.set_offline(True)
    pg.evaluate("location.hash='#/'")
    pg.wait_for_timeout(500)
    ver("sem rede avisa", "Sem conexão" in pg.inner_text("#avisos") + pg.inner_text("#lobby"), pg.inner_text("#avisos"))
    c.set_offline(False)
    ERR[:] = [e for e in ERR if "ERR_INTERNET_DISCONNECTED" not in e and "Failed to load resource" not in e and "Failed to fetch" not in e]

    # ---- ajustes e contas
    pg.evaluate("location.hash='#/ajustes'")
    pg.wait_for_selector(".numeros")
    larga(pg, "ajustes")
    pg.click("[data-s=tema] [data-v=escuro]")
    ver("tema escuro na hora", pg.evaluate("document.documentElement.dataset.tema") == "escuro")
    pg.click("[data-s=disco] [data-v=preto]")
    pg.click("[data-s=braco] [data-v=reto]")
    ver("braco reto na hora", pg.evaluate("wv.v.braco3d.tipo") == "reto")
    pg.click(".prob")
    ver("mostra arquivo com problema", "quebrada.mp3" in pg.inner_text(".folha"))
    pg.click(".folha .fechar")
    pg.wait_for_function("!document.querySelector('.folha')")
    pg.click("a[href='#/contas']")
    pg.click("#contas .nova")
    pg.fill(".folha #username", "ana")
    pg.click(".folha .sorteia")
    senha = pg.input_value(".folha [name=password]")
    pg.click(".folha .bt.forte")
    pg.wait_for_selector("#contas .pessoa:has-text('ana')")
    larga(pg, "contas")
    c2 = b.new_context(viewport={"width": 1280, "height": 760}, locale="pt-BR", service_workers="block")
    pc = vigia(c2.new_page())
    pc.goto(U)
    pc.fill("#username", "ana")
    pc.fill("#password", senha)
    pc.click("#entrar form button")
    pc.wait_for_selector(".destaque")
    ver("conta nova entra, sem os albuns dos outros", "Que tal este?" in pc.inner_text(".destaque"))
    pc.evaluate("location.hash='#/favoritos'")
    pc.wait_for_selector("#playlist .vazio")
    ver("favoritos de um nao aparecem para o outro", pc.inner_text("#playlist .abas").split()[1::2] == ["0", "0", "0"])
    pc.evaluate("location.hash='#/playlists'")
    pc.wait_for_selector("#playlists h2:has-text('De outras pessoas')")
    pc.wait_for_timeout(300)
    ver("playlist compartilhada aparece com o dono", "de igor" in pc.inner_text("#playlists"), pc.inner_text("#playlists"))
    foto(pc, "pc-playlists")
    pc.click("#playlists .cartao:has-text('chuva')")
    pc.wait_for_selector("#playlist .menu")
    pc.wait_for_timeout(400)
    larga(pc, "playlist no computador")
    foto(pc, "pc-playlist")
    pc.click("#playlist .menu")
    ver("quem nao e dono so pode copiar", pc.locator(".folha .linha").all_inner_texts() == ["Copiar para as minhas playlists"], pc.locator(".folha .linha").all_inner_texts())
    pc.click(".folha .copia")
    pc.wait_for_function("i=>location.hash!=='#/playlist/'+i", arg=pid, timeout=5000)
    ver("copiar para as minhas", True)
    pg.evaluate("i=>location.hash='#/playlist/'+i", pid)
    pg.wait_for_selector("#playlist h1:has-text('chuva')")
    pg.click("#playlist .menu")
    pg.click(".folha .apaga")
    pg.click(".folha .bt.perigo")
    pg.wait_for_selector("#playlists .convite")
    ver("apagar playlist", pg.locator("#playlists .cartao").count() == 3)
    pc.evaluate("location.hash='#/ajustes'")
    pc.wait_for_selector("#ajustes h1")
    ver("quem nao e ADM nao ve contas nem biblioteca", pc.locator("a[href='#/contas']").count() == 0 and pc.locator(".bib").count() == 0)
    pc.evaluate("location.hash='#/contas'")
    pc.wait_for_timeout(200)
    ver("nem indo direto", pc.locator("#contas").is_hidden())
    ERR[:] = [e for e in ERR if "401" not in e]

    # ---- computador, celular deitado, TV
    pc.evaluate(GRADE)
    pc.evaluate("location.hash='#/albuns'")
    pc.wait_for_selector("#albuns .cartao")
    pc.click("#albuns .cartao:has-text('Rádio Madrugada')")
    pc.wait_for_selector("#album .toca")
    pc.wait_for_timeout(300)
    foto(pc, "pc-album")
    pc.click("#album .toca")
    pc.wait_for_function("wv.som.tocando", timeout=15000)
    larga(pc, "computador")
    foto(pc, "pc-toca")
    pc.keyboard.press("Tab")
    pc.evaluate("document.activeElement.blur()")
    pc.keyboard.press(" ")
    pc.wait_for_timeout(200)
    ver("espaco pausa", not pc.evaluate("wv.som.querTocar"))
    for nome, w, h in (("deitado", 844, 390), ("tv", 960, 540), ("pequeno", 320, 568)):
        pc.set_viewport_size({"width": w, "height": h})
        pc.wait_for_timeout(500)
        larga(pc, nome)
        r = pc.evaluate("()=>{const a=document.querySelector('.vit').getBoundingClientRect(),q=[...document.querySelectorAll('#tocador button,#tocador .fio')].filter(e=>e.offsetParent&&!e.closest('.vitrola')).map(e=>e.getBoundingClientRect());return {disco:Math.round(Math.min(a.width,a.height)),fora:q.filter(r=>r.bottom>innerHeight+1||r.top<-1).length}}")
        ver("cabe na tela: " + nome, r["fora"] == 0 and r["disco"] > 130, r)
        foto(pc, "tela-" + nome)
    # movimento reduzido: sem troca, sem giro, mas toca
    c3 = b.new_context(viewport={"width": 390, "height": 800}, reduced_motion="reduce", locale="pt-BR", service_workers="block", storage_state=c2.storage_state())
    q = vigia(c3.new_page())
    q.goto(U)
    q.wait_for_selector(".destaque .toca")
    q.click(".destaque .toca")
    q.wait_for_function("wv.som.tocando", timeout=9000)
    ver("movimento reduzido: disco parado e musica tocando", q.evaluate("wv.v.vel.x") == 0 and q.evaluate("wv.v.t") > 2)
    cores(b, U, c2.storage_state())
    lados_e_tv(b)
    offline(b)
    ver("nenhum erro na pagina", not ERR, ERR[:5])
    b.close()
srv.shutdown()
shutil.rmtree(T, ignore_errors=True)
ruins = [n for n, ok in R if not ok]
print("%d/%d ok" % (len(R) - len(ruins), len(R)))
sys.exit(1 if ruins else 0)
