# Onde fica cada coisa

**servidor/app.py** - rotas (Flask + SQLite): contas e ADM, lobby, álbuns, busca, favoritos e notas, playlists, mais ouvidas, som com pedaços (Range; `?leve=1` = M4A de 256 kbps para baixar), onde cada um parou, `/api/depois` (o que foi feito sem internet, com data; o mais novo ganha), `--nova-senha`.
**servidor/biblioteca.py** - lê a pasta: etiquetas (`_etiquetas`), nome de arquivo do Bandcamp (`_do_nome`), qualidade (`nivel`), junção em álbuns (`agrupar`), capas, e a varredura (a cada 15 min ou pelo botão).
**servidor/cores.py** - as cores de cada álbum a partir da capa, em OKLCH.
Nota é gravada em meias estrelas (1 a 10). Favorito de artista usa o nome sem acento (`albuns.ordem`).
Disco de cada faixa: `faixas.disco` é o que a etiqueta diz; `faixas.disco_certo` é o que vale (`disco_de` e `agrupar` descobrem pela pasta, arquivo ou nome do álbum).
Dados em `/data`: `waveviwer.db`, `secret.key`, `capas/` (reduzidas), `convertidas/` (FLAC feito de ALAC, AIFF, WMA..., e M4A da versão mais leve; até 4 GB, saem as mais paradas).

**servidor/static/js/**
- `mola.js` - molas, impulso, resistência na borda
- `vitrola.js` - o toca-discos em 3D (só CSS): troca completa (um relógio que anda para a frente e para trás), troca rápida (`trocaRapida`: dois discos em molas que se revezam), virar de lado (`virar`: relógio `tv`), braço, agulha, giro, pintura do disco
- `braco.js` - braço, agulha, contrapeso, base e apoio em WebGL (curvo e reto), com reflexo, sombra macia e modo leve para aparelho fraco. Sem WebGL, a vitrola usa o braço simples de CSS
- `vitrine.js` - a vitrine da aba Álbuns (em pé e deitada): a rolagem do aparelho dá a posição, letras, legenda. Visual em `css/vitrine.css`. A da TV é outra: `Vitrine` e `Letras` em `tv/foco.js`, montadas em `tv/telas.js`
- `lados.js` - os discos do álbum, que são também onde o disco vira (álbum de um disco só nunca vira), e os títulos "Disco 1" e "Disco 2" da lista
- `tv.js` - só a escolha "Modo TV" dos Ajustes e o Voltar do app Android num celular. Quem manda a TV para `/tv/` é o começo do `index.html`
- `som.js` - motor de som: modos `album`, `solta` e `lista` (playlists; cada faixa traz o disco dela em `alb`; `lugar` = onde guardar o ponto em que parou), dois `<audio>` para emendar as faixas, tela de bloqueio, gravação do lugar
- `gosto.js` - favoritos e notas: memória no aparelho, envio (com volta se o servidor recusar), coração, estrelas, folha da música. Avisa todo mundo pelo evento `wv-gosto`
- `baixados.js` - o que está baixado no celular: músicas em pedaços no IndexedDB (`wv-baixados`), fila do que foi feito sem internet, respostas no lugar do servidor. O resto do app fala com ele por `S.local`, que só existe quando há algo baixado: `api()` e `som.js` perguntam ali primeiro. Eventos `wv-baixados` (andamento) e `wv-rede` (a conexão voltou)
- `baixar.js` - as telas disso: botão, folhas, lista nos Ajustes, aviso de sem conexão
- `playlists.js` - aba Playlists, página de cada uma, arrumar a ordem, foto, "Pôr em uma playlist"
- `tocador.js` - tela do toca-discos e barrinha; liga `som.js` a `vitrola.js`
- `app.js` - rotas (`#/`, `#/albuns`, `#/artista/NOME`, `#/album/ID`, `#/playlists`, `#/playlist/ID` (ID número ou `favoritos`, `avaliadas`, `mais-ouvidas`), `#/tocando`, `#/ajustes`, `#/contas`), lobby, biblioteca, página do álbum
- `ajustes.js` - entrar, ajustes, biblioteca (ADM), contas (ADM)
- `nucleo.js` - pedidos, avisos, folhas, ícones, formatos, `pinta` (cores do álbum em qualquer pedaço da tela), `aprenderCores`/`abrirComCor` (a página já abre na cor certa), `repinta` (troca suave, por opacidade)

**servidor/static/sw.js** - guarda a casca do app (rede primeiro, cópia quando a rede falta ou trava) e entrega as capas dos baixados (cache `wv-capas`, que o `baixados.js` enche)

**servidor/static/css/** - `base.css`, `telas.css`, `tocador.css`, `vitrola.css`

**servidor/static/tv/** - a interface da TV, página à parte (`/tv/`). Usa o som, os favoritos e o `tocador.js` do celular; telas, foco e toca-discos são dela
- `app.js` - abas, endereços (`#/`, `#/albuns`, `#/playlists`, `#/buscar`, `#/ajustes`, `#/album/ID`, `#/artista/NOME`, `#/playlist/ID`, `#/tocando`), todas as teclas, o tocador (botões que somem, painel de faixas), tela acesa, entrar, "Sobre esta TV". Conversa com o app Android por `window.WaveApp` e dá a ele `__wvVoltar`, `__wvPausar`, `__wvTecla`
- `foco.js` - `Fileira`, `Grade`, `Lista` e `Tela`: o foco é a classe `.foco`, a posição é conta (não mede a página), e só existem os itens perto dele
- `telas.js` - cada tela; `painel.js` - painel que entra pela direita (opções, faixas, nota)
- `vitrola.js` - `VitrolaTV`, com os mesmos comandos da `Vitrola` do celular: mesa pintada uma vez, disco, brilho e braço em camadas prontas
- `braco-*.webp`, `braco.json` - o braço 3D já desenhado em 25 ângulos, com sombra; saem de `ferramentas/assar_braco.py`, que fotografa o `braco.js`

**android/** - app para a TV (WebView, sem Gradle): `CHAVE=... SENHA=... ./build.sh <versionCode> <versionName>`; o resultado vai para `servidor/static/Waveviwer.apk` e sai em `/app.apk`
**testes/** - `musicas.py` cria uma biblioteca inventada em todos os formatos; `test_servidor.py`; `test_tela.py [pasta]` (Chrome, com som; guarda fotos na pasta)
**instalacao/** - `instalar.sh` (o que roda na VM), `fixar_versao.py` (fixa commit e sha256), `make_block.py` (gera `waveviwer-bloco.txt`), `tests/`

Publicar versão: commit do código, `python instalacao/fixar_versao.py`, `python instalacao/make_block.py`, testes do instalador, commit e push.
