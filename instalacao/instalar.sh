# shellcheck shell=bash
# Waveviwer - instalacao na VM. Roda dentro do bloco colavel (bash <<'INSTALAR').
REV=c497a6e30fc678e97780e4de44af40e515b3267a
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
ffebf164e9a4728b1243f4f2ff4080761d59cd18260770eacc2936baabba3f7d  app.py
d10b90459d8fdaf5f756acce7b3e72834b1554a324731e585b6451dcaea48d11  biblioteca.py
b1dcf5da610f68132726a2bd562f90a2aaa3801add14fa4b6ec8f1b3d657ff32  cores.py
b6a42c74ee287cb015891e6b9514e87ee2883338c78feec1c651d41cb5b7a869  requirements.txt
c84a96f6d8a2e60d9bcd4669322c53853943723aacb79c93df1c4f1187204f0d  static/Waveviwer.apk
44dd46f3ea697cd56c0a61dcd0091d4b7c321ef994d2dad8aad5784f8bc27d65  static/css/base.css
93220197b6591ec03891c8b0292bef5013628b88ef43063bf12479d26e019dad  static/css/telas.css
09259bbbc997eb81fcf2261627d307d043dc23e80dd8389efd30949287d91cba  static/css/tocador.css
48a4a8ea0d245b753732f55cec1b2487508d4d4d8b8e0f68997644b7a4fc0710  static/css/vitrine.css
2be1560963c151114006c930977c60d4516020a5190071ef70e554ef58a46779  static/css/vitrola.css
6a48b0e7516c27d8bdd7b69609447f6207a948153a7a21932549bc06e03bd9c8  static/icones/apple-180.png
b6925bd718d65ecebc0100e8f09a06c16673f1d2594d755be7f2295ff4f1b660  static/icones/icone-192.png
46a9b925c6ad7343e476a294c75300fd9c6fdb49e4d8ccce12378c744fb709b3  static/icones/icone-512.png
0722eccd2aed167a6f738ef1cc329a6febaf7b73d8b7ef5b29bee37aab65012a  static/icones/icone-mascara-512.png
ab8e623dfa87e4505acb7675e6ababdad4116bdeb53fcd8ff2cda514f9d38ab2  static/icones/icone.svg
43c3d9908eff353ab022c5d0d6c1ebe52a9d95a1a370d5bcd6d2641d6b2cc87a  static/index.html
47cc67f46ab05612521162a44f2dcc0c18153048c55edc4d5383d4cf0f958e55  static/js/ajustes.js
dc398871a6b9910a76966bf9f657427d72794061d3fe347d1d20da6e66bcbd8a  static/js/app.js
116afd41dcdf9632d181e03bbb0deeecad4dbf60d3d2195ccc93de213bb5589c  static/js/baixados.js
ceb45d046231f5508e1b2448c77d58d1eb3287cd74d792391dc5bc5a992dc5b2  static/js/baixar.js
4ed1d3636b005960e40d4436649d9aada723d8e7adf4775bd9299d321c88ea8e  static/js/braco.js
0d1ef571793f07ba8ee3432fcc74505ded1d4dd2bd03d15d56ea5b128ffac2a2  static/js/gosto.js
5ac1c74f46372dc635f09486c0ae7e6f76db4d5685b8dd2fbcd92b298c0e7f6f  static/js/lados.js
099f4deedf5aabdefc9cc672179877d8760a265b00184ec250df98e59982677e  static/js/mola.js
f2d846a4e6087c7ae9981d7cd5c3bc2a0b67076379353fab5b19bbda430f67da  static/js/nucleo.js
bd52260e0b6e35c75bfc398e2c0bdc1a22f695e8134002d7f84cad9038652c80  static/js/playlists.js
f2de6411a8a0cbe46558b163f67c5e77c51453c7d84441a69effa4b2f0fcb8d6  static/js/som.js
323ac58f3567fe2d36b5e574b04c9fb4ec8fb3b08acacb9e320ac75476773fef  static/js/tocador.js
25b9d5e67ecb0c9eeff95e2572de64ac885a0a0bf1992ab5b01a59a717d7c60b  static/js/tv.js
4ba255d6c8d24294b2912354ec2cff687a04fe0bf4b4a2c5730d3820f6aae0fb  static/js/vitrine.js
26cd2794edfca869510078c7525f8673199fe45152899533cc2b811602f493d0  static/js/vitrola.js
f766bad3e3398c690024eee2d8840617f8e6cd7f841df7f31ff805b45d6fa194  static/manifest.webmanifest
bf425d58d2a9e8f8c1bc42ebc8f05331060364d02e95114d40f78a46e4fa586c  static/sw.js
53decfa54955fd5e2702536e12cb7e9a84a73a619536b38ed4ec1e99e34008d6  static/tv/app.js
8e19e49f2d42d4c27b9edd344d3f4a886bbf4927973340c8e225426c94ec9d27  static/tv/braco-curvo-deitada.webp
81e1ece6cee0829b9679f8d81256fba849387da9fb2bf27ddaa353e3781e2e49  static/tv/braco-curvo-topo.webp
b45d26893dfe2e14fb36881c74d50d29213a2393ce16ea0e57be2b6c3cd8436b  static/tv/braco-reto-deitada.webp
a89c79ab6af5dfa265c5de8f317852c725f4cf4168bce2f8db9f568d1f58ab64  static/tv/braco-reto-topo.webp
1f8e7a8d2f1666e9a21571b36e55eb5b24ffefac402c4ab063bc49e348f4d909  static/tv/braco.json
d54329c0ae9a87de49b290378565756248cf8b086d42d41dba051c51bc31d2de  static/tv/foco.js
a78e2b78e9bc235cbe5cd9ea5f922592437d35f3a991efa8de7c6e223d1bf1c4  static/tv/index.html
f803e1af2c3e170b58eebb5ba4d9e8a3b44e605601bed866d0b6c95ea1409f3f  static/tv/painel.js
b492499e7e3edfac62cf7d0e0ae991a24fca9a2a04ea7c7a66adf034160ff430  static/tv/telas.js
9ec94c9581bcbbeb5e2ea0fe5def653a9cc634dd4790d459fa5ad65663d1ce91  static/tv/tv.css
2be6ff987630d781a66fb33b6e6355c6ebd237cdc3bf3ced7ad5616770288df4  static/tv/vitrola.css
9afc409580625a069507160597a9001d35c03074238e26228b9be5f9b05c751c  static/tv/vitrola.js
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
