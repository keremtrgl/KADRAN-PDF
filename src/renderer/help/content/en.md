# Getting started {#start}

This program opens, reads, annotates, fills in, signs and prints PDF files. It works entirely on this computer: it needs no internet connection and sends nothing anywhere.

## The window

- The toolbar at the top holds the most used commands. Point at a button to see its name and its keyboard shortcut.
- Each open document has a tab above the toolbar. Click a tab to bring its document forward; [[shortcut:nextTab]] and [[shortcut:prevTab]] go through the tabs.
- [[icon:PanelLeft]] [[ui:toolbar.toggleSidebar]] ([[shortcut:toggleSidebar]]) shows the sidebar with the pages, the document's contents and your bookmarks.
- [[icon:PenTool]] [[ui:toolbar.tools]] opens the tools panel on the right: notes, drawing, signatures, page tools and conversions.
- [[icon:Settings]] [[ui:settings.title]] ([[shortcut:settings]]) changes how the program looks and works.
- [[icon:CircleHelp]] [[ui:help.title]] opens this help, [[ui:tour.show]] (the short tour of the first start) and [[ui:report.menu]], which prepares a report of a problem for you to copy or save; the program sends nothing.

## First steps

1. Open a PDF with [[icon:FolderOpen]] [[ui:toolbar.open]] or [[shortcut:open]]. See [[page:open|Opening documents]].
2. Move through the pages with the scroll wheel, or type a page number in the box in the toolbar ([[shortcut:goToPage]] takes you there); in the single-page view [[shortcut:nextPage]] and [[shortcut:prevPage]] turn the pages.
3. Add notes or a signature from [[icon:PenTool]] [[ui:toolbar.tools]]. See [[page:notes|Notes and markup]].
4. Save your changes with [[icon:Save]] [[ui:settings.shortcuts.commands.save]] or [[shortcut:save]]. If you opened the file from the list of recent files or dropped it on the window, the program asks where to save it the first time.

> Press [[shortcut:help]] at any time to open this help. Its search box finds every page that mentions a word.

## Saving

- [[icon:Save]] [[ui:settings.shortcuts.commands.save]] ([[shortcut:save]]) in the toolbar saves the document. It is greyed out while there is nothing to save.
- [[icon:SavePen]] [[ui:settings.shortcuts.commands.saveAs]] ([[shortcut:saveAs]]) saves the document under another name or in another folder.
- In a narrow window [[ui:settings.shortcuts.commands.saveAs]] is in the [[icon:Ellipsis]] [[ui:toolbar.more]] menu; in a very narrow one, [[ui:toolbar.print]] is there too.
- [[settings:saving|The Saving settings]] decide whether [[shortcut:save]] saves over the file or asks where each time. When it asks each time, [[ui:settings.shortcuts.commands.save]] is never greyed out.

# Opening documents {#open}

## Opening a file

- Click [[icon:FolderOpen]] [[ui:toolbar.open]] in the toolbar, or press [[shortcut:open]], and pick one or more PDF files.
- Or drag PDF files from File Explorer onto the window.
- With no document open, the start screen shows [[ui:welcome.open]] and the files you opened lately under [[ui:welcome.recent]]. Click one to open it again; [[icon:X]] [[ui:welcome.remove]] takes it off the list.
- To open PDF files from File Explorer with a double click, make this program the default PDF program: see [[page:faq|Questions and answers]].

## Tabs

Each document opens in a tab of its own. Close a tab with its [[icon:X]] or with [[shortcut:closeTab]]. If the document has changes that are not saved, the program asks whether to save them first.

Right-click a tab, or press Shift+F10 on it, for two more commands: [[ui:convert.showInFolder]] shows its file in File Explorer, and [[ui:tabs.copyPath]] puts the file's full path on the clipboard. For a file on a network share, only [[ui:tabs.copyPath]] is offered.

## Password-protected documents

A document that needs a password to open asks for it before it is shown. Type it and choose [[ui:password.ok]]. The password is kept only while the tab is open.

> Some documents limit what may be done with them: printing, copying text, adding notes, filling in forms or changing pages. The program follows these limits and says so when something is not allowed.

## Damaged files

If a file is damaged, the program tries to repair it to open it, and says so. Save the repaired document under a new name with [[shortcut:saveAs]] to keep it.

# Viewing pages {#view}

## Zoom

- [[icon:ZoomIn]] [[ui:toolbar.zoomIn]] ([[shortcut:zoomIn]]) and [[icon:ZoomOut]] [[ui:toolbar.zoomOut]] ([[shortcut:zoomOut]]) make the pages larger or smaller. Ctrl and the scroll wheel zoom too.
- The zoom menu between them offers [[ui:toolbar.fitPage]] ([[shortcut:fitPage]]), [[ui:toolbar.fitWidth]] ([[shortcut:fitWidth]]) and sizes from 50% to 400%. [[shortcut:zoomReset]] shows the pages at their actual size.

## Page layout

The [[ui:toolbar.viewMode]] menu chooses how the pages are laid out:

- [[icon:File]] [[ui:toolbar.viewSingle]]: one page at a time; [[shortcut:nextPage]] and [[shortcut:prevPage]] turn the pages.
- [[icon:StretchVertical]] [[ui:toolbar.viewContinuous]]: the pages one below the other.
- [[icon:BookOpen]] [[ui:toolbar.viewTwoPage]]: two pages side by side, like an open book.

[[shortcut:firstPage]] and [[shortcut:lastPage]] go to the first and the last page. [[shortcut:goToPage]] puts the cursor in the page number box in the toolbar: type a number and press Enter.

## Rotating the view

[[icon:RotateCw]] [[ui:toolbar.rotate]] ([[shortcut:rotateView]]) turns the pages a quarter turn for reading. It does not change the file; to turn pages in the file, see [[page:pages|Organizing pages]].

## Full screen and presentation

- [[icon:Maximize]] [[ui:toolbar.fullscreen]] ([[shortcut:fullscreen]]) hides the window's frame. [[shortcut:exitFullscreen]] leaves it.
- [[shortcut:presentation]] starts a presentation: one page fills the screen, without bars. Space and [[shortcut:nextPage]] go forward, Backspace and [[shortcut:prevPage]] go back, [[shortcut:exitFullscreen]] ends it.

## Reading modes

The [[ui:toolbar.viewMode]] menu also changes the colours of the pages, for easier reading. Only the pages on screen change: search highlights, form fields, printing and saved files stay as they are.

- [[ui:toolbar.readingNormal]]: the pages as they are.
- [[ui:toolbar.readingNight]]: dark pages with light text, for reading in the dark.
- [[ui:toolbar.readingSepia]]: warm, paper-like colours.
- [[ui:toolbar.readingContrast]]: two strong colours only. Choose them in [[settings:view|the View settings]] under [[ui:settings.view.contrastColors]].

## Two documents side by side

[[icon:Columns2]] [[ui:split.menu]] shows another open document beside the active one. Pick it from the menu, or choose [[ui:split.openOther]] to open a file for it.

- Each side scrolls and zooms on its own. Click a side to make its document the active one: the toolbar, the sidebar, search and the tools work on it.
- [[ui:split.swap]] swaps the two sides; [[ui:split.close]] shows one document again.
- In a narrow window these commands are in the [[icon:Ellipsis]] [[ui:toolbar.more]] menu.

# Searching {#search}

1. Press [[shortcut:find]] or click [[icon:Search]] [[ui:toolbar.search]].
2. Type what you are looking for. The search starts as you type, and every match is highlighted on the pages.
3. Enter or [[icon:ChevronDown]] [[ui:search.next]] goes to the next match, Shift+Enter or [[icon:ChevronUp]] [[ui:search.prev]] to the previous one. The counter shows which match you are on.

- [[ui:search.caseSensitive]] finds only the matches with the same capital and small letters.
- [[shortcut:exitFullscreen]] or [[icon:X]] [[ui:search.close]] closes the search.

> A scanned document is made of pictures of pages: its text cannot be searched or copied.

# Selecting and copying text {#select-copy}

- Drag over the text with the mouse to select it, then press Ctrl+C to copy it.
- [[shortcut:selectAll]] selects all of the document's text; Ctrl+C then copies the text of every page, also of pages you have not looked at yet.
- Before you drag over text, choose [[icon:MousePointer2]] [[ui:tools.select]] in the tools panel if another tool is in use.

> A document whose owner does not allow copying cannot be copied from; the program says so.

To save all of the text in a file, see [[page:convert|Converting]].

# Notes and markup {#notes}

Click [[icon:PenTool]] [[ui:toolbar.tools]] to open the tools panel. Choose a tool; [[icon:MousePointer2]] [[ui:tools.select]] goes back to selecting. While a tool is chosen, a small box beside the panel offers its colour, width or font size.

## Marking text

1. Choose [[icon:Highlighter]] [[ui:tools.highlight]], [[icon:Underline]] [[ui:tools.underline]] or [[icon:Strikethrough]] [[ui:tools.strikeout]].
2. Drag over the text to mark.

## Comments and text

- [[icon:StickyNote]] [[ui:tools.note]]: click on the page to add a sticky note, then type its comment.
- [[icon:Type]] [[ui:tools.freetext]]: click on the page and type text that shows on the page itself.

> Chinese, Japanese or Korean text without spaces stays on one line in a text box and is cut off at the box's edge, also when saved and printed: press Enter where a new line should start. Chinese text in text boxes and form fields is saved with the Microsoft YaHei font of Windows; where Windows lacks it (some editions do), the font is not put in the file, and other programs show the text only if they have a Chinese font. Japanese and Korean text in text boxes and form fields is saved without its font: on a computer or phone that has no suitable font, it may look different or be missing.

## Drawing

- [[icon:Pen]] [[ui:tools.pen]] draws freely; [[icon:Eraser]] [[ui:tools.eraser]] removes what the pen drew.
- [[icon:Square]] [[ui:tools.rect]], [[icon:Circle]] [[ui:tools.ellipse]], [[icon:Minus]] [[ui:tools.line]] and [[icon:MoveUpRight]] [[ui:tools.arrow]] draw shapes. Hold Shift to keep a shape square or round, or a line at steps of 45°.

## Changing a note

With [[icon:MousePointer2]] [[ui:tools.select]], click a note to select it. Drag it to move it; the arrow keys move it a little. A bar over it changes its colour, [[icon:MessageSquare]] [[ui:annot.comment]] shows its comment, and [[icon:Trash2]] [[ui:annot.delete]] ([[shortcut:deleteSelection]]) removes it.

- [[icon:Undo2]] [[ui:tools.undo]] ([[shortcut:undo]]) and [[icon:Redo2]] [[ui:tools.redo]] ([[shortcut:redo]]) take a change back or do it again.
- Save with [[shortcut:save]]. Notes are saved in the PDF as standard annotations, so other PDF programs show them too.
- The name written into your notes is set in [[settings:notes|the Notes and signatures settings]].

# Signing {#signature}

1. Open [[icon:PenTool]] [[ui:toolbar.tools]] and choose [[icon:Signature]] [[ui:tools.signature]].
2. Pick a saved signature, or make a new one: [[ui:signature.draw]] it with the mouse or a pen, or take it [[ui:signature.fromImage]] (a photo or scan; [[ui:signature.removeWhite]] keeps only the ink).
3. Choose [[ui:signature.saveAndUse]].
4. Click on the page where the signature goes. Drag it or its corners to move it or change its size.
5. Save the document with [[shortcut:save]].

- [[icon:ImagePlus]] [[ui:tools.image]] places a picture (PNG or JPEG) the same way.
- Saved signatures stay on this computer only. Delete them in the signature dialog or in [[settings:notes|the Notes and signatures settings]].

> This signature is a picture of your handwritten signature. It is not a digital (certificate) signature.

# Filling in forms {#forms}

- Click a field of the form and type. Check boxes and option buttons are clicked; lists open with a click.
- Tab goes to the next field, Shift+Tab to the previous one, also on the following pages.
- Save the filled-in form with [[shortcut:save]], or a copy with [[shortcut:saveAs]].
- To print only what you filled in, on a printed form, choose [[ui:printing.partsOf.forms]] under [[ui:printing.parts]] in the print dialog.

> The program runs no scripts inside PDF files, so fields that a form calculates by itself keep the value the file has. See [[page:faq|Questions and answers]].

# Bookmarks and contents {#bookmarks}

## Your bookmarks

- Press [[shortcut:addBookmark]] to bookmark the page you are on.
- Your bookmarks are listed in the sidebar under [[ui:sidebar.bookmarks]]. Click one to go to its page.
- Double-click a bookmark or press F2 to rename it; [[icon:X]] removes it.

> Bookmarks are kept by the program on this computer, not in the PDF file.

## The document's contents

When the document has a table of contents, the sidebar shows it under [[ui:sidebar.outline]]. Click an entry to go to it.

# Exporting notes {#export-notes}

1. Open [[icon:PenTool]] [[ui:toolbar.tools]].
2. Click [[icon:FileDown]] [[ui:tools.exportNotes]].
3. Choose [[ui:export.asText]] or [[ui:export.asPdf]], then where to save it.

The list holds every note and comment with its page, its kind, its author and its date.

# Organizing pages {#pages}

Open the sidebar ([[shortcut:toggleSidebar]]) and choose [[ui:sidebar.pages]]. The thumbnails show every page.

- Click a page to select it; Ctrl+click and Shift+click select more. Up and Down move through the list.
- Drag selected pages to move them, or press Ctrl+Up and Ctrl+Down.
- The buttons above the thumbnails act on the selected pages: [[icon:RotateCcw]] [[ui:pages.rotateLeft]], [[icon:RotateCw]] [[ui:pages.rotateRight]], [[icon:Trash2]] [[ui:pages.delete]], [[icon:FilePlus]] [[ui:pages.insertBlank]], [[icon:FileInput]] [[ui:pages.insertFile]] and [[icon:FileOutput]] [[ui:pages.extract.label]].
- Right-click a thumbnail for the same commands. Delete removes the selected pages; Ctrl+A selects every page.
- The tools panel has the same page tools under [[ui:pages.section]].

[[shortcut:undo]] takes a change back. Save with [[shortcut:save]] to keep the new order.

> [[ui:pages.extract.label]] saves the chosen pages as a new file and leaves the document as it is.

# Merging and splitting {#merge-split}

## Merging files

1. Open [[icon:PenTool]] [[ui:toolbar.tools]] and click [[icon:Combine]] [[ui:pages.merge.label]].
2. [[ui:pages.merge.add]] adds PDF files to the list; [[ui:pages.merge.up]], [[ui:pages.merge.down]] and [[ui:pages.merge.remove]] arrange it.
3. Choose [[ui:pages.merge.run]] and where to save the new file.

With no document open, [[icon:Combine]] [[ui:pages.merge.label]] is also on the start screen. The list then starts empty, and once the new file is saved, the message offers to open it.

## Splitting a document

1. Click [[icon:Split]] [[ui:pages.split.label]] in the tools panel.
2. Choose [[ui:pages.split.byRanges]], [[ui:pages.split.every]] or [[ui:pages.split.chunks]].
3. Choose [[ui:pages.split.run]] and the folder for the new files.

> Both make new files; the open document does not change.

# Compress, password, watermark {#tools}

These are in the tools panel ([[icon:PenTool]] [[ui:toolbar.tools]]), under [[ui:pages.section]].

## Compressing

[[icon:Shrink]] [[ui:pages.compress.label]] saves a smaller copy of the document. Choose a level: low keeps images as they are, high makes the smallest file.

## Password

[[icon:KeyRound]] [[ui:pages.protect.label]] saves a copy with a password, or without one.

- [[ui:pages.protect.userPassword]] is asked for before the document opens.
- [[ui:pages.protect.ownerPassword]] guards what is allowed under [[ui:pages.protect.allow]]: printing, copying text, adding notes, filling in forms and changing pages.

## Watermark, page numbers, header and footer

- [[icon:Droplet]] [[ui:pages.overlay.watermark]] writes a text across the pages.
- [[icon:Hash]] [[ui:pages.overlay.pageNumbers]] numbers the pages.
- [[icon:PanelTop]] [[ui:pages.overlay.headerFooter]] writes a text at the top or the bottom of the pages.

Choose the text, its size and its place, and which pages (empty means all), then [[ui:pages.overlay.apply]]. These change the open document: [[shortcut:undo]] takes them back, [[shortcut:save]] keeps them.

# Converting {#convert}

In the tools panel ([[icon:PenTool]] [[ui:toolbar.tools]]), under [[ui:convert.section]]:

- [[icon:FileImage]] [[ui:convert.image.label]]: pages as PNG or JPG pictures.
- [[icon:FileText]] [[ui:convert.text.label]]: the document's text as a text file.
- [[icon:FileType]] [[ui:convert.word.label]]: a Word (.docx) file to edit.
- [[icon:Images]] [[ui:convert.images.label]]: a PDF made of pictures, one per page.
- [[icon:FileInput]] [[ui:convert.wordToPdf.label]]: a PDF from a Word file. This needs Microsoft Word or LibreOffice on the computer.

The last two are also on the start screen, when no document is open. Every conversion saves a new file; the open document does not change.

# Printing {#print}

1. Press [[shortcut:print]] or click [[icon:Printer]] [[ui:toolbar.print]]. In a very narrow window, [[ui:toolbar.print]] is in the [[icon:Ellipsis]] [[ui:toolbar.more]] menu.
2. Choose the [[ui:printing.printer]], the [[ui:printing.copies]] and the [[ui:printing.range]].
3. Check the [[ui:printing.preview]], then choose [[ui:printing.print]].

## Choices

- [[ui:printing.parity]], [[ui:printing.paper]], [[ui:printing.orientation]].
- [[ui:printing.scale]]: [[ui:printing.scales.fit]], [[ui:printing.scales.actual]] or a percentage.
- [[ui:printing.layout]] and [[ui:printing.booklet]], to print more pages on one sheet or fold a booklet.
- [[ui:printing.duplex]] and [[ui:printing.color]], when the printer can.
- [[ui:printing.parts]]: the document with its notes, the document only, or the form fields only.

[[ui:printing.systemDialog]] prints through the usual Windows dialog instead; [[ui:printing.preferences]] opens the printer's own settings. The defaults of the dialog are set in [[settings:print|the Printing settings]].

> With [[ui:printing.systemDialog]] you can also choose a printer that writes a file, such as Microsoft Print to PDF. Such a printer asks for the file's name itself: never choose the open document, or it is replaced by a printed image of it, whose text, notes and form fields can no longer be selected or changed.

# Reading aloud {#read-aloud}

The program can read the document aloud with the voices of Windows, without the internet.

1. Go to the page to start from, or select the text to read.
2. Click [[icon:Volume2]] [[ui:speech.readAloud]] in the toolbar, or press [[shortcut:readAloud]].
3. The sentence being read is highlighted, and the view follows it from page to page.

- The bar at the bottom pauses and resumes ([[shortcut:readAloudPause]]), stops ([[shortcut:readAloudStop]]) and changes the speed.
- The voice is chosen by the document's language. To choose another one, open [[settings:view|the View settings]].
- If Windows has no voice at all, the program says so, and its button opens the page of Windows where voices are added. If no voice speaks the document's language, another voice reads it; to add one, see [[page:faq|Questions and answers]].

> A document whose owner allows neither copying nor accessibility cannot be read aloud.

# Recovering changes {#recovery}

While you work, the program keeps your unsaved changes aside. If it closes unexpectedly, the next time it starts it shows [[ui:recovery.title]]:

- [[ui:recovery.restore]] opens the document again with your changes. Save it to keep them.
- [[ui:recovery.discard]] drops the changes; [[ui:recovery.discardAll]] drops all of them.
- [[ui:recovery.later]] asks again at the next start.

This is set in [[settings:saving|the Saving settings]] under [[ui:settings.saving.autoRecovery]].

> Changes can be restored only onto the same, unchanged file. Documents protected with a password are never recorded, so their changes cannot be recovered: save them often.

## When nothing is recorded

In these cases the changes are not recorded and cannot be restored after a crash, so save often:

- while [[ui:settings.saving.autoRecovery]] is off;
- for documents protected with a password;
- when another program changed the file after it was opened here;
- when recovery was turned on while the document already had unsaved changes: recording starts at its next save;
- when the record of one document grows very large (many pages inserted from large files, for example), or the changes of 100 documents are already kept: recording stops until the document is saved.

# Settings {#settings}

Open the settings with [[icon:Settings]] [[ui:settings.title]] or [[shortcut:settings]]. A change applies at once. Each tab has its own [[ui:settings.reset]].

- [[settings:general|General]]: language, theme, reopening the last documents, and the default PDF program.
- [[settings:view|View]]: the default zoom and layout, the sidebar, scrolling, and the reading mode.
- [[settings:saving|Saving]]: whether [[shortcut:save]] saves over the file or asks where, and change recovery.
- [[settings:notes|Notes and signatures]]: your author name, the colours of new notes, and saved signatures.
- [[settings:print|Printing]]: the choices the print dialog starts with.
- [[settings:shortcuts|Keyboard shortcuts]] and [[settings:about|About]]. About shows the version and the licences, and links to the program's [[ui:about.sourceCode]], which opens in your web browser.

# Questions and answers {#faq}

## Will my notes show in Adobe Reader?

Yes. Notes, markup, drawings and signatures are saved in the PDF as standard annotations, which Adobe Reader and other PDF programs show. Save the document with [[shortcut:save]] first.

## Why does the Word file look a little different?

A PDF records where each letter stands on the page; a Word file records paragraphs that flow. The conversion rebuilds the paragraphs, so pages with several columns, tables or floating images may not be kept exactly.

## How do I make this the default PDF program?

Open [[settings:general|the General settings]] and choose [[ui:settings.general.defaultAppButton]] under [[ui:settings.general.defaultApp]]. Windows then opens the page where you choose which program opens PDF files.

## How do I uninstall the program?

Open [[settings:general|the General settings]] and choose [[ui:uninstall.button]] at the bottom. The program asks about unsaved changes and closes, then its uninstaller opens; nothing is removed until you confirm there. If you installed the program from the Microsoft Store, the button is [[ui:uninstall.openApps]]: Windows’ list of installed apps opens, where you find the program and choose Uninstall.

Your documents are never deleted. The uninstaller deletes your settings and saved signatures only if you ask for it. With the Store version, Windows deletes them together with the program.

## Why does my form not calculate?

Some forms add up fields with scripts inside the PDF. The program runs no scripts in PDF files, for safety, so such fields keep the value the file has. Fill them in yourself, or use a program that runs form scripts.

## How do I add a voice for another language?

1. Open Windows Settings, then Time & language, then Speech.
2. Under the voices, choose Add voices, then the language you want.
3. When it is installed, choose it in [[settings:view|the View settings]]. Restart the program if it is not listed yet.

## Do I need the internet, are my files sent anywhere?

No. The program works without the internet and sends nothing: no documents, no usage data. Only links you click yourself, such as the LibreOffice download page, open in your web browser.

## How can I rate the program?

Open [[settings:about|About]] in the settings and choose [[ui:about.rate]]. The Microsoft Store opens at the program's page, where you can give stars and write a review. The program never asks you for a rating by itself.

# Keyboard shortcuts {#shortcuts}

Every command that has a key, group by group. The same list is in [[settings:shortcuts|the Keyboard shortcuts settings]].
