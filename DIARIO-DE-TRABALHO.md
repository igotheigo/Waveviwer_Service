# Diário de trabalho - Waveviwer

Quem retomar: leia `CLAUDE.md`, `ESTRUTURA.md` e este diário.

## Pedido do Igor (24/12/2026)
Serviço parecido com o Navidrome, só que melhor: foco no visual e em ouvir álbuns inteiros. Como num app de filmes, os álbuns em andamento ficam numa seção bem clara. Também toca música avulsa.

### Checklist primário
- [x] Animação do disco sendo colocado no toca-discos, com visão de cima e a 45 graus (as duas no app; **falta o Igor escolher a preferida**)
- [x] Visual segue o `APPLE.md`
- [x] Música avulsa só toca; Ouvir álbum não avança e guarda onde parou no lobby
- [x] Qualidade bem clara no álbum (formato, bits, kHz, kbps) e aviso de Hi-Res
- [x] Usuários com ADM

### Decisões dele
1. Ouvir álbum: voltar pode, avançar não.
2. Música avulsa que termina: segue o resto do álbum, com botão de pular, sem ir para o lobby.
3. Hi-Res em dois níveis: "Hi-Res" em 24/96 ou mais; "24 bits" para o que fica entre o CD e isso.
4. Cor puxada da capa; o resto do app em claro ou escuro.
5. Depois do primário: playlists e fila, letra das músicas, favoritos e nota do álbum. (Mandar para o Mídias ficou de fora.)
6. Código no repositório público `Waveviwer_Service`.

## Escolhas do Claude (fáceis de mudar)
- Servidor próprio lendo `/root/media/music`; não depende do Navidrome e não mexe nele.
- Começa em 45 graus, disco com a capa inteira, giro calmo (64 graus por segundo; o real é 200).
- O braço mostra o andamento do álbum inteiro; a linha embaixo, o da música.
- ALAC, AIFF, WMA etc.: o servidor converte para FLAC na primeira vez, porque o navegador não toca.
- O MP3 e o M4A comum não têm "bits": mostram kbps no lugar.
- Portas: 4535 (http) e 24535 (https), pela regra da VM.

## Registro
### 24/12/2026 - versão 1
- Protótipo do toca-discos publicado como artefato para o Igor testar; depois servidor, telas, instalador e testes.
- Achados nos testes: `pause` do navegador chega atrasado (não dá para confundir com fone desligado); aviso atrasado de "onde parou" não pode trazer de volta um álbum que acabou de terminar; com a tela apagada o relógio de animação para, então a troca do disco termina de uma vez.
- NÃO verificado em aparelho real: Moto G56, Hermit, tela apagada por muito tempo, Mi Box, fluidez do 3D no celular, `docker build` e a biblioteca de verdade do Igor.
- Limite conhecido: entre uma faixa e outra pode haver um silêncio de poucos centésimos (o navegador não emenda de verdade).
- PRÓXIMO: Igor instalar, testar e escolher a visão. Depois os secundários.
