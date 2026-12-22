# 시작하기 {#start}

이 프로그램은 PDF 파일을 열고, 읽고, 주석을 달고, 작성하고, 서명하고, 인쇄합니다. 모든 작업은 이 컴퓨터에서만 이루어지며, 인터넷 연결이 필요 없고 어디에도 아무것도 보내지 않습니다.

## 창

- 위쪽의 도구 모음에는 가장 많이 사용하는 명령이 있습니다. 단추를 가리키면 단추 이름과 바로 가기 키가 표시됩니다.
- 열려 있는 각 문서는 도구 모음 위에 탭이 있습니다. 탭을 클릭하면 해당 문서가 앞으로 표시되며, [[shortcut:nextTab]] 및 [[shortcut:prevTab]](으)로 탭 사이를 이동합니다.
- [[icon:PanelLeft]] [[ui:toolbar.toggleSidebar]]([[shortcut:toggleSidebar]])는 페이지, 문서 목차 및 책갈피가 있는 사이드바를 표시합니다.
- [[icon:PenTool]] [[ui:toolbar.tools]] 단추는 오른쪽에 도구 패널을 엽니다. 주석, 그리기, 서명, 페이지 도구 및 변환이 있습니다.
- [[icon:Settings]] [[ui:settings.title]]([[shortcut:settings]])에서 프로그램의 모양과 동작을 변경합니다.
- [[icon:CircleHelp]] [[ui:help.title]] 단추는 이 도움말, [[ui:tour.show]](처음 시작할 때의 짧은 둘러보기) 및 [[ui:report.menu]]을(를) 엽니다. 마지막 명령은 복사하거나 저장할 수 있는 문제 보고서를 만듭니다. 프로그램은 아무것도 보내지 않습니다.

## 처음 사용하기

1. [[icon:FolderOpen]] [[ui:toolbar.open]] 단추나 [[shortcut:open]](으)로 PDF를 엽니다. [[page:open|문서 열기]]를 참조하세요.
2. 마우스 휠로 페이지를 이동하거나 도구 모음의 상자에 페이지 번호를 입력합니다([[shortcut:goToPage]](으)로 그 상자로 이동합니다). 한 페이지 보기에서는 [[shortcut:nextPage]] 및 [[shortcut:prevPage]](으)로 페이지를 넘깁니다.
3. [[icon:PenTool]] [[ui:toolbar.tools]] 단추에서 주석이나 서명을 추가합니다. [[page:notes|주석 및 표시]]를 참조하세요.
4. [[icon:Save]] [[ui:settings.shortcuts.commands.save]] 단추나 [[shortcut:save]](으)로 변경 내용을 저장합니다. 최근 파일 목록에서 열었거나 창에 끌어다 놓은 파일이면 처음 저장할 때 저장할 위치를 묻습니다.

> 언제든지 [[shortcut:help]]을(를) 누르면 이 도움말이 열립니다. 도움말의 검색 상자에서 단어를 입력하면 그 단어가 나오는 모든 페이지를 찾습니다.

## 저장

- 도구 모음의 [[icon:Save]] [[ui:settings.shortcuts.commands.save]]([[shortcut:save]]) 단추는 문서를 저장합니다. 저장할 내용이 없는 동안에는 흐리게 표시됩니다.
- [[icon:SavePen]] [[ui:settings.shortcuts.commands.saveAs]]([[shortcut:saveAs]]) 단추는 문서를 다른 이름이나 다른 폴더에 저장합니다.
- 좁은 창에서는 [[ui:settings.shortcuts.commands.saveAs]]이(가) [[icon:Ellipsis]] [[ui:toolbar.more]] 메뉴에 있고, 아주 좁은 창에서는 [[ui:toolbar.print]]도 그 메뉴에 있습니다.
- [[shortcut:save]]이(가) 파일에 덮어쓸지, 매번 저장할 위치를 물을지는 [[settings:saving|저장 설정]]에서 지정합니다. 매번 묻도록 하면 [[ui:settings.shortcuts.commands.save]] 단추는 흐리게 표시되지 않습니다.

# 문서 열기 {#open}

## 파일 열기

- 도구 모음에서 [[icon:FolderOpen]] [[ui:toolbar.open]] 단추를 클릭하거나 [[shortcut:open]]을(를) 누른 다음 PDF 파일을 하나 이상 선택합니다.
- 또는 파일 탐색기에서 PDF 파일을 창으로 끌어 옵니다.
- 열린 문서가 없으면 시작 화면에 [[ui:welcome.open]] 단추가 표시되고, 최근에 연 파일이 [[ui:welcome.recent]] 아래에 표시됩니다. 파일을 클릭하면 다시 열리며, [[icon:X]] [[ui:welcome.remove]] 단추로 목록에서 제거합니다.
- 파일 탐색기에서 PDF 파일을 두 번 클릭하여 열려면 이 프로그램을 기본 PDF 프로그램으로 설정하세요. [[page:faq|질문과 대답]]을 참조하세요.

## 탭

각 문서는 별도의 탭에서 열립니다. 탭의 [[icon:X]] 단추나 [[shortcut:closeTab]](으)로 탭을 닫습니다. 문서에 저장하지 않은 변경 내용이 있으면 먼저 저장할지 묻습니다.

탭을 마우스 오른쪽 단추로 클릭하거나 탭에서 Shift+F10 키를 누르면 명령 두 개를 더 쓸 수 있습니다. [[ui:convert.showInFolder]]은(는) 파일 탐색기에서 파일을 보여 주고, [[ui:tabs.copyPath]]은(는) 파일의 전체 경로를 클립보드에 복사합니다. 네트워크 공유에 있는 파일에는 [[ui:tabs.copyPath]]만 제공됩니다.

## 암호로 보호된 문서

열 때 암호가 필요한 문서는 표시되기 전에 암호를 묻습니다. 암호를 입력하고 [[ui:password.ok]]을(를) 선택하세요. 암호는 탭이 열려 있는 동안에만 보관됩니다.

> 일부 문서는 인쇄, 텍스트 복사, 주석 추가, 양식 작성 또는 페이지 변경과 같은 작업을 제한합니다. 프로그램은 이러한 제한을 따르며, 허용되지 않는 작업이 있으면 알려 줍니다.

## 손상된 파일

파일이 손상된 경우 프로그램은 파일을 열기 위해 복구를 시도하고 이를 알려 줍니다. 복구된 문서를 보관하려면 [[shortcut:saveAs]](으)로 새 이름을 지정하여 저장하세요.

# 페이지 보기 {#view}

## 확대/축소

- [[icon:ZoomIn]] [[ui:toolbar.zoomIn]]([[shortcut:zoomIn]]) 및 [[icon:ZoomOut]] [[ui:toolbar.zoomOut]]([[shortcut:zoomOut]])은 페이지를 크게 또는 작게 표시합니다. Ctrl 키를 누른 채 마우스 휠을 돌려도 확대/축소됩니다.
- 그 사이의 확대/축소 메뉴에서는 [[ui:toolbar.fitPage]]([[shortcut:fitPage]]), [[ui:toolbar.fitWidth]]([[shortcut:fitWidth]]) 및 50%에서 400%까지의 크기를 선택할 수 있습니다. [[shortcut:zoomReset]]은(는) 페이지를 실제 크기로 표시합니다.

## 페이지 레이아웃

[[ui:toolbar.viewMode]] 메뉴에서 페이지를 배치하는 방법을 선택합니다.

- [[icon:File]] [[ui:toolbar.viewSingle]]: 한 번에 한 페이지씩 표시합니다. [[shortcut:nextPage]] 및 [[shortcut:prevPage]](으)로 페이지를 넘깁니다.
- [[icon:StretchVertical]] [[ui:toolbar.viewContinuous]]: 페이지를 위아래로 이어서 표시합니다.
- [[icon:BookOpen]] [[ui:toolbar.viewTwoPage]]: 펼친 책처럼 두 페이지를 나란히 표시합니다.

[[shortcut:firstPage]] 및 [[shortcut:lastPage]]은(는) 첫 페이지와 마지막 페이지로 이동합니다. [[shortcut:goToPage]]은(는) 도구 모음의 페이지 번호 상자에 커서를 놓습니다. 번호를 입력하고 Enter 키를 누릅니다.

## 보기 회전

[[icon:RotateCw]] [[ui:toolbar.rotate]]([[shortcut:rotateView]])은(는) 읽기 편하도록 페이지를 90도 돌립니다. 파일은 변경되지 않습니다. 파일의 페이지를 회전하려면 [[page:pages|페이지 정리]]를 참조하세요.

## 전체 화면 및 프레젠테이션

- [[icon:Maximize]] [[ui:toolbar.fullscreen]]([[shortcut:fullscreen]])은(는) 창의 테두리를 숨깁니다. [[shortcut:exitFullscreen]]을(를) 누르면 종료됩니다.
- [[shortcut:presentation]]은(는) 프레젠테이션을 시작합니다. 막대 없이 한 페이지가 화면 전체에 표시됩니다. Space 키와 [[shortcut:nextPage]]은(는) 앞으로, Backspace 키와 [[shortcut:prevPage]]은(는) 뒤로 이동하고, [[shortcut:exitFullscreen]]은(는) 프레젠테이션을 끝냅니다.

## 읽기 모드

[[ui:toolbar.viewMode]] 메뉴에서는 읽기 쉽도록 페이지의 색을 바꿀 수도 있습니다. 화면에 표시되는 페이지만 바뀌며, 검색 강조 표시, 양식 필드, 인쇄 및 저장된 파일은 그대로 유지됩니다.

- [[ui:toolbar.readingNormal]]: 페이지를 원래대로 표시합니다.
- [[ui:toolbar.readingNight]]: 어두운 페이지에 밝은 글자로 표시하여 어두운 곳에서 읽기에 좋습니다.
- [[ui:toolbar.readingSepia]]: 종이와 비슷한 따뜻한 색으로 표시합니다.
- [[ui:toolbar.readingContrast]]: 뚜렷한 두 가지 색만 사용합니다. 색은 [[settings:view|보기 설정]]의 [[ui:settings.view.contrastColors]]에서 선택합니다.

## 두 문서 나란히 보기

[[icon:Columns2]] [[ui:split.menu]]은(는) 현재 문서 옆에 열려 있는 다른 문서를 표시합니다. 메뉴에서 문서를 선택하거나 [[ui:split.openOther]]을(를) 선택하여 파일을 엽니다.

- 양쪽은 각각 따로 스크롤하고 확대/축소합니다. 한쪽을 클릭하면 해당 문서가 현재 문서가 되며, 도구 모음, 사이드바, 검색 및 도구가 그 문서에 적용됩니다.
- [[ui:split.swap]]은(는) 양쪽을 서로 바꾸고, [[ui:split.close]]은(는) 다시 문서 하나만 표시합니다.
- 창의 너비가 좁으면 이 명령은 [[icon:Ellipsis]] [[ui:toolbar.more]] 메뉴에 있습니다.

# 검색 {#search}

1. [[shortcut:find]]을(를) 누르거나 [[icon:Search]] [[ui:toolbar.search]] 단추를 클릭합니다.
2. 찾을 내용을 입력합니다. 입력하는 즉시 검색이 시작되며, 일치하는 항목이 모두 페이지에 강조 표시됩니다.
3. Enter 키나 [[icon:ChevronDown]] [[ui:search.next]] 단추는 다음 일치 항목으로, Shift+Enter 키나 [[icon:ChevronUp]] [[ui:search.prev]] 단추는 이전 일치 항목으로 이동합니다. 카운터에 현재 일치 항목이 표시됩니다.

- [[ui:search.caseSensitive]] 옵션을 선택하면 대/소문자까지 같은 항목만 찾습니다.
- [[shortcut:exitFullscreen]] 또는 [[icon:X]] [[ui:search.close]] 단추로 검색을 닫습니다.

> 스캔한 문서는 페이지 그림으로 이루어져 있으므로 텍스트를 검색하거나 복사할 수 없습니다.

# 텍스트 선택 및 복사 {#select-copy}

- 마우스로 텍스트를 끌어서 선택한 다음 Ctrl+C를 눌러 복사합니다.
- [[shortcut:selectAll]]은(는) 문서의 모든 텍스트를 선택합니다. 그런 다음 Ctrl+C를 누르면 아직 보지 않은 페이지를 포함하여 모든 페이지의 텍스트가 복사됩니다.
- 다른 도구를 사용 중이라면 텍스트를 끌기 전에 도구 패널에서 [[icon:MousePointer2]] [[ui:tools.select]] 도구를 선택하세요.

> 소유자가 복사를 허용하지 않는 문서에서는 복사할 수 없으며, 프로그램이 이를 알려 줍니다.

모든 텍스트를 파일로 저장하려면 [[page:convert|변환]]을 참조하세요.

# 주석 및 표시 {#notes}

[[icon:PenTool]] [[ui:toolbar.tools]] 단추를 클릭하여 도구 패널을 엽니다. 도구를 선택하세요. [[icon:MousePointer2]] [[ui:tools.select]] 도구를 선택하면 다시 선택 상태로 돌아갑니다. 도구를 선택한 동안에는 패널 옆의 작은 상자에서 색, 두께 또는 글꼴 크기를 지정할 수 있습니다.

## 텍스트 표시

1. [[icon:Highlighter]] [[ui:tools.highlight]], [[icon:Underline]] [[ui:tools.underline]] 또는 [[icon:Strikethrough]] [[ui:tools.strikeout]] 도구를 선택합니다.
2. 표시할 텍스트 위로 끕니다.

## 댓글 및 텍스트

- [[icon:StickyNote]] [[ui:tools.note]]: 페이지를 클릭하여 메모를 추가한 다음 댓글을 입력합니다.
- [[icon:Type]] [[ui:tools.freetext]]: 페이지를 클릭하고 페이지 자체에 표시될 텍스트를 입력합니다.

> 공백이 없는 중국어, 일본어 또는 한국어 텍스트는 텍스트 상자에서 한 줄로 남고 상자 가장자리에서 잘립니다. 저장한 파일과 인쇄에서도 마찬가지입니다. 새 줄을 시작할 곳에서 Enter 키를 누르세요. 텍스트 상자와 양식 필드의 중국어 텍스트는 Windows의 Microsoft YaHei 글꼴로 저장됩니다. Windows에 이 글꼴이 없으면(일부 에디션) 글꼴이 파일에 포함되지 않으며, 다른 프로그램은 중국어 글꼴이 있을 때만 텍스트를 표시합니다. 텍스트 상자와 양식 필드의 일본어와 한국어 텍스트는 글꼴이 파일에 포함되지 않으므로, 알맞은 글꼴이 없는 컴퓨터나 휴대폰에서는 다르게 보이거나 표시되지 않을 수 있습니다.

## 그리기

- [[icon:Pen]] [[ui:tools.pen]] 도구로 자유롭게 그리고, [[icon:Eraser]] [[ui:tools.eraser]] 도구로 펜으로 그린 것을 지웁니다.
- [[icon:Square]] [[ui:tools.rect]], [[icon:Circle]] [[ui:tools.ellipse]], [[icon:Minus]] [[ui:tools.line]] 및 [[icon:MoveUpRight]] [[ui:tools.arrow]] 도구로 도형을 그립니다. Shift 키를 누른 채 그리면 도형은 정사각형이나 원으로, 선은 45° 단위로 유지됩니다.

## 주석 변경

[[icon:MousePointer2]] [[ui:tools.select]] 도구를 선택한 상태에서 주석을 클릭하면 주석이 선택됩니다. 끌어서 이동하고, 화살표 키로 조금씩 움직일 수 있습니다. 주석 위의 막대에서 색을 변경하고, [[icon:MessageSquare]] [[ui:annot.comment]] 단추로 댓글을 표시하며, [[icon:Trash2]] [[ui:annot.delete]]([[shortcut:deleteSelection]]) 단추로 주석을 삭제합니다.

- [[icon:Undo2]] [[ui:tools.undo]]([[shortcut:undo]]) 및 [[icon:Redo2]] [[ui:tools.redo]]([[shortcut:redo]])로 변경 내용을 취소하거나 다시 적용합니다.
- [[shortcut:save]](으)로 저장합니다. 주석은 표준 주석으로 PDF에 저장되므로 다른 PDF 프로그램에서도 표시됩니다.
- 주석에 기록되는 이름은 [[settings:notes|주석 및 서명 설정]]에서 지정합니다.

# 서명 {#signature}

1. [[icon:PenTool]] [[ui:toolbar.tools]] 단추를 열고 [[icon:Signature]] [[ui:tools.signature]] 도구를 선택합니다.
2. 저장된 서명을 선택하거나 새 서명을 만듭니다. 마우스나 펜으로 서명을 그리거나([[ui:signature.draw]]), 이미지에서 가져옵니다([[ui:signature.fromImage]]). 사진이나 스캔 이미지의 경우 [[ui:signature.removeWhite]] 옵션을 사용하면 잉크 부분만 남습니다.
3. [[ui:signature.saveAndUse]]을(를) 선택합니다.
4. 페이지에서 서명을 넣을 위치를 클릭합니다. 서명이나 그 모서리를 끌어서 이동하거나 크기를 변경합니다.
5. [[shortcut:save]](으)로 문서를 저장합니다.

- [[icon:ImagePlus]] [[ui:tools.image]] 도구로도 같은 방법으로 그림(PNG 또는 JPEG)을 넣을 수 있습니다.
- 저장된 서명은 이 컴퓨터에만 보관됩니다. 서명 대화 상자나 [[settings:notes|주석 및 서명 설정]]에서 삭제할 수 있습니다.

> 이 서명은 손으로 쓴 서명의 그림이며, 디지털(인증서) 서명이 아닙니다.

# 양식 작성 {#forms}

- 양식의 필드를 클릭하고 입력합니다. 확인란과 옵션 단추는 클릭하여 선택하고, 목록은 클릭하면 열립니다.
- Tab 키는 다음 필드로, Shift+Tab 키는 이전 필드로 이동하며, 다음 페이지에서도 마찬가지입니다.
- 작성한 양식은 [[shortcut:save]](으)로 저장하고, 사본은 [[shortcut:saveAs]](으)로 저장합니다.
- 인쇄된 양식 용지에 입력한 내용만 인쇄하려면 인쇄 대화 상자의 [[ui:printing.parts]]에서 [[ui:printing.partsOf.forms]]을(를) 선택하세요.

> 이 프로그램은 PDF 파일 안의 스크립트를 실행하지 않으므로, 양식이 자동으로 계산하는 필드에는 파일에 있는 값이 그대로 유지됩니다. [[page:faq|질문과 대답]]을 참조하세요.

# 책갈피 및 목차 {#bookmarks}

## 내 책갈피

- [[shortcut:addBookmark]]을(를) 누르면 현재 페이지에 책갈피가 추가됩니다.
- 책갈피는 사이드바의 [[ui:sidebar.bookmarks]] 아래에 표시됩니다. 책갈피를 클릭하면 해당 페이지로 이동합니다.
- 책갈피를 두 번 클릭하거나 F2 키를 누르면 이름을 바꿀 수 있으며, [[icon:X]] 단추로 제거합니다.

> 책갈피는 PDF 파일이 아니라 이 컴퓨터의 프로그램에 보관됩니다.

## 문서 목차

문서에 목차가 있으면 사이드바의 [[ui:sidebar.outline]] 아래에 표시됩니다. 항목을 클릭하면 해당 위치로 이동합니다.

# 주석 내보내기 {#export-notes}

1. [[icon:PenTool]] [[ui:toolbar.tools]] 단추를 엽니다.
2. [[icon:FileDown]] [[ui:tools.exportNotes]] 단추를 클릭합니다.
3. [[ui:export.asText]] 또는 [[ui:export.asPdf]] 형식을 선택한 다음 저장할 위치를 선택합니다.

목록에는 모든 주석과 댓글이 페이지, 종류, 작성자 및 날짜와 함께 포함됩니다.

# 페이지 정리 {#pages}

사이드바를 열고([[shortcut:toggleSidebar]]) [[ui:sidebar.pages]] 탭을 선택합니다. 모든 페이지가 축소판으로 표시됩니다.

- 페이지를 클릭하면 선택됩니다. Ctrl 키나 Shift 키를 누른 채 클릭하면 여러 페이지를 선택할 수 있습니다. 위쪽 및 아래쪽 화살표 키로 목록에서 이동합니다.
- 선택한 페이지를 끌거나 Ctrl+위쪽 화살표 및 Ctrl+아래쪽 화살표를 눌러 페이지를 이동합니다.
- 축소판 위의 단추는 선택한 페이지에 적용됩니다. [[icon:RotateCcw]] [[ui:pages.rotateLeft]], [[icon:RotateCw]] [[ui:pages.rotateRight]], [[icon:Trash2]] [[ui:pages.delete]], [[icon:FilePlus]] [[ui:pages.insertBlank]], [[icon:FileInput]] [[ui:pages.insertFile]] 및 [[icon:FileOutput]] [[ui:pages.extract.label]] 단추가 있습니다.
- 축소판을 마우스 오른쪽 단추로 클릭해도 같은 명령을 사용할 수 있습니다. Delete 키는 선택한 페이지를 삭제하고, Ctrl+A는 모든 페이지를 선택합니다.
- 도구 패널의 [[ui:pages.section]] 아래에도 같은 페이지 도구가 있습니다.

[[shortcut:undo]](으)로 변경 내용을 취소합니다. 새 순서를 유지하려면 [[shortcut:save]](으)로 저장하세요.

> [[ui:pages.extract.label]] 기능은 선택한 페이지를 새 파일로 저장하며, 원래 문서는 그대로 둡니다.

# 병합 및 분할 {#merge-split}

## 파일 병합

1. [[icon:PenTool]] [[ui:toolbar.tools]] 단추를 열고 [[icon:Combine]] [[ui:pages.merge.label]] 단추를 클릭합니다.
2. [[ui:pages.merge.add]] 단추로 목록에 PDF 파일을 추가하고, [[ui:pages.merge.up]], [[ui:pages.merge.down]] 및 [[ui:pages.merge.remove]] 단추로 목록을 정리합니다.
3. [[ui:pages.merge.run]] 단추를 선택하고 새 파일을 저장할 위치를 선택합니다.

열린 문서가 없으면 시작 화면에도 [[icon:Combine]] [[ui:pages.merge.label]] 단추가 있습니다. 이때 목록은 비어 있는 상태로 시작하며, 새 파일을 저장하면 메시지에서 그 파일을 열 수 있습니다.

## 문서 분할

1. 도구 패널에서 [[icon:Split]] [[ui:pages.split.label]] 단추를 클릭합니다.
2. [[ui:pages.split.byRanges]], [[ui:pages.split.every]] 또는 [[ui:pages.split.chunks]] 중에서 선택합니다.
3. [[ui:pages.split.run]] 단추를 선택하고 새 파일을 저장할 폴더를 선택합니다.

> 두 작업 모두 새 파일을 만들며, 열려 있는 문서는 변경되지 않습니다.

# 압축, 암호, 워터마크 {#tools}

이 기능은 도구 패널([[icon:PenTool]] [[ui:toolbar.tools]])의 [[ui:pages.section]] 아래에 있습니다.

## 압축

[[icon:Shrink]] [[ui:pages.compress.label]] 기능은 문서의 크기를 줄인 사본을 저장합니다. 수준을 선택하세요. 낮음은 이미지를 그대로 유지하고, 높음은 파일을 가장 작게 만듭니다.

## 암호

[[icon:KeyRound]] [[ui:pages.protect.label]] 기능은 암호를 설정하거나 제거한 사본을 저장합니다.

- [[ui:pages.protect.userPassword]]: 문서를 열기 전에 입력해야 하는 암호입니다.
- [[ui:pages.protect.ownerPassword]]: [[ui:pages.protect.allow]] 아래의 권한, 즉 인쇄, 텍스트 복사, 주석 추가, 양식 작성 및 페이지 변경을 보호합니다.

## 워터마크, 페이지 번호, 머리글 및 바닥글

- [[icon:Droplet]] [[ui:pages.overlay.watermark]]: 페이지를 가로질러 텍스트를 씁니다.
- [[icon:Hash]] [[ui:pages.overlay.pageNumbers]]: 페이지에 번호를 매깁니다.
- [[icon:PanelTop]] [[ui:pages.overlay.headerFooter]]: 페이지의 위쪽이나 아래쪽에 텍스트를 씁니다.

텍스트, 크기, 위치 및 적용할 페이지(비워 두면 모든 페이지)를 선택한 다음 [[ui:pages.overlay.apply]] 단추를 선택합니다. 이 작업은 열려 있는 문서를 변경합니다. [[shortcut:undo]](으)로 취소하고, [[shortcut:save]](으)로 저장합니다.

# 변환 {#convert}

도구 패널([[icon:PenTool]] [[ui:toolbar.tools]])의 [[ui:convert.section]] 아래에 다음 기능이 있습니다.

- [[icon:FileImage]] [[ui:convert.image.label]]: 페이지를 PNG 또는 JPG 그림으로 저장합니다.
- [[icon:FileText]] [[ui:convert.text.label]]: 문서의 텍스트를 텍스트 파일로 저장합니다.
- [[icon:FileType]] [[ui:convert.word.label]]: 편집할 수 있는 Word(.docx) 파일을 만듭니다.
- [[icon:Images]] [[ui:convert.images.label]]: 그림 한 장을 한 페이지로 하여 그림으로 PDF를 만듭니다.
- [[icon:FileInput]] [[ui:convert.wordToPdf.label]]: Word 파일로 PDF를 만듭니다. 이 기능을 사용하려면 컴퓨터에 Microsoft Word 또는 LibreOffice가 있어야 합니다.

마지막 두 기능은 열린 문서가 없을 때 시작 화면에도 있습니다. 모든 변환은 새 파일을 저장하며, 열려 있는 문서는 변경되지 않습니다.

# 인쇄 {#print}

1. [[shortcut:print]]을(를) 누르거나 [[icon:Printer]] [[ui:toolbar.print]] 단추를 클릭합니다. 아주 좁은 창에서는 [[ui:toolbar.print]]이(가) [[icon:Ellipsis]] [[ui:toolbar.more]] 메뉴에 있습니다.
2. [[ui:printing.printer]], [[ui:printing.copies]] 및 [[ui:printing.range]]을(를) 선택합니다.
3. [[ui:printing.preview]]에서 확인한 다음 [[ui:printing.print]] 단추를 선택합니다.

## 선택 사항

- [[ui:printing.parity]], [[ui:printing.paper]], [[ui:printing.orientation]].
- [[ui:printing.scale]]: [[ui:printing.scales.fit]], [[ui:printing.scales.actual]] 또는 백분율.
- [[ui:printing.layout]] 및 [[ui:printing.booklet]]: 용지 한 장에 여러 페이지를 인쇄하거나 접어서 소책자를 만듭니다.
- [[ui:printing.duplex]] 및 [[ui:printing.color]]: 프린터가 지원하는 경우 사용할 수 있습니다.
- [[ui:printing.parts]]: 주석을 포함한 문서, 문서만 또는 양식 필드만.

[[ui:printing.systemDialog]] 옵션을 사용하면 대신 일반적인 Windows 대화 상자로 인쇄하고, [[ui:printing.preferences]] 단추는 프린터 자체의 설정을 엽니다. 대화 상자의 기본값은 [[settings:print|인쇄 설정]]에서 지정합니다.

> [[ui:printing.systemDialog]] 옵션에서는 Microsoft Print to PDF처럼 파일로 출력하는 프린터도 고를 수 있습니다. 이런 프린터는 파일 이름을 자체 창에서 묻습니다. 열려 있는 문서를 절대 선택하지 마세요. 선택하면 문서가 인쇄 이미지로 바뀌어 텍스트, 주석, 양식 필드를 더 이상 선택하거나 변경할 수 없습니다.

# 소리 내어 읽기 {#read-aloud}

이 프로그램은 인터넷 없이 Windows 음성으로 문서를 소리 내어 읽을 수 있습니다.

1. 읽기를 시작할 페이지로 이동하거나 읽을 텍스트를 선택합니다.
2. 도구 모음에서 [[icon:Volume2]] [[ui:speech.readAloud]] 단추를 클릭하거나 [[shortcut:readAloud]]을(를) 누릅니다.
3. 읽고 있는 문장이 강조 표시되고, 화면이 페이지를 따라 이동합니다.

- 아래쪽 막대에서 일시 중지 및 다시 시작([[shortcut:readAloudPause]]), 중지([[shortcut:readAloudStop]]) 및 속도 변경을 할 수 있습니다.
- 음성은 문서의 언어에 따라 선택됩니다. 다른 음성을 선택하려면 [[settings:view|보기 설정]]을 여세요.
- Windows에 음성이 전혀 없으면 프로그램이 이를 알려 주며, 해당 단추를 누르면 음성을 추가하는 Windows 페이지가 열립니다. 문서의 언어를 읽을 수 있는 음성이 없으면 다른 음성이 읽습니다. 음성을 추가하려면 [[page:faq|질문과 대답]]을 참조하세요.

> 소유자가 복사와 접근성을 모두 허용하지 않는 문서는 소리 내어 읽을 수 없습니다.

# 변경 내용 복구 {#recovery}

작업하는 동안 프로그램은 저장하지 않은 변경 내용을 따로 보관합니다. 프로그램이 예기치 않게 종료되면 다음에 시작할 때 [[ui:recovery.title]] 창이 표시됩니다.

- [[ui:recovery.restore]]: 변경 내용과 함께 문서를 다시 엽니다. 변경 내용을 유지하려면 문서를 저장하세요.
- [[ui:recovery.discard]]: 변경 내용을 버립니다. [[ui:recovery.discardAll]]: 모든 변경 내용을 버립니다.
- [[ui:recovery.later]]: 다음에 시작할 때 다시 묻습니다.

이 기능은 [[settings:saving|저장 설정]]의 [[ui:settings.saving.autoRecovery]]에서 설정합니다.

> 변경 내용은 변경되지 않은 같은 파일에만 복원할 수 있습니다. 암호로 보호된 문서는 기록되지 않으므로 변경 내용을 복구할 수 없습니다. 자주 저장하세요.

## 변경 내용이 기록되지 않는 경우

다음 경우에는 변경 내용이 기록되지 않아 충돌 후 복원할 수 없으므로 자주 저장하세요.

- [[ui:settings.saving.autoRecovery]]이(가) 꺼져 있을 때
- 암호로 보호된 문서
- 여기에서 연 뒤에 다른 프로그램이 파일을 변경했을 때
- 문서에 저장하지 않은 변경 내용이 이미 있는 상태에서 복구를 켰을 때: 기록은 다음에 저장할 때부터 시작됩니다.
- 한 문서의 기록이 매우 커졌을 때(예: 큰 파일에서 많은 페이지를 삽입한 경우) 또는 이미 100개 문서의 변경 내용이 보관되어 있을 때: 문서를 저장할 때까지 기록이 멈춥니다.

# 설정 {#settings}

[[icon:Settings]] [[ui:settings.title]] 단추나 [[shortcut:settings]](으)로 설정을 엽니다. 변경 내용은 즉시 적용됩니다. 각 탭에는 고유한 [[ui:settings.reset]] 단추가 있습니다.

- [[settings:general|일반]]: 언어, 테마, 마지막 문서 다시 열기 및 기본 PDF 프로그램.
- [[settings:view|보기]]: 기본 확대/축소 및 레이아웃, 사이드바, 스크롤 및 읽기 모드.
- [[settings:saving|저장]]: [[shortcut:save]](으)로 원본 파일에 덮어쓸지 아니면 저장할 위치를 물을지, 그리고 변경 내용 복구.
- [[settings:notes|주석 및 서명]]: 작성자 이름, 새 주석의 색 및 저장된 서명.
- [[settings:print|인쇄]]: 인쇄 대화 상자가 시작될 때의 선택 사항.
- [[settings:shortcuts|바로 가기 키]] 및 [[settings:about|정보]]. 정보에는 버전과 라이선스가 표시되며, 웹 브라우저에서 열리는 프로그램의 [[ui:about.sourceCode]] 링크도 있습니다.

# 질문과 대답 {#faq}

## 내 주석이 Adobe Reader에서도 표시됩니까?

예. 주석, 표시, 그리기 및 서명은 표준 주석으로 PDF에 저장되며, Adobe Reader와 다른 PDF 프로그램에서 표시됩니다. 먼저 [[shortcut:save]](으)로 문서를 저장하세요.

## Word 파일이 조금 다르게 보이는 이유는 무엇입니까?

PDF는 각 글자가 페이지의 어디에 있는지를 기록하지만, Word 파일은 흐르는 단락을 기록합니다. 변환 과정에서 단락을 다시 구성하므로, 여러 단, 표 또는 떠 있는 이미지가 있는 페이지는 정확히 유지되지 않을 수 있습니다.

## 이 프로그램을 기본 PDF 프로그램으로 설정하려면 어떻게 합니까?

[[settings:general|일반 설정]]을 열고 [[ui:settings.general.defaultApp]] 아래에서 [[ui:settings.general.defaultAppButton]] 단추를 선택하세요. 그러면 Windows에서 PDF 파일을 열 프로그램을 선택하는 페이지가 열립니다.

## 프로그램을 제거하려면 어떻게 합니까?

[[settings:general|일반 설정]]을 열고 맨 아래에서 [[ui:uninstall.button]]을(를) 선택합니다. 프로그램이 저장하지 않은 변경 내용을 물은 뒤 닫히고, 이어서 제거 프로그램이 열립니다. 제거 프로그램에서 확인하기 전에는 아무것도 제거되지 않습니다. Microsoft Store에서 설치했다면 단추는 [[ui:uninstall.openApps]]입니다. Windows의 설치된 앱 목록이 열리면 프로그램을 찾아 제거를 선택합니다.

문서는 절대 삭제되지 않습니다. 제거 프로그램은 사용자가 선택한 경우에만 설정과 저장된 서명을 삭제합니다. Store 버전에서는 Windows가 프로그램과 함께 삭제합니다.

## 양식이 자동으로 계산되지 않는 이유는 무엇입니까?

일부 양식은 PDF 안의 스크립트로 필드의 합계를 계산합니다. 이 프로그램은 보안을 위해 PDF 파일의 스크립트를 실행하지 않으므로, 이러한 필드에는 파일에 있는 값이 그대로 유지됩니다. 직접 입력하거나 양식 스크립트를 실행하는 프로그램을 사용하세요.

## 다른 언어의 음성을 추가하려면 어떻게 합니까?

1. Windows 설정을 열고 시간 및 언어, 음성을 차례로 선택합니다.
2. 음성 아래에서 음성 추가를 선택한 다음 원하는 언어를 선택합니다.
3. 설치가 끝나면 [[settings:view|보기 설정]]에서 해당 음성을 선택합니다. 아직 목록에 없으면 프로그램을 다시 시작하세요.

## 인터넷이 필요합니까? 내 파일이 어딘가로 전송됩니까?

아니요. 이 프로그램은 인터넷 없이 작동하며, 문서나 사용 데이터를 포함해 아무것도 보내지 않습니다. LibreOffice 다운로드 페이지처럼 사용자가 직접 클릭한 링크만 웹 브라우저에서 열립니다.

## 프로그램을 평가하려면 어떻게 합니까?

설정에서 [[settings:about|정보]]를 열고 [[ui:about.rate]]을(를) 선택합니다. Microsoft Store에서 프로그램 페이지가 열리며, 별점을 주고 리뷰를 쓸 수 있습니다. 프로그램이 스스로 평가를 요청하는 일은 없습니다.

# 바로 가기 키 {#shortcuts}

키가 할당된 모든 명령을 그룹별로 보여 줍니다. 같은 목록이 [[settings:shortcuts|바로 가기 키 설정]]에도 있습니다.
