"""Waveviwer - servidor de musica para ouvir albuns inteiros.

Cuida de contas, da biblioteca (biblioteca.py le a pasta, so leitura), de entregar o som e de lembrar onde cada pessoa parou
em cada album. A pasta de musicas nunca e alterada. Cada pessoa so ve a propria escuta; o administrador cuida das contas, sem ver o que ouvem.
"""
import gzip
import json
import logging
import os
import re
import secrets
import shutil
import sqlite3
import subprocess
import sys
import threading
import time
from pathlib import Path

from flask import Flask, abort, g, jsonify, request, send_file, send_from_directory, session
from werkzeug.exceptions import HTTPException
from werkzeug.security import check_password_hash, generate_password_hash

import biblioteca
from biblioteca import MIME, NATIVO, sem_acento

HERE = Path(__file__).resolve().parent
USER_RE = re.compile(r"^[a-z0-9_.-]{3,32}$")
OPCOES = {"tema": ("auto", "claro", "escuro"), "visao": ("deitada", "topo"), "disco": ("capa", "preto"), "giro": ("calmo", "real")}
CHAVES = ("reduz_movimento", "reduz_transparencia", "som_agulha")
LIMITE_CONVERTIDAS = 4 * 1024 ** 3
SCHEMA = """
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, pw_hash TEXT NOT NULL,
  is_admin INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1,
  epoch INTEGER NOT NULL DEFAULT 1,          -- sobe quando a senha muda: derruba os aparelhos que estavam dentro
  prefs TEXT NOT NULL DEFAULT '{}', created_at REAL NOT NULL, last_seen REAL NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS albuns(
  id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL, artista TEXT NOT NULL, ano INTEGER NOT NULL DEFAULT 0, genero TEXT NOT NULL DEFAULT '',
  duracao REAL NOT NULL DEFAULT 0, faixas_n INTEGER NOT NULL DEFAULT 0, discos INTEGER NOT NULL DEFAULT 1, nivel TEXT NOT NULL DEFAULT 'perda',
  qualidade TEXT NOT NULL DEFAULT '[]', capa TEXT NOT NULL DEFAULT '', capa_src TEXT NOT NULL DEFAULT '', cores TEXT NOT NULL DEFAULT '{}',
  busca TEXT NOT NULL DEFAULT '', ordem TEXT NOT NULL DEFAULT '', chegou REAL NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS faixas(
  id INTEGER PRIMARY KEY AUTOINCREMENT, rel TEXT UNIQUE NOT NULL, album_id INTEGER, pos INTEGER NOT NULL DEFAULT 0, disco INTEGER NOT NULL DEFAULT 1, n INTEGER NOT NULL DEFAULT 0,
  nome TEXT NOT NULL, artista TEXT NOT NULL DEFAULT '', duracao REAL NOT NULL, codec TEXT NOT NULL, bits INTEGER NOT NULL, hz INTEGER NOT NULL, kbps INTEGER NOT NULL,
  vbr INTEGER NOT NULL DEFAULT 0, canais INTEGER NOT NULL DEFAULT 2, nivel TEXT NOT NULL, size INTEGER NOT NULL, mtime INTEGER NOT NULL,
  et TEXT NOT NULL DEFAULT '{}', busca TEXT NOT NULL DEFAULT '', chegou REAL NOT NULL DEFAULT 0, sumiu REAL NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS faixas_album ON faixas(album_id, pos);
-- onde a pessoa parou num album (modo Ouvir album). pos = segundos dentro da faixa; longe = segundos do album ate onde ja ouviu
CREATE TABLE IF NOT EXISTS escutas(
  user_id INTEGER NOT NULL, album_id INTEGER NOT NULL, faixa_id INTEGER NOT NULL, pos REAL NOT NULL DEFAULT 0, longe REAL NOT NULL DEFAULT 0,
  no_lobby INTEGER NOT NULL DEFAULT 1, vezes INTEGER NOT NULL DEFAULT 0, comecou REAL NOT NULL, mexeu REAL NOT NULL, terminou REAL NOT NULL DEFAULT 0,
  PRIMARY KEY(user_id, album_id));
-- favorito e nota sao de cada pessoa. alvo = id do album ou da faixa; para artista, o nome sem acento (o mesmo de albuns.ordem)
CREATE TABLE IF NOT EXISTS favoritos(user_id INTEGER NOT NULL, tipo TEXT NOT NULL, alvo TEXT NOT NULL, quando REAL NOT NULL, PRIMARY KEY(user_id, tipo, alvo));
-- nota em meias estrelas: 1 = meia, 10 = cinco
CREATE TABLE IF NOT EXISTS notas(user_id INTEGER NOT NULL, tipo TEXT NOT NULL, alvo TEXT NOT NULL, nota INTEGER NOT NULL, quando REAL NOT NULL, PRIMARY KEY(user_id, tipo, alvo));
CREATE TABLE IF NOT EXISTS ouvidos(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, album_id INTEGER NOT NULL, comecou REAL NOT NULL, quando REAL NOT NULL);
"""


def ffmpeg_exe():
    exe = shutil.which("ffmpeg")
    if exe:
        return exe
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return None


def create_app(config=None):
    app = Flask(__name__, static_folder=None)
    app.config.update(DATA=os.environ.get("WV_DATA", "/data"), MUSICA=os.environ.get("WV_MUSICA", "/musica"), TAREFAS=os.environ.get("WV_TAREFAS", "0") == "1",
                      INTERVALO=int(os.environ.get("WV_INTERVALO", "900")))
    app.config.update(config or {})
    data, musica = Path(app.config["DATA"]), Path(app.config["MUSICA"])
    capas, convertidas = data / "capas", data / "convertidas"
    for p in (capas, convertidas):
        p.mkdir(parents=True, exist_ok=True)
    key = data / "secret.key"
    if not key.exists():
        key.write_text(secrets.token_hex(32))
        os.chmod(key, 0o600)
    app.secret_key = key.read_text().strip()
    app.config.update(SESSION_COOKIE_NAME="wv", SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax", PERMANENT_SESSION_LIFETIME=90 * 86400, MAX_CONTENT_LENGTH=65536)
    fails, glock, travas = {}, threading.Lock(), {}
    falso = generate_password_hash(secrets.token_hex(8))

    # ---------------- banco ----------------
    def abrir():
        c = sqlite3.connect(str(data / "waveviwer.db"), timeout=30)
        c.row_factory = sqlite3.Row
        c.execute("PRAGMA synchronous=NORMAL")
        return c

    def db():
        if "db" not in g:
            g.db = abrir()
        return g.db

    @app.teardown_appcontext
    def fechar(_e):
        d = g.pop("db", None)
        if d is not None:
            d.close()

    c0 = abrir()
    c0.executescript(SCHEMA)
    c0.execute("PRAGMA journal_mode=WAL")
    c0.commit()
    c0.close()
    varredura = biblioteca.Varredura(abrir, musica, capas)
    app.varredura = varredura

    # ---------------- comum ----------------
    @app.errorhandler(HTTPException)
    def erro(e):
        return jsonify({"error": e.description, "code": e.code}), e.code

    @app.errorhandler(Exception)
    def erro_interno(e):
        app.logger.exception("erro interno")
        return jsonify({"error": "O servidor teve um problema. Tente de novo.", "code": 500}), 500

    @app.before_request
    def csrf():
        if request.method not in ("GET", "HEAD", "OPTIONS") and request.headers.get("X-WV") != "1":
            abort(403, "Pedido recusado.")

    @app.after_request
    def cabecalhos(r):
        r.headers.setdefault("X-Content-Type-Options", "nosniff")
        r.headers.setdefault("Referrer-Policy", "same-origin")
        r.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
        if request.path.startswith("/api/") and not request.path.startswith("/api/som/"):
            r.headers["Cache-Control"] = "no-store"
            if r.mimetype == "application/json" and "gzip" in request.headers.get("Accept-Encoding", "") and (r.content_length or 0) > 2000:
                r.set_data(gzip.compress(r.get_data(), 5))
                r.headers["Content-Encoding"] = "gzip"
                r.headers["Vary"] = "Accept-Encoding"
        return r

    def corpo():
        j = request.get_json(silent=True)
        if not isinstance(j, dict):
            abort(400, "Pedido inválido.")
        return j

    def trava(k):
        with glock:
            return travas.setdefault(k, threading.Lock())

    # ---------------- contas ----------------
    def atual():
        if "eu" in g:
            return g.eu
        g.eu = None
        uid = session.get("uid")
        if uid:
            u = db().execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
            if u and u["active"] and u["epoch"] == session.get("ep"):
                g.eu = u
                if time.time() - u["last_seen"] > 600:
                    db().execute("UPDATE users SET last_seen=? WHERE id=?", (time.time(), uid))
                    db().commit()
            else:
                session.clear()
        return g.eu

    def preciso():
        u = atual()
        if u is None:
            abort(401, "Entre na sua conta.")
        return u

    def preciso_adm():
        u = preciso()
        if not u["is_admin"]:
            abort(403, "Só o administrador pode fazer isso.")
        return u

    def nome_ok(n):
        n = n.strip().lower() if isinstance(n, str) else ""
        if not USER_RE.match(n):
            abort(400, "Usuário: de 3 a 32 letras sem acento, números, ponto, hífen ou sublinhado.")
        return n

    def senha_ok(p):
        if not isinstance(p, str) or len(p) < 6:
            abort(400, "A senha precisa ter pelo menos 6 caracteres.")
        if len(p) > 200:
            abort(400, "Senha longa demais.")
        return p

    def criar(nome, senha, adm=False):
        nome, senha = nome_ok(nome), senha_ok(senha)
        try:
            cur = db().execute("INSERT INTO users(username,pw_hash,is_admin,created_at) VALUES(?,?,?,?)", (nome, generate_password_hash(senha), int(adm), time.time()))
        except sqlite3.IntegrityError:
            abort(409, "Esse usuário já existe.")
        db().commit()
        return cur.lastrowid

    def entrar(uid):
        ep = db().execute("SELECT epoch FROM users WHERE id=?", (uid,)).fetchone()["epoch"]
        session.clear()
        session.update(uid=uid, ep=ep)
        session.permanent = True
        g.pop("eu", None)

    def publico(u):
        return {"id": u["id"], "username": u["username"], "is_admin": bool(u["is_admin"]), "prefs": json.loads(u["prefs"] or "{}")}

    def tem_conta():
        return db().execute("SELECT 1 FROM users LIMIT 1").fetchone() is not None

    @app.get("/healthz")
    def healthz():
        db().execute("SELECT 1")
        return jsonify({"ok": True, "app": "waveviwer", "musica": musica.is_dir()})

    @app.get("/api/state")
    def state():
        u = atual()
        return jsonify({"setup_needed": not tem_conta(), "user": publico(u) if u else None})

    @app.post("/api/setup")
    def setup():
        with trava("setup"):
            if tem_conta():
                abort(403, "O Waveviwer já foi configurado.")
            j = corpo()
            entrar(criar(j.get("username"), j.get("password"), adm=True))
        return jsonify({"user": publico(preciso())})

    @app.post("/api/login")
    def login():
        j = corpo()
        nome = str(j.get("username") or "").strip().lower()
        ip = (request.headers.get("X-Forwarded-For") or request.remote_addr or "?").split(",")[-1].strip()
        k, agora = (ip, nome), time.time()
        with glock:
            for velho in [x for x, (_, ate) in fails.items() if ate < agora]:
                del fails[velho]
            if fails.get(k, (0, 0))[0] >= 6:
                abort(429, "Muitas tentativas. Espere 5 minutos.")
        u = db().execute("SELECT * FROM users WHERE username=?", (nome,)).fetchone()
        certo = check_password_hash(u["pw_hash"] if u else falso, str(j.get("password") or ""))
        if not (u and certo):
            with glock:
                fails[k] = (fails.get(k, (0, 0))[0] + 1, agora + 300)
            abort(401, "Usuário ou senha incorretos.")
        if not u["active"]:
            abort(403, "Conta desativada. Fale com o administrador.")
        with glock:
            fails.pop(k, None)
        entrar(u["id"])
        return jsonify({"user": publico(preciso())})

    @app.post("/api/logout")
    def logout():
        session.clear()
        return jsonify({"ok": True})

    @app.post("/api/me/password")
    def minha_senha():
        u, j = preciso(), corpo()
        if not check_password_hash(u["pw_hash"], str(j.get("old") or "")):
            abort(400, "A senha atual não confere.")
        db().execute("UPDATE users SET pw_hash=?, epoch=epoch+1 WHERE id=?", (generate_password_hash(senha_ok(j.get("new"))), u["id"]))
        db().commit()
        entrar(u["id"])
        return jsonify({"ok": True})

    @app.patch("/api/me/prefs")
    def prefs():
        u, j = preciso(), corpo()
        p = json.loads(u["prefs"] or "{}")
        for k, vs in OPCOES.items():
            if k in j:
                if j[k] not in vs:
                    abort(400, "Opção inválida.")
                p[k] = j[k]
        for k in CHAVES:
            if k in j:
                p[k] = j[k] is True
        db().execute("UPDATE users SET prefs=? WHERE id=?", (json.dumps(p), u["id"]))
        db().commit()
        return jsonify(p)

    # ---------------- administrador ----------------
    def linha_adm(u):
        return {"id": u["id"], "username": u["username"], "is_admin": bool(u["is_admin"]), "active": bool(u["active"]), "created_at": u["created_at"], "last_seen": u["last_seen"]}

    def alvo(uid):
        u = db().execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
        if u is None:
            abort(404, "Conta não encontrada.")
        return u

    @app.get("/api/admin/users")
    def adm_lista():
        preciso_adm()
        return jsonify({"users": [linha_adm(u) for u in db().execute("SELECT * FROM users ORDER BY is_admin DESC, username")]})

    @app.post("/api/admin/users")
    def adm_cria():
        preciso_adm()
        j = corpo()
        return jsonify(linha_adm(alvo(criar(j.get("username"), j.get("password"), adm=j.get("is_admin") is True)))), 201

    @app.patch("/api/admin/users/<int:uid>")
    def adm_muda(uid):
        eu, _, j = preciso_adm(), alvo(uid), corpo()
        if uid == eu["id"] and (j.get("active") is False or j.get("is_admin") is False):
            abort(400, "Você não pode desativar nem tirar o ADM da sua própria conta.")
        if "password" in j:
            db().execute("UPDATE users SET pw_hash=?, epoch=epoch+1 WHERE id=?", (generate_password_hash(senha_ok(j["password"])), uid))
        if "active" in j:
            db().execute("UPDATE users SET active=? WHERE id=?", (int(j["active"] is True), uid))
        if "is_admin" in j:
            db().execute("UPDATE users SET is_admin=? WHERE id=?", (int(j["is_admin"] is True), uid))
        db().commit()
        if uid == eu["id"] and "password" in j:
            entrar(uid)
        return jsonify(linha_adm(alvo(uid)))

    @app.delete("/api/admin/users/<int:uid>")
    def adm_apaga(uid):
        eu, u = preciso_adm(), alvo(uid)
        if uid == eu["id"]:
            abort(400, "Você não pode apagar a sua própria conta.")
        if corpo().get("confirm") != u["username"]:
            abort(400, "Digite o nome do usuário para confirmar.")
        for t in ("escutas", "ouvidos", "favoritos", "notas"):
            db().execute("DELETE FROM %s WHERE user_id=?" % t, (uid,))
        db().execute("DELETE FROM users WHERE id=?", (uid,))
        db().commit()
        return jsonify({"ok": True})

    @app.get("/api/admin/biblioteca")
    def adm_bib():
        preciso_adm()
        r = db().execute("SELECT COUNT(*) n, COALESCE(SUM(size),0) s, COALESCE(SUM(duracao),0) d FROM faixas WHERE sumiu=0").fetchone()
        q = {x["nivel"]: x["n"] for x in db().execute("SELECT nivel, COUNT(*) n FROM albuns WHERE faixas_n>0 GROUP BY nivel")}
        return jsonify({"albuns": sum(q.values()), "faixas": r["n"], "tamanho": r["s"], "duracao": r["d"], "niveis": q, "leitura": varredura.estado})

    @app.post("/api/admin/varrer")
    def adm_varre():
        preciso_adm()
        varredura.comecar()
        return jsonify(varredura.estado)

    # ---------------- biblioteca ----------------
    CARTAO = "a.id, a.nome, a.artista, a.ano, a.duracao, a.faixas_n, a.nivel, a.capa, a.cores"

    def cartao(a):
        return {"id": a["id"], "nome": a["nome"], "artista": a["artista"], "ano": a["ano"], "duracao": a["duracao"], "faixas": a["faixas_n"], "nivel": a["nivel"], "capa": a["capa"], "cores": json.loads(a["cores"])}

    def onde_parou(uid, aid):
        """Situacao da pessoa no album: faixa e segundo onde parou, ate onde ouviu, quanto falta."""
        e = db().execute("SELECT * FROM escutas WHERE user_id=? AND album_id=?", (uid, aid)).fetchone()
        if e is None:
            return None
        fs = db().execute("SELECT id, duracao, nome FROM faixas WHERE album_id=? AND sumiu=0 ORDER BY pos", (aid,)).fetchall()
        antes, idx = 0.0, 0
        for i, f in enumerate(fs):
            if f["id"] == e["faixa_id"]:
                idx = i
                break
            antes += f["duracao"]
        else:
            antes = 0.0
        achou = bool(fs) and fs[idx]["id"] == e["faixa_id"]
        total = sum(f["duracao"] for f in fs)
        pos = min(e["pos"], fs[idx]["duracao"]) if achou else 0
        return {"faixa": fs[idx]["id"] if fs else 0, "indice": idx, "faixa_nome": fs[idx]["nome"] if fs else "", "pos": pos, "longe": min(total, max(e["longe"], antes + pos)), "ouvido": antes + pos, "total": total,
                "no_lobby": bool(e["no_lobby"]), "vezes": e["vezes"], "terminou": e["terminou"], "mexeu": e["mexeu"]}

    @app.get("/api/lobby")
    def lobby():
        u = preciso()
        b = db()
        ouvindo = []
        for a in b.execute("SELECT %s FROM escutas e JOIN albuns a ON a.id=e.album_id WHERE e.user_id=? AND e.no_lobby=1 AND a.faixas_n>0 ORDER BY e.mexeu DESC LIMIT 60" % CARTAO, (u["id"],)):
            ouvindo.append(dict(cartao(a), escuta=onde_parou(u["id"], a["id"])))
        novos = [cartao(a) for a in b.execute("SELECT %s FROM albuns a WHERE a.faixas_n>0 ORDER BY a.chegou DESC, a.id DESC LIMIT 24" % CARTAO)]
        ouvidos = [dict(cartao(a), vezes=a["vezes"], terminou=a["terminou"]) for a in
                   b.execute("SELECT %s, e.vezes, e.terminou FROM escutas e JOIN albuns a ON a.id=e.album_id WHERE e.user_id=? AND e.vezes>0 AND e.no_lobby=0 AND a.faixas_n>0 ORDER BY e.terminou DESC LIMIT 24" % CARTAO, (u["id"],))]
        nunca = [cartao(a) for a in b.execute("SELECT %s FROM albuns a WHERE a.faixas_n>2 AND a.id NOT IN (SELECT album_id FROM escutas WHERE user_id=?) ORDER BY RANDOM() LIMIT 1" % CARTAO, (u["id"],))]
        return jsonify({"ouvindo": ouvindo, "novos": novos, "ouvidos": ouvidos, "sugestao": nunca[0] if nunca else None, "lendo": varredura.estado["rodando"], "aviso": varredura.estado["erro"]})

    def gosto(uid, tipo):
        """O que a pessoa marcou de um tipo: conjunto de favoritos e notas em estrelas."""
        favs = {x["alvo"] for x in db().execute("SELECT alvo FROM favoritos WHERE user_id=? AND tipo=?", (uid, tipo))}
        return favs, {x["alvo"]: x["nota"] / 2 for x in db().execute("SELECT alvo, nota FROM notas WHERE user_id=? AND tipo=?", (uid, tipo))}

    @app.get("/api/albuns")
    def albuns():
        u = preciso()
        favs, notas = gosto(u["id"], "album")
        return jsonify({"albuns": [dict(cartao(a), chegou=a["chegou"], busca=a["busca"], ordem=a["ordem"], favorito=str(a["id"]) in favs, nota=notas.get(str(a["id"]), 0)) for a in
                                   db().execute("SELECT %s, a.chegou, a.busca, a.ordem FROM albuns a WHERE a.faixas_n>0 ORDER BY a.ordem, a.ano, a.busca" % CARTAO)],
                        "artistas": sorted(gosto(u["id"], "artista")[0])})

    def faixa_json(f):
        return {"id": f["id"], "nome": f["nome"], "artista": f["artista"], "disco": f["disco"], "n": f["n"], "duracao": f["duracao"], "codec": f["codec"], "bits": f["bits"], "hz": f["hz"], "kbps": f["kbps"], "vbr": bool(f["vbr"]), "nivel": f["nivel"]}

    @app.get("/api/albuns/<int:aid>")
    def album(aid):
        u = preciso()
        a = db().execute("SELECT * FROM albuns WHERE id=? AND faixas_n>0", (aid,)).fetchone()
        if a is None:
            abort(404, "Não achei esse álbum.")
        (fa, na), (ff, nf) = gosto(u["id"], "album"), gosto(u["id"], "faixa")
        fs = [dict(faixa_json(f), favorito=str(f["id"]) in ff, nota=nf.get(str(f["id"]), 0)) for f in db().execute("SELECT * FROM faixas WHERE album_id=? AND sumiu=0 ORDER BY pos", (aid,))]
        return jsonify(dict(cartao(a), genero=a["genero"], discos=a["discos"], qualidade=json.loads(a["qualidade"]), lista=fs, escuta=onde_parou(u["id"], aid),
                            favorito=str(aid) in fa, nota=na.get(str(aid), 0), ordem=a["ordem"], artista_favorito=a["ordem"] in gosto(u["id"], "artista")[0]))

    @app.get("/api/busca")
    def busca():
        preciso()
        ps = sem_acento(request.args.get("q", "")[:120]).split()[:8]
        if not ps:
            return jsonify({"faixas": []})
        onde = " AND ".join("f.busca LIKE ? ESCAPE '\\'" for _ in ps)
        ls = ["%" + re.sub(r"([%_\\])", r"\\\1", p) + "%" for p in ps]
        r = db().execute("SELECT f.id, f.nome, f.artista, f.duracao, f.album_id, a.nome album, a.capa, a.cores FROM faixas f JOIN albuns a ON a.id=f.album_id WHERE f.sumiu=0 AND a.faixas_n>0 AND " + onde + " ORDER BY f.busca LIMIT 50", ls)
        return jsonify({"faixas": [dict(x, cores=json.loads(x["cores"])) for x in r]})

    # ---------------- favoritos e notas: so a propria pessoa ve
    def alvo_ok(tipo, alvo):
        """Confere que o alvo existe. Devolve como fica gravado."""
        if tipo == "artista":
            chave = sem_acento(alvo[:300]) if isinstance(alvo, str) else ""
            r = chave and db().execute("SELECT 1 FROM albuns WHERE ordem=? LIMIT 1", (chave,)).fetchone()
        elif tipo in ("album", "faixa"):
            if isinstance(alvo, bool) or not isinstance(alvo, int):
                abort(400, "Pedido inválido.")
            chave = str(alvo)
            r = db().execute("SELECT 1 FROM albuns WHERE id=?" if tipo == "album" else "SELECT 1 FROM faixas WHERE id=?", (alvo,)).fetchone()
        else:
            abort(400, "Pedido inválido.")
        if not r:
            abort(404, "Não achei isso na biblioteca.")
        return chave

    @app.put("/api/favoritos")
    def favoritar():
        u, j = preciso(), corpo()
        alvo, sim = alvo_ok(j.get("tipo"), j.get("alvo")), j.get("sim")
        if sim is True:                                        # "quando" pode voltar igual ao que era: desfazer devolve ao mesmo lugar da lista
            q = j.get("quando")
            q = q if isinstance(q, (int, float)) and not isinstance(q, bool) and 0 < q <= time.time() else time.time()
            db().execute("INSERT INTO favoritos(user_id,tipo,alvo,quando) VALUES(?,?,?,?) ON CONFLICT DO NOTHING", (u["id"], j["tipo"], alvo, q))
        elif sim is False:
            db().execute("DELETE FROM favoritos WHERE user_id=? AND tipo=? AND alvo=?", (u["id"], j["tipo"], alvo))
        else:
            abort(400, "Pedido inválido.")
        db().commit()
        return jsonify({"favorito": sim})

    @app.put("/api/notas")
    def dar_nota():
        u, j = preciso(), corpo()
        if j.get("tipo") not in ("album", "faixa"):
            abort(400, "Pedido inválido.")
        alvo, n = alvo_ok(j["tipo"], j.get("alvo")), j.get("nota")
        if isinstance(n, bool) or not isinstance(n, (int, float)) or not 0 <= n <= 5 or n * 2 != int(n * 2):
            abort(400, "A nota vai de meia a 5 estrelas.")
        if n:
            db().execute("INSERT INTO notas(user_id,tipo,alvo,nota,quando) VALUES(?,?,?,?,?) ON CONFLICT(user_id,tipo,alvo) DO UPDATE SET nota=excluded.nota, quando=excluded.quando",
                         (u["id"], j["tipo"], alvo, int(n * 2), time.time()))
        else:
            db().execute("DELETE FROM notas WHERE user_id=? AND tipo=? AND alvo=?", (u["id"], j["tipo"], alvo))
        db().commit()
        return jsonify({"nota": n})

    @app.get("/api/favoritos")
    def favoritos():
        u, b = preciso(), db()
        uid = u["id"]
        na, nf = gosto(uid, "album")[1], gosto(uid, "faixa")[1]
        als = [dict(cartao(a), quando=a["quando"], nota=na.get(str(a["id"]), 0)) for a in
               b.execute("SELECT %s, v.quando FROM favoritos v JOIN albuns a ON a.id=CAST(v.alvo AS INTEGER) WHERE v.user_id=? AND v.tipo='album' AND a.faixas_n>0 ORDER BY v.quando DESC" % CARTAO, (uid,))]
        linhas = b.execute("SELECT f.*, v.quando FROM favoritos v JOIN faixas f ON f.id=CAST(v.alvo AS INTEGER) WHERE v.user_id=? AND v.tipo='faixa' AND f.sumiu=0 AND f.album_id IS NOT NULL ORDER BY v.quando DESC LIMIT 3000", (uid,)).fetchall()
        discos, cortes = {}, {}
        for i in {f["album_id"] for f in linhas}:              # onde cada musica fica no disco dela: o toca-discos poe o braco no lugar certo
            a = b.execute("SELECT %s FROM albuns a WHERE a.id=?" % CARTAO, (i,)).fetchone()
            soma, lugar, total = 0.0, {}, max(a["duracao"], 0.001)
            for x in b.execute("SELECT id, duracao FROM faixas WHERE album_id=? AND sumiu=0 ORDER BY pos", (i,)):
                lugar[x["id"]] = (round(soma / total, 5), round(min(1, (soma + x["duracao"]) / total), 5))
                soma += x["duracao"]
            discos[i] = dict(cartao(a), cortes=sorted(q[0] for q in lugar.values())[1:])
            cortes[i] = lugar
        fxs = [dict(faixa_json(f), quando=f["quando"], favorito=True, nota=nf.get(str(f["id"]), 0), album=f["album_id"], de=cortes[f["album_id"]][f["id"]][0], ate=cortes[f["album_id"]][f["id"]][1]) for f in linhas]
        arts = []
        for v in b.execute("SELECT alvo, quando FROM favoritos WHERE user_id=? AND tipo='artista' ORDER BY quando DESC", (uid,)).fetchall():
            m = b.execute("SELECT %s FROM albuns a WHERE a.ordem=? AND a.faixas_n>0 ORDER BY a.capa='' , a.ano DESC, a.id" % CARTAO, (v["alvo"],)).fetchall()
            if m:
                arts.append({"nome": m[0]["artista"], "chave": v["alvo"], "quando": v["quando"], "albuns": len(m), "disco": cartao(m[0])})
        return jsonify({"albuns": als, "faixas": fxs, "discos": discos, "artistas": arts})

    @app.get("/capas/<nome>")
    def capa(nome):
        preciso()
        if not re.fullmatch(r"[0-9a-f]{16}-[gp]\.jpg", nome):
            abort(404, "Capa não encontrada.")
        r = send_from_directory(capas, nome, max_age=31536000)
        r.headers["Cache-Control"] = "private, max-age=31536000, immutable"
        return r

    # ---------------- onde cada um parou ----------------
    @app.put("/api/escutas/<int:aid>")
    def guarda_escuta(aid):
        """O aparelho manda faixa + segundo. 'longe' so cresce, menos quando a pessoa recomeca o album."""
        u, j, b, agora = preciso(), corpo(), db(), time.time()
        fs = b.execute("SELECT id, duracao FROM faixas WHERE album_id=? AND sumiu=0 ORDER BY pos", (aid,)).fetchall()
        if not fs:
            abort(404, "Não achei esse álbum.")
        durs = {f["id"]: f["duracao"] for f in fs}
        fid, pos, longe = j.get("faixa"), j.get("pos", 0), j.get("longe", 0)
        if fid not in durs or not all(isinstance(x, (int, float)) and not isinstance(x, bool) and 0 <= x < 1e7 for x in (pos, longe)):
            abort(400, "Posição inválida.")
        total = sum(durs.values())
        with trava("escuta-%d" % u["id"]):
            e = b.execute("SELECT * FROM escutas WHERE user_id=? AND album_id=?", (u["id"], aid)).fetchone()
            if e is not None and not e["no_lobby"] and j.get("recomeca") is not True and longe > 60 and agora - e["terminou"] < 120:
                return jsonify(onde_parou(u["id"], aid))        # aviso atrasado de um album que acabou de terminar: nao volta para o lobby
            if e is None or j.get("recomeca") is True or not e["no_lobby"]:
                b.execute("INSERT INTO escutas(user_id,album_id,faixa_id,pos,longe,no_lobby,comecou,mexeu) VALUES(?,?,?,?,?,1,?,?) ON CONFLICT(user_id,album_id) DO UPDATE SET "
                          "faixa_id=excluded.faixa_id, pos=excluded.pos, longe=excluded.longe, no_lobby=1, comecou=excluded.comecou, mexeu=excluded.mexeu", (u["id"], aid, fid, pos, min(longe, total), agora, agora))
            else:
                b.execute("UPDATE escutas SET faixa_id=?, pos=?, longe=?, mexeu=? WHERE user_id=? AND album_id=?", (fid, min(pos, durs[fid]), min(total, max(e["longe"], longe)), agora, u["id"], aid))
            if j.get("terminou") is True:
                if longe < total - 20:                          # terminar e ouvir ate o fim, nao pular para o fim
                    b.rollback()
                    abort(400, "O álbum ainda não chegou ao fim.")
                b.execute("INSERT INTO ouvidos(user_id,album_id,comecou,quando) SELECT user_id, album_id, comecou, ? FROM escutas WHERE user_id=? AND album_id=?", (agora, u["id"], aid))
                b.execute("UPDATE escutas SET no_lobby=0, vezes=vezes+1, terminou=?, faixa_id=?, pos=0, longe=0 WHERE user_id=? AND album_id=?", (agora, fs[0]["id"], u["id"], aid))
            b.commit()
        return jsonify(onde_parou(u["id"], aid))

    @app.delete("/api/escutas/<int:aid>")
    def tira_escuta(aid):
        u = preciso()
        db().execute("UPDATE escutas SET no_lobby=0 WHERE user_id=? AND album_id=?", (u["id"], aid))
        db().execute("DELETE FROM escutas WHERE user_id=? AND album_id=? AND vezes=0", (u["id"], aid))
        db().commit()
        return jsonify({"ok": True})

    # ---------------- som ----------------
    def converter(f):
        """ALAC, AIFF, WMA...: o navegador nao toca. Vira FLAC (sem perder nada do que o arquivo tem) uma vez so e fica guardado."""
        dst = convertidas / ("%d-%d.flac" % (f["id"], f["mtime"]))
        with trava("conv-%d" % f["id"]):
            if dst.exists():
                os.utime(dst)
                return dst
            exe = ffmpeg_exe()
            if not exe:
                abort(415, "Este formato precisa de conversão, e o conversor não está instalado.")
            tmp = dst.with_name(dst.name + ".parte")
            r = subprocess.run([exe, "-v", "error", "-y", "-i", str(musica / f["rel"]), "-map", "0:a:0", "-vn", "-map_metadata", "-1", "-c:a", "flac", "-compression_level", "2", "-f", "flac", str(tmp)],
                               stdin=subprocess.DEVNULL, capture_output=True, timeout=600)
            if r.returncode or not tmp.exists() or not tmp.stat().st_size:
                tmp.unlink(missing_ok=True)
                app.logger.warning("conversao falhou: %s %s", f["rel"], r.stderr[-300:])
                abort(415, "Não consegui preparar esta música para tocar.")
            os.replace(tmp, dst)
            guardadas = sorted((x for x in convertidas.glob("*.flac") if x != dst), key=lambda x: x.stat().st_mtime)
            soma = dst.stat().st_size + sum(x.stat().st_size for x in guardadas)
            while guardadas and soma > LIMITE_CONVERTIDAS:       # apaga as que faz mais tempo que ninguem ouve
                x = guardadas.pop(0)
                soma -= x.stat().st_size
                x.unlink(missing_ok=True)
            return dst

    @app.get("/api/som/<int:fid>")
    def som(fid):
        preciso()
        f = db().execute("SELECT id, rel, codec, mtime FROM faixas WHERE id=? AND sumiu=0", (fid,)).fetchone()
        if f is None:
            abort(404, "Não achei essa música.")
        orig = musica / f["rel"]
        if not orig.is_file():
            abort(404, "O arquivo dessa música não está mais na pasta.")
        if f["codec"] in NATIVO:
            r = send_file(orig, mimetype=MIME[f["codec"]], conditional=True, max_age=0)
        else:
            r = send_file(converter(f), mimetype="audio/flac", conditional=True, max_age=0)
        r.headers["Cache-Control"] = "private, max-age=86400"
        return r

    # ---------------- a pagina ----------------
    @app.get("/")
    def casa():
        r = send_from_directory(HERE / "static", "index.html", max_age=0)
        r.headers["Cache-Control"] = "no-cache"
        return r

    @app.get("/<path:p>")
    def arquivo(p):
        r = send_from_directory(HERE / "static", p, max_age=0)
        r.headers["Cache-Control"] = "no-cache"
        return r

    if app.config["TAREFAS"]:
        def ronda():
            while True:
                varredura.comecar(em_fundo=False)
                time.sleep(app.config["INTERVALO"])
        threading.Thread(target=ronda, daemon=True, name="ronda").start()
    return app


_app = None


def get_app():
    global _app
    if _app is None:
        logging.basicConfig(level=logging.INFO)
        _app = create_app()
    return _app


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--nova-senha":    # docker exec waveviwer python app.py --nova-senha USUARIO
        nova = secrets.token_hex(5)
        c = sqlite3.connect(str(Path(os.environ.get("WV_DATA", "/data")) / "waveviwer.db"))
        n = c.execute("UPDATE users SET pw_hash=?, epoch=epoch+1, active=1 WHERE username=?", (generate_password_hash(nova), sys.argv[2].strip().lower())).rowcount
        c.commit()
        print("Senha nova de %s: %s" % (sys.argv[2], nova) if n else "Usuario nao encontrado.")
    else:
        create_app({"TAREFAS": True}).run(host="127.0.0.1", port=int(os.environ.get("PORT", "8090")), threaded=True)
