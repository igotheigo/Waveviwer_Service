"""Testa o servidor com arquivos de audio de verdade. Uso: python testes/test_servidor.py"""
import io
import json
import os
import random
import re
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
marcas = []
for _ in range(2):
    marcas.append([c.get("/api/som/%d%s" % (det(n)["lista"][0]["id"], q1), headers={"Range": "bytes=0-9"}).headers["ETag"] for n, q1 in (("Linha Zero", ""), ("Linha Zero", "?leve=1"), ("Maré Baixa", "?leve=1"))])
    time.sleep(1.1)
ver("arquivo convertido tem sempre a mesma marca", marcas[0] == marcas[1] and len(set(marcas[0])) == 3, marcas)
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

# ---- playlists
pl = lambda q, m, r="", **k: getattr(q, m)("/api/playlists" + r, json=k, headers=H)  # noqa: E731
v = c.get("/api/playlists").json
ver("as tres fixas sempre existem", [(p["id"], p["nome"]) for p in v["fixas"]] == [("favoritos", "Favoritos"), ("avaliadas", "Avaliadas"), ("mais-ouvidas", "Mais ouvidas")] and v["minhas"] == [] and v["fixas"][0]["n"] == 4, v["fixas"])
ver("fixa nao se apaga nem se muda", all(getattr(c, m)("/api/playlists/favoritos", json={"nome": "x"}, headers=H).status_code in (404, 405) for m in ("delete", "patch")))
r = pl(c, "post", nome="  Noite   de  chuva ", faixas=[fs[0]["id"], fs[1]["id"], fs[0]["id"]])
P = r.json["id"]
ver("criar ja com musicas, sem repetir", r.status_code == 201 and r.json["nome"] == "Noite de chuva" and r.json["novas"] == 2, r.json)
ver("nome invalido", all(pl(c, "post", nome=n).status_code == 400 for n in ("", "   ", "a" * 81, None, 5)))
r = pl(c, "post", "/%d/faixas" % P, album=mb["id"]).json
ver("por album inteiro", len(r["novas"]) == 5 and r["ja"] == 0, r)
r = pl(c, "post", "/%d/faixas" % P, faixas=[fs[1]["id"], fs[4]["id"]]).json
ver("o que ja esta nao entra de novo", r["novas"] == [fs[4]["id"]] and r["ja"] == 1, r)
ver("musica que nao existe", pl(c, "post", "/%d/faixas" % P, faixas=[99999]).status_code == 404 and pl(c, "post", "/%d/faixas" % P, faixas="1").status_code == 400)
d = c.get("/api/playlists/%d" % P).json
idsp = [f["id"] for f in d["faixas"]]
ver("na ordem em que entrou, com o disco de cada uma", idsp == [fs[0]["id"], fs[1]["id"]] + [f["id"] for f in mb["lista"]] + [fs[4]["id"]] and str(mb["id"]) in d["discos"] and d["faixas"][3]["de"] > 0 and d["n"] == 8 and len(d["capas"]) == 2, idsp)
nova = idsp[::-1]
ver("mudar a ordem", pl(c, "patch", "/%d" % P, ordem=nova).status_code == 200 and [f["id"] for f in c.get("/api/playlists/%d" % P).json["faixas"]] == nova)
ver("ordem torta nao entra", all(pl(c, "patch", "/%d" % P, ordem=o).status_code == 409 for o in (nova + [f["id"]], nova[:1] * 2, "x", [True])) and [f["id"] for f in c.get("/api/playlists/%d" % P).json["faixas"]] == nova)
pl(c, "delete", "/%d/faixas" % P, faixas=[nova[0]])
ver("tirar musica", [f["id"] for f in c.get("/api/playlists/%d" % P).json["faixas"]] == nova[1:])
ver("privada: a outra conta nem sabe que existe", ana.get("/api/playlists/%d" % P).status_code == 404 and ana.get("/api/playlists").json["outras"] == [] and pl(ana, "delete", "/%d" % P).status_code == 404 and pl(ana, "patch", "/%d" % P, nome="x").status_code == 404)
pl(c, "patch", "/%d" % P, publica=True, nome="Chuva")
v = ana.get("/api/playlists").json["outras"]
ver("compartilhada: a outra ve de quem e e ouve", [(p["nome"], p["dono"], p["minha"]) for p in v] == [("Chuva", "igor", False)] and len(ana.get("/api/playlists/%d" % P).json["faixas"]) == 7, v)
ver("mas nao mexe", all(x.status_code == 403 for x in (pl(ana, "patch", "/%d" % P, nome="x"), pl(ana, "delete", "/%d" % P), pl(ana, "post", "/%d/faixas" % P, faixas=[fs[0]["id"]]), pl(ana, "delete", "/%d/faixas" % P, faixas=[nova[1]]), ana.put("/api/playlists/%d/foto" % P, data=b"x", headers=H))))
ver("coracao e nota na lista sao de quem olha", not any(f["favorito"] or f["nota"] for f in ana.get("/api/playlists/%d" % P).json["faixas"]) and any(f["favorito"] for f in c.get("/api/playlists/%d" % P).json["faixas"]))
onde = lambda q, k, **j: q.put("/api/onde/%s" % k, json=j, headers=H)  # noqa: E731
onde(c, P, faixa=nova[2], pos=3.5)
onde(ana, P, faixa=nova[4], pos=1)
onde(c, "favoritos", faixa=fs[2]["id"], pos=2)
ver("cada um tem o proprio lugar na lista", c.get("/api/playlists/%d" % P).json["onde"] == {"faixa": nova[2], "pos": 3.5} and ana.get("/api/playlists/%d" % P).json["onde"]["faixa"] == nova[4] and c.get("/api/favoritos").json["onde"]["pos"] == 2)
onde(c, P)
ver("chegou ao fim: esquece o lugar", c.get("/api/playlists/%d" % P).json["onde"] is None)
ver("lugar invalido", onde(c, "xx", faixa=1, pos=0).status_code == 404 and onde(c, P, faixa=1, pos=-1).status_code == 400 and onde(c, 9999, faixa=1, pos=0).status_code == 404)
im = Image.new("RGB", (3000, 1500), "#208040")
ex = Image.Exif()
ex[0x0110] = "Celular Secreto"
bio = io.BytesIO()
im.save(bio, "JPEG", exif=ex, quality=95)
r = c.put("/api/playlists/%d/foto" % P, data=bio.getvalue() + b"\0" * 200000, headers=H)
g1 = c.get("/capas/%s-g.jpg" % r.json.get("foto", "x"))
ver("foto propria: aceita, reduz e limpa os dados da camera", r.status_code == 200 and Image.open(io.BytesIO(g1.data)).size == (1200, 600) and b"Celular Secreto" not in g1.data and c.get("/api/playlists/%d" % P).json["cores"]["fundo"], r.json)
ver("foto que nao e imagem", c.put("/api/playlists/%d/foto" % P, data=b"<svg onload=alert(1)>", headers=H).status_code == 400)
ver("foto grande demais", c.put("/api/playlists/%d/foto" % P, data=b"x" * (13 * 1024 * 1024), headers=H).status_code == 413)
ver("os outros pedidos continuam com limite pequeno", c.post("/api/playlists", data=b"x" * 100000, headers=dict(H, **{"Content-Type": "application/json"})).status_code in (400, 413))
c.delete("/api/playlists/%d/foto" % P, headers=H)
ver("tirar a foto volta para o mosaico", c.get("/api/playlists/%d" % P).json["foto"] == "")
nota(c, "faixa", fs[1]["id"], 2)
nota(c, "faixa", fs[3]["id"], 5)
v = c.get("/api/avaliadas").json
ver("avaliadas: da maior nota para a menor, musicas e albuns", [f["nota"] for f in v["faixas"]] == [5, 2] and [(a["nome"], a["nota"]) for a in v["albuns"]] == [("Maré Baixa", 3)], ([f["nota"] for f in v["faixas"]], v["albuns"]))
for i, k in ((0, 1), (1, 3), (2, 2)):
    for _ in range(k):
        c.post("/api/tocadas", json={"faixa": fs[i]["id"]}, headers=H)
v = c.get("/api/mais-ouvidas").json["faixas"]
ver("mais ouvidas em ordem", [(f["nome"], f["vezes"]) for f in v] == [(fs[1]["nome"], 3), (fs[2]["nome"], 2), (fs[0]["nome"], 1)] and ana.get("/api/mais-ouvidas").json["faixas"] == [] and c.post("/api/tocadas", json={"faixa": 99999}, headers=H).status_code == 404)
ver("sem entrar nao ve playlist", all(cli().get(x).status_code == 401 for x in ("/api/playlists", "/api/playlists/%d" % P, "/api/avaliadas", "/api/mais-ouvidas")))
P2 = pl(c, "post", nome="Some junto", faixas=[det("Cidade Submersa")["lista"][2]["id"]]).json["id"]
PA = pl(ana, "post", nome="Da Ana", faixas=[fs[0]["id"]]).json["id"]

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
ver("limpeza guarda o que tem nota e o que esta em playlist", [r[0] for r in k.execute("SELECT id FROM faixas WHERE sumiu>0 ORDER BY id")] == sorted([cid["lista"][0]["id"], cid["lista"][2]["id"]]))
ver("musica que sumiu some da playlist sem quebrar", c.get("/api/playlists/%d" % P2).json["n"] == 0 and c.get("/api/playlists/%d" % P2).json["faixas"] == [])
k.close()
shutil.move(str(T / "fora"), str(M / "Lina Prado"))
varre()
volta = c.get("/api/albuns/%d" % ids["Cidade Submersa"])
ver("e volta para a playlist", c.get("/api/playlists/%d" % P2).json["n"] == 1)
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
def fx(i, rel, album="", aa="", art="", d=1, n=0, codec="FLAC", junta=False, nome="", ano=0):
    return {"id": i, "rel": rel, "nome": nome or "x%d" % n, "artista": art, "disco": d, "n": n, "codec": codec, "bits": 16, "hz": 44100, "kbps": 900, "vbr": 0, "nivel": "cd", "duracao": 10, "et": {"album": album, "albumartista": aa, "ano": ano, "genero": "", "junta": junta}}


g = B.agrupar([fx(1, "a/FLAC/1.flac", "Um", "Z", n=1), fx(2, "a/FLAC/2.flac", "Um", "Z", n=2), fx(3, "a/MP3/1.mp3", "Um", "Z", n=1, codec="MP3"), fx(4, "a/MP3/2.mp3", "Um", "Z", n=2, codec="MP3")])
ver("copia FLAC e copia MP3 sao dois albuns", sorted(sorted(f["id"] for f in x) for x in g) == [[1, 2], [3, 4]], g)
g = B.agrupar([fx(1, "todas/1.mp3", "Greatest Hits", "", "Um", n=1), fx(2, "todas/2.mp3", "Greatest Hits", "", "Um", n=2), fx(3, "todas/3.mp3", "Greatest Hits", "", "Dois", n=1)])
ver("Greatest Hits de artistas diferentes na mesma pasta", sorted(sorted(f["id"] for f in x) for x in g) == [[1, 2], [3]])
g = B.agrupar([fx(1, "col/1.mp3", "Trilha", "", "Um", n=1, junta=True), fx(2, "col/2.mp3", "Trilha", "", "Dois", n=2, junta=True), fx(3, "col/3.mp3", "Trilha", "", "Dois", n=3)])
ver("coletanea fica junta", len(g) == 1 and B.ficha(g[0])["artista"] == "Vários artistas", [len(x) for x in g])

# o caso do Igor: Demon Days, um convidado por faixa, aparecia como 4 albuns
CONV = ["Gorillaz", "Gorillaz", "Gorillaz", "Gorillaz", "Gorillaz feat. Neneh Cherry", "Gorillaz, De La Soul", "Gorillaz", "Gorillaz & Ike Turner", "Gorillaz; MF DOOM", "Gorillaz", "Gorillaz", "Shaun Ryder/Gorillaz"]


def dd(pasta=lambda i, a: "Gorillaz/Demon Days", aa=lambda a: "Gorillaz", n=lambda i: i + 1):
    return B.agrupar([fx(i, "%s/%02d.flac" % (pasta(i, a), i), "Demon Days", aa(a), a, n=n(i), nome="m%d" % i, ano=2005) for i, a in enumerate(CONV)])


def um(g):
    return len(g) == 1 and len(g[0]) == 12 and B.ficha(g[0])["artista"] == "Gorillaz"


for nome, g in {"etiquetas certas": dd(), "numero repetido": dd(n=lambda i: max(i, 1)), "sem numero": dd(n=lambda i: 0), "todas com numero 1": dd(n=lambda i: 1),
                "sem artista do album": dd(aa=lambda a: ""), "sem artista do album e numero repetido": dd(aa=lambda a: "", n=lambda i: max(i, 1)),
                "convidado como artista do album": dd(aa=lambda a: a), "uma pasta por artista": dd(lambda i, a: a.replace("/", "_") + "/Demon Days"),
                "uma pasta por artista e numero repetido": dd(lambda i, a: a.replace("/", "_") + "/Demon Days", n=lambda i: max(i, 1)),
                "uma pasta por artista, sem artista do album": dd(lambda i, a: a.replace("/", "_") + "/Demon Days", aa=lambda a: "", n=lambda i: max(i, 1)),
                "convidados com numero 1, cada um na sua pasta": dd(lambda i, a: a.replace("/", "_") + "/Demon Days", n=lambda i: i + 1 if CONV[i] == "Gorillaz" else 1)}.items():
    ver("Demon Days e um album so: " + nome, um(g), [(len(x), B.ficha(x)["artista"]) for x in g])
g = B.agrupar([fx(i + 20 * k, "Weezer/%s/%d.flac" % (c, i), "Weezer", "Weezer", "Weezer", n=i, nome="%s%d" % (c, i), ano=a) for k, (c, a) in enumerate((("azul", 1994), ("verde", 2001))) for i in range(1, 11)])
ver("dois albuns diferentes com o mesmo nome continuam dois", sorted(len(x) for x in g) == [10, 10])
g = B.agrupar([fx(i, "Q/GH/%d.flac" % i, "Greatest Hits", "Queen", "Queen & David Bowie" if i == 3 else "Queen", n=i, nome="q%d" % i) for i in range(1, 9)] + [fx(50 + i, "B/GH/%d.flac" % i, "Greatest Hits", "David Bowie", "David Bowie", n=i, nome="b%d" % i) for i in range(1, 12)])
ver("Greatest Hits de dois artistas, com um dueto", sorted(len(x) for x in g) == [8, 11])
g = B.agrupar([fx(i, "A/%s/%d.flac" % (e, i), "Disco", "A", "A", n=i % 20, nome="m%d" % (i % 20)) for e, r in (("normal", range(1, 11)), ("luxo", range(21, 36))) for i in r])
ver("edicao normal e de luxo continuam separadas", sorted(len(x) for x in g) == [10, 15])

# quem ja tinha o album partido em dois: ao juntar, o lugar, o favorito e a nota vao junto
T3 = Path(tempfile.mkdtemp())
(T3 / "m").mkdir()
apj = A.create_app({"DATA": str(T3 / "data"), "MUSICA": str(T3 / "m")})
cj = apj.test_client()
cj.post("/api/setup", json={"username": "igor", "password": "segredo1"}, headers=H)
k = sqlite3.connect(str(T3 / "data" / "waveviwer.db"))
k.row_factory = sqlite3.Row
for aid_, n_ in ((1, 4), (2, 2)):
    k.execute("INSERT INTO albuns(id,nome,artista,faixas_n) VALUES(?,'Demon Days','Gorillaz',?)", (aid_, n_))
for fid, (alb, pos, n_, art) in {1: (1, 0, 1, "Gorillaz"), 2: (1, 1, 2, "Gorillaz"), 3: (1, 2, 4, "Gorillaz"), 4: (1, 3, 6, "Gorillaz"), 5: (2, 0, 3, "Gorillaz, De La Soul"), 6: (2, 1, 5, "Gorillaz, De La Soul")}.items():
    k.execute("INSERT INTO faixas(id,rel,album_id,pos,n,nome,artista,duracao,codec,bits,hz,kbps,nivel,size,mtime,et) VALUES(?,?,?,?,?,?,?,100,'FLAC',16,44100,900,'cd',1,1,?)",
              (fid, "G/%d.flac" % fid, alb, pos, n_, "m%d" % n_, art, json.dumps({"album": "Demon Days", "albumartista": "Gorillaz", "ano": 2005, "genero": "", "junta": False})))
k.execute("INSERT INTO escutas(user_id,album_id,faixa_id,pos,longe,comecou,mexeu) VALUES(1,1,3,30,230,1,1)")
k.execute("INSERT INTO escutas(user_id,album_id,faixa_id,pos,longe,comecou,mexeu) VALUES(2,2,6,20,120,1,1)")
k.execute("INSERT INTO favoritos VALUES(1,'album','2',5)")
k.execute("INSERT INTO notas VALUES(1,'album','2',9,5)")
k.commit()
for _ in range(2):                                             # a segunda vez nao pode mudar mais nada
    apj.varredura._montar(k, time.time(), capas=False)
ver("os dois pedacos viram um, na ordem do disco", [r[0] for r in k.execute("SELECT id FROM faixas WHERE album_id=1 ORDER BY pos")] == [1, 2, 5, 3, 6, 4] and k.execute("SELECT COUNT(*) FROM albuns").fetchone()[0] == 1)
e1, e2 = (k.execute("SELECT * FROM escutas WHERE user_id=? AND album_id=1", (u_,)).fetchone() for u_ in (1, 2))
ver("onde cada um parou vai junto", e1["faixa_id"] == 3 and e1["pos"] == 30 and e1["longe"] == 330 and e2 is not None and e2["faixa_id"] == 6 and e2["longe"] == 420, (dict(e1), e2 and dict(e2)))
ver("favorito e nota vao junto", k.execute("SELECT alvo FROM favoritos").fetchone()[0] == "1" and tuple(k.execute("SELECT alvo, nota FROM notas").fetchone()) == ("1", 9))
k.close()
shutil.rmtree(T3)
# ---- a pagina da TV e a parte, e tudo o que ela pede existe
r = cli().get("/tv/")
pecas = re.findall(r'(?:href|src)="(/[^"]+)"', r.text) + ["/tv/braco.json"] + ["/tv/braco-%s-%s.webp" % (a, v) for a in ("curvo", "reto") for v in ("deitada", "topo")] + ["/tv/%s.js" % n for n in ("foco", "telas", "painel", "vitrola")]
ver("a pagina da TV abre, sempre fresca", r.status_code == 200 and "/tv/app.js" in r.text and r.headers["Cache-Control"] == "no-cache", r.status_code)
ver("tudo o que a pagina da TV pede existe", len(pecas) >= 13 and all(cli().get(x).status_code == 200 for x in pecas), [x for x in pecas if cli().get(x).status_code != 200])
sw = cli().get("/sw.js").text
ver("tudo o que o sw.js guarda existe", all(cli().get(x).status_code == 200 for x in re.findall(r"'(/[^']*)'", sw.split("const ARQ")[1].split("]")[0])))
# ---- app da TV: endereco curto, sem entrar
r = cli().get("/app.apk")
ver("o app da TV baixa sem entrar", r.status_code == 200 and r.data[:4] == b"PK\x03\x04" and b"classes.dex" in r.data and "attachment" in r.headers["Content-Disposition"], r.status_code)
ver("ajuste vitrine ou grade", c.patch("/api/me/prefs", json={"vista": "grade"}, headers=H).json["vista"] == "grade" and c.patch("/api/me/prefs", json={"vista": "x"}, headers=H).status_code == 400)
ver("ajuste de virar o disco", c.patch("/api/me/prefs", json={"lados": "eu"}, headers=H).json["lados"] == "eu" and c.patch("/api/me/prefs", json={"lados": "x"}, headers=H).status_code == 400)

# ---- discos: etiqueta, pasta, nome do arquivo ou nome do album
for nome, esperado in (("Mellon Collie (Disc 1)", ("Mellon Collie", 1)), ("Mellon Collie [CD 2: Twilight to Starlight]", ("Mellon Collie", 2)), ("Album - Disco Dois", ("Album", 2)), ("Album, Disc Two", ("Album", 2)), ("The Wall CD1", ("The Wall", 1)),
                       ("Disco 2", ("Disco 2", 0)), ("CD 1", ("CD 1", 0)), ("Discovery", ("Discovery", 0)), ("Meu Disco 2", ("Meu Disco 2", 0)), ("ABCD 3", ("ABCD 3", 0)), ("1989 (Deluxe)", ("1989 (Deluxe)", 0)), ("", ("", 0)), ("Discotheque - Discos 80", ("Discotheque - Discos 80", 0))):
    ver("disco no nome: " + (nome or "vazio"), B.sem_disco(nome) == esperado, B.sem_disco(nome))


def dois(rel, album=lambda d: "The Wall", tag=lambda d: 1, n=lambda d, i: i):
    return B.agrupar([fx(d * 20 + i, rel(d, i), album(d), "Pink Floyd", "Pink Floyd", d=tag(d), n=n(d, i), nome="d%dm%d" % (d, i), ano=1979) for d in (1, 2) for i in range(1, 6)])


CERTO = [(d, "d%dm%d" % (d, i)) for d in (1, 2) for i in range(1, 6)]
for nome, g in {"etiqueta certa": dois(lambda d, i: "P/W/%d%d.flac" % (d, i), tag=lambda d: d), "pastas CD1 e CD2, sem etiqueta": dois(lambda d, i: "P/W/CD%d/%02d.flac" % (d, i)), "pastas The Wall CD1 e CD2": dois(lambda d, i: "P/The Wall CD%d/%02d.flac" % (d, i)),
                "pastas (Disc 1) e (Disc 2)": dois(lambda d, i: "P/The Wall (Disc %d)/%02d.flac" % (d, i)), "nome do album com o disco": dois(lambda d, i: "P/W/%d%d.flac" % (d, i), album=lambda d: "The Wall (Disc %d)" % d),
                "arquivos 1-01 e 2-01": dois(lambda d, i: "P/W/%d-%02d Nome.flac" % (d, i)), "numeros 101 e 201": dois(lambda d, i: "P/W/%d%02d Nome.flac" % (d, i), n=lambda d, i: d * 100 + i)}.items():
    ver("dois discos: " + nome, len(g) == 1 and [(f["disco"], f["nome"]) for f in g[0]] == CERTO and B.ficha(g[0])["discos"] == 2 and B.ficha(g[0])["nome"] == "The Wall", [[(f["disco"], f["nome"]) for f in x] for x in g])
g = B.agrupar([fx(i, "A/B/%d.flac" % i, "Longo", "A", "A", n=i, nome="m%d" % i) for i in range(1, 131)])
ver("album com mais de 100 faixas continua um disco", len(g) == 1 and B.ficha(g[0])["discos"] == 1)
sd = det("Serra Dupla")
ver("a tela recebe o disco de cada faixa", [f["disco"] for f in sd["lista"]] == [1, 2] and sd["discos"] == 2)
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

# ---- baixar para ouvir sem internet: a versao mais leve e o que chega depois
d0 = det("Maré Baixa")
f0 = d0["lista"][0]
ver("cada faixa diz o tamanho", f0["tam"] == len(orig) and d0["busca"] and d0["chegou"] > 0, f0["tam"])
r = c.get("/api/som/%d?leve=1" % f0["id"], headers={"Range": "bytes=0-1023"})
ver("versao mais leve: M4A, em pedacos", r.status_code == 206 and r.mimetype == "audio/mp4" and r.data[4:8] == b"ftyp" and "/" in r.headers["Content-Range"], (r.status_code, r.mimetype))
mm = __import__("mutagen.mp4", fromlist=["MP4"]).MP4(__import__("io").BytesIO(c.get("/api/som/%d?leve=1" % f0["id"]).data))
ver("versao mais leve: mesma duracao, AAC, sem etiqueta", abs(mm.info.length - f0["duracao"]) < 0.15 and mm.info.codec.startswith("mp4a") and not {"\xa9nam", "covr"} & set(mm.tags or {}), (mm.info.length, f0["duracao"]))
perda = next(x for a in c.get("/api/albuns").json["albuns"] if a["nivel"] == "perda" for x in c.get("/api/albuns/%d" % a["id"]).json["lista"])
ver("o que ja e comprimido vai como esta", c.get("/api/som/%d?leve=1" % perda["id"]).data == c.get("/api/som/%d" % perda["id"]).data and len(c.get("/api/som/%d?leve=1" % perda["id"]).data) == perda["tam"])
ver("a original continua a original", c.get("/api/som/%d" % f0["id"]).data == orig)
depois = lambda q, *itens: q.post("/api/depois", json={"itens": list(itens)}, headers=H)  # noqa: E731
AI, AL = d0["id"], d0["lista"]
AT = sum(x["duracao"] for x in AL)
sql = lambda q, *a: [tuple(x) for x in sqlite3.connect(T / "data/waveviwer.db").execute(q, a)]  # noqa: E731
eu = sql("SELECT id FROM users WHERE username='igor'")[0][0]
c.delete("/api/escutas/%d" % AI, headers=H)
sai = lambda: next((x["escuta"] for x in c.get("/api/lobby").json["ouvindo"] if x["id"] == AI), None)  # noqa: E731
vz = lambda: (det("Maré Baixa")["escuta"] or {}).get("vezes", 0)  # noqa: E731
v0 = vz()
r = depois(c, {"tipo": "escuta", "album": AI, "faixa": AL[1]["id"], "pos": 2, "longe": AL[0]["duracao"] + 2, "ha": 3600, "desde": 4000})
ver("ouvido sem internet chega depois", r.status_code == 200 and r.json["recusados"] == 0 and r.json["escutas"][str(AI)]["indice"] == 1 and abs(time.time() - 3600 - sai()["mexeu"]) < 5, r.json)
c.put("/api/escutas/%d" % AI, json={"faixa": AL[2]["id"], "pos": 1, "longe": AL[0]["duracao"] + AL[1]["duracao"] + 1}, headers=H)
depois(c, {"tipo": "escuta", "album": AI, "faixa": AL[0]["id"], "pos": 1, "longe": 1, "recomeca": True, "ha": 60})
ver("aviso velho nao passa por cima do lugar novo", sai()["indice"] == 2, sai())
depois(c, {"tipo": "tirar", "album": AI, "ha": 60})
ver("tirar de Ouvindo, velho, nao tira o que voltou", sai() is not None)
fim = {"tipo": "escuta", "album": AI, "faixa": AL[-1]["id"], "pos": AL[-1]["duracao"], "longe": AT, "terminou": True, "ha": 90, "desde": 900}
depois(c, fim)
ver("terminou sem internet: conta, mas o lugar mais novo fica", vz() == v0 + 1 and sai() and sai()["indice"] == 2, (vz(), v0))
depois(c, fim)
ver("a mesma leva duas vezes conta uma vez", vz() == v0 + 1)
c.put("/api/escutas/%d" % AI, json={"faixa": AL[0]["id"], "pos": 0, "longe": 0, "recomeca": True}, headers=H)
sqlite3.connect(T / "data/waveviwer.db", isolation_level=None).execute("UPDATE escutas SET mexeu=mexeu-5000, terminou=terminou-5000 WHERE album_id=?", (AI,))
r = depois(c, dict(fim, ha=700, desde=1500, recomeca=True), {"tipo": "escuta", "album": AI, "faixa": AL[0]["id"], "pos": 2, "longe": 2, "recomeca": True, "ha": 300})
ver("terminou e recomecou sem internet: conta e volta para Ouvindo", vz() == v0 + 2 and sai()["indice"] == 0 and sai()["longe"] == 2, sai())
ver("fim com data certa no historico", any(abs(q - (time.time() - 700)) < 5 and abs(ini - (time.time() - 1500)) < 5 for ini, q in sql("SELECT comecou, quando FROM ouvidos WHERE user_id=? AND album_id=?", eu, AI)))
r = depois(c, dict(fim, longe=3, ha=10), {"tipo": "tirar", "album": AI, "ha": 0})
ver("nao da para terminar sem ouvir, e o recusado nao segura o resto", r.json["recusados"] == 1 and sai() is None, r.json)
FI = AL[0]["id"]
sqlite3.connect(T / "data/waveviwer.db", isolation_level=None).execute("DELETE FROM tocadas WHERE faixa_id=?", (FI,))
um_a_um = [{"tipo": "tocada", "faixa": FI, "ha": 900}, {"tipo": "tocada", "faixa": FI, "ha": 500}]
depois(c, *um_a_um), depois(c, *um_a_um)
ver("mais ouvidas: conta cada vez, sem repetir a leva", sql("SELECT vezes FROM tocadas WHERE faixa_id=? AND user_id=?", FI, eu) == [(2,)])
c.put("/api/notas", json={"tipo": "faixa", "alvo": FI, "nota": 4}, headers=H)
depois(c, {"tipo": "nota", "de": "faixa", "alvo": FI, "nota": 1, "ha": 100}, {"tipo": "favorito", "de": "faixa", "alvo": FI, "sim": True, "ha": 100})
f1 = det("Maré Baixa")["lista"][0]
ver("nota velha nao troca a nova; favorito chega com a data dele", f1["nota"] == 4 and f1["favorito"] and abs(sql("SELECT quando FROM favoritos WHERE tipo='faixa' AND alvo=? AND user_id=?", str(FI), eu)[0][0] - time.time() + 100) < 5, f1)
depois(c, {"tipo": "nota", "de": "faixa", "alvo": FI, "nota": 0, "ha": 0}, {"tipo": "favorito", "de": "faixa", "alvo": FI, "sim": False, "ha": 0})
f1 = det("Maré Baixa")["lista"][0]
ver("tirar nota e favorito sem internet", f1["nota"] == 0 and not f1["favorito"], f1)
c.put("/api/onde/favoritos", json={"faixa": FI, "pos": 9}, headers=H)
depois(c, {"tipo": "onde", "chave": "favoritos", "faixa": AL[1]["id"], "pos": 3, "ha": 100})
o1 = c.get("/api/favoritos").json["onde"]
depois(c, {"tipo": "onde", "chave": "favoritos", "faixa": AL[1]["id"], "pos": 3, "ha": 0})
o2 = c.get("/api/favoritos").json["onde"]
depois(c, {"tipo": "onde", "chave": "favoritos", "ha": 0})
ver("onde parou numa lista: o mais novo ganha", (o1["faixa"], o2["faixa"], c.get("/api/favoritos").json["onde"]) == (FI, AL[1]["id"], None), (o1, o2))
r = depois(c, "x", {"tipo": "escuta"}, {"tipo": "tocada", "faixa": [1], "ha": 1}, {"tipo": "escuta", "album": AI, "faixa": [2], "ha": 1}, {"tipo": "nota", "de": "faixa", "alvo": FI, "nota": 9, "ha": 1}, {"tipo": "outro", "ha": 1}, {"tipo": "tocada", "faixa": FI, "ha": -5}, {"tipo": "onde", "chave": "../1", "ha": 1})
ver("itens tortos sao recusados sem derrubar nada", r.status_code == 200 and r.json["recusados"] == 8, r.json)
ver("leva torta", c.post("/api/depois", json={"itens": "x"}, headers=H).status_code == 400 and c.post("/api/depois", json={"itens": [{}] * 501}, headers=H).status_code == 400)
ver("sem conta nao entrega nada", ap.test_client().post("/api/depois", json={"itens": []}, headers=H).status_code == 401 and ap.test_client().get("/api/som/%d?leve=1" % FI).status_code == 401)
antes_ana = ana.get("/api/lobby").json
depois(ana, {"tipo": "tocada", "faixa": FI, "ha": 1})
ver("o que uma pessoa ouviu nao mexe na outra", sql("SELECT vezes FROM tocadas WHERE faixa_id=? AND user_id=?", FI, eu) == [(2,)])

# ---- a entrada na conta se renova uma vez por dia, nao a cada resposta (uma resposta atrasada desfazia o Sair)
c9 = ap.test_client()
with c.session_transaction() as s0, c9.session_transaction() as s9:
    s9.update(s0)
ver("resposta comum nao mexe na entrada", "Set-Cookie" not in c9.get("/api/lobby").headers)
with c9.session_transaction() as s9:
    s9["em"] = int(time.time()) - 90000
ver("depois de um dia, renova", "Set-Cookie" in c9.get("/api/lobby").headers and "Set-Cookie" not in c9.get("/api/lobby").headers)
c9.post("/api/logout", headers=H)
ver("saiu, fica fora", c9.get("/api/lobby").status_code == 401)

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
ver("playlists da conta apagada somem", c.get("/api/playlists/%d" % PA).status_code == 404 and pl(c, "delete", "/%d" % P).status_code == 200 and c.get("/api/playlists/%d" % P).status_code == 404)
i = c.get("/api/admin/biblioteca").json
ver("resumo da biblioteca", i["albuns"] == 9 and i["niveis"]["hires"] == 1 and i["faixas"] == 34, {k: i[k] for k in ("albuns", "faixas", "niveis")})
shutil.rmtree(T)
ruins = [n for n, ok in R if not ok]
print("%d/%d ok" % (len(R) - len(ruins), len(R)))
sys.exit(1 if ruins else 0)
