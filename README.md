<p align="center"><img src="imagens/icone.png" width="120" alt="Laguna 3D View"></p>

# Laguna 3D View

**Converte NWD do Navisworks em geometria CAD (DWG, STEP e IFC) e também grava NWD. Visualizador 3D gratuito para Windows, offline e sem login.**

*Free NWD to DWG, STEP and IFC converter and 3D viewer for Windows. It also writes NWD. Offline, no account. [English](#english)*

*Convertitore gratuito da NWD a DWG, STEP e IFC e visualizzatore 3D per Windows. Esporta anche in NWD. Offline, senza account. [Italiano](#italiano)*

![Tela principal](imagens/principal.png)

## Baixar

**[Baixar o instalador para Windows](https://github.com/Matheus-Piccolo/laguna-3d-view/releases/latest/download/Instalar-Laguna-3D-View.exe)** (109 MB). Não precisa de administrador. As outras versões ficam na [página de versões](https://github.com/Matheus-Piccolo/laguna-3d-view/releases).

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

## O que mais ele faz

- Abre vários arquivos ao mesmo tempo e junta tudo em uma cena
- Mede distâncias, ângulos e coordenadas em mm, cm, m e polegadas
- Corta o modelo com planos e caixa de corte
- Move e gira modelos inteiros ou peças avulsas
- Mostra e edita propriedades, como número e classe de linha de tubulação
- Verifica interferências (clash) e exporta relatório em HTML, CSV e BCF
- Cria conjuntos de busca e vistas salvas com comentários
- Mostra sombreado, com arestas, arestas visíveis, arestas ocultas e raio-X
- Interface em português, inglês, italiano, espanhol, alemão e francês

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
| DXF | Sim | Não |
| NWD e NWC (Navisworks) | Sim | Sim |

## Privacidade

O programa não usa a internet, não tem conta e não coleta dados. Seus arquivos ficam no seu computador.

## Limites conhecidos

- Projeto novo e feito por uma pessoa: confira medidas e exportações importantes no programa de origem.
- NWD e DWG são formatos fechados. Alguns arquivos podem não abrir ou perder detalhes.
- Só há versão para Windows de 64 bits.

Achou um erro? Abra uma **Issue** com a versão do programa e o que aconteceu. Não envie arquivos confidenciais, porque as Issues são públicas.

## Compilar

Precisa de [Node.js](https://nodejs.org) e, para o instalador, do [NSIS](https://nsis.sourceforge.io).

```
npm install
npm start
npm run instalador
```

Os principais arquivos são `main.js` (janela e arquivos), `src/app.js` (interface), `src/viewer.js` (3D), `src/worker*.js` (leitura dos formatos) e `src/idiomas.json` (traduções). Para refazer `dwg/cadwasm.wasm.gz`, aplique `dwg/acadrust-modificacoes.patch` ao acadrust 0.7.0, compile `dwg/cadwasm` para `wasm32-unknown-unknown` e rode `wasm-bindgen --target web` e comprima o resultado com gzip.

Os instaladores publicados são gerados pelo próprio GitHub a partir deste código, em `.github/workflows/publicar.yml`, e testados em um Windows antes de sair.

---

## English

Laguna 3D View converts Navisworks **NWD and NWC files to DWG, STEP or IFC**, and exports IFC, STEP, DWG and DXF models to **NWD**. You don't need Navisworks installed. It is also a full 3D viewer that opens all these formats in one scene. It is free, works offline and needs no account.

To convert: open the `.nwd` file, click **Export**, choose DWG, STEP or IFC.

NWD stores triangles, so the result is faceted geometry: flat faces in STEP and meshes in DWG. It works well for reference, measuring and coordination, but it is not a parametric solid. Large models make very heavy STEP files, so prefer DWG or IFC, or export only the visible parts. Convert only files you are allowed to use.

- Measure distances, angles and coordinates
- Section planes and section box
- Move and rotate whole models or single parts
- View and edit properties
- Clash detection with HTML, CSV and BCF reports

Download `Instalar-Laguna-3D-View.exe` from the [releases page](https://github.com/Matheus-Piccolo/laguna-3d-view/releases/latest). The installer and the interface follow your Windows language: English, Portuguese, Italian, Spanish, German or French. The installer is not code-signed yet, so Windows may warn you: choose **More info**, then **Run anyway**.

---

## Italiano

Laguna 3D View converte i file **NWD e NWC di Navisworks in DWG, STEP o IFC** ed esporta modelli IFC, STEP, DWG e DXF in **NWD**. Non serve avere Navisworks installato. È anche un visualizzatore 3D completo che apre tutti questi formati nella stessa scena. È gratuito, funziona offline e non richiede un account.

Per convertire: apri il file `.nwd`, clicca **Esporta** e scegli DWG, STEP o IFC.

Il formato NWD contiene triangoli, quindi il risultato è una geometria a facce piane in STEP e a mesh in DWG. Va bene come riferimento, per misurare e per il coordinamento, ma non è un solido parametrico. I modelli grandi producono file STEP molto pesanti: meglio DWG o IFC, oppure esporta solo ciò che è visibile. Converti solo file che sei autorizzato a usare.

- Misure di distanze, angoli e coordinate
- Piani e box di sezione
- Spostamento e rotazione di modelli o singoli pezzi
- Lettura e modifica delle proprietà
- Controllo delle interferenze con report HTML, CSV e BCF

Scarica `Instalar-Laguna-3D-View.exe` dalla [pagina delle versioni](https://github.com/Matheus-Piccolo/laguna-3d-view/releases/latest). L'interfaccia segue la lingua di Windows. L'installer non ha ancora una firma digitale: se Windows mostra un avviso, scegli **Ulteriori informazioni** e poi **Esegui comunque**.

---

## Créditos e licenças

Feito por Matheus Gonçalves Piccolo com Claude Code. Contato: abra uma Issue neste repositório ou fale comigo no [LinkedIn](https://it.linkedin.com/in/matheus-goncalves-piccolo-48473a252).

O código do Laguna 3D View está sob a licença [MIT](LICENSE). Ele usa web-ifc (MPL 2.0), OpenCASCADE e occt-import-js (LGPL 2.1), acadrust (MPL 2.0), NwcIO, three.js, three-mesh-bvh, fflate e Electron (MIT). Os textos completos estão em [LICENCAS.txt](LICENCAS.txt).

Os modelos das imagens são públicos: BSI (2020) "Duplex Apartment Test Files", buildingSMART International, [CC BY 4.0](https://github.com/buildingsmart-community/Community-Sample-Test-Files) (cores alteradas e formatos convertidos), e a casa de exemplo AC20-FZK-Haus, do KIT (Karlsruhe Institute of Technology).

Autodesk, AutoCAD e Navisworks são marcas da Autodesk, Inc. Este programa não tem vínculo com a Autodesk.
