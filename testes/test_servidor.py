"""Testa o servidor com arquivos de audio de verdade. Uso: python testes/test_servidor.py"""
import io
import json
import os
import random
import shutil
import sys
import tempfile
import threading
import time
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path[:0] = [str(AQUI.parent / "servidor"), str(AQUI)]
import app as A  # noqa: E402
import biblioteca as B  # noqa: E402
import cores  # noqa: E402
import musicas  # noqa: E402
from PIL import Image  # noqa: E402

R = []


def ver(nome, cond, extra=""):
    R.append((nome, bool(cond)))
    if not cond:
        print("FALHOU:", nome, extra)


T = Path(tempfile.mkdtemp())
M = musicas.criar(T / "musica", 5)
antes = {str(p): (p.stat().st_mtime_ns, p.stat().st_size) for p in M.rglob("*") if p.is_file()}
ap = A.create_app({"DATA": str(T / "data"), "MUSICA": str(M)})
H = {"X-WV": "1"}


def cli(nome=None, senha="segredo1"):
    c = ap.test_client()
    if nome:
        r = c.post("/api/login", json={"username": nome, "password": senha}, headers=H)
        assert r.status_code == 200, r.json
    return c


def varre():
    ap.varredura.comecar(em_fundo=False)
    return ap.varredura.estado


# ---- contas
c = cli()
ver("sem conta: pede para criar", c.get("/api/state").json["setup_needed"])
ver("sem cabecalho e recusado", c.post("/api/setup", json={"username": "igor", "password": "segredo1"}).status_code == 403)
ver("senha curta", c.post("/api/setup", json={"username": "igor", "password": "123"}, headers=H).status_code == 400)
ver("primeiro acesso cria ADM", c.post("/api/setup", json={"username": "Igor", "password": "segredo1"}, headers=H).json["user"]["is_admin"])
ver("segundo setup e recusado", cli().post("/api/setup", json={"username": "ze", "password": "segredo1"}, headers=H).status_code == 403)
for rota in ("/api/lobby", "/api/albuns", "/api/albuns/1", "/api/som/1", "/api/busca?q=a", "/capas/0123456789abcdef-g.jpg", "/api/admin/users", "/api/admin/biblioteca"):
    ver("sem entrar nao ve " + rota, cli().get(rota).status_code == 401)
ver("ADM cria conta", c.post("/api/admin/users", json={"username": "ana", "password": "segredo2"}, headers=H).status_code == 201)
ver("conta repetida", c.post("/api/admin/users", json={"username": "ANA", "password": "segredo2"}, headers=H).status_code == 409)
ana = cli("ana", "segredo2")
for m, rota in (("get", "/api/admin/users"), ("post", "/api/admin/users"), ("patch", "/api/admin/users/1"), ("delete", "/api/admin/users/1"), ("get", "/api/admin/biblioteca"), ("post", "/api/admin/varrer")):
    ver("quem nao e ADM nao passa: %s %s" % (m, rota), getattr(ana, m)(rota, json={}, headers=H).status_code == 403)
ver("ADM nao se desativa", c.patch("/api/admin/users/1", json={"active": False}, headers=H).status_code == 400)
ver("ADM nao se apaga", c.delete("/api/admin/users/1", json={"confirm": "igor"}, headers=H).status_code == 400)
c.patch("/api/admin/users/2", json={"active": False}, headers=H)
ver("desativada cai na hora", ana.get("/api/lobby").status_code == 401)
c.patch("/api/admin/users/2", json={"active": True, "password": "outra123"}, headers=H)
ana = cli("ana", "outra123")
x = cli()
ver("trava depois de 6 erros", [x.post("/api/login", json={"username": "igor", "password": "x"}, headers=H).status_code for _ in range(7)] == [401] * 6 + [429])
ver("prefs validas", ana.patch("/api/me/prefs", json={"visao": "topo", "som_agulha": False}, headers=H).json == {"visao": "topo", "som_agulha": False})
ver("prefs invalidas", ana.patch("/api/me/prefs", json={"visao": "lado"}, headers=H).status_code == 400)

# ---- biblioteca
e = varre()
ver("varredura sem erro", not e["erro"], e)
ver("arquivo quebrado e avisado, nao derruba", [p["arquivo"] for p in e["problemas"]] == ["quebrada.mp3"], e["problemas"])
ver("a pasta de musicas nao foi tocada", antes == {str(p): (p.stat().st_mtime_ns, p.stat().st_size) for p in M.rglob("*") if p.is_file()})
L = {a["nome"]: a for a in c.get("/api/albuns").json["albuns"]}
ver("9 albuns", len(L) == 9, sorted(L))


def det(nome, quem=c):
    return quem.get("/api/albuns/%d" % L[nome]["id"]).json


def q(nome):
    return [(g["codec"], g["bits"], g["hz"], g["nivel"], g["n"]) for g in det(nome)["qualidade"]]


ver("FLAC 24/96 e Hi-Res", q("Maré Baixa") == [("FLAC", 24, 96000, "hires", 5)], q("Maré Baixa"))
ver("FLAC 24/44,1 e '24 bits'", q("Quintal Elétrico") == [("FLAC", 24, 44100, "24bits", 4)], q("Quintal Elétrico"))
m = det("Rádio Madrugada")["qualidade"][0]
ver("MP3 320", (m["codec"], m["kbps"], m["vbr"], m["bits"], m["nivel"], m["hz"]) == ("MP3", 320, 0, 0, "perda", 44100), m)
m = det("Olaria")["qualidade"]
ver("MP3 de taxa variavel numa linha so", len(m) == 1 and m[0]["vbr"] and m[0]["n"] == 3, m)
m = det("Cidade Submersa")["qualidade"]
ver("M4A com AAC", len(m) == 1 and m[0]["codec"] == "AAC" and m[0]["nivel"] == "perda" and m[0]["kbps"] > 20, m)
ver("M4A com ALAC e sem perda", q("Linha Zero") == [("ALAC", 16, 44100, "cd", 3)], q("Linha Zero"))
ver("misto mostra os dois", q("Misto Quente") == [("FLAC", 16, 44100, "cd", 2), ("MP3", 0, 44100, "perda", 1)], q("Misto Quente"))
ver("misto vale pelo pior", L["Misto Quente"]["nivel"] == "perda")
b = det("Céu de Barro")
ver("Bandcamp sem etiqueta: ordem certa", [f["nome"] for f in b["lista"]] == ["Zunido", "Poeira", "Abertura do Rio", "Mandacaru"], [f["nome"] for f in b["lista"]])
ver("Bandcamp sem etiqueta: artista", b["artista"] == "Vale Sonoro" and b["lista"][0]["artista"] == "Vale Sonoro", b["artista"])
s = det("Serra Dupla")
ver("dois CDs viram um album", [(f["disco"], f["nome"]) for f in s["lista"]] == [(1, "Subida"), (2, "Mirante")] and s["discos"] == 2, s["lista"])
ver("capas: pasta, dentro e nenhuma", all(L[n]["capa"] for n in ("Maré Baixa", "Quintal Elétrico", "Rádio Madrugada", "Cidade Submersa")) and not L["Misto Quente"]["capa"], {k: v["capa"] for k, v in L.items()})
r = c.get("/capas/%s-g.jpg" % L["Maré Baixa"]["capa"])
ver("capa abre", r.status_code == 200 and Image.open(io.BytesIO(r.data)).size == (900, 900))
ver("capa: nome estranho e recusado", c.get("/capas/..%2fwaveviwer.db").status_code == 404)
niv = B.nivel
ver("regra do Hi-Res", [niv("FLAC", 24, 96000), niv("FLAC", 24, 88200), niv("FLAC", 16, 96000), niv("FLAC", 16, 44100), niv("ALAC", 24, 192000), niv("WAV", 32, 48000), niv("MP3", 0, 48000)] == ["hires", "24bits", "cd", "cd", "hires", "24bits", "perda"])

# ---- busca
ver("busca sem acento", [f["nome"] for f in c.get("/api/busca?q=tres manha").json["faixas"]] == ["Três da Manhã"])
ver("busca com % nao vira curinga", c.get("/api/busca?q=%25").json["faixas"] == [])
ver("busca vazia", c.get("/api/busca?q=").json["faixas"] == [])

# ---- som
f = det("Maré Baixa")["lista"][0]
r = c.get("/api/som/%d" % f["id"], headers={"Range": "bytes=100-299"})
orig = next(M.glob("Cais*/*/01*")).read_bytes()
ver("som por pedacos (Range)", r.status_code == 206 and r.data == orig[100:300] and r.mimetype == "audio/flac", r.status_code)
r = c.get("/api/som/%d" % det("Linha Zero")["lista"][0]["id"])
ver("ALAC sai como FLAC", r.status_code == 200 and r.data[:4] == b"fLaC" and r.mimetype == "audio/flac")
r2 = c.get("/api/som/%d" % det("Linha Zero")["lista"][0]["id"], headers={"Range": "bytes=0-3"})
ver("ALAC convertido aceita pedacos", r2.status_code == 206 and r2.data == b"fLaC")
ver("uma conversao so", len(list((T / "data/convertidas").iterdir())) == 1)
ver("musica que nao existe", c.get("/api/som/9999").status_code == 404)

# ---- ouvir album
al = det("Rádio Madrugada")
aid, fs = al["id"], al["lista"]
tot = sum(x["duracao"] for x in fs)
put = lambda q, **k: q.put("/api/escutas/%d" % aid, json=k, headers=H)  # noqa: E731
r = put(c, faixa=fs[2]["id"], pos=3, longe=fs[0]["duracao"] + fs[1]["duracao"] + 3).json
ver("guarda onde parou", r["indice"] == 2 and r["pos"] == 3 and r["no_lobby"], r)
lb = c.get("/api/lobby").json
ver("aparece no lobby", [a["id"] for a in lb["ouvindo"]] == [aid] and lb["ouvindo"][0]["escuta"]["faixa_nome"] == "Ondas Curtas", lb["ouvindo"])
ver("a escuta de um nao aparece para o outro", ana.get("/api/lobby").json["ouvindo"] == [] and det("Rádio Madrugada", ana)["escuta"] is None)
r = put(c, faixa=fs[0]["id"], pos=1, longe=1).json
ver("voltar nao diminui ate onde ouviu", r["indice"] == 0 and r["longe"] > fs[0]["duracao"] * 2, r)
ver("faixa de outro album e recusada", put(c, faixa=f["id"], pos=0, longe=0).status_code == 400)
ver("posicao invalida", put(c, faixa=fs[0]["id"], pos=-1, longe=0).status_code == 400 and put(c, faixa=fs[0]["id"], pos="1", longe=0).status_code == 400 and put(c, faixa=fs[0]["id"], pos=True, longe=0).status_code == 400)
ver("nao da para terminar sem ouvir", put(c, faixa=fs[-1]["id"], pos=1, longe=2, terminou=True).status_code == 400 if tot > 22 else True, tot)
r = put(c, faixa=fs[-1]["id"], pos=fs[-1]["duracao"], longe=tot, terminou=True).json
ver("terminou sai do lobby e conta", r["vezes"] == 1 and not r["no_lobby"], r)
lb = c.get("/api/lobby").json
ver("vai para os ja ouvidos", lb["ouvindo"] == [] and [a["id"] for a in lb["ouvidos"]] == [aid])
r = put(c, faixa=fs[0]["id"], pos=2, longe=2).json
ver("ouvir de novo comeca do zero e mantem a conta", r["longe"] == 2 and r["vezes"] == 1 and r["no_lobby"], r)
c.delete("/api/escutas/%d" % aid, headers=H)
ver("tirar do lobby nao apaga que ja ouviu", c.get("/api/lobby").json["ouvindo"] == [] and det("Rádio Madrugada")["escuta"]["vezes"] == 1)
put(c, faixa=fs[1]["id"], pos=2, longe=9)
r = put(c, faixa=fs[0]["id"], pos=0, longe=0, recomeca=True).json
ver("recomecar zera", r["longe"] == 0 and r["indice"] == 0, r)
r = put(c, faixa=fs[3]["id"], pos=2.5, longe=30).json

# ---- favoritos e notas
fav = lambda q, t, a, sim=True, **k: q.put("/api/favoritos", json=dict(tipo=t, alvo=a, sim=sim, **k), headers=H)  # noqa: E731
nota = lambda q, t, a, n: q.put("/api/notas", json={"tipo": t, "alvo": a, "nota": n}, headers=H)  # noqa: E731
mb = det("Maré Baixa")
ver("comeca sem favorito e sem nota", mb["favorito"] is False and mb["nota"] == 0 and mb["artista_favorito"] is False and not any(f["favorito"] or f["nota"] for f in mb["lista"]))
ver("favoritar album, musica e artista", all(r.status_code == 200 for r in (fav(c, "album", mb["id"]), fav(c, "faixa", mb["lista"][1]["id"]), fav(c, "faixa", fs[2]["id"]), fav(c, "artista", "OS INSONES"))))
fav(c, "album", mb["id"])
ver("nota com meia estrela", nota(c, "album", mb["id"], 4.5).json == {"nota": 4.5} and nota(c, "faixa", mb["lista"][1]["id"], 0.5).status_code == 200)
mb = det("Maré Baixa")
ver("album mostra tudo", mb["favorito"] and mb["nota"] == 4.5 and mb["lista"][1]["favorito"] and mb["lista"][1]["nota"] == 0.5 and not mb["lista"][0]["favorito"], mb["nota"])
nota(c, "album", mb["id"], 3)
ver("nota nova substitui a antiga", det("Maré Baixa")["nota"] == 3)
for ruim in (5.5, -1, 0.3, 4.25, "5", True, None, float("inf")):
    ver("nota recusada: %r" % (ruim,), nota(c, "album", mb["id"], ruim).status_code == 400)
ver("alvo que nao existe", fav(c, "album", 9999).status_code == 404 and nota(c, "faixa", 9999, 3).status_code == 404 and fav(c, "artista", "Ninguem").status_code == 404)
ver("pedido torto", fav(c, "genero", 1).status_code == 400 and fav(c, "album", "1").status_code == 400 and nota(c, "artista", "Os Insones", 3).status_code == 400 and fav(c, "album", mb["id"], sim=None).status_code == 400)
v = c.get("/api/favoritos").json
ver("lista: mais nova primeiro", [f["nome"] for f in v["faixas"]] == ["Ondas Curtas", mb["lista"][1]["nome"]] and [a["nome"] for a in v["albuns"]] == ["Maré Baixa"] and v["artistas"][0]["nome"] == "Os Insones" and v["artistas"][0]["albuns"] == 1, v["artistas"])
f0 = v["faixas"][0]
ver("sabe o lugar da musica no disco", 0 < f0["de"] < f0["ate"] < 1 and len(v["discos"][str(f0["album"])]["cortes"]) == 5 and abs(f0["de"] - sum(x["duracao"] for x in fs[:2]) / tot) < 0.001, (f0["de"], f0["ate"]))
outro = ana.get("/api/favoritos").json
ver("a outra conta nao ve nada disso", outro["albuns"] == outro["faixas"] == outro["artistas"] == [] and det("Maré Baixa", ana)["nota"] == 0 and not det("Maré Baixa", ana)["favorito"] and ana.get("/api/albuns").json["artistas"] == [])
nota(ana, "album", mb["id"], 1)
ver("a nota de uma nao muda a da outra", det("Maré Baixa")["nota"] == 3)
ver("sem entrar nao marca", fav(cli(), "album", mb["id"]).status_code == 401 and nota(cli(), "album", mb["id"], 3).status_code == 401 and cli().get("/api/favoritos").status_code == 401)
q0 = v["faixas"][1]["quando"]
fav(c, "faixa", mb["lista"][1]["id"], sim=False)
ver("tirar dos favoritos", len(c.get("/api/favoritos").json["faixas"]) == 1)
fav(c, "faixa", mb["lista"][1]["id"], quando=q0)
ver("desfazer devolve ao mesmo lugar", [f["nome"] for f in c.get("/api/favoritos").json["faixas"]] == ["Ondas Curtas", mb["lista"][1]["nome"]])
nota(c, "faixa", mb["lista"][1]["id"], 0)
ver("nota zero tira a nota", det("Maré Baixa")["lista"][1]["nota"] == 0)
al2 = {a["nome"]: a for a in c.get("/api/albuns").json["albuns"]}
ver("biblioteca traz nota e favorito", al2["Maré Baixa"]["nota"] == 3 and al2["Maré Baixa"]["favorito"] and not al2["Olaria"]["favorito"] and c.get("/api/albuns").json["artistas"] == ["os insones"])

# ---- mudancas na pasta
ids = {n: a["id"] for n, a in L.items()}
e = varre()
ver("segunda varredura nao le nada de novo", {a["nome"]: a["id"] for a in c.get("/api/albuns").json["albuns"]} == ids and not e["erro"])
shutil.move(str(M / "Os Insones"), str(M / "Insones, Os"))
varre()
r = det("Rádio Madrugada")
ver("pasta renomeada mantem o album e onde parou", r["id"] == aid and r["escuta"]["indice"] == 3 and r["escuta"]["pos"] == 2.5, r["escuta"])
from mutagen.flac import FLAC  # noqa: E402
for p in sorted((M / "Vale Sonoro - Céu de Barro").glob("*.flac")):           # o Picard arrumou as etiquetas
    t = FLAC(p)
    t["title"], t["album"], t["albumartist"], t["artist"], t["tracknumber"] = p.stem.split(" - ")[2][3:] + "!", "Céu de Barro (Remaster)", "Vale Sonoro", "Vale Sonoro", p.stem.split(" - ")[2][:2]
    t.save()
varre()
L2 = {a["nome"]: a["id"] for a in c.get("/api/albuns").json["albuns"]}
ver("favoritos sobrevivem a pasta renomeada", [f["nome"] for f in c.get("/api/favoritos").json["faixas"]] == ["Ondas Curtas", mb["lista"][1]["nome"]])
ver("etiqueta nova mantem o id do album", L2.get("Céu de Barro (Remaster)") == ids["Céu de Barro"] and "Céu de Barro" not in L2, L2)
shutil.move(str(M / "Lina Prado"), str(T / "fora"))
varre()
ver("album apagado some", ids["Cidade Submersa"] not in {a["id"] for a in c.get("/api/albuns").json["albuns"]} and c.get("/api/albuns/%d" % ids["Cidade Submersa"]).status_code == 404)
shutil.move(str(T / "fora"), str(M / "Lina Prado"))
varre()
ver("voltou com o mesmo id", ids["Cidade Submersa"] in {a["id"] for a in c.get("/api/albuns").json["albuns"]})
# sumiu ha mais de 60 dias: o que tem favorito ou nota fica guardado, o resto sai do banco
import sqlite3  # noqa: E402
cid = c.get("/api/albuns/%d" % ids["Cidade Submersa"]).json
nota(c, "faixa", cid["lista"][0]["id"], 5)
shutil.move(str(M / "Lina Prado"), str(T / "fora"))
varre()
ver("favorito de album que sumiu nao quebra a lista", c.get("/api/favoritos").status_code == 200)
k = sqlite3.connect(str(T / "data/waveviwer.db"))
k.execute("UPDATE faixas SET sumiu=? WHERE sumiu>0", (time.time() - 70 * 86400,))
k.commit()
varre()
ver("limpeza guarda so o que tem nota", [r[0] for r in k.execute("SELECT id FROM faixas WHERE sumiu>0")] == [cid["lista"][0]["id"]])
k.close()
shutil.move(str(T / "fora"), str(M / "Lina Prado"))
varre()
volta = c.get("/api/albuns/%d" % ids["Cidade Submersa"])
ver("voltou com a nota", volta.status_code == 200 and volta.json["lista"][0]["nota"] == 5 and len(volta.json["lista"]) == 4, volta.json)
os.rename(M, T / "desmontada")
M.mkdir()
e = varre()
ver("pasta vazia (disco desligado) nao apaga a biblioteca", "vazia" in e["erro"] and len(c.get("/api/albuns").json["albuns"]) == 9, e)
M.rmdir()
e = varre()
ver("pasta sumida avisa", "pasta" in e["erro"] and len(c.get("/api/albuns").json["albuns"]) == 9, e)
os.rename(T / "desmontada", M)
varre()


# ---- agrupar: casos dificeis, sem arquivo
def fx(i, rel, album="", aa="", art="", d=1, n=0, codec="FLAC", junta=False):
    return {"id": i, "rel": rel, "nome": "x", "artista": art, "disco": d, "n": n, "codec": codec, "bits": 16, "hz": 44100, "kbps": 900, "vbr": 0, "nivel": "cd", "duracao": 10, "et": {"album": album, "albumartista": aa, "ano": 0, "genero": "", "junta": junta}}


g = B.agrupar([fx(1, "a/FLAC/1.flac", "Um", "Z", n=1), fx(2, "a/FLAC/2.flac", "Um", "Z", n=2), fx(3, "a/MP3/1.mp3", "Um", "Z", n=1, codec="MP3"), fx(4, "a/MP3/2.mp3", "Um", "Z", n=2, codec="MP3")])
ver("copia FLAC e copia MP3 sao dois albuns", sorted(sorted(f["id"] for f in x) for x in g) == [[1, 2], [3, 4]], g)
g = B.agrupar([fx(1, "todas/1.mp3", "Greatest Hits", "", "Um", n=1), fx(2, "todas/2.mp3", "Greatest Hits", "", "Um", n=2), fx(3, "todas/3.mp3", "Greatest Hits", "", "Dois", n=1)])
ver("Greatest Hits de artistas diferentes na mesma pasta", sorted(sorted(f["id"] for f in x) for x in g) == [[1, 2], [3]])
g = B.agrupar([fx(1, "col/1.mp3", "Trilha", "", "Um", n=1, junta=True), fx(2, "col/2.mp3", "Trilha", "", "Dois", n=2, junta=True), fx(3, "col/3.mp3", "Trilha", "", "Dois", n=3)])
ver("coletanea fica junta", len(g) == 1 and B.ficha(g[0])["artista"] == "Vários artistas", [len(x) for x in g])
ver("nomes de arquivo", [B._do_nome(x) for x in ("01 Titulo.mp3", "1-03 - Titulo.mp3", "07. 99 Luas.mp3", "1979.mp3", "A - B - 02 C - D.flac")] == [{"n": 1, "nome": "Titulo"}, {"n": 3, "nome": "Titulo", "disco": 1}, {"n": 7, "nome": "99 Luas"}, {"nome": "1979"}, {"artista": "A", "album": "B", "n": 2, "nome": "C - D"}],
    [B._do_nome(x) for x in ("01 Titulo.mp3", "1-03 - Titulo.mp3", "07. 99 Luas.mp3", "1979.mp3", "A - B - 02 C - D.flac")])
ver("nomes de pasta", B._da_pasta("Artista - Album (2019) [FLAC 24-96]") == {"artista": "Artista", "album": "Album", "ano": 2019} and B._da_pasta("Fulano/1994 - Disco") == {"artista": "Fulano", "album": "Disco", "ano": 1994}, B._da_pasta("Fulano/1994 - Disco"))

# ---- cores: leitura garantida em qualquer capa
random.seed(4)
rgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))  # noqa: E731
pior = [99, 99, 99, 99]
for k in range(500):
    im = Image.new("RGB", (40, 40), tuple(random.randrange(256) for _ in range(3)))
    for _ in range(random.randrange(5)):
        x, y = random.randrange(30), random.randrange(30)
        im.paste(tuple(random.randrange(256) for _ in range(3)), (x, y, x + random.randrange(4, 30), y + random.randrange(4, 30)))
    p = cores.da_imagem(im) if k % 5 else cores.do_nome(str(k))
    v = [cores.contraste(rgb(p[a]), rgb(p[b])) for a, b in (("texto", "fundo"), ("texto2", "fundo"), ("no_forte", "forte"), ("forte", "fundo"))]
    pior = [min(a, b) for a, b in zip(pior, v)]
ver("contraste em 500 capas: texto 7, secundario 4,5, botao 4,5, destaque 3", pior[0] >= 7 and pior[1] >= 4.5 and pior[2] >= 4.5 and pior[3] >= 3, [round(x, 2) for x in pior])

# ---- varias pessoas ao mesmo tempo
erros = []


def bate(quem):
    try:
        for i in range(15):
            r = quem.put("/api/escutas/%d" % aid, json={"faixa": fs[i % 5]["id"], "pos": i / 10, "longe": i}, headers=H)
            if r.status_code != 200 or quem.get("/api/lobby").status_code != 200:
                erros.append(r.status_code)
    except Exception as ex:
        erros.append(repr(ex))


ts = [threading.Thread(target=bate, args=(cli("ana", "outra123") if i % 2 else c.__class__(ap) if False else cli("ana", "outra123"),)) for i in range(6)]
[t.start() for t in ts]
varre()
[t.join() for t in ts]
ver("seis aparelhos gravando durante a varredura", not erros, erros[:3])
ver("ADM apaga conta e tudo dela", c.delete("/api/admin/users/2", json={"confirm": "ana"}, headers=H).json["ok"] and ana.get("/api/lobby").status_code == 401)
i = c.get("/api/admin/biblioteca").json
ver("resumo da biblioteca", i["albuns"] == 9 and i["niveis"]["hires"] == 1 and i["faixas"] == 34, {k: i[k] for k in ("albuns", "faixas", "niveis")})
shutil.rmtree(T)
ruins = [n for n, ok in R if not ok]
print("%d/%d ok" % (len(R) - len(ruins), len(R)))
sys.exit(1 if ruins else 0)
