<p align="center"><img src="imagens/icone.png" width="120" alt="Laguna 3D View"></p>

# Laguna 3D View

**Visualizador 3D gratuito de IFC, STEP, DWG e Navisworks (NWD/NWC) para Windows. Funciona offline e sem login.**

*Free offline 3D viewer for IFC, STEP, DWG and Navisworks (NWD/NWC) files on Windows. No account needed. [English below](#english).*

![Tela principal](imagens/principal.png)

## Baixar

Baixe o arquivo `Instalar-Laguna-3D-View.exe` na [página de versões](https://github.com/Matheus-Piccolo/laguna-3d-view/releases/latest) e abra. Não precisa de administrador.

O instalador ainda não tem assinatura digital, então o Windows pode mostrar um aviso. Clique em **Mais informações** e depois em **Executar assim mesmo**.

## O que ele faz

- Abre vários arquivos ao mesmo tempo e junta tudo em uma cena
- Mede distâncias, ângulos e coordenadas em mm, cm, m e polegadas
- Corta o modelo com planos e caixa de corte
- Move e gira modelos inteiros ou peças avulsas
- Mostra e edita propriedades, como número e classe de linha de tubulação
- Verifica interferências (clash) e exporta relatório em HTML, CSV e BCF
- Cria conjuntos de busca e vistas salvas com comentários
- Mostra sombreado, com arestas, arestas visíveis, arestas ocultas e raio-X
- Interface em português, inglês, italiano, espanhol, alemão e francês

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

Laguna 3D View opens IFC, STEP, DWG and Navisworks files together in one 3D scene. It is free, works offline and needs no account.

- Measure distances, angles and coordinates
- Section planes and section box
- Move and rotate whole models or single parts
- View and edit properties
- Clash detection with HTML, CSV and BCF reports
- Convert between IFC, STEP, DWG, NWD and NWC

Download `Instalar-Laguna-3D-View.exe` from the [releases page](https://github.com/Matheus-Piccolo/laguna-3d-view/releases/latest). The installer and the interface follow your Windows language: English, Portuguese, Italian, Spanish, German or French. The installer is not code-signed yet, so Windows may warn you: choose **More info**, then **Run anyway**.

## Créditos e licenças

Feito por Matheus Gonçalves Piccolo com Claude Code. Contato: abra uma Issue neste repositório ou fale comigo no [LinkedIn](https://it.linkedin.com/in/matheus-goncalves-piccolo-48473a252).

O código do Laguna 3D View está sob a licença [MIT](LICENSE). Ele usa web-ifc (MPL 2.0), OpenCASCADE e occt-import-js (LGPL 2.1), acadrust (MPL 2.0), NwcIO, three.js, three-mesh-bvh, fflate e Electron (MIT). Os textos completos estão em [LICENCAS.txt](LICENCAS.txt).

Autodesk, AutoCAD e Navisworks são marcas da Autodesk, Inc. Este programa não tem vínculo com a Autodesk.
