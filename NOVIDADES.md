**Converte NWD do Navisworks em DWG, STEP e IFC, e também grava NWD.** Visualizador 3D gratuito para Windows de 64 bits, offline e sem login.

Baixe **Instalar-Prosperus-View.exe** e abra. Se o Windows mostrar um aviso, clique em **Mais informações** e depois em **Executar assim mesmo**: o instalador ainda não tem assinatura digital.

**Converts Navisworks NWD to DWG, STEP and IFC, and writes NWD too.** Free 3D viewer for 64-bit Windows, offline, no account.

**Converte i file NWD di Navisworks in DWG, STEP e IFC, ed esporta anche in NWD.** Visualizzatore 3D gratuito per Windows a 64 bit, offline, senza account.

## 0.24.7

- Corrigido: a exportação de um modelo enorme para NWD ou NWC podia parar no meio em computadores com vários núcleos.

## 0.24.6

- Um NWD editado e exportado de novo em NWD agora é gravado a partir do arquivo original: só muda o que foi mexido. Cores, transparência, materiais, fundo, luzes, câmera, normais e itens ocultos passam como estavam.
- Itens ocultos continuam ocultos também nas outras exportações para NWD e NWC.
- Corrigido: a transparência escolhida no programa podia não sair no NWD de modelos grandes.
- Cores muito escuras não viram mais preto.

## 0.24.5

- Exportação para NWD e NWC muito mais rápida: a geometria é preparada e comprimida por vários núcleos ao mesmo tempo.
- Arquivo bem menor: peças iguais, mesmo giradas, são gravadas uma vez só, e as propriedades de cada nível ficam só no nível delas, sem cópia em cada peça.
- O índice espacial do NWD agora junta peças vizinhas, para o Navisworks achar mais depressa o que aparece na tela.
- Triângulos sem área não são mais gravados.

## 0.24.4

- Exportação de modelos enormes: a geometria e as propriedades passam pelo disco aos trechos, em vez de irem todas para a memória. Vale para NWD, NWC, IFC e STEP.
- Um modelo que não cabe em um DWG só sai em vários arquivos, na mesma posição.
- Aviso quando o modelo é grande demais para a memória e a operação vai demorar. A exportação mostra a porcentagem e pode ser cancelada.
- Botão direito completo também com a ferramenta Janela: ocultar, mover, apagar, peso e as outras ações valem para a seleção.
- Novo no botão direito: **Escalar** só as peças selecionadas, **Informar peso**, **Marcar na árvore**, **Exportar a seleção**, **Salvar como conjunto** e **Limpar a seleção**.

## 0.24.3

- **Volume** passou para o Ambiente 3D, no grupo Medir: contorne a base e digite a altura, ou clique num ponto do modelo que esteja na altura do topo. O volume aparece desenhado na tela.
- No Ambiente 2D o botão Volume saiu da barra.

## 0.24.2

- Inventor: a montagem (IAM) usa também a imagem 3D que o próprio Inventor guarda dentro dela. Peças que faltam na pasta ou que não podem ser lidas aparecem no lugar certo, e muitas montagens abrem só com o arquivo IAM.
- Inventor: peça alterada depois que a montagem foi salva aparece como estava na montagem, com aviso, em vez de ficar fora do lugar.
- Inventor: a cor trocada só na montagem aparece na peça.
- Inventor: peças de mesmo nome em pastas diferentes não se misturam mais, e a busca alcança as pastas do projeto acima da montagem.
- Inventor: peça com alguma superfície não reconhecida agora abre, com aviso de que pode faltar uma face. Antes ela era recusada.

## 0.24.1

- Corrigido: montagens do SolidWorks com peças de data mais nova que a montagem abriam com peças fora do lugar e cores trocadas. A montagem volta a aparecer como foi salva no SolidWorks.
- Atualizar continua trazendo a peça que você mudou com a montagem aberta aqui, agora com as cores da montagem e só quando a configuração é a mesma.
- Peças de mesmo nome em pastas diferentes não se misturam mais.

## 0.24.0

- O programa percebe quando um arquivo aberto muda no disco e mostra um aviso amarelo no cartão dele. Atualizar lê a versão nova e mantém o que você fez: cores, peças movidas, ocultas, suprimidas e apagadas, propriedades, materiais, pesos, espessuras de tubo, conjuntos, vistas e medidas. Vale para todos os formatos, também no ambiente 2D.
- Montagens do SolidWorks e do Inventor: os arquivos das peças também são vigiados. No SolidWorks, uma peça gravada depois da montagem aparece já na versão nova.
- Alterações, no cartão do modelo: quantas peças você mudou, Substituir por outra versão do arquivo e Limpar alterações.
- Projetos salvos também reencontram as peças quando o arquivo original mudou.

## 0.23.5

- Tubos vazados: uma classe que começa com S e um número de schedule, como S40L, volta a ser lida como schedule e entra como Auto. DN100 com S40L sai com parede de 6,02 mm. Quando o número não é um schedule do diâmetro, a escolha fica com você.
- Schedules 5S e 10S em diâmetros grandes agora seguem a ASME B36.19.

## 0.23.4

- Tubos vazados: escolha a norma de cada classe (ASME B36.10, ASME B36.19, EN 10220 com ou sem costura, EN 10255 e EN ISO 1127), a série e o material, ou digite a espessura.
- Os tubos cuja espessura já está no arquivo aparecem na mesma janela, marcados como Auto. Dá para trocar só os que estiverem errados.
- As ferramentas de medida encaixam no baricentro que estiver visível na tela.
- Relatar problema: abre no navegador um relato do GitHub já preenchido. Os dados técnicos vão sem nomes de arquivos nem pastas, a pessoa confere antes, e o programa não envia nada sozinho.

## 0.23.3

- Tubos vazados por classe: o programa reconhece a classe da tubulação no código da linha e junta os tubos por ela. Você escolhe o schedule uma vez para cada classe, e ele já vem preenchido da próxima vez.
- Corrigido: um código como S40L era lido como Sch 40, mas ele é a classe (material e pressão), não a espessura.

## 0.23.2

- Tubos vazados: curvas de DWG 3D agora também são reconhecidas.
- O schedule é lido do código da linha quando está escrito nele, como SCH40.
- Filtro avançado: botões no topo para suprimidos, ocultos, peso alterado, material alterado e tubos vazados, com a quantidade de cada um.

## 0.23.1

- O aviso de versão nova aparece sozinho, assim que ela sai. Se você deixar para depois, ele volta dia sim, dia não. Dá para desligar em Sobre.
- Filtro avançado por situação: suprimidos, ocultos, peso alterado por você, material escolhido por você ou colocado pelo programa, tubos vazados, movidos, cor alterada e propriedades editadas. Também filtra por grupo de peso.
- Peso: Ctrl + clique soma peças, na tela ou na árvore, e o painel lista cada uma com o peso dela.

## 0.23.0

- Tubos vazados: um botão liga e desliga. Tubos, curvas, luvas e reduções desenhados como barra maciça aparecem e pesam com furo, pela espessura ou schedule que está no arquivo. Onde o arquivo não informa, você escolhe por diâmetro.
- Atualização pelo próprio programa: ele avisa quando sai uma versão nova e baixa só um pacote pequeno, assinado, quando você manda.
- Tab esconde a seleção ou a peça embaixo do mouse, e Shift+Tab traz de volta. O Ctrl+H saiu.
- Peso, grupo e material escolhidos por você vão nas propriedades do NWD, NWC e IFC exportados, e o programa lê de volta.
- Corrigido: conexões que o Revit grava duas vezes no mesmo lugar pesavam o dobro.

## 0.22.0

- Peso e baricentro agora ficam no painel da direita, junto das propriedades: peso, material considerado e de onde ele veio (do arquivo, do programa ou escolhido por você).
- O peso pode ser digitado, para um componente ou para um grupo que forma uma máquina. O grupo tem nome e entra no total.
- Suprimir componentes, como nos programas de CAD: continuam na árvore, mas saem da vista, do peso, das interferências e das exportações (Ctrl+E; Ctrl+Shift+E reativa).
- Filtro avançado por material, perfil, nome, cor, peso, comprimento, volume, pavimento, camada ou qualquer propriedade, com lista dos valores que existem no modelo.
- Árvore: peso, suprimir, menu do botão direito e prévia sempre ativa, que mostra o item ao parar o mouse sobre ele.
- Material lido também do Inventor e do STEP, e perfil lido do IFC.
- Corrigido: em alguns modelos o cálculo de peso não terminava. Peças do SolidWorks com rosca cosmética ficavam fora do peso.

## 0.21.0

- Peso e baricentro: calcula o peso, o volume e o centro de massa das peças selecionadas ou de tudo o que está visível, e mostra o baricentro na tela.
- Biblioteca de materiais com densidades que podem ser ajustadas, e materiais novos. O material é lido do arquivo quando existe; quando falta ou não é reconhecido, o programa avisa, considera aço carbono e deixa trocar.
- Lista de pesos e baricentros em CSV.
- Botão direito do mouse: ocultar, isolar, mover, cor, transparência, peso, apagar e outros comandos, no 3D e no 2D.
- Ctrl+H oculta a seleção; Ctrl+Shift+H mostra tudo.

## 0.20.3

- Botão vermelho para parar a abertura de um arquivo que travou ou demora, sem afetar os outros. A seta circular recomeça ou tenta de novo.
- O cartão do arquivo mostra há quanto tempo ele está abrindo.
- Medidas em pés: decimais (ft) e em pés e polegadas, até 1/16.

## 0.20.2

- As arestas aparecem sozinhas em modelos bem maiores, também com o EcoMemory ligado. O limite agora segue a memória e a placa de vídeo do computador. Se a imagem ficar lenta, elas somem só enquanto a câmera se move.
- Transparência na árvore: em cada linha, do arquivo inteiro a uma peça. Fica salva no projeto e aceita Ctrl+Z.
- Os painéis laterais podem ser recolhidos por um botão na borda e voltam com a mesma largura e posição.
- Tachinha na barra de ferramentas: solte para arrastar as categorias e prenda para fixar a ordem.

## 0.20.1

- Corrigido: com o EcoMemory ligado, os desenhos DWG e DXF abriam com a tela vazia no Ambiente 2D.
- O Ambiente 2D agora tem fundo preto por padrão. O botão Fundo, no rodapé, volta para o claro.

## 0.20.0

- Abre peças (IPT) e montagens (IAM) do Autodesk Inventor, testado com arquivos das versões 2015 a 2027, com cores e submontagens. Peça ou montagem que não possa ser lida por completo não abre: o programa avisa e sugere o STEP.
- Modelos do Inventor saem em IFC, STEP, DWG, NWD e NWC.

## 0.19.2

- Barra de ferramentas: cabe na janela nos seis idiomas e, em janelas estreitas, rola inteira, também no ambiente 2D.
- Idioma, ajuda e sobre passam para o rodapé, nos ambientes 3D e 2D.
- Trocar o idioma numa janela troca também na outra.
- O menu do botão direito no cubo não sai mais da tela.

## 0.19.1

- Eixo Y na vertical, como opção no botão direito do cubo e no menu Vistas. O padrão continua sendo Z. Coordenadas, medidas, cortes e pontos acompanham a escolha.
- Barra de ferramentas ocupa toda a largura, com espaço igual entre os botões e as setas afastadas dos ícones.

## 0.19.0

- Abre nuvens de pontos de escaneamento 3D: E57, LAS, LAZ, PLY, PTS, PTX e XYZ, com cor ou intensidade. Dá para medir direto nos pontos, cortar, mover e ver junto dos modelos.
- Nuvens saem junto dos modelos em NWD e NWC, como pontos, e as que já vêm dentro de um NWD agora aparecem.
- Janela Abrir: pastas favoritas, Dropbox, OneDrive e outras nuvens na lista, e miniaturas vazias não aparecem mais em branco.
- Barra de ferramentas ampliável, que rola para os lados com a roda do mouse.
- Anotações: frases prontas para cada tipo, em seis idiomas, mais as que a pessoa guardar. Um painel mostra ou esconde cada tipo de comentário, os piquetes, os pontos, as linhas infinitas e as medidas.
- Linhas infinitas com marcação A, B, C ou 1, 2, 3, cópias paralelas por distância, encaixe nos cruzamentos e saída em CSV e DXF.
- A distância mostra os trechos em X, Y e Z e a diagonal. A tecla M mede; Shift+M limpa as medidas.
- SolidWorks: procura peças embutidas em submontagens e escolhe sozinho o eixo vertical das montagens.

## 0.18.0

- Abre RVM do AVEVA E3D, PDMS e Marine, com a hierarquia, as cores e os atributos do arquivo ATT.
- Abre projetos do Revit (RVT) sem o Revit instalado. A leitura é experimental: melhor de 2023 a 2025, e alguns elementos podem faltar.
- Janela Abrir nova: pastas, lugares recentes, miniaturas e prévia que gira em 3D antes de abrir. A janela do Windows continua disponível.
- Barra: Ortogonal sempre à vista, idioma menor e botões que se empilham em vez de irem para o menu Mais.

## 0.17.0

- Abre peças e montagens do SolidWorks (SLDPRT e SLDASM, de 2015 em diante) sem o SolidWorks instalado: árvore, corpos, cores, materiais e propriedades. Dá para exportar em IFC, STEP, DWG, NWD e NWC.
- Medição por trajeto: vários pontos seguidos, com o total e o valor de cada trecho. Fecha perímetros.
- Pessoa: um boneco de 1,80 m para ter noção dos espaços. Não entra na exportação.
- Botão Interferências na barra do 3D.

## 0.16.3

- Avisos aparecem em amarelo, com um triângulo de alerta, separados das mensagens de sucesso e dos erros.

## 0.16.2

- STEP: o aviso sobre peças abertas deixa claro que tudo foi exportado e que não é um erro.

## 0.16.1

- EcoMemory: em computadores com placa dedicada e 24 GB de memória ou mais, guarda até três vezes mais geometria na placa e não relê do disco quando a câmera volta a um lugar.
- O menu Desempenho mostra quanto da geometria está na placa.
- STEP: faces planas mais exatas, dentro da tolerância declarada no arquivo.

## 0.16.0

- Árvore: caixas para marcar o que exportar. Funciona em todos os formatos e também na divisão em lotes.
- Árvore: botões em cada linha para dar zoom, isolar (e voltar ao que estava à vista), abrir uma prévia em 3D e trocar a cor daquele item.
- As cores por item ficam salvas no projeto, podem ser desfeitas com Ctrl+Z e saem nos arquivos exportados.
- EcoMemory fica na nova categoria Desempenho, que também mostra a placa de vídeo em uso.
- Pede ao Windows a placa de vídeo de alto desempenho, usa a placa mesmo com driver antigo e avisa quando o desenho cai no processador.

## 0.15.5

- No 3D, o botão Planta 2D agora só coloca a planta baixa no modelo. PDF em lote e conversão de versão de DWG ficam no Ambiente 2D.

## 0.15.4

- Barras do 2D e do 3D com o nome de cada categoria: Arquivo, Selecionar, Medir, Anotar, Modificar, Desenhar, Visualizar e Projeto.
- PDF em lote: o botão Lista fica ao lado do filtro, o filtro pode ser alargado, e o novo botão Fontes abre a pasta de fontes e mostra as que faltam.

## 0.15.3

- Pasta de fontes: coloque os seus arquivos SHX, TTF ou OTF em Documentos, Prosperus View, Fontes, ou em outra pasta escolhida no painel Página. Elas entram no lugar das trocadas sem reabrir o programa.
- PDF em lote começa logo ao clicar: de fontes muito grandes, como a Arial Unicode, só são lidas as letras usadas, e as fontes são procuradas logo depois da leitura dos desenhos.

## 0.15.2

- Textos: as fontes SHX que não estão no computador são trocadas por fontes livres que vêm com o programa, com a largura que o DWG guarda para cada texto. O painel Página lista as que faltam.
- MTEXT formatado respeita o ponto de fixação e o alinhamento: números de balões, cotas e tabelas ficam centralizados.
- Plotagem: espessuras de linha valem mesmo com a exibição de espessura desligada no desenho; tipos de linha seguem o CAD em trechos curtos e em polilinhas; setas das chamadas no tamanho certo; preto e branco que mantém os cinzas definidos por cor verdadeira.
- PDF em lote mais rápido: até 8 processos, que ficam prontos entre a leitura e a publicação, e cada fonte é lida uma vez só.
- Coluna Origem: escolha de onde cada folha sai, do Model ou de um dos layouts.
- Janela de plotagem: salvar configurações com nome, atualizar, excluir, exportar para um arquivo e carregar.
- Arrastar dentro de uma célula seleciona só o texto. A ordem das linhas muda pela alça da coluna #, só para cima e para baixo.
- Legenda: códigos escritos um caractere por quadrinho são lidos inteiros, e o projeto prefere o número ao título.

## 0.15.0

- O programa passa a se chamar Prosperus View. As preferências são mantidas e o instalador tira a versão com o nome antigo.
- Janela de plotagem, na engrenagem de cada folha: configuração de página, impressora ou PDF, cópias, formato, área, escala, posição, orientação, penas, espessuras e carimbo, com prévia.
- A lista já começa com um padrão em preto e branco, centralizado, ISO full bleed e com o formato e a escala reconhecidos em cada folha. "Salvar como padrão" troca esse padrão.
- Copiar a configuração de uma folha para as outras, mantendo o formato de cada uma ou igualando.
- Alça de preencher na lista, como nas planilhas, para número, revisão, projeto, papel, página e nome. Ctrl+Z desfaz.
- Largura ajustável nos painéis laterais e nas colunas das listas.
- Barra do 2D em uma linha só. PDF em lote e Converter viram botões e abrem na janela inteira, com uma seta para voltar.
- Idioma, ajuda e sobre voltam para o canto superior direito.
- Legendas com dois rótulos juntos, como "Projeto / Job N°", não são mais lidas como valor.

## 0.14.1

- PDF em lote reconhece folhas desenhadas no modelo mesmo explodidas e sem atributos, como as exportadas de CAD 3D: papel e escala saem da moldura, das margens, da altura dos textos e do que está escrito na legenda. Aceita também formatos alongados, B, ANSI, ARCH e rolo.
- Leitura da legenda por rótulos em português, italiano, inglês, espanhol, alemão e francês: escala, formato, revisão, folha, projeto, desenho, título, material, peso e data ficam disponíveis para o nome dos arquivos.
- O reconhecimento usa só as folhas ISO A por padrão, sem margem (full bleed); B, ANSI e ARCH são opcionais.
- Barras reorganizadas: ajuda, idioma, encaixes, orto e polar no rodapé; editar na primeira linha do 2D; limpar medidas, limpar cortes e galeria de volta à barra do 3D. Menus sempre dentro da janela.
- Quando mais de um papel serve, a folha fica marcada e a escolha pode ser aplicada a várias de uma vez.

## 0.14.0

- Ambiente 2D em janela própria para DWG e DXF: abas de arquivos e de folhas, comparação de revisões, fundo claro ou escuro e pesquisa.
- Medições: rápida, distância, contínua, raio e diâmetro, ângulo, área, subtração de área, volume e coordenada.
- Encaixes ligados um a um: extremidade, meio, centro, interseção, quadrante, centro geométrico, nó, inserção, perpendicular, tangente, paralela, mais próximo, extensão e interseção estendida. Orto e polar.
- Gerenciador de camadas: ligar, congelar, travar, imprimir, cor, isolar, criar e guardar estados.
- Editor simples: mover, copiar, colar em outro desenho, girar, escalar, apagar, pincel de propriedades, notas com ou sem seta, linhas e correção de textos, cotas e campos do carimbo. As edições vão para um arquivo novo; o original não muda.
- PDF em lote com pastas de entrada e saída, papel, escala, margens, cores e tabelas de penas CTB; nomes montados com dados do carimbo e campos próprios; ordem por coluna ou arrastando as linhas; tudo num PDF ou em separado.
- Conversão de versão de DWG e DXF em lote, com releitura para conferência.

## 0.13.0

- Planta baixa no modelo: abre DWG e DXF 2D como referência, com altura do plano, escala por medida, giro, unidade, folha e transparência. As medidas encaixam nas linhas do desenho.
- PDF em lote de DWG e DXF: folhas do arquivo ou molduras desenhadas no modelo, nomes à escolha, tudo num PDF ou em arquivos separados, em cores, cinza ou preto e branco.
- Botão para apagar todas as anotações de revisão.

## 0.12.0

- Seleção por janela, como nos CADs: para a direita (azul) pega só o que está inteiro dentro; para a esquerda (verde) pega tudo o que tocar. Botão Janela, tecla J ou Ctrl + arrastar.
- Pesquisa nos metadados de todos os modelos abertos (Ctrl+F), com as peças achadas em destaque e o resto transparente.
- Anotações de revisão em 3D, com relatório em PDF, BCF e CSV.
- Cubo de vistas acompanha a perspectiva do modelo e o modo Ortogonal; pode mostrar Norte, Sul, Leste e Oeste no lugar dos eixos.
- Escala na barra, menu Mais para o que não couber e abas Pontos e Revisão.

## 0.11.0

- Exportação em lotes: divide um modelo grande em vários arquivos com o tamanho máximo que você escolher, seguindo a árvore do projeto original e sem cortar peças. Vale para IFC, STEP, DWG, NWD e NWC, com um índice em CSV.

## 0.10.0

- Escala de modelos: por fator, pelo tamanho final ou por uma medida conhecida entre dois pontos. Vale também nos arquivos exportados.
- Pontos e piquetes de locação: criar clicando, por coordenadas ou importando CSV/TXT; exportar em CSV e DXF.
- Cubo de orientação: clicar em uma face, aresta ou canto gira a vista até ficar paralela a ela.

## 0.9.3

- Arrastar a vista acompanha o mouse também em modelos muito pequenos; cortes e caixas usam folgas na mesma proporção.

## 0.9.2

- Botão Limpar cortes (tecla L): apaga todos os planos e a caixa de corte; Ctrl+Z devolve.
- Setas do teclado movem a câmera; com Shift, mais rápido.
- O Windows mostra o tipo certo de cada arquivo (IFC, STEP, DWG, DXF, NWD e NWC).
- Com o EcoMemory ligado, os modelos abrem com as arestas, como no modo normal. Em modelos enormes elas continuam só a pedido.

## 0.9.1

- EcoMemory: botão na barra para ligar, desligar ou deixar automático. No automático, o modelo é carregado inteiro quando cabe na memória livre e passa sozinho para o modo econômico quando não cabe.
- Girar, arrastar, dar zoom e clicar sem travadas: as leituras do disco acontecem em segundo plano.

## 0.9.0

- Modo econômico: a geometria fica em arquivos temporários no disco e só o que aparece na tela é carregado. 
- Blocos fora da vista, menores que um pixel ou escondidos atrás de outros deixam de ser desenhados e liberam memória, nos dois modos.

## 0.8.0

- Abre arquivos NWD grandes com muito menos memória, sem tela branca.
- Relatório de erro local, salvo só quando você pede, sem nomes de arquivos nem pastas.
- IFC e DWG exportados bem menores: peças repetidas são gravadas uma vez só.
- Anotações editáveis sobre a imagem capturada (texto, comentário, seta, linha, mão livre, marca-texto, círculo, retângulo, nuvem, número e borrar).
- Galeria de imagens, com exportação conjunta em PDF ou PNG.
- Propriedades principais primeiro; as demais ficam recolhidas.
- Zoom adaptado a modelos muito pequenos e nomes longos que não saem mais da janela.
