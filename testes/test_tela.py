"""Testa as telas no Chrome com som de verdade. Uso: python testes/test_tela.py [pasta-das-fotos]"""
import logging
import os
import shutil
import sys
import tempfile
import threading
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


EST = "({m:wv.som.modo,i:wv.som.i,pos:wv.som.pos,longe:wv.som.longe,quer:wv.som.querTocar,toca:wv.som.tocando,disco:wv.v.tocando,chega:!!wv.v.chegando,h:location.hash})"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=["--autoplay-policy=document-user-activation-required"])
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
    ver("braco nao pula para a frente no modo album", est()["i"] == 0 and est()["pos"] < 6, est())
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
    ver("pagina do album sabe que esta tocando", "Voltar ao toca-discos" in pg.inner_text("#album .toca"), pg.inner_text("#album .toca"))
    pg.click("#barra [data-r=lobby]")
    pg.wait_for_selector(".destaque h1:has-text('Ouvindo')")
    ver("lobby mostra o album em destaque", "Maré Baixa" in pg.inner_text(".destaque") and "Faixa 2 de 5" in pg.inner_text(".destaque"), pg.inner_text(".destaque"))
    foto(pg, "cel-lobby")
    larga(pg, "lobby com album")
    longe = est()["longe"]

    # ---- musica avulsa guarda o album
    abre("Rádio Madrugada")
    pg.click("#album .lista-faixas button >> nth=2")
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
    ver("sem rede avisa", "Sem conexão" in pg.inner_text("#avisos"), pg.inner_text("#avisos"))
    c.set_offline(False)
    ERR[:] = [e for e in ERR if "ERR_INTERNET_DISCONNECTED" not in e and "Failed to load resource" not in e and "Failed to fetch" not in e]

    # ---- ajustes e contas
    pg.evaluate("location.hash='#/ajustes'")
    pg.wait_for_selector(".numeros")
    larga(pg, "ajustes")
    pg.click("[data-s=tema] [data-v=escuro]")
    ver("tema escuro na hora", pg.evaluate("document.documentElement.dataset.tema") == "escuro")
    pg.click("[data-s=disco] [data-v=preto]")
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
    pc.evaluate("location.hash='#/ajustes'")
    pc.wait_for_selector("#ajustes h1")
    ver("quem nao e ADM nao ve contas nem biblioteca", pc.locator("a[href='#/contas']").count() == 0 and pc.locator(".bib").count() == 0)
    pc.evaluate("location.hash='#/contas'")
    pc.wait_for_timeout(200)
    ver("nem indo direto", pc.locator("#contas").is_hidden())
    ERR[:] = [e for e in ERR if "401" not in e]

    # ---- computador, celular deitado, TV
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
    ver("nenhum erro na pagina", not ERR, ERR[:5])
    b.close()
srv.shutdown()
shutil.rmtree(T, ignore_errors=True)
ruins = [n for n, ok in R if not ok]
print("%d/%d ok" % (len(R) - len(ruins), len(R)))
sys.exit(1 if ruins else 0)
