# Erste Schritte {#start}

Dieses Programm öffnet, liest, kommentiert, füllt aus, unterschreibt und druckt PDF-Dateien. Es arbeitet vollständig auf diesem Computer: Es braucht keine Internetverbindung und sendet nichts irgendwohin.

## Das Fenster

- Die Symbolleiste oben enthält die am häufigsten benutzten Befehle. Zeigen Sie mit der Maus auf eine Schaltfläche, um ihren Namen und ihr Tastenkürzel zu sehen.
- Jedes geöffnete Dokument hat einen Tab über der Symbolleiste. Klicken Sie auf einen Tab, um sein Dokument nach vorn zu holen; mit [[shortcut:nextTab]] und [[shortcut:prevTab]] wechseln Sie zwischen den Tabs.
- [[icon:PanelLeft]] [[ui:toolbar.toggleSidebar]] ([[shortcut:toggleSidebar]]) zeigt die Seitenleiste mit den Seiten, dem Inhalt des Dokuments und Ihren Lesezeichen.
- [[icon:PenTool]] [[ui:toolbar.tools]] öffnet rechts das Werkzeugfenster: Notizen, Zeichnen, Unterschriften, Seitenwerkzeuge und Umwandlungen.
- [[icon:Settings]] [[ui:settings.title]] ([[shortcut:settings]]) ändert Aussehen und Arbeitsweise des Programms.
- [[icon:CircleHelp]] [[ui:help.title]] öffnet diese Hilfe, [[ui:tour.show]] (die kurze Einführung vom ersten Start) und [[ui:report.menu]]: Dort entsteht ein Bericht über ein Problem, den Sie kopieren oder speichern können; das Programm sendet nichts.

## Die ersten Schritte

1. Öffnen Sie ein PDF mit [[icon:FolderOpen]] [[ui:toolbar.open]] oder [[shortcut:open]]. Siehe [[page:open|Dokumente öffnen]].
2. Blättern Sie mit dem Mausrad durch die Seiten oder geben Sie eine Seitenzahl in das Feld der Symbolleiste ein ([[shortcut:goToPage]] bringt Sie dorthin); in der Einzelseitenansicht blättern [[shortcut:nextPage]] und [[shortcut:prevPage]] um.
3. Fügen Sie Notizen oder eine Unterschrift über [[icon:PenTool]] [[ui:toolbar.tools]] hinzu. Siehe [[page:notes|Notizen und Markierungen]].
4. Speichern Sie Ihre Änderungen mit [[icon:Save]] [[ui:settings.shortcuts.commands.save]] oder [[shortcut:save]]. Haben Sie die Datei aus der Liste der zuletzt geöffneten Dateien geöffnet oder auf das Fenster gezogen, fragt das Programm beim ersten Speichern, wo sie gespeichert werden soll.

> Drücken Sie jederzeit [[shortcut:help]], um diese Hilfe zu öffnen. Das Suchfeld findet jede Seite, auf der ein Wort vorkommt.

## Speichern

- [[icon:Save]] [[ui:settings.shortcuts.commands.save]] ([[shortcut:save]]) in der Symbolleiste speichert das Dokument. Solange es nichts zu speichern gibt, ist die Schaltfläche ausgegraut.
- [[icon:SavePen]] [[ui:settings.shortcuts.commands.saveAs]] ([[shortcut:saveAs]]) speichert das Dokument unter einem anderen Namen oder in einem anderen Ordner.
- In einem schmalen Fenster steht [[ui:settings.shortcuts.commands.saveAs]] im Menü [[icon:Ellipsis]] [[ui:toolbar.more]]; in einem sehr schmalen Fenster auch [[ui:toolbar.print]].
- Ob [[shortcut:save]] die Datei überschreibt oder jedes Mal nach dem Ort fragt, legen [[settings:saving|die Speichereinstellungen]] fest. Fragt es jedes Mal, ist [[ui:settings.shortcuts.commands.save]] nie ausgegraut.

# Dokumente öffnen {#open}

## Eine Datei öffnen

- Klicken Sie in der Symbolleiste auf [[icon:FolderOpen]] [[ui:toolbar.open]] oder drücken Sie [[shortcut:open]] und wählen Sie eine oder mehrere PDF-Dateien.
- Oder ziehen Sie PDF-Dateien aus dem Datei-Explorer auf das Fenster.
- Ist kein Dokument geöffnet, zeigt der Startbildschirm [[ui:welcome.open]] und unter [[ui:welcome.recent]] die zuletzt geöffneten Dateien. Klicken Sie auf eine Datei, um sie erneut zu öffnen; [[icon:X]] [[ui:welcome.remove]] nimmt sie aus der Liste.
- Damit PDF-Dateien im Datei-Explorer per Doppelklick mit diesem Programm geöffnet werden, machen Sie es zum Standard-PDF-Programm: siehe [[page:faq|Fragen und Antworten]].

## Tabs

Jedes Dokument öffnet sich in einem eigenen Tab. Schließen Sie einen Tab mit seinem [[icon:X]] oder mit [[shortcut:closeTab]]. Hat das Dokument ungespeicherte Änderungen, fragt das Programm zuerst, ob sie gespeichert werden sollen.

Ein Rechtsklick auf einen Tab, oder Umschalt+F10 auf dem Tab, bietet zwei weitere Befehle: [[ui:convert.showInFolder]] zeigt die Datei im Datei-Explorer, und [[ui:tabs.copyPath]] legt den vollständigen Pfad der Datei in die Zwischenablage. Für eine Datei auf einer Netzwerkfreigabe gibt es nur [[ui:tabs.copyPath]].

## Kennwortgeschützte Dokumente

Ein Dokument, das zum Öffnen ein Kennwort verlangt, fragt danach, bevor es angezeigt wird. Geben Sie es ein und wählen Sie [[ui:password.ok]]. Das Kennwort wird nur so lange gemerkt, wie der Tab geöffnet bleibt.

> Manche Dokumente beschränken, was man mit ihnen tun darf: Drucken, Text kopieren, Notizen hinzufügen, Formulare ausfüllen oder Seiten ändern. Das Programm hält sich an diese Beschränkungen und sagt es, wenn etwas nicht erlaubt ist.

## Beschädigte Dateien

Ist eine Datei beschädigt, versucht das Programm, sie zum Öffnen zu reparieren, und sagt es Ihnen. Speichern Sie das reparierte Dokument mit [[shortcut:saveAs]] unter einem neuen Namen, um es zu behalten.

# Seiten ansehen {#view}

## Zoom

- [[icon:ZoomIn]] [[ui:toolbar.zoomIn]] ([[shortcut:zoomIn]]) und [[icon:ZoomOut]] [[ui:toolbar.zoomOut]] ([[shortcut:zoomOut]]) vergrößern oder verkleinern die Seiten. Auch Strg und das Mausrad zoomen.
- Das Zoommenü dazwischen bietet [[ui:toolbar.fitPage]] ([[shortcut:fitPage]]), [[ui:toolbar.fitWidth]] ([[shortcut:fitWidth]]) und Größen von 50 % bis 400 %. [[shortcut:zoomReset]] zeigt die Seiten in ihrer tatsächlichen Größe.

## Seitenlayout

Das Menü [[ui:toolbar.viewMode]] bestimmt, wie die Seiten angeordnet werden:

- [[icon:File]] [[ui:toolbar.viewSingle]]: eine Seite nach der anderen; mit [[shortcut:nextPage]] und [[shortcut:prevPage]] blättern Sie um.
- [[icon:StretchVertical]] [[ui:toolbar.viewContinuous]]: die Seiten untereinander.
- [[icon:BookOpen]] [[ui:toolbar.viewTwoPage]]: zwei Seiten nebeneinander, wie in einem aufgeschlagenen Buch.

[[shortcut:firstPage]] und [[shortcut:lastPage]] springen zur ersten und zur letzten Seite. [[shortcut:goToPage]] setzt den Cursor in das Feld für die Seitenzahl in der Symbolleiste: Geben Sie eine Zahl ein und drücken Sie die Eingabetaste.

## Die Ansicht drehen

[[icon:RotateCw]] [[ui:toolbar.rotate]] ([[shortcut:rotateView]]) dreht die Seiten zum Lesen um eine Vierteldrehung. Die Datei bleibt unverändert; zum Drehen von Seiten in der Datei siehe [[page:pages|Seiten verwalten]].

## Vollbild und Präsentation

- [[icon:Maximize]] [[ui:toolbar.fullscreen]] ([[shortcut:fullscreen]]) blendet den Fensterrahmen aus. [[shortcut:exitFullscreen]] beendet den Vollbildmodus.
- [[shortcut:presentation]] startet eine Präsentation: Eine Seite füllt den Bildschirm, ohne Leisten. Leertaste und [[shortcut:nextPage]] gehen vor, Rücktaste (Backspace) und [[shortcut:prevPage]] zurück, [[shortcut:exitFullscreen]] beendet sie.

## Lesemodi

Das Menü [[ui:toolbar.viewMode]] ändert auch die Farben der Seiten, damit sie leichter zu lesen sind. Nur die Seiten auf dem Bildschirm ändern sich: Suchmarkierungen, Formularfelder, der Druck und gespeicherte Dateien bleiben, wie sie sind.

- [[ui:toolbar.readingNormal]]: die Seiten, wie sie sind.
- [[ui:toolbar.readingNight]]: dunkle Seiten mit heller Schrift, zum Lesen im Dunkeln.
- [[ui:toolbar.readingSepia]]: warme, papierähnliche Farben.
- [[ui:toolbar.readingContrast]]: nur zwei kräftige Farben. Wählen Sie sie in [[settings:view|den Ansichtseinstellungen]] unter [[ui:settings.view.contrastColors]].

## Zwei Dokumente nebeneinander

[[icon:Columns2]] [[ui:split.menu]] zeigt ein weiteres geöffnetes Dokument neben dem aktiven. Wählen Sie es im Menü aus oder wählen Sie [[ui:split.openOther]], um dafür eine Datei zu öffnen.

- Jede Seite scrollt und zoomt für sich. Klicken Sie auf eine Seite, um ihr Dokument zum aktiven zu machen: Symbolleiste, Seitenleiste, Suche und Werkzeuge arbeiten dann mit diesem Dokument.
- [[ui:split.swap]] tauscht die beiden Seiten; [[ui:split.close]] zeigt wieder ein einzelnes Dokument.
- In einem schmalen Fenster befinden sich diese Befehle im Menü [[icon:Ellipsis]] [[ui:toolbar.more]].

# Suchen {#search}

1. Drücken Sie [[shortcut:find]] oder klicken Sie auf [[icon:Search]] [[ui:toolbar.search]].
2. Geben Sie ein, was Sie suchen. Die Suche beginnt schon beim Tippen, und jeder Treffer wird auf den Seiten markiert.
3. Eingabe oder [[icon:ChevronDown]] [[ui:search.next]] springt zum nächsten Treffer, Umschalt+Eingabe oder [[icon:ChevronUp]] [[ui:search.prev]] zum vorherigen. Der Zähler zeigt, bei welchem Treffer Sie sind.

- [[ui:search.caseSensitive]] findet nur Treffer mit derselben Groß- und Kleinschreibung.
- [[shortcut:exitFullscreen]] oder [[icon:X]] [[ui:search.close]] schließt die Suche.

> Ein gescanntes Dokument besteht aus Bildern von Seiten: Sein Text lässt sich weder durchsuchen noch kopieren.

# Text auswählen und kopieren {#select-copy}

- Ziehen Sie mit der Maus über den Text, um ihn auszuwählen, und drücken Sie dann Strg+C, um ihn zu kopieren.
- [[shortcut:selectAll]] wählt den gesamten Text des Dokuments aus; Strg+C kopiert dann den Text jeder Seite, auch von Seiten, die Sie noch nicht angesehen haben.
- Bevor Sie über Text ziehen, wählen Sie im Werkzeugfenster [[icon:MousePointer2]] [[ui:tools.select]], falls ein anderes Werkzeug aktiv ist.

> Aus einem Dokument, dessen Eigentümer das Kopieren nicht erlaubt, lässt sich nichts kopieren; das Programm sagt es.

Wie Sie den gesamten Text in einer Datei speichern, steht unter [[page:convert|Umwandeln]].

# Notizen und Markierungen {#notes}

Klicken Sie auf [[icon:PenTool]] [[ui:toolbar.tools]], um das Werkzeugfenster zu öffnen. Wählen Sie ein Werkzeug; [[icon:MousePointer2]] [[ui:tools.select]] kehrt zum Auswählen zurück. Solange ein Werkzeug gewählt ist, bietet ein kleines Feld neben dem Fenster seine Farbe, Breite oder Schriftgröße an.

## Text markieren

1. Wählen Sie [[icon:Highlighter]] [[ui:tools.highlight]], [[icon:Underline]] [[ui:tools.underline]] oder [[icon:Strikethrough]] [[ui:tools.strikeout]].
2. Ziehen Sie über den Text, der markiert werden soll.

## Kommentare und Text

- [[icon:StickyNote]] [[ui:tools.note]]: Klicken Sie auf die Seite, um eine Haftnotiz hinzuzufügen, und tippen Sie dann ihren Kommentar.
- [[icon:Type]] [[ui:tools.freetext]]: Klicken Sie auf die Seite und tippen Sie Text, der auf der Seite selbst erscheint.

> Chinesischer, japanischer oder koreanischer Text ohne Leerzeichen bleibt in einem Textfeld auf einer Zeile und wird am Rand des Feldes abgeschnitten, auch in der gespeicherten Datei und im Druck: Drücken Sie die Eingabetaste, wo eine neue Zeile beginnen soll. Chinesischer Text in Textfeldern und Formularfeldern wird mit der Windows-Schriftart Microsoft YaHei gespeichert; fehlt sie in Windows (manchen Ausgaben fehlt sie), wird die Schriftart nicht in die Datei eingebettet, und andere Programme zeigen den Text nur, wenn sie eine chinesische Schriftart haben. Bei japanischem und koreanischem Text in Textfeldern und Formularfeldern wird die Schriftart nicht in die Datei eingebettet; auf einem Computer oder Smartphone ohne passende Schriftart kann der Text anders aussehen oder fehlen.

## Zeichnen

- [[icon:Pen]] [[ui:tools.pen]] zeichnet frei; [[icon:Eraser]] [[ui:tools.eraser]] entfernt, was der Stift gezeichnet hat.
- [[icon:Square]] [[ui:tools.rect]], [[icon:Circle]] [[ui:tools.ellipse]], [[icon:Minus]] [[ui:tools.line]] und [[icon:MoveUpRight]] [[ui:tools.arrow]] zeichnen Formen. Halten Sie die Umschalttaste gedrückt, damit eine Form quadratisch oder rund bleibt oder eine Linie in Schritten von 45° verläuft.

## Eine Notiz ändern

Klicken Sie bei gewähltem [[icon:MousePointer2]] [[ui:tools.select]] auf eine Notiz, um sie auszuwählen. Ziehen Sie sie, um sie zu verschieben; die Pfeiltasten verschieben sie ein kleines Stück. Eine Leiste über ihr ändert ihre Farbe, [[icon:MessageSquare]] [[ui:annot.comment]] zeigt ihren Kommentar, und [[icon:Trash2]] [[ui:annot.delete]] ([[shortcut:deleteSelection]]) entfernt sie.

- [[icon:Undo2]] [[ui:tools.undo]] ([[shortcut:undo]]) und [[icon:Redo2]] [[ui:tools.redo]] ([[shortcut:redo]]) nehmen eine Änderung zurück oder stellen sie wieder her.
- Speichern Sie mit [[shortcut:save]]. Notizen werden als Standardanmerkungen im PDF gespeichert, sodass auch andere PDF-Programme sie anzeigen.
- Der Name, der in Ihre Notizen geschrieben wird, wird in [[settings:notes|den Einstellungen für Notizen und Unterschriften]] festgelegt.

# Unterschreiben {#signature}

1. Öffnen Sie [[icon:PenTool]] [[ui:toolbar.tools]] und wählen Sie [[icon:Signature]] [[ui:tools.signature]].
2. Wählen Sie eine gespeicherte Unterschrift oder erstellen Sie eine neue: [[ui:signature.draw]] mit der Maus oder einem Stift, oder [[ui:signature.fromImage]] (ein Foto oder Scan; [[ui:signature.removeWhite]] behält nur die Tinte).
3. Wählen Sie [[ui:signature.saveAndUse]].
4. Klicken Sie auf die Stelle der Seite, an der die Unterschrift stehen soll. Ziehen Sie sie oder ihre Ecken, um sie zu verschieben oder ihre Größe zu ändern.
5. Speichern Sie das Dokument mit [[shortcut:save]].

- [[icon:ImagePlus]] [[ui:tools.image]] platziert ein Bild (PNG oder JPEG) auf dieselbe Weise.
- Gespeicherte Unterschriften bleiben nur auf diesem Computer. Löschen Sie sie im Unterschriftsdialog oder in [[settings:notes|den Einstellungen für Notizen und Unterschriften]].

> Diese Unterschrift ist ein Bild Ihrer handschriftlichen Unterschrift. Sie ist keine digitale (Zertifikats-)Signatur.

# Formulare ausfüllen {#forms}

- Klicken Sie auf ein Feld des Formulars und tippen Sie. Kontrollkästchen und Optionsfelder werden angeklickt; Listen öffnen sich per Klick.
- Tab springt zum nächsten Feld, Umschalt+Tab zum vorherigen, auch auf den folgenden Seiten.
- Speichern Sie das ausgefüllte Formular mit [[shortcut:save]] oder eine Kopie mit [[shortcut:saveAs]].
- Um bei einem gedruckten Formular nur auszudrucken, was Sie ausgefüllt haben, wählen Sie im Druckdialog unter [[ui:printing.parts]] die Option [[ui:printing.partsOf.forms]].

> Das Programm führt keine Skripte in PDF-Dateien aus, daher behalten Felder, die ein Formular selbst berechnet, den Wert, den die Datei hat. Siehe [[page:faq|Fragen und Antworten]].

# Lesezeichen und Inhalt {#bookmarks}

## Ihre Lesezeichen

- Drücken Sie [[shortcut:addBookmark]], um die aktuelle Seite mit einem Lesezeichen zu versehen.
- Ihre Lesezeichen stehen in der Seitenleiste unter [[ui:sidebar.bookmarks]]. Klicken Sie auf eines, um zu seiner Seite zu gehen.
- Doppelklicken Sie auf ein Lesezeichen oder drücken Sie F2, um es umzubenennen; [[icon:X]] entfernt es.

> Lesezeichen werden vom Programm auf diesem Computer gespeichert, nicht in der PDF-Datei.

## Der Inhalt des Dokuments

Hat das Dokument ein Inhaltsverzeichnis, zeigt die Seitenleiste es unter [[ui:sidebar.outline]]. Klicken Sie auf einen Eintrag, um dorthin zu springen.

# Notizen exportieren {#export-notes}

1. Öffnen Sie [[icon:PenTool]] [[ui:toolbar.tools]].
2. Klicken Sie auf [[icon:FileDown]] [[ui:tools.exportNotes]].
3. Wählen Sie [[ui:export.asText]] oder [[ui:export.asPdf]] und dann, wo gespeichert werden soll.

Die Liste enthält jede Notiz und jeden Kommentar mit Seite, Art, Autor und Datum.

# Seiten verwalten {#pages}

Öffnen Sie die Seitenleiste ([[shortcut:toggleSidebar]]) und wählen Sie [[ui:sidebar.pages]]. Die Miniaturen zeigen jede Seite.

- Klicken Sie auf eine Seite, um sie auszuwählen; Strg+Klick und Umschalt+Klick wählen weitere aus. Mit Hoch und Runter bewegen Sie sich durch die Liste.
- Ziehen Sie ausgewählte Seiten, um sie zu verschieben, oder drücken Sie Strg+Hoch und Strg+Runter.
- Die Schaltflächen über den Miniaturen wirken auf die ausgewählten Seiten: [[icon:RotateCcw]] [[ui:pages.rotateLeft]], [[icon:RotateCw]] [[ui:pages.rotateRight]], [[icon:Trash2]] [[ui:pages.delete]], [[icon:FilePlus]] [[ui:pages.insertBlank]], [[icon:FileInput]] [[ui:pages.insertFile]] und [[icon:FileOutput]] [[ui:pages.extract.label]].
- Klicken Sie mit der rechten Maustaste auf eine Miniatur, um dieselben Befehle zu erhalten. Entf löscht die ausgewählten Seiten; Strg+A wählt jede Seite aus.
- Das Werkzeugfenster hat dieselben Seitenwerkzeuge unter [[ui:pages.section]].

[[shortcut:undo]] nimmt eine Änderung zurück. Speichern Sie mit [[shortcut:save]], um die neue Reihenfolge zu behalten.

> [[ui:pages.extract.label]] speichert die gewählten Seiten als neue Datei und lässt das Dokument, wie es ist.

# Zusammenfügen und Teilen {#merge-split}

## Dateien zusammenfügen

1. Öffnen Sie [[icon:PenTool]] [[ui:toolbar.tools]] und klicken Sie auf [[icon:Combine]] [[ui:pages.merge.label]].
2. [[ui:pages.merge.add]] fügt der Liste PDF-Dateien hinzu; [[ui:pages.merge.up]], [[ui:pages.merge.down]] und [[ui:pages.merge.remove]] ordnen sie.
3. Wählen Sie [[ui:pages.merge.run]] und dann, wo die neue Datei gespeichert werden soll.

Ist kein Dokument geöffnet, gibt es [[icon:Combine]] [[ui:pages.merge.label]] auch auf dem Startbildschirm. Die Liste ist dann zunächst leer; ist die neue Datei gespeichert, bietet die Meldung an, sie zu öffnen.

## Ein Dokument teilen

1. Klicken Sie im Werkzeugfenster auf [[icon:Split]] [[ui:pages.split.label]].
2. Wählen Sie [[ui:pages.split.byRanges]], [[ui:pages.split.every]] oder [[ui:pages.split.chunks]].
3. Wählen Sie [[ui:pages.split.run]] und den Ordner für die neuen Dateien.

> Beides erzeugt neue Dateien; das geöffnete Dokument ändert sich nicht.

# Komprimieren, Kennwort, Wasserzeichen {#tools}

Diese befinden sich im Werkzeugfenster ([[icon:PenTool]] [[ui:toolbar.tools]]) unter [[ui:pages.section]].

## Komprimieren

[[icon:Shrink]] [[ui:pages.compress.label]] speichert eine kleinere Kopie des Dokuments. Wählen Sie eine Stufe: Niedrig lässt Bilder, wie sie sind, hoch erzeugt die kleinste Datei.

## Kennwort

[[icon:KeyRound]] [[ui:pages.protect.label]] speichert eine Kopie mit oder ohne Kennwort.

- [[ui:pages.protect.userPassword]] wird abgefragt, bevor das Dokument sich öffnet.
- [[ui:pages.protect.ownerPassword]] schützt, was unter [[ui:pages.protect.allow]] erlaubt ist: Drucken, Text kopieren, Notizen hinzufügen, Formulare ausfüllen und Seiten ändern.

## Wasserzeichen, Seitenzahlen, Kopf- und Fußzeile

- [[icon:Droplet]] [[ui:pages.overlay.watermark]] schreibt einen Text quer über die Seiten.
- [[icon:Hash]] [[ui:pages.overlay.pageNumbers]] nummeriert die Seiten.
- [[icon:PanelTop]] [[ui:pages.overlay.headerFooter]] schreibt einen Text oben oder unten auf die Seiten.

Wählen Sie den Text, seine Größe und seine Position sowie die Seiten (leer bedeutet alle) und dann [[ui:pages.overlay.apply]]. Diese Änderungen betreffen das geöffnete Dokument: [[shortcut:undo]] nimmt sie zurück, [[shortcut:save]] behält sie.

# Umwandeln {#convert}

Im Werkzeugfenster ([[icon:PenTool]] [[ui:toolbar.tools]]) unter [[ui:convert.section]]:

- [[icon:FileImage]] [[ui:convert.image.label]]: Seiten als PNG- oder JPG-Bilder.
- [[icon:FileText]] [[ui:convert.text.label]]: der Text des Dokuments als Textdatei.
- [[icon:FileType]] [[ui:convert.word.label]]: eine Word-Datei (.docx) zum Bearbeiten.
- [[icon:Images]] [[ui:convert.images.label]]: ein PDF aus Bildern, eines pro Seite.
- [[icon:FileInput]] [[ui:convert.wordToPdf.label]]: ein PDF aus einer Word-Datei. Dafür muss Microsoft Word oder LibreOffice auf dem Computer vorhanden sein.

Die letzten beiden gibt es auch auf dem Startbildschirm, wenn kein Dokument geöffnet ist. Jede Umwandlung speichert eine neue Datei; das geöffnete Dokument ändert sich nicht.

# Drucken {#print}

1. Drücken Sie [[shortcut:print]] oder klicken Sie auf [[icon:Printer]] [[ui:toolbar.print]]. In einem sehr schmalen Fenster steht [[ui:toolbar.print]] im Menü [[icon:Ellipsis]] [[ui:toolbar.more]].
2. Wählen Sie [[ui:printing.printer]], [[ui:printing.copies]] und [[ui:printing.range]].
3. Prüfen Sie die [[ui:printing.preview]] und wählen Sie dann [[ui:printing.print]].

## Optionen

- [[ui:printing.parity]], [[ui:printing.paper]], [[ui:printing.orientation]].
- [[ui:printing.scale]]: [[ui:printing.scales.fit]], [[ui:printing.scales.actual]] oder ein Prozentwert.
- [[ui:printing.layout]] und [[ui:printing.booklet]], um mehrere Seiten auf ein Blatt zu drucken oder eine Broschüre zu falten.
- [[ui:printing.duplex]] und [[ui:printing.color]], wenn der Drucker es kann.
- [[ui:printing.parts]]: das Dokument mit seinen Notizen, nur das Dokument oder nur die Formularfelder.

[[ui:printing.systemDialog]] druckt stattdessen über den gewohnten Windows-Dialog; [[ui:printing.preferences]] öffnet die eigenen Einstellungen des Druckers. Die Vorgaben des Dialogs werden in [[settings:print|den Druckeinstellungen]] festgelegt.

> Mit [[ui:printing.systemDialog]] können Sie auch einen Drucker wählen, der eine Datei schreibt, etwa Microsoft Print to PDF. Ein solcher Drucker fragt selbst nach dem Dateinamen: Wählen Sie nie das geöffnete Dokument, sonst wird es durch ein Druckbild ersetzt, dessen Text, Notizen und Formularfelder sich nicht mehr auswählen oder ändern lassen.

# Vorlesen {#read-aloud}

Das Programm kann das Dokument mit den Stimmen von Windows vorlesen, ohne Internet.

1. Gehen Sie zu der Seite, ab der gelesen werden soll, oder wählen Sie den Text aus, der gelesen werden soll.
2. Klicken Sie in der Symbolleiste auf [[icon:Volume2]] [[ui:speech.readAloud]] oder drücken Sie [[shortcut:readAloud]].
3. Der gerade gelesene Satz wird hervorgehoben, und die Ansicht folgt ihm von Seite zu Seite.

- Die Leiste unten pausiert und setzt fort ([[shortcut:readAloudPause]]), beendet ([[shortcut:readAloudStop]]) und ändert die Geschwindigkeit.
- Die Stimme wird nach der Sprache des Dokuments gewählt. Um eine andere zu wählen, öffnen Sie [[settings:view|die Ansichtseinstellungen]].
- Hat Windows gar keine Stimme, sagt das Programm es, und seine Schaltfläche öffnet die Seite von Windows, auf der Stimmen hinzugefügt werden. Spricht keine Stimme die Sprache des Dokuments, liest eine andere Stimme es vor; wie Sie eine hinzufügen, steht unter [[page:faq|Fragen und Antworten]].

> Ein Dokument, dessen Eigentümer weder das Kopieren noch die Barrierefreiheit erlaubt, kann nicht vorgelesen werden.

# Änderungen wiederherstellen {#recovery}

Während Sie arbeiten, legt das Programm Ihre ungespeicherten Änderungen beiseite. Wird es unerwartet beendet, zeigt es beim nächsten Start [[ui:recovery.title]]:

- [[ui:recovery.restore]] öffnet das Dokument erneut mit Ihren Änderungen. Speichern Sie es, um sie zu behalten.
- [[ui:recovery.discard]] verwirft die Änderungen; [[ui:recovery.discardAll]] verwirft alle.
- [[ui:recovery.later]] fragt beim nächsten Start erneut.

Das wird in [[settings:saving|den Speichereinstellungen]] unter [[ui:settings.saving.autoRecovery]] festgelegt.

> Änderungen lassen sich nur in dieselbe, unveränderte Datei zurückspielen. Kennwortgeschützte Dokumente werden nie aufgezeichnet, ihre Änderungen lassen sich also nicht wiederherstellen: Speichern Sie sie oft.

## Wann nichts aufgezeichnet wird

In diesen Fällen werden die Änderungen nicht aufgezeichnet und lassen sich nach einem Absturz nicht wiederherstellen; speichern Sie dann oft:

- solange [[ui:settings.saving.autoRecovery]] ausgeschaltet ist;
- bei kennwortgeschützten Dokumenten;
- wenn ein anderes Programm die Datei geändert hat, nachdem sie hier geöffnet wurde;
- wenn die Wiederherstellung eingeschaltet wurde, als das Dokument schon ungespeicherte Änderungen hatte: Die Aufzeichnung beginnt beim nächsten Speichern;
- wenn die Aufzeichnung eines Dokuments sehr groß wird (etwa durch viele eingefügte Seiten aus großen Dateien) oder schon die Änderungen von 100 Dokumenten aufbewahrt werden: Die Aufzeichnung ruht, bis das Dokument gespeichert wird.

# Einstellungen {#settings}

Öffnen Sie die Einstellungen mit [[icon:Settings]] [[ui:settings.title]] oder [[shortcut:settings]]. Eine Änderung gilt sofort. Jeder Tab hat sein eigenes [[ui:settings.reset]].

- [[settings:general|Allgemein]]: Sprache, Design, die zuletzt geöffneten Dokumente erneut öffnen und das Standard-PDF-Programm.
- [[settings:view|Ansicht]]: der Standardzoom und das Layout, die Seitenleiste, das Scrollen und der Lesemodus.
- [[settings:saving|Speichern]]: ob [[shortcut:save]] die Datei überschreibt oder nach dem Ziel fragt, und die Wiederherstellung von Änderungen.
- [[settings:notes|Notizen und Unterschriften]]: Ihr Autorenname, die Farben neuer Notizen und gespeicherte Unterschriften.
- [[settings:print|Drucken]]: die Vorgaben, mit denen der Druckdialog beginnt.
- [[settings:shortcuts|Tastenkürzel]] und [[settings:about|Über]]. Dieser Tab zeigt die Version und die Lizenzen und verweist auf den [[ui:about.sourceCode]] des Programms, der sich in Ihrem Webbrowser öffnet.

# Fragen und Antworten {#faq}

## Sind meine Notizen in Adobe Reader sichtbar?

Ja. Notizen, Markierungen, Zeichnungen und Unterschriften werden als Standardanmerkungen im PDF gespeichert, die Adobe Reader und andere PDF-Programme anzeigen. Speichern Sie das Dokument zuerst mit [[shortcut:save]].

## Warum sieht die Word-Datei etwas anders aus?

Ein PDF hält fest, wo jeder Buchstabe auf der Seite steht; eine Word-Datei hält fließende Absätze fest. Die Umwandlung baut die Absätze neu auf, daher bleiben Seiten mit mehreren Spalten, Tabellen oder frei stehenden Bildern möglicherweise nicht genau erhalten.

## Wie mache ich dies zum Standard-PDF-Programm?

Öffnen Sie [[settings:general|die allgemeinen Einstellungen]] und wählen Sie unter [[ui:settings.general.defaultApp]] die Schaltfläche [[ui:settings.general.defaultAppButton]]. Windows öffnet dann die Seite, auf der Sie wählen, welches Programm PDF-Dateien öffnet.

## Wie deinstalliere ich das Programm?

Öffnen Sie [[settings:general|die allgemeinen Einstellungen]] und wählen Sie ganz unten [[ui:uninstall.button]]. Das Programm fragt nach nicht gespeicherten Änderungen und wird geschlossen, dann öffnet sich das Deinstallationsprogramm; entfernt wird erst etwas, wenn Sie es dort bestätigen. Wenn Sie das Programm aus dem Microsoft Store installiert haben, heißt die Schaltfläche [[ui:uninstall.openApps]]: Die Liste der installierten Apps von Windows wird geöffnet, in der Sie das Programm suchen und „Deinstallieren“ wählen.

Ihre Dokumente werden nie gelöscht. Das Deinstallationsprogramm löscht Ihre Einstellungen und gespeicherten Unterschriften nur, wenn Sie es wünschen. Bei der Store-Version löscht Windows sie zusammen mit dem Programm.

## Warum rechnet mein Formular nicht?

Manche Formulare addieren Felder mit Skripten im PDF. Das Programm führt aus Sicherheitsgründen keine Skripte in PDF-Dateien aus, daher behalten solche Felder den Wert, den die Datei hat. Füllen Sie sie selbst aus oder verwenden Sie ein Programm, das Formularskripte ausführt.

## Wie füge ich eine Stimme für eine andere Sprache hinzu?

1. Öffnen Sie die Windows-Einstellungen, dann Zeit und Sprache, dann Spracherkennung.
2. Wählen Sie unter den Stimmen „Stimmen hinzufügen“, dann die gewünschte Sprache.
3. Wählen Sie die Stimme nach der Installation in [[settings:view|den Ansichtseinstellungen]] aus. Starten Sie das Programm neu, wenn sie noch nicht aufgeführt ist.

## Brauche ich das Internet, werden meine Dateien irgendwohin gesendet?

Nein. Das Programm arbeitet ohne Internet und sendet nichts: weder Dokumente noch Nutzungsdaten. Nur Links, die Sie selbst anklicken, etwa die Download-Seite von LibreOffice, öffnen sich in Ihrem Webbrowser.

## Wie kann ich das Programm bewerten?

Öffnen Sie in den Einstellungen den Tab [[settings:about|Über]] und wählen Sie [[ui:about.rate]]. Der Microsoft Store öffnet die Seite des Programms, auf der Sie Sterne vergeben und eine Rezension schreiben können. Das Programm fragt nie von sich aus nach einer Bewertung.

# Tastenkürzel {#shortcuts}

Jeder Befehl, der eine Taste hat, Gruppe für Gruppe. Dieselbe Liste steht auch in [[settings:shortcuts|den Einstellungen für Tastenkürzel]].
