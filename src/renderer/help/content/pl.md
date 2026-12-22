# Pierwsze kroki {#start}

Ten program otwiera, wyświetla, opatruje adnotacjami, wypełnia, podpisuje i drukuje pliki PDF. Działa w całości na tym komputerze: nie potrzebuje połączenia z Internetem i niczego nigdzie nie wysyła.

## Okno

- Pasek narzędzi u góry zawiera najczęściej używane polecenia. Wskaż przycisk, aby zobaczyć jego nazwę i skrót klawiaturowy.
- Każdy otwarty dokument ma kartę nad paskiem narzędzi. Kliknij kartę, aby wyświetlić jej dokument; [[shortcut:nextTab]] i [[shortcut:prevTab]] przechodzą między kartami.
- [[icon:PanelLeft]] [[ui:toolbar.toggleSidebar]] ([[shortcut:toggleSidebar]]) pokazuje pasek boczny ze stronami, spisem treści dokumentu i Twoimi zakładkami.
- [[icon:PenTool]] [[ui:toolbar.tools]] otwiera panel narzędzi po prawej stronie: notatki, rysowanie, podpisy, narzędzia stron i konwersje.
- [[icon:Settings]] [[ui:settings.title]] ([[shortcut:settings]]) zmienia wygląd i działanie programu.
- [[icon:CircleHelp]] [[ui:help.title]] otwiera tę pomoc, polecenie [[ui:tour.show]] (krótki przewodnik z pierwszego uruchomienia) i polecenie [[ui:report.menu]], które przygotowuje raport o problemie do skopiowania lub zapisania; program niczego nie wysyła.

## Pierwsze czynności

1. Otwórz plik PDF za pomocą przycisku [[icon:FolderOpen]] [[ui:toolbar.open]] lub skrótu [[shortcut:open]]. Zobacz [[page:open|Otwieranie dokumentów]].
2. Przechodź między stronami za pomocą kółka myszy lub wpisz numer strony w polu na pasku narzędzi (skrót [[shortcut:goToPage]] przenosi do tego pola); w widoku pojedynczej strony skróty [[shortcut:nextPage]] i [[shortcut:prevPage]] przewracają strony.
3. Dodaj notatki lub podpis za pomocą przycisku [[icon:PenTool]] [[ui:toolbar.tools]]. Zobacz [[page:notes|Notatki i oznaczenia]].
4. Zapisz zmiany przyciskiem [[icon:Save]] [[ui:settings.shortcuts.commands.save]] lub skrótem [[shortcut:save]]. Jeśli plik został otwarty z listy ostatnich plików albo przeciągnięty do okna, przy pierwszym zapisie program zapyta, gdzie go zapisać.

> Naciśnij [[shortcut:help]] w dowolnej chwili, aby otworzyć tę pomoc. Jej pole wyszukiwania znajduje każdą stronę, na której występuje dane słowo.

## Zapisywanie

- [[icon:Save]] [[ui:settings.shortcuts.commands.save]] ([[shortcut:save]]) na pasku narzędzi zapisuje dokument. Przycisk jest wyszarzony, dopóki nie ma nic do zapisania.
- [[icon:SavePen]] [[ui:settings.shortcuts.commands.saveAs]] ([[shortcut:saveAs]]) zapisuje dokument pod inną nazwą lub w innym folderze.
- W wąskim oknie polecenie [[ui:settings.shortcuts.commands.saveAs]] jest w menu [[icon:Ellipsis]] [[ui:toolbar.more]]; w bardzo wąskim oknie jest tam też [[ui:toolbar.print]].
- W [[settings:saving|ustawieniach zapisywania]] wybierasz, czy skrót [[shortcut:save]] zastępuje plik, czy za każdym razem pyta o miejsce zapisu. Jeśli pyta za każdym razem, przycisk [[ui:settings.shortcuts.commands.save]] nigdy nie jest wyszarzony.

# Otwieranie dokumentów {#open}

## Otwieranie pliku

- Kliknij [[icon:FolderOpen]] [[ui:toolbar.open]] na pasku narzędzi lub naciśnij [[shortcut:open]], a następnie wybierz jeden lub więcej plików PDF.
- Możesz też przeciągnąć pliki PDF z Eksploratora plików do okna.
- Gdy żaden dokument nie jest otwarty, ekran startowy pokazuje przycisk [[ui:welcome.open]] oraz ostatnio otwierane pliki w sekcji [[ui:welcome.recent]]. Kliknij plik, aby otworzyć go ponownie; [[icon:X]] [[ui:welcome.remove]] usuwa go z listy.
- Aby otwierać pliki PDF z Eksploratora plików dwukrotnym kliknięciem, ustaw ten program jako domyślny program do plików PDF: zobacz [[page:faq|Pytania i odpowiedzi]].

## Karty

Każdy dokument otwiera się na osobnej karcie. Zamknij kartę za pomocą jej przycisku [[icon:X]] lub skrótu [[shortcut:closeTab]]. Jeśli dokument zawiera niezapisane zmiany, program najpierw zapyta, czy je zapisać.

Kliknij kartę prawym przyciskiem myszy lub naciśnij na niej Shift+F10, aby zobaczyć dwa dodatkowe polecenia: [[ui:convert.showInFolder]] pokazuje plik w Eksploratorze plików, a [[ui:tabs.copyPath]] kopiuje pełną ścieżkę pliku do schowka. Dla pliku w udziale sieciowym dostępne jest tylko polecenie [[ui:tabs.copyPath]].

## Dokumenty chronione hasłem

Dokument, którego otwarcie wymaga hasła, prosi o nie przed wyświetleniem. Wpisz hasło i wybierz [[ui:password.ok]]. Hasło jest przechowywane tylko do zamknięcia karty.

> Niektóre dokumenty ograniczają dozwolone operacje: drukowanie, kopiowanie tekstu, dodawanie notatek, wypełnianie formularzy lub zmienianie stron. Program przestrzega tych ograniczeń i informuje, gdy coś jest niedozwolone.

## Uszkodzone pliki

Jeśli plik jest uszkodzony, program próbuje go naprawić, aby go otworzyć, i informuje o tym. Aby zachować naprawiony dokument, zapisz go pod nową nazwą za pomocą skrótu [[shortcut:saveAs]].

# Wyświetlanie stron {#view}

## Powiększenie

- [[icon:ZoomIn]] [[ui:toolbar.zoomIn]] ([[shortcut:zoomIn]]) i [[icon:ZoomOut]] [[ui:toolbar.zoomOut]] ([[shortcut:zoomOut]]) powiększają lub pomniejszają strony. Można też użyć klawisza Ctrl i kółka myszy.
- Menu powiększenia między nimi oferuje opcje [[ui:toolbar.fitPage]] ([[shortcut:fitPage]]), [[ui:toolbar.fitWidth]] ([[shortcut:fitWidth]]) oraz rozmiary od 50% do 400%. [[shortcut:zoomReset]] pokazuje strony w rzeczywistym rozmiarze.

## Układ stron

Menu [[ui:toolbar.viewMode]] określa sposób rozmieszczenia stron:

- [[icon:File]] [[ui:toolbar.viewSingle]]: jedna strona naraz; [[shortcut:nextPage]] i [[shortcut:prevPage]] przewracają strony.
- [[icon:StretchVertical]] [[ui:toolbar.viewContinuous]]: strony jedna pod drugą.
- [[icon:BookOpen]] [[ui:toolbar.viewTwoPage]]: dwie strony obok siebie, jak w otwartej książce.

[[shortcut:firstPage]] i [[shortcut:lastPage]] przechodzą do pierwszej i ostatniej strony. Skrót [[shortcut:goToPage]] umieszcza kursor w polu numeru strony na pasku narzędzi: wpisz numer i naciśnij Enter.

## Obracanie widoku

[[icon:RotateCw]] [[ui:toolbar.rotate]] ([[shortcut:rotateView]]) obraca strony o ćwierć obrotu na potrzeby czytania. Nie zmienia to pliku; aby obrócić strony w pliku, zobacz [[page:pages|Porządkowanie stron]].

## Pełny ekran i prezentacja

- [[icon:Maximize]] [[ui:toolbar.fullscreen]] ([[shortcut:fullscreen]]) ukrywa ramkę okna. [[shortcut:exitFullscreen]] zamyka ten tryb.
- [[shortcut:presentation]] rozpoczyna prezentację: jedna strona wypełnia ekran, bez pasków. Spacja i [[shortcut:nextPage]] przechodzą dalej, Backspace i [[shortcut:prevPage]] cofają, [[shortcut:exitFullscreen]] kończy prezentację.

## Tryby czytania

Menu [[ui:toolbar.viewMode]] zmienia też kolory stron, aby ułatwić czytanie. Zmieniają się tylko strony na ekranie: wyróżnienia wyszukiwania, pola formularzy, wydruki i zapisane pliki pozostają bez zmian.

- [[ui:toolbar.readingNormal]]: strony w oryginalnej postaci.
- [[ui:toolbar.readingNight]]: ciemne strony z jasnym tekstem, do czytania w ciemności.
- [[ui:toolbar.readingSepia]]: ciepłe kolory przypominające papier.
- [[ui:toolbar.readingContrast]]: tylko dwa wyraziste kolory. Wybierz je w [[settings:view|ustawieniach widoku]] w sekcji [[ui:settings.view.contrastColors]].

## Dwa dokumenty obok siebie

[[icon:Columns2]] [[ui:split.menu]] pokazuje inny otwarty dokument obok aktywnego. Wybierz go z menu lub wybierz [[ui:split.openOther]], aby otworzyć dla niego plik.

- Każda część widoku przewija się i powiększa niezależnie. Kliknij część widoku, aby jej dokument stał się aktywny: pasek narzędzi, pasek boczny, wyszukiwanie i narzędzia działają na nim.
- [[ui:split.swap]] zamienia obie części widoku; [[ui:split.close]] ponownie pokazuje jeden dokument.
- W wąskim oknie te polecenia znajdują się w menu [[icon:Ellipsis]] [[ui:toolbar.more]].

# Wyszukiwanie {#search}

1. Naciśnij [[shortcut:find]] lub kliknij [[icon:Search]] [[ui:toolbar.search]].
2. Wpisz szukany tekst. Wyszukiwanie rozpoczyna się podczas pisania, a każde wystąpienie jest wyróżniane na stronach.
3. Enter lub [[icon:ChevronDown]] [[ui:search.next]] przechodzi do następnego wystąpienia, Shift+Enter lub [[icon:ChevronUp]] [[ui:search.prev]] do poprzedniego. Licznik pokazuje, które wystąpienie jest bieżące.

- [[ui:search.caseSensitive]] znajduje tylko wystąpienia z takimi samymi wielkimi i małymi literami.
- [[shortcut:exitFullscreen]] lub [[icon:X]] [[ui:search.close]] zamyka wyszukiwanie.

> Zeskanowany dokument składa się z obrazów stron: jego tekstu nie można wyszukiwać ani kopiować.

# Zaznaczanie i kopiowanie tekstu {#select-copy}

- Przeciągnij myszą po tekście, aby go zaznaczyć, a następnie naciśnij Ctrl+C, aby go skopiować.
- [[shortcut:selectAll]] zaznacza cały tekst dokumentu; Ctrl+C kopiuje wtedy tekst wszystkich stron, także tych, których jeszcze nie oglądano.
- Jeśli używasz innego narzędzia, przed przeciągnięciem po tekście wybierz [[icon:MousePointer2]] [[ui:tools.select]] w panelu narzędzi.

> Z dokumentu, którego właściciel nie zezwala na kopiowanie, nie można kopiować; program o tym informuje.

Aby zapisać cały tekst w pliku, zobacz [[page:convert|Konwertowanie]].

# Notatki i oznaczenia {#notes}

Kliknij [[icon:PenTool]] [[ui:toolbar.tools]], aby otworzyć panel narzędzi. Wybierz narzędzie; [[icon:MousePointer2]] [[ui:tools.select]] przywraca zaznaczanie. Gdy narzędzie jest wybrane, małe pole obok panelu oferuje jego kolor, grubość lub rozmiar czcionki.

## Oznaczanie tekstu

1. Wybierz [[icon:Highlighter]] [[ui:tools.highlight]], [[icon:Underline]] [[ui:tools.underline]] lub [[icon:Strikethrough]] [[ui:tools.strikeout]].
2. Przeciągnij po tekście, który chcesz oznaczyć.

## Komentarze i tekst

- [[icon:StickyNote]] [[ui:tools.note]]: kliknij stronę, aby dodać karteczkę, a następnie wpisz komentarz.
- [[icon:Type]] [[ui:tools.freetext]]: kliknij stronę i wpisz tekst, który będzie widoczny bezpośrednio na stronie.

> Tekst chiński, japoński lub koreański bez spacji pozostaje w polu tekstowym w jednym wierszu i jest obcinany na krawędzi pola, także w zapisanym pliku i na wydruku: naciśnij Enter tam, gdzie ma się zacząć nowy wiersz. Tekst chiński w polach tekstowych i polach formularzy jest zapisywany czcionką Microsoft YaHei systemu Windows; jeśli system Windows jej nie ma (niektóre wydania), czcionka nie jest osadzana w pliku, a inne programy pokazują tekst tylko wtedy, gdy mają chińską czcionkę. Tekst japoński i koreański w polach tekstowych i polach formularzy jest zapisywany bez czcionki: na komputerze lub telefonie bez odpowiedniej czcionki może wyglądać inaczej albo w ogóle się nie pojawić.

## Rysowanie

- [[icon:Pen]] [[ui:tools.pen]] rysuje odręcznie; [[icon:Eraser]] [[ui:tools.eraser]] usuwa to, co narysowano piórem.
- [[icon:Square]] [[ui:tools.rect]], [[icon:Circle]] [[ui:tools.ellipse]], [[icon:Minus]] [[ui:tools.line]] i [[icon:MoveUpRight]] [[ui:tools.arrow]] rysują kształty. Przytrzymaj Shift, aby kształt był kwadratowy lub okrągły albo aby linia zmieniała kierunek co 45°.

## Zmienianie notatki

Za pomocą narzędzia [[icon:MousePointer2]] [[ui:tools.select]] kliknij notatkę, aby ją zaznaczyć. Przeciągnij ją, aby ją przenieść; klawisze strzałek przesuwają ją nieznacznie. Pasek nad nią zmienia jej kolor, [[icon:MessageSquare]] [[ui:annot.comment]] pokazuje jej komentarz, a [[icon:Trash2]] [[ui:annot.delete]] ([[shortcut:deleteSelection]]) ją usuwa.

- [[icon:Undo2]] [[ui:tools.undo]] ([[shortcut:undo]]) i [[icon:Redo2]] [[ui:tools.redo]] ([[shortcut:redo]]) cofają zmianę lub wykonują ją ponownie.
- Zapisz za pomocą skrótu [[shortcut:save]]. Notatki są zapisywane w pliku PDF jako standardowe adnotacje, więc pokazują je również inne programy do plików PDF.
- Nazwę autora zapisywaną w notatkach ustawia się w [[settings:notes|ustawieniach notatek i podpisów]].

# Podpisywanie {#signature}

1. Otwórz [[icon:PenTool]] [[ui:toolbar.tools]] i wybierz [[icon:Signature]] [[ui:tools.signature]].
2. Wybierz zapisany podpis lub utwórz nowy: narysuj go myszą lub piórem ([[ui:signature.draw]]) albo użyj opcji [[ui:signature.fromImage]] (zdjęcie lub skan; [[ui:signature.removeWhite]] zachowuje tylko atrament).
3. Wybierz [[ui:signature.saveAndUse]].
4. Kliknij miejsce na stronie, w którym ma się znaleźć podpis. Przeciągnij go lub jego narożniki, aby go przenieść lub zmienić jego rozmiar.
5. Zapisz dokument za pomocą skrótu [[shortcut:save]].

- [[icon:ImagePlus]] [[ui:tools.image]] umieszcza obraz (PNG lub JPEG) w ten sam sposób.
- Zapisane podpisy pozostają tylko na tym komputerze. Można je usunąć w oknie podpisu lub w [[settings:notes|ustawieniach notatek i podpisów]].

> Ten podpis jest obrazem Twojego odręcznego podpisu. Nie jest to podpis cyfrowy (oparty na certyfikacie).

# Wypełnianie formularzy {#forms}

- Kliknij pole formularza i zacznij pisać. Pola wyboru i przyciski opcji zaznacza się kliknięciem; listy otwierają się po kliknięciu.
- Tab przechodzi do następnego pola, Shift+Tab do poprzedniego, także na kolejnych stronach.
- Zapisz wypełniony formularz za pomocą skrótu [[shortcut:save]] lub jego kopię za pomocą skrótu [[shortcut:saveAs]].
- Aby wydrukować na papierowym formularzu tylko to, co wypełniono, wybierz w oknie drukowania opcję [[ui:printing.partsOf.forms]] w sekcji [[ui:printing.parts]].

> Program nie uruchamia skryptów zawartych w plikach PDF, więc pola, które formularz oblicza samodzielnie, zachowują wartość zapisaną w pliku. Zobacz [[page:faq|Pytania i odpowiedzi]].

# Zakładki i spis treści {#bookmarks}

## Twoje zakładki

- Naciśnij [[shortcut:addBookmark]], aby dodać zakładkę do bieżącej strony.
- Zakładki są wyświetlane na pasku bocznym w sekcji [[ui:sidebar.bookmarks]]. Kliknij zakładkę, aby przejść do jej strony.
- Kliknij zakładkę dwukrotnie lub naciśnij F2, aby zmienić jej nazwę; [[icon:X]] ją usuwa.

> Zakładki są przechowywane przez program na tym komputerze, a nie w pliku PDF.

## Spis treści dokumentu

Jeśli dokument ma spis treści, pasek boczny pokazuje go w sekcji [[ui:sidebar.outline]]. Kliknij pozycję, aby do niej przejść.

# Eksportowanie notatek {#export-notes}

1. Otwórz [[icon:PenTool]] [[ui:toolbar.tools]].
2. Kliknij [[icon:FileDown]] [[ui:tools.exportNotes]].
3. Wybierz [[ui:export.asText]] lub [[ui:export.asPdf]], a następnie miejsce zapisu.

Lista zawiera każdą notatkę i każdy komentarz wraz ze stroną, rodzajem, autorem i datą.

# Porządkowanie stron {#pages}

Otwórz pasek boczny ([[shortcut:toggleSidebar]]) i wybierz [[ui:sidebar.pages]]. Miniatury pokazują wszystkie strony.

- Kliknij stronę, aby ją zaznaczyć; Ctrl+kliknięcie i Shift+kliknięcie zaznaczają kolejne. Strzałki w górę i w dół przechodzą po liście.
- Przeciągnij zaznaczone strony, aby je przenieść, lub naciśnij Ctrl+strzałka w górę i Ctrl+strzałka w dół.
- Przyciski nad miniaturami działają na zaznaczonych stronach: [[icon:RotateCcw]] [[ui:pages.rotateLeft]], [[icon:RotateCw]] [[ui:pages.rotateRight]], [[icon:Trash2]] [[ui:pages.delete]], [[icon:FilePlus]] [[ui:pages.insertBlank]], [[icon:FileInput]] [[ui:pages.insertFile]] i [[icon:FileOutput]] [[ui:pages.extract.label]].
- Kliknij miniaturę prawym przyciskiem myszy, aby uzyskać te same polecenia. Delete usuwa zaznaczone strony; Ctrl+A zaznacza wszystkie strony.
- Panel narzędzi zawiera te same narzędzia stron w sekcji [[ui:pages.section]].

[[shortcut:undo]] cofa zmianę. Zapisz za pomocą skrótu [[shortcut:save]], aby zachować nową kolejność.

> [[ui:pages.extract.label]] zapisuje wybrane strony jako nowy plik i pozostawia dokument bez zmian.

# Scalanie i dzielenie {#merge-split}

## Scalanie plików

1. Otwórz [[icon:PenTool]] [[ui:toolbar.tools]] i kliknij [[icon:Combine]] [[ui:pages.merge.label]].
2. [[ui:pages.merge.add]] dodaje pliki PDF do listy; [[ui:pages.merge.up]], [[ui:pages.merge.down]] i [[ui:pages.merge.remove]] porządkują ją.
3. Wybierz [[ui:pages.merge.run]] i miejsce zapisu nowego pliku.

Gdy żaden dokument nie jest otwarty, polecenie [[icon:Combine]] [[ui:pages.merge.label]] jest dostępne także na ekranie startowym. Lista jest wtedy na początku pusta, a po zapisaniu nowego pliku komunikat proponuje jego otwarcie.

## Dzielenie dokumentu

1. Kliknij [[icon:Split]] [[ui:pages.split.label]] w panelu narzędzi.
2. Wybierz [[ui:pages.split.byRanges]], [[ui:pages.split.every]] lub [[ui:pages.split.chunks]].
3. Wybierz [[ui:pages.split.run]] i folder na nowe pliki.

> Obie operacje tworzą nowe pliki; otwarty dokument się nie zmienia.

# Kompresja, hasło, znak wodny {#tools}

Te funkcje znajdują się w panelu narzędzi ([[icon:PenTool]] [[ui:toolbar.tools]]), w sekcji [[ui:pages.section]].

## Kompresowanie

[[icon:Shrink]] [[ui:pages.compress.label]] zapisuje mniejszą kopię dokumentu. Wybierz poziom: niski pozostawia obrazy bez zmian, wysoki tworzy najmniejszy plik.

## Hasło

[[icon:KeyRound]] [[ui:pages.protect.label]] zapisuje kopię z hasłem lub bez hasła.

- [[ui:pages.protect.userPassword]] jest wymagane przed otwarciem dokumentu.
- [[ui:pages.protect.ownerPassword]] chroni to, co jest dozwolone w sekcji [[ui:pages.protect.allow]]: drukowanie, kopiowanie tekstu, dodawanie notatek, wypełnianie formularzy i zmienianie stron.

## Znak wodny, numery stron, nagłówek i stopka

- [[icon:Droplet]] [[ui:pages.overlay.watermark]] umieszcza tekst w poprzek stron.
- [[icon:Hash]] [[ui:pages.overlay.pageNumbers]] numeruje strony.
- [[icon:PanelTop]] [[ui:pages.overlay.headerFooter]] umieszcza tekst u góry lub u dołu stron.

Wybierz tekst, jego rozmiar i miejsce oraz strony (puste pole oznacza wszystkie), a następnie [[ui:pages.overlay.apply]]. Te funkcje zmieniają otwarty dokument: [[shortcut:undo]] cofa zmiany, [[shortcut:save]] je zachowuje.

# Konwertowanie {#convert}

W panelu narzędzi ([[icon:PenTool]] [[ui:toolbar.tools]]), w sekcji [[ui:convert.section]]:

- [[icon:FileImage]] [[ui:convert.image.label]]: strony jako obrazy PNG lub JPG.
- [[icon:FileText]] [[ui:convert.text.label]]: tekst dokumentu jako plik tekstowy.
- [[icon:FileType]] [[ui:convert.word.label]]: plik Word (.docx) do edycji.
- [[icon:Images]] [[ui:convert.images.label]]: plik PDF utworzony z obrazów, po jednym na stronę.
- [[icon:FileInput]] [[ui:convert.wordToPdf.label]]: plik PDF utworzony z pliku Word. Wymaga to programu Microsoft Word lub pakietu LibreOffice na komputerze.

Dwie ostatnie funkcje są dostępne także na ekranie startowym, gdy żaden dokument nie jest otwarty. Każda konwersja zapisuje nowy plik; otwarty dokument się nie zmienia.

# Drukowanie {#print}

1. Naciśnij [[shortcut:print]] lub kliknij [[icon:Printer]] [[ui:toolbar.print]]. W bardzo wąskim oknie polecenie [[ui:toolbar.print]] jest w menu [[icon:Ellipsis]] [[ui:toolbar.more]].
2. Wybierz opcje [[ui:printing.printer]], [[ui:printing.copies]] i [[ui:printing.range]].
3. Sprawdź [[ui:printing.preview]], a następnie wybierz [[ui:printing.print]].

## Opcje

- [[ui:printing.parity]], [[ui:printing.paper]], [[ui:printing.orientation]].
- [[ui:printing.scale]]: [[ui:printing.scales.fit]], [[ui:printing.scales.actual]] lub wartość procentowa.
- [[ui:printing.layout]] i [[ui:printing.booklet]], aby wydrukować więcej stron na jednym arkuszu lub złożyć broszurę.
- [[ui:printing.duplex]] i [[ui:printing.color]], jeśli drukarka to obsługuje.
- [[ui:printing.parts]]: dokument z notatkami, tylko dokument lub tylko pola formularza.

[[ui:printing.systemDialog]] drukuje zamiast tego za pomocą zwykłego okna systemu Windows; [[ui:printing.preferences]] otwiera własne ustawienia drukarki. Domyślne opcje okna drukowania ustawia się w [[settings:print|ustawieniach drukowania]].

> W opcji [[ui:printing.systemDialog]] można też wybrać drukarkę, która zapisuje plik, na przykład Microsoft Print to PDF. Taka drukarka sama pyta o nazwę pliku: nigdy nie wybieraj otwartego dokumentu, bo zostanie zastąpiony obrazem wydruku, w którym tekstu, notatek i pól formularza nie da się już zaznaczyć ani zmienić.

# Czytanie na głos {#read-aloud}

Program może czytać dokument na głos za pomocą głosów systemu Windows, bez Internetu.

1. Przejdź do strony, od której ma się rozpocząć czytanie, lub zaznacz tekst do przeczytania.
2. Kliknij [[icon:Volume2]] [[ui:speech.readAloud]] na pasku narzędzi lub naciśnij [[shortcut:readAloud]].
3. Czytane zdanie jest wyróżniane, a widok podąża za nim ze strony na stronę.

- Pasek u dołu wstrzymuje i wznawia czytanie ([[shortcut:readAloudPause]]), zatrzymuje je ([[shortcut:readAloudStop]]) i zmienia szybkość.
- Głos jest wybierany według języka dokumentu. Aby wybrać inny, otwórz [[settings:view|ustawienia widoku]].
- Jeśli w systemie Windows nie ma żadnego głosu, program o tym informuje, a jego przycisk otwiera stronę systemu Windows, na której dodaje się głosy. Jeśli żaden głos nie obsługuje języka dokumentu, czyta go inny głos; aby dodać odpowiedni, zobacz [[page:faq|Pytania i odpowiedzi]].

> Dokumentu, którego właściciel nie zezwala ani na kopiowanie, ani na ułatwienia dostępu, nie można czytać na głos.

# Odzyskiwanie zmian {#recovery}

Podczas pracy program przechowuje niezapisane zmiany na boku. Jeśli zostanie nieoczekiwanie zamknięty, przy następnym uruchomieniu wyświetli okno [[ui:recovery.title]]:

- [[ui:recovery.restore]] ponownie otwiera dokument z Twoimi zmianami. Zapisz go, aby je zachować.
- [[ui:recovery.discard]] odrzuca zmiany; [[ui:recovery.discardAll]] odrzuca wszystkie.
- [[ui:recovery.later]] ponawia pytanie przy następnym uruchomieniu.

Ustawia się to w [[settings:saving|ustawieniach zapisywania]] w opcji [[ui:settings.saving.autoRecovery]].

> Zmiany można przywrócić tylko w tym samym, niezmienionym pliku. Dokumenty chronione hasłem nigdy nie są rejestrowane, więc ich zmian nie da się odzyskać: zapisuj je często.

## Kiedy nic nie jest rejestrowane

W tych przypadkach zmiany nie są rejestrowane i nie można ich przywrócić po awarii, więc zapisuj często:

- gdy opcja [[ui:settings.saving.autoRecovery]] jest wyłączona;
- w dokumentach chronionych hasłem;
- gdy inny program zmienił plik po otwarciu go tutaj;
- gdy odzyskiwanie włączono, kiedy dokument miał już niezapisane zmiany: rejestrowanie zaczyna się przy następnym zapisie;
- gdy zapis zmian jednego dokumentu bardzo się rozrośnie (na przykład po wstawieniu wielu stron z dużych plików) lub przechowywane są już zmiany 100 dokumentów: rejestrowanie zatrzymuje się do zapisania dokumentu.

# Ustawienia {#settings}

Otwórz ustawienia za pomocą przycisku [[icon:Settings]] [[ui:settings.title]] lub skrótu [[shortcut:settings]]. Zmiana obowiązuje od razu. Każda karta ma własny przycisk [[ui:settings.reset]].

- [[settings:general|Ogólne]]: język, motyw, ponowne otwieranie ostatnich dokumentów i domyślny program do plików PDF.
- [[settings:view|Widok]]: domyślne powiększenie i układ, pasek boczny, przewijanie i tryb czytania.
- [[settings:saving|Zapisywanie]]: czy [[shortcut:save]] zastępuje plik, czy pyta o miejsce zapisu, oraz odzyskiwanie zmian.
- [[settings:notes|Notatki i podpisy]]: nazwa autora, kolory nowych notatek i zapisane podpisy.
- [[settings:print|Drukowanie]]: opcje, z którymi otwiera się okno drukowania.
- [[settings:shortcuts|Skróty klawiaturowe]] i [[settings:about|Informacje]]. Karta Informacje pokazuje wersję i licencje oraz link do strony [[ui:about.sourceCode]] programu, która otwiera się w przeglądarce internetowej.

# Pytania i odpowiedzi {#faq}

## Czy moje notatki będą widoczne w programie Adobe Reader?

Tak. Notatki, oznaczenia, rysunki i podpisy są zapisywane w pliku PDF jako standardowe adnotacje, które pokazują Adobe Reader i inne programy do plików PDF. Najpierw zapisz dokument za pomocą skrótu [[shortcut:save]].

## Dlaczego plik Word wygląda nieco inaczej?

Plik PDF zapisuje położenie każdej litery na stronie; plik Word zapisuje akapity, w których tekst płynie. Konwersja odtwarza akapity, więc strony z kilkoma kolumnami, tabelami lub swobodnie rozmieszczonymi obrazami mogą nie zostać dokładnie odwzorowane.

## Jak ustawić ten program jako domyślny program do plików PDF?

Otwórz [[settings:general|ustawienia ogólne]] i wybierz [[ui:settings.general.defaultAppButton]] w sekcji [[ui:settings.general.defaultApp]]. System Windows otworzy wtedy stronę, na której wybiera się program otwierający pliki PDF.

## Jak odinstalować program?

Otwórz [[settings:general|ustawienia ogólne]] i wybierz na samym dole [[ui:uninstall.button]]. Program zapyta o niezapisane zmiany i zostanie zamknięty, a potem otworzy się dezinstalator; nic nie zostanie usunięte, dopóki tego tam nie potwierdzisz. Jeśli program pochodzi ze sklepu Microsoft Store, przycisk nosi nazwę [[ui:uninstall.openApps]]: otworzy się lista zainstalowanych aplikacji systemu Windows, na której znajdź program i wybierz „Odinstaluj”.

Twoje dokumenty nigdy nie są usuwane. Dezinstalator usuwa ustawienia i zapisane podpisy tylko wtedy, gdy tego chcesz. W wersji ze sklepu Store system Windows usuwa je razem z programem.

## Dlaczego mój formularz nie wykonuje obliczeń?

Niektóre formularze sumują pola za pomocą skryptów zawartych w pliku PDF. Ze względów bezpieczeństwa program nie uruchamia skryptów w plikach PDF, więc takie pola zachowują wartość zapisaną w pliku. Wypełnij je samodzielnie lub użyj programu, który uruchamia skrypty formularzy.

## Jak dodać głos dla innego języka?

1. Otwórz Ustawienia systemu Windows, następnie Czas i język, a potem Mowa.
2. W sekcji głosów wybierz Dodaj głosy, a następnie wybrany język.
3. Po zainstalowaniu wybierz go w [[settings:view|ustawieniach widoku]]. Jeśli nie ma go jeszcze na liście, uruchom program ponownie.

## Czy potrzebuję Internetu i czy moje pliki są gdzieś wysyłane?

Nie. Program działa bez Internetu i niczego nie wysyła: ani dokumentów, ani danych o użyciu. Tylko linki, które klikniesz samodzielnie, takie jak strona pobierania LibreOffice, otwierają się w przeglądarce internetowej.

## Jak mogę ocenić program?

Otwórz kartę [[settings:about|Informacje]] w ustawieniach i wybierz [[ui:about.rate]]. Microsoft Store otworzy stronę programu, na której możesz przyznać gwiazdki i napisać recenzję. Program nigdy sam nie prosi o ocenę.

# Skróty klawiaturowe {#shortcuts}

Wszystkie polecenia, które mają przypisany klawisz, pogrupowane. Ta sama lista znajduje się w [[settings:shortcuts|ustawieniach skrótów klawiaturowych]].
