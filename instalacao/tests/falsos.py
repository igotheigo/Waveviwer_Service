"""docker, curl, tailscale, ss, df e sleep de mentira: testam o instalador sem tocar em nada real. Tudo o que o bloco chama fica anotado."""
import subprocess
from pathlib import Path

DOCKER = r'''#!/bin/bash
S="$F_EST"; echo "docker $*" >> "$S/chamadas"
if [ -t 0 ] || [ "$(readlink /proc/self/fd/0)" != /dev/null ]; then echo "docker $*" >> "$S/stdin_aberto"; fi
if [ "$1" = compose ] && [ "$2" = version ]; then [ -n "$F_SEMCOMPOSE" ] && exit 1; echo v2; exit 0; fi
if [ "$1" = inspect ]; then [ -n "$F_NAVIDROME" ] && [ "${!#}" = navidrome-neu ] && echo "$F_NAVIDROME" && exit 0; exit 1; fi
if [ "$1" = ps ]; then [ -f "$S/rodando" ] && echo abc; exit 0; fi
if [ "$1" = compose ]; then case "$*" in
  *" up "*) grep -q "container_name: waveviwer" docker-compose.yml || exit 9
    if [ -n "$F_UPFALHA" ] && [ -z "$(grep -l VERSAO_ANTIGA app.py)" ]; then echo "build falhou"; exit 1; fi
    sed -n 's/.*"\(.*\):8090".*/\1/p' docker-compose.yml > "$S/rodando"; exit 0;;
  *" down"*) rm -f "$S/rodando"; exit 0;; esac; fi
[ "$1" = logs ] && echo "log do container"
exit 0
'''
CURL = r'''#!/bin/bash
S="$F_EST"; echo "curl $*" >> "$S/chamadas"; OUT=""; URL=""
while [ $# -gt 0 ]; do case "$1" in -o) OUT="$2"; shift 2;; --max-time|--resolve) shift 2;; -*) shift;; *) URL="$1"; shift;; esac; done
case "$URL" in
  *codeload*) [ -n "$F_SEMREDE" ] && exit 6; cp "$F_TGZ" "$OUT"; exit 0;;
  https://*healthz) P=${URL#https://*:}; P=${P%%/*}; [ -n "$F_SEMCERT" ] && exit 35; [ -f "$S/rodando" ] || exit 7
    grep -A1 "ts.net:$P " "$S/serve" | grep -q "http://$(cat "$S/rodando")\$" && echo '{"app":"waveviwer"}' && exit 0; exit 7;;
  http://*healthz) [ -n "$F_MUDO" ] && exit 7; A=${URL#http://}; [ -f "$S/rodando" ] && [ "${A%%/*}" = "$(cat "$S/rodando")" ] && echo '{"app":"waveviwer"}' && exit 0; exit 7;;
esac
exit 1
'''
TAILSCALE = r'''#!/bin/bash
S="$F_EST"; echo "tailscale $*" >> "$S/chamadas"; N=vm1.taila.ts.net
if [ "$1" = status ]; then [ -n "$F_SEMNOME" ] && N=""; printf '{\n "Self": {\n  "HostName": "vm1",\n  "DNSName": "%s.",\n },\n "Peer": {"DNSName": "outro.taila.ts.net."}\n}\n' "$N"; exit 0; fi
if [ "$2" = --help ]; then [ -n "$F_TSVELHO" ] && echo "uso antigo" || echo "  --bg   roda em segundo plano"; exit 0; fi
if [ "$2" = status ]; then [ -s "$S/serve" ] && cat "$S/serve" || echo "No serve config"; exit 0; fi
P=$(echo "$*" | sed -n 's/.*--https=\([0-9]*\).*/\1/p')
if [ "${!#}" = off ]; then awk -v p="ts.net:$P " 'index($0,p){k=2} k>0{k--;next} {print}' "$S/serve" > "$S/serve.n"; mv "$S/serve.n" "$S/serve"; exit 0; fi
[ -n "$F_RECUSA" ] && { echo "HTTPS nao liberado. Visite https://login.tailscale.com/f/serve"; exit 1; }
[ -n "$F_ESTRAGA" ] && sed -i '1,2d' "$S/serve"
printf 'https://%s:%s (tailnet only)\n|-- / proxy %s\n' "$N" "$P" "${!#}" >> "$S/serve"
'''
SS = '#!/bin/bash\nfor p in $F_PORTAS; do echo "LISTEN 0 4096 100.80.17.50:$p 0.0.0.0:*"; done\nif [ -f "$F_EST/rodando" ]; then echo "LISTEN 0 4096 $(cat "$F_EST/rodando") 0.0.0.0:*"; fi\nexit 0\n'
DF = '#!/bin/bash\necho "Sistema 1K Usado Livre Uso Montado"; echo "/dev/x 99 9 ${F_LIVRE:-90000000} 9% /"\n'
SLEEP = '#!/bin/bash\nexit 0\n'
REAIS = "bash awk sed grep tar gzip sha256sum find wc head tail cat cp mv rm mkdir mktemp diff date dirname basename tr seq timeout env ls stty tput id cut sort".split()


def instala(d: Path, sem=()):
    d.mkdir(parents=True)
    for n, c in (("docker", DOCKER), ("curl", CURL), ("tailscale", TAILSCALE), ("ss", SS), ("df", DF), ("sleep", SLEEP)):
        if n not in sem:
            (d / n).write_text(c)
            (d / n).chmod(0o755)
    for n in REAIS + ["readlink", "printf"]:
        r = subprocess.run(["which", n], capture_output=True, text=True).stdout.strip()
        if r and not (d / n).exists():
            (d / n).symlink_to(r)
    # o rm do ambiente pode ser um guardiao que chama o proximo rm do PATH: ele continua na frente e o do sistema vem depois
    (d.parent / "bin2").mkdir()
    (d.parent / "bin2" / "rm").symlink_to("/bin/rm")
