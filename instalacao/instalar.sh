# shellcheck shell=bash
# Waveviwer - instalacao na VM. Roda dentro do bloco colavel (bash <<'INSTALAR').
REV=9f11e9c650630522eae07288ede01c19c874fc99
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
284de61d4ced671171c02794b3b85adc0a6b5997994e33c41cfc06aab81d0112  app.py
c3f73e5fe890526e0c960f93b977f9bcaae1b945be008e1ca83956bb425a8935  biblioteca.py
b1dcf5da610f68132726a2bd562f90a2aaa3801add14fa4b6ec8f1b3d657ff32  cores.py
59d89ddb5f3ee6e6cd055a1b6b8bf6968e2b867489e4d4c21d6e51a4a15aaff0  requirements.txt
85c501136b60466d35453b5a714700b2e8a573f0beea556ddde45b61b12582f3  static/css/base.css
2af7cf19ff529f2f7bd24642222237fd3baa4e4895cab2b519ebbad8e192cbad  static/css/telas.css
b4d84ee3195cc6dcaba52fc39a1f06f358bfff7fe3a9e5d5912bbe7300b89505  static/css/tocador.css
35445a0af0320b3ff5a1467a554911a388faf1ef199bf3e9f6a295bce891662f  static/css/vitrola.css
6a48b0e7516c27d8bdd7b69609447f6207a948153a7a21932549bc06e03bd9c8  static/icones/apple-180.png
b6925bd718d65ecebc0100e8f09a06c16673f1d2594d755be7f2295ff4f1b660  static/icones/icone-192.png
46a9b925c6ad7343e476a294c75300fd9c6fdb49e4d8ccce12378c744fb709b3  static/icones/icone-512.png
0722eccd2aed167a6f738ef1cc329a6febaf7b73d8b7ef5b29bee37aab65012a  static/icones/icone-mascara-512.png
ab8e623dfa87e4505acb7675e6ababdad4116bdeb53fcd8ff2cda514f9d38ab2  static/icones/icone.svg
58e11cdd959a59ec42b282ae181aba75a00d8e3b2ba6709f1f41c7ec340c30f8  static/index.html
912635b886b68634d57b3c16ea93db0c4fd8434ce6621b36101807fcabe27c1b  static/js/ajustes.js
9a84e650f1f6958530d83010825fb3c91a5661a2f4cbdb086d96bf186c4d474d  static/js/app.js
1237f1fe0a73a610b73998167992cf146ff20e0f5cc7fd570d0ff924df9b150f  static/js/gosto.js
099f4deedf5aabdefc9cc672179877d8760a265b00184ec250df98e59982677e  static/js/mola.js
90b4e2e5e59d69c14144ece7deb29be8467824ac6dbca14bd264e1d6e67976e8  static/js/nucleo.js
7106e62e7ae2f00cd09df88323a429ff98261e420b31acc3f7c768b1c3b6fb18  static/js/som.js
3500f7f837d1a541230763c0ef44e64c4a785d34e828d7e44fdf7ccd4b5434ef  static/js/tocador.js
42cda772fe503116cec60a98305c10ac8dea5c7d85a3848c2d2871b90e0e0bd0  static/js/vitrola.js
f766bad3e3398c690024eee2d8840617f8e6cd7f841df7f31ff805b45d6fa194  static/manifest.webmanifest
4e9c086f7f4cffda80a506af67028600f15d464fbf074ad7e7baa19ee770906c  static/sw.js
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
