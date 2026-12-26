# Waveviwer

Serviço de música feito para ouvir **álbuns inteiros**, com um toca-discos na tela. Lê a pasta de músicas da VM (só leitura) e lembra onde cada pessoa parou em cada álbum.

- **Ouvindo:** a primeira tela mostra, bem grande, o álbum em andamento e onde você parou. Os outros começados vêm logo abaixo.
- **Ouvir álbum:** do começo ao fim. Dá para pausar e voltar, nunca avançar. Parou, fica guardado.
- **Música solta:** tocar numa faixa toca só ela e segue o resto do álbum, com botão de pular. Não entra em Ouvindo.
- **Toca-discos:** o disco sai da capa, deita no prato e a música entra quando a agulha encosta. Visão a 45 graus ou de cima, disco com a capa inteira ou vinil preto, braço curvo ou reto. Se quiser, o disco vira do disco 1 para o disco 2, só nos álbuns que têm dois discos de verdade, sozinho ou esperando você virar. O braço marca o andamento do álbum e pode ser arrastado.
- **Álbuns com mais de um disco:** separados na página e na lista de faixas. O disco vem da etiqueta, da pasta (`CD1`, `Álbum (Disc 2)`), do nome do arquivo (`1-01`, `201`) ou do nome do álbum.
- **Vitrine:** na aba Álbuns, as capas ficam em 45 graus, uma sobre a outra, com as letras ao lado para pular. Na tela deitada, elas viram de lado. A grade continua a um toque.
- **Na TV:** uma interface só para ela (`/tv/`), no jeito da Apple TV: abas em cima, capas grandes, setas, OK e Voltar, e o toca-discos em tela cheia com os botões que somem. Abre sozinha na TV. Na caixa de TV, baixe o app em `http://SERVIDOR:4535/app.apk`.
- **Playlists:** três fixas, que não se apagam (Favoritos, Avaliadas e Mais ouvidas), e as que a pessoa cria: música ou álbum inteiro, ordem arrumada com o dedo, foto na capa, compartilhar com as outras contas. Cada música toca com o disco dela, em troca rápida, e a playlist lembra onde parou.
- **Favoritos:** álbum, música e artista, dentro de Playlists.
- **Notas:** 5 estrelas com meia, para álbum e para música. O app pergunta a nota quando o álbum termina e mostra ao lado a média das músicas. Só a própria pessoa vê.
- **Ouvir sem internet (celular):** o botão de baixar fica na página de cada álbum e playlist, na qualidade original ou numa versão mais leve (M4A de 256 kbps). Sem conexão, o app abre só com o que está baixado, e o que você ouviu, favoritou e avaliou chega ao servidor quando a conexão volta. Só funciona pelo endereço https.
- **Qualidade à vista:** formato (FLAC, MP3, M4A...), bits, kHz ou kbps, e aviso de Hi-Res.

| Selo | Regra |
|---|---|
| **Hi-Res** | Sem perda, 24 bits **e** 96 kHz ou mais (padrão da Japan Audio Society), em todas as faixas |
| **24 bits** | Sem perda, acima do CD, mas sem chegar ao Hi-Res (24/44,1, 24/48, 24/88,2) |
| sem selo | Qualidade de CD ou arquivo comprimido; a página do álbum diz qual |

O selo descreve o **arquivo**. O navegador e o aparelho podem converter o som antes de sair na caixa ou no fone.

- **Instalar ou atualizar na VM:** colar `instalacao/waveviwer-bloco.txt` no terminal.
- **Como o código é dividido:** `ESTRUTURA.md`. **Decisões e andamento:** `DIARIO-DE-TRABALHO.md`. **Regras:** `CLAUDE.md`. **Estilo visual:** `APPLE.md`.
- **Esqueceu a senha do ADM:** `docker exec waveviwer python app.py --nova-senha USUARIO`
