**Converte NWD do Navisworks em DWG, STEP e IFC, e também grava NWD.** Visualizador 3D gratuito para Windows de 64 bits, offline e sem login.

Baixe **Instalar-Prosperus-View.exe** e abra. Se o Windows mostrar um aviso, clique em **Mais informações** e depois em **Executar assim mesmo**: o instalador ainda não tem assinatura digital.

**Converts Navisworks NWD to DWG, STEP and IFC, and writes NWD too.** Free 3D viewer for 64-bit Windows, offline, no account.

**Converte i file NWD di Navisworks in DWG, STEP e IFC, ed esporta anche in NWD.** Visualizzatore 3D gratuito per Windows a 64 bit, offline, senza account.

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
