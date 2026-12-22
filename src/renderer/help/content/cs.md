# Začínáme {#start}

Tento program otevírá, zobrazuje, opatřuje anotacemi, vyplňuje, podepisuje a tiskne soubory PDF. Pracuje zcela v tomto počítači: nepotřebuje připojení k internetu a nic nikam neodesílá.

## Okno

- Panel nástrojů nahoře obsahuje nejpoužívanější příkazy. Když na tlačítko najedete myší, zobrazí se jeho název a klávesová zkratka.
- Každý otevřený dokument má nad panelem nástrojů svou kartu. Kliknutím na kartu přenesete její dokument do popředí; [[shortcut:nextTab]] a [[shortcut:prevTab]] přepínají mezi kartami.
- [[icon:PanelLeft]] [[ui:toolbar.toggleSidebar]] ([[shortcut:toggleSidebar]]) zobrazí postranní panel se stránkami, obsahem dokumentu a vašimi záložkami.
- [[icon:PenTool]] [[ui:toolbar.tools]] otevře vpravo panel nástrojů: poznámky, kreslení, podpisy, nástroje stránek a převody.
- [[icon:Settings]] [[ui:settings.title]] ([[shortcut:settings]]) mění vzhled a chování programu.
- [[icon:CircleHelp]] [[ui:help.title]] otevře tuto nápovědu, příkaz [[ui:tour.show]] (krátkou prohlídku z prvního spuštění) a příkaz [[ui:report.menu]], který připraví zprávu o problému ke zkopírování nebo uložení; program nic neodesílá.

## První kroky

1. Otevřete PDF tlačítkem [[icon:FolderOpen]] [[ui:toolbar.open]] nebo zkratkou [[shortcut:open]]. Viz [[page:open|Otevírání dokumentů]].
2. Mezi stránkami se pohybujte kolečkem myši nebo zadejte číslo stránky do pole na panelu nástrojů (zkratka [[shortcut:goToPage]] vás do něj přenese); v zobrazení po jedné stránce otáčejí stránky zkratky [[shortcut:nextPage]] a [[shortcut:prevPage]].
3. Poznámky nebo podpis přidáte pomocí tlačítka [[icon:PenTool]] [[ui:toolbar.tools]]. Viz [[page:notes|Poznámky a označení]].
4. Změny uložte tlačítkem [[icon:Save]] [[ui:settings.shortcuts.commands.save]] nebo zkratkou [[shortcut:save]]. Pokud jste soubor otevřeli ze seznamu posledních souborů nebo ho přetáhli do okna, program se při prvním uložení zeptá, kam ho uložit.

> Stisknutím [[shortcut:help]] tuto nápovědu kdykoli otevřete. Její vyhledávací pole najde každou stránku, na které se dané slovo vyskytuje.

## Ukládání

- [[icon:Save]] [[ui:settings.shortcuts.commands.save]] ([[shortcut:save]]) na panelu nástrojů uloží dokument. Dokud není co uložit, je tlačítko šedé.
- [[icon:SavePen]] [[ui:settings.shortcuts.commands.saveAs]] ([[shortcut:saveAs]]) uloží dokument pod jiným názvem nebo do jiné složky.
- V úzkém okně je příkaz [[ui:settings.shortcuts.commands.saveAs]] v nabídce [[icon:Ellipsis]] [[ui:toolbar.more]]; ve velmi úzkém okně je tam i [[ui:toolbar.print]].
- V [[settings:saving|nastavení ukládání]] zvolíte, zda zkratka [[shortcut:save]] ukládá přes soubor, nebo se pokaždé zeptá, kam uložit. Pokud se ptá pokaždé, tlačítko [[ui:settings.shortcuts.commands.save]] nikdy není šedé.

# Otevírání dokumentů {#open}

## Otevření souboru

- Klikněte na panelu nástrojů na [[icon:FolderOpen]] [[ui:toolbar.open]] nebo stiskněte [[shortcut:open]] a vyberte jeden nebo více souborů PDF.
- Soubory PDF můžete také přetáhnout z Průzkumníka souborů do okna.
- Když není otevřený žádný dokument, úvodní obrazovka zobrazuje tlačítko [[ui:welcome.open]] a nedávno otevřené soubory v části [[ui:welcome.recent]]. Kliknutím na soubor ho znovu otevřete; [[icon:X]] [[ui:welcome.remove]] ho ze seznamu odebere.
- Pokud chcete soubory PDF otevírat z Průzkumníka souborů poklikáním, nastavte tento program jako výchozí program pro PDF: viz [[page:faq|Otázky a odpovědi]].

## Karty

Každý dokument se otevře na samostatné kartě. Kartu zavřete jejím tlačítkem [[icon:X]] nebo zkratkou [[shortcut:closeTab]]. Pokud dokument obsahuje neuložené změny, program se nejprve zeptá, zda je chcete uložit.

Klikněte na kartu pravým tlačítkem nebo na ní stiskněte Shift+F10 a zobrazí se dva další příkazy: [[ui:convert.showInFolder]] ukáže soubor v Průzkumníku souborů a [[ui:tabs.copyPath]] zkopíruje úplnou cestu k souboru do schránky. U souboru ve sdílené síťové složce je k dispozici jen [[ui:tabs.copyPath]].

## Dokumenty chráněné heslem

Dokument, k jehož otevření je potřeba heslo, si o něj řekne před zobrazením. Zadejte heslo a zvolte [[ui:password.ok]]. Heslo se uchovává jen po dobu, kdy je karta otevřená.

> Některé dokumenty omezují, co se s nimi smí dělat: tisk, kopírování textu, přidávání poznámek, vyplňování formulářů nebo změny stránek. Program tato omezení dodržuje a upozorní vás, když něco není povoleno.

## Poškozené soubory

Pokud je soubor poškozený, program se ho pokusí opravit, aby ho mohl otevřít, a upozorní vás na to. Pokud chcete opravený dokument zachovat, uložte ho pod novým názvem zkratkou [[shortcut:saveAs]].

# Zobrazení stránek {#view}

## Přiblížení

- [[icon:ZoomIn]] [[ui:toolbar.zoomIn]] ([[shortcut:zoomIn]]) a [[icon:ZoomOut]] [[ui:toolbar.zoomOut]] ([[shortcut:zoomOut]]) stránky zvětšují nebo zmenšují. Přibližovat lze i klávesou Ctrl a kolečkem myši.
- Nabídka přiblížení mezi nimi nabízí [[ui:toolbar.fitPage]] ([[shortcut:fitPage]]), [[ui:toolbar.fitWidth]] ([[shortcut:fitWidth]]) a velikosti od 50 % do 400 %. [[shortcut:zoomReset]] zobrazí stránky ve skutečné velikosti.

## Rozložení stránek

Nabídka [[ui:toolbar.viewMode]] určuje, jak jsou stránky rozložené:

- [[icon:File]] [[ui:toolbar.viewSingle]]: jedna stránka najednou; [[shortcut:nextPage]] a [[shortcut:prevPage]] listují stránkami.
- [[icon:StretchVertical]] [[ui:toolbar.viewContinuous]]: stránky pod sebou.
- [[icon:BookOpen]] [[ui:toolbar.viewTwoPage]]: dvě stránky vedle sebe jako v otevřené knize.

[[shortcut:firstPage]] a [[shortcut:lastPage]] přejdou na první a poslední stránku. Zkratka [[shortcut:goToPage]] umístí kurzor do pole s číslem stránky na panelu nástrojů: zadejte číslo a stiskněte Enter.

## Otočení zobrazení

[[icon:RotateCw]] [[ui:toolbar.rotate]] ([[shortcut:rotateView]]) otočí stránky pro čtení o čtvrt otáčky. Soubor se tím nemění; postup otočení stránek v souboru najdete v části [[page:pages|Uspořádání stránek]].

## Celá obrazovka a prezentace

- [[icon:Maximize]] [[ui:toolbar.fullscreen]] ([[shortcut:fullscreen]]) skryje rámeček okna. [[shortcut:exitFullscreen]] tento režim ukončí.
- [[shortcut:presentation]] spustí prezentaci: jedna stránka vyplní obrazovku, bez panelů. Mezerník a [[shortcut:nextPage]] přejdou dál, Backspace a [[shortcut:prevPage]] zpět, [[shortcut:exitFullscreen]] prezentaci ukončí.

## Režimy čtení

Nabídka [[ui:toolbar.viewMode]] také mění barvy stránek pro snazší čtení. Mění se jen stránky na obrazovce: zvýraznění hledání, pole formulářů, tisk a uložené soubory zůstávají beze změny.

- [[ui:toolbar.readingNormal]]: stránky tak, jak jsou.
- [[ui:toolbar.readingNight]]: tmavé stránky se světlým textem pro čtení ve tmě.
- [[ui:toolbar.readingSepia]]: teplé barvy připomínající papír.
- [[ui:toolbar.readingContrast]]: jen dvě výrazné barvy. Zvolíte je v [[settings:view|nastavení zobrazení]] v části [[ui:settings.view.contrastColors]].

## Dva dokumenty vedle sebe

[[icon:Columns2]] [[ui:split.menu]] zobrazí vedle aktivního dokumentu jiný otevřený dokument. Vyberte ho v nabídce nebo zvolte [[ui:split.openOther]] a otevřete pro něj soubor.

- Každá strana se posouvá a přibližuje samostatně. Kliknutím na stranu z jejího dokumentu uděláte aktivní dokument: panel nástrojů, postranní panel, hledání a nástroje pracují s ním.
- [[ui:split.swap]] prohodí obě strany; [[ui:split.close]] znovu zobrazí jen jeden dokument.
- V úzkém okně jsou tyto příkazy v nabídce [[icon:Ellipsis]] [[ui:toolbar.more]].

# Hledání {#search}

1. Stiskněte [[shortcut:find]] nebo klikněte na [[icon:Search]] [[ui:toolbar.search]].
2. Zadejte, co hledáte. Hledání začne už během psaní a každá shoda se na stránkách zvýrazní.
3. Enter nebo [[icon:ChevronDown]] [[ui:search.next]] přejde na další shodu, Shift+Enter nebo [[icon:ChevronUp]] [[ui:search.prev]] na předchozí. Počítadlo ukazuje, na které shodě se nacházíte.

- [[ui:search.caseSensitive]] najde jen shody se stejnými velkými a malými písmeny.
- [[shortcut:exitFullscreen]] nebo [[icon:X]] [[ui:search.close]] hledání zavře.

> Naskenovaný dokument se skládá z obrázků stránek: jeho text nelze prohledávat ani kopírovat.

# Výběr a kopírování textu {#select-copy}

- Text vyberete přetažením myši a zkopírujete stisknutím Ctrl+C.
- [[shortcut:selectAll]] vybere veškerý text dokumentu; Ctrl+C pak zkopíruje text všech stránek, i těch, které jste ještě neprohlíželi.
- Pokud používáte jiný nástroj, zvolte před přetažením přes text v panelu nástrojů [[icon:MousePointer2]] [[ui:tools.select]].

> Z dokumentu, jehož vlastník kopírování nepovoluje, nelze kopírovat; program vás na to upozorní.

Pokud chcete celý text uložit do souboru, viz [[page:convert|Převod]].

# Poznámky a označení {#notes}

Kliknutím na [[icon:PenTool]] [[ui:toolbar.tools]] otevřete panel nástrojů. Zvolte nástroj; [[icon:MousePointer2]] [[ui:tools.select]] se vrátí k výběru. Když je nástroj zvolený, malé pole vedle panelu nabízí jeho barvu, tloušťku nebo velikost písma.

## Označení textu

1. Zvolte [[icon:Highlighter]] [[ui:tools.highlight]], [[icon:Underline]] [[ui:tools.underline]] nebo [[icon:Strikethrough]] [[ui:tools.strikeout]].
2. Přetáhněte myší přes text, který chcete označit.

## Komentáře a text

- [[icon:StickyNote]] [[ui:tools.note]]: kliknutím na stránku přidáte rychlou poznámku, potom napište její komentář.
- [[icon:Type]] [[ui:tools.freetext]]: klikněte na stránku a napište text, který se zobrazí přímo na stránce.

> Čínský, japonský nebo korejský text bez mezer zůstane v textovém poli na jednom řádku a na okraji pole se ořízne, i v uloženém souboru a při tisku: stiskněte Enter tam, kde má začít nový řádek. Čínský text v textových polích a polích formulářů se ukládá písmem Microsoft YaHei ze systému Windows; kde ho Windows nemá (některé edice), písmo se do souboru nevloží a jiné programy text zobrazí, jen pokud mají čínské písmo. Japonský a korejský text v textových polích a polích formulářů se ukládá bez vloženého písma: v počítači nebo telefonu, kde vhodné písmo není, může vypadat jinak nebo se nezobrazit.

## Kreslení

- [[icon:Pen]] [[ui:tools.pen]] kreslí volně; [[icon:Eraser]] [[ui:tools.eraser]] odstraní, co pero nakreslilo.
- [[icon:Square]] [[ui:tools.rect]], [[icon:Circle]] [[ui:tools.ellipse]], [[icon:Minus]] [[ui:tools.line]] a [[icon:MoveUpRight]] [[ui:tools.arrow]] kreslí tvary. Podržením klávesy Shift zachováte tvar čtvercový nebo kulatý, případně čáru v krocích po 45°.

## Změna poznámky

Nástrojem [[icon:MousePointer2]] [[ui:tools.select]] klikněte na poznámku a tím ji vyberete. Přetažením ji přesunete; klávesy se šipkami s ní posunou o kousek. Panel nad ní mění její barvu, [[icon:MessageSquare]] [[ui:annot.comment]] zobrazí její komentář a [[icon:Trash2]] [[ui:annot.delete]] ([[shortcut:deleteSelection]]) ji odstraní.

- [[icon:Undo2]] [[ui:tools.undo]] ([[shortcut:undo]]) a [[icon:Redo2]] [[ui:tools.redo]] ([[shortcut:redo]]) změnu vrátí nebo ji provedou znovu.
- Uložte zkratkou [[shortcut:save]]. Poznámky se do PDF ukládají jako standardní anotace, takže je zobrazí i jiné programy pro PDF.
- Jméno, které se zapisuje do vašich poznámek, nastavíte v [[settings:notes|nastavení poznámek a podpisů]].

# Podepisování {#signature}

1. Otevřete [[icon:PenTool]] [[ui:toolbar.tools]] a zvolte [[icon:Signature]] [[ui:tools.signature]].
2. Vyberte uložený podpis nebo vytvořte nový: nakreslete ho myší nebo perem ([[ui:signature.draw]]), nebo použijte [[ui:signature.fromImage]] (fotografie nebo sken; [[ui:signature.removeWhite]] ponechá jen inkoust).
3. Zvolte [[ui:signature.saveAndUse]].
4. Klikněte na místo na stránce, kam podpis patří. Přetažením podpisu nebo jeho rohů ho přesunete nebo změníte jeho velikost.
5. Dokument uložte zkratkou [[shortcut:save]].

- [[icon:ImagePlus]] [[ui:tools.image]] umístí obrázek (PNG nebo JPEG) stejným způsobem.
- Uložené podpisy zůstávají jen v tomto počítači. Odstranit je můžete v okně podpisu nebo v [[settings:notes|nastavení poznámek a podpisů]].

> Tento podpis je obrázkem vašeho vlastnoručního podpisu. Nejde o digitální podpis (s certifikátem).

# Vyplňování formulářů {#forms}

- Klikněte do pole formuláře a pište. Zaškrtávací políčka a přepínače se ovládají kliknutím; seznamy se otevřou kliknutím.
- Tab přejde na další pole, Shift+Tab na předchozí, a to i na následujících stránkách.
- Vyplněný formulář uložte zkratkou [[shortcut:save]], nebo jeho kopii zkratkou [[shortcut:saveAs]].
- Pokud chcete na předtištěný formulář vytisknout jen to, co jste vyplnili, zvolte v dialogovém okně tisku v části [[ui:printing.parts]] možnost [[ui:printing.partsOf.forms]].

> Program nespouští žádné skripty uvnitř souborů PDF, takže pole, která formulář počítá sám, si ponechají hodnotu uloženou v souboru. Viz [[page:faq|Otázky a odpovědi]].

# Záložky a obsah {#bookmarks}

## Vaše záložky

- Stisknutím [[shortcut:addBookmark]] přidáte záložku na stránku, na které se nacházíte.
- Vaše záložky jsou uvedené v postranním panelu v části [[ui:sidebar.bookmarks]]. Kliknutím na záložku přejdete na její stránku.
- Poklikáním na záložku nebo stisknutím F2 ji přejmenujete; [[icon:X]] ji odebere.

> Záložky uchovává program v tomto počítači, ne v souboru PDF.

## Obsah dokumentu

Pokud má dokument obsah, postranní panel ho zobrazí v části [[ui:sidebar.outline]]. Kliknutím na položku na ni přejdete.

# Export poznámek {#export-notes}

1. Otevřete [[icon:PenTool]] [[ui:toolbar.tools]].
2. Klikněte na [[icon:FileDown]] [[ui:tools.exportNotes]].
3. Zvolte [[ui:export.asText]] nebo [[ui:export.asPdf]] a potom, kam se má soubor uložit.

Seznam obsahuje každou poznámku a každý komentář s jejich stránkou, druhem, autorem a datem.

# Uspořádání stránek {#pages}

Otevřete postranní panel ([[shortcut:toggleSidebar]]) a zvolte [[ui:sidebar.pages]]. Miniatury zobrazují všechny stránky.

- Kliknutím na stránku ji vyberete; Ctrl+kliknutím a Shift+kliknutím vyberete další. Šipky nahoru a dolů procházejí seznamem.
- Vybrané stránky přesunete přetažením nebo stisknutím Ctrl+šipka nahoru a Ctrl+šipka dolů.
- Tlačítka nad miniaturami pracují s vybranými stránkami: [[icon:RotateCcw]] [[ui:pages.rotateLeft]], [[icon:RotateCw]] [[ui:pages.rotateRight]], [[icon:Trash2]] [[ui:pages.delete]], [[icon:FilePlus]] [[ui:pages.insertBlank]], [[icon:FileInput]] [[ui:pages.insertFile]] a [[icon:FileOutput]] [[ui:pages.extract.label]].
- Kliknutím pravým tlačítkem na miniaturu získáte stejné příkazy. Delete odstraní vybrané stránky; Ctrl+A vybere všechny stránky.
- Panel nástrojů nabízí stejné nástroje stránek v části [[ui:pages.section]].

[[shortcut:undo]] změnu vrátí. Nové pořadí zachováte uložením zkratkou [[shortcut:save]].

> [[ui:pages.extract.label]] uloží zvolené stránky jako nový soubor a dokument ponechá beze změny.

# Sloučení a rozdělení {#merge-split}

## Sloučení souborů

1. Otevřete [[icon:PenTool]] [[ui:toolbar.tools]] a klikněte na [[icon:Combine]] [[ui:pages.merge.label]].
2. [[ui:pages.merge.add]] přidá soubory PDF do seznamu; [[ui:pages.merge.up]], [[ui:pages.merge.down]] a [[ui:pages.merge.remove]] ho uspořádají.
3. Zvolte [[ui:pages.merge.run]] a místo, kam se má nový soubor uložit.

Když není otevřený žádný dokument, je příkaz [[icon:Combine]] [[ui:pages.merge.label]] i na úvodní obrazovce. Seznam je pak na začátku prázdný a po uložení nového souboru nabídne zpráva jeho otevření.

## Rozdělení dokumentu

1. Klikněte v panelu nástrojů na [[icon:Split]] [[ui:pages.split.label]].
2. Zvolte [[ui:pages.split.byRanges]], [[ui:pages.split.every]] nebo [[ui:pages.split.chunks]].
3. Zvolte [[ui:pages.split.run]] a složku pro nové soubory.

> Obě funkce vytvářejí nové soubory; otevřený dokument se nemění.

# Komprimace, heslo, vodoznak {#tools}

Tyto funkce najdete v panelu nástrojů ([[icon:PenTool]] [[ui:toolbar.tools]]) v části [[ui:pages.section]].

## Komprimace

[[icon:Shrink]] [[ui:pages.compress.label]] uloží menší kopii dokumentu. Zvolte úroveň: nízká ponechá obrázky beze změny, vysoká vytvoří nejmenší soubor.

## Heslo

[[icon:KeyRound]] [[ui:pages.protect.label]] uloží kopii s heslem, nebo bez něj.

- [[ui:pages.protect.userPassword]] se vyžaduje před otevřením dokumentu.
- [[ui:pages.protect.ownerPassword]] chrání to, co je povoleno v části [[ui:pages.protect.allow]]: tisk, kopírování textu, přidávání poznámek, vyplňování formulářů a změny stránek.

## Vodoznak, čísla stránek, záhlaví a zápatí

- [[icon:Droplet]] [[ui:pages.overlay.watermark]] napíše přes stránky text.
- [[icon:Hash]] [[ui:pages.overlay.pageNumbers]] očísluje stránky.
- [[icon:PanelTop]] [[ui:pages.overlay.headerFooter]] napíše text do horní nebo dolní části stránek.

Zvolte text, jeho velikost a umístění a také stránky (prázdné pole znamená všechny), potom zvolte [[ui:pages.overlay.apply]]. Tyto funkce mění otevřený dokument: [[shortcut:undo]] je vrátí, [[shortcut:save]] je zachová.

# Převod {#convert}

V panelu nástrojů ([[icon:PenTool]] [[ui:toolbar.tools]]) v části [[ui:convert.section]]:

- [[icon:FileImage]] [[ui:convert.image.label]]: stránky jako obrázky PNG nebo JPG.
- [[icon:FileText]] [[ui:convert.text.label]]: text dokumentu jako textový soubor.
- [[icon:FileType]] [[ui:convert.word.label]]: soubor Wordu (.docx) k úpravám.
- [[icon:Images]] [[ui:convert.images.label]]: PDF složené z obrázků, jeden na stránku.
- [[icon:FileInput]] [[ui:convert.wordToPdf.label]]: PDF ze souboru Wordu. K tomu je v počítači potřeba Microsoft Word nebo LibreOffice.

Poslední dvě funkce jsou k dispozici i na úvodní obrazovce, když není otevřený žádný dokument. Každý převod uloží nový soubor; otevřený dokument se nemění.

# Tisk {#print}

1. Stiskněte [[shortcut:print]] nebo klikněte na [[icon:Printer]] [[ui:toolbar.print]]. Ve velmi úzkém okně je příkaz [[ui:toolbar.print]] v nabídce [[icon:Ellipsis]] [[ui:toolbar.more]].
2. Zvolte možnosti [[ui:printing.printer]], [[ui:printing.copies]] a [[ui:printing.range]].
3. Zkontrolujte [[ui:printing.preview]] a potom zvolte [[ui:printing.print]].

## Možnosti

- [[ui:printing.parity]], [[ui:printing.paper]], [[ui:printing.orientation]].
- [[ui:printing.scale]]: [[ui:printing.scales.fit]], [[ui:printing.scales.actual]] nebo procenta.
- [[ui:printing.layout]] a [[ui:printing.booklet]] pro tisk více stránek na jeden list nebo pro skládání brožury.
- [[ui:printing.duplex]] a [[ui:printing.color]], pokud to tiskárna umí.
- [[ui:printing.parts]]: dokument s poznámkami, jen dokument, nebo jen pole formuláře.

[[ui:printing.systemDialog]] místo toho tiskne přes obvyklé dialogové okno Windows; [[ui:printing.preferences]] otevře vlastní nastavení tiskárny. Výchozí volby dialogového okna nastavíte v [[settings:print|nastavení tisku]].

> S volbou [[ui:printing.systemDialog]] můžete zvolit i tiskárnu, která zapisuje soubor, například Microsoft Print to PDF. Taková tiskárna se na název souboru ptá sama: nikdy nevybírejte otevřený dokument, jinak ho nahradí jeho vytištěný obraz, ve kterém už text, poznámky ani pole formuláře nepůjde vybrat ani změnit.

# Čtení nahlas {#read-aloud}

Program umí dokument číst nahlas hlasy Windows, bez internetu.

1. Přejděte na stránku, od které se má číst, nebo vyberte text, který se má přečíst.
2. Klikněte na panelu nástrojů na [[icon:Volume2]] [[ui:speech.readAloud]] nebo stiskněte [[shortcut:readAloud]].
3. Právě čtená věta se zvýrazní a zobrazení ji sleduje ze stránky na stránku.

- Panel dole čtení pozastaví a obnoví ([[shortcut:readAloudPause]]), zastaví ([[shortcut:readAloudStop]]) a mění rychlost.
- Hlas se volí podle jazyka dokumentu. Pokud chcete zvolit jiný, otevřete [[settings:view|nastavení zobrazení]].
- Pokud systém Windows nemá vůbec žádný hlas, program vás na to upozorní a jeho tlačítko otevře stránku Windows, kde se hlasy přidávají. Pokud žádný hlas nemluví jazykem dokumentu, přečte ho jiný hlas; postup přidání hlasu najdete v části [[page:faq|Otázky a odpovědi]].

> Dokument, jehož vlastník nepovoluje kopírování ani usnadnění přístupu, nelze číst nahlas.

# Obnovení změn {#recovery}

Během práce program ukládá vaše neuložené změny stranou. Pokud se neočekávaně ukončí, při dalším spuštění zobrazí okno [[ui:recovery.title]]:

- [[ui:recovery.restore]] znovu otevře dokument s vašimi změnami. Pokud je chcete zachovat, dokument uložte.
- [[ui:recovery.discard]] změny zahodí; [[ui:recovery.discardAll]] zahodí všechny.
- [[ui:recovery.later]] se zeptá znovu při dalším spuštění.

Nastavuje se to v [[settings:saving|nastavení ukládání]] v části [[ui:settings.saving.autoRecovery]].

> Změny lze obnovit jen do stejného, nezměněného souboru. Dokumenty chráněné heslem se nikdy nezaznamenávají, takže jejich změny nelze obnovit: ukládejte je často.

## Kdy se nic nezaznamenává

V těchto případech se změny nezaznamenávají a po selhání je nelze obnovit, proto ukládejte často:

- když je volba [[ui:settings.saving.autoRecovery]] vypnutá;
- u dokumentů chráněných heslem;
- když jiný program změnil soubor poté, co byl otevřen zde;
- když bylo obnovení zapnuto ve chvíli, kdy dokument už měl neuložené změny: zaznamenávání začne při příštím uložení;
- když záznam jednoho dokumentu velmi naroste (například po vložení mnoha stránek z velkých souborů) nebo se už uchovávají změny 100 dokumentů: zaznamenávání se zastaví, dokud dokument neuložíte.

# Nastavení {#settings}

Nastavení otevřete tlačítkem [[icon:Settings]] [[ui:settings.title]] nebo zkratkou [[shortcut:settings]]. Změna se projeví okamžitě. Každá karta má vlastní tlačítko [[ui:settings.reset]].

- [[settings:general|Obecné]]: jazyk, motiv, opětovné otevření posledních dokumentů a výchozí program pro PDF.
- [[settings:view|Zobrazení]]: výchozí přiblížení a rozložení, postranní panel, posouvání a režim čtení.
- [[settings:saving|Ukládání]]: zda [[shortcut:save]] přepíše soubor, nebo se zeptá kam, a obnovení změn.
- [[settings:notes|Poznámky a podpisy]]: jméno autora, barvy nových poznámek a uložené podpisy.
- [[settings:print|Tisk]]: volby, se kterými se otevírá dialogové okno tisku.
- [[settings:shortcuts|Klávesové zkratky]] a [[settings:about|O programu]]. Karta O programu zobrazuje verzi a licence a odkaz na [[ui:about.sourceCode]] programu, který se otevře ve webovém prohlížeči.

# Otázky a odpovědi {#faq}

## Zobrazí se moje poznámky v programu Adobe Reader?

Ano. Poznámky, označení, kresby a podpisy se do PDF ukládají jako standardní anotace, které Adobe Reader i jiné programy pro PDF zobrazují. Nejprve dokument uložte zkratkou [[shortcut:save]].

## Proč soubor Wordu vypadá trochu jinak?

PDF zaznamenává, kde na stránce stojí každé písmeno; soubor Wordu zaznamenává odstavce, kterými text plyne. Převod odstavce znovu sestaví, takže stránky s více sloupci, tabulkami nebo plovoucími obrázky nemusí být zachovány přesně.

## Jak nastavit tento program jako výchozí program pro PDF?

Otevřete [[settings:general|obecné nastavení]] a v části [[ui:settings.general.defaultApp]] zvolte [[ui:settings.general.defaultAppButton]]. Systém Windows pak otevře stránku, kde zvolíte, který program otevírá soubory PDF.

## Jak program odinstaluji?

Otevřete [[settings:general|obecné nastavení]] a úplně dole zvolte [[ui:uninstall.button]]. Program se zeptá na neuložené změny a zavře se, potom se otevře odinstalační program; dokud to v něm nepotvrdíte, nic se neodebere. Pokud jste program nainstalovali z Microsoft Storu, tlačítko se jmenuje [[ui:uninstall.openApps]]: otevře se seznam nainstalovaných aplikací systému Windows, kde program najdete a zvolíte Odinstalovat.

Vaše dokumenty se nikdy neodstraní. Odinstalační program odstraní nastavení a uložené podpisy, jen pokud o to požádáte. U verze ze Storu je systém Windows odstraní spolu s programem.

## Proč můj formulář nepočítá?

Některé formuláře sčítají pole pomocí skriptů uvnitř PDF. Program z bezpečnostních důvodů nespouští žádné skripty v souborech PDF, takže taková pole si ponechají hodnotu uloženou v souboru. Vyplňte je sami, nebo použijte program, který skripty formulářů spouští.

## Jak přidat hlas pro jiný jazyk?

1. Otevřete Nastavení Windows, potom Čas a jazyk a potom Řeč.
2. U hlasů zvolte Přidat hlasy a potom požadovaný jazyk.
3. Po instalaci ho zvolte v [[settings:view|nastavení zobrazení]]. Pokud ještě není v seznamu, restartujte program.

## Potřebuji internet, odesílají se moje soubory někam?

Ne. Program funguje bez internetu a nic neodesílá: žádné dokumenty ani údaje o používání. Ve webovém prohlížeči se otevřou jen odkazy, na které sami kliknete, například stránka pro stažení LibreOffice.

## Jak mohu program ohodnotit?

Otevřete v nastavení kartu [[settings:about|O programu]] a zvolte [[ui:about.rate]]. Microsoft Store otevře stránku programu, kde můžete udělit hvězdičky a napsat recenzi. Program sám o hodnocení nikdy nežádá.

# Klávesové zkratky {#shortcuts}

Všechny příkazy, které mají klávesu, skupinu po skupině. Stejný seznam najdete v [[settings:shortcuts|nastavení klávesových zkratek]].
