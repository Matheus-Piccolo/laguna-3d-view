Agora o Prosperus View abre peças e montagens do **Autodesk Inventor** e do **SolidWorks**, além de nuvens de pontos, AVEVA e Revit.

Baixe **Instalar-Prosperus-View.exe** e abra. Ele troca a versão antiga e mantém as suas preferências. Se o Windows mostrar um aviso, clique em **Mais informações** e depois em **Executar assim mesmo**.

[English](#english) · [Italiano](#italiano)

## Novos formatos

- **Autodesk Inventor (IPT e IAM):** peças, montagens e submontagens, com cores. Testado com arquivos das versões 2015 a 2027
- **SolidWorks (SLDPRT e SLDASM):** de 2015 em diante, com árvore, cores, materiais e propriedades
- **Nuvens de pontos:** E57, LAS, LAZ, PLY, PTS, PTX e XYZ. Dá para medir nos pontos e exportar tudo junto em NWD ou NWC
- **AVEVA E3D e PDMS (RVM e ATT):** com hierarquia, cores e atributos
- **Revit (RVT):** leitura experimental; alguns elementos podem faltar

Nenhum desses programas precisa estar instalado. SolidWorks, Inventor, AVEVA e Revit podem ser convertidos em IFC, STEP, DWG, NWD e NWC.

## Medir e marcar

![Linhas de eixo e medida em X, Y e Z](https://raw.githubusercontent.com/Matheus-Piccolo/prosperus-view/main/imagens/medidas.png)

- **Distância** com os trechos em X, Y e Z e a diagonal. A tecla **M** agora mede; **Shift+M** limpa as medidas
- **Trajeto** por vários pontos, com o total e cada trecho
- **Linhas infinitas** com marcação A, B, C ou 1, 2, 3 e cópias paralelas por distância
- **Pessoa** de 1,80 m para dar noção dos espaços
- **Anotações** com frases prontas em seis idiomas, e um painel para mostrar ou esconder cada tipo

## Interface

- **Janela Abrir nova**, com miniaturas, prévia em 3D, pastas favoritas, Dropbox e OneDrive
- **Barra de ferramentas** usa a largura toda, pode ser ampliada e funciona melhor nos seis idiomas
- **Eixo Y na vertical**, como opção, pelo botão direito no cubo
- **Interferências** com botão próprio na barra
- Trocar o idioma vale para as janelas 3D e 2D

A lista completa, versão por versão, está em [NOVIDADES.md](https://github.com/Matheus-Piccolo/prosperus-view/blob/main/NOVIDADES.md).

**Limites:** uma peça ou montagem do Inventor que não possa ser lida por completo não abre, e o programa sugere exportar em STEP. Deixe as peças na mesma pasta da montagem. Confira medidas e exportações importantes no programa de origem.

---

### English

Prosperus View now opens **Autodesk Inventor** and **SolidWorks** parts and assemblies, plus point clouds, AVEVA and Revit files.

- **Inventor (IPT, IAM)**, tested with files from versions 2015 to 2027, and **SolidWorks (SLDPRT, SLDASM)** from 2015 on, with colours
- **Point clouds:** E57, LAS, LAZ, PLY, PTS, PTX and XYZ, also exported inside NWD and NWC
- **AVEVA RVM** with attributes, and **Revit RVT** (experimental, some elements may be missing)
- Distances show X, Y, Z and the direct length; multi-point paths; infinite grid lines with labels
- New Open window with thumbnails, 3D preview and favourite folders
- Ready-made annotation phrases in six languages, and a panel to show or hide each type
- Optional Y-up axis

An Inventor file that cannot be read completely is not opened; the program suggests exporting STEP instead.

### Italiano

Prosperus View ora apre parti e assiemi di **Autodesk Inventor** e **SolidWorks**, oltre a nuvole di punti, file AVEVA e Revit.

- **Inventor (IPT, IAM)**, provato con file dalle versioni 2015 alla 2027, e **SolidWorks (SLDPRT, SLDASM)** dal 2015 in poi, con i colori
- **Nuvole di punti:** E57, LAS, LAZ, PLY, PTS, PTX e XYZ, esportate anche dentro NWD e NWC
- **AVEVA RVM** con gli attributi e **Revit RVT** (sperimentale, alcuni elementi possono mancare)
- Le distanze mostrano X, Y, Z e la diagonale; percorsi a più punti; linee d'asse infinite con etichette
- Nuova finestra Apri con miniature, anteprima 3D e cartelle preferite
- Frasi pronte per le annotazioni in sei lingue e un pannello per mostrare o nascondere ogni tipo
- Asse Y verticale, come opzione

Un file Inventor che non può essere letto per intero non viene aperto: il programma suggerisce di esportare in STEP.

---

Modelo das imagens: BSI (2020) "Duplex Apartment Test Files", buildingSMART International, [CC BY 4.0](https://github.com/buildingsmart-community/Community-Sample-Test-Files), com cores alteradas.
