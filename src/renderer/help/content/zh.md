# 入门 {#start}

此程序可以打开、阅读、注释、填写、签署和打印 PDF 文件。它完全在这台电脑上运行：无需连接 Internet，也不会向任何地方发送任何内容。

## 窗口

- 顶部的工具栏包含最常用的命令。将鼠标指向某个按钮，即可查看其名称和键盘快捷方式。
- 每个打开的文档在工具栏上方都有一个标签页。单击标签页可将其文档切换到前面；[[shortcut:nextTab]] 和 [[shortcut:prevTab]] 可在标签页之间切换。
- [[icon:PanelLeft]]“[[ui:toolbar.toggleSidebar]]”（[[shortcut:toggleSidebar]]）可显示侧边栏，其中包含页面、文档目录和你的书签。
- [[icon:PenTool]]“[[ui:toolbar.tools]]”会在右侧打开工具面板：注释、绘图、签名、页面工具和转换。
- [[icon:Settings]]“[[ui:settings.title]]”（[[shortcut:settings]]）可更改程序的外观和工作方式。
- [[icon:CircleHelp]]“[[ui:help.title]]”可打开本帮助、“[[ui:tour.show]]”（首次启动时的简短导览）和“[[ui:report.menu]]”；后者会准备一份问题报告，供你复制或保存。程序不会发送任何内容。

## 第一步

1. 使用 [[icon:FolderOpen]]“[[ui:toolbar.open]]”或 [[shortcut:open]] 打开 PDF。请参阅[[page:open|打开文档]]。
2. 使用鼠标滚轮翻页，或在工具栏的框中输入页码（按 [[shortcut:goToPage]] 可转到该框）；在单页视图中，[[shortcut:nextPage]] 和 [[shortcut:prevPage]] 用于翻页。
3. 从 [[icon:PenTool]]“[[ui:toolbar.tools]]”添加注释或签名。请参阅[[page:notes|注释和标记]]。
4. 单击 [[icon:Save]]“[[ui:settings.shortcuts.commands.save]]”或按 [[shortcut:save]] 保存更改。如果文件是从最近的文件列表中打开的，或是拖到窗口中的，程序会在第一次保存时询问保存位置。

> 随时按 [[shortcut:help]] 打开此帮助。帮助的搜索框可以找到提及某个字词的所有页面。

## 保存

- 工具栏中的 [[icon:Save]]“[[ui:settings.shortcuts.commands.save]]”（[[shortcut:save]]）保存文档。没有需要保存的内容时，该按钮显示为灰色。
- [[icon:SavePen]]“[[ui:settings.shortcuts.commands.saveAs]]”（[[shortcut:saveAs]]）以其他名称或在其他文件夹中保存文档。
- 窗口较窄时，“[[ui:settings.shortcuts.commands.saveAs]]”位于 [[icon:Ellipsis]]“[[ui:toolbar.more]]”菜单中；窗口很窄时，“[[ui:toolbar.print]]”也在其中。
- [[settings:saving|“保存”设置]]决定按 [[shortcut:save]] 是覆盖文件还是每次询问保存位置。如果每次都询问，“[[ui:settings.shortcuts.commands.save]]”就不会显示为灰色。

# 打开文档 {#open}

## 打开文件

- 单击工具栏中的 [[icon:FolderOpen]]“[[ui:toolbar.open]]”或按 [[shortcut:open]]，然后选择一个或多个 PDF 文件。
- 也可以将 PDF 文件从文件资源管理器拖到窗口中。
- 没有打开任何文档时，开始屏幕会显示“[[ui:welcome.open]]”，并在“[[ui:welcome.recent]]”下列出你最近打开的文件。单击其中一个即可再次打开；[[icon:X]]“[[ui:welcome.remove]]”会将其从列表中删除。
- 若要在文件资源管理器中双击打开 PDF 文件，请将此程序设为默认 PDF 程序：请参阅[[page:faq|常见问题]]。

## 标签页

每个文档都在自己的标签页中打开。使用标签页上的 [[icon:X]] 或 [[shortcut:closeTab]] 关闭标签页。如果文档有未保存的更改，程序会先询问是否保存。

右键单击标签页，或在标签页上按 Shift+F10，可使用另外两个命令：“[[ui:convert.showInFolder]]”在文件资源管理器中显示其文件，“[[ui:tabs.copyPath]]”将文件的完整路径复制到剪贴板。对于网络共享上的文件，只提供“[[ui:tabs.copyPath]]”。

## 受密码保护的文档

需要密码才能打开的文档会在显示前要求输入密码。输入密码后选择“[[ui:password.ok]]”。密码仅在标签页打开期间保留。

> 某些文档会限制可执行的操作：打印、复制文本、添加注释、填写表单或更改页面。程序会遵守这些限制，并在某项操作不被允许时给出提示。

## 损坏的文件

如果文件已损坏，程序会尝试修复以便打开，并给出提示。若要保留修复后的文档，请使用 [[shortcut:saveAs]] 以新名称保存。

# 查看页面 {#view}

## 缩放

- [[icon:ZoomIn]]“[[ui:toolbar.zoomIn]]”（[[shortcut:zoomIn]]）和 [[icon:ZoomOut]]“[[ui:toolbar.zoomOut]]”（[[shortcut:zoomOut]]）可放大或缩小页面。按住 Ctrl 并滚动鼠标滚轮也可以缩放。
- 两者之间的缩放菜单提供“[[ui:toolbar.fitPage]]”（[[shortcut:fitPage]]）、“[[ui:toolbar.fitWidth]]”（[[shortcut:fitWidth]]）以及 50% 到 400% 的大小。[[shortcut:zoomReset]] 以实际大小显示页面。

## 页面布局

“[[ui:toolbar.viewMode]]”菜单用于选择页面的排列方式：

- [[icon:File]]“[[ui:toolbar.viewSingle]]”：一次显示一页；[[shortcut:nextPage]] 和 [[shortcut:prevPage]] 用于翻页。
- [[icon:StretchVertical]]“[[ui:toolbar.viewContinuous]]”：页面上下依次排列。
- [[icon:BookOpen]]“[[ui:toolbar.viewTwoPage]]”：两页并排显示，就像打开的书一样。

[[shortcut:firstPage]] 和 [[shortcut:lastPage]] 分别转到第一页和最后一页。按 [[shortcut:goToPage]] 会将光标放到工具栏的页码框中：输入页码后按 Enter。

## 旋转视图

[[icon:RotateCw]]“[[ui:toolbar.rotate]]”（[[shortcut:rotateView]]）将页面旋转四分之一圈以便阅读。它不会更改文件；若要旋转文件中的页面，请参阅[[page:pages|整理页面]]。

## 全屏和演示

- [[icon:Maximize]]“[[ui:toolbar.fullscreen]]”（[[shortcut:fullscreen]]）会隐藏窗口边框。按 [[shortcut:exitFullscreen]] 退出。
- [[shortcut:presentation]] 开始演示：一页占满整个屏幕，不显示任何栏。空格键和 [[shortcut:nextPage]] 前进，Backspace 和 [[shortcut:prevPage]] 后退，[[shortcut:exitFullscreen]] 结束演示。

## 阅读模式

“[[ui:toolbar.viewMode]]”菜单还可以更改页面的颜色，使阅读更轻松。只有屏幕上的页面会改变：搜索突出显示、表单域、打印和保存的文件都保持不变。

- “[[ui:toolbar.readingNormal]]”：页面保持原样。
- “[[ui:toolbar.readingNight]]”：深色页面配浅色文字，适合在暗处阅读。
- “[[ui:toolbar.readingSepia]]”：温暖的、类似纸张的颜色。
- “[[ui:toolbar.readingContrast]]”：只使用两种强烈的颜色。可在[[settings:view|“视图”设置]]的“[[ui:settings.view.contrastColors]]”下选择这两种颜色。

## 两个文档并排显示

[[icon:Columns2]]“[[ui:split.menu]]”会在当前文档旁边显示另一个已打开的文档。从菜单中选择该文档，或选择“[[ui:split.openOther]]”为其打开一个文件。

- 每一侧都可以单独滚动和缩放。单击某一侧可使其文档成为当前文档：工具栏、侧边栏、搜索和工具都将作用于该文档。
- “[[ui:split.swap]]”交换左右两侧；“[[ui:split.close]]”恢复为只显示一个文档。
- 窗口较窄时，这些命令位于 [[icon:Ellipsis]]“[[ui:toolbar.more]]”菜单中。

# 搜索 {#search}

1. 按 [[shortcut:find]] 或单击 [[icon:Search]]“[[ui:toolbar.search]]”。
2. 输入要查找的内容。输入时即开始搜索，所有匹配项都会在页面上突出显示。
3. 按 Enter 或 [[icon:ChevronDown]]“[[ui:search.next]]”转到下一个匹配项，按 Shift+Enter 或 [[icon:ChevronUp]]“[[ui:search.prev]]”转到上一个匹配项。计数器会显示你当前所在的匹配项。

- “[[ui:search.caseSensitive]]”只查找大小写完全相同的匹配项。
- [[shortcut:exitFullscreen]] 或 [[icon:X]]“[[ui:search.close]]”可关闭搜索。

> 扫描的文档由页面图片组成：无法搜索或复制其中的文本。

# 选择和复制文本 {#select-copy}

- 用鼠标拖过文本将其选中，然后按 Ctrl+C 复制。
- [[shortcut:selectAll]] 选择文档的全部文本；然后按 Ctrl+C 会复制每一页的文本，包括你尚未查看的页面。
- 如果正在使用其他工具，请先在工具面板中选择 [[icon:MousePointer2]]“[[ui:tools.select]]”，再拖动选择文本。

> 如果文档所有者不允许复制，则无法从该文档中复制内容；程序会给出提示。

若要将全部文本保存到文件中，请参阅[[page:convert|转换]]。

# 注释和标记 {#notes}

单击 [[icon:PenTool]]“[[ui:toolbar.tools]]”打开工具面板。选择一个工具；[[icon:MousePointer2]]“[[ui:tools.select]]”可返回到选择状态。选中某个工具后，面板旁边的小框会提供其颜色、宽度或字号选项。

## 标记文本

1. 选择 [[icon:Highlighter]]“[[ui:tools.highlight]]”、[[icon:Underline]]“[[ui:tools.underline]]”或 [[icon:Strikethrough]]“[[ui:tools.strikeout]]”。
2. 拖过要标记的文本。

## 批注和文本

- [[icon:StickyNote]]“[[ui:tools.note]]”：在页面上单击以添加附注，然后输入批注内容。
- [[icon:Type]]“[[ui:tools.freetext]]”：在页面上单击并输入直接显示在页面上的文本。

> 文本框中没有空格的中文、日文或韩文文本会保持在一行中，并在文本框边缘被截断，保存的文件和打印结果中也是如此：请在需要换行的地方按 Enter。文本框和表单域中的中文文本使用 Windows 的 Microsoft YaHei（微软雅黑）字体保存；如果 Windows 中没有该字体（部分版本没有），字体不会嵌入文件，其他程序只有在装有中文字体时才能显示这些文字。文本框和表单域中的日文和韩文文本保存时不嵌入字体，因此在没有合适字体的电脑或手机上，这些文字可能显示得不一样，或者无法显示。

## 绘图

- [[icon:Pen]]“[[ui:tools.pen]]”可自由绘制；[[icon:Eraser]]“[[ui:tools.eraser]]”可擦除笔绘制的内容。
- [[icon:Square]]“[[ui:tools.rect]]”、[[icon:Circle]]“[[ui:tools.ellipse]]”、[[icon:Minus]]“[[ui:tools.line]]”和 [[icon:MoveUpRight]]“[[ui:tools.arrow]]”用于绘制形状。按住 Shift 可使形状保持为正方形或圆形，或使直线以 45° 为步长变化。

## 更改注释

使用 [[icon:MousePointer2]]“[[ui:tools.select]]”单击注释将其选中。拖动可移动它；箭头键可将其微移。注释上方的栏可更改其颜色，[[icon:MessageSquare]]“[[ui:annot.comment]]”显示其批注，[[icon:Trash2]]“[[ui:annot.delete]]”（[[shortcut:deleteSelection]]）将其删除。

- [[icon:Undo2]]“[[ui:tools.undo]]”（[[shortcut:undo]]）和 [[icon:Redo2]]“[[ui:tools.redo]]”（[[shortcut:redo]]）可撤消或重做更改。
- 按 [[shortcut:save]] 保存。注释以标准注释的形式保存在 PDF 中，因此其他 PDF 程序也能显示它们。
- 写入注释中的名称可在[[settings:notes|“注释和签名”设置]]中设置。

# 签名 {#signature}

1. 打开 [[icon:PenTool]]“[[ui:toolbar.tools]]”，然后选择 [[icon:Signature]]“[[ui:tools.signature]]”。
2. 选择已保存的签名，或创建新签名：用鼠标或笔“[[ui:signature.draw]]”签名，或选择“[[ui:signature.fromImage]]”获取签名（照片或扫描件；“[[ui:signature.removeWhite]]”只保留墨迹）。
3. 选择“[[ui:signature.saveAndUse]]”。
4. 在页面上要放置签名的位置单击。拖动签名或其四角可移动签名或更改其大小。
5. 按 [[shortcut:save]] 保存文档。

- [[icon:ImagePlus]]“[[ui:tools.image]]”可用同样的方式放置图片（PNG 或 JPEG）。
- 已保存的签名只保留在这台电脑上。可在签名对话框或[[settings:notes|“注释和签名”设置]]中删除它们。

> 此签名是你手写签名的图片，而不是数字（证书）签名。

# 填写表单 {#forms}

- 单击表单中的某个字段并输入内容。复选框和选项按钮通过单击选择；列表单击即可打开。
- Tab 转到下一个字段，Shift+Tab 转到上一个字段，在后续页面上也是如此。
- 按 [[shortcut:save]] 保存填好的表单，或按 [[shortcut:saveAs]] 保存副本。
- 若要在已印好的纸质表单上只打印你填写的内容，请在打印对话框的“[[ui:printing.parts]]”下选择“[[ui:printing.partsOf.forms]]”。

> 此程序不运行 PDF 文件中的脚本，因此表单自动计算的字段会保留文件中已有的值。请参阅[[page:faq|常见问题]]。

# 书签和目录 {#bookmarks}

## 你的书签

- 按 [[shortcut:addBookmark]] 为当前页面添加书签。
- 你的书签列在侧边栏的“[[ui:sidebar.bookmarks]]”下。单击某个书签可转到其页面。
- 双击书签或按 F2 可重命名书签；[[icon:X]] 可将其删除。

> 书签由程序保存在这台电脑上，而不是保存在 PDF 文件中。

## 文档目录

如果文档包含目录，侧边栏会在“[[ui:sidebar.outline]]”下显示该目录。单击某个条目即可转到该位置。

# 导出注释 {#export-notes}

1. 打开 [[icon:PenTool]]“[[ui:toolbar.tools]]”。
2. 单击 [[icon:FileDown]]“[[ui:tools.exportNotes]]”。
3. 选择“[[ui:export.asText]]”或“[[ui:export.asPdf]]”，然后选择保存位置。

列表包含每条注释和批注，以及其所在页面、类型、作者和日期。

# 整理页面 {#pages}

打开侧边栏（[[shortcut:toggleSidebar]]），然后选择“[[ui:sidebar.pages]]”。缩略图会显示每一页。

- 单击页面将其选中；按住 Ctrl 单击和按住 Shift 单击可选择更多页面。向上键和向下键可在列表中移动。
- 拖动所选页面可移动它们，也可以按 Ctrl+向上键和 Ctrl+向下键。
- 缩略图上方的按钮作用于所选页面：[[icon:RotateCcw]]“[[ui:pages.rotateLeft]]”、[[icon:RotateCw]]“[[ui:pages.rotateRight]]”、[[icon:Trash2]]“[[ui:pages.delete]]”、[[icon:FilePlus]]“[[ui:pages.insertBlank]]”、[[icon:FileInput]]“[[ui:pages.insertFile]]”和 [[icon:FileOutput]]“[[ui:pages.extract.label]]”。
- 右键单击缩略图可使用相同的命令。Delete 删除所选页面；Ctrl+A 选择所有页面。
- 工具面板的“[[ui:pages.section]]”下也有相同的页面工具。

[[shortcut:undo]] 可撤消更改。按 [[shortcut:save]] 保存以保留新的顺序。

> “[[ui:pages.extract.label]]”会将所选页面保存为新文件，原文档保持不变。

# 合并和拆分 {#merge-split}

## 合并文件

1. 打开 [[icon:PenTool]]“[[ui:toolbar.tools]]”，然后单击 [[icon:Combine]]“[[ui:pages.merge.label]]”。
2. “[[ui:pages.merge.add]]”将 PDF 文件添加到列表中；“[[ui:pages.merge.up]]”、“[[ui:pages.merge.down]]”和“[[ui:pages.merge.remove]]”用于调整列表。
3. 选择“[[ui:pages.merge.run]]”以及新文件的保存位置。

没有打开任何文档时，开始屏幕上也有 [[icon:Combine]]“[[ui:pages.merge.label]]”。此时列表最初为空；新文件保存后，消息会提供打开它的选项。

## 拆分文档

1. 单击工具面板中的 [[icon:Split]]“[[ui:pages.split.label]]”。
2. 选择“[[ui:pages.split.byRanges]]”、“[[ui:pages.split.every]]”或“[[ui:pages.split.chunks]]”。
3. 选择“[[ui:pages.split.run]]”以及新文件所在的文件夹。

> 这两项操作都会创建新文件；打开的文档不会更改。

# 压缩、密码、水印 {#tools}

这些功能位于工具面板（[[icon:PenTool]]“[[ui:toolbar.tools]]”）的“[[ui:pages.section]]”下。

## 压缩

[[icon:Shrink]]“[[ui:pages.compress.label]]”会保存文档的一个较小副本。选择一个级别：低级别保持图像不变，高级别生成最小的文件。

## 密码

[[icon:KeyRound]]“[[ui:pages.protect.label]]”会保存带有密码或不带密码的副本。

- 打开文档之前会要求输入“[[ui:pages.protect.userPassword]]”。
- “[[ui:pages.protect.ownerPassword]]”保护“[[ui:pages.protect.allow]]”下的各项权限：打印、复制文本、添加注释、填写表单和更改页面。

## 水印、页码、页眉和页脚

- [[icon:Droplet]]“[[ui:pages.overlay.watermark]]”在页面上横跨写入文本。
- [[icon:Hash]]“[[ui:pages.overlay.pageNumbers]]”为页面编号。
- [[icon:PanelTop]]“[[ui:pages.overlay.headerFooter]]”在页面的顶部或底部写入文本。

选择文本、其大小和位置以及要应用的页面（留空表示所有页面），然后选择“[[ui:pages.overlay.apply]]”。这些操作会更改打开的文档：[[shortcut:undo]] 可撤消，[[shortcut:save]] 可保留。

# 转换 {#convert}

在工具面板（[[icon:PenTool]]“[[ui:toolbar.tools]]”）的“[[ui:convert.section]]”下：

- [[icon:FileImage]]“[[ui:convert.image.label]]”：将页面保存为 PNG 或 JPG 图片。
- [[icon:FileText]]“[[ui:convert.text.label]]”：将文档的文本保存为文本文件。
- [[icon:FileType]]“[[ui:convert.word.label]]”：生成可编辑的 Word (.docx) 文件。
- [[icon:Images]]“[[ui:convert.images.label]]”：用图片生成 PDF，每张图片一页。
- [[icon:FileInput]]“[[ui:convert.wordToPdf.label]]”：从 Word 文件生成 PDF。此功能需要电脑上装有 Microsoft Word 或 LibreOffice。

没有打开任何文档时，最后两项也会显示在开始屏幕上。每次转换都会保存一个新文件；打开的文档不会更改。

# 打印 {#print}

1. 按 [[shortcut:print]] 或单击 [[icon:Printer]]“[[ui:toolbar.print]]”。窗口很窄时，“[[ui:toolbar.print]]”位于 [[icon:Ellipsis]]“[[ui:toolbar.more]]”菜单中。
2. 选择“[[ui:printing.printer]]”、“[[ui:printing.copies]]”和“[[ui:printing.range]]”。
3. 查看“[[ui:printing.preview]]”，然后选择“[[ui:printing.print]]”。

## 选项

- “[[ui:printing.parity]]”、“[[ui:printing.paper]]”、“[[ui:printing.orientation]]”。
- “[[ui:printing.scale]]”：“[[ui:printing.scales.fit]]”、“[[ui:printing.scales.actual]]”或百分比。
- “[[ui:printing.layout]]”和“[[ui:printing.booklet]]”，用于在一张纸上打印多页或折叠成小册子。
- “[[ui:printing.duplex]]”和“[[ui:printing.color]]”，在打印机支持时可用。
- “[[ui:printing.parts]]”：文档及其注释、仅文档或仅表单域。

“[[ui:printing.systemDialog]]”改为通过常用的 Windows 对话框打印；“[[ui:printing.preferences]]”打开打印机自身的设置。对话框的默认值可在[[settings:print|“打印”设置]]中设置。

> 使用“[[ui:printing.systemDialog]]”时，也可以选择写入文件的打印机，例如 Microsoft Print to PDF。这类打印机会自行询问文件名：切勿选择当前打开的文档，否则它会被自身的打印图像替换，其中的文字、注释和表单域将无法再选择或更改。

# 大声朗读 {#read-aloud}

此程序可以使用 Windows 的语音大声朗读文档，无需连接 Internet。

1. 转到要开始朗读的页面，或选择要朗读的文本。
2. 单击工具栏中的 [[icon:Volume2]]“[[ui:speech.readAloud]]”，或按 [[shortcut:readAloud]]。
3. 正在朗读的句子会突出显示，视图会随之逐页跟进。

- 底部的栏可以暂停和继续（[[shortcut:readAloudPause]]）、停止（[[shortcut:readAloudStop]]）以及更改速度。
- 语音根据文档的语言选择。若要选择其他语音，请打开[[settings:view|“视图”设置]]。
- 如果 Windows 中根本没有语音，程序会给出提示，其按钮会打开 Windows 中添加语音的页面。如果没有能朗读文档语言的语音，则由其他语音朗读；若要添加语音，请参阅[[page:faq|常见问题]]。

> 如果文档所有者既不允许复制也不允许辅助功能访问，则无法大声朗读该文档。

# 恢复更改 {#recovery}

在你工作时，程序会另行保留你未保存的更改。如果程序意外关闭，下次启动时会显示“[[ui:recovery.title]]”：

- “[[ui:recovery.restore]]”会重新打开文档并恢复你的更改。请保存文档以保留这些更改。
- “[[ui:recovery.discard]]”放弃这些更改；“[[ui:recovery.discardAll]]”放弃所有更改。
- “[[ui:recovery.later]]”会在下次启动时再次询问。

此功能可在[[settings:saving|“保存”设置]]的“[[ui:settings.saving.autoRecovery]]”下设置。

> 只有在文件相同且未更改的情况下，才能将更改恢复到该文件上。受密码保护的文档的更改从不记录，因此无法恢复：请经常保存。

## 不记录更改的情况

在以下情况下，更改不会被记录，崩溃后也无法恢复，因此请经常保存：

- 关闭“[[ui:settings.saving.autoRecovery]]”时；
- 受密码保护的文档；
- 文件在此处打开后被其他程序更改时；
- 在文档已有未保存更改时才开启恢复：记录从下一次保存开始；
- 某个文档的记录变得很大时（例如插入了大文件中的许多页面），或已保留 100 个文档的更改时：记录会停止，直到保存该文档。

# 设置 {#settings}

使用 [[icon:Settings]]“[[ui:settings.title]]”或 [[shortcut:settings]] 打开设置。更改会立即生效。每个选项卡都有自己的“[[ui:settings.reset]]”。

- [[settings:general|常规]]：语言、主题、重新打开上次的文档，以及默认 PDF 程序。
- [[settings:view|视图]]：默认缩放和布局、侧边栏、滚动以及阅读模式。
- [[settings:saving|保存]]：[[shortcut:save]] 是覆盖原文件还是询问保存位置，以及更改恢复。
- [[settings:notes|注释和签名]]：你的作者名称、新注释的颜色以及已保存的签名。
- [[settings:print|打印]]：打印对话框开始时使用的选项。
- [[settings:shortcuts|键盘快捷方式]]和[[settings:about|关于]]。“关于”显示版本和许可证，并提供指向程序“[[ui:about.sourceCode]]”的链接，该链接在 Web 浏览器中打开。

# 常见问题 {#faq}

## 我的注释会在 Adobe Reader 中显示吗？

会。注释、标记、绘图和签名以标准注释的形式保存在 PDF 中，Adobe Reader 和其他 PDF 程序都能显示它们。请先按 [[shortcut:save]] 保存文档。

## 为什么 Word 文件看起来略有不同？

PDF 记录的是每个字符在页面上的位置；Word 文件记录的是可以自动排列的段落。转换会重建这些段落，因此包含多栏、表格或浮动图像的页面可能无法完全保持原样。

## 如何将此程序设为默认 PDF 程序？

打开[[settings:general|“常规”设置]]，然后在“[[ui:settings.general.defaultApp]]”下选择“[[ui:settings.general.defaultAppButton]]”。随后 Windows 会打开一个页面，你可以在其中选择用哪个程序打开 PDF 文件。

## 如何卸载程序？

打开[[settings:general|“常规”设置]]，然后选择最下方的“[[ui:uninstall.button]]”。程序会先询问未保存的更改再关闭，然后打开卸载程序；在你于卸载程序中确认之前，不会删除任何内容。如果你是从 Microsoft Store 安装的，按钮为“[[ui:uninstall.openApps]]”：Windows 会打开“安装的应用”列表，请在其中找到程序，然后选择“卸载”。

你的文档绝不会被删除。只有在你要求时，卸载程序才会删除你的设置和已保存的签名。对于 Store 版本，Windows 会将它们与程序一起删除。

## 为什么我的表单不能自动计算？

某些表单使用 PDF 中的脚本对字段进行求和。出于安全考虑，此程序不运行 PDF 文件中的脚本，因此这类字段会保留文件中已有的值。请自行填写这些字段，或使用可运行表单脚本的程序。

## 如何添加其他语言的语音？

1. 打开 Windows 设置，然后依次选择“时间和语言”、“语音”。
2. 在语音下选择“添加语音”，然后选择所需的语言。
3. 安装完成后，在[[settings:view|“视图”设置]]中选择该语音。如果尚未列出，请重新启动此程序。

## 我需要连接 Internet 吗？我的文件会被发送到任何地方吗？

不需要，也不会。此程序无需连接 Internet 即可工作，并且不发送任何内容：既不发送文档，也不发送使用数据。只有你自己单击的链接（例如 LibreOffice 下载页面）才会在你的 Web 浏览器中打开。

## 如何为程序评分？

在设置中打开[[settings:about|关于]]，然后选择“[[ui:about.rate]]”。Microsoft Store 会打开程序的页面，你可以在那里打星并撰写评论。程序从不主动请求你评分。

# 键盘快捷方式 {#shortcuts}

所有带有快捷键的命令，按组列出。在[[settings:shortcuts|“键盘快捷方式”设置]]中也有相同的列表。
