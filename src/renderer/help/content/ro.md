# Introducere {#start}

Acest program deschide, citește, adnotează, completează, semnează și imprimă fișiere PDF. Funcționează în întregime pe acest computer: nu are nevoie de conexiune la internet și nu trimite nimic nicăieri.

## Fereastra

- Bara de instrumente din partea de sus conține comenzile cel mai des utilizate. Indicați un buton pentru a vedea numele și comanda rapidă de la tastatură a acestuia.
- Fiecare document deschis are o filă deasupra barei de instrumente. Faceți clic pe o filă pentru a aduce documentul ei în prim-plan; [[shortcut:nextTab]] și [[shortcut:prevTab]] parcurg filele.
- [[icon:PanelLeft]] [[ui:toolbar.toggleSidebar]] ([[shortcut:toggleSidebar]]) afișează bara laterală cu paginile, cuprinsul documentului și marcajele dumneavoastră.
- [[icon:PenTool]] [[ui:toolbar.tools]] deschide panoul de instrumente din dreapta: note, desen, semnături, instrumente pentru pagini și conversii.
- [[icon:Settings]] [[ui:settings.title]] ([[shortcut:settings]]) schimbă aspectul și modul de funcționare al programului.
- [[icon:CircleHelp]] [[ui:help.title]] deschide acest ajutor, [[ui:tour.show]] (turul scurt de la prima pornire) și [[ui:report.menu]], care pregătește un raport despre o problemă, pe care îl puteți copia sau salva; programul nu trimite nimic.

## Primii pași

1. Deschideți un PDF cu [[icon:FolderOpen]] [[ui:toolbar.open]] sau cu [[shortcut:open]]. Consultați [[page:open|Deschiderea documentelor]].
2. Deplasați-vă prin pagini cu rotița mouse-ului sau tastați un număr de pagină în caseta din bara de instrumente ([[shortcut:goToPage]] vă duce acolo); în vizualizarea cu o singură pagină, [[shortcut:nextPage]] și [[shortcut:prevPage]] întorc paginile.
3. Adăugați note sau o semnătură din [[icon:PenTool]] [[ui:toolbar.tools]]. Consultați [[page:notes|Note și marcaje în text]].
4. Salvați modificările cu [[icon:Save]] [[ui:settings.shortcuts.commands.save]] sau cu [[shortcut:save]]. Dacă ați deschis fișierul din lista fișierelor recente sau l-ați tras în fereastră, programul întreabă unde să îl salveze prima dată.

> Apăsați [[shortcut:help]] oricând pentru a deschide acest ajutor. Caseta lui de căutare găsește fiecare pagină care menționează un cuvânt.

## Salvare

- [[icon:Save]] [[ui:settings.shortcuts.commands.save]] ([[shortcut:save]]) din bara de instrumente salvează documentul. Butonul este estompat cât timp nu există nimic de salvat.
- [[icon:SavePen]] [[ui:settings.shortcuts.commands.saveAs]] ([[shortcut:saveAs]]) salvează documentul cu alt nume sau în alt folder.
- Într-o fereastră îngustă, [[ui:settings.shortcuts.commands.saveAs]] se află în meniul [[icon:Ellipsis]] [[ui:toolbar.more]]; într-o fereastră foarte îngustă, tot acolo se află și [[ui:toolbar.print]].
- În [[settings:saving|setările de salvare]] alegeți dacă [[shortcut:save]] salvează peste fișier sau întreabă de fiecare dată unde să salveze. Dacă întreabă de fiecare dată, [[ui:settings.shortcuts.commands.save]] nu este niciodată estompat.

# Deschiderea documentelor {#open}

## Deschiderea unui fișier

- Faceți clic pe [[icon:FolderOpen]] [[ui:toolbar.open]] în bara de instrumente sau apăsați [[shortcut:open]] și alegeți unul sau mai multe fișiere PDF.
- Sau glisați fișiere PDF din Explorer în fereastră.
- Când nu este deschis niciun document, ecranul de start afișează [[ui:welcome.open]] și fișierele deschise recent, la [[ui:welcome.recent]]. Faceți clic pe unul pentru a-l redeschide; [[icon:X]] [[ui:welcome.remove]] îl scoate din listă.
- Pentru a deschide fișiere PDF din Explorer cu dublu clic, setați acest program ca program PDF implicit: consultați [[page:faq|Întrebări și răspunsuri]].

## File

Fiecare document se deschide într-o filă proprie. Închideți o filă cu butonul ei [[icon:X]] sau cu [[shortcut:closeTab]]. Dacă documentul are modificări nesalvate, programul vă întreabă mai întâi dacă doriți să le salvați.

Faceți clic dreapta pe o filă sau apăsați Shift+F10 pe ea pentru încă două comenzi: [[ui:convert.showInFolder]] afișează fișierul în Explorer, iar [[ui:tabs.copyPath]] copiază calea completă a fișierului în clipboard. Pentru un fișier dintr-un folder partajat în rețea se oferă doar [[ui:tabs.copyPath]].

## Documente protejate prin parolă

Un document care necesită o parolă pentru deschidere o solicită înainte de a fi afișat. Tastați parola și alegeți [[ui:password.ok]]. Parola este păstrată doar cât timp fila este deschisă.

> Unele documente limitează ce se poate face cu ele: imprimarea, copierea textului, adăugarea de note, completarea formularelor sau modificarea paginilor. Programul respectă aceste limite și vă anunță când ceva nu este permis.

## Fișiere deteriorate

Dacă un fișier este deteriorat, programul încearcă să îl repare pentru a-l deschide și vă anunță acest lucru. Pentru a păstra documentul reparat, salvați-l cu un nume nou cu [[shortcut:saveAs]].

# Vizualizarea paginilor {#view}

## Zoom

- [[icon:ZoomIn]] [[ui:toolbar.zoomIn]] ([[shortcut:zoomIn]]) și [[icon:ZoomOut]] [[ui:toolbar.zoomOut]] ([[shortcut:zoomOut]]) măresc sau micșorează paginile. Puteți face zoom și cu Ctrl și rotița mouse-ului.
- Meniul de zoom dintre ele oferă [[ui:toolbar.fitPage]] ([[shortcut:fitPage]]), [[ui:toolbar.fitWidth]] ([[shortcut:fitWidth]]) și dimensiuni de la 50% la 400%. [[shortcut:zoomReset]] afișează paginile la dimensiunea lor reală.

## Aspectul paginilor

Meniul [[ui:toolbar.viewMode]] stabilește cum sunt așezate paginile:

- [[icon:File]] [[ui:toolbar.viewSingle]]: câte o pagină; [[shortcut:nextPage]] și [[shortcut:prevPage]] întorc paginile.
- [[icon:StretchVertical]] [[ui:toolbar.viewContinuous]]: paginile una sub alta.
- [[icon:BookOpen]] [[ui:toolbar.viewTwoPage]]: două pagini alăturate, ca o carte deschisă.

[[shortcut:firstPage]] și [[shortcut:lastPage]] duc la prima și la ultima pagină. [[shortcut:goToPage]] pune cursorul în caseta cu numărul paginii din bara de instrumente: tastați un număr și apăsați Enter.

## Rotirea vizualizării

[[icon:RotateCw]] [[ui:toolbar.rotate]] ([[shortcut:rotateView]]) rotește paginile cu un sfert de tură pentru citire. Fișierul nu se modifică; pentru a roti paginile în fișier, consultați [[page:pages|Organizarea paginilor]].

## Ecran complet și prezentare

- [[icon:Maximize]] [[ui:toolbar.fullscreen]] ([[shortcut:fullscreen]]) ascunde cadrul ferestrei. [[shortcut:exitFullscreen]] iese din acest mod.
- [[shortcut:presentation]] pornește o prezentare: o pagină umple ecranul, fără bare. Spațiu și [[shortcut:nextPage]] merg înainte, Backspace și [[shortcut:prevPage]] merg înapoi, [[shortcut:exitFullscreen]] o încheie.

## Moduri de citire

Meniul [[ui:toolbar.viewMode]] schimbă și culorile paginilor, pentru o citire mai ușoară. Se schimbă doar paginile de pe ecran: evidențierile căutării, câmpurile formularelor, imprimarea și fișierele salvate rămân neschimbate.

- [[ui:toolbar.readingNormal]]: paginile așa cum sunt.
- [[ui:toolbar.readingNight]]: pagini întunecate cu text deschis, pentru citit pe întuneric.
- [[ui:toolbar.readingSepia]]: culori calde, asemănătoare hârtiei.
- [[ui:toolbar.readingContrast]]: doar două culori puternice. Alegeți-le în [[settings:view|setările de vizualizare]], la [[ui:settings.view.contrastColors]].

## Două documente alăturate

[[icon:Columns2]] [[ui:split.menu]] afișează alt document deschis lângă cel activ. Alegeți-l din meniu sau alegeți [[ui:split.openOther]] pentru a deschide un fișier pentru el.

- Fiecare parte defilează și face zoom separat. Faceți clic pe o parte pentru ca documentul ei să devină cel activ: bara de instrumente, bara laterală, căutarea și instrumentele lucrează cu el.
- [[ui:split.swap]] inversează cele două părți; [[ui:split.close]] afișează din nou un singur document.
- Într-o fereastră îngustă, aceste comenzi se află în meniul [[icon:Ellipsis]] [[ui:toolbar.more]].

# Căutarea {#search}

1. Apăsați [[shortcut:find]] sau faceți clic pe [[icon:Search]] [[ui:toolbar.search]].
2. Tastați ce căutați. Căutarea începe pe măsură ce tastați, iar fiecare potrivire este evidențiată în pagini.
3. Enter sau [[icon:ChevronDown]] [[ui:search.next]] duce la potrivirea următoare, Shift+Enter sau [[icon:ChevronUp]] [[ui:search.prev]] la cea anterioară. Contorul arată la ce potrivire vă aflați.

- [[ui:search.caseSensitive]] găsește doar potrivirile cu aceleași litere mari și mici.
- [[shortcut:exitFullscreen]] sau [[icon:X]] [[ui:search.close]] închide căutarea.

> Un document scanat este alcătuit din imagini ale paginilor: textul lui nu poate fi căutat sau copiat.

# Selectarea și copierea textului {#select-copy}

- Glisați cu mouse-ul peste text pentru a-l selecta, apoi apăsați Ctrl+C pentru a-l copia.
- [[shortcut:selectAll]] selectează tot textul documentului; Ctrl+C copiază apoi textul tuturor paginilor, inclusiv al celor pe care nu le-ați văzut încă.
- Înainte de a glisa peste text, alegeți [[icon:MousePointer2]] [[ui:tools.select]] în panoul de instrumente dacă este utilizat alt instrument.

> Dintr-un document al cărui proprietar nu permite copierea nu se poate copia; programul vă anunță acest lucru.

Pentru a salva tot textul într-un fișier, consultați [[page:convert|Conversia]].

# Note și marcaje în text {#notes}

Faceți clic pe [[icon:PenTool]] [[ui:toolbar.tools]] pentru a deschide panoul de instrumente. Alegeți un instrument; [[icon:MousePointer2]] [[ui:tools.select]] revine la selectare. Cât timp este ales un instrument, o casetă mică de lângă panou oferă culoarea, grosimea sau dimensiunea fontului acestuia.

## Marcarea textului

1. Alegeți [[icon:Highlighter]] [[ui:tools.highlight]], [[icon:Underline]] [[ui:tools.underline]] sau [[icon:Strikethrough]] [[ui:tools.strikeout]].
2. Glisați peste textul de marcat.

## Comentarii și text

- [[icon:StickyNote]] [[ui:tools.note]]: faceți clic pe pagină pentru a adăuga o notă lipicioasă, apoi tastați comentariul ei.
- [[icon:Type]] [[ui:tools.freetext]]: faceți clic pe pagină și tastați un text care apare chiar pe pagină.

> Textul chinezesc, japonez sau coreean fără spații rămâne pe un singur rând într-o casetă text și este tăiat la marginea casetei, și în fișierul salvat, și la imprimare: apăsați Enter acolo unde trebuie să înceapă un rând nou. Textul chinezesc din casetele text și din câmpurile formularelor se salvează cu fontul Microsoft YaHei din Windows; acolo unde Windows nu îl are (unele ediții), fontul nu este inclus în fișier, iar alte programe afișează textul doar dacă au un font chinezesc. Textul japonez și coreean din casetele text și din câmpurile formularelor se salvează fără fontul lui: pe un computer sau un telefon care nu are un font potrivit, poate arăta altfel sau poate lipsi.

## Desenarea

- [[icon:Pen]] [[ui:tools.pen]] desenează liber; [[icon:Eraser]] [[ui:tools.eraser]] elimină ce a desenat stiloul.
- [[icon:Square]] [[ui:tools.rect]], [[icon:Circle]] [[ui:tools.ellipse]], [[icon:Minus]] [[ui:tools.line]] și [[icon:MoveUpRight]] [[ui:tools.arrow]] desenează forme. Țineți apăsat Shift pentru a păstra o formă pătrată sau rotundă ori o linie în pași de 45°.

## Modificarea unei note

Cu [[icon:MousePointer2]] [[ui:tools.select]], faceți clic pe o notă pentru a o selecta. Glisați-o pentru a o muta; tastele săgeată o mută puțin. O bară deasupra ei îi schimbă culoarea, [[icon:MessageSquare]] [[ui:annot.comment]] îi afișează comentariul, iar [[icon:Trash2]] [[ui:annot.delete]] ([[shortcut:deleteSelection]]) o elimină.

- [[icon:Undo2]] [[ui:tools.undo]] ([[shortcut:undo]]) și [[icon:Redo2]] [[ui:tools.redo]] ([[shortcut:redo]]) anulează o modificare sau o refac.
- Salvați cu [[shortcut:save]]. Notele sunt salvate în PDF ca adnotări standard, așa că le afișează și alte programe PDF.
- Numele scris în notele dumneavoastră se setează în [[settings:notes|setările pentru note și semnături]].

# Semnarea {#signature}

1. Deschideți [[icon:PenTool]] [[ui:toolbar.tools]] și alegeți [[icon:Signature]] [[ui:tools.signature]].
2. Alegeți o semnătură salvată sau creați una nouă: desenați-o cu mouse-ul sau cu un stilou ([[ui:signature.draw]]) ori preluați-o cu [[ui:signature.fromImage]] (o fotografie sau o scanare; [[ui:signature.removeWhite]] păstrează doar cerneala).
3. Alegeți [[ui:signature.saveAndUse]].
4. Faceți clic pe pagină acolo unde trebuie să fie semnătura. Glisați-o sau glisați-i colțurile pentru a o muta sau a-i schimba dimensiunea.
5. Salvați documentul cu [[shortcut:save]].

- [[icon:ImagePlus]] [[ui:tools.image]] plasează o imagine (PNG sau JPEG) în același mod.
- Semnăturile salvate rămân doar pe acest computer. Ștergeți-le în dialogul de semnătură sau în [[settings:notes|setările pentru note și semnături]].

> Această semnătură este o imagine a semnăturii dumneavoastră olografe. Nu este o semnătură digitală (cu certificat).

# Completarea formularelor {#forms}

- Faceți clic pe un câmp al formularului și tastați. Casetele de selectare și butoanele de opțiune se bifează cu un clic; listele se deschid cu un clic.
- Tab duce la câmpul următor, Shift+Tab la cel anterior, inclusiv în paginile următoare.
- Salvați formularul completat cu [[shortcut:save]] sau o copie cu [[shortcut:saveAs]].
- Pentru a imprima doar ce ați completat, pe un formular tipărit, alegeți [[ui:printing.partsOf.forms]] la [[ui:printing.parts]] în dialogul de imprimare.

> Programul nu rulează scripturi din fișierele PDF, așa că câmpurile pe care un formular le calculează singur păstrează valoarea din fișier. Consultați [[page:faq|Întrebări și răspunsuri]].

# Marcaje și cuprins {#bookmarks}

## Marcajele dumneavoastră

- Apăsați [[shortcut:addBookmark]] pentru a marca pagina pe care vă aflați.
- Marcajele dumneavoastră sunt listate în bara laterală, la [[ui:sidebar.bookmarks]]. Faceți clic pe unul pentru a merge la pagina lui.
- Faceți dublu clic pe un marcaj sau apăsați F2 pentru a-l redenumi; [[icon:X]] îl elimină.

> Marcajele sunt păstrate de program pe acest computer, nu în fișierul PDF.

## Cuprinsul documentului

Când documentul are un cuprins, bara laterală îl afișează la [[ui:sidebar.outline]]. Faceți clic pe o intrare pentru a merge la ea.

# Exportarea notelor {#export-notes}

1. Deschideți [[icon:PenTool]] [[ui:toolbar.tools]].
2. Faceți clic pe [[icon:FileDown]] [[ui:tools.exportNotes]].
3. Alegeți [[ui:export.asText]] sau [[ui:export.asPdf]], apoi locul unde se salvează.

Lista conține fiecare notă și fiecare comentariu, cu pagina, tipul, autorul și data.

# Organizarea paginilor {#pages}

Deschideți bara laterală ([[shortcut:toggleSidebar]]) și alegeți [[ui:sidebar.pages]]. Miniaturile afișează fiecare pagină.

- Faceți clic pe o pagină pentru a o selecta; Ctrl+clic și Shift+clic selectează mai multe. Săgeată în sus și Săgeată în jos parcurg lista.
- Glisați paginile selectate pentru a le muta sau apăsați Ctrl+Săgeată în sus și Ctrl+Săgeată în jos.
- Butoanele de deasupra miniaturilor acționează asupra paginilor selectate: [[icon:RotateCcw]] [[ui:pages.rotateLeft]], [[icon:RotateCw]] [[ui:pages.rotateRight]], [[icon:Trash2]] [[ui:pages.delete]], [[icon:FilePlus]] [[ui:pages.insertBlank]], [[icon:FileInput]] [[ui:pages.insertFile]] și [[icon:FileOutput]] [[ui:pages.extract.label]].
- Faceți clic dreapta pe o miniatură pentru aceleași comenzi. Delete elimină paginile selectate; Ctrl+A selectează toate paginile.
- Panoul de instrumente are aceleași instrumente pentru pagini, la [[ui:pages.section]].

[[shortcut:undo]] anulează o modificare. Salvați cu [[shortcut:save]] pentru a păstra noua ordine.

> [[ui:pages.extract.label]] salvează paginile alese ca fișier nou și lasă documentul neschimbat.

# Îmbinarea și divizarea {#merge-split}

## Îmbinarea fișierelor

1. Deschideți [[icon:PenTool]] [[ui:toolbar.tools]] și faceți clic pe [[icon:Combine]] [[ui:pages.merge.label]].
2. [[ui:pages.merge.add]] adaugă fișiere PDF în listă; [[ui:pages.merge.up]], [[ui:pages.merge.down]] și [[ui:pages.merge.remove]] o ordonează.
3. Alegeți [[ui:pages.merge.run]] și locul unde se salvează fișierul nou.

Când nu este deschis niciun document, [[icon:Combine]] [[ui:pages.merge.label]] se află și pe ecranul de start. Lista pornește atunci goală, iar după ce fișierul nou este salvat, mesajul oferă deschiderea lui.

## Divizarea unui document

1. Faceți clic pe [[icon:Split]] [[ui:pages.split.label]] în panoul de instrumente.
2. Alegeți [[ui:pages.split.byRanges]], [[ui:pages.split.every]] sau [[ui:pages.split.chunks]].
3. Alegeți [[ui:pages.split.run]] și folderul pentru fișierele noi.

> Ambele creează fișiere noi; documentul deschis nu se modifică.

# Comprimare, parolă, inscripționare {#tools}

Acestea se află în panoul de instrumente ([[icon:PenTool]] [[ui:toolbar.tools]]), la [[ui:pages.section]].

## Comprimarea

[[icon:Shrink]] [[ui:pages.compress.label]] salvează o copie mai mică a documentului. Alegeți un nivel: scăzut păstrează imaginile neschimbate, ridicat creează cel mai mic fișier.

## Parola

[[icon:KeyRound]] [[ui:pages.protect.label]] salvează o copie cu parolă sau fără parolă.

- [[ui:pages.protect.userPassword]] este solicitată înainte de deschiderea documentului.
- [[ui:pages.protect.ownerPassword]] protejează ce este permis la [[ui:pages.protect.allow]]: imprimarea, copierea textului, adăugarea de note, completarea formularelor și modificarea paginilor.

## Inscripționare, numere de pagină, antet și subsol

- [[icon:Droplet]] [[ui:pages.overlay.watermark]] scrie un text de-a curmezișul paginilor.
- [[icon:Hash]] [[ui:pages.overlay.pageNumbers]] numerotează paginile.
- [[icon:PanelTop]] [[ui:pages.overlay.headerFooter]] scrie un text în partea de sus sau de jos a paginilor.

Alegeți textul, dimensiunea și locul lui, precum și paginile (gol înseamnă toate), apoi [[ui:pages.overlay.apply]]. Acestea modifică documentul deschis: [[shortcut:undo]] le anulează, [[shortcut:save]] le păstrează.

# Conversia {#convert}

În panoul de instrumente ([[icon:PenTool]] [[ui:toolbar.tools]]), la [[ui:convert.section]]:

- [[icon:FileImage]] [[ui:convert.image.label]]: paginile ca imagini PNG sau JPG.
- [[icon:FileText]] [[ui:convert.text.label]]: textul documentului ca fișier text.
- [[icon:FileType]] [[ui:convert.word.label]]: un fișier Word (.docx) de editat.
- [[icon:Images]] [[ui:convert.images.label]]: un PDF alcătuit din imagini, câte una pe pagină.
- [[icon:FileInput]] [[ui:convert.wordToPdf.label]]: un PDF dintr-un fișier Word. Pentru aceasta este nevoie de Microsoft Word sau LibreOffice pe computer.

Ultimele două se află și pe ecranul de start, când nu este deschis niciun document. Fiecare conversie salvează un fișier nou; documentul deschis nu se modifică.

# Imprimarea {#print}

1. Apăsați [[shortcut:print]] sau faceți clic pe [[icon:Printer]] [[ui:toolbar.print]]. Într-o fereastră foarte îngustă, [[ui:toolbar.print]] se află în meniul [[icon:Ellipsis]] [[ui:toolbar.more]].
2. Alegeți [[ui:printing.printer]], [[ui:printing.copies]] și [[ui:printing.range]].
3. Verificați [[ui:printing.preview]], apoi alegeți [[ui:printing.print]].

## Opțiuni

- [[ui:printing.parity]], [[ui:printing.paper]], [[ui:printing.orientation]].
- [[ui:printing.scale]]: [[ui:printing.scales.fit]], [[ui:printing.scales.actual]] sau un procent.
- [[ui:printing.layout]] și [[ui:printing.booklet]], pentru a imprima mai multe pagini pe o foaie sau a plia o broșură.
- [[ui:printing.duplex]] și [[ui:printing.color]], dacă imprimanta poate.
- [[ui:printing.parts]]: documentul cu notele, doar documentul sau doar câmpurile formularului.

[[ui:printing.systemDialog]] imprimă în schimb prin dialogul obișnuit Windows; [[ui:printing.preferences]] deschide setările proprii ale imprimantei. Valorile implicite ale dialogului se setează în [[settings:print|setările de imprimare]].

> Cu [[ui:printing.systemDialog]] puteți alege și o imprimantă care scrie un fișier, cum ar fi Microsoft Print to PDF. O astfel de imprimantă cere ea însăși numele fișierului: nu alegeți niciodată documentul deschis, altfel este înlocuit cu o imagine imprimată a lui, în care textul, notele și câmpurile formularului nu mai pot fi selectate sau modificate.

# Citirea cu voce tare {#read-aloud}

Programul poate citi documentul cu voce tare cu vocile Windows, fără internet.

1. Mergeți la pagina de la care începe citirea sau selectați textul de citit.
2. Faceți clic pe [[icon:Volume2]] [[ui:speech.readAloud]] în bara de instrumente sau apăsați [[shortcut:readAloud]].
3. Propoziția citită este evidențiată, iar vizualizarea o urmărește din pagină în pagină.

- Bara din partea de jos întrerupe și reia citirea ([[shortcut:readAloudPause]]), o oprește ([[shortcut:readAloudStop]]) și schimbă viteza.
- Vocea este aleasă după limba documentului. Pentru a alege alta, deschideți [[settings:view|setările de vizualizare]].
- Dacă Windows nu are nicio voce, programul vă anunță, iar butonul lui deschide pagina din Windows în care se adaugă voci. Dacă nicio voce nu vorbește limba documentului, îl citește altă voce; pentru a adăuga una, consultați [[page:faq|Întrebări și răspunsuri]].

> Un document al cărui proprietar nu permite nici copierea, nici accesibilitatea nu poate fi citit cu voce tare.

# Recuperarea modificărilor {#recovery}

În timp ce lucrați, programul păstrează deoparte modificările nesalvate. Dacă se închide neașteptat, la următoarea pornire afișează fereastra [[ui:recovery.title]]:

- [[ui:recovery.restore]] redeschide documentul cu modificările dumneavoastră. Salvați-l pentru a le păstra.
- [[ui:recovery.discard]] elimină definitiv modificările; [[ui:recovery.discardAll]] le elimină pe toate.
- [[ui:recovery.later]] întreabă din nou la următoarea pornire.

Acest lucru se setează în [[settings:saving|setările de salvare]], la [[ui:settings.saving.autoRecovery]].

> Modificările pot fi restaurate doar în același fișier, nemodificat. Documentele protejate prin parolă nu sunt niciodată înregistrate, deci modificările lor nu pot fi recuperate: salvați-le des.

## Când nu se înregistrează nimic

În aceste cazuri modificările nu sunt înregistrate și nu pot fi restaurate după o defecțiune, așa că salvați des:

- cât timp [[ui:settings.saving.autoRecovery]] este dezactivat;
- pentru documentele protejate prin parolă;
- când alt program a modificat fișierul după ce a fost deschis aici;
- când recuperarea a fost activată în timp ce documentul avea deja modificări nesalvate: înregistrarea începe la următoarea salvare;
- când înregistrarea unui document devine foarte mare (după inserarea multor pagini din fișiere mari, de exemplu) sau se păstrează deja modificările a 100 de documente: înregistrarea se oprește până când documentul este salvat.

# Setări {#settings}

Deschideți setările cu [[icon:Settings]] [[ui:settings.title]] sau cu [[shortcut:settings]]. O modificare se aplică imediat. Fiecare filă are propriul buton [[ui:settings.reset]].

- [[settings:general|General]]: limba, tema, redeschiderea ultimelor documente și programul PDF implicit.
- [[settings:view|Vizualizare]]: zoomul și aspectul implicite, bara laterală, defilarea și modul de citire.
- [[settings:saving|Salvare]]: dacă [[shortcut:save]] salvează peste fișier sau întreabă unde, și recuperarea modificărilor.
- [[settings:notes|Note și semnături]]: numele de autor, culorile notelor noi și semnăturile salvate.
- [[settings:print|Imprimare]]: opțiunile cu care pornește dialogul de imprimare.
- [[settings:shortcuts|Comenzi rapide de la tastatură]] și [[settings:about|Despre]]. Despre afișează versiunea și licențele, și linkul [[ui:about.sourceCode]], care se deschide în browserul web.

# Întrebări și răspunsuri {#faq}

## Notele mele vor apărea în Adobe Reader?

Da. Notele, marcajele în text, desenele și semnăturile sunt salvate în PDF ca adnotări standard, pe care Adobe Reader și alte programe PDF le afișează. Salvați mai întâi documentul cu [[shortcut:save]].

## De ce fișierul Word arată puțin diferit?

Un PDF înregistrează unde se află fiecare literă pe pagină; un fișier Word înregistrează paragrafe în care textul curge. Conversia reconstruiește paragrafele, așa că paginile cu mai multe coloane, tabele sau imagini flotante pot să nu fie păstrate exact.

## Cum setez acest program ca program PDF implicit?

Deschideți [[settings:general|setările generale]] și alegeți [[ui:settings.general.defaultAppButton]] la [[ui:settings.general.defaultApp]]. Windows deschide apoi pagina în care alegeți ce program deschide fișierele PDF.

## Cum dezinstalez programul?

Deschideți [[settings:general|setările generale]] și alegeți [[ui:uninstall.button]] în partea de jos. Programul întreabă despre modificările nesalvate și se închide, apoi se deschide programul de dezinstalare; nu se elimină nimic până când nu confirmați acolo. Dacă ați instalat programul din Microsoft Store, butonul este [[ui:uninstall.openApps]]: se deschide lista de aplicații instalate din Windows, unde căutați programul și alegeți Dezinstalare.

Documentele dvs. nu se șterg niciodată. Programul de dezinstalare șterge setările și semnăturile salvate numai dacă cereți acest lucru. La versiunea din Store, Windows le șterge împreună cu programul.

## De ce nu calculează formularul meu?

Unele formulare adună câmpuri cu scripturi din interiorul PDF-ului. Din motive de siguranță, programul nu rulează scripturi din fișierele PDF, așa că astfel de câmpuri păstrează valoarea din fișier. Completați-le dumneavoastră sau utilizați un program care rulează scripturile formularelor.

## Cum adaug o voce pentru altă limbă?

1. Deschideți Setări Windows, apoi Oră și limbă, apoi Vorbire.
2. La voci, alegeți Adăugare voci, apoi limba dorită.
3. După ce s-a instalat, alegeți-o în [[settings:view|setările de vizualizare]]. Reporniți programul dacă nu apare încă în listă.

## Am nevoie de internet, fișierele mele sunt trimise undeva?

Nu. Programul funcționează fără internet și nu trimite nimic: nici documente, nici date de utilizare. Doar linkurile pe care faceți clic dumneavoastră, cum ar fi pagina de descărcare LibreOffice, se deschid în browserul web.

## Cum pot evalua programul?

Deschideți [[settings:about|Despre]] în setări și alegeți [[ui:about.rate]]. Microsoft Store se deschide la pagina programului, unde puteți acorda stele și scrie o recenzie. Programul nu vă cere niciodată o evaluare din proprie inițiativă.

# Comenzi rapide de la tastatură {#shortcuts}

Fiecare comandă care are o tastă, grup cu grup. Aceeași listă se află în [[settings:shortcuts|setările pentru comenzile rapide de la tastatură]].
