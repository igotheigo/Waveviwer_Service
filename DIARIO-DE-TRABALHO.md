# Diário de trabalho - Waveviwer

Quem retomar: leia `CLAUDE.md`, `ESTRUTURA.md` e este diário.

## Pedido do Igor (24/12/2026)
Serviço parecido com o Navidrome, só que melhor: foco no visual e em ouvir álbuns inteiros. Como num app de filmes, os álbuns em andamento ficam numa seção bem clara. Também toca música avulsa.

### Checklist primário
- [x] Animação do disco sendo colocado no toca-discos, com visão de cima e a 45 graus (as duas ficam, à escolha do usuário)
- [x] Visual segue o `APPLE.md`
- [x] Música avulsa só toca; Ouvir álbum não avança e guarda onde parou no lobby
- [x] Qualidade bem clara no álbum (formato, bits, kHz, kbps) e aviso de Hi-Res
- [x] Usuários com ADM

### Secundários
- [x] Favoritos e notas (versão 2)
- [x] Playlists (versão 3)
- [x] Disco 1 e 2 (versão 4); interface própria da TV (versão 5)
- [x] Vitrine na aba Álbuns (versão 6)
- [x] Baixar álbuns e playlists para ouvir sem internet, no celular (versão 7)
- [ ] Tocadores novos: 8 ideias desenhadas, esperando ele escolher
- [ ] Fila: "Tocar a seguir" (o Igor deixou para depois)
- [ ] Letra das músicas (25/12: o Igor não está pensando nisso por enquanto)

### Decisões dele
1. Ouvir álbum: voltar pode, avançar não.
2. Música avulsa que termina: segue o resto do álbum, com botão de pular, sem ir para o lobby.
3. Hi-Res em dois níveis: "Hi-Res" em 24/96 ou mais; "24 bits" para o que fica entre o CD e isso.
4. Cor puxada da capa; o resto do app em claro ou escuro.
5. Depois do primário: playlists e fila, letra das músicas, favoritos e nota do álbum. (Mandar para o Mídias ficou de fora.)
6. Código no repositório público `Waveviwer_Service`.
7. (25/12) As duas visões e os dois discos são definitivos: quem usa escolhe.
8. Favorito: álbum, música e artista. Aba própria embaixo. Artista favorito só aparece na aba, sem aviso nem sugestão.
9. Nota: 5 estrelas com meia, para álbum e música. Pergunta no fim do álbum e muda quando quiser. Média das músicas ao lado. Nota nova substitui a antiga. Sem comentário. Só a própria pessoa vê.
10. Músicas favoritas: botões "Tocar" (da favoritada mais nova para a mais antiga) e "Embaralhar". O disco troca rápido, em cerca de 1 segundo.

11. A aba Favoritos virou Playlists. Fixas que não se apagam: Favoritos (com as três partes de antes), Avaliadas (músicas e álbuns, da maior nota para a menor) e Mais ouvidas.
12. Playlist é privada, com opção de compartilhar: os outros só ouvem. Capa em mosaico, com opção de foto. Lembra onde parou, com botão Continuar nela; a tela Ouvindo segue só para álbuns.
13. Braço curvo e braço reto, à escolha nos Ajustes.
14. Virar o disco é opcional. Álbum de 2 discos mostra o que é do disco 1 e do disco 2.
15. Modo TV para a Mi Box, com o controle remoto.
16. Virar é só para álbum que tem 2 discos de fato: do disco 1 para o disco 2. Álbum de um disco não vira e não tem lado A e B.
17. O toca-discos não pode sair do lugar por causa do tamanho do nome da música.
18. (25/12) A TV não usa o padrão do celular: tem interface própria, no funcionamento da Apple TV, com braço 3D e animações leves.
19. (26/12) Aba Álbuns em vitrine: na vertical, capas viradas para trás com letras na direita; na horizontal, capas de lado com as letras embaixo ou em cima, no mesmo sentido em que os álbuns andam.

## Escolhas do Claude (fáceis de mudar)
- Virar o disco começa desligado. "Eu viro" só espera com o toca-discos na tela; fechado ou com a tela apagada, vira sozinho. Vale para Ouvir álbum; música solta vira sem esperar; playlist não vira.
- Na TV, sair do app pausa a música, e a tela só fica acesa enquanto toca.
- Uma música entra uma vez só em cada playlist.
- Embaralhar não guarda onde parou.
- "Mais ouvidas" conta quando metade da música (ou 4 minutos) tocou de verdade; mostra as 100 primeiras.
- Playlist compartilhada pode ser copiada por quem ouve.
- Tocar numa música dentro de Favoritos segue a lista de favoritas a partir dela, não o álbum.
- Nas favoritas, o braço vai para o trecho que a música ocupa no disco de verdade e só anda dentro dele.
- Tocar na mesma nota tira a nota (com Desfazer). Dá para deslizar o dedo nas estrelas.
- Tirar o coração dentro da lista não some com a linha na hora: dá para pôr de volta no mesmo lugar.
- O que tem favorito ou nota nunca é apagado do banco, mesmo que o arquivo suma da pasta por meses.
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

### 25/12/2026 - versão 2: favoritos e notas
- Aba Favoritos, corações, estrelas, nota no fim do álbum, média, ordem "Pela sua nota", modo `lista` e troca rápida de disco.
- Achado nos testes: na folha da música as estrelas apareciam, mas a área de toque tinha largura zero (porcentagem dentro de caixa que se ajusta ao conteúdo).
- NÃO verificado em aparelho real: o mesmo da versão 1, mais a troca rápida no Moto G56.

### 25/12/2026 - versão 3: braço novo, giro sem corte, playlists
- O Igor instalou e usou no celular (versão 2 no ar). Relatou o corte no giro do disco na tela Ouvindo e achou o braço feio.
- Corte: a cada 10 s o app gravava o lugar e redesenhava a tela inteira, e o giro recomeçava. Agora só os números mudam (há teste que mede o ângulo).
- Braço, agulha e contrapeso refeitos em WebGL. Achado: a sombra redesenhava o modelo inteiro 40 vezes; passou a usar uma cópia simples do modelo, e há um modo leve automático para aparelho que não dá conta.
- NÃO verificado em aparelho real: fluidez do braço novo no Moto G56 e na Mi Box.
- PRÓXIMO: letra das músicas ou "Tocar a seguir".

### 25/12/2026 - versão 3.1: som da agulha
- O Igor achou o som da agulha estridente, parecido com chiado. Era ruído em volta de 1900 Hz; virou uma batida grave e macia (210 a 95 Hz, com um pouco de 330 Hz para aparecer no alto-falante do celular). Dá para desligar em Ajustes, "Som da agulha".

### 25/12/2026 - versão 3.2: um álbum é um álbum só
- O Igor viu o Demon Days (Gorillaz) repartido em 4. Causa no código: quando faixas repetiam o número (ou estavam em pastas separadas), o álbum era dividido pela pasta, pelo formato e, por fim, pelo artista de cada faixa. Não vi os arquivos dele: os testes cobrem 11 arrumações possíveis das etiquetas e pastas.
- Agora junta pelo nome do álbum. Só fica separado: cópia das mesmas músicas (FLAC e MP3, normal e de luxo), outro álbum de mesmo nome (Weezer azul e verde) e artistas diferentes (Greatest Hits). Convidado (feat., vírgula, &) nunca divide.
- Ao juntar pedaços, onde cada um parou, o favorito e a nota vão para o álbum inteiro (`_levar`).

### 25/12/2026 - versão 3.3: pôr o braço no disco toca
- O Igor notou que tirar o braço pausava, mas pôr de volta não tocava. Agora soltar a agulha em cima do disco sempre toca, mesmo se estava em pausa. Só encostar no braço, sem arrastar, não muda nada.

### 25/12/2026 - versão 4: discos, lados e modo TV
- O Igor confirmou: Demon Days virou um álbum só; o braço novo funciona normal no celular. Mi Box ainda não testada.
- Ele disse que não via separação entre disco 1 e disco 2. O título já existia, mas só aparecia quando a etiqueta trazia o disco. Agora também vale a pasta, o nome do arquivo e o nome do álbum ("(Disc 1)" e "(Disc 2)" viram um álbum só). Se nada disso existir (faixas de 1 a 24 seguidas, sem etiqueta), não há como saber.
- Virar: `ladosDe` corta cada disco entre duas faixas, perto do meio. O braço atravessa o disco inteiro em cada lado.
- TV: app Android novo (pasta `android/`, feito a partir do PicoCluster), chave de assinatura própria. Foco por zonas, como no PicoCluster.
- NÃO verificado em aparelho real: o APK nunca rodou (aqui não há emulador), nem a fluidez e o som na Mi Box.
- PRÓXIMO: teste do Igor na Mi Box.

### 25/12/2026 - versão 4.1: virar segue os discos, título com espaço fixo
- O Igor ligou "Virar o disco" no Mellon Collie (2 discos, 28 faixas) e viu 4 lados. A versão 4 imitava o vinil duplo (A, B, C, D); ele quer os discos oficiais. Agora o disco 1 fica de um lado e o 2 do outro.
- Nome de música em duas linhas empurrava o toca-discos. O título agora tem sempre o espaço de duas linhas, encostado embaixo (há teste em 6 tamanhos de tela).

### 25/12/2026 - versão 5: interface própria para a TV
- O Igor usou a versão 4 na Mi Box: navegação "impossível" (era a tela do celular com setas), braço sem 3D e animações travando.
- Interface nova em `static/tv/`, no funcionamento da Apple TV: abas em cima, foco que cresce, capas em fileiras, painel pela direita (direita numa música abre as opções), Voltar sobe um nível e devolve o foco ao mesmo lugar. Tocando: 5 s sem tecla e fica só o disco; OK pausa; baixo abre as faixas.
- Braço: o do celular é WebGL e, na TV dele, caía no braço simples. Dedução, não medida: o desenho pede uma precisão que a placa da Mi Box (Mali-450) não tem. Agora o braço 3D vem pronto em imagens, nos dois braços e nas duas visões.
- Peso, medido aqui com o processador 6 vezes mais lento e sem placa de vídeo (duas medições de cada), versão 4.1 e versão 5: 20 setas na tela inicial, 1,8 a 2,1 s e 0,8 a 1,0 s de trabalho; disco tocando por 10 s, 3,4 a 3,5 s e 1,3 s; entrada do disco, 20 e cerca de 40 quadros por segundo; peças no toca-discos, 57 e 10. Ficou maior só a espera antes de o disco começar a se mexer (a mesa é pintada ali).
- Achados: duas animações na mesma peça tiravam o giro da placa de vídeo (há teste); a imagem do braço só era aberta na hora de desenhar e travava a entrada do disco; no fim do disco 1 o foco ficava no pausar, não no "Virar para o disco 2".
- Testes: percurso com o controle e 240 teclas ao acaso conferindo que sempre há um item com foco, inteiro na tela; 3 mil álbuns com menos de 80 cartões na página.
- NÃO verificado em aparelho real: a velocidade na Mi Box. Em Ajustes, "Sobre esta TV" mostra navegador, placa de vídeo e os quadros da última troca de disco.
- PRÓXIMO: o Igor testar na Mi Box e mandar o que aparece em "Sobre esta TV".

### 25/12/2026 - versão 5.1: só vira quem tem 2 discos
- A versão 4.1 tinha acertado o álbum duplo, mas continuava virando no meio os álbuns de um disco (lado A e lado B). O Igor explicou que só queria virar nos álbuns que têm 2 discos de fato. Lado A e B saiu do app inteiro, no celular e na TV. O ajuste "Virar o disco" continua com Não, Sozinho e Eu viro.
- Testes: álbum de um disco toca inteiro sem virar com o ajuste em "Sozinho" e em "Eu viro"; o resto dos testes de virar passou para o álbum duplo.

### 25/12/2026 - versão 5.2: na TV, o disco sai de dentro da capa
- O Igor viu na TV o vinil saindo pela frente da capa; no celular ele sai de trás. Era a ordem das camadas: no ar, o disco ficava acima da capa. Agora a capa fica na frente, na entrada e também quando o disco volta para ela no fim do álbum, nas duas visões.
- Comparado quadro a quadro com o celular. Há teste nas duas telas, que falha se a ordem voltar a ser a antiga.

### 25/12/2026 - versão 5.3: menu de cima da TV
- Na TV do Igor, a música tocando ficava por cima de "Ajustes": tinha lugar fixo, e a letra da Mi Box é mais larga que a daqui. Agora ela só usa o espaço que sobra ao lado do menu (há teste com letra mais larga).

### 26/12/2026 - versão 6: vitrine de álbuns
- Pedido do Igor, conferido por imagens antes de fazer. Em pé (celular), deitada (computador, celular de lado) e na TV.
- Escolhas do Claude: letras embaixo na deitada; a capa do foco abre inteira, com nome, artista e qualidade; tocar num pedaço traz o álbum, tocar de novo abre; a grade continua num botão ao lado da ordem (ajuste `vista`, vale para celular e TV); procurando algo ou na página de um artista, sempre grade; sem ordem alfabética (mais novos, ano, nota), sem letras.
- Achado: sombra solta aparecia cortada nas beiradas no tema claro; agora é pintada na capa de baixo.
- Peso na TV, medido aqui com o processador 6 vezes mais lento e sem placa de vídeo: 20 setas dão 2,7 s de trabalho na vitrine e 1,0 s na grade. Por tecla só andam o trilho, a capa que abre e o nome.
- NÃO verificado em aparelho real: fluidez no Moto G56 e na Mi Box.

### 26/12/2026 - versão 7: ouvir sem internet
- Pedido do Igor: baixar álbuns e playlists para ouvir offline; ele acha útil só no celular. Na TV e no computador o botão não aparece.
- Botão na página do álbum e da playlist (as fixas também). Ele pergunta: original ou mais leve (M4A de 256 kbps, feita no servidor), com o tamanho de cada uma. Se tudo já é comprimido, baixa direto.
- Escolhas do Claude: a música baixada toca do celular mesmo com internet; playlist baixada acompanha as mudanças (na rede do celular espera a pessoa mandar); música repetida ocupa um lugar só; sair da conta apaga tudo, com aviso; lista e espaço em Ajustes; filtro "Baixados" na aba Álbuns.
- As músicas vêm em pedaços de 4 MB e continuam de onde pararam. A tela fica acesa enquanto baixa, porque com ela apagada o Android costuma parar a página.
- Sem conexão (sem rede, Tailscale desligado, servidor fora ou rede que não responde) o app abre com o que está baixado. Lugar, notas, favoritos, ajustes e músicas ouvidas ficam numa fila e vão para o servidor quando a conexão volta; se outro aparelho ouviu depois, o lugar dele fica.
- Achados nos testes: o arquivo convertido mudava de marca (ETag) a cada pedido, e o download de faixa grande recomeçava sem parar; uma resposta atrasada devolvia a entrada na conta de quem acabava de sair (já existia antes); o título "Álbuns" quebrava em duas linhas em tela de 390.
- Medido aqui: a versão mais leve leva cerca de 10 s por música de 4 minutos para ficar pronta no servidor.
- Sem https o navegador não guarda nada: pelo endereço http o botão explica isso.
- NÃO verificado em aparelho real: Hermit e Chrome do Moto G56 (espaço que o Android libera, tela acesa durante o download, tocar baixada com a tela apagada).

### 01/01/2027 - versão 7.1: cores de outro álbum na página
- O Igor mandou uma foto do Moto G56: a página do Aqualung com a parte de cima na cor certa e, a partir das faixas, um vermelho de outro álbum.
- Causa no código: a página nova abria com a cor do álbum anterior (os valores ficavam no elemento) e mudava aos poucos, em 0,4 s. Reproduzido aqui em todas as trocas. As faixas novas chegavam a ser desenhadas com o fundo velho; no celular dele, parte da tela ficou nesse desenho. O pedaço preso em si não se repetiu aqui, sem aparelho Android.
- Correção: nenhum fundo de álbum muda aos poucos; a página já abre com a cor do álbum (guardada das listas) ou neutra. No tocador e na barrinha a troca suave continua, feita por uma folha da cor velha que some por opacidade.
- Junto: com o tocador aberto, a página de trás podia pôr a cor dela na barra do celular.
- NÃO verificado em aparelho real.
