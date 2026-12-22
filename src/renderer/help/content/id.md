# Memulai {#start}

Program ini membuka, membaca, memberi anotasi, mengisi, menandatangani, dan mencetak file PDF. Program ini bekerja sepenuhnya di komputer ini: tidak memerlukan koneksi internet dan tidak mengirim apa pun ke mana pun.

## Jendela

- Bilah alat di bagian atas berisi perintah yang paling sering digunakan. Arahkan penunjuk ke tombol untuk melihat namanya dan pintasan keyboard-nya.
- Setiap dokumen yang terbuka memiliki tab di atas bilah alat. Klik tab untuk menampilkan dokumennya di depan; [[shortcut:nextTab]] dan [[shortcut:prevTab]] berpindah antar-tab.
- [[icon:PanelLeft]] [[ui:toolbar.toggleSidebar]] ([[shortcut:toggleSidebar]]) menampilkan bilah samping berisi halaman, daftar isi dokumen, dan penanda Anda.
- [[icon:PenTool]] [[ui:toolbar.tools]] membuka panel alat di sebelah kanan: catatan, menggambar, tanda tangan, alat halaman, dan konversi.
- [[icon:Settings]] [[ui:settings.title]] ([[shortcut:settings]]) mengubah tampilan dan cara kerja program.
- [[icon:CircleHelp]] [[ui:help.title]] membuka bantuan ini, [[ui:tour.show]] (tur singkat saat pertama kali dijalankan), dan [[ui:report.menu]], yang menyiapkan laporan tentang suatu masalah untuk Anda salin atau simpan; program tidak mengirim apa pun.

## Langkah pertama

1. Buka PDF dengan [[icon:FolderOpen]] [[ui:toolbar.open]] atau [[shortcut:open]]. Lihat [[page:open|Membuka dokumen]].
2. Berpindah antarhalaman dengan roda gulir, atau ketik nomor halaman di kotak pada bilah alat ([[shortcut:goToPage]] membawa Anda ke kotak itu); pada tampilan satu halaman, [[shortcut:nextPage]] dan [[shortcut:prevPage]] membalik halaman.
3. Tambahkan catatan atau tanda tangan dari [[icon:PenTool]] [[ui:toolbar.tools]]. Lihat [[page:notes|Catatan dan penandaan]].
4. Simpan perubahan Anda dengan [[icon:Save]] [[ui:settings.shortcuts.commands.save]] atau [[shortcut:save]]. Jika Anda membuka file dari daftar file terbaru atau menyeretnya ke jendela, program akan bertanya di mana file itu disimpan saat pertama kali menyimpan.

> Tekan [[shortcut:help]] kapan saja untuk membuka bantuan ini. Kotak pencariannya menemukan setiap halaman yang menyebutkan sebuah kata.

## Menyimpan

- [[icon:Save]] [[ui:settings.shortcuts.commands.save]] ([[shortcut:save]]) di bilah alat menyimpan dokumen. Tombol ini tampak redup selama tidak ada yang perlu disimpan.
- [[icon:SavePen]] [[ui:settings.shortcuts.commands.saveAs]] ([[shortcut:saveAs]]) menyimpan dokumen dengan nama lain atau di folder lain.
- Di jendela yang sempit, [[ui:settings.shortcuts.commands.saveAs]] ada di menu [[icon:Ellipsis]] [[ui:toolbar.more]]; di jendela yang sangat sempit, [[ui:toolbar.print]] juga ada di sana.
- [[settings:saving|Pengaturan Penyimpanan]] menentukan apakah [[shortcut:save]] menyimpan dengan menimpa file atau selalu menanyakan lokasinya. Jika selalu menanyakan, [[ui:settings.shortcuts.commands.save]] tidak pernah redup.

# Membuka dokumen {#open}

## Membuka file

- Klik [[icon:FolderOpen]] [[ui:toolbar.open]] di bilah alat, atau tekan [[shortcut:open]], lalu pilih satu atau beberapa file PDF.
- Atau seret file PDF dari File Explorer ke jendela.
- Jika tidak ada dokumen yang terbuka, layar awal menampilkan [[ui:welcome.open]] dan file yang baru-baru ini Anda buka di bawah [[ui:welcome.recent]]. Klik salah satunya untuk membukanya lagi; [[icon:X]] [[ui:welcome.remove]] menghapusnya dari daftar.
- Untuk membuka file PDF dari File Explorer dengan klik dua kali, jadikan program ini sebagai program PDF default: lihat [[page:faq|Tanya jawab]].

## Tab

Setiap dokumen terbuka di tabnya sendiri. Tutup tab dengan [[icon:X]] miliknya atau dengan [[shortcut:closeTab]]. Jika dokumen memiliki perubahan yang belum disimpan, program akan bertanya terlebih dahulu apakah perubahan tersebut ingin disimpan.

Klik kanan tab, atau tekan Shift+F10 pada tab, untuk dua perintah lagi: [[ui:convert.showInFolder]] menampilkan filenya di File Explorer, dan [[ui:tabs.copyPath]] menyalin jalur lengkap file ke clipboard. Untuk file di folder bersama jaringan, hanya [[ui:tabs.copyPath]] yang tersedia.

## Dokumen yang dilindungi kata sandi

Dokumen yang memerlukan kata sandi untuk dibuka akan memintanya sebelum ditampilkan. Ketik kata sandi lalu pilih [[ui:password.ok]]. Kata sandi hanya disimpan selama tab terbuka.

> Beberapa dokumen membatasi apa yang boleh dilakukan dengannya: mencetak, menyalin teks, menambahkan catatan, mengisi formulir, atau mengubah halaman. Program mematuhi batasan ini dan memberi tahu jika sesuatu tidak diizinkan.

## File yang rusak

Jika file rusak, program mencoba memperbaikinya agar dapat dibuka, dan memberi tahu Anda. Simpan dokumen yang diperbaiki dengan nama baru menggunakan [[shortcut:saveAs]] untuk menyimpannya.

# Melihat halaman {#view}

## Zoom

- [[icon:ZoomIn]] [[ui:toolbar.zoomIn]] ([[shortcut:zoomIn]]) dan [[icon:ZoomOut]] [[ui:toolbar.zoomOut]] ([[shortcut:zoomOut]]) memperbesar atau memperkecil halaman. Ctrl bersama roda gulir juga melakukan zoom.
- Menu zoom di antara keduanya menyediakan [[ui:toolbar.fitPage]] ([[shortcut:fitPage]]), [[ui:toolbar.fitWidth]] ([[shortcut:fitWidth]]), dan ukuran dari 50% hingga 400%. [[shortcut:zoomReset]] menampilkan halaman dalam ukuran sebenarnya.

## Tata letak halaman

Menu [[ui:toolbar.viewMode]] memilih cara halaman ditata:

- [[icon:File]] [[ui:toolbar.viewSingle]]: satu halaman setiap kali; [[shortcut:nextPage]] dan [[shortcut:prevPage]] membalik halaman.
- [[icon:StretchVertical]] [[ui:toolbar.viewContinuous]]: halaman tersusun dari atas ke bawah.
- [[icon:BookOpen]] [[ui:toolbar.viewTwoPage]]: dua halaman berdampingan, seperti buku yang terbuka.

[[shortcut:firstPage]] dan [[shortcut:lastPage]] membuka halaman pertama dan terakhir. [[shortcut:goToPage]] menempatkan kursor di kotak nomor halaman pada bilah alat: ketik nomor lalu tekan Enter.

## Memutar tampilan

[[icon:RotateCw]] [[ui:toolbar.rotate]] ([[shortcut:rotateView]]) memutar halaman seperempat putaran untuk dibaca. Ini tidak mengubah file; untuk memutar halaman di dalam file, lihat [[page:pages|Mengatur halaman]].

## Layar penuh dan presentasi

- [[icon:Maximize]] [[ui:toolbar.fullscreen]] ([[shortcut:fullscreen]]) menyembunyikan bingkai jendela. [[shortcut:exitFullscreen]] keluar dari mode ini.
- [[shortcut:presentation]] memulai presentasi: satu halaman memenuhi layar, tanpa bilah. Spasi dan [[shortcut:nextPage]] maju, Backspace dan [[shortcut:prevPage]] mundur, [[shortcut:exitFullscreen]] mengakhirinya.

## Mode baca

Menu [[ui:toolbar.viewMode]] juga mengubah warna halaman agar lebih mudah dibaca. Hanya halaman di layar yang berubah: sorotan pencarian, bidang formulir, hasil cetak, dan file yang disimpan tetap seperti aslinya.

- [[ui:toolbar.readingNormal]]: halaman seperti aslinya.
- [[ui:toolbar.readingNight]]: halaman gelap dengan teks terang, untuk membaca dalam gelap.
- [[ui:toolbar.readingSepia]]: warna hangat seperti kertas.
- [[ui:toolbar.readingContrast]]: hanya dua warna yang kuat. Pilih warnanya di [[settings:view|pengaturan Tampilan]] pada [[ui:settings.view.contrastColors]].

## Dua dokumen berdampingan

[[icon:Columns2]] [[ui:split.menu]] menampilkan dokumen lain yang terbuka di samping dokumen aktif. Pilih dokumen dari menu, atau pilih [[ui:split.openOther]] untuk membuka file.

- Setiap sisi digulir dan di-zoom secara terpisah. Klik salah satu sisi untuk menjadikan dokumennya aktif: bilah alat, bilah samping, pencarian, dan alat bekerja pada dokumen itu.
- [[ui:split.swap]] menukar kedua sisi; [[ui:split.close]] kembali menampilkan satu dokumen.
- Di jendela yang sempit, perintah ini ada di menu [[icon:Ellipsis]] [[ui:toolbar.more]].

# Mencari {#search}

1. Tekan [[shortcut:find]] atau klik [[icon:Search]] [[ui:toolbar.search]].
2. Ketik yang Anda cari. Pencarian dimulai saat Anda mengetik, dan setiap kecocokan disorot di halaman.
3. Enter atau [[icon:ChevronDown]] [[ui:search.next]] menuju kecocokan berikutnya, Shift+Enter atau [[icon:ChevronUp]] [[ui:search.prev]] ke kecocokan sebelumnya. Penghitung menunjukkan kecocokan yang sedang Anda lihat.

- [[ui:search.caseSensitive]] hanya menemukan kecocokan dengan huruf besar dan kecil yang sama.
- [[shortcut:exitFullscreen]] atau [[icon:X]] [[ui:search.close]] menutup pencarian.

> Dokumen hasil pindaian terdiri dari gambar halaman: teksnya tidak dapat dicari atau disalin.

# Memilih dan menyalin teks {#select-copy}

- Seret mouse di atas teks untuk memilihnya, lalu tekan Ctrl+C untuk menyalinnya.
- [[shortcut:selectAll]] memilih semua teks dokumen; lalu Ctrl+C menyalin teks setiap halaman, termasuk halaman yang belum Anda lihat.
- Sebelum menyeret di atas teks, pilih [[icon:MousePointer2]] [[ui:tools.select]] di panel alat jika alat lain sedang digunakan.

> Dokumen yang pemiliknya tidak mengizinkan penyalinan tidak dapat disalin; program akan memberi tahu Anda.

Untuk menyimpan semua teks ke file, lihat [[page:convert|Mengonversi]].

# Catatan dan penandaan {#notes}

Klik [[icon:PenTool]] [[ui:toolbar.tools]] untuk membuka panel alat. Pilih alat; [[icon:MousePointer2]] [[ui:tools.select]] kembali ke mode memilih. Saat alat dipilih, kotak kecil di samping panel menyediakan warna, ketebalan, atau ukuran font-nya.

## Menandai teks

1. Pilih [[icon:Highlighter]] [[ui:tools.highlight]], [[icon:Underline]] [[ui:tools.underline]], atau [[icon:Strikethrough]] [[ui:tools.strikeout]].
2. Seret di atas teks yang ingin ditandai.

## Komentar dan teks

- [[icon:StickyNote]] [[ui:tools.note]]: klik pada halaman untuk menambahkan catatan tempel, lalu ketik komentarnya.
- [[icon:Type]] [[ui:tools.freetext]]: klik pada halaman dan ketik teks yang akan tampil di halaman itu sendiri.

> Teks bahasa Tionghoa, Jepang, atau Korea tanpa spasi tetap berada di satu baris dalam kotak teks dan terpotong di tepi kotak, juga di file yang disimpan dan saat dicetak: tekan Enter di tempat baris baru harus dimulai. Teks bahasa Tionghoa di kotak teks dan bidang formulir disimpan dengan font Microsoft YaHei dari Windows; jika Windows tidak memilikinya (beberapa edisi), font tidak disertakan dalam file, dan program lain hanya menampilkan teksnya jika memiliki font Tionghoa. Teks bahasa Jepang dan Korea di kotak teks dan bidang formulir disimpan tanpa fontnya: di komputer atau ponsel yang tidak memiliki font yang sesuai, teks itu mungkin tampak berbeda atau tidak muncul.

## Menggambar

- [[icon:Pen]] [[ui:tools.pen]] menggambar secara bebas; [[icon:Eraser]] [[ui:tools.eraser]] menghapus yang digambar pena.
- [[icon:Square]] [[ui:tools.rect]], [[icon:Circle]] [[ui:tools.ellipse]], [[icon:Minus]] [[ui:tools.line]], dan [[icon:MoveUpRight]] [[ui:tools.arrow]] menggambar bentuk. Tahan Shift agar bentuk tetap persegi atau bulat, atau agar garis mengikuti kelipatan 45°.

## Mengubah catatan

Dengan [[icon:MousePointer2]] [[ui:tools.select]], klik catatan untuk memilihnya. Seret untuk memindahkannya; tombol panah menggesernya sedikit. Bilah di atasnya mengubah warnanya, [[icon:MessageSquare]] [[ui:annot.comment]] menampilkan komentarnya, dan [[icon:Trash2]] [[ui:annot.delete]] ([[shortcut:deleteSelection]]) menghapusnya.

- [[icon:Undo2]] [[ui:tools.undo]] ([[shortcut:undo]]) dan [[icon:Redo2]] [[ui:tools.redo]] ([[shortcut:redo]]) membatalkan perubahan atau melakukannya lagi.
- Simpan dengan [[shortcut:save]]. Catatan disimpan di PDF sebagai anotasi standar, sehingga program PDF lain juga menampilkannya.
- Nama yang ditulis ke catatan Anda diatur di [[settings:notes|pengaturan Catatan dan tanda tangan]].

# Menandatangani {#signature}

1. Buka [[icon:PenTool]] [[ui:toolbar.tools]] dan pilih [[icon:Signature]] [[ui:tools.signature]].
2. Pilih tanda tangan yang tersimpan, atau buat yang baru: [[ui:signature.draw]] dengan mouse atau pena, atau ambil [[ui:signature.fromImage]] (foto atau hasil pindaian; [[ui:signature.removeWhite]] hanya menyisakan tintanya).
3. Pilih [[ui:signature.saveAndUse]].
4. Klik pada halaman di tempat tanda tangan akan diletakkan. Seret tanda tangan atau sudutnya untuk memindahkannya atau mengubah ukurannya.
5. Simpan dokumen dengan [[shortcut:save]].

- [[icon:ImagePlus]] [[ui:tools.image]] menempatkan gambar (PNG atau JPEG) dengan cara yang sama.
- Tanda tangan yang tersimpan hanya ada di komputer ini. Hapus tanda tangan di dialog tanda tangan atau di [[settings:notes|pengaturan Catatan dan tanda tangan]].

> Tanda tangan ini adalah gambar dari tanda tangan tulisan tangan Anda. Ini bukan tanda tangan digital (bersertifikat).

# Mengisi formulir {#forms}

- Klik bidang formulir lalu ketik. Kotak centang dan tombol opsi cukup diklik; daftar terbuka dengan sekali klik.
- Tab menuju bidang berikutnya, Shift+Tab ke bidang sebelumnya, juga di halaman-halaman berikutnya.
- Simpan formulir yang sudah diisi dengan [[shortcut:save]], atau salinannya dengan [[shortcut:saveAs]].
- Untuk mencetak hanya isian Anda pada formulir cetak, pilih [[ui:printing.partsOf.forms]] pada [[ui:printing.parts]] di dialog cetak.

> Program tidak menjalankan skrip di dalam file PDF, sehingga bidang yang dihitung sendiri oleh formulir tetap berisi nilai yang ada di file. Lihat [[page:faq|Tanya jawab]].

# Penanda dan daftar isi {#bookmarks}

## Penanda Anda

- Tekan [[shortcut:addBookmark]] untuk menandai halaman yang sedang Anda buka.
- Penanda Anda tercantum di bilah samping pada [[ui:sidebar.bookmarks]]. Klik salah satunya untuk membuka halamannya.
- Klik dua kali penanda atau tekan F2 untuk mengganti namanya; [[icon:X]] menghapusnya.

> Penanda disimpan oleh program di komputer ini, bukan di file PDF.

## Daftar isi dokumen

Jika dokumen memiliki daftar isi, bilah samping menampilkannya pada [[ui:sidebar.outline]]. Klik entri untuk membukanya.

# Mengekspor catatan {#export-notes}

1. Buka [[icon:PenTool]] [[ui:toolbar.tools]].
2. Klik [[icon:FileDown]] [[ui:tools.exportNotes]].
3. Pilih [[ui:export.asText]] atau [[ui:export.asPdf]], lalu lokasi penyimpanannya.

Daftar ini memuat setiap catatan dan komentar beserta halaman, jenis, penulis, dan tanggalnya.

# Mengatur halaman {#pages}

Buka bilah samping ([[shortcut:toggleSidebar]]) dan pilih [[ui:sidebar.pages]]. Gambar mini menampilkan setiap halaman.

- Klik halaman untuk memilihnya; Ctrl+klik dan Shift+klik memilih lebih banyak. Panah atas dan panah bawah berpindah dalam daftar.
- Seret halaman yang dipilih untuk memindahkannya, atau tekan Ctrl+panah atas dan Ctrl+panah bawah.
- Tombol di atas gambar mini bekerja pada halaman yang dipilih: [[icon:RotateCcw]] [[ui:pages.rotateLeft]], [[icon:RotateCw]] [[ui:pages.rotateRight]], [[icon:Trash2]] [[ui:pages.delete]], [[icon:FilePlus]] [[ui:pages.insertBlank]], [[icon:FileInput]] [[ui:pages.insertFile]], dan [[icon:FileOutput]] [[ui:pages.extract.label]].
- Klik kanan gambar mini untuk perintah yang sama. Delete menghapus halaman yang dipilih; Ctrl+A memilih semua halaman.
- Panel alat memiliki alat halaman yang sama pada [[ui:pages.section]].

[[shortcut:undo]] membatalkan perubahan. Simpan dengan [[shortcut:save]] untuk mempertahankan urutan baru.

> [[ui:pages.extract.label]] menyimpan halaman yang dipilih sebagai file baru dan tidak mengubah dokumen.

# Menggabungkan dan memisahkan {#merge-split}

## Menggabungkan file

1. Buka [[icon:PenTool]] [[ui:toolbar.tools]] dan klik [[icon:Combine]] [[ui:pages.merge.label]].
2. [[ui:pages.merge.add]] menambahkan file PDF ke daftar; [[ui:pages.merge.up]], [[ui:pages.merge.down]], dan [[ui:pages.merge.remove]] mengatur daftar.
3. Pilih [[ui:pages.merge.run]] dan lokasi penyimpanan file baru.

Jika tidak ada dokumen yang terbuka, [[icon:Combine]] [[ui:pages.merge.label]] juga ada di layar awal. Saat itu daftarnya masih kosong, dan setelah file baru disimpan, pesannya menawarkan untuk membukanya.

## Memisahkan dokumen

1. Klik [[icon:Split]] [[ui:pages.split.label]] di panel alat.
2. Pilih [[ui:pages.split.byRanges]], [[ui:pages.split.every]], atau [[ui:pages.split.chunks]].
3. Pilih [[ui:pages.split.run]] dan folder untuk file-file baru.

> Keduanya membuat file baru; dokumen yang terbuka tidak berubah.

# Kompres, kata sandi, tanda air {#tools}

Fitur-fitur ini ada di panel alat ([[icon:PenTool]] [[ui:toolbar.tools]]), pada [[ui:pages.section]].

## Mengompres

[[icon:Shrink]] [[ui:pages.compress.label]] menyimpan salinan dokumen yang lebih kecil. Pilih tingkat: rendah mempertahankan gambar seperti aslinya, tinggi menghasilkan file terkecil.

## Kata sandi

[[icon:KeyRound]] [[ui:pages.protect.label]] menyimpan salinan dengan kata sandi, atau tanpa kata sandi.

- [[ui:pages.protect.userPassword]] diminta sebelum dokumen terbuka.
- [[ui:pages.protect.ownerPassword]] melindungi hal yang diizinkan pada [[ui:pages.protect.allow]]: mencetak, menyalin teks, menambahkan catatan, mengisi formulir, dan mengubah halaman.

## Tanda air, nomor halaman, header dan footer

- [[icon:Droplet]] [[ui:pages.overlay.watermark]] menuliskan teks melintang di halaman.
- [[icon:Hash]] [[ui:pages.overlay.pageNumbers]] memberi nomor pada halaman.
- [[icon:PanelTop]] [[ui:pages.overlay.headerFooter]] menuliskan teks di bagian atas atau bawah halaman.

Pilih teks, ukuran, dan tempatnya, serta halaman mana (kosong berarti semua), lalu [[ui:pages.overlay.apply]]. Fitur ini mengubah dokumen yang terbuka: [[shortcut:undo]] membatalkannya, [[shortcut:save]] menyimpannya.

# Mengonversi {#convert}

Di panel alat ([[icon:PenTool]] [[ui:toolbar.tools]]), pada [[ui:convert.section]]:

- [[icon:FileImage]] [[ui:convert.image.label]]: halaman sebagai gambar PNG atau JPG.
- [[icon:FileText]] [[ui:convert.text.label]]: teks dokumen sebagai file teks.
- [[icon:FileType]] [[ui:convert.word.label]]: file Word (.docx) untuk diedit.
- [[icon:Images]] [[ui:convert.images.label]]: PDF yang terdiri dari gambar, satu per halaman.
- [[icon:FileInput]] [[ui:convert.wordToPdf.label]]: PDF dari file Word. Fitur ini memerlukan Microsoft Word atau LibreOffice di komputer.

Dua yang terakhir juga ada di layar awal, saat tidak ada dokumen yang terbuka. Setiap konversi menyimpan file baru; dokumen yang terbuka tidak berubah.

# Mencetak {#print}

1. Tekan [[shortcut:print]] atau klik [[icon:Printer]] [[ui:toolbar.print]]. Di jendela yang sangat sempit, [[ui:toolbar.print]] ada di menu [[icon:Ellipsis]] [[ui:toolbar.more]].
2. Pilih [[ui:printing.printer]], [[ui:printing.copies]], dan [[ui:printing.range]].
3. Periksa [[ui:printing.preview]], lalu pilih [[ui:printing.print]].

## Pilihan

- [[ui:printing.parity]], [[ui:printing.paper]], [[ui:printing.orientation]].
- [[ui:printing.scale]]: [[ui:printing.scales.fit]], [[ui:printing.scales.actual]], atau persentase.
- [[ui:printing.layout]] dan [[ui:printing.booklet]], untuk mencetak lebih banyak halaman pada satu lembar atau melipat buklet.
- [[ui:printing.duplex]] dan [[ui:printing.color]], jika printer mendukungnya.
- [[ui:printing.parts]]: dokumen beserta catatannya, hanya dokumen, atau hanya bidang formulir.

[[ui:printing.systemDialog]] mencetak melalui dialog Windows yang biasa; [[ui:printing.preferences]] membuka pengaturan printer itu sendiri. Pilihan awal dialog diatur di [[settings:print|pengaturan Pencetakan]].

> Dengan [[ui:printing.systemDialog]] Anda juga dapat memilih printer yang menulis file, seperti Microsoft Print to PDF. Printer seperti itu menanyakan sendiri nama filenya: jangan pernah memilih dokumen yang sedang terbuka, karena dokumen itu akan diganti dengan gambar cetaknya sendiri, yang teks, catatan, dan bidang formulirnya tidak bisa lagi dipilih atau diubah.

# Membacakan {#read-aloud}

Program dapat membacakan dokumen dengan suara Windows, tanpa internet.

1. Buka halaman tempat pembacaan dimulai, atau pilih teks yang ingin dibacakan.
2. Klik [[icon:Volume2]] [[ui:speech.readAloud]] di bilah alat, atau tekan [[shortcut:readAloud]].
3. Kalimat yang sedang dibaca disorot, dan tampilan mengikutinya dari halaman ke halaman.

- Bilah di bagian bawah menjeda dan melanjutkan ([[shortcut:readAloudPause]]), menghentikan ([[shortcut:readAloudStop]]), dan mengubah kecepatan.
- Suara dipilih sesuai bahasa dokumen. Untuk memilih suara lain, buka [[settings:view|pengaturan Tampilan]].
- Jika Windows sama sekali tidak memiliki suara, program akan memberi tahu, dan tombolnya membuka halaman Windows tempat suara ditambahkan. Jika tidak ada suara yang berbahasa sama dengan dokumen, suara lain yang akan membacanya; untuk menambahkan suara, lihat [[page:faq|Tanya jawab]].

> Dokumen yang pemiliknya tidak mengizinkan penyalinan maupun aksesibilitas tidak dapat dibacakan.

# Memulihkan perubahan {#recovery}

Selama Anda bekerja, program menyimpan perubahan yang belum disimpan secara terpisah. Jika program tertutup secara tidak terduga, saat dimulai berikutnya program menampilkan [[ui:recovery.title]]:

- [[ui:recovery.restore]] membuka dokumen lagi dengan perubahan Anda. Simpan dokumen untuk mempertahankannya.
- [[ui:recovery.discard]] membuang perubahan; [[ui:recovery.discardAll]] membuang semuanya.
- [[ui:recovery.later]] bertanya lagi saat program dimulai berikutnya.

Ini diatur di [[settings:saving|pengaturan Penyimpanan]] pada [[ui:settings.saving.autoRecovery]].

> Perubahan hanya dapat dipulihkan ke file yang sama dan tidak berubah. Dokumen yang dilindungi kata sandi tidak pernah dicatat, jadi perubahannya tidak dapat dipulihkan: sering-seringlah menyimpannya.

## Kapan tidak ada yang dicatat

Dalam kasus berikut, perubahan tidak dicatat dan tidak dapat dipulihkan setelah crash, jadi sering-seringlah menyimpan:

- selama [[ui:settings.saving.autoRecovery]] dinonaktifkan;
- untuk dokumen yang dilindungi kata sandi;
- jika program lain mengubah file setelah file itu dibuka di sini;
- jika pemulihan diaktifkan saat dokumen sudah memiliki perubahan yang belum disimpan: pencatatan dimulai saat dokumen disimpan berikutnya;
- jika catatan satu dokumen menjadi sangat besar (misalnya setelah menyisipkan banyak halaman dari file besar) atau perubahan 100 dokumen sudah disimpan: pencatatan berhenti sampai dokumen disimpan.

# Pengaturan {#settings}

Buka pengaturan dengan [[icon:Settings]] [[ui:settings.title]] atau [[shortcut:settings]]. Perubahan langsung diterapkan. Setiap tab memiliki [[ui:settings.reset]] sendiri.

- [[settings:general|Umum]]: bahasa, tema, membuka kembali dokumen terakhir, dan program PDF default.
- [[settings:view|Tampilan]]: zoom dan tata letak default, bilah samping, pengguliran, dan mode baca.
- [[settings:saving|Penyimpanan]]: apakah [[shortcut:save]] menyimpan dengan menimpa file atau menanyakan lokasinya, dan pemulihan perubahan.
- [[settings:notes|Catatan dan tanda tangan]]: nama penulis Anda, warna catatan baru, dan tanda tangan tersimpan.
- [[settings:print|Pencetakan]]: pilihan awal dialog cetak.
- [[settings:shortcuts|Pintasan keyboard]] dan [[settings:about|Tentang]]. Tentang menampilkan versi dan lisensi, dengan tautan ke [[ui:about.sourceCode]] program, yang terbuka di browser web Anda.

# Tanya jawab {#faq}

## Apakah catatan saya akan tampil di Adobe Reader?

Ya. Catatan, penandaan, gambar, dan tanda tangan disimpan di PDF sebagai anotasi standar, yang ditampilkan oleh Adobe Reader dan program PDF lainnya. Simpan dokumen dengan [[shortcut:save]] terlebih dahulu.

## Mengapa file Word terlihat sedikit berbeda?

PDF mencatat posisi setiap huruf pada halaman; file Word mencatat paragraf yang mengalir. Konversi menyusun ulang paragraf, sehingga halaman dengan beberapa kolom, tabel, atau gambar mengambang mungkin tidak dipertahankan secara persis.

## Bagaimana cara menjadikan program ini program PDF default?

Buka [[settings:general|pengaturan Umum]] dan pilih [[ui:settings.general.defaultAppButton]] pada [[ui:settings.general.defaultApp]]. Windows lalu membuka halaman tempat Anda memilih program yang membuka file PDF.

## Bagaimana cara menghapus instalan program ini?

Buka [[settings:general|pengaturan Umum]] dan pilih [[ui:uninstall.button]] di bagian paling bawah. Program menanyakan perubahan yang belum disimpan lalu ditutup, kemudian program penghapus instalan terbuka; tidak ada yang dihapus sebelum Anda mengonfirmasinya di sana. Jika Anda menginstal program dari Microsoft Store, tombolnya adalah [[ui:uninstall.openApps]]: daftar aplikasi yang diinstal di Windows terbuka, lalu cari program di sana dan pilih opsi untuk menghapus instalannya.

Dokumen Anda tidak pernah dihapus. Program penghapus instalan menghapus pengaturan dan tanda tangan tersimpan hanya jika Anda memintanya. Pada versi Store, Windows menghapusnya bersama program.

## Mengapa formulir saya tidak menghitung?

Beberapa formulir menjumlahkan bidang dengan skrip di dalam PDF. Demi keamanan, program tidak menjalankan skrip di file PDF, sehingga bidang tersebut tetap berisi nilai yang ada di file. Isi sendiri bidang tersebut, atau gunakan program yang menjalankan skrip formulir.

## Bagaimana cara menambahkan suara untuk bahasa lain?

1. Buka Pengaturan Windows, lalu Waktu & bahasa, lalu Ucapan.
2. Pada bagian suara, pilih Tambahkan suara, lalu bahasa yang Anda inginkan.
3. Setelah terinstal, pilih suara tersebut di [[settings:view|pengaturan Tampilan]]. Mulai ulang program jika suara belum tercantum.

## Apakah saya memerlukan internet, apakah file saya dikirim ke suatu tempat?

Tidak. Program bekerja tanpa internet dan tidak mengirim apa pun: tidak ada dokumen, tidak ada data penggunaan. Hanya tautan yang Anda klik sendiri, seperti halaman unduhan LibreOffice, yang terbuka di browser web Anda.

## Bagaimana cara memberi nilai program ini?

Buka [[settings:about|Tentang]] di pengaturan dan pilih [[ui:about.rate]]. Microsoft Store terbuka di halaman program, tempat Anda dapat memberi bintang dan menulis ulasan. Program tidak pernah meminta penilaian dengan sendirinya.

# Pintasan keyboard {#shortcuts}

Setiap perintah yang memiliki tombol, dikelompokkan per grup. Daftar yang sama ada di [[settings:shortcuts|pengaturan Pintasan keyboard]].
