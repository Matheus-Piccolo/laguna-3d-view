<p align="center"><img src="imagens/icone.png" width="120" alt="Prosperus View"></p>

# Prosperus View

**Converte NWD do Navisworks em geometria CAD (DWG, STEP e IFC), também grava NWD, abre SolidWorks e Autodesk Inventor e publica desenhos DWG em PDF em lote. Visualizador 3D e 2D gratuito para Windows, offline e sem login.**

*Free NWD to DWG, STEP and IFC converter, 3D and 2D viewer and DWG to PDF batch plotter for Windows. It also writes NWD. Offline, no account. [English](#english)*

*Convertitore gratuito da NWD a DWG, STEP e IFC, visualizzatore 3D e 2D e stampa DWG in PDF in serie per Windows. Esporta anche in NWD. Offline, senza account. [Italiano](#italiano)*

![Tela principal](imagens/principal.png)

## Baixar

**[Baixar o instalador para Windows](https://github.com/Matheus-Piccolo/prosperus-view/releases/latest/download/Instalar-Prosperus-View.exe)** (125 MB). Não precisa de administrador. As outras versões ficam na [página de versões](https://github.com/Matheus-Piccolo/prosperus-view/releases).

O instalador ainda não tem assinatura digital, então o Windows pode mostrar um aviso. Clique em **Mais informações** e depois em **Executar assim mesmo**.

## Converter NWD em DWG, STEP ou IFC

1. Abra o arquivo `.nwd` ou `.nwc`. Não precisa ter o Navisworks instalado.
2. Clique em **Exportar** e escolha DWG, STEP ou IFC.
3. Abra o arquivo novo no seu programa de CAD.

![Janela de exportação com um NWD aberto](imagens/exportar.png)

O mesmo modelo, já convertido em DWG:

![Modelo convertido em DWG](imagens/convertido.png)

O caminho contrário também funciona: abra IFC, STEP, DWG ou DXF e exporte em **NWD** ou **NWC**.

**O que esperar da conversão**

- O NWD guarda o modelo em triângulos. Por isso a geometria sai em faces planas (STEP) ou malhas (DWG), boa para referência, medidas e interferências, mas sem o histórico de um sólido paramétrico.
- Modelos grandes geram arquivos STEP muito pesados. Prefira DWG ou IFC, ou oculte o que não interessa e marque **Somente o que está visível**.
- Converta só arquivos que você tem autorização para usar.

## Desenhos 2D e PDF em lote

O botão **Ambiente 2D** abre uma janela só para DWG e DXF.

![Planta aberta no ambiente 2D](imagens/desenho-2d.png)

- Mede distância, raio, ângulo e área, com encaixes de extremidade, meio, centro, interseção e outros
- Gerencia camadas e compara duas revisões do mesmo desenho
- Faz correções simples antes de imprimir: mover, copiar, girar, escalar, apagar, corrigir textos, notas e linhas. O original não muda; as edições vão para uma cópia
- Converte a versão de vários DWG e DXF de uma vez

**PDF em lote**, para publicar muitas folhas de uma vez:

![Lista de folhas do PDF em lote](imagens/pdf-em-lote.png)

- Reconhece a folha, a escala, o projeto, o número e a revisão pela moldura e pela legenda, mesmo em desenhos explodidos e sem atributos
- Cada folha pode sair do Model ou de um layout
- Nomes de arquivo montados com os dados da legenda, com preenchimento por arrasto, como nas planilhas
- Um PDF por folha, por desenho ou um só com todas, ou direto na impressora

![Janela de plotagem](imagens/plotagem.png)

As fontes SHX que não estão no computador são trocadas por fontes livres com a mesma largura de texto. Se você tiver as originais, coloque os arquivos na pasta de fontes do programa.

## Arquitetura

Abra o projeto em IFC e corte o prédio com a caixa de corte para ver os ambientes por dentro.

![Casa em IFC vista por fora](imagens/arquitetura.png)

![A mesma casa cortada, com os ambientes e os móveis](imagens/interior.png)

![Pavimento de uma clínica, cortado na horizontal](imagens/clinica.png)

## Peso e baricentro

Selecione uma peça, várias, ou calcule tudo o que está visível. O programa mostra peso, volume e centro de massa, e o baricentro aparece na tela e aceita medidas.

![Peso e baricentro de uma estrutura metálica](imagens/peso.png)

- Lê o material do arquivo quando ele existe. Quando falta, avisa, considera aço carbono e deixa você trocar
- Aceita peso digitado para uma peça ou para um grupo, como uma máquina comprada pronta
- Exporta a lista em CSV
- Suprime componentes, como nos programas de CAD: eles saem da vista, do peso e das exportações

![Peso e baricentro de uma máquina CNC aberta em STEP](imagens/maquina.png)

O cálculo usa o volume do modelo. Confira antes de usar em içamento ou transporte.

## Tubos vazados

Muitos modelos trazem o tubo como barra maciça, e o peso sai errado. O botão **Tubos vazados** coloca o furo na tela e nas contas, pela espessura ou schedule que está no arquivo ou no código da linha.

![Escolha da norma e da espessura por classe de linha](imagens/tubos.png)

Quando o arquivo não informa, você escolhe a norma por classe (ASME B36.10, ASME B36.19, EN 10220, EN 10255 ou EN ISO 1127) ou digita a espessura. Tês e válvulas continuam maciços.

## Quando o arquivo original muda

O programa percebe que um arquivo aberto foi alterado no disco e avisa no cartão dele. **Atualizar** lê a versão nova e mantém cores, peças movidas, ocultas e suprimidas, pesos, materiais, conjuntos, vistas e medidas. Se alguma peça alterada não existir mais, ele diz quantas.

![Aviso de arquivo alterado, com o botão Atualizar](imagens/atualizar.png)

Vale para todos os formatos. Em montagens do SolidWorks e do Inventor, os arquivos das peças também são vigiados.

## O que mais ele faz

- Abre vários arquivos ao mesmo tempo e junta tudo em uma cena
- Abre peças e montagens do SolidWorks e do Autodesk Inventor, com cores, sem precisar desses programas
- Abre nuvens de pontos de escaneamento 3D e as exporta junto dos modelos em NWD
- Mede distâncias em X, Y, Z e diagonal, trajetos com vários pontos, ângulos, áreas e coordenadas, em mm, cm, m e polegadas
- Cria linhas de eixo infinitas com marcação A, B, C ou 1, 2, 3 e cópias paralelas
- Coloca uma pessoa de 1,80 m na cena, para dar noção dos espaços
- Marca pontos de locação e anota no modelo, com relatório em PDF e BCF
- Coloca uma planta DWG sobre o modelo 3D
- Na árvore, marca o que exportar, dá zoom, isola, mostra uma prévia e muda a cor de cada item
- Usa menos memória em modelos grandes com o EcoMemory
- Corta o modelo com planos e caixa de corte
- Move e gira modelos inteiros ou peças avulsas
- Mostra e edita propriedades, como número e classe de linha de tubulação
- Verifica interferências (clash) e exporta relatório em HTML, CSV e BCF
- Filtra por material, perfil, nome, cor, peso, pavimento ou qualquer propriedade
- Atualiza a si mesmo por um pacote pequeno e assinado, só quando você manda
- Cria conjuntos de busca e vistas salvas com comentários
- Mostra sombreado, com arestas, arestas visíveis, arestas ocultas e raio-X
- Interface em português, inglês, italiano, espanhol, alemão e francês

![Árvore com itens marcados, cores e prévia](imagens/arvore.png)

Filtro avançado por material:

![Filtro avançado por material](imagens/filtro.png)

Distância do baricentro até um ponto da máquina, com os trechos em X, Y e Z:

![Medida a partir do baricentro em X, Y e Z](imagens/medidas.png)

| Interferências | Caixa de corte |
|---|---|
| ![Verificação de interferências](imagens/interferencias.png) | ![Caixa de corte](imagens/corte.png) |
| **Mover e girar** | **Arestas** |
| ![Mover um modelo](imagens/mover.png) | ![Modo com arestas](imagens/arestas.png) |

## Formatos

| Formato | Abre | Exporta |
|---|---|---|
| IFC (2x3, 4, 4x3) | Sim | Sim |
| STEP | Sim | Sim, em faces planas |
| DWG 3D | Sim | Sim, como malhas |
| DWG 2D | Sim | PDF e outras versões de DWG e DXF |
| DXF | Sim | PDF e outras versões, no ambiente 2D |
| NWD e NWC (Navisworks) | Sim | Sim |
| SLDPRT e SLDASM (SolidWorks 2015 ou mais novo) | Sim | Não |
| RVM e ATT (AVEVA E3D, PDMS) | Sim | Não |
| IPT e IAM (Autodesk Inventor) | Sim | Não |
| RVT (Revit, experimental) | Sim | Não |
| E57, LAS, LAZ, PLY, PTS, PTX e XYZ (nuvem de pontos) | Sim | Sim, dentro do NWD ou NWC |

## Privacidade

O programa funciona sem internet, não tem conta e não coleta dados. Seus arquivos ficam no seu computador.

A única conexão é a de atualização: o programa pergunta ao GitHub, no máximo uma vez por dia, qual é a última versão, e só baixa o pacote quando você manda. Nenhum arquivo ou dado seu é enviado. O GitHub conta essas consultas e vê o endereço de internet, como qualquer site. Vem ligada, e dá para desligar em Sobre. Cada pacote é assinado, e o programa recusa qualquer um que não confira.

## Limites conhecidos

- Projeto novo e feito por uma pessoa: confira medidas e exportações importantes no programa de origem.
- NWD, DWG, SolidWorks, Inventor e Revit são formatos fechados. Alguns arquivos podem não abrir ou perder detalhes.
- Inventor: a montagem usa as peças ao lado dela e, quando faltam, a imagem 3D que o Inventor guardou no próprio IAM. Nessas peças o peso é aproximado. Montagens salvas sem essa imagem precisam dos IPT.
- Revit: leitura experimental, e alguns elementos podem faltar.
- Só há versão para Windows de 64 bits.

Achou um erro? No programa, use **Sobre > Relatar problema**: ele abre uma Issue já preenchida, sem nomes de arquivos nem pastas, e você confere antes de enviar. Também dá para abrir a **Issue** direto aqui. Não envie arquivos confidenciais, porque as Issues são públicas.

## Mudou de nome

Até a versão 0.14.1 este programa se chamava Laguna 3D View. O instalador do Prosperus View troca a versão antiga e mantém as suas preferências.

## Compilar

Precisa de [Node.js](https://nodejs.org) e, para o instalador, do [NSIS](https://nsis.sourceforge.io).

```
npm install
npm start
npm run instalador
```

Os principais arquivos são `main.js` (janela e arquivos), `src/app.js` (interface), `src/viewer.js` (3D), `src/worker*.js` (leitura dos formatos) e `src/idiomas.json` (traduções). Para refazer `dwg/cadwasm.wasm.gz`, aplique `dwg/acadrust-modificacoes.patch` ao acadrust 0.7.0, compile `dwg/cadwasm` para `wasm32-unknown-unknown` e rode `wasm-bindgen --target web` e comprima o resultado com gzip. Os módulos `rvtwasm` e `cadnativo` são compilados do mesmo jeito, a partir de `dwg/rvtwasm/fonte` e `dwg/cadnativo/fonte`, e comprimidos com brotli (o segundo, dividido em três partes). As fontes de traço saem de `fontes.py`. No fim de `dwg/cadwasm.js` há uma função acrescentada à mão, `soltar`, que precisa ser mantida.

Os instaladores publicados são gerados pelo próprio GitHub a partir deste código, em `.github/workflows/publicar.yml`, e testados em um Windows antes de sair.

---

## English

Prosperus View converts Navisworks **NWD and NWC files to DWG, STEP or IFC**, and exports IFC, STEP, DWG and DXF models to **NWD**. You don't need Navisworks installed. It is also a full 3D viewer that opens all these formats in one scene. It is free, works offline and needs no account.

To convert: open the `.nwd` file, click **Export**, choose DWG, STEP or IFC.

NWD stores triangles, so the result is faceted geometry: flat faces in STEP and meshes in DWG. It works well for reference, measuring and coordination, but it is not a parametric solid. Large models make very heavy STEP files, so prefer DWG or IFC, or export only the visible parts. Convert only files you are allowed to use.

- Opens SolidWorks and Autodesk Inventor parts and assemblies, AVEVA RVM, Revit files (experimental) and 3D scan point clouds
- Measure distances (X, Y, Z and direct), multi-point paths, angles and coordinates
- Infinite grid lines with A, B, C or 1, 2, 3 labels
- Weight and centre of gravity of parts, machines or the whole model, with a material library; the centre of gravity can be measured from
- Hollow pipes: pipes drawn as solid bars get their bore on screen and in the weight, from the schedule in the file or a standard you choose (ASME, EN, ISO)
- Notices when an open file changes on disk; **Update** loads the new version and keeps what you did
- Advanced filter by material, profile, name, colour, weight or any property
- Section planes and section box
- Move and rotate whole models or single parts
- View and edit properties
- Clash detection with HTML, CSV and BCF reports
- Model tree: tick what to export, zoom, isolate, preview and colour any item
- 2D window for DWG and DXF: measuring, layers, comparing revisions, simple edits saved to a copy
- Batch PDF: finds sheet size, scale, number and revision from the frame and title block, with a plot dialog, CTB pens and direct printing

Up to version 0.14.1 it was called Laguna 3D View.

Download `Instalar-Prosperus-View.exe` from the [releases page](https://github.com/Matheus-Piccolo/prosperus-view/releases/latest). The installer and the interface follow your Windows language: English, Portuguese, Italian, Spanish, German or French. The installer is not code-signed yet, so Windows may warn you: choose **More info**, then **Run anyway**.

---

## Italiano

Prosperus View converte i file **NWD e NWC di Navisworks in DWG, STEP o IFC** ed esporta modelli IFC, STEP, DWG e DXF in **NWD**. Non serve avere Navisworks installato. È anche un visualizzatore 3D completo che apre tutti questi formati nella stessa scena. È gratuito, funziona offline e non richiede un account.

Per convertire: apri il file `.nwd`, clicca **Esporta** e scegli DWG, STEP o IFC.

Il formato NWD contiene triangoli, quindi il risultato è una geometria a facce piane in STEP e a mesh in DWG. Va bene come riferimento, per misurare e per il coordinamento, ma non è un solido parametrico. I modelli grandi producono file STEP molto pesanti: meglio DWG o IFC, oppure esporta solo ciò che è visibile. Converti solo file che sei autorizzato a usare.

- Apre parti e assiemi di SolidWorks e Autodesk Inventor, RVM di AVEVA, file Revit (sperimentale) e nuvole di punti da scansione 3D
- Misure di distanze (X, Y, Z e diretta), percorsi a più punti, angoli e coordinate
- Linee d'asse infinite con etichette A, B, C o 1, 2, 3
- Peso e baricentro di pezzi, macchine o dell'intero modello, con libreria di materiali; si può misurare a partire dal baricentro
- Tubi cavi: i tubi disegnati pieni ricevono il foro a schermo e nel peso, dallo schedule nel file o dalla norma scelta (ASME, UNI EN, ISO)
- Avvisa quando un file aperto cambia su disco; **Aggiorna** carica la nuova versione e mantiene il lavoro fatto
- Filtro avanzato per materiale, profilo, nome, colore, peso o qualsiasi proprietà
- Piani e box di sezione
- Spostamento e rotazione di modelli o singoli pezzi
- Lettura e modifica delle proprietà
- Controllo delle interferenze con report HTML, CSV e BCF
- Albero del modello: spunta cosa esportare, zoom, isola, anteprima e colore di ogni elemento
- Ambiente 2D per DWG e DXF: misure, layer, confronto tra revisioni, piccole modifiche salvate in una copia
- PDF in serie: riconosce formato, scala, numero e revisione dalla squadratura e dal cartiglio, con finestra di stampa, penne CTB e stampa diretta

Fino alla versione 0.14.1 si chiamava Laguna 3D View.

Scarica `Instalar-Prosperus-View.exe` dalla [pagina delle versioni](https://github.com/Matheus-Piccolo/prosperus-view/releases/latest). L'interfaccia segue la lingua di Windows. L'installer non ha ancora una firma digitale: se Windows mostra un avviso, scegli **Ulteriori informazioni** e poi **Esegui comunque**.

---

## Créditos e licenças

Feito por Matheus Gonçalves Piccolo com Claude Code. Contato: abra uma Issue neste repositório ou fale comigo no [LinkedIn](https://it.linkedin.com/in/matheus-goncalves-piccolo-48473a252).

O código do Prosperus View está sob a licença [MIT](LICENSE). Ele usa web-ifc (MPL 2.0), OpenCASCADE e occt-import-js (LGPL 2.1), acadrust (MPL 2.0), NwcIO, three.js, three-mesh-bvh, fflate e Electron (MIT), e as letras Hershey. Os textos completos estão em [LICENCAS.txt](LICENCAS.txt).

Os modelos das imagens são públicos:

- Clínica, estrutura metálica e dutos: BSI (2020) "Medical-Dental Test Files", buildingSMART International, [CC BY 4.0](https://github.com/buildingsmart-community/Community-Sample-Test-Files). Cores alteradas, lajes e outras peças ocultas e formatos convertidos.
- Fresadora CNC: [Evo, da Mekanika](https://github.com/mekanika-dev/evo), © 2025 Mekanika SRL, CERN-OHL-S 2.0. O modelo foi só aberto e medido, sem mudanças. A Mekanika não tem vínculo com este programa.
- Casa e desenhos 2D: BSI (2020) "Duplex Apartment Test Files", buildingSMART International, [CC BY 4.0](https://github.com/buildingsmart-community/Community-Sample-Test-Files). Cores alteradas, e folhas 2D geradas a partir do modelo.
- Tubulação da janela de espessuras: modelo de exemplo do próprio projeto.

Autodesk, AutoCAD e Navisworks são marcas da Autodesk, Inc. Este programa não tem vínculo com a Autodesk.
