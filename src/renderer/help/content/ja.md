# はじめに {#start}

このプログラムでは、PDF ファイルを開く、読む、注釈を付ける、入力する、署名する、印刷することができます。処理はすべてこのコンピューター上で行われます。インターネット接続は不要で、どこにも何も送信しません。

## ウィンドウ

- 上部のツール バーには、よく使うコマンドがまとめられています。ボタンをポイントすると、その名前とキーボード ショートカットが表示されます。
- 開いているドキュメントごとに、ツール バーの上にタブがあります。タブをクリックすると、そのドキュメントが前面に表示されます。[[shortcut:nextTab]] と [[shortcut:prevTab]] でタブを切り替えられます。
- [[icon:PanelLeft]]「[[ui:toolbar.toggleSidebar]]」([[shortcut:toggleSidebar]]) では、ページ、ドキュメントの目次、ブックマークを含むサイドバーを表示します。
- [[icon:PenTool]]「[[ui:toolbar.tools]]」では、右側にツール パネルが開きます。注釈、描画、署名、ページ ツール、変換があります。
- [[icon:Settings]]「[[ui:settings.title]]」([[shortcut:settings]]) では、プログラムの外観と動作を変更できます。
- [[icon:CircleHelp]]「[[ui:help.title]]」では、このヘルプ、「[[ui:tour.show]]」(初回起動時の短いツアー)、「[[ui:report.menu]]」を開けます。最後のコマンドでは、問題のレポートを作成してコピーまたは保存できます。プログラムからは何も送信されません。

## 最初の手順

1. [[icon:FolderOpen]]「[[ui:toolbar.open]]」または [[shortcut:open]] キーで PDF を開きます。「[[page:open|ドキュメントを開く]]」を参照してください。
2. マウス ホイールでページを移動するか、ツール バーのボックスにページ番号を入力します ([[shortcut:goToPage]] キーでそのボックスに移動します)。単一ページ表示では、[[shortcut:nextPage]] キーと [[shortcut:prevPage]] キーでページをめくります。
3. [[icon:PenTool]]「[[ui:toolbar.tools]]」から注釈や署名を追加します。「[[page:notes|注釈とマークアップ]]」を参照してください。
4. [[icon:Save]]「[[ui:settings.shortcuts.commands.save]]」または [[shortcut:save]] キーで変更を保存します。最近使ったファイルの一覧から開いたファイルや、ウィンドウにドラッグしたファイルの場合は、最初の保存時に保存先を確認します。

> [[shortcut:help]] キーを押すと、いつでもこのヘルプを開くことができます。ヘルプの検索ボックスでは、語句を含むすべてのページが見つかります。

## 保存

- ツール バーの [[icon:Save]]「[[ui:settings.shortcuts.commands.save]]」([[shortcut:save]]) でドキュメントを保存します。保存するものがない間は淡色表示になります。
- [[icon:SavePen]]「[[ui:settings.shortcuts.commands.saveAs]]」([[shortcut:saveAs]]) では、別の名前または別のフォルダーにドキュメントを保存します。
- 幅の狭いウィンドウでは、「[[ui:settings.shortcuts.commands.saveAs]]」は [[icon:Ellipsis]]「[[ui:toolbar.more]]」メニューにあります。幅が非常に狭いウィンドウでは、「[[ui:toolbar.print]]」もそこにあります。
- [[shortcut:save]] キーでファイルに上書きするか、毎回保存先を確認するかは、[[settings:saving|保存の設定]]で指定します。毎回確認する場合、「[[ui:settings.shortcuts.commands.save]]」は淡色表示になりません。

# ドキュメントを開く {#open}

## ファイルを開く

- ツール バーの [[icon:FolderOpen]]「[[ui:toolbar.open]]」をクリックするか [[shortcut:open]] キーを押して、1 つ以上の PDF ファイルを選択します。
- または、エクスプローラーから PDF ファイルをウィンドウにドラッグします。
- ドキュメントが開かれていないときは、スタート画面に「[[ui:welcome.open]]」と、最近開いたファイルが「[[ui:welcome.recent]]」の下に表示されます。ファイルをクリックすると、もう一度開きます。[[icon:X]]「[[ui:welcome.remove]]」で一覧から削除できます。
- エクスプローラーで PDF ファイルをダブルクリックして開くには、このプログラムを既定の PDF プログラムにします。「[[page:faq|よく寄せられる質問]]」を参照してください。

## タブ

各ドキュメントはそれぞれ独自のタブで開きます。タブを閉じるには、タブの [[icon:X]] をクリックするか [[shortcut:closeTab]] キーを押します。ドキュメントに保存されていない変更がある場合は、先に保存するかどうかを確認するメッセージが表示されます。

タブを右クリックするか、タブで Shift+F10 キーを押すと、さらに 2 つのコマンドを使えます。「[[ui:convert.showInFolder]]」はファイルをエクスプローラーで表示し、「[[ui:tabs.copyPath]]」はファイルの完全なパスをクリップボードにコピーします。ネットワーク共有上のファイルでは、「[[ui:tabs.copyPath]]」だけが表示されます。

## パスワードで保護されたドキュメント

開くのにパスワードが必要なドキュメントでは、表示する前にパスワードの入力を求められます。パスワードを入力して「[[ui:password.ok]]」を選択します。パスワードは、タブが開いている間だけ保持されます。

> ドキュメントによっては、印刷、テキストのコピー、注釈の追加、フォームへの入力、ページの変更といった操作が制限されています。プログラムはこれらの制限に従い、許可されていない操作についてはその旨を表示します。

## 破損したファイル

ファイルが破損している場合、プログラムはファイルを開くために修復を試み、その旨を表示します。修復されたドキュメントを残すには、[[shortcut:saveAs]] キーで新しい名前を付けて保存します。

# ページの表示 {#view}

## ズーム

- [[icon:ZoomIn]]「[[ui:toolbar.zoomIn]]」([[shortcut:zoomIn]]) と [[icon:ZoomOut]]「[[ui:toolbar.zoomOut]]」([[shortcut:zoomOut]]) で、ページを拡大または縮小します。Ctrl キーを押しながらマウス ホイールを回してもズームできます。
- その間にあるズーム メニューでは、「[[ui:toolbar.fitPage]]」([[shortcut:fitPage]])、「[[ui:toolbar.fitWidth]]」([[shortcut:fitWidth]])、および 50% ～ 400% のサイズを選択できます。[[shortcut:zoomReset]] キーを押すと、ページが実際のサイズで表示されます。

## ページのレイアウト

「[[ui:toolbar.viewMode]]」メニューでは、ページの並べ方を選択します。

- [[icon:File]]「[[ui:toolbar.viewSingle]]」: 1 ページずつ表示します。[[shortcut:nextPage]] キーと [[shortcut:prevPage]] キーでページをめくります。
- [[icon:StretchVertical]]「[[ui:toolbar.viewContinuous]]」: ページを縦に続けて並べます。
- [[icon:BookOpen]]「[[ui:toolbar.viewTwoPage]]」: 開いた本のように 2 ページを左右に並べます。

[[shortcut:firstPage]] キーと [[shortcut:lastPage]] キーで、最初のページと最後のページに移動します。[[shortcut:goToPage]] キーを押すと、ツール バーのページ番号ボックスにカーソルが移動します。番号を入力して Enter キーを押します。

## 表示の回転

[[icon:RotateCw]]「[[ui:toolbar.rotate]]」([[shortcut:rotateView]]) は、読みやすいようにページを 90 度回転します。ファイルは変更されません。ファイル内のページを回転するには、「[[page:pages|ページの整理]]」を参照してください。

## 全画面表示とプレゼンテーション

- [[icon:Maximize]]「[[ui:toolbar.fullscreen]]」([[shortcut:fullscreen]]) は、ウィンドウの枠を非表示にします。[[shortcut:exitFullscreen]] キーで元に戻ります。
- [[shortcut:presentation]] キーでプレゼンテーションを開始します。バーなしで 1 ページが画面全体に表示されます。Space キーと [[shortcut:nextPage]] キーで進み、Backspace キーと [[shortcut:prevPage]] キーで戻り、[[shortcut:exitFullscreen]] キーで終了します。

## 閲覧モード

「[[ui:toolbar.viewMode]]」メニューでは、読みやすくするためにページの色も変更できます。変わるのは画面上のページだけで、検索の強調表示、フォーム フィールド、印刷、保存されるファイルはそのままです。

- 「[[ui:toolbar.readingNormal]]」: ページをそのまま表示します。
- 「[[ui:toolbar.readingNight]]」: 暗いページに明るい文字で表示します。暗い場所での閲覧に適しています。
- 「[[ui:toolbar.readingSepia]]」: 紙のような温かみのある色で表示します。
- 「[[ui:toolbar.readingContrast]]」: はっきりした 2 色だけで表示します。色は、[[settings:view|表示の設定]]の「[[ui:settings.view.contrastColors]]」で選択します。

## 2 つのドキュメントを並べて表示

[[icon:Columns2]]「[[ui:split.menu]]」では、作業中のドキュメントの横に、開いている別のドキュメントを表示します。メニューからドキュメントを選ぶか、「[[ui:split.openOther]]」を選択してファイルを開きます。

- 左右はそれぞれ別々にスクロールとズームができます。どちらかをクリックすると、そのドキュメントが作業中のドキュメントになり、ツール バー、サイドバー、検索、ツールがそのドキュメントに対して働きます。
- 「[[ui:split.swap]]」で左右を入れ替え、「[[ui:split.close]]」で 1 つのドキュメントの表示に戻します。
- ウィンドウの幅が狭いときは、これらのコマンドは [[icon:Ellipsis]]「[[ui:toolbar.more]]」メニューにあります。

# 検索 {#search}

1. [[shortcut:find]] キーを押すか、[[icon:Search]]「[[ui:toolbar.search]]」をクリックします。
2. 探す語句を入力します。入力と同時に検索が始まり、一致した箇所がすべてページ上で強調表示されます。
3. Enter キーまたは [[icon:ChevronDown]]「[[ui:search.next]]」で次の一致箇所に、Shift+Enter キーまたは [[icon:ChevronUp]]「[[ui:search.prev]]」で前の一致箇所に移動します。カウンターには、現在の一致箇所が表示されます。

- 「[[ui:search.caseSensitive]]」を選ぶと、大文字と小文字が同じ一致箇所だけが見つかります。
- [[shortcut:exitFullscreen]] キーまたは [[icon:X]]「[[ui:search.close]]」で検索を閉じます。

> スキャンしたドキュメントはページの画像でできているため、そのテキストは検索もコピーもできません。

# テキストの選択とコピー {#select-copy}

- マウスでテキストをドラッグして選択し、Ctrl+C キーを押してコピーします。
- [[shortcut:selectAll]] キーでドキュメントのテキストをすべて選択します。その後 Ctrl+C キーを押すと、まだ表示していないページも含め、すべてのページのテキストがコピーされます。
- 別のツールを使用している場合は、テキストをドラッグする前にツール パネルで [[icon:MousePointer2]]「[[ui:tools.select]]」を選択します。

> 所有者がコピーを許可していないドキュメントからはコピーできません。その場合はその旨が表示されます。

テキスト全体をファイルに保存するには、「[[page:convert|変換]]」を参照してください。

# 注釈とマークアップ {#notes}

[[icon:PenTool]]「[[ui:toolbar.tools]]」をクリックしてツール パネルを開きます。ツールを選択します。[[icon:MousePointer2]]「[[ui:tools.select]]」で選択モードに戻ります。ツールを選択している間は、パネルの横の小さなボックスで、色、太さ、フォント サイズを指定できます。

## テキストのマーク

1. [[icon:Highlighter]]「[[ui:tools.highlight]]」、[[icon:Underline]]「[[ui:tools.underline]]」、または [[icon:Strikethrough]]「[[ui:tools.strikeout]]」を選択します。
2. マークするテキストをドラッグします。

## コメントとテキスト

- [[icon:StickyNote]]「[[ui:tools.note]]」: ページ上をクリックしてノートを追加し、コメントを入力します。
- [[icon:Type]]「[[ui:tools.freetext]]」: ページ上をクリックして、ページ自体に表示されるテキストを入力します。

> スペースを含まない中国語、日本語、韓国語のテキストは、テキスト ボックス内で 1 行のままになり、ボックスの端で切れます。保存したファイルや印刷でも同じです。改行したい位置で Enter キーを押してください。テキスト ボックスとフォーム フィールドの中国語のテキストは、Windows の Microsoft YaHei フォントで保存されます。Windows にこのフォントがない場合 (一部のエディション)、フォントはファイルに埋め込まれず、ほかのプログラムでは中国語のフォントがある場合にだけテキストが表示されます。テキスト ボックスとフォーム フィールドの日本語と韓国語のテキストは、フォントがファイルに埋め込まれないため、適切なフォントがないコンピューターやスマートフォンでは、見た目が変わったり、表示されなかったりすることがあります。

## 描画

- [[icon:Pen]]「[[ui:tools.pen]]」で自由に描画し、[[icon:Eraser]]「[[ui:tools.eraser]]」でペンで描いたものを消します。
- [[icon:Square]]「[[ui:tools.rect]]」、[[icon:Circle]]「[[ui:tools.ellipse]]」、[[icon:Minus]]「[[ui:tools.line]]」、[[icon:MoveUpRight]]「[[ui:tools.arrow]]」で図形を描きます。Shift キーを押しながら描くと、図形は正方形や正円に、線は 45° 単位になります。

## 注釈の変更

[[icon:MousePointer2]]「[[ui:tools.select]]」を選んだ状態で注釈をクリックすると、注釈が選択されます。ドラッグすると移動し、方向キーで少しずつ動かせます。注釈の上に表示されるバーで色を変更でき、[[icon:MessageSquare]]「[[ui:annot.comment]]」でコメントを表示し、[[icon:Trash2]]「[[ui:annot.delete]]」([[shortcut:deleteSelection]]) で削除します。

- [[icon:Undo2]]「[[ui:tools.undo]]」([[shortcut:undo]]) と [[icon:Redo2]]「[[ui:tools.redo]]」([[shortcut:redo]]) で、変更を元に戻したりやり直したりします。
- [[shortcut:save]] キーで保存します。注釈は標準の注釈として PDF に保存されるため、ほかの PDF プログラムでも表示されます。
- 注釈に書き込まれる名前は、[[settings:notes|注釈と署名の設定]]で指定します。

# 署名 {#signature}

1. [[icon:PenTool]]「[[ui:toolbar.tools]]」を開き、[[icon:Signature]]「[[ui:tools.signature]]」を選択します。
2. 保存済みの署名を選ぶか、新しい署名を作成します。マウスやペンで「[[ui:signature.draw]]」で描くか、「[[ui:signature.fromImage]]」で取り込みます (写真やスキャン画像。「[[ui:signature.removeWhite]]」を使うとインクの部分だけが残ります)。
3. 「[[ui:signature.saveAndUse]]」を選択します。
4. ページ上の署名を置く位置をクリックします。署名またはその角をドラッグして、移動やサイズ変更を行います。
5. [[shortcut:save]] キーでドキュメントを保存します。

- [[icon:ImagePlus]]「[[ui:tools.image]]」でも、同じ方法で画像 (PNG または JPEG) を配置できます。
- 保存済みの署名は、このコンピューターにのみ保存されます。署名のダイアログまたは[[settings:notes|注釈と署名の設定]]で削除できます。

> この署名は手書きの署名の画像です。デジタル (証明書) 署名ではありません。

# フォームへの入力 {#forms}

- フォームのフィールドをクリックして入力します。チェック ボックスとオプション ボタンはクリックで選択し、リストはクリックで開きます。
- Tab キーで次のフィールドに、Shift+Tab キーで前のフィールドに移動します。後続のページでも同様です。
- 入力したフォームは [[shortcut:save]] キーで保存し、コピーは [[shortcut:saveAs]] キーで保存します。
- 印刷済みの用紙に入力内容だけを印刷するには、印刷ダイアログの「[[ui:printing.parts]]」で「[[ui:printing.partsOf.forms]]」を選択します。

> このプログラムは PDF ファイル内のスクリプトを実行しないため、フォームが自動計算するフィールドにはファイル内の値がそのまま残ります。「[[page:faq|よく寄せられる質問]]」を参照してください。

# ブックマークと目次 {#bookmarks}

## ブックマーク

- [[shortcut:addBookmark]] キーを押すと、表示中のページにブックマークが追加されます。
- ブックマークはサイドバーの「[[ui:sidebar.bookmarks]]」に一覧表示されます。クリックすると、そのページに移動します。
- ブックマークの名前を変更するには、ダブルクリックするか F2 キーを押します。[[icon:X]] で削除します。

> ブックマークは PDF ファイルではなく、このコンピューター上のプログラムに保存されます。

## ドキュメントの目次

ドキュメントに目次がある場合は、サイドバーの「[[ui:sidebar.outline]]」に表示されます。項目をクリックすると、その場所に移動します。

# 注釈のエクスポート {#export-notes}

1. [[icon:PenTool]]「[[ui:toolbar.tools]]」を開きます。
2. [[icon:FileDown]]「[[ui:tools.exportNotes]]」をクリックします。
3. 「[[ui:export.asText]]」または「[[ui:export.asPdf]]」を選択し、保存先を選択します。

一覧には、すべての注釈とコメントが、ページ、種類、作成者、日付と共に含まれます。

# ページの整理 {#pages}

サイドバーを開き ([[shortcut:toggleSidebar]])、「[[ui:sidebar.pages]]」を選択します。すべてのページが縮小版で表示されます。

- ページをクリックすると選択されます。Ctrl キーまたは Shift キーを押しながらクリックすると、複数選択できます。上方向キーと下方向キーで一覧内を移動します。
- 選択したページをドラッグするか、Ctrl+上方向キー、Ctrl+下方向キーを押すと、ページを移動できます。
- 縮小版の上のボタンは、選択したページに対して働きます: [[icon:RotateCcw]]「[[ui:pages.rotateLeft]]」、[[icon:RotateCw]]「[[ui:pages.rotateRight]]」、[[icon:Trash2]]「[[ui:pages.delete]]」、[[icon:FilePlus]]「[[ui:pages.insertBlank]]」、[[icon:FileInput]]「[[ui:pages.insertFile]]」、[[icon:FileOutput]]「[[ui:pages.extract.label]]」。
- 縮小版を右クリックしても、同じコマンドを使用できます。Delete キーで選択したページを削除し、Ctrl+A キーですべてのページを選択します。
- ツール パネルの「[[ui:pages.section]]」にも、同じページ ツールがあります。

[[shortcut:undo]] キーで変更を元に戻せます。新しい順序を残すには、[[shortcut:save]] キーで保存します。

> 「[[ui:pages.extract.label]]」は、選択したページを新しいファイルとして保存します。元のドキュメントは変更されません。

# 結合と分割 {#merge-split}

## ファイルの結合

1. [[icon:PenTool]]「[[ui:toolbar.tools]]」を開き、[[icon:Combine]]「[[ui:pages.merge.label]]」をクリックします。
2. 「[[ui:pages.merge.add]]」で PDF ファイルを一覧に追加し、「[[ui:pages.merge.up]]」、「[[ui:pages.merge.down]]」、「[[ui:pages.merge.remove]]」で並べ替えます。
3. 「[[ui:pages.merge.run]]」を選択し、新しいファイルの保存先を選択します。

ドキュメントが開かれていないときは、スタート画面にも [[icon:Combine]]「[[ui:pages.merge.label]]」があります。このとき一覧は空で始まり、新しいファイルを保存すると、表示されるメッセージからそのファイルを開けます。

## ドキュメントの分割

1. ツール パネルで [[icon:Split]]「[[ui:pages.split.label]]」をクリックします。
2. 「[[ui:pages.split.byRanges]]」、「[[ui:pages.split.every]]」、または「[[ui:pages.split.chunks]]」を選択します。
3. 「[[ui:pages.split.run]]」を選択し、新しいファイルの保存先フォルダーを選択します。

> どちらの操作でも新しいファイルが作成されます。開いているドキュメントは変更されません。

# 圧縮、パスワード、透かし {#tools}

これらはツール パネル ([[icon:PenTool]]「[[ui:toolbar.tools]]」) の「[[ui:pages.section]]」にあります。

## 圧縮

[[icon:Shrink]]「[[ui:pages.compress.label]]」は、ドキュメントのサイズを小さくしたコピーを保存します。レベルを選択します。低では画像がそのまま保たれ、高ではファイルが最も小さくなります。

## パスワード

[[icon:KeyRound]]「[[ui:pages.protect.label]]」は、パスワード付き、またはパスワードなしのコピーを保存します。

- 「[[ui:pages.protect.userPassword]]」は、ドキュメントを開く前に入力を求められます。
- 「[[ui:pages.protect.ownerPassword]]」は、「[[ui:pages.protect.allow]]」で許可する操作 (印刷、テキストのコピー、注釈の追加、フォームへの入力、ページの変更) を保護します。

## 透かし、ページ番号、ヘッダーとフッター

- [[icon:Droplet]]「[[ui:pages.overlay.watermark]]」は、ページを横切るようにテキストを書き込みます。
- [[icon:Hash]]「[[ui:pages.overlay.pageNumbers]]」は、ページに番号を付けます。
- [[icon:PanelTop]]「[[ui:pages.overlay.headerFooter]]」は、ページの上部または下部にテキストを書き込みます。

テキスト、そのサイズと位置、対象のページ (空欄はすべてのページ) を指定して、「[[ui:pages.overlay.apply]]」を選択します。これらは開いているドキュメントを変更します。[[shortcut:undo]] キーで元に戻し、[[shortcut:save]] キーで保存します。

# 変換 {#convert}

ツール パネル ([[icon:PenTool]]「[[ui:toolbar.tools]]」) の「[[ui:convert.section]]」には、次の機能があります。

- [[icon:FileImage]]「[[ui:convert.image.label]]」: ページを PNG または JPG 画像として保存します。
- [[icon:FileText]]「[[ui:convert.text.label]]」: ドキュメントのテキストをテキスト ファイルとして保存します。
- [[icon:FileType]]「[[ui:convert.word.label]]」: 編集できる Word (.docx) ファイルを作成します。
- [[icon:Images]]「[[ui:convert.images.label]]」: 1 枚の画像を 1 ページとして、画像から PDF を作成します。
- [[icon:FileInput]]「[[ui:convert.wordToPdf.label]]」: Word ファイルから PDF を作成します。これには、コンピューターに Microsoft Word または LibreOffice が必要です。

最後の 2 つは、ドキュメントが開かれていないときのスタート画面にもあります。どの変換でも新しいファイルが保存され、開いているドキュメントは変更されません。

# 印刷 {#print}

1. [[shortcut:print]] キーを押すか、[[icon:Printer]]「[[ui:toolbar.print]]」をクリックします。幅が非常に狭いウィンドウでは、「[[ui:toolbar.print]]」は [[icon:Ellipsis]]「[[ui:toolbar.more]]」メニューにあります。
2. 「[[ui:printing.printer]]」、「[[ui:printing.copies]]」、「[[ui:printing.range]]」を選択します。
3. 「[[ui:printing.preview]]」で確認してから、「[[ui:printing.print]]」を選択します。

## 選択できる設定

- 「[[ui:printing.parity]]」、「[[ui:printing.paper]]」、「[[ui:printing.orientation]]」。
- 「[[ui:printing.scale]]」: 「[[ui:printing.scales.fit]]」、「[[ui:printing.scales.actual]]」、またはパーセンテージ。
- 「[[ui:printing.layout]]」と「[[ui:printing.booklet]]」: 1 枚の用紙に複数のページを印刷したり、折って小冊子にしたりします。
- 「[[ui:printing.duplex]]」と「[[ui:printing.color]]」: プリンターが対応している場合に使用できます。
- 「[[ui:printing.parts]]」: 注釈を含むドキュメント、ドキュメントのみ、またはフォーム フィールドのみ。

「[[ui:printing.systemDialog]]」を選ぶと、代わりに通常の Windows のダイアログで印刷します。「[[ui:printing.preferences]]」では、プリンター独自の設定が開きます。ダイアログの既定値は、[[settings:print|印刷の設定]]で指定します。

> 「[[ui:printing.systemDialog]]」では、Microsoft Print to PDF などのファイルに書き出すプリンターも選べます。このようなプリンターでは、プリンター側の画面でファイル名を指定します。開いているドキュメントは絶対に選ばないでください。選ぶと、そのドキュメントが印刷イメージに置き換えられ、テキスト、注釈、フォーム フィールドを選択したり変更したりできなくなります。

# 音声読み上げ {#read-aloud}

このプログラムでは、インターネットを使わずに Windows の音声でドキュメントを読み上げることができます。

1. 読み上げを開始するページに移動するか、読み上げるテキストを選択します。
2. ツール バーの [[icon:Volume2]]「[[ui:speech.readAloud]]」をクリックするか、[[shortcut:readAloud]] キーを押します。
3. 読み上げ中の文が強調表示され、表示がページからページへと追従します。

- 下部のバーで、一時停止と再開 ([[shortcut:readAloudPause]])、停止 ([[shortcut:readAloudStop]])、速度の変更ができます。
- 音声はドキュメントの言語に合わせて選ばれます。別の音声を選ぶには、[[settings:view|表示の設定]]を開きます。
- Windows に音声がまったくない場合はその旨が表示され、そのボタンから Windows の音声を追加するページが開きます。ドキュメントの言語を話す音声がない場合は、別の音声で読み上げます。音声を追加するには、「[[page:faq|よく寄せられる質問]]」を参照してください。

> 所有者がコピーとアクセシビリティのどちらも許可していないドキュメントは、読み上げることができません。

# 変更の回復 {#recovery}

作業中、プログラムは保存されていない変更を別に保管しています。プログラムが予期せず終了した場合は、次回の起動時に「[[ui:recovery.title]]」が表示されます。

- 「[[ui:recovery.restore]]」は、変更を含めてドキュメントをもう一度開きます。変更を残すには保存してください。
- 「[[ui:recovery.discard]]」は変更を破棄し、「[[ui:recovery.discardAll]]」はすべての変更を破棄します。
- 「[[ui:recovery.later]]」を選ぶと、次回の起動時にもう一度確認します。

この機能は、[[settings:saving|保存の設定]]の「[[ui:settings.saving.autoRecovery]]」で設定します。

> 変更を復元できるのは、同じファイルが変更されていない場合だけです。パスワードで保護されたドキュメントの変更は記録されないため、回復できません。こまめに保存してください。

## 変更が記録されない場合

次の場合は変更が記録されず、クラッシュ後に復元できません。こまめに保存してください。

- 「[[ui:settings.saving.autoRecovery]]」がオフのとき。
- パスワードで保護されたドキュメント。
- ここで開いた後に、別のプログラムがファイルを変更したとき。
- ドキュメントに未保存の変更がある状態で回復をオンにしたとき。記録は次回の保存から始まります。
- 1 つのドキュメントの記録が非常に大きくなったとき (大きなファイルから多数のページを挿入した場合など)、または既に 100 個のドキュメントの変更が保持されているとき。ドキュメントを保存するまで記録は止まります。

# 設定 {#settings}

[[icon:Settings]]「[[ui:settings.title]]」または [[shortcut:settings]] キーで設定を開きます。変更はすぐに反映されます。各タブには、それぞれ「[[ui:settings.reset]]」があります。

- [[settings:general|全般]]: 言語、テーマ、前回のドキュメントを再度開くかどうか、既定の PDF プログラム。
- [[settings:view|表示]]: 既定のズームとレイアウト、サイドバー、スクロール、閲覧モード。
- [[settings:saving|保存]]: [[shortcut:save]] キーで元のファイルに上書き保存するか保存先を確認するか、および変更の回復。
- [[settings:notes|注釈と署名]]: 作成者名、新しい注釈の色、保存済みの署名。
- [[settings:print|印刷]]: 印刷ダイアログを開いたときの設定。
- [[settings:shortcuts|キーボード ショートカット]]と[[settings:about|バージョン情報]]。「バージョン情報」には、バージョンとライセンスのほか、Web ブラウザーで開くプログラムの「[[ui:about.sourceCode]]」へのリンクが表示されます。

# よく寄せられる質問 {#faq}

## 注釈は Adobe Reader で表示されますか?

はい。注釈、マークアップ、描画、署名は標準の注釈として PDF に保存され、Adobe Reader やほかの PDF プログラムで表示されます。先に [[shortcut:save]] キーでドキュメントを保存してください。

## Word ファイルの見た目が少し違うのはなぜですか?

PDF には各文字がページ上のどこにあるかが記録されていますが、Word ファイルには流れるように配置される段落が記録されています。変換では段落を組み立て直すため、複数の段組み、表、浮動画像を含むページは、正確に再現されない場合があります。

## このプログラムを既定の PDF プログラムにするにはどうすればよいですか?

[[settings:general|全般の設定]]を開き、「[[ui:settings.general.defaultApp]]」で「[[ui:settings.general.defaultAppButton]]」を選択します。Windows で、PDF ファイルを開くプログラムを選択するページが開きます。

## プログラムをアンインストールするにはどうすればよいですか?

[[settings:general|全般の設定]]を開き、一番下の「[[ui:uninstall.button]]」を選択します。プログラムは未保存の変更について確認してから閉じ、続いてアンインストーラーが開きます。そこで確認するまで、何も削除されません。Microsoft Store からインストールした場合、ボタンは「[[ui:uninstall.openApps]]」です。Windows の「インストールされているアプリ」の一覧が開くので、プログラムを探して「アンインストール」を選択します。

文書が削除されることはありません。アンインストーラーが設定と保存した署名を削除するのは、そう選択した場合だけです。Store 版では、Windows がプログラムと一緒に削除します。

## フォームが自動計算されないのはなぜですか?

フォームによっては、PDF 内のスクリプトでフィールドを合計しています。このプログラムは安全のため PDF ファイル内のスクリプトを実行しないので、そうしたフィールドにはファイル内の値がそのまま残ります。ご自身で入力するか、フォームのスクリプトを実行するプログラムを使用してください。

## ほかの言語の音声を追加するにはどうすればよいですか?

1. Windows の設定を開き、[時刻と言語]、[音声認識] の順に選択します。
2. 音声の下で [音声の追加] を選択し、目的の言語を選択します。
3. インストールが完了したら、[[settings:view|表示の設定]]でその音声を選択します。まだ一覧に表示されない場合は、プログラムを再起動してください。

## インターネットは必要ですか? ファイルがどこかに送信されますか?

いいえ。このプログラムはインターネットなしで動作し、ドキュメントも使用状況データも一切送信しません。LibreOffice のダウンロード ページなど、ご自身でクリックしたリンクだけが Web ブラウザーで開きます。

## プログラムを評価するにはどうすればよいですか?

設定で[[settings:about|バージョン情報]]を開き、「[[ui:about.rate]]」を選択します。Microsoft Store でプログラムのページが開き、星を付けたりレビューを書いたりできます。プログラムから評価を求めることはありません。

# キーボード ショートカット {#shortcuts}

キーが割り当てられているすべてのコマンドを、グループごとに示します。同じ一覧は、[[settings:shortcuts|キーボード ショートカットの設定]]にもあります。
