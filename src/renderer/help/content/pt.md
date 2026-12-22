# Primeiros passos {#start}

Este programa abre, lê, anota, preenche, assina e imprime arquivos PDF. Ele funciona inteiramente neste computador: não precisa de conexão com a internet e não envia nada a lugar nenhum.

## A janela

- A barra de ferramentas no topo reúne os comandos mais usados. Aponte para um botão para ver o nome e o atalho de teclado dele.
- Cada documento aberto tem uma guia acima da barra de ferramentas. Clique em uma guia para trazer o documento dela para a frente; [[shortcut:nextTab]] e [[shortcut:prevTab]] percorrem as guias.
- [[icon:PanelLeft]] [[ui:toolbar.toggleSidebar]] ([[shortcut:toggleSidebar]]) mostra a barra lateral com as páginas, o sumário do documento e os seus marcadores.
- [[icon:PenTool]] [[ui:toolbar.tools]] abre o painel de ferramentas à direita: anotações, desenho, assinaturas, ferramentas de página e conversões.
- [[icon:Settings]] [[ui:settings.title]] ([[shortcut:settings]]) altera a aparência e o funcionamento do programa.
- [[icon:CircleHelp]] [[ui:help.title]] abre esta ajuda, [[ui:tour.show]] (o tour curto da primeira inicialização) e [[ui:report.menu]], que prepara um relatório de um problema para você copiar ou salvar; o programa não envia nada.

## Primeiros passos

1. Abra um PDF com [[icon:FolderOpen]] [[ui:toolbar.open]] ou [[shortcut:open]]. Veja [[page:open|Abrir documentos]].
2. Percorra as páginas com a roda do mouse, ou digite um número de página na caixa da barra de ferramentas ([[shortcut:goToPage]] leva você até ela); no modo de página única, [[shortcut:nextPage]] e [[shortcut:prevPage]] viram as páginas.
3. Adicione anotações ou uma assinatura em [[icon:PenTool]] [[ui:toolbar.tools]]. Veja [[page:notes|Anotações e marcações]].
4. Salve as alterações com [[icon:Save]] [[ui:settings.shortcuts.commands.save]] ou [[shortcut:save]]. Se você abriu o arquivo pela lista de arquivos recentes ou o arrastou para a janela, o programa pergunta onde salvá-lo na primeira vez.

> Pressione [[shortcut:help]] a qualquer momento para abrir esta ajuda. A caixa de pesquisa dela encontra todas as páginas que mencionam uma palavra.

## Salvar

- [[icon:Save]] [[ui:settings.shortcuts.commands.save]] ([[shortcut:save]]), na barra de ferramentas, salva o documento. Ele fica esmaecido enquanto não há nada para salvar.
- [[icon:SavePen]] [[ui:settings.shortcuts.commands.saveAs]] ([[shortcut:saveAs]]) salva o documento com outro nome ou em outra pasta.
- Em uma janela estreita, [[ui:settings.shortcuts.commands.saveAs]] fica no menu [[icon:Ellipsis]] [[ui:toolbar.more]]; em uma janela muito estreita, [[ui:toolbar.print]] também.
- [[settings:saving|As configurações de Salvamento]] decidem se [[shortcut:save]] salva por cima do arquivo ou pergunta onde salvar a cada vez. Se pergunta a cada vez, [[ui:settings.shortcuts.commands.save]] nunca fica esmaecido.

# Abrir documentos {#open}

## Abrir um arquivo

- Clique em [[icon:FolderOpen]] [[ui:toolbar.open]] na barra de ferramentas, ou pressione [[shortcut:open]], e escolha um ou mais arquivos PDF.
- Ou arraste arquivos PDF do Explorador de Arquivos para a janela.
- Sem nenhum documento aberto, a tela inicial mostra [[ui:welcome.open]] e os arquivos abertos recentemente em [[ui:welcome.recent]]. Clique em um deles para abri-lo novamente; [[icon:X]] [[ui:welcome.remove]] tira-o da lista.
- Para abrir arquivos PDF no Explorador de Arquivos com um clique duplo, torne este programa o programa de PDF padrão: veja [[page:faq|Perguntas e respostas]].

## Guias

Cada documento é aberto em uma guia própria. Feche uma guia com o [[icon:X]] dela ou com [[shortcut:closeTab]]. Se o documento tiver alterações não salvas, o programa pergunta antes se você quer salvá-las.

Clique com o botão direito em uma guia, ou pressione Shift+F10 nela, para mais dois comandos: [[ui:convert.showInFolder]] mostra o arquivo no Explorador de Arquivos, e [[ui:tabs.copyPath]] copia o caminho completo do arquivo para a área de transferência. Para um arquivo em um compartilhamento de rede, só [[ui:tabs.copyPath]] é oferecido.

## Documentos protegidos por senha

Um documento que precisa de senha para ser aberto pede a senha antes de ser exibido. Digite-a e escolha [[ui:password.ok]]. A senha é mantida somente enquanto a guia estiver aberta.

> Alguns documentos limitam o que pode ser feito com eles: imprimir, copiar texto, adicionar anotações, preencher formulários ou alterar páginas. O programa respeita esses limites e avisa quando algo não é permitido.

## Arquivos danificados

Se um arquivo estiver danificado, o programa tenta repará-lo para abri-lo e avisa. Para manter o documento reparado, salve-o com um novo nome usando [[shortcut:saveAs]].

# Visualizar páginas {#view}

## Zoom

- [[icon:ZoomIn]] [[ui:toolbar.zoomIn]] ([[shortcut:zoomIn]]) e [[icon:ZoomOut]] [[ui:toolbar.zoomOut]] ([[shortcut:zoomOut]]) aumentam ou diminuem as páginas. Ctrl com a roda do mouse também aplica zoom.
- O menu de zoom entre eles oferece [[ui:toolbar.fitPage]] ([[shortcut:fitPage]]), [[ui:toolbar.fitWidth]] ([[shortcut:fitWidth]]) e tamanhos de 50% a 400%. [[shortcut:zoomReset]] mostra as páginas no tamanho real.

## Layout das páginas

O menu [[ui:toolbar.viewMode]] escolhe como as páginas são dispostas:

- [[icon:File]] [[ui:toolbar.viewSingle]]: uma página por vez; [[shortcut:nextPage]] e [[shortcut:prevPage]] viram as páginas.
- [[icon:StretchVertical]] [[ui:toolbar.viewContinuous]]: as páginas uma abaixo da outra.
- [[icon:BookOpen]] [[ui:toolbar.viewTwoPage]]: duas páginas lado a lado, como um livro aberto.

[[shortcut:firstPage]] e [[shortcut:lastPage]] vão para a primeira e a última página. [[shortcut:goToPage]] põe o cursor na caixa do número da página na barra de ferramentas: digite um número e pressione Enter.

## Girar a exibição

[[icon:RotateCw]] [[ui:toolbar.rotate]] ([[shortcut:rotateView]]) gira as páginas um quarto de volta para leitura. Isso não altera o arquivo; para girar páginas no arquivo, veja [[page:pages|Organizar páginas]].

## Tela inteira e apresentação

- [[icon:Maximize]] [[ui:toolbar.fullscreen]] ([[shortcut:fullscreen]]) oculta a moldura da janela. [[shortcut:exitFullscreen]] sai dela.
- [[shortcut:presentation]] inicia uma apresentação: uma página ocupa a tela, sem barras. Espaço e [[shortcut:nextPage]] avançam, Backspace e [[shortcut:prevPage]] voltam, [[shortcut:exitFullscreen]] encerra.

## Modos de leitura

O menu [[ui:toolbar.viewMode]] também altera as cores das páginas, para facilitar a leitura. Somente as páginas na tela mudam: os realces da pesquisa, os campos de formulário, a impressão e os arquivos salvos ficam como estão.

- [[ui:toolbar.readingNormal]]: as páginas como são.
- [[ui:toolbar.readingNight]]: páginas escuras com texto claro, para ler no escuro.
- [[ui:toolbar.readingSepia]]: cores quentes, parecidas com papel.
- [[ui:toolbar.readingContrast]]: somente duas cores fortes. Escolha-as [[settings:view|nas configurações de Exibição]], em [[ui:settings.view.contrastColors]].

## Dois documentos lado a lado

[[icon:Columns2]] [[ui:split.menu]] mostra outro documento aberto ao lado do ativo. Escolha-o no menu ou escolha [[ui:split.openOther]] para abrir um arquivo para ele.

- Cada lado rola e aplica zoom de forma independente. Clique em um lado para tornar o documento dele o ativo: a barra de ferramentas, a barra lateral, a pesquisa e as ferramentas atuam sobre ele.
- [[ui:split.swap]] troca os dois lados; [[ui:split.close]] volta a mostrar um único documento.
- Em uma janela estreita, esses comandos ficam no menu [[icon:Ellipsis]] [[ui:toolbar.more]].

# Pesquisar {#search}

1. Pressione [[shortcut:find]] ou clique em [[icon:Search]] [[ui:toolbar.search]].
2. Digite o que você está procurando. A pesquisa começa enquanto você digita, e cada ocorrência é realçada nas páginas.
3. Enter ou [[icon:ChevronDown]] [[ui:search.next]] vai para a próxima ocorrência, Shift+Enter ou [[icon:ChevronUp]] [[ui:search.prev]] para a anterior. O contador mostra em qual ocorrência você está.

- [[ui:search.caseSensitive]] encontra somente as ocorrências com as mesmas letras maiúsculas e minúsculas.
- [[shortcut:exitFullscreen]] ou [[icon:X]] [[ui:search.close]] fecha a pesquisa.

> Um documento digitalizado é feito de imagens de páginas: o texto dele não pode ser pesquisado nem copiado.

# Selecionar e copiar texto {#select-copy}

- Arraste o mouse sobre o texto para selecioná-lo e pressione Ctrl+C para copiá-lo.
- [[shortcut:selectAll]] seleciona todo o texto do documento; em seguida, Ctrl+C copia o texto de todas as páginas, inclusive das que você ainda não viu.
- Antes de arrastar sobre o texto, escolha [[icon:MousePointer2]] [[ui:tools.select]] no painel de ferramentas se outra ferramenta estiver em uso.

> Não é possível copiar de um documento cujo proprietário não permite cópia; o programa avisa.

Para salvar todo o texto em um arquivo, veja [[page:convert|Converter]].

# Anotações e marcações {#notes}

Clique em [[icon:PenTool]] [[ui:toolbar.tools]] para abrir o painel de ferramentas. Escolha uma ferramenta; [[icon:MousePointer2]] [[ui:tools.select]] volta à seleção. Enquanto uma ferramenta está escolhida, uma pequena caixa ao lado do painel oferece a cor, a espessura ou o tamanho da fonte dela.

## Marcar texto

1. Escolha [[icon:Highlighter]] [[ui:tools.highlight]], [[icon:Underline]] [[ui:tools.underline]] ou [[icon:Strikethrough]] [[ui:tools.strikeout]].
2. Arraste sobre o texto a marcar.

## Comentários e texto

- [[icon:StickyNote]] [[ui:tools.note]]: clique na página para adicionar uma nota adesiva e digite o comentário dela.
- [[icon:Type]] [[ui:tools.freetext]]: clique na página e digite um texto que aparece na própria página.

> Um texto em chinês, japonês ou coreano sem espaços fica em uma só linha em uma caixa de texto e é cortado na borda da caixa, também no arquivo salvo e na impressão: pressione Enter onde uma nova linha deve começar. O texto em chinês das caixas de texto e dos campos de formulário é salvo com a fonte Microsoft YaHei do Windows; onde o Windows não a tem (algumas edições não têm), a fonte não é incluída no arquivo, e outros programas só mostram o texto se tiverem uma fonte chinesa. O texto em japonês e coreano das caixas de texto e dos campos de formulário é salvo sem a fonte: em um computador ou celular sem uma fonte adequada, ele pode ficar diferente ou não aparecer.

## Desenho

- [[icon:Pen]] [[ui:tools.pen]] desenha à mão livre; [[icon:Eraser]] [[ui:tools.eraser]] apaga o que a caneta desenhou.
- [[icon:Square]] [[ui:tools.rect]], [[icon:Circle]] [[ui:tools.ellipse]], [[icon:Minus]] [[ui:tools.line]] e [[icon:MoveUpRight]] [[ui:tools.arrow]] desenham formas. Mantenha Shift pressionado para manter uma forma quadrada ou redonda, ou uma linha em passos de 45°.

## Alterar uma anotação

Com [[icon:MousePointer2]] [[ui:tools.select]], clique em uma anotação para selecioná-la. Arraste-a para movê-la; as teclas de seta a movem um pouco. Uma barra acima dela altera a cor, [[icon:MessageSquare]] [[ui:annot.comment]] mostra o comentário, e [[icon:Trash2]] [[ui:annot.delete]] ([[shortcut:deleteSelection]]) a remove.

- [[icon:Undo2]] [[ui:tools.undo]] ([[shortcut:undo]]) e [[icon:Redo2]] [[ui:tools.redo]] ([[shortcut:redo]]) desfazem uma alteração ou a refazem.
- Salve com [[shortcut:save]]. As anotações são salvas no PDF como anotações padrão, por isso outros programas de PDF também as mostram.
- O nome gravado nas suas anotações é definido [[settings:notes|nas configurações de Anotações e assinaturas]].

# Assinar {#signature}

1. Abra [[icon:PenTool]] [[ui:toolbar.tools]] e escolha [[icon:Signature]] [[ui:tools.signature]].
2. Escolha uma assinatura salva ou crie uma nova: use [[ui:signature.draw]] para fazê-la com o mouse ou uma caneta, ou use [[ui:signature.fromImage]] para criá-la a partir de uma foto ou digitalização ([[ui:signature.removeWhite]] mantém somente a tinta).
3. Escolha [[ui:signature.saveAndUse]].
4. Clique na página onde a assinatura deve ficar. Arraste-a ou arraste os cantos dela para movê-la ou alterar o tamanho.
5. Salve o documento com [[shortcut:save]].

- [[icon:ImagePlus]] [[ui:tools.image]] coloca uma imagem (PNG ou JPEG) da mesma forma.
- As assinaturas salvas ficam somente neste computador. Exclua-as na caixa de diálogo da assinatura ou [[settings:notes|nas configurações de Anotações e assinaturas]].

> Esta assinatura é uma imagem da sua assinatura manuscrita. Ela não é uma assinatura digital (com certificado).

# Preencher formulários {#forms}

- Clique em um campo do formulário e digite. Marque caixas de seleção e botões de opção com um clique; as listas se abrem com um clique.
- Tab vai para o próximo campo, Shift+Tab para o anterior, também nas páginas seguintes.
- Salve o formulário preenchido com [[shortcut:save]], ou uma cópia com [[shortcut:saveAs]].
- Para imprimir somente o que você preencheu, em um formulário impresso, escolha [[ui:printing.partsOf.forms]] em [[ui:printing.parts]] na caixa de diálogo de impressão.

> O programa não executa scripts contidos em arquivos PDF, por isso os campos que um formulário calcula sozinho mantêm o valor que o arquivo tem. Veja [[page:faq|Perguntas e respostas]].

# Marcadores e sumário {#bookmarks}

## Seus marcadores

- Pressione [[shortcut:addBookmark]] para marcar a página em que você está.
- Seus marcadores são listados na barra lateral em [[ui:sidebar.bookmarks]]. Clique em um para ir à página dele.
- Clique duas vezes em um marcador ou pressione F2 para renomeá-lo; [[icon:X]] o remove.

> Os marcadores são guardados pelo programa neste computador, não no arquivo PDF.

## O sumário do documento

Quando o documento tem um sumário, a barra lateral o mostra em [[ui:sidebar.outline]]. Clique em uma entrada para ir até ela.

# Exportar anotações {#export-notes}

1. Abra [[icon:PenTool]] [[ui:toolbar.tools]].
2. Clique em [[icon:FileDown]] [[ui:tools.exportNotes]].
3. Escolha [[ui:export.asText]] ou [[ui:export.asPdf]] e, depois, onde salvar.

A lista contém cada anotação e comentário com a página, o tipo, o autor e a data.

# Organizar páginas {#pages}

Abra a barra lateral ([[shortcut:toggleSidebar]]) e escolha [[ui:sidebar.pages]]. As miniaturas mostram todas as páginas.

- Clique em uma página para selecioná-la; Ctrl+clique e Shift+clique selecionam mais. Seta para cima e Seta para baixo percorrem a lista.
- Arraste as páginas selecionadas para movê-las, ou pressione Ctrl+Seta para cima e Ctrl+Seta para baixo.
- Os botões acima das miniaturas atuam sobre as páginas selecionadas: [[icon:RotateCcw]] [[ui:pages.rotateLeft]], [[icon:RotateCw]] [[ui:pages.rotateRight]], [[icon:Trash2]] [[ui:pages.delete]], [[icon:FilePlus]] [[ui:pages.insertBlank]], [[icon:FileInput]] [[ui:pages.insertFile]] e [[icon:FileOutput]] [[ui:pages.extract.label]].
- Clique com o botão direito em uma miniatura para ver os mesmos comandos. Delete remove as páginas selecionadas; Ctrl+A seleciona todas as páginas.
- O painel de ferramentas tem as mesmas ferramentas de página em [[ui:pages.section]].

[[shortcut:undo]] desfaz uma alteração. Salve com [[shortcut:save]] para manter a nova ordem.

> [[ui:pages.extract.label]] salva as páginas escolhidas como um novo arquivo e deixa o documento como está.

# Mesclar e dividir {#merge-split}

## Mesclar arquivos

1. Abra [[icon:PenTool]] [[ui:toolbar.tools]] e clique em [[icon:Combine]] [[ui:pages.merge.label]].
2. [[ui:pages.merge.add]] adiciona arquivos PDF à lista; [[ui:pages.merge.up]], [[ui:pages.merge.down]] e [[ui:pages.merge.remove]] a organizam.
3. Escolha [[ui:pages.merge.run]] e onde salvar o novo arquivo.

Sem nenhum documento aberto, [[icon:Combine]] [[ui:pages.merge.label]] também fica na tela inicial. A lista começa então vazia e, depois que o novo arquivo é salvo, a mensagem oferece abri-lo.

## Dividir um documento

1. Clique em [[icon:Split]] [[ui:pages.split.label]] no painel de ferramentas.
2. Escolha [[ui:pages.split.byRanges]], [[ui:pages.split.every]] ou [[ui:pages.split.chunks]].
3. Escolha [[ui:pages.split.run]] e a pasta para os novos arquivos.

> Ambos criam novos arquivos; o documento aberto não muda.

# Compactar, senha, marca d’água {#tools}

Estas ferramentas ficam no painel de ferramentas ([[icon:PenTool]] [[ui:toolbar.tools]]), em [[ui:pages.section]].

## Compactar

[[icon:Shrink]] [[ui:pages.compress.label]] salva uma cópia menor do documento. Escolha um nível: baixo mantém as imagens como estão, alto gera o menor arquivo.

## Senha

[[icon:KeyRound]] [[ui:pages.protect.label]] salva uma cópia com senha, ou sem senha.

- [[ui:pages.protect.userPassword]] é solicitada antes de o documento ser aberto.
- [[ui:pages.protect.ownerPassword]] protege o que é permitido em [[ui:pages.protect.allow]]: imprimir, copiar texto, adicionar anotações, preencher formulários e alterar páginas.

## Marca d’água, números de página, cabeçalho e rodapé

- [[icon:Droplet]] [[ui:pages.overlay.watermark]] escreve um texto atravessando as páginas.
- [[icon:Hash]] [[ui:pages.overlay.pageNumbers]] numera as páginas.
- [[icon:PanelTop]] [[ui:pages.overlay.headerFooter]] escreve um texto no topo ou no rodapé das páginas.

Escolha o texto, o tamanho e o local, e quais páginas (vazio significa todas), depois [[ui:pages.overlay.apply]]. Isso altera o documento aberto: [[shortcut:undo]] desfaz, [[shortcut:save]] mantém.

# Converter {#convert}

No painel de ferramentas ([[icon:PenTool]] [[ui:toolbar.tools]]), em [[ui:convert.section]]:

- [[icon:FileImage]] [[ui:convert.image.label]]: páginas como imagens PNG ou JPG.
- [[icon:FileText]] [[ui:convert.text.label]]: o texto do documento como arquivo de texto.
- [[icon:FileType]] [[ui:convert.word.label]]: um arquivo do Word (.docx) para editar.
- [[icon:Images]] [[ui:convert.images.label]]: um PDF feito de imagens, uma por página.
- [[icon:FileInput]] [[ui:convert.wordToPdf.label]]: um PDF a partir de um arquivo do Word. Isso requer o Microsoft Word ou o LibreOffice no computador.

As duas últimas também ficam na tela inicial, quando nenhum documento está aberto. Cada conversão salva um novo arquivo; o documento aberto não muda.

# Imprimir {#print}

1. Pressione [[shortcut:print]] ou clique em [[icon:Printer]] [[ui:toolbar.print]]. Em uma janela muito estreita, [[ui:toolbar.print]] fica no menu [[icon:Ellipsis]] [[ui:toolbar.more]].
2. Escolha [[ui:printing.printer]], [[ui:printing.copies]] e [[ui:printing.range]].
3. Confira a [[ui:printing.preview]] e escolha [[ui:printing.print]].

## Opções

- [[ui:printing.parity]], [[ui:printing.paper]], [[ui:printing.orientation]].
- [[ui:printing.scale]]: [[ui:printing.scales.fit]], [[ui:printing.scales.actual]] ou uma porcentagem.
- [[ui:printing.layout]] e [[ui:printing.booklet]], para imprimir mais páginas em uma folha ou dobrar um livreto.
- [[ui:printing.duplex]] e [[ui:printing.color]], quando a impressora permite.
- [[ui:printing.parts]]: o documento com as anotações, somente o documento ou somente os campos do formulário.

[[ui:printing.systemDialog]] imprime pela caixa de diálogo habitual do Windows; [[ui:printing.preferences]] abre as configurações próprias da impressora. Os padrões da caixa de diálogo são definidos [[settings:print|nas configurações de Impressão]].

> Com [[ui:printing.systemDialog]], você também pode escolher uma impressora que grava um arquivo, como a Microsoft Print to PDF. Essa impressora pede ela mesma o nome do arquivo: nunca escolha o documento aberto, ou ele será substituído por uma imagem impressa dele, cujo texto, anotações e campos de formulário não podem mais ser selecionados nem alterados.

# Leitura em voz alta {#read-aloud}

O programa pode ler o documento em voz alta com as vozes do Windows, sem a internet.

1. Vá para a página de onde começar, ou selecione o texto a ler.
2. Clique em [[icon:Volume2]] [[ui:speech.readAloud]] na barra de ferramentas ou pressione [[shortcut:readAloud]].
3. A frase sendo lida é realçada, e a exibição a acompanha de página em página.

- A barra na parte inferior pausa e retoma ([[shortcut:readAloudPause]]), para ([[shortcut:readAloudStop]]) e altera a velocidade.
- A voz é escolhida pelo idioma do documento. Para escolher outra, abra [[settings:view|as configurações de Exibição]].
- Se o Windows não tiver nenhuma voz, o programa avisa, e o botão do aviso abre a página do Windows onde as vozes são adicionadas. Se nenhuma voz falar o idioma do documento, outra voz o lê; para adicionar uma, veja [[page:faq|Perguntas e respostas]].

> Um documento cujo proprietário não permite nem a cópia nem a acessibilidade não pode ser lido em voz alta.

# Recuperar alterações {#recovery}

Enquanto você trabalha, o programa guarda à parte as alterações não salvas. Se ele for fechado inesperadamente, na próxima inicialização mostrará [[ui:recovery.title]]:

- [[ui:recovery.restore]] abre o documento novamente com as suas alterações. Salve-o para mantê-las.
- [[ui:recovery.discard]] descarta as alterações; [[ui:recovery.discardAll]] descarta todas elas.
- [[ui:recovery.later]] pergunta novamente na próxima inicialização.

Isso é definido [[settings:saving|nas configurações de Salvamento]], em [[ui:settings.saving.autoRecovery]].

> As alterações só podem ser restauradas no mesmo arquivo, desde que ele não tenha sido modificado. Documentos protegidos por senha nunca são registrados, então as alterações deles não podem ser recuperadas: salve-os com frequência.

## Quando nada é registrado

Nestes casos as alterações não são registradas e não podem ser restauradas após uma falha; por isso, salve com frequência:

- enquanto [[ui:settings.saving.autoRecovery]] estiver desativado;
- em documentos protegidos por senha;
- quando outro programa alterou o arquivo depois de ele ser aberto aqui;
- quando a recuperação foi ativada com o documento já tendo alterações não salvas: o registro começa no próximo salvamento;
- quando o registro de um documento fica muito grande (ao inserir muitas páginas de arquivos grandes, por exemplo) ou as alterações de 100 documentos já estão guardadas: o registro para até o documento ser salvo.

# Configurações {#settings}

Abra as configurações com [[icon:Settings]] [[ui:settings.title]] ou [[shortcut:settings]]. Uma alteração é aplicada na hora. Cada guia tem o seu próprio [[ui:settings.reset]].

- [[settings:general|Geral]]: idioma, tema, reabertura dos últimos documentos e o programa de PDF padrão.
- [[settings:view|Exibição]]: o zoom e o layout padrão, a barra lateral, a rolagem e o modo de leitura.
- [[settings:saving|Salvamento]]: se [[shortcut:save]] salva sobre o arquivo ou pergunta onde, e a recuperação de alterações.
- [[settings:notes|Anotações e assinaturas]]: o seu nome de autor, as cores das novas anotações e as assinaturas salvas.
- [[settings:print|Impressão]]: as opções com que a caixa de diálogo de impressão começa.
- [[settings:shortcuts|Atalhos de teclado]] e [[settings:about|Sobre]]. Sobre mostra a versão e as licenças, com um link para o [[ui:about.sourceCode]] do programa, que abre no seu navegador.

# Perguntas e respostas {#faq}

## Minhas anotações aparecem no Adobe Reader?

Sim. Anotações, marcações, desenhos e assinaturas são salvos no PDF como anotações padrão, que o Adobe Reader e outros programas de PDF mostram. Salve o documento com [[shortcut:save]] primeiro.

## Por que o arquivo do Word fica um pouco diferente?

Um PDF registra onde cada letra fica na página; um arquivo do Word registra parágrafos que fluem. A conversão reconstrói os parágrafos, por isso páginas com várias colunas, tabelas ou imagens flutuantes podem não ser mantidas exatamente.

## Como tornar este o programa de PDF padrão?

Abra [[settings:general|as configurações Gerais]] e escolha [[ui:settings.general.defaultAppButton]] em [[ui:settings.general.defaultApp]]. Em seguida, o Windows abre a página onde você escolhe qual programa abre os arquivos PDF.

## Como desinstalo o programa?

Abra [[settings:general|as configurações Gerais]] e escolha [[ui:uninstall.button]] no final. O programa pergunta sobre as alterações não salvas e é fechado; depois o desinstalador é aberto, e nada é removido até você confirmar nele. Se você instalou o programa pela Microsoft Store, o botão é [[ui:uninstall.openApps]]: a lista de aplicativos instalados do Windows é aberta, onde você encontra o programa e escolhe Desinstalar.

Seus documentos nunca são excluídos. O desinstalador só exclui suas configurações e assinaturas salvas se você pedir. Na versão da Store, o Windows as exclui junto com o programa.

## Por que o meu formulário não calcula?

Alguns formulários somam campos com scripts contidos no PDF. Por segurança, o programa não executa scripts em arquivos PDF, por isso esses campos mantêm o valor que o arquivo tem. Preencha-os você mesmo ou use um programa que execute scripts de formulário.

## Como adicionar uma voz para outro idioma?

1. Abra as Configurações do Windows, depois Hora e idioma, depois Fala.
2. Em vozes, escolha Adicionar vozes e, depois, o idioma que você quer.
3. Quando ela estiver instalada, escolha-a [[settings:view|nas configurações de Exibição]]. Reinicie o programa se ela ainda não aparecer na lista.

## Preciso da internet? Meus arquivos são enviados para algum lugar?

Não. O programa funciona sem a internet e não envia nada: nem documentos, nem dados de uso. Somente os links em que você mesmo clica, como a página de download do LibreOffice, são abertos no seu navegador.

## Como posso avaliar o programa?

Abra [[settings:about|Sobre]] nas configurações e escolha [[ui:about.rate]]. A Microsoft Store abre na página do programa, onde você pode dar estrelas e escrever uma avaliação. O programa nunca pede uma avaliação por conta própria.

# Atalhos de teclado {#shortcuts}

Todos os comandos que têm uma tecla, grupo por grupo. A mesma lista está [[settings:shortcuts|nas configurações de Atalhos de teclado]].
