# Per iniziare {#start}

Questo programma apre, legge, annota, compila, firma e stampa file PDF. Funziona interamente su questo computer: non richiede una connessione a internet e non invia nulla da nessuna parte.

## La finestra

- La barra degli strumenti in alto contiene i comandi più usati. Passa il mouse su un pulsante per vedere il suo nome e la sua scorciatoia da tastiera.
- Ogni documento aperto ha una scheda sopra la barra degli strumenti. Fai clic su una scheda per portare in primo piano il suo documento; con [[shortcut:nextTab]] e [[shortcut:prevTab]] passi da una scheda all’altra.
- [[icon:PanelLeft]] [[ui:toolbar.toggleSidebar]] ([[shortcut:toggleSidebar]]) mostra la barra laterale con le pagine, il sommario del documento e i tuoi segnalibri.
- [[icon:PenTool]] [[ui:toolbar.tools]] apre a destra il pannello degli strumenti: note, disegno, firme, strumenti per le pagine e conversioni.
- [[icon:Settings]] [[ui:settings.title]] ([[shortcut:settings]]) cambia l’aspetto e il funzionamento del programma.
- [[icon:CircleHelp]] [[ui:help.title]] apre questa guida, [[ui:tour.show]] (la breve presentazione del primo avvio) e [[ui:report.menu]], che prepara un resoconto di un problema da copiare o salvare; il programma non invia nulla.

## I primi passi

1. Apri un PDF con [[icon:FolderOpen]] [[ui:toolbar.open]] o con [[shortcut:open]]. Vedi [[page:open|Aprire i documenti]].
2. Scorri le pagine con la rotellina del mouse, oppure scrivi un numero di pagina nella casella della barra degli strumenti ([[shortcut:goToPage]] ti porta lì); nella visualizzazione a pagina singola [[shortcut:nextPage]] e [[shortcut:prevPage]] voltano le pagine.
3. Aggiungi note o una firma da [[icon:PenTool]] [[ui:toolbar.tools]]. Vedi [[page:notes|Note e annotazioni]].
4. Salva le modifiche con [[icon:Save]] [[ui:settings.shortcuts.commands.save]] o [[shortcut:save]]. Se hai aperto il file dall’elenco dei file recenti o l’hai trascinato sulla finestra, la prima volta il programma chiede dove salvarlo.

> Premi [[shortcut:help]] in qualsiasi momento per aprire questa guida. La sua casella di ricerca trova ogni pagina in cui compare una parola.

## Salvare

- [[icon:Save]] [[ui:settings.shortcuts.commands.save]] ([[shortcut:save]]) nella barra degli strumenti salva il documento. È disattivato finché non c’è nulla da salvare.
- [[icon:SavePen]] [[ui:settings.shortcuts.commands.saveAs]] ([[shortcut:saveAs]]) salva il documento con un altro nome o in un’altra cartella.
- In una finestra stretta [[ui:settings.shortcuts.commands.saveAs]] si trova nel menu [[icon:Ellipsis]] [[ui:toolbar.more]]; in una finestra molto stretta, anche [[ui:toolbar.print]].
- Le [[settings:saving|impostazioni di salvataggio]] decidono se [[shortcut:save]] salva sopra il file o chiede ogni volta dove salvare. Se lo chiede ogni volta, [[ui:settings.shortcuts.commands.save]] non è mai disattivato.

# Aprire i documenti {#open}

## Aprire un file

- Fai clic su [[icon:FolderOpen]] [[ui:toolbar.open]] nella barra degli strumenti, oppure premi [[shortcut:open]], e scegli uno o più file PDF.
- Oppure trascina i file PDF da Esplora file sulla finestra.
- Quando nessun documento è aperto, la schermata iniziale mostra [[ui:welcome.open]] e, sotto [[ui:welcome.recent]], i file aperti di recente. Fai clic su uno per riaprirlo; [[icon:X]] [[ui:welcome.remove]] lo toglie dall’elenco.
- Per aprire i file PDF da Esplora file con un doppio clic, rendi questo programma il programma PDF predefinito: vedi [[page:faq|Domande e risposte]].

## Schede

Ogni documento si apre in una scheda tutta sua. Chiudi una scheda con la sua [[icon:X]] o con [[shortcut:closeTab]]. Se il documento ha modifiche non salvate, il programma chiede prima se salvarle.

Fai clic con il pulsante destro su una scheda, oppure premi Maiusc+F10 sulla scheda, per due comandi in più: [[ui:convert.showInFolder]] mostra il suo file in Esplora file e [[ui:tabs.copyPath]] copia negli appunti il percorso completo del file. Per un file su una condivisione di rete c’è solo [[ui:tabs.copyPath]].

## Documenti protetti da password

Un documento che richiede una password per essere aperto la chiede prima di mostrarsi. Scrivila e scegli [[ui:password.ok]]. La password viene ricordata solo finché la scheda resta aperta.

> Alcuni documenti limitano ciò che si può fare con loro: stampare, copiare il testo, aggiungere note, compilare moduli o modificare le pagine. Il programma rispetta questi limiti e lo dice quando qualcosa non è consentito.

## File danneggiati

Se un file è danneggiato, il programma cerca di ripararlo per aprirlo e lo comunica. Salva il documento riparato con un nuovo nome usando [[shortcut:saveAs]] per conservarlo.

# Visualizzare le pagine {#view}

## Zoom

- [[icon:ZoomIn]] [[ui:toolbar.zoomIn]] ([[shortcut:zoomIn]]) e [[icon:ZoomOut]] [[ui:toolbar.zoomOut]] ([[shortcut:zoomOut]]) ingrandiscono o riducono le pagine. Anche Ctrl e la rotellina del mouse eseguono lo zoom.
- Il menu dello zoom tra i due offre [[ui:toolbar.fitPage]] ([[shortcut:fitPage]]), [[ui:toolbar.fitWidth]] ([[shortcut:fitWidth]]) e dimensioni dal 50% al 400%. [[shortcut:zoomReset]] mostra le pagine alla loro dimensione reale.

## Disposizione delle pagine

Il menu [[ui:toolbar.viewMode]] sceglie come disporre le pagine:

- [[icon:File]] [[ui:toolbar.viewSingle]]: una pagina alla volta; [[shortcut:nextPage]] e [[shortcut:prevPage]] voltano le pagine.
- [[icon:StretchVertical]] [[ui:toolbar.viewContinuous]]: le pagine una sotto l’altra.
- [[icon:BookOpen]] [[ui:toolbar.viewTwoPage]]: due pagine affiancate, come in un libro aperto.

[[shortcut:firstPage]] e [[shortcut:lastPage]] vanno alla prima e all’ultima pagina. [[shortcut:goToPage]] porta il cursore nella casella del numero di pagina della barra degli strumenti: scrivi un numero e premi Invio.

## Ruotare la visualizzazione

[[icon:RotateCw]] [[ui:toolbar.rotate]] ([[shortcut:rotateView]]) ruota le pagine di un quarto di giro per leggerle. Non modifica il file; per ruotare le pagine nel file, vedi [[page:pages|Gestire le pagine]].

## Schermo intero e presentazione

- [[icon:Maximize]] [[ui:toolbar.fullscreen]] ([[shortcut:fullscreen]]) nasconde il bordo della finestra. [[shortcut:exitFullscreen]] lo ripristina.
- [[shortcut:presentation]] avvia una presentazione: una pagina riempie lo schermo, senza barre. Spazio e [[shortcut:nextPage]] vanno avanti, Backspace e [[shortcut:prevPage]] tornano indietro, [[shortcut:exitFullscreen]] la termina.

## Modalità di lettura

Il menu [[ui:toolbar.viewMode]] cambia anche i colori delle pagine, per leggerle più facilmente. Cambiano solo le pagine sullo schermo: le evidenziazioni della ricerca, i campi dei moduli, la stampa e i file salvati restano come sono.

- [[ui:toolbar.readingNormal]]: le pagine come sono.
- [[ui:toolbar.readingNight]]: pagine scure con testo chiaro, per leggere al buio.
- [[ui:toolbar.readingSepia]]: colori caldi, simili alla carta.
- [[ui:toolbar.readingContrast]]: solo due colori intensi. Sceglili nelle [[settings:view|impostazioni di visualizzazione]], sotto [[ui:settings.view.contrastColors]].

## Due documenti affiancati

[[icon:Columns2]] [[ui:split.menu]] mostra un altro documento aperto accanto a quello attivo. Sceglilo dal menu, oppure scegli [[ui:split.openOther]] per aprire un altro file da affiancare.

- Ogni lato scorre e ingrandisce per conto suo. Fai clic su un lato per rendere attivo il suo documento: la barra degli strumenti, la barra laterale, la ricerca e gli strumenti lavorano su quel documento.
- [[ui:split.swap]] scambia i due lati; [[ui:split.close]] mostra di nuovo un solo documento.
- In una finestra stretta questi comandi si trovano nel menu [[icon:Ellipsis]] [[ui:toolbar.more]].

# Cercare {#search}

1. Premi [[shortcut:find]] oppure fai clic su [[icon:Search]] [[ui:toolbar.search]].
2. Scrivi ciò che cerchi. La ricerca parte mentre scrivi e ogni risultato è evidenziato sulle pagine.
3. Invio o [[icon:ChevronDown]] [[ui:search.next]] va al risultato successivo, Maiusc+Invio o [[icon:ChevronUp]] [[ui:search.prev]] a quello precedente. Il contatore indica a quale risultato sei.

- [[ui:search.caseSensitive]] trova solo i risultati con le stesse maiuscole e minuscole.
- [[shortcut:exitFullscreen]] oppure [[icon:X]] [[ui:search.close]] chiude la ricerca.

> Un documento scansionato è fatto di immagini di pagine: il suo testo non può essere cercato né copiato.

# Selezionare e copiare il testo {#select-copy}

- Trascina il mouse sul testo per selezionarlo, poi premi Ctrl+C per copiarlo.
- [[shortcut:selectAll]] seleziona tutto il testo del documento; Ctrl+C copia poi il testo di ogni pagina, anche delle pagine che non hai ancora guardato.
- Prima di trascinare sul testo, scegli [[icon:MousePointer2]] [[ui:tools.select]] nel pannello degli strumenti se è in uso un altro strumento.

> Da un documento il cui proprietario non consente la copia non si può copiare nulla; il programma lo dice.

Per salvare tutto il testo in un file, vedi [[page:convert|Convertire]].

# Note e annotazioni {#notes}

Fai clic su [[icon:PenTool]] [[ui:toolbar.tools]] per aprire il pannello degli strumenti. Scegli uno strumento; [[icon:MousePointer2]] [[ui:tools.select]] torna alla selezione. Finché uno strumento è scelto, una piccola casella accanto al pannello ne offre il colore, lo spessore o la dimensione del carattere.

## Evidenziare il testo

1. Scegli [[icon:Highlighter]] [[ui:tools.highlight]], [[icon:Underline]] [[ui:tools.underline]] oppure [[icon:Strikethrough]] [[ui:tools.strikeout]].
2. Trascina sul testo da evidenziare.

## Commenti e testo

- [[icon:StickyNote]] [[ui:tools.note]]: fai clic sulla pagina per aggiungere una nota adesiva, poi scrivi il commento.
- [[icon:Type]] [[ui:tools.freetext]]: fai clic sulla pagina e scrivi un testo che compare sulla pagina stessa.

> Un testo cinese, giapponese o coreano senza spazi resta su una sola riga in una casella di testo e viene tagliato al bordo della casella, anche nel file salvato e in stampa: premi Invio dove deve iniziare una nuova riga. Il testo cinese delle caselle di testo e dei campi dei moduli viene salvato con il carattere Microsoft YaHei di Windows; dove Windows non lo ha (in alcune edizioni manca), il carattere non viene incluso nel file e gli altri programmi mostrano il testo solo se hanno un carattere cinese. Il testo giapponese e coreano delle caselle di testo e dei campi dei moduli viene salvato senza includere il carattere nel file: su un computer o un telefono senza un carattere adatto può apparire diverso o non comparire.

## Disegnare

- [[icon:Pen]] [[ui:tools.pen]] disegna a mano libera; [[icon:Eraser]] [[ui:tools.eraser]] cancella ciò che la penna ha disegnato.
- [[icon:Square]] [[ui:tools.rect]], [[icon:Circle]] [[ui:tools.ellipse]], [[icon:Minus]] [[ui:tools.line]] e [[icon:MoveUpRight]] [[ui:tools.arrow]] disegnano forme. Tieni premuto Maiusc per mantenere una forma quadrata o rotonda, o una linea a scatti di 45°.

## Modificare una nota

Con [[icon:MousePointer2]] [[ui:tools.select]], fai clic su una nota per selezionarla. Trascinala per spostarla; i tasti freccia la spostano di poco. Una barra sopra di essa cambia il colore, [[icon:MessageSquare]] [[ui:annot.comment]] mostra il commento e [[icon:Trash2]] [[ui:annot.delete]] ([[shortcut:deleteSelection]]) la rimuove.

- [[icon:Undo2]] [[ui:tools.undo]] ([[shortcut:undo]]) e [[icon:Redo2]] [[ui:tools.redo]] ([[shortcut:redo]]) annullano o ripetono una modifica.
- Salva con [[shortcut:save]]. Le note vengono salvate nel PDF come annotazioni standard, quindi anche gli altri programmi PDF le mostrano.
- Il nome scritto nelle tue note si imposta nelle [[settings:notes|impostazioni di note e firme]].

# Firmare {#signature}

1. Apri [[icon:PenTool]] [[ui:toolbar.tools]] e scegli [[icon:Signature]] [[ui:tools.signature]].
2. Scegli una firma salvata, oppure creane una nuova: [[ui:signature.draw]] con il mouse o con una penna, oppure [[ui:signature.fromImage]] (una foto o una scansione; [[ui:signature.removeWhite]] conserva solo l’inchiostro).
3. Scegli [[ui:signature.saveAndUse]].
4. Fai clic sul punto della pagina in cui va la firma. Trascinala, o trascina i suoi angoli, per spostarla o cambiarne la dimensione.
5. Salva il documento con [[shortcut:save]].

- [[icon:ImagePlus]] [[ui:tools.image]] inserisce un’immagine (PNG o JPEG) allo stesso modo.
- Le firme salvate restano solo su questo computer. Eliminale nella finestra della firma o nelle [[settings:notes|impostazioni di note e firme]].

> Questa firma è un’immagine della tua firma autografa. Non è una firma digitale (con certificato).

# Compilare i moduli {#forms}

- Fai clic su un campo del modulo e scrivi. Le caselle di controllo e i pulsanti di opzione si cliccano; gli elenchi si aprono con un clic.
- Tab va al campo successivo, Maiusc+Tab a quello precedente, anche nelle pagine seguenti.
- Salva il modulo compilato con [[shortcut:save]], o una copia con [[shortcut:saveAs]].
- Per stampare solo ciò che hai compilato, su un modulo stampato, scegli [[ui:printing.partsOf.forms]] sotto [[ui:printing.parts]] nella finestra di stampa.

> Il programma non esegue script all’interno dei file PDF, quindi i campi che un modulo calcola da solo mantengono il valore presente nel file. Vedi [[page:faq|Domande e risposte]].

# Segnalibri e sommario {#bookmarks}

## I tuoi segnalibri

- Premi [[shortcut:addBookmark]] per inserire un segnalibro nella pagina in cui sei.
- I tuoi segnalibri sono elencati nella barra laterale sotto [[ui:sidebar.bookmarks]]. Fai clic su uno per andare alla sua pagina.
- Fai doppio clic su un segnalibro o premi F2 per rinominarlo; [[icon:X]] lo rimuove.

> I segnalibri sono conservati dal programma su questo computer, non nel file PDF.

## Il sommario del documento

Quando il documento ha un indice, la barra laterale lo mostra sotto [[ui:sidebar.outline]]. Fai clic su una voce per andarci.

# Esportare le note {#export-notes}

1. Apri [[icon:PenTool]] [[ui:toolbar.tools]].
2. Fai clic su [[icon:FileDown]] [[ui:tools.exportNotes]].
3. Scegli [[ui:export.asText]] oppure [[ui:export.asPdf]], poi dove salvare.

L’elenco contiene ogni nota e commento con la sua pagina, il suo tipo, il suo autore e la sua data.

# Gestire le pagine {#pages}

Apri la barra laterale ([[shortcut:toggleSidebar]]) e scegli [[ui:sidebar.pages]]. Le miniature mostrano ogni pagina.

- Fai clic su una pagina per selezionarla; Ctrl+clic e Maiusc+clic ne selezionano altre. Su e Giù scorrono l’elenco.
- Trascina le pagine selezionate per spostarle, oppure premi Ctrl+Su e Ctrl+Giù.
- I pulsanti sopra le miniature agiscono sulle pagine selezionate: [[icon:RotateCcw]] [[ui:pages.rotateLeft]], [[icon:RotateCw]] [[ui:pages.rotateRight]], [[icon:Trash2]] [[ui:pages.delete]], [[icon:FilePlus]] [[ui:pages.insertBlank]], [[icon:FileInput]] [[ui:pages.insertFile]] e [[icon:FileOutput]] [[ui:pages.extract.label]].
- Fai clic con il pulsante destro su una miniatura per gli stessi comandi. Canc elimina le pagine selezionate; Ctrl+A seleziona ogni pagina.
- Il pannello degli strumenti ha gli stessi strumenti per le pagine sotto [[ui:pages.section]].

[[shortcut:undo]] annulla una modifica. Salva con [[shortcut:save]] per conservare il nuovo ordine.

> [[ui:pages.extract.label]] salva le pagine scelte in un nuovo file e lascia il documento com’è.

# Unire e dividere {#merge-split}

## Unire i file

1. Apri [[icon:PenTool]] [[ui:toolbar.tools]] e fai clic su [[icon:Combine]] [[ui:pages.merge.label]].
2. [[ui:pages.merge.add]] aggiunge file PDF all’elenco; [[ui:pages.merge.up]], [[ui:pages.merge.down]] e [[ui:pages.merge.remove]] lo ordinano.
3. Scegli [[ui:pages.merge.run]] e dove salvare il nuovo file.

Quando nessun documento è aperto, [[icon:Combine]] [[ui:pages.merge.label]] si trova anche nella schermata iniziale. L’elenco parte allora vuoto e, una volta salvato il nuovo file, il messaggio propone di aprirlo.

## Dividere un documento

1. Fai clic su [[icon:Split]] [[ui:pages.split.label]] nel pannello degli strumenti.
2. Scegli [[ui:pages.split.byRanges]], [[ui:pages.split.every]] oppure [[ui:pages.split.chunks]].
3. Scegli [[ui:pages.split.run]] e la cartella per i nuovi file.

> Entrambe le operazioni creano nuovi file; il documento aperto non cambia.

# Comprimere, password, filigrana {#tools}

Si trovano nel pannello degli strumenti ([[icon:PenTool]] [[ui:toolbar.tools]]), sotto [[ui:pages.section]].

## Comprimere

[[icon:Shrink]] [[ui:pages.compress.label]] salva una copia più piccola del documento. Scegli un livello: quello basso lascia le immagini come sono, quello alto crea il file più piccolo.

## Password

[[icon:KeyRound]] [[ui:pages.protect.label]] salva una copia con una password, o senza.

- [[ui:pages.protect.userPassword]] viene richiesta prima che il documento si apra.
- [[ui:pages.protect.ownerPassword]] protegge ciò che è consentito sotto [[ui:pages.protect.allow]]: stampare, copiare il testo, aggiungere note, compilare moduli e modificare le pagine.

## Filigrana, numeri di pagina, intestazione e piè di pagina

- [[icon:Droplet]] [[ui:pages.overlay.watermark]] scrive un testo attraverso le pagine.
- [[icon:Hash]] [[ui:pages.overlay.pageNumbers]] numera le pagine.
- [[icon:PanelTop]] [[ui:pages.overlay.headerFooter]] scrive un testo in alto o in basso nelle pagine.

Scegli il testo, la sua dimensione e la sua posizione, e quali pagine (vuoto significa tutte), poi [[ui:pages.overlay.apply]]. Queste operazioni modificano il documento aperto: [[shortcut:undo]] le annulla, [[shortcut:save]] le conserva.

# Convertire {#convert}

Nel pannello degli strumenti ([[icon:PenTool]] [[ui:toolbar.tools]]), sotto [[ui:convert.section]]:

- [[icon:FileImage]] [[ui:convert.image.label]]: pagine come immagini PNG o JPG.
- [[icon:FileText]] [[ui:convert.text.label]]: il testo del documento come file di testo.
- [[icon:FileType]] [[ui:convert.word.label]]: un file Word (.docx) da modificare.
- [[icon:Images]] [[ui:convert.images.label]]: un PDF fatto di immagini, una per pagina.
- [[icon:FileInput]] [[ui:convert.wordToPdf.label]]: un PDF da un file Word. Serve Microsoft Word o LibreOffice sul computer.

Le ultime due si trovano anche nella schermata iniziale, quando nessun documento è aperto. Ogni conversione salva un nuovo file; il documento aperto non cambia.

# Stampare {#print}

1. Premi [[shortcut:print]] oppure fai clic su [[icon:Printer]] [[ui:toolbar.print]]. In una finestra molto stretta, [[ui:toolbar.print]] si trova nel menu [[icon:Ellipsis]] [[ui:toolbar.more]].
2. Scegli [[ui:printing.printer]], [[ui:printing.copies]] e [[ui:printing.range]].
3. Controlla l’[[ui:printing.preview]], poi scegli [[ui:printing.print]].

## Opzioni

- [[ui:printing.parity]], [[ui:printing.paper]], [[ui:printing.orientation]].
- [[ui:printing.scale]]: [[ui:printing.scales.fit]], [[ui:printing.scales.actual]] o una percentuale.
- [[ui:printing.layout]] e [[ui:printing.booklet]], per stampare più pagine su un foglio o piegare un opuscolo.
- [[ui:printing.duplex]] e [[ui:printing.color]], se la stampante lo permette.
- [[ui:printing.parts]]: il documento con le sue note, solo il documento o solo i campi del modulo.

[[ui:printing.systemDialog]] stampa invece con la consueta finestra di Windows; [[ui:printing.preferences]] apre le impostazioni proprie della stampante. I valori iniziali della finestra si impostano nelle [[settings:print|impostazioni di stampa]].

> Con [[ui:printing.systemDialog]] puoi scegliere anche una stampante che scrive un file, come Microsoft Print to PDF. Questa stampante chiede da sé il nome del file: non scegliere mai il documento aperto, altrimenti viene sostituito dalla sua immagine stampata, in cui testo, note e campi dei moduli non si possono più selezionare né modificare.

# Lettura ad alta voce {#read-aloud}

Il programma può leggere il documento ad alta voce con le voci di Windows, senza internet.

1. Vai alla pagina da cui iniziare, oppure seleziona il testo da leggere.
2. Fai clic su [[icon:Volume2]] [[ui:speech.readAloud]] nella barra degli strumenti, oppure premi [[shortcut:readAloud]].
3. La frase letta viene evidenziata e la visualizzazione la segue da una pagina all’altra.

- La barra in basso mette in pausa e riprende ([[shortcut:readAloudPause]]), ferma ([[shortcut:readAloudStop]]) e cambia la velocità.
- La voce viene scelta in base alla lingua del documento. Per sceglierne un’altra, apri le [[settings:view|impostazioni di visualizzazione]].
- Se Windows non ha nessuna voce, il programma lo dice e il suo pulsante apre la pagina di Windows in cui si aggiungono le voci. Se nessuna voce parla la lingua del documento, lo legge un’altra voce; per aggiungerne una, vedi [[page:faq|Domande e risposte]].

> Un documento il cui proprietario non consente né la copia né l’accessibilità non può essere letto ad alta voce.

# Recuperare le modifiche {#recovery}

Mentre lavori, il programma tiene da parte le tue modifiche non salvate. Se si chiude in modo imprevisto, al successivo avvio mostra [[ui:recovery.title]]:

- [[ui:recovery.restore]] riapre il documento con le tue modifiche. Salvalo per conservarle.
- [[ui:recovery.discard]] scarta le modifiche; [[ui:recovery.discardAll]] le scarta tutte.
- [[ui:recovery.later]] chiede di nuovo al prossimo avvio.

Questo si imposta nelle [[settings:saving|impostazioni di salvataggio]], sotto [[ui:settings.saving.autoRecovery]].

> Le modifiche si possono ripristinare solo sullo stesso file, rimasto invariato. I documenti protetti da password non vengono mai registrati, quindi le loro modifiche non si possono recuperare: salvali spesso.

## Quando non viene registrato nulla

In questi casi le modifiche non vengono registrate e non si possono ripristinare dopo un arresto anomalo, quindi salva spesso:

- finché [[ui:settings.saving.autoRecovery]] è disattivato;
- per i documenti protetti da password;
- quando un altro programma ha modificato il file dopo che è stato aperto qui;
- quando il recupero è stato attivato mentre il documento aveva già modifiche non salvate: la registrazione inizia al salvataggio successivo;
- quando la registrazione di un documento diventa molto grande (dopo aver inserito molte pagine da file grandi, per esempio) o sono già conservate le modifiche di 100 documenti: la registrazione si ferma finché il documento non viene salvato.

# Impostazioni {#settings}

Apri le impostazioni con [[icon:Settings]] [[ui:settings.title]] oppure con [[shortcut:settings]]. Una modifica si applica subito. Ogni scheda ha il proprio [[ui:settings.reset]].

- [[settings:general|Generale]]: lingua, tema, riapertura degli ultimi documenti e programma PDF predefinito.
- [[settings:view|Visualizzazione]]: lo zoom e la disposizione predefiniti, la barra laterale, lo scorrimento e la modalità di lettura.
- [[settings:saving|Salvataggio]]: se [[shortcut:save]] sovrascrive il file o chiede dove salvare, e il recupero delle modifiche.
- [[settings:notes|Note e firme]]: il tuo nome d’autore, i colori delle nuove note e le firme salvate.
- [[settings:print|Stampa]]: i valori con cui parte la finestra di stampa.
- [[settings:shortcuts|Scorciatoie da tastiera]] e [[settings:about|Informazioni]]. Informazioni mostra la versione e le licenze, con un collegamento al [[ui:about.sourceCode]] del programma, che si apre nel tuo browser.

# Domande e risposte {#faq}

## Le mie note si vedono in Adobe Reader?

Sì. Note, annotazioni, disegni e firme vengono salvati nel PDF come annotazioni standard, che Adobe Reader e altri programmi PDF mostrano. Salva prima il documento con [[shortcut:save]].

## Perché il file Word sembra un po’ diverso?

Un PDF registra dove si trova ogni lettera sulla pagina; un file Word registra paragrafi che scorrono. La conversione ricostruisce i paragrafi, quindi le pagine con più colonne, le tabelle o le immagini libere potrebbero non essere conservate esattamente.

## Come rendo questo il programma PDF predefinito?

Apri le [[settings:general|impostazioni generali]] e scegli [[ui:settings.general.defaultAppButton]] sotto [[ui:settings.general.defaultApp]]. Windows apre quindi la pagina in cui scegli quale programma apre i file PDF.

## Come disinstallo il programma?

Apri le [[settings:general|impostazioni generali]] e scegli [[ui:uninstall.button]] in fondo. Il programma chiede delle modifiche non salvate e si chiude, poi si apre il programma di disinstallazione; non viene rimosso nulla finché non confermi lì. Se hai installato il programma dal Microsoft Store, il pulsante è [[ui:uninstall.openApps]]: si apre l’elenco delle app installate di Windows, dove cerchi il programma e scegli Disinstalla.

I tuoi documenti non vengono mai eliminati. Il programma di disinstallazione elimina le impostazioni e le firme salvate solo se lo chiedi. Con la versione dello Store, Windows le elimina insieme al programma.

## Perché il mio modulo non calcola?

Alcuni moduli sommano i campi con script all’interno del PDF. Per sicurezza il programma non esegue script nei file PDF, quindi tali campi mantengono il valore presente nel file. Compilali tu, oppure usa un programma che esegue gli script dei moduli.

## Come aggiungo una voce per un’altra lingua?

1. Apri Impostazioni di Windows, poi Data/ora e lingua, poi la pagina sulla voce (Riconoscimento vocale o Comandi vocali).
2. Sotto le voci scegli Aggiungi voci, poi la lingua che vuoi.
3. Quando è installata, sceglila nelle [[settings:view|impostazioni di visualizzazione]]. Riavvia il programma se non è ancora nell’elenco.

## Serve internet, i miei file vengono inviati da qualche parte?

No. Il programma funziona senza internet e non invia nulla: né documenti né dati d’uso. Solo i collegamenti su cui fai clic, come la pagina di download di LibreOffice, si aprono nel tuo browser.

## Come posso valutare il programma?

Apri [[settings:about|Informazioni]] nelle impostazioni e scegli [[ui:about.rate]]. Il Microsoft Store si apre sulla pagina del programma, dove puoi dare le stelle e scrivere una recensione. Il programma non ti chiede mai una valutazione di sua iniziativa.

# Scorciatoie da tastiera {#shortcuts}

Ogni comando che ha un tasto, gruppo per gruppo. Lo stesso elenco si trova anche nelle [[settings:shortcuts|impostazioni delle scorciatoie da tastiera]].
