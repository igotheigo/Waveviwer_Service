# Onde fica cada coisa

**servidor/app.py** - rotas (Flask + SQLite): contas e ADM, lobby, álbuns, busca, favoritos e notas, som com pedaços (Range), onde cada um parou, `--nova-senha`.
**servidor/biblioteca.py** - lê a pasta: etiquetas (`_etiquetas`), nome de arquivo do Bandcamp (`_do_nome`), qualidade (`nivel`), junção em álbuns (`agrupar`), capas, e a varredura (a cada 15 min ou pelo botão).
**servidor/cores.py** - as cores de cada álbum a partir da capa, em OKLCH.
Nota é gravada em meias estrelas (1 a 10). Favorito de artista usa o nome sem acento (`albuns.ordem`).
Dados em `/data`: `waveviwer.db`, `secret.key`, `capas/` (reduzidas), `convertidas/` (FLAC feito de ALAC, AIFF, WMA..., até 4 GB).

**servidor/static/js/**
- `mola.js` - molas, impulso, resistência na borda
- `vitrola.js` - o toca-discos em 3D (só CSS): troca completa (um relógio que anda para a frente e para trás), troca rápida (`trocaRapida`: dois discos em molas que se revezam), braço, agulha, giro, pintura do disco
- `som.js` - motor de som: modos `album`, `solta` e `lista` (favoritas; cada faixa traz o disco dela em `alb`), dois `<audio>` para emendar as faixas, tela de bloqueio, gravação do lugar
- `gosto.js` - favoritos e notas: memória no aparelho, envio (com volta se o servidor recusar), coração, estrelas, folha da música. Avisa todo mundo pelo evento `wv-gosto`
- `tocador.js` - tela do toca-discos e barrinha; liga `som.js` a `vitrola.js`
- `app.js` - rotas (`#/`, `#/albuns`, `#/artista/NOME`, `#/album/ID`, `#/favoritos`, `#/tocando`, `#/ajustes`, `#/contas`), lobby, biblioteca, página do álbum, favoritos
- `ajustes.js` - entrar, ajustes, biblioteca (ADM), contas (ADM)
- `nucleo.js` - pedidos, avisos, folhas, ícones, formatos, `pinta` (cores do álbum em qualquer pedaço da tela)

**servidor/static/css/** - `base.css`, `telas.css`, `tocador.css`, `vitrola.css`

**testes/** - `musicas.py` cria uma biblioteca inventada em todos os formatos; `test_servidor.py`; `test_tela.py [pasta]` (Chrome, com som; guarda fotos na pasta)
**instalacao/** - `instalar.sh` (o que roda na VM), `fixar_versao.py` (fixa commit e sha256), `make_block.py` (gera `waveviwer-bloco.txt`), `tests/`

Publicar versão: commit do código, `python instalacao/fixar_versao.py`, `python instalacao/make_block.py`, testes do instalador, commit e push.
