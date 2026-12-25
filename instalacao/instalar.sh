# shellcheck shell=bash
# Waveviwer - instalacao na VM. Roda dentro do bloco colavel (bash <<'INSTALAR').
REV=ee38bcae4975c9fe89dc7add4075823cc2ed618d
REPO=igotheigo/Waveviwer_Service
IP=${WV_IP:-100.80.17.50}
BASE=${WV_BASE:-/root/waveviwer}
MUSICA=${WV_MUSICA:-/root/media/music}
PORTAS=${WV_PORTAS:-"4535 4536 4537 4538"}
NOME=waveviwer

STAMP=$(date +%Y%m%d-%H%M%S)
echo "== Waveviwer: instalacao =="
for C in docker curl tailscale tar sha256sum; do
  if command -v "$C" >/dev/null 2>&1; then :; else echo "ERRO: $C nao encontrado nesta maquina. Nada foi alterado."; exit 1; fi
done
if docker compose version >/dev/null 2>&1 < /dev/null; then DC="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then DC="docker-compose"
else echo "ERRO: docker compose nao encontrado. Nada foi alterado."; exit 1; fi
if tailscale serve --help 2>&1 < /dev/null | grep -q -- '--bg'; then :; else
  echo "ERRO: este Tailscale e antigo (sem 'tailscale serve --bg'). Atualize o Tailscale e rode de novo. Nada foi alterado."; exit 1; fi
TS=$(tailscale status --json 2>/dev/null < /dev/null | awk '/"Self"/{s=1} s && /"DNSName"/{print; exit}' | sed -e 's/.*"DNSName": *"//' -e 's/[".,]*$//')
if echo "$TS" | grep -Eq '^[a-z0-9-]+\.[a-z0-9-]+\.ts\.net$'; then :; else
  echo "ERRO: nao achei o nome desta maquina no Tailscale (MagicDNS ligado?). Veio: '$TS'. Nada foi alterado."; exit 1; fi
LIVRE=$(df -Pk "$(dirname "$BASE")" 2>/dev/null | awk 'NR==2{print int($4/1048576)}')
if [ "${LIVRE:-0}" -ge 4 ]; then :; else echo "ERRO: so ha ${LIVRE:-0} GB livres no disco (preciso de 4). Nada foi alterado."; exit 1; fi

if [ -d "$MUSICA" ]; then :; else
  for C in navidrome-neu navidrome; do
    M=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/music"}}{{.Source}}{{end}}{{end}}' "$C" 2>/dev/null < /dev/null)
    if [ -n "$M" ] && [ -d "$M" ]; then MUSICA=$M; break; fi
  done
fi
if [ -d "$MUSICA" ]; then :; else echo "ERRO: nao achei a pasta de musicas ($MUSICA). Nada foi alterado."; exit 1; fi
QTD=$(find "$MUSICA" -type f \( -iname '*.flac' -o -iname '*.mp3' -o -iname '*.m4a' -o -iname '*.ogg' -o -iname '*.opus' \
  -o -iname '*.wav' -o -iname '*.aiff' -o -iname '*.aif' \) 2>/dev/null | wc -l)
if [ "$QTD" -gt 0 ]; then echo "Musicas: $QTD arquivos em $MUSICA (o Waveviwer so le, nunca altera)"
else echo "ERRO: nao ha musicas em $MUSICA. Nada foi alterado."; exit 1; fi

ocupada() { ss -ltnH 2>/dev/null | awk '{print $4}' | grep -Eq "[:.]$1\$"; }
RUNNING=$(docker ps -q -f "name=^$NOME\$" < /dev/null)
PORT=""
if [ -f "$BASE/app/docker-compose.yml" ]; then PORT=$(sed -n "s/^ *- \"$IP:\([0-9]*\):8090\".*/\1/p" "$BASE/app/docker-compose.yml" | head -1); fi
if [ -z "$PORT" ]; then
  for P in $PORTAS; do if ocupada "$P"; then continue; fi; PORT=$P; break; done
  if [ -z "$PORT" ]; then echo "ERRO: as portas $PORTAS estao todas em uso. Nada foi alterado."; exit 1; fi
elif [ -z "$RUNNING" ] && ocupada "$PORT"; then
  echo "ERRO: a porta $PORT, do Waveviwer, esta em uso por outro servico. Nada foi alterado."; exit 1
fi
TMP=$(mktemp -d)
if [ -d "$TMP" ]; then :; else echo "ERRO: nao consegui criar a pasta temporaria. Nada foi alterado."; exit 1; fi
trap 'rm -rf "$TMP"' EXIT

echo "-- 1/4 baixando o codigo (versao ${REV:0:7}) do GitHub"
if curl -fsSL --max-time 180 -o "$TMP/src.tgz" "https://codeload.github.com/$REPO/tar.gz/$REV" < /dev/null; then :; else
  echo "ERRO: nao consegui baixar do GitHub. Nada foi alterado."; exit 1; fi
mkdir -p "$TMP/src"
tar -xzf "$TMP/src.tgz" -C "$TMP/src" --strip-components=2 --wildcards '*/servidor/*' 2>/dev/null
cat > "$TMP/manifest" <<'MANIFESTO'
50416077e04edbeed5bed3addfe85facd75620dfaf64e02b631241affa729ae3  Dockerfile
47bffd7967434ea067f9c1f22585719608f6df5e56da5f06ecef9f1b94c9c7e5  app.py
87d927d342eb958b4053bcaa7a2696ac77d6594e544b091a6f47ed9cd16fd9b6  biblioteca.py
b1dcf5da610f68132726a2bd562f90a2aaa3801add14fa4b6ec8f1b3d657ff32  cores.py
59d89ddb5f3ee6e6cd055a1b6b8bf6968e2b867489e4d4c21d6e51a4a15aaff0  requirements.txt
85c501136b60466d35453b5a714700b2e8a573f0beea556ddde45b61b12582f3  static/css/base.css
5d8c2d6f9837d35e67b3baccb215b0218006cd2ececcd925866959da01150ad1  static/css/telas.css
e3b9e58a75051fd601c7b8ac13bb73c1b92cc80e3bd47ba16cde241c7c9ff860  static/css/tocador.css
35445a0af0320b3ff5a1467a554911a388faf1ef199bf3e9f6a295bce891662f  static/css/vitrola.css
6a48b0e7516c27d8bdd7b69609447f6207a948153a7a21932549bc06e03bd9c8  static/icones/apple-180.png
b6925bd718d65ecebc0100e8f09a06c16673f1d2594d755be7f2295ff4f1b660  static/icones/icone-192.png
46a9b925c6ad7343e476a294c75300fd9c6fdb49e4d8ccce12378c744fb709b3  static/icones/icone-512.png
0722eccd2aed167a6f738ef1cc329a6febaf7b73d8b7ef5b29bee37aab65012a  static/icones/icone-mascara-512.png
ab8e623dfa87e4505acb7675e6ababdad4116bdeb53fcd8ff2cda514f9d38ab2  static/icones/icone.svg
71f796dc46d373da70e2e1c0c3ced634455187663a206c959164dcfdefd42553  static/index.html
912635b886b68634d57b3c16ea93db0c4fd8434ce6621b36101807fcabe27c1b  static/js/ajustes.js
97ffaf6de8aeca728c9a35f5d7061e993285c187dad8848203c93b928c8870fb  static/js/app.js
099f4deedf5aabdefc9cc672179877d8760a265b00184ec250df98e59982677e  static/js/mola.js
e7abd160864ddf2c17d396611c61d5567be4232fbea0c99d8879490b2607a0b4  static/js/nucleo.js
f0760286783d2899bf951ae9f52d2cb92997b281e6dd6be2fef6331ec5d51669  static/js/som.js
4b8c49517e5abe13591dbe4eef3e3cedbc350c9f6daadd7309c5f410cfbaac0d  static/js/tocador.js
fdf4b80859068aba434701eba865a812c658dcb6e5d496465e4eb3ed0e498474  static/js/vitrola.js
f766bad3e3398c690024eee2d8840617f8e6cd7f841df7f31ff805b45d6fa194  static/manifest.webmanifest
4b894ad1256c9b1e21521dadfede9623531bd54f2d76318f4920f87f98370ca8  static/sw.js
MANIFESTO
if (cd "$TMP/src" && sha256sum --quiet -c "$TMP/manifest" > "$TMP/chk" 2>&1); then :; else
  echo "ERRO: arquivos baixados nao conferem:"; head -5 "$TMP/chk"; echo "Nada foi alterado."; exit 1; fi
N=$(find "$TMP/src" -type f | wc -l); M=$(grep -c . "$TMP/manifest")
if [ "$N" -eq "$M" ]; then :; else echo "ERRO: esperava $M arquivos, vieram $N. Nada foi alterado."; exit 1; fi
echo "   $N arquivos conferidos (sha256)"
cat > "$TMP/src/docker-compose.yml" <<COMPOSE
# Waveviwer - gerado pelo instalador. Porta so no IP do Tailscale.
services:
  $NOME:
    build: .
    image: $NOME:local
    container_name: $NOME
    restart: unless-stopped
    network_mode: bridge   # usa a rede padrao: a VM nao tem mais faixas livres para redes novas
    ports:
      - "$IP:$PORT:8090"
    volumes:
      - $BASE/data:/data   # contas, capas reduzidas e onde cada um parou
      - $MUSICA:/musica:ro   # so leitura
COMPOSE
health() { curl -fsS --max-time 4 "http://$IP:$PORT/healthz" 2>/dev/null < /dev/null | grep -q waveviwer; }

NOVO=0; FRESH=0; BK=""
if [ -n "$RUNNING" ] && diff -rq "$TMP/src" "$BASE/app" > /dev/null 2>&1 && health; then
  echo "-- 2/4 e 3/4: o servico ja esta nesta versao e respondendo"
else
  NOVO=1
  echo "-- 2/4 gravando em $BASE"
  if [ -d "$BASE" ]; then :; else FRESH=1; fi
  desfazer() {
    echo "Desfazendo..."
    if [ -d "$BASE/app" ]; then (cd "$BASE/app" && $DC -p waveviwer down < /dev/null > /dev/null 2>&1); fi
    rm -rf "$BASE/app"
    if [ -n "$BK" ]; then mv "$BK" "$BASE/app"; fi
    if [ "$FRESH" = 1 ]; then rm -rf "$BASE"; echo "Deixei a VM como estava (nada do Waveviwer ficou)."
    else
      if [ -n "$BK" ] && [ -n "$RUNNING" ]; then (cd "$BASE/app" && $DC -p waveviwer up -d --build < /dev/null > /dev/null 2>&1); fi
      echo "Deixei a versao anterior como estava. As contas e o progresso nao foram tocados."
    fi
  }
  if [ -d "$BASE/app" ]; then BK="$BASE/app.bak-$STAMP"; mv "$BASE/app" "$BK"; fi
  mkdir -p "$BASE/data"
  if cp -r "$TMP/src" "$BASE/app" && diff -rq "$TMP/src" "$BASE/app" > /dev/null 2>&1; then :; else
    echo "ERRO: falha ao gravar arquivos."; desfazer; exit 1; fi
  echo "-- 3/4 montando e subindo o container (a primeira vez demora alguns minutos)"
  if (cd "$BASE/app" && $DC -p waveviwer up -d --build < /dev/null > "$TMP/up.log" 2>&1); then :; else
    echo "ERRO: o docker compose falhou:"; tail -8 "$TMP/up.log"; desfazer; exit 1; fi
  OK=0
  for i in $(seq 1 45); do if health; then OK=1; break; fi; sleep 2; done
  if [ "$OK" = 1 ]; then :; else
    echo "ERRO: o servico nao respondeu em http://$IP:$PORT"; docker logs --tail 8 $NOME < /dev/null 2>&1; desfazer; exit 1; fi
fi

echo "-- 4/4 endereco https pelo Tailscale (precisa dele para instalar como app)"
tailscale serve status > "$TMP/antes.txt" 2>&1 < /dev/null
ok_https() { curl -fsS --max-time 15 --resolve "$TS:$1:$IP" "https://$TS:$1/healthz" 2>/dev/null < /dev/null | grep -q waveviwer; }
S=""; HOK=0; LIGOU=0; MOTIVO=""
JA=$(awk -v alvo="http://$IP:$PORT" '/^https:\/\//{u=$1} $NF==alvo{print u; exit}' "$TMP/antes.txt")
if [ -n "$JA" ]; then
  S=$(echo "$JA" | sed -n 's#^https://[^:/]*:\([0-9]*\).*#\1#p'); if [ -z "$S" ]; then S=443; fi
  for i in 1 2 3 4 5 6; do if ok_https "$S"; then HOK=1; break; fi; sleep 5; done
  if [ "$HOK" = 1 ]; then :; else MOTIVO="ja existe https://$TS:$S para este servico, mas ele nao respondeu"; fi
else
  S="2$PORT"   # regra da VM: porta https = 2 na frente da porta http
  if ocupada "$S" || grep -q "ts\.net:$S\b" "$TMP/antes.txt"; then S=""; fi
  if [ -z "$S" ]; then MOTIVO="a porta 2$PORT ja esta em uso"
  else
    cp "$TMP/antes.txt" "$BASE/tailscale-serve.bak-$STAMP.txt"
    if timeout 40 tailscale serve --bg --https="$S" "http://$IP:$PORT" < /dev/null > "$TMP/serve.log" 2>&1; then
      LIGOU=1
      for i in $(seq 1 12); do if ok_https "$S"; then HOK=1; break; fi; sleep 5; done
      if [ "$HOK" = 1 ]; then :; else MOTIVO="https://$TS:$S nao respondeu"; fi
    else MOTIVO="o Tailscale recusou: $(head -4 "$TMP/serve.log" | tr '\n' ' ')"; fi
    if [ "$HOK" = 1 ]; then :; else tailscale serve --https="$S" off < /dev/null > /dev/null 2>&1; LIGOU=0; fi
    tailscale serve status > "$TMP/depois.txt" 2>&1 < /dev/null
    if grep -q '^https://' "$TMP/antes.txt"; then
      FORA=$(diff "$TMP/antes.txt" "$TMP/depois.txt" | grep '^<' | grep -v '^< *$' | head -3)
      if [ -n "$FORA" ]; then echo "ATENCAO: algo que ja existia no 'tailscale serve' mudou:"; echo "$FORA"; fi
    fi
  fi
fi

echo
if [ "$HOK" = 1 ]; then
  if [ "$NOVO" = 0 ] && [ "$LIGOU" = 0 ]; then echo "Nada a fazer: o Waveviwer ja esta nesta versao em https://$TS:$S"; exit 0; fi
  echo "PRONTO: Waveviwer no ar em https://$TS:$S"
  echo "Conferido: codigo do GitHub (sha256), servico respondendo e https com o certificado do Tailscale."
  if [ "$FRESH" = 1 ]; then
    echo "Abra esse endereco: o PRIMEIRO acesso cria a sua conta de administrador."
    echo "Ele ja esta lendo as musicas; na primeira vez leva alguns minutos e os albuns vao aparecendo."
  fi
else
  echo "ATENCAO: o servico subiu em http://$IP:$PORT, mas o https nao: $MOTIVO."
  echo "Sem https da para ouvir pelo navegador, mas nao para instalar como app. Confira em login.tailscale.com, em DNS, se 'HTTPS Certificates' esta ligado e cole este bloco de novo."
fi
echo
echo "Para desfazer:"
if [ "$LIGOU" = 1 ]; then echo "  tailscale serve --https=$S off"; fi
if [ "$FRESH" = 1 ]; then
  echo "  cd $BASE/app && $DC -p waveviwer down --rmi local; cd /root; rm -rf $BASE"
  echo "  (isso apaga tambem as contas e o progresso do Waveviwer; as musicas ficam)"
elif [ -n "$BK" ]; then
  echo "  cd $BASE/app && $DC -p waveviwer down; cd $BASE && rm -rf app && mv $BK app && cd app && $DC -p waveviwer up -d --build"
fi
