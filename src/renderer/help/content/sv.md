# Komma igång {#start}

Det här programmet öppnar, läser, kommenterar, fyller i, signerar och skriver ut PDF-filer. Det fungerar helt på den här datorn: det behöver ingen internetanslutning och skickar ingenting någonstans.

## Fönstret

- Verktygsfältet högst upp innehåller de mest använda kommandona. Peka på en knapp för att se dess namn och kortkommando.
- Varje öppet dokument har en flik ovanför verktygsfältet. Klicka på en flik för att visa dess dokument; med [[shortcut:nextTab]] och [[shortcut:prevTab]] går du mellan flikarna.
- [[icon:PanelLeft]] [[ui:toolbar.toggleSidebar]] ([[shortcut:toggleSidebar]]) visar sidofältet med sidorna, dokumentets innehåll och dina bokmärken.
- [[icon:PenTool]] [[ui:toolbar.tools]] öppnar verktygspanelen till höger: anteckningar, teckning, signaturer, sidverktyg och konverteringar.
- [[icon:Settings]] [[ui:settings.title]] ([[shortcut:settings]]) ändrar hur programmet ser ut och fungerar.
- [[icon:CircleHelp]] [[ui:help.title]] öppnar den här hjälpen, [[ui:tour.show]] (den korta guiden från första starten) och [[ui:report.menu]], som gör en rapport om ett problem som du kan kopiera eller spara; programmet skickar ingenting.

## Första stegen

1. Öppna en PDF med [[icon:FolderOpen]] [[ui:toolbar.open]] eller [[shortcut:open]]. Se [[page:open|Öppna dokument]].
2. Gå mellan sidorna med rullhjulet, eller skriv ett sidnummer i rutan i verktygsfältet ([[shortcut:goToPage]] tar dig dit); i visningen med en sida i taget bläddrar [[shortcut:nextPage]] och [[shortcut:prevPage]] mellan sidorna.
3. Lägg till anteckningar eller en signatur från [[icon:PenTool]] [[ui:toolbar.tools]]. Se [[page:notes|Anteckningar och markeringar]].
4. Spara dina ändringar med [[icon:Save]] [[ui:settings.shortcuts.commands.save]] eller [[shortcut:save]]. Om du öppnade filen från listan över senaste filer eller drog den till fönstret frågar programmet första gången var den ska sparas.

> Tryck på [[shortcut:help]] när som helst för att öppna den här hjälpen. Sökrutan hittar alla sidor som nämner ett ord.

## Spara

- [[icon:Save]] [[ui:settings.shortcuts.commands.save]] ([[shortcut:save]]) i verktygsfältet sparar dokumentet. Knappen är nedtonad så länge det inte finns något att spara.
- [[icon:SavePen]] [[ui:settings.shortcuts.commands.saveAs]] ([[shortcut:saveAs]]) sparar dokumentet med ett annat namn eller i en annan mapp.
- I ett smalt fönster finns [[ui:settings.shortcuts.commands.saveAs]] i menyn [[icon:Ellipsis]] [[ui:toolbar.more]]; i ett mycket smalt fönster även [[ui:toolbar.print]].
- I [[settings:saving|inställningarna för Spara]] väljer du om [[shortcut:save]] sparar över filen eller frågar var varje gång. Om den frågar varje gång är [[ui:settings.shortcuts.commands.save]] aldrig nedtonad.

# Öppna dokument {#open}

## Öppna en fil

- Klicka på [[icon:FolderOpen]] [[ui:toolbar.open]] i verktygsfältet, eller tryck på [[shortcut:open]], och välj en eller flera PDF-filer.
- Eller dra PDF-filer från Utforskaren till fönstret.
- När inget dokument är öppet visar startskärmen [[ui:welcome.open]] och, under [[ui:welcome.recent]], filerna du har öppnat nyligen. Klicka på en fil för att öppna den igen; [[icon:X]] [[ui:welcome.remove]] tar bort den från listan.
- Om du vill öppna PDF-filer från Utforskaren med ett dubbelklick gör du det här programmet till standardprogram för PDF: se [[page:faq|Frågor och svar]].

## Flikar

Varje dokument öppnas på en egen flik. Stäng en flik med dess [[icon:X]] eller med [[shortcut:closeTab]]. Om dokumentet har ändringar som inte har sparats frågar programmet först om de ska sparas.

Högerklicka på en flik, eller tryck på Skift+F10 på fliken, för två kommandon till: [[ui:convert.showInFolder]] visar filen i Utforskaren och [[ui:tabs.copyPath]] lägger filens fullständiga sökväg i Urklipp. För en fil på en nätverksresurs finns bara [[ui:tabs.copyPath]].

## Lösenordsskyddade dokument

Ett dokument som kräver ett lösenord för att öppnas ber om det innan det visas. Skriv lösenordet och välj [[ui:password.ok]]. Lösenordet sparas bara så länge fliken är öppen.

> Vissa dokument begränsar vad som får göras med dem: utskrift, kopiering av text, tillägg av anteckningar, ifyllning av formulär eller ändring av sidor. Programmet följer de här begränsningarna och meddelar när något inte är tillåtet.

## Skadade filer

Om en fil är skadad försöker programmet reparera den för att kunna öppna den och meddelar det. Spara det reparerade dokumentet under ett nytt namn med [[shortcut:saveAs]] för att behålla det.

# Visa sidor {#view}

## Zoom

- [[icon:ZoomIn]] [[ui:toolbar.zoomIn]] ([[shortcut:zoomIn]]) och [[icon:ZoomOut]] [[ui:toolbar.zoomOut]] ([[shortcut:zoomOut]]) gör sidorna större eller mindre. Du kan också zooma med Ctrl och rullhjulet.
- Zoommenyn mellan dem erbjuder [[ui:toolbar.fitPage]] ([[shortcut:fitPage]]), [[ui:toolbar.fitWidth]] ([[shortcut:fitWidth]]) och storlekar från 50 % till 400 %. [[shortcut:zoomReset]] visar sidorna i faktisk storlek.

## Sidlayout

Menyn [[ui:toolbar.viewMode]] väljer hur sidorna visas:

- [[icon:File]] [[ui:toolbar.viewSingle]]: en sida i taget; [[shortcut:nextPage]] och [[shortcut:prevPage]] bläddrar.
- [[icon:StretchVertical]] [[ui:toolbar.viewContinuous]]: sidorna under varandra.
- [[icon:BookOpen]] [[ui:toolbar.viewTwoPage]]: två sidor bredvid varandra, som en uppslagen bok.

[[shortcut:firstPage]] och [[shortcut:lastPage]] går till den första och den sista sidan. [[shortcut:goToPage]] sätter markören i rutan för sidnummer i verktygsfältet: skriv ett nummer och tryck på Retur.

## Rotera visningen

[[icon:RotateCw]] [[ui:toolbar.rotate]] ([[shortcut:rotateView]]) vrider sidorna ett kvarts varv för läsning. Filen ändras inte; om du vill vrida sidor i filen, se [[page:pages|Ordna sidor]].

## Helskärm och presentation

- [[icon:Maximize]] [[ui:toolbar.fullscreen]] ([[shortcut:fullscreen]]) döljer fönstrets ram. [[shortcut:exitFullscreen]] avslutar helskärmsläget.
- [[shortcut:presentation]] startar en presentation: en sida fyller skärmen, utan fält. Blanksteg och [[shortcut:nextPage]] går framåt, Backsteg och [[shortcut:prevPage]] går bakåt, och [[shortcut:exitFullscreen]] avslutar.

## Läslägen

Menyn [[ui:toolbar.viewMode]] ändrar också sidornas färger, så att de blir lättare att läsa. Bara sidorna på skärmen ändras: sökmarkeringar, formulärfält, utskrifter och sparade filer förblir som de är.

- [[ui:toolbar.readingNormal]]: sidorna som de är.
- [[ui:toolbar.readingNight]]: mörka sidor med ljus text, för läsning i mörker.
- [[ui:toolbar.readingSepia]]: varma, papperslika färger.
- [[ui:toolbar.readingContrast]]: bara två starka färger. Välj dem i [[settings:view|inställningarna för Visning]] under [[ui:settings.view.contrastColors]].

## Två dokument sida vid sida

[[icon:Columns2]] [[ui:split.menu]] visar ett annat öppet dokument bredvid det aktiva. Välj det i menyn, eller välj [[ui:split.openOther]] för att öppna en fil för det.

- Varje sida rullar och zoomar för sig. Klicka på en sida för att göra dess dokument aktivt: verktygsfältet, sidofältet, sökningen och verktygen arbetar då med det.
- [[ui:split.swap]] byter plats på de två sidorna; [[ui:split.close]] visar ett enda dokument igen.
- I ett smalt fönster finns de här kommandona på menyn [[icon:Ellipsis]] [[ui:toolbar.more]].

# Sök {#search}

1. Tryck på [[shortcut:find]] eller klicka på [[icon:Search]] [[ui:toolbar.search]].
2. Skriv det du letar efter. Sökningen startar medan du skriver, och varje träff markeras på sidorna.
3. Retur eller [[icon:ChevronDown]] [[ui:search.next]] går till nästa träff, Skift+Retur eller [[icon:ChevronUp]] [[ui:search.prev]] till föregående. Räknaren visar vilken träff du är på.

- [[ui:search.caseSensitive]] hittar bara träffar med samma versaler och gemener.
- [[shortcut:exitFullscreen]] eller [[icon:X]] [[ui:search.close]] stänger sökningen.

> Ett skannat dokument består av bilder av sidor: dess text kan inte sökas i eller kopieras.

# Markera och kopiera text {#select-copy}

- Dra över texten med musen för att markera den och tryck sedan på Ctrl+C för att kopiera den.
- [[shortcut:selectAll]] markerar all text i dokumentet; Ctrl+C kopierar då texten på varje sida, även på sidor du inte har tittat på än.
- Innan du drar över text väljer du [[icon:MousePointer2]] [[ui:tools.select]] i verktygspanelen om ett annat verktyg används.

> Från ett dokument vars ägare inte tillåter kopiering kan ingenting kopieras; programmet meddelar det.

Om du vill spara all text i en fil, se [[page:convert|Konvertera]].

# Anteckningar och markeringar {#notes}

Klicka på [[icon:PenTool]] [[ui:toolbar.tools]] för att öppna verktygspanelen. Välj ett verktyg; [[icon:MousePointer2]] [[ui:tools.select]] går tillbaka till markering. Medan ett verktyg är valt erbjuder en liten ruta bredvid panelen dess färg, tjocklek eller teckenstorlek.

## Markera text

1. Välj [[icon:Highlighter]] [[ui:tools.highlight]], [[icon:Underline]] [[ui:tools.underline]] eller [[icon:Strikethrough]] [[ui:tools.strikeout]].
2. Dra över texten som ska markeras.

## Kommentarer och text

- [[icon:StickyNote]] [[ui:tools.note]]: klicka på sidan för att lägga till en fästisedel och skriv sedan dess kommentar.
- [[icon:Type]] [[ui:tools.freetext]]: klicka på sidan och skriv text som visas på själva sidan.

> Kinesisk, japansk eller koreansk text utan mellanslag stannar på en rad i en textruta och klipps av vid rutans kant, även i den sparade filen och vid utskrift: tryck på Retur där en ny rad ska börja. Kinesisk text i textrutor och formulärfält sparas med Windows teckensnitt Microsoft YaHei; där Windows saknar det (vissa utgåvor gör det) bäddas teckensnittet inte in i filen, och andra program visar texten bara om de har ett kinesiskt teckensnitt. Japansk och koreansk text i textrutor och formulärfält sparas utan sitt teckensnitt: på en dator eller telefon som saknar ett passande teckensnitt kan texten se annorlunda ut eller inte synas alls.

## Rita

- [[icon:Pen]] [[ui:tools.pen]] ritar fritt; [[icon:Eraser]] [[ui:tools.eraser]] tar bort det som pennan har ritat.
- [[icon:Square]] [[ui:tools.rect]], [[icon:Circle]] [[ui:tools.ellipse]], [[icon:Minus]] [[ui:tools.line]] och [[icon:MoveUpRight]] [[ui:tools.arrow]] ritar former. Håll ned Skift för att hålla en form kvadratisk eller rund, eller en linje i steg om 45°.

## Ändra en anteckning

Med [[icon:MousePointer2]] [[ui:tools.select]] klickar du på en anteckning för att markera den. Dra den för att flytta den; piltangenterna flyttar den en liten bit. Ett fält ovanför den ändrar dess färg, [[icon:MessageSquare]] [[ui:annot.comment]] visar dess kommentar och [[icon:Trash2]] [[ui:annot.delete]] ([[shortcut:deleteSelection]]) tar bort den.

- [[icon:Undo2]] [[ui:tools.undo]] ([[shortcut:undo]]) och [[icon:Redo2]] [[ui:tools.redo]] ([[shortcut:redo]]) ångrar en ändring eller gör om den.
- Spara med [[shortcut:save]]. Anteckningar sparas i PDF-filen som standardannoteringar, så andra PDF-program visar dem också.
- Namnet som skrivs in i dina anteckningar anges i [[settings:notes|inställningarna för Anteckningar och signaturer]].

# Signera {#signature}

1. Öppna [[icon:PenTool]] [[ui:toolbar.tools]] och välj [[icon:Signature]] [[ui:tools.signature]].
2. Välj en sparad signatur eller skapa en ny: [[ui:signature.draw]] den med musen eller en penna, eller hämta den [[ui:signature.fromImage]] (ett foto eller en skanning; [[ui:signature.removeWhite]] behåller bara bläcket).
3. Välj [[ui:signature.saveAndUse]].
4. Klicka på sidan där signaturen ska placeras. Dra den eller dess hörn för att flytta den eller ändra dess storlek.
5. Spara dokumentet med [[shortcut:save]].

- [[icon:ImagePlus]] [[ui:tools.image]] placerar en bild (PNG eller JPEG) på samma sätt.
- Sparade signaturer stannar bara på den här datorn. Ta bort dem i signaturdialogrutan eller i [[settings:notes|inställningarna för Anteckningar och signaturer]].

> Den här signaturen är en bild av din handskrivna namnteckning. Det är inte en digital signatur (med certifikat).

# Fylla i formulär {#forms}

- Klicka på ett fält i formuläret och skriv. Kryssrutor och alternativknappar klickar du på; listor öppnas med ett klick.
- Tabb går till nästa fält, Skift+Tabb till föregående, även på följande sidor.
- Spara det ifyllda formuläret med [[shortcut:save]], eller en kopia med [[shortcut:saveAs]].
- Om du bara vill skriva ut det du har fyllt i, på ett tryckt formulär, väljer du [[ui:printing.partsOf.forms]] under [[ui:printing.parts]] i utskriftsdialogrutan.

> Programmet kör inga skript i PDF-filer, så fält som ett formulär beräknar själv behåller värdet som filen har. Se [[page:faq|Frågor och svar]].

# Bokmärken och innehåll {#bookmarks}

## Dina bokmärken

- Tryck på [[shortcut:addBookmark]] för att bokmärka sidan du är på.
- Dina bokmärken listas i sidofältet under [[ui:sidebar.bookmarks]]. Klicka på ett för att gå till dess sida.
- Dubbelklicka på ett bokmärke eller tryck på F2 för att byta namn på det; [[icon:X]] tar bort det.

> Bokmärken sparas av programmet på den här datorn, inte i PDF-filen.

## Dokumentets innehåll

När dokumentet har en innehållsförteckning visar sidofältet den under [[ui:sidebar.outline]]. Klicka på en post för att gå till den.

# Exportera anteckningar {#export-notes}

1. Öppna [[icon:PenTool]] [[ui:toolbar.tools]].
2. Klicka på [[icon:FileDown]] [[ui:tools.exportNotes]].
3. Välj [[ui:export.asText]] eller [[ui:export.asPdf]] och sedan var den ska sparas.

Listan innehåller varje anteckning och kommentar med dess sida, typ, författare och datum.

# Ordna sidor {#pages}

Öppna sidofältet ([[shortcut:toggleSidebar]]) och välj [[ui:sidebar.pages]]. Miniatyrerna visar varje sida.

- Klicka på en sida för att markera den; Ctrl+klick och Skift+klick markerar fler. Uppåtpil och Nedåtpil flyttar genom listan.
- Dra markerade sidor för att flytta dem, eller tryck på Ctrl+Uppåtpil och Ctrl+Nedåtpil.
- Knapparna ovanför miniatyrerna gäller de markerade sidorna: [[icon:RotateCcw]] [[ui:pages.rotateLeft]], [[icon:RotateCw]] [[ui:pages.rotateRight]], [[icon:Trash2]] [[ui:pages.delete]], [[icon:FilePlus]] [[ui:pages.insertBlank]], [[icon:FileInput]] [[ui:pages.insertFile]] och [[icon:FileOutput]] [[ui:pages.extract.label]].
- Högerklicka på en miniatyr för samma kommandon. Delete tar bort de markerade sidorna; Ctrl+A markerar varje sida.
- Verktygspanelen har samma sidverktyg under [[ui:pages.section]].

[[shortcut:undo]] ångrar en ändring. Spara med [[shortcut:save]] för att behålla den nya ordningen.

> [[ui:pages.extract.label]] sparar de valda sidorna som en ny fil och lämnar dokumentet som det är.

# Sammanfoga och dela {#merge-split}

## Sammanfoga filer

1. Öppna [[icon:PenTool]] [[ui:toolbar.tools]] och klicka på [[icon:Combine]] [[ui:pages.merge.label]].
2. [[ui:pages.merge.add]] lägger till PDF-filer i listan; [[ui:pages.merge.up]], [[ui:pages.merge.down]] och [[ui:pages.merge.remove]] ordnar den.
3. Välj [[ui:pages.merge.run]] och var den nya filen ska sparas.

När inget dokument är öppet finns [[icon:Combine]] [[ui:pages.merge.label]] även på startskärmen. Listan börjar då tom, och när den nya filen har sparats erbjuder meddelandet att öppna den.

## Dela ett dokument

1. Klicka på [[icon:Split]] [[ui:pages.split.label]] i verktygspanelen.
2. Välj [[ui:pages.split.byRanges]], [[ui:pages.split.every]] eller [[ui:pages.split.chunks]].
3. Välj [[ui:pages.split.run]] och mappen för de nya filerna.

> Båda skapar nya filer; det öppna dokumentet ändras inte.

# Komprimera, lösenord, vattenstämpel {#tools}

De här finns i verktygspanelen ([[icon:PenTool]] [[ui:toolbar.tools]]), under [[ui:pages.section]].

## Komprimera

[[icon:Shrink]] [[ui:pages.compress.label]] sparar en mindre kopia av dokumentet. Välj en nivå: låg behåller bilderna som de är, hög ger den minsta filen.

## Lösenord

[[icon:KeyRound]] [[ui:pages.protect.label]] sparar en kopia med ett lösenord, eller utan.

- [[ui:pages.protect.userPassword]] efterfrågas innan dokumentet öppnas.
- [[ui:pages.protect.ownerPassword]] skyddar det som är tillåtet under [[ui:pages.protect.allow]]: utskrift, kopiering av text, tillägg av anteckningar, ifyllning av formulär och ändring av sidor.

## Vattenstämpel, sidnummer, sidhuvud och sidfot

- [[icon:Droplet]] [[ui:pages.overlay.watermark]] skriver en text tvärs över sidorna.
- [[icon:Hash]] [[ui:pages.overlay.pageNumbers]] numrerar sidorna.
- [[icon:PanelTop]] [[ui:pages.overlay.headerFooter]] skriver en text högst upp eller längst ned på sidorna.

Välj texten, dess storlek och placering, och vilka sidor (tomt betyder alla), och sedan [[ui:pages.overlay.apply]]. De här ändrar det öppna dokumentet: [[shortcut:undo]] ångrar dem, [[shortcut:save]] behåller dem.

# Konvertera {#convert}

I verktygspanelen ([[icon:PenTool]] [[ui:toolbar.tools]]), under [[ui:convert.section]]:

- [[icon:FileImage]] [[ui:convert.image.label]]: sidor som PNG- eller JPG-bilder.
- [[icon:FileText]] [[ui:convert.text.label]]: dokumentets text som en textfil.
- [[icon:FileType]] [[ui:convert.word.label]]: en Word-fil (.docx) att redigera.
- [[icon:Images]] [[ui:convert.images.label]]: en PDF av bilder, en per sida.
- [[icon:FileInput]] [[ui:convert.wordToPdf.label]]: en PDF av en Word-fil. Det här kräver Microsoft Word eller LibreOffice på datorn.

De två sista finns också på startskärmen när inget dokument är öppet. Varje konvertering sparar en ny fil; det öppna dokumentet ändras inte.

# Skriva ut {#print}

1. Tryck på [[shortcut:print]] eller klicka på [[icon:Printer]] [[ui:toolbar.print]]. I ett mycket smalt fönster finns [[ui:toolbar.print]] i menyn [[icon:Ellipsis]] [[ui:toolbar.more]].
2. Välj [[ui:printing.printer]], [[ui:printing.copies]] och [[ui:printing.range]].
3. Kontrollera [[ui:printing.preview]] och välj sedan [[ui:printing.print]].

## Val

- [[ui:printing.parity]], [[ui:printing.paper]], [[ui:printing.orientation]].
- [[ui:printing.scale]]: [[ui:printing.scales.fit]], [[ui:printing.scales.actual]] eller en procentsats.
- [[ui:printing.layout]] och [[ui:printing.booklet]], för att skriva ut fler sidor på ett ark eller vika ett häfte.
- [[ui:printing.duplex]] och [[ui:printing.color]], när skrivaren klarar det.
- [[ui:printing.parts]]: dokumentet med dess anteckningar, endast dokumentet eller endast formulärfälten.

[[ui:printing.systemDialog]] skriver i stället ut via den vanliga Windows-dialogrutan; [[ui:printing.preferences]] öppnar skrivarens egna inställningar. Dialogrutans standardval anges i [[settings:print|inställningarna för Utskrift]].

> Med [[ui:printing.systemDialog]] kan du också välja en skrivare som skriver till en fil, till exempel Microsoft Print to PDF. En sådan skrivare frågar själv efter filnamnet: välj aldrig det öppna dokumentet, annars ersätts det av en utskriven bild av sig självt, där text, anteckningar och formulärfält inte längre kan markeras eller ändras.

# Läsa upp {#read-aloud}

Programmet kan läsa upp dokumentet med rösterna i Windows, utan internet.

1. Gå till sidan där uppläsningen ska börja, eller markera texten som ska läsas upp.
2. Klicka på [[icon:Volume2]] [[ui:speech.readAloud]] i verktygsfältet eller tryck på [[shortcut:readAloud]].
3. Meningen som läses upp markeras, och visningen följer den från sida till sida.

- Fältet längst ned pausar och fortsätter ([[shortcut:readAloudPause]]), stoppar ([[shortcut:readAloudStop]]) och ändrar hastigheten.
- Rösten väljs efter dokumentets språk. Om du vill välja en annan öppnar du [[settings:view|inställningarna för Visning]].
- Om Windows inte har någon röst alls meddelar programmet det, och dess knapp öppnar sidan i Windows där röster läggs till. Om ingen röst talar dokumentets språk läser en annan röst upp det; om du vill lägga till en, se [[page:faq|Frågor och svar]].

> Ett dokument vars ägare varken tillåter kopiering eller tillgänglighet kan inte läsas upp.

# Återställa ändringar {#recovery}

Medan du arbetar sparar programmet dina osparade ändringar åt sidan. Om det stängs oväntat visar det [[ui:recovery.title]] nästa gång det startar:

- [[ui:recovery.restore]] öppnar dokumentet igen med dina ändringar. Spara det för att behålla dem.
- [[ui:recovery.discard]] kastar ändringarna; [[ui:recovery.discardAll]] kastar alla.
- [[ui:recovery.later]] frågar igen vid nästa start.

Det här anges i [[settings:saving|inställningarna för Spara]] under [[ui:settings.saving.autoRecovery]].

> Ändringar kan bara återställas i samma, oförändrade fil. Lösenordsskyddade dokument registreras aldrig, så deras ändringar kan inte återställas: spara dem ofta.

## När ingenting registreras

I de här fallen registreras ändringarna inte och kan inte återställas efter en krasch, så spara ofta:

- så länge [[ui:settings.saving.autoRecovery]] är avstängt;
- för lösenordsskyddade dokument;
- när ett annat program har ändrat filen efter att den öppnades här;
- när återställning slogs på medan dokumentet redan hade osparade ändringar: registreringen börjar nästa gång det sparas;
- när det som registreras för ett dokument blir mycket stort (efter att många sidor från stora filer har infogats, till exempel) eller ändringarna i 100 dokument redan sparas undan: registreringen stannar tills dokumentet sparas.

# Inställningar {#settings}

Öppna inställningarna med [[icon:Settings]] [[ui:settings.title]] eller [[shortcut:settings]]. En ändring gäller direkt. Varje flik har en egen knapp för [[ui:settings.reset]].

- [[settings:general|Allmänt]]: språk, tema, återöppning av de senaste dokumenten och standardprogrammet för PDF.
- [[settings:view|Visning]]: standardzoom och standardlayout, sidofältet, rullning och läsläget.
- [[settings:saving|Spara]]: om [[shortcut:save]] skriver över filen eller frågar var den ska sparas, samt återställning av ändringar.
- [[settings:notes|Anteckningar och signaturer]]: ditt författarnamn, färgerna på nya anteckningar och sparade signaturer.
- [[settings:print|Utskrift]]: valen som utskriftsdialogrutan börjar med.
- [[settings:shortcuts|Kortkommandon]] och [[settings:about|Om]]. Fliken Om visar versionen och licenserna, med en länk till programmets [[ui:about.sourceCode]], som öppnas i din webbläsare.

# Frågor och svar {#faq}

## Visas mina anteckningar i Adobe Reader?

Ja. Anteckningar, markeringar, teckningar och signaturer sparas i PDF-filen som standardannoteringar, som Adobe Reader och andra PDF-program visar. Spara dokumentet med [[shortcut:save]] först.

## Varför ser Word-filen lite annorlunda ut?

En PDF registrerar var varje bokstav står på sidan; en Word-fil registrerar stycken som flyter. Konverteringen bygger upp styckena igen, så sidor med flera kolumner, tabeller eller flytande bilder kanske inte behålls exakt.

## Hur gör jag det här till standardprogram för PDF?

Öppna [[settings:general|inställningarna för Allmänt]] och välj [[ui:settings.general.defaultAppButton]] under [[ui:settings.general.defaultApp]]. Windows öppnar sedan sidan där du väljer vilket program som öppnar PDF-filer.

## Hur avinstallerar jag programmet?

Öppna [[settings:general|inställningarna för Allmänt]] och välj [[ui:uninstall.button]] längst ned. Programmet frågar om osparade ändringar och stängs, sedan öppnas avinstallationsprogrammet; inget tas bort förrän du bekräftar där. Om du installerade programmet från Microsoft Store heter knappen [[ui:uninstall.openApps]]: listan över installerade appar i Windows öppnas, där du letar upp programmet och väljer Avinstallera.

Dina dokument tas aldrig bort. Avinstallationsprogrammet tar bara bort dina inställningar och sparade signaturer om du ber om det. Med Store-versionen tar Windows bort dem tillsammans med programmet.

## Varför räknar inte mitt formulär?

Vissa formulär summerar fält med skript i PDF-filen. Programmet kör av säkerhetsskäl inga skript i PDF-filer, så sådana fält behåller värdet som filen har. Fyll i dem själv, eller använd ett program som kör formulärskript.

## Hur lägger jag till en röst för ett annat språk?

1. Öppna Windows-inställningar, sedan Tid och språk och sedan Tal.
2. Under rösterna väljer du Lägg till röster och sedan det språk du vill ha.
3. När rösten är installerad väljer du den i [[settings:view|inställningarna för Visning]]. Starta om programmet om den inte visas i listan än.

## Behöver jag internet, skickas mina filer någonstans?

Nej. Programmet fungerar utan internet och skickar ingenting: inga dokument och inga användningsdata. Bara länkar som du själv klickar på, till exempel nedladdningssidan för LibreOffice, öppnas i din webbläsare.

## Hur kan jag betygsätta programmet?

Öppna fliken [[settings:about|Om]] i inställningarna och välj [[ui:about.rate]]. Microsoft Store öppnas på programmets sida, där du kan ge stjärnor och skriva en recension. Programmet ber aldrig själv om ett betyg.

# Kortkommandon {#shortcuts}

Alla kommandon som har en tangent, grupp för grupp. Samma lista finns i [[settings:shortcuts|inställningarna för Kortkommandon]].
