# Aan de slag {#start}

Dit programma opent, leest, markeert, vult in, ondertekent en drukt PDF-bestanden af. Het werkt volledig op deze computer: het heeft geen internetverbinding nodig en verzendt nergens iets naartoe.

## Het venster

- De werkbalk bovenaan bevat de meest gebruikte opdrachten. Wijs een knop aan om de naam en de sneltoets ervan te zien.
- Elk geopend document heeft een tabblad boven de werkbalk. Klik op een tabblad om het document naar voren te halen; met [[shortcut:nextTab]] en [[shortcut:prevTab]] ga je door de tabbladen.
- [[icon:PanelLeft]] [[ui:toolbar.toggleSidebar]] ([[shortcut:toggleSidebar]]) toont de zijbalk met de pagina's, de inhoud van het document en je bladwijzers.
- [[icon:PenTool]] [[ui:toolbar.tools]] opent het deelvenster met hulpmiddelen aan de rechterkant: notities, tekenen, handtekeningen, paginahulpmiddelen en conversies.
- [[icon:Settings]] [[ui:settings.title]] ([[shortcut:settings]]) wijzigt hoe het programma eruitziet en werkt.

## Eerste stappen

1. Open een PDF met [[icon:FolderOpen]] [[ui:toolbar.open]] of [[shortcut:open]]. Zie [[page:open|Documenten openen]].
2. Ga door de pagina's met het scrollwiel, [[shortcut:nextPage]] en [[shortcut:prevPage]], of typ een paginanummer in het vak in de werkbalk.
3. Voeg notities of een handtekening toe via [[icon:PenTool]] [[ui:toolbar.tools]]. Zie [[page:notes|Notities en markeringen]].
4. Sla je wijzigingen op met [[shortcut:save]].

> Druk op elk moment op [[shortcut:help]] om deze help te openen. Het zoekvak vindt elke pagina waarop een woord voorkomt.

# Documenten openen {#open}

## Een bestand openen

- Klik in de werkbalk op [[icon:FolderOpen]] [[ui:toolbar.open]] of druk op [[shortcut:open]] en kies een of meer PDF-bestanden.
- Of sleep PDF-bestanden vanuit Verkenner naar het venster.
- Als er geen document is geopend, toont het startscherm [[ui:welcome.open]] en onder [[ui:welcome.recent]] de bestanden die je onlangs hebt geopend. Klik op een bestand om het opnieuw te openen; met [[icon:X]] [[ui:welcome.remove]] haal je het van de lijst.
- Als je PDF-bestanden met een dubbelklik vanuit Verkenner wilt openen, maak je dit programma het standaard-PDF-programma: zie [[page:faq|Vragen en antwoorden]].

## Tabbladen

Elk document wordt geopend in een eigen tabblad. Sluit een tabblad met de [[icon:X]] ervan of met [[shortcut:closeTab]]. Als het document wijzigingen heeft die niet zijn opgeslagen, vraagt het programma eerst of je ze wilt opslaan.

## Documenten met een wachtwoord

Een document waarvoor een wachtwoord nodig is om het te openen, vraagt erom voordat het wordt weergegeven. Typ het wachtwoord en kies [[ui:password.ok]]. Het wachtwoord wordt alleen bewaard zolang het tabblad geopend is.

> Sommige documenten beperken wat je ermee mag doen: afdrukken, tekst kopiëren, notities toevoegen, formulieren invullen of pagina's wijzigen. Het programma volgt deze beperkingen en meldt het als iets niet is toegestaan.

## Beschadigde bestanden

Als een bestand beschadigd is, probeert het programma het te herstellen om het te openen, en meldt het dat. Sla het herstelde document onder een nieuwe naam op met [[shortcut:saveAs]] om het te bewaren.

# Pagina's bekijken {#view}

## Zoomen

- [[icon:ZoomIn]] [[ui:toolbar.zoomIn]] ([[shortcut:zoomIn]]) en [[icon:ZoomOut]] [[ui:toolbar.zoomOut]] ([[shortcut:zoomOut]]) maken de pagina's groter of kleiner. Ook met Ctrl en het scrollwiel kun je zoomen.
- Het zoommenu daartussen biedt [[ui:toolbar.fitPage]] ([[shortcut:fitPage]]), [[ui:toolbar.fitWidth]] ([[shortcut:fitWidth]]) en formaten van 50% tot 400%. [[shortcut:zoomReset]] toont de pagina's op hun werkelijke grootte.

## Paginaweergave

Met het menu [[ui:toolbar.viewMode]] kies je hoe de pagina's worden weergegeven:

- [[icon:File]] [[ui:toolbar.viewSingle]]: één pagina tegelijk; met [[shortcut:nextPage]] en [[shortcut:prevPage]] blader je.
- [[icon:StretchVertical]] [[ui:toolbar.viewContinuous]]: de pagina's onder elkaar.
- [[icon:BookOpen]] [[ui:toolbar.viewTwoPage]]: twee pagina's naast elkaar, zoals een open boek.

Met [[shortcut:firstPage]] en [[shortcut:lastPage]] ga je naar de eerste en de laatste pagina.

## De weergave draaien

[[icon:RotateCw]] [[ui:toolbar.rotate]] ([[shortcut:rotateView]]) draait de pagina's een kwartslag om ze te lezen. Het bestand verandert niet; als je pagina's in het bestand wilt draaien, zie [[page:pages|Pagina's ordenen]].

## Volledig scherm en presentatie

- [[icon:Maximize]] [[ui:toolbar.fullscreen]] ([[shortcut:fullscreen]]) verbergt het kader van het venster. Met [[shortcut:exitFullscreen]] verlaat je het.
- [[shortcut:presentation]] start een presentatie: één pagina vult het scherm, zonder balken. Met de spatiebalk en [[shortcut:nextPage]] ga je verder, met Backspace en [[shortcut:prevPage]] terug, en met [[shortcut:exitFullscreen]] beëindig je de presentatie.

## Leesmodi

Met het menu [[ui:toolbar.viewMode]] wijzig je ook de kleuren van de pagina's, zodat ze makkelijker te lezen zijn. Alleen de pagina's op het scherm veranderen: zoekmarkeringen, formuliervelden, afdrukken en opgeslagen bestanden blijven zoals ze zijn.

- [[ui:toolbar.readingNormal]]: de pagina's zoals ze zijn.
- [[ui:toolbar.readingNight]]: donkere pagina's met lichte tekst, om in het donker te lezen.
- [[ui:toolbar.readingSepia]]: warme kleuren, zoals papier.
- [[ui:toolbar.readingContrast]]: alleen twee sterke kleuren. Kies ze in [[settings:view|de instellingen voor Weergave]] onder [[ui:settings.view.contrastColors]].

## Twee documenten naast elkaar

[[icon:Columns2]] [[ui:split.menu]] toont een ander geopend document naast het actieve document. Kies het in het menu, of kies [[ui:split.openOther]] om er een bestand voor te openen.

- Elke kant schuift en zoomt afzonderlijk. Klik op een kant om dat document actief te maken: de werkbalk, de zijbalk, het zoeken en de hulpmiddelen werken dan daarmee.
- [[ui:split.swap]] verwisselt de twee kanten; [[ui:split.close]] toont weer één document.
- In een smal venster staan deze opdrachten in het menu [[icon:Ellipsis]] [[ui:toolbar.more]].

# Zoeken {#search}

1. Druk op [[shortcut:find]] of klik op [[icon:Search]] [[ui:toolbar.search]].
2. Typ wat je zoekt. Het zoeken begint terwijl je typt, en elke overeenkomst wordt op de pagina's gemarkeerd.
3. Met Enter of [[icon:ChevronDown]] [[ui:search.next]] ga je naar de volgende overeenkomst, met Shift+Enter of [[icon:ChevronUp]] [[ui:search.prev]] naar de vorige. De teller toont bij welke overeenkomst je bent.

- [[ui:search.caseSensitive]] vindt alleen de overeenkomsten met dezelfde hoofdletters en kleine letters.
- [[shortcut:exitFullscreen]] of [[icon:X]] [[ui:search.close]] sluit het zoeken.

> Een gescand document bestaat uit afbeeldingen van pagina's: de tekst ervan kan niet worden doorzocht of gekopieerd.

# Tekst selecteren en kopiëren {#select-copy}

- Sleep met de muis over de tekst om die te selecteren en druk dan op Ctrl+C om hem te kopiëren.
- [[shortcut:selectAll]] selecteert alle tekst van het document; Ctrl+C kopieert dan de tekst van elke pagina, ook van pagina's die je nog niet hebt bekeken.
- Kies voordat je over tekst sleept [[icon:MousePointer2]] [[ui:tools.select]] in het deelvenster met hulpmiddelen als er een ander hulpmiddel actief is.

> Uit een document waarvan de eigenaar kopiëren niet toestaat, kan niets worden gekopieerd; het programma meldt dat.

Als je alle tekst in een bestand wilt opslaan, zie [[page:convert|Converteren]].

# Notities en markeringen {#notes}

Klik op [[icon:PenTool]] [[ui:toolbar.tools]] om het deelvenster met hulpmiddelen te openen. Kies een hulpmiddel; met [[icon:MousePointer2]] [[ui:tools.select]] ga je terug naar selecteren. Zolang een hulpmiddel is gekozen, biedt een klein vak naast het deelvenster de kleur, lijndikte of tekengrootte ervan.

## Tekst markeren

1. Kies [[icon:Highlighter]] [[ui:tools.highlight]], [[icon:Underline]] [[ui:tools.underline]] of [[icon:Strikethrough]] [[ui:tools.strikeout]].
2. Sleep over de tekst die je wilt markeren.

## Opmerkingen en tekst

- [[icon:StickyNote]] [[ui:tools.note]]: klik op de pagina om een plaknotitie toe te voegen en typ dan de opmerking.
- [[icon:Type]] [[ui:tools.freetext]]: klik op de pagina en typ tekst die op de pagina zelf wordt weergegeven.

## Tekenen

- [[icon:Pen]] [[ui:tools.pen]] tekent uit de vrije hand; [[icon:Eraser]] [[ui:tools.eraser]] verwijdert wat de pen heeft getekend.
- [[icon:Square]] [[ui:tools.rect]], [[icon:Circle]] [[ui:tools.ellipse]], [[icon:Minus]] [[ui:tools.line]] en [[icon:MoveUpRight]] [[ui:tools.arrow]] tekenen vormen. Houd Shift ingedrukt om een vorm vierkant of rond te houden, of een lijn in stappen van 45°.

## Een notitie wijzigen

Klik met [[icon:MousePointer2]] [[ui:tools.select]] op een notitie om die te selecteren. Sleep de notitie om hem te verplaatsen; met de pijltoetsen verplaats je hem een klein stukje. Met een balk erboven wijzig je de kleur, [[icon:MessageSquare]] [[ui:annot.comment]] toont de opmerking en [[icon:Trash2]] [[ui:annot.delete]] ([[shortcut:deleteSelection]]) verwijdert de notitie.

- [[icon:Undo2]] [[ui:tools.undo]] ([[shortcut:undo]]) en [[icon:Redo2]] [[ui:tools.redo]] ([[shortcut:redo]]) maken een wijziging ongedaan of voeren die opnieuw uit.
- Sla op met [[shortcut:save]]. Notities worden in de PDF opgeslagen als standaardaantekeningen, dus andere PDF-programma's tonen ze ook.
- De naam die in je notities wordt geschreven, stel je in via [[settings:notes|de instellingen voor Notities en handtekeningen]].

# Ondertekenen {#signature}

1. Open [[icon:PenTool]] [[ui:toolbar.tools]] en kies [[icon:Signature]] [[ui:tools.signature]].
2. Kies een opgeslagen handtekening of maak een nieuwe: met [[ui:signature.draw]] teken je hem met de muis of een pen, met [[ui:signature.fromImage]] neem je hem uit een foto of scan ([[ui:signature.removeWhite]] houdt alleen de inkt over).
3. Kies [[ui:signature.saveAndUse]].
4. Klik op de pagina waar de handtekening moet komen. Sleep de handtekening of de hoeken ervan om hem te verplaatsen of de grootte te wijzigen.
5. Sla het document op met [[shortcut:save]].

- [[icon:ImagePlus]] [[ui:tools.image]] plaatst op dezelfde manier een afbeelding (PNG of JPEG).
- Opgeslagen handtekeningen blijven alleen op deze computer. Verwijder ze in het dialoogvenster voor handtekeningen of in [[settings:notes|de instellingen voor Notities en handtekeningen]].

> Deze handtekening is een afbeelding van je handgeschreven handtekening. Het is geen digitale handtekening (met certificaat).

# Formulieren invullen {#forms}

- Klik op een veld van het formulier en typ. Selectievakjes en keuzerondjes klik je aan; lijsten gaan open met een klik.
- Met Tab ga je naar het volgende veld en met Shift+Tab naar het vorige, ook op de volgende pagina's.
- Sla het ingevulde formulier op met [[shortcut:save]], of een kopie met [[shortcut:saveAs]].
- Als je op een afgedrukt formulier alleen wilt afdrukken wat je hebt ingevuld, kies je in het afdrukvenster onder [[ui:printing.parts]] de optie [[ui:printing.partsOf.forms]].

> Het programma voert geen scripts in PDF-bestanden uit, dus velden die een formulier zelf berekent, houden de waarde die in het bestand staat. Zie [[page:faq|Vragen en antwoorden]].

# Bladwijzers en inhoud {#bookmarks}

## Je bladwijzers

- Druk op [[shortcut:addBookmark]] om een bladwijzer te maken voor de pagina waarop je bent.
- Je bladwijzers staan in de zijbalk onder [[ui:sidebar.bookmarks]]. Klik op een bladwijzer om naar de pagina ervan te gaan.
- Dubbelklik op een bladwijzer of druk op F2 om hem een andere naam te geven; met [[icon:X]] verwijder je hem.

> Bladwijzers worden door het programma op deze computer bewaard, niet in het PDF-bestand.

## De inhoud van het document

Als het document een inhoudsopgave heeft, toont de zijbalk die onder [[ui:sidebar.outline]]. Klik op een item om ernaartoe te gaan.

# Notities exporteren {#export-notes}

1. Open [[icon:PenTool]] [[ui:toolbar.tools]].
2. Klik op [[icon:FileDown]] [[ui:tools.exportNotes]].
3. Kies [[ui:export.asText]] of [[ui:export.asPdf]] en daarna waar je het bestand wilt opslaan.

De lijst bevat elke notitie en opmerking met de pagina, het soort, de auteur en de datum.

# Pagina's ordenen {#pages}

Open de zijbalk ([[shortcut:toggleSidebar]]) en kies [[ui:sidebar.pages]]. De miniaturen tonen elke pagina.

- Klik op een pagina om die te selecteren; met Ctrl+klik en Shift+klik selecteer je er meer. Met Pijl-omhoog en Pijl-omlaag ga je door de lijst.
- Sleep geselecteerde pagina's om ze te verplaatsen, of druk op Ctrl+Pijl-omhoog en Ctrl+Pijl-omlaag.
- De knoppen boven de miniaturen werken op de geselecteerde pagina's: [[icon:RotateCcw]] [[ui:pages.rotateLeft]], [[icon:RotateCw]] [[ui:pages.rotateRight]], [[icon:Trash2]] [[ui:pages.delete]], [[icon:FilePlus]] [[ui:pages.insertBlank]], [[icon:FileInput]] [[ui:pages.insertFile]] en [[icon:FileOutput]] [[ui:pages.extract.label]].
- Klik met de rechtermuisknop op een miniatuur voor dezelfde opdrachten. Delete verwijdert de geselecteerde pagina's; Ctrl+A selecteert elke pagina.
- Het deelvenster met hulpmiddelen heeft dezelfde paginahulpmiddelen onder [[ui:pages.section]].

[[shortcut:undo]] maakt een wijziging ongedaan. Sla op met [[shortcut:save]] om de nieuwe volgorde te bewaren.

> [[ui:pages.extract.label]] slaat de gekozen pagina's op als nieuw bestand en laat het document zoals het is.

# Samenvoegen en splitsen {#merge-split}

## Bestanden samenvoegen

1. Open [[icon:PenTool]] [[ui:toolbar.tools]] en klik op [[icon:Combine]] [[ui:pages.merge.label]].
2. Met [[ui:pages.merge.add]] voeg je PDF-bestanden aan de lijst toe; met [[ui:pages.merge.up]], [[ui:pages.merge.down]] en [[ui:pages.merge.remove]] orden je de lijst.
3. Kies [[ui:pages.merge.run]] en waar je het nieuwe bestand wilt opslaan.

## Een document splitsen

1. Klik in het deelvenster met hulpmiddelen op [[icon:Split]] [[ui:pages.split.label]].
2. Kies [[ui:pages.split.byRanges]], [[ui:pages.split.every]] of [[ui:pages.split.chunks]].
3. Kies [[ui:pages.split.run]] en de map voor de nieuwe bestanden.

> Beide maken nieuwe bestanden; het geopende document verandert niet.

# Comprimeren, wachtwoord, watermerk {#tools}

Deze staan in het deelvenster met hulpmiddelen ([[icon:PenTool]] [[ui:toolbar.tools]]), onder [[ui:pages.section]].

## Comprimeren

[[icon:Shrink]] [[ui:pages.compress.label]] slaat een kleinere kopie van het document op. Kies een niveau: laag laat afbeeldingen zoals ze zijn, hoog maakt het kleinste bestand.

## Wachtwoord

[[icon:KeyRound]] [[ui:pages.protect.label]] slaat een kopie op met een wachtwoord, of zonder.

- Om het [[ui:pages.protect.userPassword]] wordt gevraagd voordat het document wordt geopend.
- Het [[ui:pages.protect.ownerPassword]] beschermt wat is toegestaan onder [[ui:pages.protect.allow]]: afdrukken, tekst kopiëren, notities toevoegen, formulieren invullen en pagina's wijzigen.

## Watermerk, paginanummers, kop- en voettekst

- [[icon:Droplet]] [[ui:pages.overlay.watermark]] schrijft een tekst over de pagina's.
- [[icon:Hash]] [[ui:pages.overlay.pageNumbers]] nummert de pagina's.
- [[icon:PanelTop]] [[ui:pages.overlay.headerFooter]] schrijft een tekst boven- of onderaan de pagina's.

Kies de tekst, de grootte en de plaats ervan, en welke pagina's (leeg betekent alle), en daarna [[ui:pages.overlay.apply]]. Deze wijzigen het geopende document: [[shortcut:undo]] maakt ze ongedaan, [[shortcut:save]] bewaart ze.

# Converteren {#convert}

In het deelvenster met hulpmiddelen ([[icon:PenTool]] [[ui:toolbar.tools]]), onder [[ui:convert.section]]:

- [[icon:FileImage]] [[ui:convert.image.label]]: pagina's als PNG- of JPG-afbeeldingen.
- [[icon:FileText]] [[ui:convert.text.label]]: de tekst van het document als tekstbestand.
- [[icon:FileType]] [[ui:convert.word.label]]: een Word-bestand (.docx) om te bewerken.
- [[icon:Images]] [[ui:convert.images.label]]: een PDF van afbeeldingen, één per pagina.
- [[icon:FileInput]] [[ui:convert.wordToPdf.label]]: een PDF van een Word-bestand. Hiervoor is Microsoft Word of LibreOffice op de computer nodig.

De laatste twee staan ook op het startscherm als er geen document is geopend. Elke conversie slaat een nieuw bestand op; het geopende document verandert niet.

# Afdrukken {#print}

1. Druk op [[shortcut:print]] of klik op [[icon:Printer]] [[ui:toolbar.print]].
2. Kies de [[ui:printing.printer]], het [[ui:printing.copies]] en het [[ui:printing.range]].
3. Controleer het [[ui:printing.preview]] en kies dan [[ui:printing.print]].

## Keuzes

- [[ui:printing.parity]], [[ui:printing.paper]], [[ui:printing.orientation]].
- [[ui:printing.scale]]: [[ui:printing.scales.fit]], [[ui:printing.scales.actual]] of een percentage.
- [[ui:printing.layout]] en [[ui:printing.booklet]], om meer pagina's op één vel af te drukken of een boekje te vouwen.
- [[ui:printing.duplex]] en [[ui:printing.color]], als de printer dat kan.
- [[ui:printing.parts]]: het document met de notities, alleen het document of alleen de formuliervelden.

[[ui:printing.systemDialog]] drukt in plaats daarvan af via het gewone dialoogvenster van Windows; [[ui:printing.preferences]] opent de eigen instellingen van de printer. De standaardwaarden van het venster stel je in via [[settings:print|de instellingen voor Afdrukken]].

# Voorlezen {#read-aloud}

Het programma kan het document voorlezen met de stemmen van Windows, zonder internet.

1. Ga naar de pagina waar je wilt beginnen, of selecteer de tekst die moet worden voorgelezen.
2. Klik in de werkbalk op [[icon:Volume2]] [[ui:speech.readAloud]] of druk op [[shortcut:readAloud]].
3. De zin die wordt voorgelezen, is gemarkeerd en de weergave volgt die van pagina tot pagina.

- Met de balk onderaan pauzeer en hervat je ([[shortcut:readAloudPause]]), stop je ([[shortcut:readAloudStop]]) en wijzig je de snelheid.
- De stem wordt gekozen op basis van de taal van het document. Open [[settings:view|de instellingen voor Weergave]] om een andere stem te kiezen.
- Als Windows helemaal geen stem heeft, meldt het programma dat en opent de knop ervan de pagina van Windows waar je stemmen toevoegt. Als geen stem de taal van het document spreekt, leest een andere stem het voor; zie [[page:faq|Vragen en antwoorden]] om er een toe te voegen.

> Een document waarvan de eigenaar kopiëren noch toegankelijkheid toestaat, kan niet worden voorgelezen.

# Wijzigingen herstellen {#recovery}

Terwijl je werkt, bewaart het programma je niet-opgeslagen wijzigingen apart. Als het onverwacht wordt afgesloten, toont het de volgende keer dat het start [[ui:recovery.title]]:

- [[ui:recovery.restore]] opent het document opnieuw met je wijzigingen. Sla het op om ze te bewaren.
- [[ui:recovery.discard]] verwerpt de wijzigingen; [[ui:recovery.discardAll]] verwerpt ze allemaal.
- [[ui:recovery.later]] vraagt het bij de volgende start opnieuw.

Dit stel je in via [[settings:saving|de instellingen voor Opslaan]] onder [[ui:settings.saving.autoRecovery]].

> Wijzigingen kunnen alleen worden hersteld op hetzelfde, ongewijzigde bestand.

# Instellingen {#settings}

Open de instellingen met [[icon:Settings]] [[ui:settings.title]] of [[shortcut:settings]]. Een wijziging wordt meteen toegepast. Elk tabblad heeft een eigen knop [[ui:settings.reset]].

- [[settings:general|Algemeen]]: taal, thema, de vorige documenten opnieuw openen en het standaard-PDF-programma.
- [[settings:view|Weergave]]: de standaardzoom en -weergave, de zijbalk, het schuiven en de leesmodus.
- [[settings:saving|Opslaan]]: of [[shortcut:save]] het bestand overschrijft of vraagt waar je wilt opslaan, en het herstellen van wijzigingen.
- [[settings:notes|Notities en handtekeningen]]: je auteursnaam, de kleuren van nieuwe notities en opgeslagen handtekeningen.
- [[settings:print|Afdrukken]]: de keuzes waarmee het afdrukvenster begint.
- [[settings:shortcuts|Sneltoetsen]] en [[settings:about|Info]].

# Vragen en antwoorden {#faq}

## Worden mijn notities weergegeven in Adobe Reader?

Ja. Notities, markeringen, tekeningen en handtekeningen worden in de PDF opgeslagen als standaardaantekeningen, die Adobe Reader en andere PDF-programma's tonen. Sla het document eerst op met [[shortcut:save]].

## Waarom ziet het Word-bestand er iets anders uit?

Een PDF legt vast waar elke letter op de pagina staat; een Word-bestand legt doorlopende alinea's vast. De conversie bouwt de alinea's opnieuw op, dus pagina's met meerdere kolommen, tabellen of zwevende afbeeldingen blijven mogelijk niet precies behouden.

## Hoe maak ik dit het standaard-PDF-programma?

Open [[settings:general|de instellingen voor Algemeen]] en kies onder [[ui:settings.general.defaultApp]] de knop [[ui:settings.general.defaultAppButton]]. Windows opent dan de pagina waar je kiest welk programma PDF-bestanden opent.

## Waarom rekent mijn formulier niet?

Sommige formulieren tellen velden op met scripts in de PDF. Het programma voert om veiligheidsredenen geen scripts in PDF-bestanden uit, dus zulke velden houden de waarde die in het bestand staat. Vul ze zelf in, of gebruik een programma dat formulierscripts uitvoert.

## Hoe voeg ik een Turkse stem toe?

1. Open Windows-instellingen, dan Tijd en taal, dan Spraak.
2. Kies onder de stemmen Stemmen toevoegen en dan Turks.
3. Kies de stem na de installatie in [[settings:view|de instellingen voor Weergave]]. Start het programma opnieuw als de stem nog niet in de lijst staat.

## Heb ik internet nodig, worden mijn bestanden ergens naartoe verzonden?

Nee. Het programma werkt zonder internet en verzendt niets: geen documenten en geen gebruiksgegevens. Alleen koppelingen waarop je zelf klikt, zoals de downloadpagina van LibreOffice, worden geopend in je webbrowser.

# Sneltoetsen {#shortcuts}

Elke opdracht die een toets heeft, groep voor groep. Dezelfde lijst staat in [[settings:shortcuts|de instellingen voor Sneltoetsen]].
