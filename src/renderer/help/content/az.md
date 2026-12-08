# Başlanğıc {#start}

Bu proqram PDF fayllarını açır, oxuyur, onlara qeydlər əlavə edir, formaları doldurur, imzalayır və çap edir. O, tamamilə bu kompüterdə işləyir: internet bağlantısı tələb etmir və heç yerə heç nə göndərmir.

## Pəncərə

- Yuxarıdakı alətlər zolağında ən çox istifadə olunan əmrlər yerləşir. Düymənin adını və klaviatura qısayolunu görmək üçün siçanı onun üzərinə gətirin.
- Hər açıq sənədin alətlər zolağının üstündə öz tabı var. Sənədi önə gətirmək üçün onun tabına klikləyin; [[shortcut:nextTab]] və [[shortcut:prevTab]] tablar arasında keçid edir.
- [[icon:PanelLeft]] [[ui:toolbar.toggleSidebar]] ([[shortcut:toggleSidebar]]) səhifələri, sənədin mündəricatını və əlfəcinlərinizi göstərən yan paneli açır.
- [[icon:PenTool]] [[ui:toolbar.tools]] sağdakı alətlər panelini açır: qeydlər, rəsm, imzalar, səhifə alətləri və çevirmə.
- [[icon:Settings]] [[ui:settings.title]] ([[shortcut:settings]]) proqramın görünüşünü və işini dəyişir.

## İlk addımlar

1. [[icon:FolderOpen]] [[ui:toolbar.open]] düyməsi və ya [[shortcut:open]] ilə PDF açın. Bax: [[page:open|Sənədlərin açılması]].
2. Səhifələr arasında siçanın təkəri, [[shortcut:nextPage]] və [[shortcut:prevPage]] ilə hərəkət edin və ya alətlər zolağındakı xanaya səhifə nömrəsini yazın.
3. [[icon:PenTool]] [[ui:toolbar.tools]] vasitəsilə qeyd və ya imza əlavə edin. Bax: [[page:notes|Qeydlər və işarələmə]].
4. Dəyişikliklərinizi [[shortcut:save]] ilə yadda saxlayın.

> Bu yardımı istənilən vaxt açmaq üçün [[shortcut:help]] düyməsini basın. Onun axtarış xanası sözün keçdiyi bütün səhifələri tapır.

# Sənədlərin açılması {#open}

## Faylın açılması

- Alətlər zolağında [[icon:FolderOpen]] [[ui:toolbar.open]] düyməsinə klikləyin və ya [[shortcut:open]] düymələrini basın, sonra bir və ya bir neçə PDF faylı seçin.
- Və ya PDF fayllarını Fayl Bələdçisindən pəncərəyə sürükləyin.
- Heç bir sənəd açıq olmadıqda başlanğıc ekranında [[ui:welcome.open]] düyməsi və [[ui:welcome.recent]] altında son açdığınız fayllar görünür. Yenidən açmaq üçün birinə klikləyin; [[icon:X]] [[ui:welcome.remove]] onu siyahıdan çıxarır.
- PDF fayllarını Fayl Bələdçisində iki dəfə klikləməklə bu proqramda açmaq üçün onu defolt PDF proqramı edin: bax [[page:faq|Suallar və cavablar]].

## Tablar

Hər sənəd öz tabında açılır. Tabı onun [[icon:X]] işarəsi və ya [[shortcut:closeTab]] ilə bağlayın. Sənəddə yadda saxlanılmamış dəyişikliklər varsa, proqram əvvəlcə onları yadda saxlamaq istəyib-istəmədiyinizi soruşur.

## Parolla qorunan sənədlər

Açılması üçün parol tələb edən sənəd göstərilməzdən əvvəl parolu soruşur. Onu yazın və [[ui:password.ok]] seçin. Parol yalnız tab açıq olduğu müddətdə saxlanılır.

> Bəzi sənədlər onlarla nə edilə biləcəyini məhdudlaşdırır: çap, mətnin kopyalanması, qeydlərin əlavə edilməsi, formaların doldurulması və ya səhifələrin dəyişdirilməsi. Proqram bu məhdudiyyətlərə əməl edir və nəyəsə icazə verilmədikdə bunu bildirir.

## Zədələnmiş fayllar

Fayl zədələnibsə, proqram onu açmaq üçün bərpa etməyə çalışır və bunu bildirir. Bərpa edilmiş sənədi saxlamaq üçün onu [[shortcut:saveAs]] ilə yeni adla yadda saxlayın.

# Səhifələrə baxış {#view}

## Miqyas

- [[icon:ZoomIn]] [[ui:toolbar.zoomIn]] ([[shortcut:zoomIn]]) və [[icon:ZoomOut]] [[ui:toolbar.zoomOut]] ([[shortcut:zoomOut]]) səhifələri böyüdür və ya kiçildir. Ctrl düyməsi basılı olarkən siçanın təkəri də miqyası dəyişir.
- Onların arasındakı miqyas menyusunda [[ui:toolbar.fitPage]] ([[shortcut:fitPage]]), [[ui:toolbar.fitWidth]] ([[shortcut:fitWidth]]) və 50%-dən 400%-ə qədər ölçülər var. [[shortcut:zoomReset]] səhifələri faktiki ölçüdə göstərir.

## Səhifə düzümü

[[ui:toolbar.viewMode]] menyusu səhifələrin necə düzüləcəyini seçir:

- [[icon:File]] [[ui:toolbar.viewSingle]]: hər dəfə bir səhifə; [[shortcut:nextPage]] və [[shortcut:prevPage]] səhifələri çevirir.
- [[icon:StretchVertical]] [[ui:toolbar.viewContinuous]]: səhifələr bir-birinin altında.
- [[icon:BookOpen]] [[ui:toolbar.viewTwoPage]]: açıq kitab kimi yan-yana iki səhifə.

[[shortcut:firstPage]] və [[shortcut:lastPage]] ilk və son səhifəyə keçir.

## Görünüşün döndərilməsi

[[icon:RotateCw]] [[ui:toolbar.rotate]] ([[shortcut:rotateView]]) oxumaq üçün səhifələri dörddə bir dövrə döndərir. Bu, faylı dəyişmir; fayldakı səhifələri döndərmək üçün bax: [[page:pages|Səhifələrin təşkili]].

## Tam ekran və təqdimat

- [[icon:Maximize]] [[ui:toolbar.fullscreen]] ([[shortcut:fullscreen]]) pəncərənin çərçivəsini gizlədir. [[shortcut:exitFullscreen]] tam ekrandan çıxır.
- [[shortcut:presentation]] təqdimatı başladır: bir səhifə zolaqlar olmadan bütün ekranı tutur. Boşluq və [[shortcut:nextPage]] irəli, Backspace və [[shortcut:prevPage]] geri keçir, [[shortcut:exitFullscreen]] təqdimatı bitirir.

## Oxuma rejimləri

[[ui:toolbar.viewMode]] menyusu rahat oxumaq üçün səhifələrin rənglərini də dəyişir. Yalnız ekrandakı səhifələr dəyişir: axtarış vurğuları, forma sahələri, çap və yadda saxlanılmış fayllar olduğu kimi qalır.

- [[ui:toolbar.readingNormal]]: səhifələr olduğu kimi.
- [[ui:toolbar.readingNight]]: qaranlıqda oxumaq üçün tünd səhifələr və açıq rəngli mətn.
- [[ui:toolbar.readingSepia]]: kağıza bənzər isti rənglər.
- [[ui:toolbar.readingContrast]]: yalnız iki güclü rəng. Onları [[settings:view|Görünüş parametrlərində]] [[ui:settings.view.contrastColors]] altında seçin.

## Yan-yana iki sənəd

[[icon:Columns2]] [[ui:split.menu]] aktiv sənədin yanında başqa açıq sənədi göstərir. Onu menyudan seçin və ya bunun üçün fayl açmaq məqsədilə [[ui:split.openOther]] seçin.

- Hər tərəf ayrıca sürüşdürülür və miqyaslanır. Sənədini aktiv etmək üçün tərəfə klikləyin: alətlər zolağı, yan panel, axtarış və alətlər onunla işləyir.
- [[ui:split.swap]] iki tərəfin yerini dəyişir; [[ui:split.close]] yenidən bir sənəd göstərir.
- Dar pəncərədə bu əmrlər [[icon:Ellipsis]] [[ui:toolbar.more]] menyusundadır.

# Axtarış {#search}

1. [[shortcut:find]] düymələrini basın və ya [[icon:Search]] [[ui:toolbar.search]] düyməsinə klikləyin.
2. Axtardığınızı yazın. Axtarış siz yazdıqca başlayır və hər uyğunluq səhifələrdə vurğulanır.
3. Enter və ya [[icon:ChevronDown]] [[ui:search.next]] növbəti uyğunluğa, Shift+Enter və ya [[icon:ChevronUp]] [[ui:search.prev]] əvvəlkinə keçir. Sayğac hansı uyğunluqda olduğunuzu göstərir.

- [[ui:search.caseSensitive]] yalnız böyük və kiçik hərfləri eyni olan uyğunluqları tapır.
- [[shortcut:exitFullscreen]] və ya [[icon:X]] [[ui:search.close]] axtarışı bağlayır.

> Skan edilmiş sənəd səhifələrin şəkillərindən ibarətdir: onun mətnində axtarış etmək və ya onu kopyalamaq olmur.

# Mətnin seçilməsi və kopyalanması {#select-copy}

- Mətni seçmək üçün siçanla onun üzərindən sürükləyin, sonra kopyalamaq üçün Ctrl+C düymələrini basın.
- [[shortcut:selectAll]] sənədin bütün mətnini seçir; sonra Ctrl+C hər səhifənin, o cümlədən hələ baxmadığınız səhifələrin mətnini kopyalayır.
- Başqa alət istifadə olunursa, mətnin üzərindən sürükləməzdən əvvəl alətlər panelində [[icon:MousePointer2]] [[ui:tools.select]] seçin.

> Sahibinin kopyalamağa icazə vermədiyi sənəddən kopyalamaq olmaz; proqram bunu bildirir.

Bütün mətni fayla saxlamaq üçün bax: [[page:convert|Çevirmə]].

# Qeydlər və işarələmə {#notes}

Alətlər panelini açmaq üçün [[icon:PenTool]] [[ui:toolbar.tools]] düyməsinə klikləyin. Alət seçin; [[icon:MousePointer2]] [[ui:tools.select]] seçim rejiminə qaytarır. Alət seçilmiş olarkən panelin yanındakı kiçik qutu onun rəngini, qalınlığını və ya şrift ölçüsünü təklif edir.

## Mətnin işarələnməsi

1. [[icon:Highlighter]] [[ui:tools.highlight]], [[icon:Underline]] [[ui:tools.underline]] və ya [[icon:Strikethrough]] [[ui:tools.strikeout]] seçin.
2. İşarələnəcək mətnin üzərindən sürükləyin.

## Şərhlər və mətn

- [[icon:StickyNote]] [[ui:tools.note]]: yapışqan qeyd əlavə etmək üçün səhifəyə klikləyin, sonra onun şərhini yazın.
- [[icon:Type]] [[ui:tools.freetext]]: səhifəyə klikləyin və səhifənin özündə görünəcək mətni yazın.

## Rəsm

- [[icon:Pen]] [[ui:tools.pen]] sərbəst çəkir; [[icon:Eraser]] [[ui:tools.eraser]] qələmin çəkdiyini silir.
- [[icon:Square]] [[ui:tools.rect]], [[icon:Circle]] [[ui:tools.ellipse]], [[icon:Minus]] [[ui:tools.line]] və [[icon:MoveUpRight]] [[ui:tools.arrow]] fiqurlar çəkir. Fiquru kvadrat və ya dairəvi, xətti isə 45° addımlarla saxlamaq üçün Shift düyməsini basılı saxlayın.

## Qeydin dəyişdirilməsi

[[icon:MousePointer2]] [[ui:tools.select]] ilə qeydi seçmək üçün ona klikləyin. Köçürmək üçün onu sürükləyin; ox düymələri onu azca hərəkət etdirir. Onun üzərindəki zolaq rəngini dəyişir, [[icon:MessageSquare]] [[ui:annot.comment]] şərhini göstərir, [[icon:Trash2]] [[ui:annot.delete]] ([[shortcut:deleteSelection]]) isə onu silir.

- [[icon:Undo2]] [[ui:tools.undo]] ([[shortcut:undo]]) və [[icon:Redo2]] [[ui:tools.redo]] ([[shortcut:redo]]) dəyişikliyi geri qaytarır və ya təkrar edir.
- [[shortcut:save]] ilə yadda saxlayın. Qeydlər PDF-də standart annotasiyalar kimi saxlanılır, buna görə digər PDF proqramları da onları göstərir.
- Qeydlərinizə yazılan ad [[settings:notes|Qeydlər və imzalar parametrlərində]] təyin edilir.

# İmza atmaq {#signature}

1. [[icon:PenTool]] [[ui:toolbar.tools]] açın və [[icon:Signature]] [[ui:tools.signature]] seçin.
2. Saxlanılmış imzanı seçin və ya yenisini yaradın: onu siçan və ya qələmlə çəkin ([[ui:signature.draw]]) və ya şəkildən götürün ([[ui:signature.fromImage]]: foto və ya skan; [[ui:signature.removeWhite]] yalnız mürəkkəbi saxlayır).
3. [[ui:signature.saveAndUse]] seçin.
4. Səhifədə imzanın olacağı yerə klikləyin. Onu köçürmək və ya ölçüsünü dəyişmək üçün imzanı və ya onun künclərini sürükləyin.
5. Sənədi [[shortcut:save]] ilə yadda saxlayın.

- [[icon:ImagePlus]] [[ui:tools.image]] şəkli (PNG və ya JPEG) eyni qaydada yerləşdirir.
- Saxlanılmış imzalar yalnız bu kompüterdə qalır. Onları imza pəncərəsində və ya [[settings:notes|Qeydlər və imzalar parametrlərində]] silin.

> Bu imza əl ilə atdığınız imzanın şəklidir. Bu, rəqəmsal (sertifikatlı) imza deyil.

# Formaların doldurulması {#forms}

- Formanın sahəsinə klikləyin və yazın. Qeyd xanaları və seçim düymələri klikləməklə seçilir; siyahılar klikləməklə açılır.
- Tab növbəti sahəyə, Shift+Tab əvvəlkinə keçir, sonrakı səhifələrdə də.
- Doldurulmuş formanı [[shortcut:save]] ilə, onun surətini isə [[shortcut:saveAs]] ilə yadda saxlayın.
- Çap olunmuş formaya yalnız doldurduqlarınızı çap etmək üçün çap pəncərəsində [[ui:printing.parts]] altında [[ui:printing.partsOf.forms]] seçin.

> Proqram PDF fayllarının içindəki skriptləri işə salmır, buna görə formanın özünün hesabladığı sahələr faylda olan dəyəri saxlayır. Bax: [[page:faq|Suallar və cavablar]].

# Əlfəcinlər və mündəricat {#bookmarks}

## Əlfəcinləriniz

- Olduğunuz səhifəyə əlfəcin qoymaq üçün [[shortcut:addBookmark]] düymələrini basın.
- Əlfəcinləriniz yan paneldə [[ui:sidebar.bookmarks]] altında siyahılanır. Onun səhifəsinə keçmək üçün birinə klikləyin.
- Əlfəcinin adını dəyişmək üçün ona iki dəfə klikləyin və ya F2 düyməsini basın; [[icon:X]] onu silir.

> Əlfəcinləri PDF faylı deyil, proqram bu kompüterdə saxlayır.

## Sənədin mündəricatı

Sənədin mündəricatı varsa, yan panel onu [[ui:sidebar.outline]] altında göstərir. Ona keçmək üçün bəndə klikləyin.

# Qeydlərin ixracı {#export-notes}

1. [[icon:PenTool]] [[ui:toolbar.tools]] açın.
2. [[icon:FileDown]] [[ui:tools.exportNotes]] düyməsinə klikləyin.
3. [[ui:export.asText]] və ya [[ui:export.asPdf]] seçin, sonra harada saxlanılacağını seçin.

Siyahıda hər qeyd və şərh öz səhifəsi, növü, müəllifi və tarixi ilə birlikdə yer alır.

# Səhifələrin təşkili {#pages}

Yan paneli açın ([[shortcut:toggleSidebar]]) və [[ui:sidebar.pages]] seçin. Miniatürlər hər səhifəni göstərir.

- Səhifəni seçmək üçün ona klikləyin; Ctrl+klik və Shift+klik daha çox səhifə seçir. Yuxarı və Aşağı ox düymələri siyahıda hərəkət edir.
- Seçilmiş səhifələri köçürmək üçün onları sürükləyin və ya Ctrl+Yuxarı və Ctrl+Aşağı düymələrini basın.
- Miniatürlərin üstündəki düymələr seçilmiş səhifələrə tətbiq olunur: [[icon:RotateCcw]] [[ui:pages.rotateLeft]], [[icon:RotateCw]] [[ui:pages.rotateRight]], [[icon:Trash2]] [[ui:pages.delete]], [[icon:FilePlus]] [[ui:pages.insertBlank]], [[icon:FileInput]] [[ui:pages.insertFile]] və [[icon:FileOutput]] [[ui:pages.extract.label]].
- Eyni əmrlər üçün miniatürə sağ klikləyin. Delete seçilmiş səhifələri silir; Ctrl+A bütün səhifələri seçir.
- Alətlər panelində də [[ui:pages.section]] altında eyni səhifə alətləri var.

[[shortcut:undo]] dəyişikliyi geri qaytarır. Yeni sıranı saxlamaq üçün [[shortcut:save]] ilə yadda saxlayın.

> [[ui:pages.extract.label]] seçilmiş səhifələri yeni fayl kimi saxlayır və sənədi dəyişmir.

# Birləşdirmə və bölmə {#merge-split}

## Faylların birləşdirilməsi

1. [[icon:PenTool]] [[ui:toolbar.tools]] açın və [[icon:Combine]] [[ui:pages.merge.label]] düyməsinə klikləyin.
2. [[ui:pages.merge.add]] siyahıya PDF faylları əlavə edir; [[ui:pages.merge.up]], [[ui:pages.merge.down]] və [[ui:pages.merge.remove]] siyahını nizamlayır.
3. [[ui:pages.merge.run]] seçin və yeni faylın harada saxlanılacağını seçin.

## Sənədin bölünməsi

1. Alətlər panelində [[icon:Split]] [[ui:pages.split.label]] düyməsinə klikləyin.
2. [[ui:pages.split.byRanges]], [[ui:pages.split.every]] və ya [[ui:pages.split.chunks]] seçin.
3. [[ui:pages.split.run]] seçin və yeni fayllar üçün qovluğu seçin.

> Hər ikisi yeni fayllar yaradır; açıq sənəd dəyişmir.

# Sıxışdırma, parol, su nişanı {#tools}

Bunlar alətlər panelində ([[icon:PenTool]] [[ui:toolbar.tools]]), [[ui:pages.section]] altındadır.

## Sıxışdırma

[[icon:Shrink]] [[ui:pages.compress.label]] sənədin daha kiçik surətini saxlayır. Səviyyə seçin: aşağı səviyyə şəkilləri olduğu kimi saxlayır, yüksək səviyyə ən kiçik faylı yaradır.

## Parol

[[icon:KeyRound]] [[ui:pages.protect.label]] sənədin parollu və ya parolsuz surətini saxlayır.

- [[ui:pages.protect.userPassword]] sənəd açılmazdan əvvəl soruşulur.
- [[ui:pages.protect.ownerPassword]] [[ui:pages.protect.allow]] altında icazə verilənləri qoruyur: çap, mətnin kopyalanması, qeydlərin əlavə edilməsi, formaların doldurulması və səhifələrin dəyişdirilməsi.

## Su nişanı, səhifə nömrələri, yuxarı və aşağı kolontitul

- [[icon:Droplet]] [[ui:pages.overlay.watermark]] səhifələrin üzərindən mətn yazır.
- [[icon:Hash]] [[ui:pages.overlay.pageNumbers]] səhifələri nömrələyir.
- [[icon:PanelTop]] [[ui:pages.overlay.headerFooter]] səhifələrin yuxarısına və ya aşağısına mətn yazır.

Mətni, onun ölçüsünü və yerini, həmçinin hansı səhifələrə tətbiq olunacağını seçin (boş qalsa, bütün səhifələr), sonra [[ui:pages.overlay.apply]] seçin. Bunlar açıq sənədi dəyişir: [[shortcut:undo]] onları geri qaytarır, [[shortcut:save]] saxlayır.

# Çevirmə {#convert}

Alətlər panelində ([[icon:PenTool]] [[ui:toolbar.tools]]), [[ui:convert.section]] altında:

- [[icon:FileImage]] [[ui:convert.image.label]]: səhifələr PNG və ya JPG şəkilləri kimi.
- [[icon:FileText]] [[ui:convert.text.label]]: sənədin mətni mətn faylı kimi.
- [[icon:FileType]] [[ui:convert.word.label]]: redaktə üçün Word (.docx) faylı.
- [[icon:Images]] [[ui:convert.images.label]]: hər səhifəsi bir şəkil olan PDF.
- [[icon:FileInput]] [[ui:convert.wordToPdf.label]]: Word faylından PDF. Bunun üçün kompüterdə Microsoft Word və ya LibreOffice olmalıdır.

Son ikisi heç bir sənəd açıq olmadıqda başlanğıc ekranında da var. Hər çevirmə yeni fayl saxlayır; açıq sənəd dəyişmir.

# Çap {#print}

1. [[shortcut:print]] düymələrini basın və ya [[icon:Printer]] [[ui:toolbar.print]] düyməsinə klikləyin.
2. [[ui:printing.printer]], [[ui:printing.copies]] və [[ui:printing.range]] seçin.
3. [[ui:printing.preview]] hissəsini yoxlayın, sonra [[ui:printing.print]] seçin.

## Seçimlər

- [[ui:printing.parity]], [[ui:printing.paper]], [[ui:printing.orientation]].
- [[ui:printing.scale]]: [[ui:printing.scales.fit]], [[ui:printing.scales.actual]] və ya faiz.
- [[ui:printing.layout]] və [[ui:printing.booklet]]: bir vərəqdə daha çox səhifə çap etmək və ya kitabça qatlamaq üçün.
- [[ui:printing.duplex]] və [[ui:printing.color]], printer dəstəkləyirsə.
- [[ui:printing.parts]]: qeydləri ilə sənəd, yalnız sənəd və ya yalnız forma sahələri.

[[ui:printing.systemDialog]] bunun əvəzinə adi Windows pəncərəsi ilə çap edir; [[ui:printing.preferences]] printerin öz parametrlərini açır. Pəncərənin defolt seçimləri [[settings:print|Çap parametrlərində]] təyin edilir.

# Səsli oxuma {#read-aloud}

Proqram sənədi Windows səsləri ilə, internetsiz səsli oxuya bilər.

1. Oxumağa başlanacaq səhifəyə keçin və ya oxunacaq mətni seçin.
2. Alətlər zolağında [[icon:Volume2]] [[ui:speech.readAloud]] düyməsinə klikləyin və ya [[shortcut:readAloud]] düymələrini basın.
3. Oxunan cümlə vurğulanır və görünüş onu səhifədən səhifəyə izləyir.

- Aşağıdakı zolaq oxumağa fasilə verir və davam etdirir ([[shortcut:readAloudPause]]), dayandırır ([[shortcut:readAloudStop]]) və sürəti dəyişir.
- Səs sənədin dilinə görə seçilir. Başqa səs seçmək üçün [[settings:view|Görünüş parametrlərini]] açın.
- Windows-da heç bir səs yoxdursa, proqram bunu bildirir və onun düyməsi Windows-un səslərin əlavə edildiyi səhifəsini açır. Sənədin dilində danışan səs yoxdursa, onu başqa səs oxuyur; səs əlavə etmək üçün bax: [[page:faq|Suallar və cavablar]].

> Sahibinin nə kopyalamağa, nə də əlçatanlığa icazə vermədiyi sənəd səsli oxuna bilməz.

# Dəyişikliklərin bərpası {#recovery}

Siz işləyərkən proqram yadda saxlanılmamış dəyişikliklərinizi kənarda saxlayır. Proqram gözlənilmədən bağlanarsa, növbəti başlanğıcda [[ui:recovery.title]] pəncərəsini göstərir:

- [[ui:recovery.restore]] sənədi dəyişikliklərinizlə yenidən açır. Onları saxlamaq üçün sənədi yadda saxlayın.
- [[ui:recovery.discard]] dəyişiklikləri silir; [[ui:recovery.discardAll]] hamısını silir.
- [[ui:recovery.later]] növbəti başlanğıcda yenidən soruşur.

Bu, [[settings:saving|Yadda saxlama parametrlərində]] [[ui:settings.saving.autoRecovery]] seçimi ilə təyin edilir.

> Dəyişiklikləri yalnız eyni, dəyişməmiş fayla bərpa etmək olar.

# Parametrlər {#settings}

Parametrləri [[icon:Settings]] [[ui:settings.title]] düyməsi və ya [[shortcut:settings]] ilə açın. Dəyişiklik dərhal tətbiq olunur. Hər tabın öz [[ui:settings.reset]] düyməsi var.

- [[settings:general|Ümumi]]: dil, mövzu, son sənədlərin yenidən açılması və defolt PDF proqramı.
- [[settings:view|Görünüş]]: defolt miqyas və düzüm, yan panel, sürüşdürmə və oxuma rejimi.
- [[settings:saving|Yadda saxlama]]: [[shortcut:save]] faylın üzərinə yazsın, yoxsa harada saxlanılacağını soruşsun, həmçinin dəyişikliklərin bərpası.
- [[settings:notes|Qeydlər və imzalar]]: müəllif adınız, yeni qeydlərin rəngləri və saxlanılmış imzalar.
- [[settings:print|Çap]]: çap pəncərəsinin başlanğıc seçimləri.
- [[settings:shortcuts|Klaviatura qısayolları]] və [[settings:about|Haqqında]].

# Suallar və cavablar {#faq}

## Qeydlərim Adobe Reader-də görünəcəkmi?

Bəli. Qeydlər, işarələmələr, rəsmlər və imzalar PDF-də standart annotasiyalar kimi saxlanılır və Adobe Reader və digər PDF proqramları onları göstərir. Əvvəlcə sənədi [[shortcut:save]] ilə yadda saxlayın.

## Word faylı niyə bir az fərqli görünür?

PDF hər hərfin səhifədə harada durduğunu qeyd edir; Word faylı isə axan abzasları qeyd edir. Çevirmə abzasları yenidən qurur, buna görə bir neçə sütunlu səhifələr, cədvəllər və ya sərbəst yerləşən şəkillər dəqiq qorunmaya bilər.

## Bu proqramı necə defolt PDF proqramı edə bilərəm?

[[settings:general|Ümumi parametrləri]] açın və [[ui:settings.general.defaultApp]] altında [[ui:settings.general.defaultAppButton]] seçin. Sonra Windows PDF fayllarını hansı proqramın açacağını seçdiyiniz səhifəni açır.

## Formam niyə hesablamır?

Bəzi formalar sahələri PDF-in içindəki skriptlərlə toplayır. Proqram təhlükəsizlik üçün PDF fayllarında skriptləri işə salmır, buna görə belə sahələr faylda olan dəyəri saxlayır. Onları özünüz doldurun və ya forma skriptlərini işə salan proqramdan istifadə edin.

## Türk dilində səsi necə əlavə edə bilərəm?

1. Windows Parametrlərini açın, sonra Vaxt və dil, sonra Nitq.
2. Səslər bölməsində Səslər əlavə et seçin, sonra Türk dilini seçin.
3. Quraşdırıldıqdan sonra onu [[settings:view|Görünüş parametrlərində]] seçin. Hələ siyahıda yoxdursa, proqramı yenidən başladın.

## İnternet lazımdırmı, fayllarım hara isə göndərilirmi?

Xeyr. Proqram internetsiz işləyir və heç nə göndərmir: nə sənədləri, nə də istifadə məlumatlarını. Yalnız özünüzün kliklədiyiniz keçidlər, məsələn, LibreOffice endirmə səhifəsi, veb brauzerinizdə açılır.

# Klaviatura qısayolları {#shortcuts}

Qısayolu olan bütün əmrlər, qrup-qrup. Eyni siyahı [[settings:shortcuts|Klaviatura qısayolları parametrlərində]] də var.
