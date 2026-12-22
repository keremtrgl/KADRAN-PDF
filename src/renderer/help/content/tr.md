# Başlarken {#start}

Bu program PDF dosyalarını açar, okur, not ekler, formları doldurur, imzalar ve yazdırır. Tamamen bu bilgisayarda çalışır: internet bağlantısı gerekmez ve hiçbir yere bir şey göndermez.

## Pencere

- Üstteki araç çubuğunda en çok kullanılan komutlar durur. Bir düğmenin adını ve klavye kısayolunu görmek için fareyle üzerine gelin.
- Açık her belgenin araç çubuğunun üstünde bir sekmesi vardır. Belgeyi öne getirmek için sekmesine tıklayın; [[shortcut:nextTab]] ve [[shortcut:prevTab]] sekmeler arasında dolaşır.
- [[icon:PanelLeft]] [[ui:toolbar.toggleSidebar]] ([[shortcut:toggleSidebar]]) sayfaları, belgenin içindekilerini ve yer imlerinizi gösteren kenar çubuğunu açar.
- [[icon:PenTool]] [[ui:toolbar.tools]] sağdaki araçlar panelini açar: notlar, çizim, imza, sayfa araçları ve dönüştürme.
- [[icon:Settings]] [[ui:settings.title]] ([[shortcut:settings]]) programın görünüşünü ve çalışmasını değiştirir.
- [[icon:CircleHelp]] [[ui:help.title]] bu yardımı, [[ui:tour.show]] komutunu (ilk açılıştaki kısa tanıtım) ve [[ui:report.menu]] komutunu açar; sonuncusu bir sorunu anlatan, kopyalayabileceğiniz ya da kaydedebileceğiniz bir rapor hazırlar. Program hiçbir şey göndermez.

## İlk adımlar

1. [[icon:FolderOpen]] [[ui:toolbar.open]] düğmesiyle ya da [[shortcut:open]] ile bir PDF açın. Bkz. [[page:open|Belge açma]].
2. Sayfalar arasında fare tekerleğiyle ya da araç çubuğundaki kutuya sayfa numarası yazarak gezinin ([[shortcut:goToPage]] sizi o kutuya götürür); tek sayfa görünümünde [[shortcut:nextPage]] ve [[shortcut:prevPage]] sayfaları çevirir.
3. Not ya da imza eklemek için [[icon:PenTool]] [[ui:toolbar.tools]] düğmesini kullanın. Bkz. [[page:notes|Notlar ve işaretleme]].
4. Değişikliklerinizi [[icon:Save]] [[ui:settings.shortcuts.commands.save]] düğmesiyle ya da [[shortcut:save]] ile kaydedin. Dosyayı son dosyalar listesinden açtıysanız ya da pencereye sürüklediyseniz, program ilk kaydedişte nereye kaydedeceğinizi sorar.

> Bu yardımı istediğiniz an [[shortcut:help]] ile açabilirsiniz. Arama kutusu, bir sözcüğün geçtiği bütün sayfaları bulur.

## Kaydetme

- Araç çubuğundaki [[icon:Save]] [[ui:settings.shortcuts.commands.save]] ([[shortcut:save]]) belgeyi kaydeder. Kaydedilecek bir şey yokken soluk görünür.
- [[icon:SavePen]] [[ui:settings.shortcuts.commands.saveAs]] ([[shortcut:saveAs]]) belgeyi başka bir adla ya da başka bir klasöre kaydeder.
- Dar bir pencerede [[ui:settings.shortcuts.commands.saveAs]] komutu [[icon:Ellipsis]] [[ui:toolbar.more]] menüsündedir; çok dar bir pencerede [[ui:toolbar.print]] de oradadır.
- [[shortcut:save]] ile dosyanın üzerine mi kaydedileceği, yoksa her seferinde nereye kaydedileceğinin mi sorulacağı [[settings:saving|Kaydetme ayarlarında]] belirlenir. Her seferinde soruluyorsa [[ui:settings.shortcuts.commands.save]] hiç soluklaşmaz.

# Belge açma {#open}

## Dosya açma

- Araç çubuğunda [[icon:FolderOpen]] [[ui:toolbar.open]] düğmesine tıklayın ya da [[shortcut:open]] tuşlarına basın, sonra bir ya da daha çok PDF dosyası seçin.
- Ya da PDF dosyalarını Dosya Gezgini'nden pencerenin üzerine sürükleyin.
- Hiç belge açık değilken başlangıç ekranında [[ui:welcome.open]] düğmesi ve [[ui:welcome.recent]] başlığı altında son açtığınız dosyalar görünür. Yeniden açmak için birine tıklayın; [[icon:X]] [[ui:welcome.remove]] onu listeden çıkarır.
- PDF dosyalarını Dosya Gezgini'nde çift tıklayarak bu programla açmak için onu varsayılan PDF programı yapın: bkz. [[page:faq|Sorular ve cevaplar]].

## Sekmeler

Her belge kendi sekmesinde açılır. Sekmeyi üzerindeki [[icon:X]] ile ya da [[shortcut:closeTab]] ile kapatın. Belgede kaydedilmemiş değişiklik varsa program önce kaydetmek isteyip istemediğinizi sorar.

Bir sekmeye sağ tıklarsanız ya da sekmedeyken Shift+F10 tuşlarına basarsanız iki komut daha çıkar: [[ui:convert.showInFolder]] dosyayı Dosya Gezgini'nde gösterir, [[ui:tabs.copyPath]] dosyanın tam yolunu panoya kopyalar. Ağ paylaşımındaki bir dosya için yalnızca [[ui:tabs.copyPath]] sunulur.

## Şifreli belgeler

Açılması için şifre gereken belge, gösterilmeden önce şifreyi sorar. Şifreyi yazıp [[ui:password.ok]] düğmesine basın. Şifre yalnızca sekme açık kaldıkça tutulur.

> Bazı belgeler kendileriyle yapılabilecekleri sınırlar: yazdırma, metin kopyalama, not ekleme, form doldurma ya da sayfaları değiştirme. Program bu sınırlara uyar ve bir şeye izin verilmediğinde bunu söyler.

## Bozuk dosyalar

Dosya bozuksa program onu açmak için onarmayı dener ve bunu bildirir. Onarılmış belgeyi saklamak için [[shortcut:saveAs]] ile yeni bir adla kaydedin.

# Sayfaları görüntüleme {#view}

## Yakınlaştırma

- [[icon:ZoomIn]] [[ui:toolbar.zoomIn]] ([[shortcut:zoomIn]]) ve [[icon:ZoomOut]] [[ui:toolbar.zoomOut]] ([[shortcut:zoomOut]]) sayfaları büyütür ya da küçültür. Ctrl basılıyken fare tekerleği de yakınlaştırır.
- Aradaki yakınlaştırma menüsünde [[ui:toolbar.fitPage]] ([[shortcut:fitPage]]), [[ui:toolbar.fitWidth]] ([[shortcut:fitWidth]]) ve %50 ile %400 arası boyutlar vardır. [[shortcut:zoomReset]] sayfaları gerçek boyutlarında gösterir.

## Sayfa düzeni

[[ui:toolbar.viewMode]] menüsü sayfaların nasıl dizileceğini seçer:

- [[icon:File]] [[ui:toolbar.viewSingle]]: bir seferde bir sayfa; [[shortcut:nextPage]] ve [[shortcut:prevPage]] sayfa çevirir.
- [[icon:StretchVertical]] [[ui:toolbar.viewContinuous]]: sayfalar alt alta.
- [[icon:BookOpen]] [[ui:toolbar.viewTwoPage]]: açık bir kitap gibi iki sayfa yan yana.

[[shortcut:firstPage]] ve [[shortcut:lastPage]] ilk ve son sayfaya gider. [[shortcut:goToPage]] imleci araç çubuğundaki sayfa numarası kutusuna koyar: bir numara yazıp Enter tuşuna basın.

## Görünümü döndürme

[[icon:RotateCw]] [[ui:toolbar.rotate]] ([[shortcut:rotateView]]) sayfaları okumak için çeyrek tur çevirir. Dosyayı değiştirmez; dosyadaki sayfaları döndürmek için bkz. [[page:pages|Sayfaları düzenleme]].

## Tam ekran ve sunum

- [[icon:Maximize]] [[ui:toolbar.fullscreen]] ([[shortcut:fullscreen]]) pencerenin çerçevesini gizler. [[shortcut:exitFullscreen]] tam ekrandan çıkar.
- [[shortcut:presentation]] sunumu başlatır: tek bir sayfa, çubuklar olmadan ekranı doldurur. Boşluk ve [[shortcut:nextPage]] ileri, Geri tuşu (Backspace) ve [[shortcut:prevPage]] geri gider, [[shortcut:exitFullscreen]] sunumu bitirir.

## Okuma modları

[[ui:toolbar.viewMode]] menüsü, kolay okunsun diye sayfaların renklerini de değiştirir. Yalnızca ekrandaki sayfalar değişir: arama vurguları, form alanları, yazdırma ve kaydedilen dosyalar olduğu gibi kalır.

- [[ui:toolbar.readingNormal]]: sayfalar oldukları gibi.
- [[ui:toolbar.readingNight]]: karanlıkta okumak için koyu sayfa, açık renk yazı.
- [[ui:toolbar.readingSepia]]: kâğıda benzeyen sıcak renkler.
- [[ui:toolbar.readingContrast]]: yalnızca iki güçlü renk. Renkleri [[settings:view|Görüntüleme ayarlarında]], [[ui:settings.view.contrastColors]] altında seçin.

## İki belge yan yana

[[icon:Columns2]] [[ui:split.menu]], açık başka bir belgeyi etkin belgenin yanında gösterir. Menüden seçin ya da bir dosya açmak için [[ui:split.openOther]] komutunu kullanın.

- Her taraf kendi başına kayar ve yakınlaşır. Bir tarafa tıklamak onun belgesini etkin yapar: araç çubuğu, kenar çubuğu, arama ve araçlar o belgeye bakar.
- [[ui:split.swap]] iki tarafın yerini değiştirir; [[ui:split.close]] yeniden tek belge gösterir.
- Dar bir pencerede bu komutlar [[icon:Ellipsis]] [[ui:toolbar.more]] menüsündedir.

# Arama {#search}

1. [[shortcut:find]] tuşlarına basın ya da [[icon:Search]] [[ui:toolbar.search]] düğmesine tıklayın.
2. Aradığınızı yazın. Arama siz yazarken başlar ve her eşleşme sayfalarda vurgulanır.
3. Enter ya da [[icon:ChevronDown]] [[ui:search.next]] sonraki eşleşmeye, Shift+Enter ya da [[icon:ChevronUp]] [[ui:search.prev]] öncekine gider. Sayaç kaçıncı eşleşmede olduğunuzu gösterir.

- [[ui:search.caseSensitive]] yalnızca büyük ve küçük harfleri aynı olan eşleşmeleri bulur.
- [[shortcut:exitFullscreen]] ya da [[icon:X]] [[ui:search.close]] aramayı kapatır.

> Taranmış bir belge sayfa resimlerinden oluşur: metni aranamaz ve kopyalanamaz.

# Metin seçme ve kopyalama {#select-copy}

- Metni seçmek için fareyle üzerinden sürükleyin, sonra kopyalamak için Ctrl+C tuşlarına basın.
- [[shortcut:selectAll]] belgenin bütün metnini seçer; ardından Ctrl+C, henüz bakmadığınız sayfalar dahil her sayfanın metnini kopyalar.
- Başka bir araç seçiliyse, metnin üzerinden sürüklemeden önce araçlar panelinde [[icon:MousePointer2]] [[ui:tools.select]] aracını seçin.

> Sahibinin kopyalamaya izin vermediği bir belgeden kopyalanamaz; program bunu söyler.

Bütün metni bir dosyaya kaydetmek için bkz. [[page:convert|Dönüştürme]].

# Notlar ve işaretleme {#notes}

Araçlar panelini açmak için [[icon:PenTool]] [[ui:toolbar.tools]] düğmesine tıklayın. Bir araç seçin; [[icon:MousePointer2]] [[ui:tools.select]] yeniden seçmeye döner. Bir araç seçiliyken panelin yanındaki küçük kutu onun rengini, kalınlığını ya da yazı boyutunu sunar.

## Metni işaretleme

1. [[icon:Highlighter]] [[ui:tools.highlight]], [[icon:Underline]] [[ui:tools.underline]] ya da [[icon:Strikethrough]] [[ui:tools.strikeout]] aracını seçin.
2. İşaretlenecek metnin üzerinden sürükleyin.

## Yorum ve yazı

- [[icon:StickyNote]] [[ui:tools.note]]: yapışkan not eklemek için sayfaya tıklayın, sonra yorumunu yazın.
- [[icon:Type]] [[ui:tools.freetext]]: sayfaya tıklayın ve sayfanın üzerinde görünecek yazıyı yazın.

> Boşluksuz Çince, Japonca ya da Korece yazı, metin kutusunda tek satırda kalır ve kutunun kenarında kesilir; kaydedilen dosyada ve çıktıda da böyledir. Yeni satırın başlayacağı yerde Enter tuşuna basın. Metin kutularındaki ve form alanlarındaki Çince yazı, Windows'un Microsoft YaHei yazı tipiyle kaydedilir; bu yazı tipi olmayan Windows'larda (bazı sürümlerde yoktur) yazı tipi dosyaya konmaz ve başka programlar yazıyı ancak bilgisayarda Çince bir yazı tipi varsa gösterir. Metin kutularındaki ve form alanlarındaki Japonca ve Korece yazı, yazı tipi dosyaya konmadan kaydedilir; uygun yazı tipi olmayan bir bilgisayarda ya da telefonda farklı görünebilir veya hiç görünmeyebilir.

## Çizim

- [[icon:Pen]] [[ui:tools.pen]] serbestçe çizer; [[icon:Eraser]] [[ui:tools.eraser]] kalemin çizdiğini siler.
- [[icon:Square]] [[ui:tools.rect]], [[icon:Circle]] [[ui:tools.ellipse]], [[icon:Minus]] [[ui:tools.line]] ve [[icon:MoveUpRight]] [[ui:tools.arrow]] şekil çizer. Şekli kare ya da yuvarlak, çizgiyi 45°'lik adımlarla tutmak için Shift'e basılı tutun.

## Bir notu değiştirme

[[icon:MousePointer2]] [[ui:tools.select]] seçiliyken bir nota tıklayarak onu seçin. Taşımak için sürükleyin; ok tuşları onu azar azar kaydırır. Üzerindeki çubuk rengini değiştirir, [[icon:MessageSquare]] [[ui:annot.comment]] yorumunu gösterir, [[icon:Trash2]] [[ui:annot.delete]] ([[shortcut:deleteSelection]]) onu kaldırır.

- [[icon:Undo2]] [[ui:tools.undo]] ([[shortcut:undo]]) ve [[icon:Redo2]] [[ui:tools.redo]] ([[shortcut:redo]]) bir değişikliği geri alır ya da yeniden yapar.
- [[shortcut:save]] ile kaydedin. Notlar PDF'e standart açıklamalar olarak kaydedilir; bu yüzden başka PDF programları da onları gösterir.
- Notlarınıza yazılan ad [[settings:notes|Notlar ve imzalar ayarlarında]] belirlenir.

# İmza atma {#signature}

1. [[icon:PenTool]] [[ui:toolbar.tools]] panelini açın ve [[icon:Signature]] [[ui:tools.signature]] aracını seçin.
2. Kayıtlı bir imzayı seçin ya da yenisini yapın: fareyle ya da kalemle [[ui:signature.draw]], ya da [[ui:signature.fromImage]] (bir fotoğraf ya da tarama; [[ui:signature.removeWhite]] yalnızca mürekkebi bırakır).
3. [[ui:signature.saveAndUse]] düğmesine basın.
4. Sayfada imzanın konacağı yere tıklayın. Taşımak ya da boyutunu değiştirmek için imzayı ya da köşelerini sürükleyin.
5. Belgeyi [[shortcut:save]] ile kaydedin.

- [[icon:ImagePlus]] [[ui:tools.image]] bir resmi (PNG ya da JPEG) aynı yolla yerleştirir.
- Kayıtlı imzalar yalnızca bu bilgisayarda kalır. Onları imza penceresinde ya da [[settings:notes|Notlar ve imzalar ayarlarında]] silebilirsiniz.

> Bu imza, elle attığınız imzanın bir resmidir. Dijital (sertifikalı) imza değildir.

# Form doldurma {#forms}

- Formun bir alanına tıklayın ve yazın. Onay kutularına ve seçenek düğmelerine tıklanır; listeler tıklayınca açılır.
- Tab sonraki alana, Shift+Tab önceki alana gider; sonraki sayfalarda da.
- Doldurulmuş formu [[shortcut:save]] ile, bir kopyasını [[shortcut:saveAs]] ile kaydedin.
- Basılı bir forma yalnızca doldurduklarınızı yazdırmak için yazdırma penceresinde [[ui:printing.parts]] altında [[ui:printing.partsOf.forms]] seçeneğini seçin.

> Program PDF dosyalarındaki betikleri çalıştırmaz; bu yüzden formun kendi kendine hesapladığı alanlar dosyadaki değerde kalır. Bkz. [[page:faq|Sorular ve cevaplar]].

# Yer imleri ve içindekiler {#bookmarks}

## Yer imleriniz

- Bulunduğunuz sayfaya yer imi koymak için [[shortcut:addBookmark]] tuşlarına basın.
- Yer imleriniz kenar çubuğunda [[ui:sidebar.bookmarks]] altında listelenir. Sayfasına gitmek için birine tıklayın.
- Adını değiştirmek için bir yer imine çift tıklayın ya da F2'ye basın; [[icon:X]] onu kaldırır.

> Yer imlerini PDF dosyası değil, program bu bilgisayarda saklar.

## Belgenin içindekileri

Belgenin bir içindekiler tablosu varsa kenar çubuğu onu [[ui:sidebar.outline]] altında gösterir. Gitmek için bir başlığa tıklayın.

# Notları dışa aktarma {#export-notes}

1. [[icon:PenTool]] [[ui:toolbar.tools]] panelini açın.
2. [[icon:FileDown]] [[ui:tools.exportNotes]] düğmesine tıklayın.
3. [[ui:export.asText]] ya da [[ui:export.asPdf]] seçin, sonra nereye kaydedileceğini seçin.

Liste her notu ve yorumu sayfası, türü, yazarı ve tarihiyle birlikte içerir.

# Sayfaları düzenleme {#pages}

Kenar çubuğunu açın ([[shortcut:toggleSidebar]]) ve [[ui:sidebar.pages]] sekmesini seçin. Küçük resimler her sayfayı gösterir.

- Bir sayfayı seçmek için tıklayın; Ctrl+tıklama ve Shift+tıklama daha çok sayfa seçer. Yukarı ve Aşağı ok tuşları listede gezinir.
- Seçili sayfaları taşımak için sürükleyin ya da Ctrl+Yukarı ve Ctrl+Aşağı tuşlarına basın.
- Küçük resimlerin üstündeki düğmeler seçili sayfalarda çalışır: [[icon:RotateCcw]] [[ui:pages.rotateLeft]], [[icon:RotateCw]] [[ui:pages.rotateRight]], [[icon:Trash2]] [[ui:pages.delete]], [[icon:FilePlus]] [[ui:pages.insertBlank]], [[icon:FileInput]] [[ui:pages.insertFile]] ve [[icon:FileOutput]] [[ui:pages.extract.label]].
- Aynı komutlar için bir küçük resme sağ tıklayın. Delete seçili sayfaları siler; Ctrl+A bütün sayfaları seçer.
- Araçlar panelinde de [[ui:pages.section]] altında aynı sayfa araçları vardır.

[[shortcut:undo]] bir değişikliği geri alır. Yeni düzeni saklamak için [[shortcut:save]] ile kaydedin.

> [[ui:pages.extract.label]] seçilen sayfaları yeni bir dosyaya kaydeder ve belgeyi olduğu gibi bırakır.

# Birleştirme ve bölme {#merge-split}

## Dosyaları birleştirme

1. [[icon:PenTool]] [[ui:toolbar.tools]] panelini açın ve [[icon:Combine]] [[ui:pages.merge.label]] düğmesine tıklayın.
2. [[ui:pages.merge.add]] listeye PDF dosyaları ekler; [[ui:pages.merge.up]], [[ui:pages.merge.down]] ve [[ui:pages.merge.remove]] listeyi düzenler.
3. [[ui:pages.merge.run]] düğmesine basın ve yeni dosyanın nereye kaydedileceğini seçin.

Hiç belge açık değilken [[icon:Combine]] [[ui:pages.merge.label]] başlangıç ekranında da vardır. Liste o zaman boş başlar; yeni dosya kaydedilince çıkan ileti onu açmayı önerir.

## Belgeyi bölme

1. Araçlar panelinde [[icon:Split]] [[ui:pages.split.label]] düğmesine tıklayın.
2. [[ui:pages.split.byRanges]], [[ui:pages.split.every]] ya da [[ui:pages.split.chunks]] seçeneğini seçin.
3. [[ui:pages.split.run]] düğmesine basın ve yeni dosyaların klasörünü seçin.

> İkisi de yeni dosyalar yapar; açık belge değişmez.

# Sıkıştırma, şifre, filigran {#tools}

Bunlar araçlar panelinde ([[icon:PenTool]] [[ui:toolbar.tools]]), [[ui:pages.section]] altındadır.

## Sıkıştırma

[[icon:Shrink]] [[ui:pages.compress.label]] belgenin daha küçük bir kopyasını kaydeder. Bir düzey seçin: düşük düzey resimleri olduğu gibi bırakır, yüksek düzey en küçük dosyayı yapar.

## Şifre

[[icon:KeyRound]] [[ui:pages.protect.label]] belgenin şifreli ya da şifresiz bir kopyasını kaydeder.

- [[ui:pages.protect.userPassword]] belge açılmadan önce sorulur.
- [[ui:pages.protect.ownerPassword]] [[ui:pages.protect.allow]] altında izin verilenleri korur: yazdırma, metin kopyalama, not ekleme, form doldurma ve sayfaları değiştirme.

## Filigran, sayfa numarası, üst ve alt bilgi

- [[icon:Droplet]] [[ui:pages.overlay.watermark]] sayfaların üzerine bir yazı yazar.
- [[icon:Hash]] [[ui:pages.overlay.pageNumbers]] sayfaları numaralar.
- [[icon:PanelTop]] [[ui:pages.overlay.headerFooter]] sayfaların üstüne ya da altına bir yazı yazar.

Yazıyı, boyutunu, yerini ve hangi sayfalara konacağını seçin (boş bırakılırsa bütün sayfalar), sonra [[ui:pages.overlay.apply]] düğmesine basın. Bunlar açık belgeyi değiştirir: [[shortcut:undo]] geri alır, [[shortcut:save]] saklar.

# Dönüştürme {#convert}

Araçlar panelinde ([[icon:PenTool]] [[ui:toolbar.tools]]), [[ui:convert.section]] altında:

- [[icon:FileImage]] [[ui:convert.image.label]]: sayfaları PNG ya da JPG resmi olarak.
- [[icon:FileText]] [[ui:convert.text.label]]: belgenin metnini bir metin dosyası olarak.
- [[icon:FileType]] [[ui:convert.word.label]]: düzenlenebilir bir Word (.docx) dosyası.
- [[icon:Images]] [[ui:convert.images.label]]: her sayfası bir resim olan bir PDF.
- [[icon:FileInput]] [[ui:convert.wordToPdf.label]]: bir Word dosyasından PDF. Bunun için bilgisayarda Microsoft Word ya da LibreOffice olmalıdır.

Son ikisi, hiç belge açık değilken başlangıç ekranında da vardır. Her dönüştürme yeni bir dosya kaydeder; açık belge değişmez.

# Yazdırma {#print}

1. [[shortcut:print]] tuşlarına basın ya da [[icon:Printer]] [[ui:toolbar.print]] düğmesine tıklayın. Çok dar bir pencerede [[ui:toolbar.print]] [[icon:Ellipsis]] [[ui:toolbar.more]] menüsündedir.
2. [[ui:printing.printer]], [[ui:printing.copies]] ve [[ui:printing.range]] seçin.
3. [[ui:printing.preview]] bölümüne bakın, sonra [[ui:printing.print]] düğmesine basın.

## Seçenekler

- [[ui:printing.parity]], [[ui:printing.paper]], [[ui:printing.orientation]].
- [[ui:printing.scale]]: [[ui:printing.scales.fit]], [[ui:printing.scales.actual]] ya da bir yüzde.
- [[ui:printing.layout]] ve [[ui:printing.booklet]]: bir kâğıda birden çok sayfa basmak ya da kitapçık katlamak için.
- [[ui:printing.duplex]] ve [[ui:printing.color]], yazıcı destekliyorsa.
- [[ui:printing.parts]]: notlarıyla belge, yalnızca belge ya da yalnızca form alanları.

[[ui:printing.systemDialog]] bunun yerine bilinen Windows penceresiyle yazdırır; [[ui:printing.preferences]] yazıcının kendi ayarlarını açar. Pencerenin başlangıç seçimleri [[settings:print|Yazdırma ayarlarında]] belirlenir.

> [[ui:printing.systemDialog]] ile Microsoft Print to PDF gibi dosya yazan bir yazıcı da seçebilirsiniz. Böyle bir yazıcı dosyanın adını kendisi sorar: açık belgeyi asla seçmeyin, yoksa belge kendi baskı görüntüsüyle değiştirilir ve yazısı, notları, form alanları artık seçilemez, değiştirilemez.

# Sesli okuma {#read-aloud}

Program belgeyi Windows'un sesleriyle, internet olmadan sesli okuyabilir.

1. Okumanın başlayacağı sayfaya gidin ya da okunacak metni seçin.
2. Araç çubuğunda [[icon:Volume2]] [[ui:speech.readAloud]] düğmesine tıklayın ya da [[shortcut:readAloud]] tuşlarına basın.
3. Okunan cümle vurgulanır ve görünüm onu sayfadan sayfaya izler.

- Alttaki çubuk okumayı duraklatır ve sürdürür ([[shortcut:readAloudPause]]), durdurur ([[shortcut:readAloudStop]]) ve hızı değiştirir.
- Ses belgenin diline göre seçilir. Başka bir ses seçmek için [[settings:view|Görüntüleme ayarlarını]] açın.
- Windows'ta hiç ses yoksa program bunu söyler; düğmesi Windows'un ses eklenen sayfasını açar. Belgenin dilinde ses yoksa belgeyi başka bir ses okur; o dilde bir ses eklemek için bkz. [[page:faq|Sorular ve cevaplar]].

> Sahibinin ne kopyalamaya ne de erişilebilirliğe izin verdiği bir belge sesli okunamaz.

# Değişiklikleri kurtarma {#recovery}

Siz çalışırken program kaydedilmemiş değişikliklerinizi bir kenarda saklar. Program beklenmedik biçimde kapanırsa bir sonraki açılışta [[ui:recovery.title]] penceresini gösterir:

- [[ui:recovery.restore]] belgeyi değişikliklerinizle yeniden açar. Onları saklamak için kaydedin.
- [[ui:recovery.discard]] değişiklikleri atar; [[ui:recovery.discardAll]] hepsini atar.
- [[ui:recovery.later]] bir sonraki açılışta yeniden sorar.

Bu, [[settings:saving|Kaydetme ayarlarında]] [[ui:settings.saving.autoRecovery]] seçeneğiyle belirlenir.

> Değişiklikler yalnızca aynı ve değişmemiş dosyaya geri yüklenebilir. Şifreli belgelerin değişiklikleri hiç saklanmaz ve kurtarılamaz; onları sık sık kaydedin.

## Değişikliklerin saklanmadığı durumlar

Şu durumlarda değişiklikler saklanmaz ve bir çökmeden sonra geri yüklenemez; bu yüzden sık sık kaydedin:

- [[ui:settings.saving.autoRecovery]] kapalıyken;
- şifreli belgelerde;
- dosya burada açıldıktan sonra başka bir program onu değiştirdiyse;
- kurtarma, belgede kaydedilmemiş değişiklikler varken açıldıysa: saklama, belgenin bir sonraki kaydedilişinde başlar;
- bir belgenin kaydı çok büyürse (örneğin büyük dosyalardan çok sayfa eklenince) ya da 100 belgenin değişiklikleri zaten saklanıyorsa: saklama, belge kaydedilene kadar durur.

# Ayarlar {#settings}

Ayarları [[icon:Settings]] [[ui:settings.title]] düğmesiyle ya da [[shortcut:settings]] ile açın. Bir değişiklik hemen uygulanır. Her sekmenin kendi [[ui:settings.reset]] düğmesi vardır.

- [[settings:general|Genel]]: dil, tema, son belgeleri yeniden açma ve varsayılan PDF programı.
- [[settings:view|Görüntüleme]]: varsayılan yakınlaştırma ve düzen, kenar çubuğu, kaydırma ve okuma modu.
- [[settings:saving|Kaydetme]]: [[shortcut:save]] dosyanın üzerine mi kaydetsin yoksa nereye diye mi sorsun, ve değişiklikleri kurtarma.
- [[settings:notes|Notlar ve imzalar]]: yazar adınız, yeni notların renkleri ve kayıtlı imzalar.
- [[settings:print|Yazdırma]]: yazdırma penceresinin başlangıç seçimleri.
- [[settings:shortcuts|Klavye kısayolları]] ve [[settings:about|Hakkında]]. Hakkında; sürümü ve lisansları gösterir, web tarayıcınızda açılan [[ui:about.sourceCode]] bağlantısını da içerir.

# Sorular ve cevaplar {#faq}

## Notlarım Adobe Reader'da görünür mü?

Evet. Notlar, işaretlemeler, çizimler ve imzalar PDF'e standart açıklamalar olarak kaydedilir; Adobe Reader ve başka PDF programları onları gösterir. Önce belgeyi [[shortcut:save]] ile kaydedin.

## Neden Word dosyası biraz farklı görünüyor?

PDF her harfin sayfada nerede durduğunu kaydeder; Word dosyası ise akan paragraflar kaydeder. Dönüştürme paragrafları yeniden kurar, bu yüzden birkaç sütunlu sayfalar, tablolar ve serbest duran resimler tam olarak korunmayabilir.

## Programı varsayılan PDF programı nasıl yaparım?

[[settings:general|Genel ayarları]] açın ve [[ui:settings.general.defaultApp]] altında [[ui:settings.general.defaultAppButton]] düğmesine basın. Windows, PDF dosyalarını hangi programın açacağını seçtiğiniz sayfayı açar.

## Programı nasıl kaldırırım?

[[settings:general|Genel ayarları]] açın ve en alttaki [[ui:uninstall.button]] düğmesine basın. Program, kaydedilmemiş değişiklikleri sorduktan sonra kapanır ve kaldırma programı açılır; siz orada onaylamadan hiçbir şey kaldırılmaz. Programı Microsoft Store’dan yüklediyseniz düğmenin adı [[ui:uninstall.openApps]] olur: Windows’un yüklü uygulamalar listesi açılır, orada programı bulup Kaldır’ı seçin.

Belgeleriniz hiçbir zaman silinmez. Kaldırma programı, ayarlarınızı ve kayıtlı imzalarınızı yalnızca siz isterseniz siler. Store sürümünde Windows bunları programla birlikte siler.

## Formum neden hesap yapmıyor?

Bazı formlar alanları PDF'in içindeki betiklerle toplar. Program, güvenlik için PDF dosyalarındaki betikleri çalıştırmaz; bu yüzden böyle alanlar dosyadaki değerde kalır. Onları kendiniz doldurun ya da form betiklerini çalıştıran bir program kullanın.

## Türkçe ses nasıl eklenir?

1. Windows Ayarlar'ı açın, sonra Zaman ve dil, sonra Konuşma.
2. Sesler bölümünde Ses ekle'yi, sonra Türkçe'yi seçin.
3. Yüklenince onu [[settings:view|Görüntüleme ayarlarında]] seçin. Listede henüz yoksa programı yeniden başlatın.

## İnternet gerekiyor mu, dosyalarım bir yere gönderiliyor mu?

Hayır. Program internet olmadan çalışır ve hiçbir şey göndermez: ne belgeleri ne de kullanım bilgisini. Yalnızca kendiniz tıkladığınız bağlantılar, örneğin LibreOffice indirme sayfası, web tarayıcınızda açılır.

## Programı nasıl değerlendirebilirim?

Ayarlarda [[settings:about|Hakkında]] sekmesini açın ve [[ui:about.rate]] düğmesine tıklayın. Microsoft Store programın sayfasında açılır; orada yıldız verebilir ve yorum yazabilirsiniz. Program sizden kendiliğinden hiçbir zaman değerlendirme istemez.

# Klavye kısayolları {#shortcuts}

Kısayolu olan bütün komutlar, grup grup. Aynı liste [[settings:shortcuts|Klavye kısayolları ayarlarında]] da vardır.
