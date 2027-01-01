# Waveviwer - regras (leia antes de mexer)

1. **Tudo que for visual segue o `APPLE.md`** (vidro só no que flutua, molas interrompíveis, resposta no toque, letra do sistema, reduzir movimento/transparência). Releia antes de mudar tela, botão ou animação.
2. **O foco é o álbum inteiro.** No modo Ouvir álbum não existe avançar: nem botão, nem linha do tempo, nem braço, nem tela de bloqueio. Voltar pode, até onde já ouviu. Recurso novo não pode abrir uma brecha nisso.
3. **A pasta de músicas nunca é alterada.** Entra em `/musica` como só leitura. Etiqueta, capa e nome de arquivo ficam como estão.
4. **Onde a pessoa parou não se perde:** o id do álbum e da faixa sobrevive a etiqueta nova, pasta renomeada e disco desligado (testes cobrem isso).
5. **As duas visões (45 graus e de cima) e os dois discos (capa inteira e vinil preto) são definitivos**, à escolha de quem usa, assim como os dois braços (curvo e reto) e virar o disco (não, sozinho, eu viro). **Só vira álbum que tem disco 1 e disco 2 de verdade**: nada de lado A e lado B, nem partir um disco ao meio. Mudança no toca-discos vale para todas as combinações. Com o tocador fechado ou a tela apagada, o disco nunca fica esperando alguém virar.
6. **A música entra quando a agulha encosta**, no mesmo quadro. Sem ninguém olhando (tela apagada, tocador fechado), entra na hora.
7. **Cor vem da capa** (`cores.py`), com contraste garantido por teste. Resto do app: branco ou preto, sem cor própria. **Fundo com cor de álbum troca de uma vez, nunca com `transition`**: no Android, pedaços da tela ficavam presos na cor do álbum anterior. Página nova abre com `abrirComCor`; onde a troca pede suavidade (tocador, barrinha), `repinta`.
8. **Hi-Res tem dois níveis** (ver README). Não usar o logotipo oficial, que é marca registrada.
9. Cada pessoa só vê a própria escuta, os próprios favoritos, as próprias notas e as próprias playlists (menos as que alguém escolheu compartilhar, que os outros só ouvem). O ADM cuida das contas e não vê nada disso: não criar rota para isso.
10. O repositório é **público**: nada de música, capa, senha, chave ou banco.
11. Responder ao Igor em português. Na VM: UM bloco colável, testado, com desfazer (skill `bloco-colavel-vm`). Serviço só pelo Tailscale (100.80.17.50).
12. Antes de publicar: `python testes/test_servidor.py`, `python testes/test_tela.py`, `python instalacao/tests/test_instalar.py --mutar`. Atualize `DIARIO-DE-TRABALHO.md`.
13. As playlists fixas (Favoritos, Avaliadas, Mais ouvidas) não podem ser apagadas nem renomeadas.
14. Tela aberta não se redesenha inteira a cada gravação do lugar: mudar só os números (senão o disco dá um tranco).
15. Arquivo novo em `static/`: incluir na lista `ARQ` do `sw.js` (menos os de `static/tv/`, que o celular não usa).
16. **A TV tem interface própria** em `static/tv/` (página `/tv/`), no jeito da Apple TV: nunca reaproveitar a tela do celular nela. Recurso novo ganha a versão da TV lá, com setas, OK e Voltar. Leveza, pensando na Mi Box:
    - o que se mexe usa só `transform` e `opacity`, na placa de vídeo, com **uma animação por peça** (duas na mesma peça tiram a placa de vídeo do trabalho);
    - nada de WebGL, desfoque, `color-mix` ou sombra que muda; a mesa é pintada uma vez por álbum;
    - lista e grade só criam o que está perto do foco; o foco anda por fileiras, sem medir a página.
    - Mudou o braço em `braco.js`? Rode `python ferramentas/assar_braco.py` para refazer as imagens do braço da TV.
17. A chave que assina o APK nunca vai para o repositório. Atualização do app precisa da mesma chave (cópia no Projeto: `waveviwer/apk-chave-assinatura.txt`).
18. **A aba Álbuns é uma vitrine**, com a grade como opção: tela em pé, capas viradas para trás e letras na direita; tela deitada (TV, computador, celular de lado), capas de lado e letras embaixo. As letras seguem sempre o sentido em que os álbuns andam. Só existem na página as capas à vista. Com 5 álbuns ou menos (filtro, só os baixados), grade.
19. **Baixar é só no celular** (toque), nunca na TV nem no computador. O que vale para isso:
    - Sem internet valem as mesmas regras do Ouvir álbum (regra 2) e o lugar não se perde: fila no aparelho e `/api/depois`, onde o lugar mais novo ganha e a mesma leva duas vezes não muda nada.
    - A versão mais leve nunca aparece com a qualidade da original.
    - Pedido novo de gravar algo que faça sentido sem internet entra em `naFila` e no `/api/depois`; tela nova que precise abrir sem internet entra em `ler`.
    - O que está baixado é de quem está na conta: sair apaga tudo.
    - Arquivo entregue em pedaços precisa de marca (ETag) estável; se ela muda, o download recomeça.
