**O que melhorou na 0.24.7: exportar para o Navisworks ficou mais rápido, mais leve e fiel ao original.**

Baixe **Instalar-Prosperus-View.exe** e abra. Ele troca a versão antiga e mantém as suas preferências. Se o Windows mostrar um aviso, clique em **Mais informações** e depois em **Executar assim mesmo**. Quem já tem a 0.24.1 ou mais nova pode atualizar pelo próprio programa.

[English](#english) · [Italiano](#italiano)

## Exportação para Navisworks

- **Igual ao original:** um NWD editado e exportado de novo em NWD muda só no que você mexeu. Cores, transparência, materiais, fundo, luzes, câmera e itens ocultos ficam como estavam
- **Mais rápida:** o trabalho é dividido entre vários núcleos do processador. Num teste com 34 mil peças, caiu de 62 para 28 segundos, num computador de 2 núcleos
- **Arquivo sem inchar:** o NWD editado fica do tamanho do original, sem copiar as propriedades em cada peça. Ao converter de outros formatos, peças iguais são gravadas uma vez só
- **Modelos enormes:** a exportação usa o disco em vez de encher a memória, avisa quando vai demorar, mostra a porcentagem e pode ser cancelada. Vale também para IFC e STEP
- **DWG em partes:** um modelo que não cabe em um DWG só sai em vários arquivos, na mesma posição
- Corrigido: cores muito escuras viravam preto

## Botão direito

- O menu completo aparece também com a ferramenta **Janela**
- Novo: **Escalar** só as peças selecionadas, **Informar peso**, **Marcar na árvore**, **Exportar a seleção** e **Salvar como conjunto**

**Limites:** a cópia fiel vale para um NWD exportado sozinho em NWD. Juntando modelos, dividindo em lotes, com tubos vazados ou com pouca memória livre, o arquivo é montado do zero e pode mudar o fundo e os materiais. Quando você apaga peças, as vistas salvas e os conjuntos do Navisworks não vão para o arquivo novo.

---

Também nas versões 0.24: **peso e baricentro**, **tubos vazados**, aviso de **arquivo que mudou no disco**, montagens do Inventor com peças faltando e **Volume** no Ambiente 3D.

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

**New in 0.24.7: exporting to Navisworks is now faster, lighter and faithful to the original.**

- **Same as the original:** an NWD you edit and export as NWD again changes only where you changed it. Colours, transparency, materials, background, lights, camera and hidden items stay as they were
- **Faster:** the work is split across several processor cores. In a test with 34,000 parts it went from 62 to 28 seconds on a 2-core computer
- **No more bloated files:** an edited NWD stays about the size of the original, without copying properties into every part. When converting from other formats, identical parts are written once
- **Huge models:** the export uses the disk instead of filling the memory, shows the percentage and can be cancelled. Also for IFC and STEP
- **DWG in parts:** a model too big for one DWG is split into several files, in the same position
- **Right-click menu** now complete with the Window tool, plus scale, set weight, mark in tree, export selection and save as set

**Limits:** the faithful copy applies to a single NWD exported as NWD. When merging models, splitting into batches, with hollow pipes or with little free memory, the file is rebuilt and the background and materials may differ. When you delete parts, Navisworks saved viewpoints and sets are not carried over.

Also in the 0.24 versions: **weight and centre of gravity**, **hollow pipes** and a notice when the **original file has changed**.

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

**Novità della 0.24.7: l'esportazione per Navisworks ora è più veloce, più leggera e fedele all'originale.**

- **Uguale all'originale:** un NWD modificato ed esportato di nuovo in NWD cambia solo dove sei intervenuto. Colori, trasparenza, materiali, sfondo, luci, camera ed elementi nascosti restano com'erano
- **Più veloce:** il lavoro è diviso tra più core del processore. In una prova con 34 mila pezzi è passata da 62 a 28 secondi su un computer a 2 core
- **File non più gonfiati:** un NWD modificato resta grande più o meno come l'originale, senza copiare le proprietà in ogni pezzo. Convertendo da altri formati, i pezzi uguali sono scritti una volta sola
- **Modelli enormi:** l'esportazione usa il disco invece di riempire la memoria, mostra la percentuale e si può annullare. Vale anche per IFC e STEP
- **DWG in parti:** un modello troppo grande per un solo DWG viene diviso in più file, nella stessa posizione
- **Menu del tasto destro** completo anche con lo strumento Finestra, con scala, peso, segna nella struttura, esporta la selezione e salva come insieme

**Limiti:** la copia fedele vale per un solo NWD esportato in NWD. Unendo modelli, dividendo in lotti, con tubi cavi o con poca memoria libera, il file viene ricostruito e sfondo e materiali possono cambiare. Se elimini dei pezzi, le viste salvate e i gruppi di Navisworks non passano al nuovo file.

Anche nelle versioni 0.24: **peso e baricentro**, **tubi cavi** e l'avviso quando il **file originale è cambiato**.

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
