O Prosperus View agora calcula **peso e baricentro**, trata **tubos vazados** e percebe quando o **arquivo original mudou**, sem perder o que você fez.

Baixe **Instalar-Prosperus-View.exe** e abra. Ele troca a versão antiga e mantém as suas preferências. Se o Windows mostrar um aviso, clique em **Mais informações** e depois em **Executar assim mesmo**.

**Correção da 0.24.1:** montagens do SolidWorks podiam abrir com peças fora do lugar e cores trocadas. Se você tem a 0.24.0, atualize.

**Novo na 0.24.7:** corrigida a exportação de modelos enormes para Navisworks, que podia parar no meio.

**Novo na 0.24.6:** um NWD editado sai igual ao original, menos no que foi mexido: cores, transparência, fundo, luzes e itens ocultos são mantidos.

**Novo na 0.24.5:** a exportação para Navisworks usa vários núcleos, e o arquivo sai bem menor, porque peças iguais são gravadas uma vez só.

**Novo na 0.24.4:** modelos enormes podem ser exportados sem faltar memória, e o botão direito ganhou escalar, informar peso, marcar na árvore e exportar a seleção.

**Novo na 0.24.3:**

- Montagens do Inventor abrem mesmo com peças faltando ou que antes eram recusadas, com as posições e as cores da montagem salva
- **Volume** no Ambiente 3D: contorne a base e dê a altura, digitada ou marcada no modelo

[English](#english) · [Italiano](#italiano)

## Arquivo que mudou no disco

![Aviso de arquivo alterado](https://raw.githubusercontent.com/Matheus-Piccolo/prosperus-view/main/imagens/atualizar.png)

- Aviso amarelo no cartão do modelo quando o arquivo é salvo de novo no programa de origem. Vale para todos os formatos
- **Atualizar** lê a versão nova e mantém cores, peças movidas, ocultas e suprimidas, pesos, materiais, conjuntos, vistas e medidas
- **Substituir** por outra versão do arquivo e **Limpar alterações**
- Em montagens do SolidWorks e do Inventor, as peças também são vigiadas

## Peso e baricentro

![Peso de uma estrutura metálica](https://raw.githubusercontent.com/Matheus-Piccolo/prosperus-view/main/imagens/peso.png)

- Peso, volume e centro de massa de uma peça, de várias ou de tudo o que está visível
- Biblioteca de materiais, com o material lido do arquivo quando existe
- Peso digitado para peças ou grupos, como máquinas
- O baricentro na tela aceita medidas

## Tubos vazados

- Tubos desenhados como barra maciça aparecem e pesam com furo
- Espessura lida do arquivo ou do schedule no código da linha. Quando falta, você escolhe a norma por classe (ASME, EN, ISO) ou digita

## E mais

- **Filtro avançado** por material, perfil, nome, cor, peso ou qualquer propriedade
- **Suprimir** componentes, como nos programas de CAD
- **Tab** esconde a peça e **Shift+Tab** traz de volta
- **Menu do botão direito**, transparência por peça e prévia na árvore
- **Relatar problema**: abre uma Issue já preenchida, sem nomes de arquivos
- **Atualização pelo próprio programa**, com pacote pequeno e assinado
- Corrigido: com o EcoMemory ligado, desenhos DWG e DXF abriam em branco no Ambiente 2D

A lista completa está em [NOVIDADES.md](https://github.com/Matheus-Piccolo/prosperus-view/blob/main/NOVIDADES.md).

**Limites:** o peso vem do volume do modelo e das densidades escolhidas; confira antes de usar em içamento ou transporte. Tês e válvulas continuam maciços. Numa montagem do SolidWorks, a posição das peças é a da última vez em que a montagem foi salva.

---

### English

**Fixed in 0.24.1:** SolidWorks assemblies could open with misplaced parts and wrong colours. If you have 0.24.0, please update.

Prosperus View now calculates **weight and centre of gravity**, handles **hollow pipes** and notices when the **original file has changed**, keeping your work.

- **Changed files:** a yellow notice appears on the model card when the file is saved again in its original program. **Update** loads the new version and keeps colours, moved, hidden and suppressed parts, weights, materials, sets, views and measurements. All formats
- **Weight and centre of gravity** of parts, groups or the whole model, with a material library and typed weights; you can measure from the centre of gravity
- **Hollow pipes:** pipes drawn as solid bars get their bore, from the thickness or schedule in the file, or from the standard you choose (ASME, EN, ISO)
- **Advanced filter** by material, profile, name, colour, weight or any property
- **Suppress** components, right-click menu, transparency per part
- **Report a problem** opens a prefilled issue without file names
- **Built-in updates** with a small signed package
- Fixed: DWG and DXF drawings opened blank in the 2D window with EcoMemory on

Weights come from model volume and the chosen densities. Check them before lifting or transport.

### Italiano

**Corretto nella 0.24.1:** gli assiemi SolidWorks potevano aprirsi con parti fuori posto e colori sbagliati. Se hai la 0.24.0, aggiorna.

Prosperus View ora calcola **peso e baricentro**, gestisce i **tubi cavi** e si accorge quando il **file originale è cambiato**, mantenendo il lavoro fatto.

- **File modificati:** un avviso giallo compare sulla scheda del modello quando il file viene salvato di nuovo nel programma d'origine. **Aggiorna** carica la nuova versione e mantiene colori, pezzi spostati, nascosti e soppressi, pesi, materiali, insiemi, viste e misure. Tutti i formati
- **Peso e baricentro** di pezzi, gruppi o dell'intero modello, con libreria di materiali e pesi inseriti a mano; si può misurare dal baricentro
- **Tubi cavi:** i tubi disegnati pieni ricevono il foro, dallo spessore o schedule nel file o dalla norma scelta (ASME, UNI EN, ISO)
- **Filtro avanzato** per materiale, profilo, nome, colore, peso o qualsiasi proprietà
- **Sopprimi** componenti, menu del tasto destro, trasparenza per pezzo
- **Segnala un problema** apre una segnalazione già compilata, senza nomi di file
- **Aggiornamento integrato** con un pacchetto piccolo e firmato
- Corretto: con EcoMemory attivo i disegni DWG e DXF si aprivano vuoti nell'ambiente 2D

Il peso deriva dal volume del modello e dalle densità scelte. Verificalo prima di sollevamenti o trasporti.

---

Modelo das imagens: BSI (2020) "Medical-Dental Test Files", buildingSMART International, [CC BY 4.0](https://github.com/buildingsmart-community/Community-Sample-Test-Files), com cores alteradas e peças ocultas.
