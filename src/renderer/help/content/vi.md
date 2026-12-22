# Bắt đầu {#start}

Chương trình này mở, đọc, chú thích, điền, ký và in tệp PDF. Chương trình hoạt động hoàn toàn trên máy tính này: không cần kết nối Internet và không gửi bất cứ thứ gì đi đâu cả.

## Cửa sổ

- Thanh công cụ ở trên cùng chứa các lệnh dùng nhiều nhất. Hãy trỏ vào một nút để xem tên và phím tắt của nút đó.
- Mỗi tài liệu đang mở có một tab phía trên thanh công cụ. Bấm vào một tab để đưa tài liệu của tab đó lên trước; [[shortcut:nextTab]] và [[shortcut:prevTab]] chuyển qua lại giữa các tab.
- [[icon:PanelLeft]] [[ui:toolbar.toggleSidebar]] ([[shortcut:toggleSidebar]]) hiện thanh bên với các trang, mục lục của tài liệu và dấu trang của bạn.
- [[icon:PenTool]] [[ui:toolbar.tools]] mở bảng công cụ ở bên phải: ghi chú, vẽ, chữ ký, công cụ trang và chuyển đổi.
- [[icon:Settings]] [[ui:settings.title]] ([[shortcut:settings]]) thay đổi giao diện và cách hoạt động của chương trình.
- [[icon:CircleHelp]] [[ui:help.title]] mở phần trợ giúp này, [[ui:tour.show]] (phần giới thiệu ngắn ở lần khởi động đầu tiên) và [[ui:report.menu]], giúp chuẩn bị một báo cáo về sự cố để bạn sao chép hoặc lưu; chương trình không gửi gì cả.

## Những bước đầu tiên

1. Mở một tệp PDF bằng [[icon:FolderOpen]] [[ui:toolbar.open]] hoặc [[shortcut:open]]. Xem [[page:open|Mở tài liệu]].
2. Di chuyển qua các trang bằng con lăn chuột, hoặc nhập số trang vào ô trên thanh công cụ ([[shortcut:goToPage]] đưa bạn đến ô đó); ở chế độ xem một trang, [[shortcut:nextPage]] và [[shortcut:prevPage]] lật trang.
3. Thêm ghi chú hoặc chữ ký từ [[icon:PenTool]] [[ui:toolbar.tools]]. Xem [[page:notes|Ghi chú và đánh dấu]].
4. Lưu các thay đổi bằng [[icon:Save]] [[ui:settings.shortcuts.commands.save]] hoặc [[shortcut:save]]. Nếu bạn mở tệp từ danh sách tệp gần đây hoặc kéo tệp vào cửa sổ, chương trình sẽ hỏi nơi lưu tệp ở lần lưu đầu tiên.

> Nhấn [[shortcut:help]] bất cứ lúc nào để mở phần trợ giúp này. Ô tìm kiếm của phần trợ giúp tìm mọi trang có nhắc đến một từ.

## Lưu

- [[icon:Save]] [[ui:settings.shortcuts.commands.save]] ([[shortcut:save]]) trên thanh công cụ lưu tài liệu. Nút này bị làm mờ khi không có gì để lưu.
- [[icon:SavePen]] [[ui:settings.shortcuts.commands.saveAs]] ([[shortcut:saveAs]]) lưu tài liệu với tên khác hoặc vào thư mục khác.
- Trong cửa sổ hẹp, [[ui:settings.shortcuts.commands.saveAs]] nằm trong menu [[icon:Ellipsis]] [[ui:toolbar.more]]; trong cửa sổ rất hẹp, [[ui:toolbar.print]] cũng nằm ở đó.
- [[settings:saving|Cài đặt Lưu]] quyết định [[shortcut:save]] lưu đè lên tệp hay hỏi nơi lưu mỗi lần. Nếu hỏi mỗi lần, [[ui:settings.shortcuts.commands.save]] không bao giờ bị làm mờ.

# Mở tài liệu {#open}

## Mở tệp

- Bấm [[icon:FolderOpen]] [[ui:toolbar.open]] trên thanh công cụ, hoặc nhấn [[shortcut:open]], rồi chọn một hoặc nhiều tệp PDF.
- Hoặc kéo các tệp PDF từ File Explorer vào cửa sổ.
- Khi không có tài liệu nào đang mở, màn hình bắt đầu hiển thị [[ui:welcome.open]] và các tệp bạn đã mở gần đây trong mục [[ui:welcome.recent]]. Bấm vào một tệp để mở lại; [[icon:X]] [[ui:welcome.remove]] xóa tệp khỏi danh sách.
- Để mở tệp PDF từ File Explorer bằng cách bấm đúp, hãy đặt chương trình này làm chương trình PDF mặc định: xem [[page:faq|Hỏi và đáp]].

## Tab

Mỗi tài liệu mở trong một tab riêng. Đóng tab bằng nút [[icon:X]] của tab hoặc bằng [[shortcut:closeTab]]. Nếu tài liệu có thay đổi chưa lưu, chương trình sẽ hỏi trước xem bạn có muốn lưu không.

Bấm chuột phải vào một tab, hoặc nhấn Shift+F10 trên tab, để có thêm hai lệnh: [[ui:convert.showInFolder]] hiện tệp trong File Explorer, và [[ui:tabs.copyPath]] sao chép đường dẫn đầy đủ của tệp vào bảng tạm. Với tệp nằm trong thư mục chia sẻ trên mạng, chỉ có [[ui:tabs.copyPath]].

## Tài liệu được bảo vệ bằng mật khẩu

Tài liệu cần mật khẩu để mở sẽ hỏi mật khẩu trước khi được hiển thị. Hãy nhập mật khẩu rồi chọn [[ui:password.ok]]. Mật khẩu chỉ được giữ trong khi tab còn mở.

> Một số tài liệu giới hạn những việc có thể làm với chúng: in, sao chép văn bản, thêm ghi chú, điền biểu mẫu hoặc thay đổi trang. Chương trình tuân theo các giới hạn này và thông báo khi một thao tác không được phép.

## Tệp bị hỏng

Nếu tệp bị hỏng, chương trình sẽ thử sửa tệp để mở và thông báo cho bạn. Hãy lưu tài liệu đã sửa với tên mới bằng [[shortcut:saveAs]] để giữ lại.

# Xem trang {#view}

## Thu phóng

- [[icon:ZoomIn]] [[ui:toolbar.zoomIn]] ([[shortcut:zoomIn]]) và [[icon:ZoomOut]] [[ui:toolbar.zoomOut]] ([[shortcut:zoomOut]]) làm các trang lớn hơn hoặc nhỏ hơn. Giữ Ctrl và lăn con lăn chuột cũng thu phóng được.
- Menu thu phóng nằm giữa hai nút này có [[ui:toolbar.fitPage]] ([[shortcut:fitPage]]), [[ui:toolbar.fitWidth]] ([[shortcut:fitWidth]]) và các kích thước từ 50% đến 400%. [[shortcut:zoomReset]] hiển thị trang ở kích thước thực.

## Bố cục trang

Menu [[ui:toolbar.viewMode]] chọn cách sắp xếp các trang:

- [[icon:File]] [[ui:toolbar.viewSingle]]: mỗi lần một trang; [[shortcut:nextPage]] và [[shortcut:prevPage]] lật trang.
- [[icon:StretchVertical]] [[ui:toolbar.viewContinuous]]: các trang nối tiếp nhau từ trên xuống dưới.
- [[icon:BookOpen]] [[ui:toolbar.viewTwoPage]]: hai trang cạnh nhau, như một cuốn sách đang mở.

[[shortcut:firstPage]] và [[shortcut:lastPage]] đi đến trang đầu và trang cuối. [[shortcut:goToPage]] đặt con trỏ vào ô số trang trên thanh công cụ: nhập một số rồi nhấn Enter.

## Xoay chế độ xem

[[icon:RotateCw]] [[ui:toolbar.rotate]] ([[shortcut:rotateView]]) xoay các trang một phần tư vòng để đọc. Thao tác này không thay đổi tệp; để xoay trang trong tệp, xem [[page:pages|Sắp xếp trang]].

## Toàn màn hình và trình chiếu

- [[icon:Maximize]] [[ui:toolbar.fullscreen]] ([[shortcut:fullscreen]]) ẩn khung cửa sổ. [[shortcut:exitFullscreen]] thoát chế độ này.
- [[shortcut:presentation]] bắt đầu trình chiếu: một trang lấp đầy màn hình, không có thanh nào. Phím cách và [[shortcut:nextPage]] đi tới, Backspace và [[shortcut:prevPage]] đi lùi, [[shortcut:exitFullscreen]] kết thúc trình chiếu.

## Chế độ đọc

Menu [[ui:toolbar.viewMode]] cũng thay đổi màu của các trang để đọc dễ hơn. Chỉ các trang trên màn hình thay đổi: phần tô sáng khi tìm kiếm, trường biểu mẫu, bản in và tệp đã lưu vẫn giữ nguyên.

- [[ui:toolbar.readingNormal]]: các trang giữ nguyên như ban đầu.
- [[ui:toolbar.readingNight]]: trang tối với chữ sáng, để đọc trong bóng tối.
- [[ui:toolbar.readingSepia]]: màu ấm, giống giấy.
- [[ui:toolbar.readingContrast]]: chỉ hai màu đậm. Chọn hai màu này trong [[settings:view|cài đặt Hiển thị]], tại mục [[ui:settings.view.contrastColors]].

## Hai tài liệu song song

[[icon:Columns2]] [[ui:split.menu]] hiển thị một tài liệu đang mở khác bên cạnh tài liệu hiện hoạt. Chọn tài liệu đó từ menu, hoặc chọn [[ui:split.openOther]] để mở một tệp.

- Mỗi bên cuộn và thu phóng riêng. Bấm vào một bên để đặt tài liệu của bên đó làm tài liệu hiện hoạt: thanh công cụ, thanh bên, tìm kiếm và các công cụ sẽ làm việc với tài liệu đó.
- [[ui:split.swap]] đổi chỗ hai bên; [[ui:split.close]] lại hiển thị một tài liệu.
- Trong cửa sổ hẹp, các lệnh này nằm trong menu [[icon:Ellipsis]] [[ui:toolbar.more]].

# Tìm kiếm {#search}

1. Nhấn [[shortcut:find]] hoặc bấm [[icon:Search]] [[ui:toolbar.search]].
2. Nhập nội dung bạn đang tìm. Việc tìm kiếm bắt đầu ngay khi bạn nhập, và mọi kết quả khớp đều được tô sáng trên các trang.
3. Enter hoặc [[icon:ChevronDown]] [[ui:search.next]] đi đến kết quả khớp tiếp theo, Shift+Enter hoặc [[icon:ChevronUp]] [[ui:search.prev]] đi đến kết quả trước đó. Bộ đếm cho biết bạn đang ở kết quả nào.

- [[ui:search.caseSensitive]] chỉ tìm các kết quả có chữ hoa và chữ thường giống hệt.
- [[shortcut:exitFullscreen]] hoặc [[icon:X]] [[ui:search.close]] đóng tìm kiếm.

> Tài liệu được quét gồm hình ảnh của các trang: không thể tìm kiếm hay sao chép văn bản của tài liệu đó.

# Chọn và sao chép văn bản {#select-copy}

- Kéo chuột qua văn bản để chọn, rồi nhấn Ctrl+C để sao chép.
- [[shortcut:selectAll]] chọn toàn bộ văn bản của tài liệu; khi đó Ctrl+C sao chép văn bản của mọi trang, kể cả những trang bạn chưa xem.
- Trước khi kéo qua văn bản, hãy chọn [[icon:MousePointer2]] [[ui:tools.select]] trong bảng công cụ nếu đang dùng một công cụ khác.

> Không thể sao chép từ tài liệu mà chủ sở hữu không cho phép sao chép; chương trình sẽ thông báo điều này.

Để lưu toàn bộ văn bản vào một tệp, xem [[page:convert|Chuyển đổi]].

# Ghi chú và đánh dấu {#notes}

Bấm [[icon:PenTool]] [[ui:toolbar.tools]] để mở bảng công cụ. Chọn một công cụ; [[icon:MousePointer2]] [[ui:tools.select]] quay lại chế độ chọn. Khi một công cụ đang được chọn, một hộp nhỏ bên cạnh bảng cung cấp màu, độ dày hoặc cỡ phông của công cụ đó.

## Đánh dấu văn bản

1. Chọn [[icon:Highlighter]] [[ui:tools.highlight]], [[icon:Underline]] [[ui:tools.underline]] hoặc [[icon:Strikethrough]] [[ui:tools.strikeout]].
2. Kéo qua văn bản cần đánh dấu.

## Nhận xét và văn bản

- [[icon:StickyNote]] [[ui:tools.note]]: bấm vào trang để thêm một ghi chú dán, rồi nhập nhận xét.
- [[icon:Type]] [[ui:tools.freetext]]: bấm vào trang và nhập văn bản sẽ hiện ngay trên trang.

> Văn bản tiếng Trung, tiếng Nhật hoặc tiếng Hàn không có dấu cách sẽ nằm trên một dòng trong hộp văn bản và bị cắt ở mép hộp, cả trong tệp đã lưu và khi in: nhấn Enter ở chỗ cần bắt đầu dòng mới. Văn bản tiếng Trung trong hộp văn bản và trường biểu mẫu được lưu bằng phông Microsoft YaHei của Windows; nếu Windows không có phông này (một số phiên bản), phông sẽ không được nhúng vào tệp, và chương trình khác chỉ hiển thị văn bản nếu có phông tiếng Trung. Văn bản tiếng Nhật và tiếng Hàn trong hộp văn bản và trường biểu mẫu được lưu mà không kèm theo phông: trên máy tính hoặc điện thoại không có phông phù hợp, văn bản có thể trông khác đi hoặc không hiển thị.

## Vẽ

- [[icon:Pen]] [[ui:tools.pen]] vẽ tự do; [[icon:Eraser]] [[ui:tools.eraser]] xóa những gì bút đã vẽ.
- [[icon:Square]] [[ui:tools.rect]], [[icon:Circle]] [[ui:tools.ellipse]], [[icon:Minus]] [[ui:tools.line]] và [[icon:MoveUpRight]] [[ui:tools.arrow]] vẽ hình. Giữ Shift để giữ hình vuông hoặc tròn, hoặc giữ đường thẳng theo các bước 45°.

## Thay đổi một ghi chú

Với [[icon:MousePointer2]] [[ui:tools.select]], bấm vào một ghi chú để chọn. Kéo để di chuyển; các phím mũi tên dịch chuyển ghi chú một chút. Thanh phía trên ghi chú thay đổi màu, [[icon:MessageSquare]] [[ui:annot.comment]] hiện nhận xét, và [[icon:Trash2]] [[ui:annot.delete]] ([[shortcut:deleteSelection]]) xóa ghi chú.

- [[icon:Undo2]] [[ui:tools.undo]] ([[shortcut:undo]]) và [[icon:Redo2]] [[ui:tools.redo]] ([[shortcut:redo]]) hủy một thay đổi hoặc thực hiện lại.
- Lưu bằng [[shortcut:save]]. Ghi chú được lưu trong PDF dưới dạng chú thích chuẩn, nên các chương trình PDF khác cũng hiển thị được.
- Tên được ghi vào ghi chú của bạn được đặt trong [[settings:notes|cài đặt Ghi chú và chữ ký]].

# Ký tên {#signature}

1. Mở [[icon:PenTool]] [[ui:toolbar.tools]] và chọn [[icon:Signature]] [[ui:tools.signature]].
2. Chọn một chữ ký đã lưu hoặc tạo chữ ký mới: [[ui:signature.draw]] bằng chuột hoặc bút, hoặc lấy [[ui:signature.fromImage]] (ảnh chụp hoặc bản quét; [[ui:signature.removeWhite]] chỉ giữ lại nét mực).
3. Chọn [[ui:signature.saveAndUse]].
4. Bấm vào vị trí trên trang nơi đặt chữ ký. Kéo chữ ký hoặc các góc của chữ ký để di chuyển hoặc thay đổi kích thước.
5. Lưu tài liệu bằng [[shortcut:save]].

- [[icon:ImagePlus]] [[ui:tools.image]] đặt một hình ảnh (PNG hoặc JPEG) theo cách tương tự.
- Chữ ký đã lưu chỉ nằm trên máy tính này. Xóa chữ ký trong hộp thoại chữ ký hoặc trong [[settings:notes|cài đặt Ghi chú và chữ ký]].

> Chữ ký này là hình ảnh chữ ký tay của bạn. Đây không phải là chữ ký số (có chứng chỉ).

# Điền biểu mẫu {#forms}

- Bấm vào một trường của biểu mẫu và nhập. Hộp kiểm và nút tùy chọn chỉ cần bấm; danh sách mở ra khi bấm.
- Tab đi đến trường tiếp theo, Shift+Tab đi đến trường trước, kể cả trên các trang tiếp theo.
- Lưu biểu mẫu đã điền bằng [[shortcut:save]], hoặc lưu một bản sao bằng [[shortcut:saveAs]].
- Để chỉ in những gì bạn đã điền lên một biểu mẫu giấy, hãy chọn [[ui:printing.partsOf.forms]] tại mục [[ui:printing.parts]] trong hộp thoại in.

> Chương trình không chạy tập lệnh bên trong tệp PDF, nên các trường mà biểu mẫu tự tính sẽ giữ giá trị có trong tệp. Xem [[page:faq|Hỏi và đáp]].

# Dấu trang và mục lục {#bookmarks}

## Dấu trang của bạn

- Nhấn [[shortcut:addBookmark]] để đánh dấu trang bạn đang xem.
- Dấu trang của bạn được liệt kê trong thanh bên, tại mục [[ui:sidebar.bookmarks]]. Bấm vào một dấu trang để đi đến trang đó.
- Bấm đúp vào dấu trang hoặc nhấn F2 để đổi tên; [[icon:X]] xóa dấu trang.

> Dấu trang được chương trình lưu trên máy tính này, không lưu trong tệp PDF.

## Mục lục của tài liệu

Khi tài liệu có mục lục, thanh bên hiển thị mục lục tại mục [[ui:sidebar.outline]]. Bấm vào một mục để đi đến đó.

# Xuất ghi chú {#export-notes}

1. Mở [[icon:PenTool]] [[ui:toolbar.tools]].
2. Bấm [[icon:FileDown]] [[ui:tools.exportNotes]].
3. Chọn [[ui:export.asText]] hoặc [[ui:export.asPdf]], rồi chọn nơi lưu.

Danh sách chứa mọi ghi chú và nhận xét cùng với trang, loại, tác giả và ngày của chúng.

# Sắp xếp trang {#pages}

Mở thanh bên ([[shortcut:toggleSidebar]]) và chọn [[ui:sidebar.pages]]. Hình thu nhỏ hiển thị mọi trang.

- Bấm vào một trang để chọn; Ctrl+bấm và Shift+bấm để chọn thêm. Phím mũi tên lên và xuống di chuyển trong danh sách.
- Kéo các trang đã chọn để di chuyển, hoặc nhấn Ctrl+mũi tên lên và Ctrl+mũi tên xuống.
- Các nút phía trên hình thu nhỏ tác động lên các trang đã chọn: [[icon:RotateCcw]] [[ui:pages.rotateLeft]], [[icon:RotateCw]] [[ui:pages.rotateRight]], [[icon:Trash2]] [[ui:pages.delete]], [[icon:FilePlus]] [[ui:pages.insertBlank]], [[icon:FileInput]] [[ui:pages.insertFile]] và [[icon:FileOutput]] [[ui:pages.extract.label]].
- Bấm chuột phải vào hình thu nhỏ để có cùng các lệnh này. Delete xóa các trang đã chọn; Ctrl+A chọn mọi trang.
- Bảng công cụ có cùng các công cụ trang tại mục [[ui:pages.section]].

[[shortcut:undo]] hủy một thay đổi. Lưu bằng [[shortcut:save]] để giữ thứ tự mới.

> [[ui:pages.extract.label]] lưu các trang đã chọn thành một tệp mới và giữ nguyên tài liệu.

# Hợp nhất và tách {#merge-split}

## Hợp nhất tệp

1. Mở [[icon:PenTool]] [[ui:toolbar.tools]] và bấm [[icon:Combine]] [[ui:pages.merge.label]].
2. [[ui:pages.merge.add]] thêm tệp PDF vào danh sách; [[ui:pages.merge.up]], [[ui:pages.merge.down]] và [[ui:pages.merge.remove]] sắp xếp danh sách.
3. Chọn [[ui:pages.merge.run]] và nơi lưu tệp mới.

Khi không có tài liệu nào đang mở, [[icon:Combine]] [[ui:pages.merge.label]] cũng có trên màn hình bắt đầu. Khi đó danh sách bắt đầu trống, và sau khi tệp mới được lưu, thông báo sẽ đề nghị mở tệp đó.

## Tách tài liệu

1. Bấm [[icon:Split]] [[ui:pages.split.label]] trong bảng công cụ.
2. Chọn [[ui:pages.split.byRanges]], [[ui:pages.split.every]] hoặc [[ui:pages.split.chunks]].
3. Chọn [[ui:pages.split.run]] và thư mục cho các tệp mới.

> Cả hai đều tạo tệp mới; tài liệu đang mở không thay đổi.

# Nén, mật khẩu, hình mờ {#tools}

Các tính năng này nằm trong bảng công cụ ([[icon:PenTool]] [[ui:toolbar.tools]]), tại mục [[ui:pages.section]].

## Nén

[[icon:Shrink]] [[ui:pages.compress.label]] lưu một bản sao nhỏ hơn của tài liệu. Chọn một mức: mức thấp giữ nguyên hình ảnh, mức cao tạo ra tệp nhỏ nhất.

## Mật khẩu

[[icon:KeyRound]] [[ui:pages.protect.label]] lưu một bản sao có mật khẩu hoặc không có mật khẩu.

- [[ui:pages.protect.userPassword]] được hỏi trước khi tài liệu mở ra.
- [[ui:pages.protect.ownerPassword]] bảo vệ những gì được phép tại mục [[ui:pages.protect.allow]]: in, sao chép văn bản, thêm ghi chú, điền biểu mẫu và thay đổi trang.

## Hình mờ, số trang, đầu trang và chân trang

- [[icon:Droplet]] [[ui:pages.overlay.watermark]] viết một đoạn văn bản ngang qua các trang.
- [[icon:Hash]] [[ui:pages.overlay.pageNumbers]] đánh số các trang.
- [[icon:PanelTop]] [[ui:pages.overlay.headerFooter]] viết một đoạn văn bản ở phía trên hoặc phía dưới các trang.

Chọn văn bản, kích thước và vị trí của văn bản, cùng các trang áp dụng (để trống nghĩa là tất cả), rồi chọn [[ui:pages.overlay.apply]]. Các thao tác này thay đổi tài liệu đang mở: [[shortcut:undo]] hủy chúng, [[shortcut:save]] giữ lại chúng.

# Chuyển đổi {#convert}

Trong bảng công cụ ([[icon:PenTool]] [[ui:toolbar.tools]]), tại mục [[ui:convert.section]]:

- [[icon:FileImage]] [[ui:convert.image.label]]: các trang dưới dạng hình ảnh PNG hoặc JPG.
- [[icon:FileText]] [[ui:convert.text.label]]: văn bản của tài liệu dưới dạng tệp văn bản.
- [[icon:FileType]] [[ui:convert.word.label]]: một tệp Word (.docx) để chỉnh sửa.
- [[icon:Images]] [[ui:convert.images.label]]: một tệp PDF tạo từ hình ảnh, mỗi hình một trang.
- [[icon:FileInput]] [[ui:convert.wordToPdf.label]]: một tệp PDF từ tệp Word. Tính năng này cần Microsoft Word hoặc LibreOffice trên máy tính.

Hai mục cuối cũng có trên màn hình bắt đầu, khi không có tài liệu nào đang mở. Mỗi lần chuyển đổi đều lưu một tệp mới; tài liệu đang mở không thay đổi.

# In {#print}

1. Nhấn [[shortcut:print]] hoặc bấm [[icon:Printer]] [[ui:toolbar.print]]. Trong cửa sổ rất hẹp, [[ui:toolbar.print]] nằm trong menu [[icon:Ellipsis]] [[ui:toolbar.more]].
2. Chọn [[ui:printing.printer]], [[ui:printing.copies]] và [[ui:printing.range]].
3. Kiểm tra phần [[ui:printing.preview]], rồi chọn [[ui:printing.print]].

## Lựa chọn

- [[ui:printing.parity]], [[ui:printing.paper]], [[ui:printing.orientation]].
- [[ui:printing.scale]]: [[ui:printing.scales.fit]], [[ui:printing.scales.actual]] hoặc một tỷ lệ phần trăm.
- [[ui:printing.layout]] và [[ui:printing.booklet]], để in nhiều trang hơn trên một tờ hoặc gấp thành tập sách nhỏ.
- [[ui:printing.duplex]] và [[ui:printing.color]], nếu máy in hỗ trợ.
- [[ui:printing.parts]]: tài liệu kèm ghi chú, chỉ tài liệu, hoặc chỉ các trường biểu mẫu.

[[ui:printing.systemDialog]] in qua hộp thoại Windows quen thuộc; [[ui:printing.preferences]] mở cài đặt riêng của máy in. Các lựa chọn mặc định của hộp thoại được đặt trong [[settings:print|cài đặt In]].

> Với [[ui:printing.systemDialog]], bạn cũng có thể chọn máy in ghi ra tệp, chẳng hạn Microsoft Print to PDF. Máy in như vậy sẽ hiện hộp thoại riêng để hỏi tên tệp: đừng bao giờ chọn tài liệu đang mở, nếu không tài liệu sẽ bị thay bằng hình ảnh bản in của chính nó, trong đó văn bản, ghi chú và trường biểu mẫu không còn chọn hay sửa được nữa.

# Đọc to {#read-aloud}

Chương trình có thể đọc to tài liệu bằng các giọng nói của Windows, không cần Internet.

1. Đi đến trang muốn bắt đầu đọc, hoặc chọn đoạn văn bản cần đọc.
2. Bấm [[icon:Volume2]] [[ui:speech.readAloud]] trên thanh công cụ, hoặc nhấn [[shortcut:readAloud]].
3. Câu đang được đọc sẽ được tô sáng, và chế độ xem đi theo câu đó từ trang này sang trang khác.

- Thanh ở phía dưới dùng để tạm dừng và tiếp tục ([[shortcut:readAloudPause]]), dừng ([[shortcut:readAloudStop]]) và thay đổi tốc độ.
- Giọng nói được chọn theo ngôn ngữ của tài liệu. Để chọn giọng khác, hãy mở [[settings:view|cài đặt Hiển thị]].
- Nếu Windows không có giọng nói nào, chương trình sẽ thông báo, và nút của thông báo mở trang Windows nơi thêm giọng nói. Nếu không có giọng nói nào nói ngôn ngữ của tài liệu, một giọng khác sẽ đọc; để thêm giọng nói, xem [[page:faq|Hỏi và đáp]].

> Không thể đọc to tài liệu mà chủ sở hữu không cho phép cả sao chép lẫn trợ năng.

# Khôi phục thay đổi {#recovery}

Trong khi bạn làm việc, chương trình giữ riêng các thay đổi chưa lưu của bạn. Nếu chương trình đóng đột ngột, ở lần khởi động sau chương trình sẽ hiển thị [[ui:recovery.title]]:

- [[ui:recovery.restore]] mở lại tài liệu cùng các thay đổi của bạn. Hãy lưu tài liệu để giữ các thay đổi.
- [[ui:recovery.discard]] loại bỏ các thay đổi; [[ui:recovery.discardAll]] loại bỏ tất cả.
- [[ui:recovery.later]] hỏi lại ở lần khởi động sau.

Tính năng này được đặt trong [[settings:saving|cài đặt Lưu]], tại mục [[ui:settings.saving.autoRecovery]].

> Chỉ có thể khôi phục thay đổi vào chính tệp đó khi tệp chưa bị thay đổi. Tài liệu được bảo vệ bằng mật khẩu không bao giờ được ghi lại, nên không thể khôi phục thay đổi của chúng: hãy lưu thường xuyên.

## Khi nào không có gì được ghi lại

Trong các trường hợp sau, thay đổi không được ghi lại và không thể khôi phục sau sự cố, vì vậy hãy lưu thường xuyên:

- khi [[ui:settings.saving.autoRecovery]] đang tắt;
- với tài liệu được bảo vệ bằng mật khẩu;
- khi một chương trình khác đã thay đổi tệp sau khi tệp được mở ở đây;
- khi tính năng khôi phục được bật lúc tài liệu đã có thay đổi chưa lưu: việc ghi lại bắt đầu ở lần lưu tiếp theo;
- khi bản ghi của một tài liệu trở nên rất lớn (ví dụ sau khi chèn nhiều trang từ các tệp lớn) hoặc thay đổi của 100 tài liệu đã được giữ: việc ghi lại dừng cho đến khi tài liệu được lưu.

# Cài đặt {#settings}

Mở cài đặt bằng [[icon:Settings]] [[ui:settings.title]] hoặc [[shortcut:settings]]. Thay đổi được áp dụng ngay lập tức. Mỗi tab có nút [[ui:settings.reset]] riêng.

- [[settings:general|Chung]]: ngôn ngữ, chủ đề, mở lại các tài liệu gần nhất và chương trình PDF mặc định.
- [[settings:view|Hiển thị]]: mức thu phóng và bố cục mặc định, thanh bên, cuộn và chế độ đọc.
- [[settings:saving|Lưu]]: [[shortcut:save]] lưu đè lên tệp hay hỏi nơi lưu, và khôi phục thay đổi.
- [[settings:notes|Ghi chú và chữ ký]]: tên tác giả của bạn, màu của ghi chú mới và các chữ ký đã lưu.
- [[settings:print|In]]: các lựa chọn ban đầu của hộp thoại in.
- [[settings:shortcuts|Phím tắt]] và [[settings:about|Giới thiệu]]. Giới thiệu hiển thị phiên bản và giấy phép, kèm liên kết đến [[ui:about.sourceCode]] của chương trình, mở trong trình duyệt web của bạn.

# Hỏi và đáp {#faq}

## Ghi chú của tôi có hiển thị trong Adobe Reader không?

Có. Ghi chú, đánh dấu, hình vẽ và chữ ký được lưu trong PDF dưới dạng chú thích chuẩn, mà Adobe Reader và các chương trình PDF khác đều hiển thị. Trước tiên, hãy lưu tài liệu bằng [[shortcut:save]].

## Tại sao tệp Word trông hơi khác?

PDF ghi lại vị trí của từng chữ cái trên trang; tệp Word ghi lại các đoạn văn liền mạch. Quá trình chuyển đổi dựng lại các đoạn văn, nên các trang có nhiều cột, bảng hoặc hình ảnh trôi nổi có thể không được giữ nguyên chính xác.

## Làm cách nào để đặt chương trình này làm chương trình PDF mặc định?

Mở [[settings:general|cài đặt Chung]] và chọn [[ui:settings.general.defaultAppButton]] tại mục [[ui:settings.general.defaultApp]]. Sau đó Windows sẽ mở trang nơi bạn chọn chương trình nào mở tệp PDF.

## Làm cách nào để gỡ cài đặt chương trình?

Mở [[settings:general|cài đặt Chung]] và chọn [[ui:uninstall.button]] ở dưới cùng. Chương trình hỏi về các thay đổi chưa lưu rồi đóng, sau đó trình gỡ cài đặt mở ra; không có gì bị xóa cho đến khi bạn xác nhận ở đó. Nếu bạn cài chương trình từ Microsoft Store, nút sẽ là [[ui:uninstall.openApps]]: danh sách ứng dụng đã cài đặt của Windows mở ra, bạn tìm chương trình trong đó rồi chọn Gỡ cài đặt.

Tài liệu của bạn không bao giờ bị xóa. Trình gỡ cài đặt chỉ xóa cài đặt và chữ ký đã lưu nếu bạn yêu cầu. Với phiên bản Store, Windows xóa chúng cùng với chương trình.

## Tại sao biểu mẫu của tôi không tự tính toán?

Một số biểu mẫu cộng các trường bằng tập lệnh bên trong PDF. Vì lý do an toàn, chương trình không chạy tập lệnh trong tệp PDF, nên các trường như vậy giữ giá trị có trong tệp. Hãy tự điền các trường này, hoặc dùng một chương trình có chạy tập lệnh biểu mẫu.

## Làm cách nào để thêm giọng nói cho ngôn ngữ khác?

1. Mở Cài đặt Windows, rồi Thời gian & ngôn ngữ, rồi Giọng nói.
2. Trong phần giọng nói, chọn Thêm giọng nói, rồi chọn ngôn ngữ bạn muốn.
3. Khi đã cài đặt xong, hãy chọn giọng nói đó trong [[settings:view|cài đặt Hiển thị]]. Khởi động lại chương trình nếu giọng nói chưa có trong danh sách.

## Tôi có cần Internet không, tệp của tôi có bị gửi đi đâu không?

Không. Chương trình hoạt động không cần Internet và không gửi bất cứ thứ gì: không gửi tài liệu, không gửi dữ liệu sử dụng. Chỉ những liên kết do chính bạn bấm, như trang tải xuống LibreOffice, mới mở trong trình duyệt web của bạn.

## Làm cách nào để đánh giá chương trình?

Mở [[settings:about|Giới thiệu]] trong cài đặt và chọn [[ui:about.rate]]. Microsoft Store mở trang của chương trình, nơi bạn có thể chấm sao và viết nhận xét. Chương trình không bao giờ tự yêu cầu bạn đánh giá.

# Phím tắt {#shortcuts}

Mọi lệnh có phím tắt, theo từng nhóm. Danh sách tương tự có trong [[settings:shortcuts|cài đặt Phím tắt]].
