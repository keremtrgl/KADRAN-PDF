# Primeros pasos {#start}

Este programa abre, lee, anota, rellena, firma e imprime archivos PDF. Funciona por completo en este equipo: no necesita conexión a internet y no envía nada a ninguna parte.

## La ventana

- La barra de herramientas de arriba contiene los comandos más usados. Apunta con el ratón a un botón para ver su nombre y su atajo de teclado.
- Cada documento abierto tiene una pestaña sobre la barra de herramientas. Haz clic en una pestaña para traer su documento al frente; [[shortcut:nextTab]] y [[shortcut:prevTab]] recorren las pestañas.
- [[icon:PanelLeft]] [[ui:toolbar.toggleSidebar]] ([[shortcut:toggleSidebar]]) muestra la barra lateral con las páginas, el índice del documento y tus marcadores.
- [[icon:PenTool]] [[ui:toolbar.tools]] abre a la derecha el panel de herramientas: notas, dibujo, firmas, herramientas de páginas y conversiones.
- [[icon:Settings]] [[ui:settings.title]] ([[shortcut:settings]]) cambia el aspecto y el funcionamiento del programa.
- [[icon:CircleHelp]] [[ui:help.title]] abre esta ayuda, [[ui:tour.show]] (la breve presentación del primer inicio) e [[ui:report.menu]], que prepara un informe de un problema para que lo copies o lo guardes; el programa no envía nada.

## Los primeros pasos

1. Abre un PDF con [[icon:FolderOpen]] [[ui:toolbar.open]] o con [[shortcut:open]]. Véase [[page:open|Abrir documentos]].
2. Recorre las páginas con la rueda del ratón, o escribe un número de página en el cuadro de la barra de herramientas ([[shortcut:goToPage]] te lleva a él); en la vista de una página, [[shortcut:nextPage]] y [[shortcut:prevPage]] pasan las páginas.
3. Añade notas o una firma desde [[icon:PenTool]] [[ui:toolbar.tools]]. Véase [[page:notes|Notas y marcas]].
4. Guarda tus cambios con [[icon:Save]] [[ui:settings.shortcuts.commands.save]] o [[shortcut:save]]. Si abriste el archivo desde la lista de archivos recientes o lo arrastraste a la ventana, el programa pregunta dónde guardarlo la primera vez.

> Pulsa [[shortcut:help]] en cualquier momento para abrir esta ayuda. Su cuadro de búsqueda encuentra todas las páginas en las que aparece una palabra.

## Guardar

- [[icon:Save]] [[ui:settings.shortcuts.commands.save]] ([[shortcut:save]]), en la barra de herramientas, guarda el documento. Está atenuado mientras no hay nada que guardar.
- [[icon:SavePen]] [[ui:settings.shortcuts.commands.saveAs]] ([[shortcut:saveAs]]) guarda el documento con otro nombre o en otra carpeta.
- En una ventana estrecha, [[ui:settings.shortcuts.commands.saveAs]] está en el menú [[icon:Ellipsis]] [[ui:toolbar.more]]; en una muy estrecha, también [[ui:toolbar.print]].
- [[settings:saving|La configuración de guardado]] decide si [[shortcut:save]] guarda sobre el archivo o pregunta cada vez dónde guardar. Si pregunta cada vez, [[ui:settings.shortcuts.commands.save]] nunca está atenuado.

# Abrir documentos {#open}

## Abrir un archivo

- Haz clic en [[icon:FolderOpen]] [[ui:toolbar.open]] en la barra de herramientas, o pulsa [[shortcut:open]], y elige uno o varios archivos PDF.
- O arrastra archivos PDF desde el Explorador de archivos hasta la ventana.
- Cuando no hay ningún documento abierto, la pantalla de inicio muestra [[ui:welcome.open]] y, en [[ui:welcome.recent]], los archivos abiertos hace poco. Haz clic en uno para abrirlo de nuevo; [[icon:X]] [[ui:welcome.remove]] lo quita de la lista.
- Para abrir archivos PDF desde el Explorador de archivos con doble clic, convierte este programa en el programa PDF predeterminado: véase [[page:faq|Preguntas y respuestas]].

## Pestañas

Cada documento se abre en su propia pestaña. Cierra una pestaña con su [[icon:X]] o con [[shortcut:closeTab]]. Si el documento tiene cambios sin guardar, el programa pregunta primero si quieres guardarlos.

Haz clic con el botón derecho en una pestaña, o pulsa Mayús+F10 en ella, para dos comandos más: [[ui:convert.showInFolder]] muestra su archivo en el Explorador de archivos y [[ui:tabs.copyPath]] copia la ruta completa del archivo al portapapeles. Para un archivo en una carpeta compartida de red solo se ofrece [[ui:tabs.copyPath]].

## Documentos protegidos con contraseña

Un documento que necesita una contraseña para abrirse la pide antes de mostrarse. Escríbela y elige [[ui:password.ok]]. La contraseña se conserva solo mientras la pestaña siga abierta.

> Algunos documentos limitan lo que se puede hacer con ellos: imprimir, copiar el texto, añadir notas, rellenar formularios o cambiar las páginas. El programa respeta estos límites y lo indica cuando algo no está permitido.

## Archivos dañados

Si un archivo está dañado, el programa intenta repararlo para abrirlo y lo indica. Guarda el documento reparado con otro nombre mediante [[shortcut:saveAs]] para conservarlo.

# Ver las páginas {#view}

## Zoom

- [[icon:ZoomIn]] [[ui:toolbar.zoomIn]] ([[shortcut:zoomIn]]) y [[icon:ZoomOut]] [[ui:toolbar.zoomOut]] ([[shortcut:zoomOut]]) agrandan o reducen las páginas. Ctrl y la rueda del ratón también hacen zoom.
- El menú de zoom situado entre ambos ofrece [[ui:toolbar.fitPage]] ([[shortcut:fitPage]]), [[ui:toolbar.fitWidth]] ([[shortcut:fitWidth]]) y tamaños del 50 % al 400 %. [[shortcut:zoomReset]] muestra las páginas a su tamaño real.

## Disposición de las páginas

El menú [[ui:toolbar.viewMode]] elige cómo se disponen las páginas:

- [[icon:File]] [[ui:toolbar.viewSingle]]: una página cada vez; [[shortcut:nextPage]] y [[shortcut:prevPage]] pasan las páginas.
- [[icon:StretchVertical]] [[ui:toolbar.viewContinuous]]: las páginas una debajo de otra.
- [[icon:BookOpen]] [[ui:toolbar.viewTwoPage]]: dos páginas una junto a otra, como en un libro abierto.

[[shortcut:firstPage]] y [[shortcut:lastPage]] van a la primera y a la última página. [[shortcut:goToPage]] pone el cursor en el cuadro del número de página de la barra de herramientas: escribe un número y pulsa Intro.

## Girar la vista

[[icon:RotateCw]] [[ui:toolbar.rotate]] ([[shortcut:rotateView]]) gira las páginas un cuarto de vuelta para leerlas. No cambia el archivo; para girar páginas en el archivo, véase [[page:pages|Organizar las páginas]].

## Pantalla completa y presentación

- [[icon:Maximize]] [[ui:toolbar.fullscreen]] ([[shortcut:fullscreen]]) oculta el marco de la ventana. [[shortcut:exitFullscreen]] sale de ella.
- [[shortcut:presentation]] inicia una presentación: una página llena la pantalla, sin barras. Espacio y [[shortcut:nextPage]] avanzan, Retroceso (Backspace) y [[shortcut:prevPage]] retroceden, [[shortcut:exitFullscreen]] la termina.

## Modos de lectura

El menú [[ui:toolbar.viewMode]] también cambia los colores de las páginas, para leerlas con más facilidad. Solo cambian las páginas que se ven en pantalla: los resaltados de la búsqueda, los campos de formulario, la impresión y los archivos guardados quedan como están.

- [[ui:toolbar.readingNormal]]: las páginas tal como son.
- [[ui:toolbar.readingNight]]: páginas oscuras con texto claro, para leer a oscuras.
- [[ui:toolbar.readingSepia]]: colores cálidos, parecidos al papel.
- [[ui:toolbar.readingContrast]]: solo dos colores intensos. Elígelos en [[settings:view|la configuración de vista]], en [[ui:settings.view.contrastColors]].

## Dos documentos lado a lado

[[icon:Columns2]] [[ui:split.menu]] muestra otro documento abierto junto al activo. Elígelo en el menú, o elige [[ui:split.openOther]] para abrir un archivo con ese fin.

- Cada lado se desplaza y hace zoom por su cuenta. Haz clic en un lado para que su documento sea el activo: la barra de herramientas, la barra lateral, la búsqueda y las herramientas actúan sobre él.
- [[ui:split.swap]] intercambia los dos lados; [[ui:split.close]] vuelve a mostrar un solo documento.
- En una ventana estrecha, estos comandos están en el menú [[icon:Ellipsis]] [[ui:toolbar.more]].

# Buscar {#search}

1. Pulsa [[shortcut:find]] o haz clic en [[icon:Search]] [[ui:toolbar.search]].
2. Escribe lo que buscas. La búsqueda empieza mientras escribes, y cada coincidencia se resalta en las páginas.
3. Intro o [[icon:ChevronDown]] [[ui:search.next]] va a la coincidencia siguiente, Mayús+Intro o [[icon:ChevronUp]] [[ui:search.prev]] a la anterior. El contador indica en qué coincidencia estás.

- [[ui:search.caseSensitive]] encuentra solo las coincidencias con las mismas mayúsculas y minúsculas.
- [[shortcut:exitFullscreen]] o [[icon:X]] [[ui:search.close]] cierra la búsqueda.

> Un documento escaneado está hecho de imágenes de páginas: su texto no se puede buscar ni copiar.

# Seleccionar y copiar texto {#select-copy}

- Arrastra el ratón sobre el texto para seleccionarlo y pulsa después Ctrl+C para copiarlo.
- [[shortcut:selectAll]] selecciona todo el texto del documento; Ctrl+C copia entonces el texto de cada página, también de las páginas que aún no has mirado.
- Antes de arrastrar sobre el texto, elige [[icon:MousePointer2]] [[ui:tools.select]] en el panel de herramientas si hay otra herramienta en uso.

> No se puede copiar nada de un documento cuyo propietario no permite copiar; el programa lo indica.

Para guardar todo el texto en un archivo, véase [[page:convert|Convertir]].

# Notas y marcas {#notes}

Haz clic en [[icon:PenTool]] [[ui:toolbar.tools]] para abrir el panel de herramientas. Elige una herramienta; [[icon:MousePointer2]] [[ui:tools.select]] vuelve a la selección. Mientras hay una herramienta elegida, un pequeño cuadro junto al panel ofrece su color, su grosor o el tamaño de fuente.

## Marcar texto

1. Elige [[icon:Highlighter]] [[ui:tools.highlight]], [[icon:Underline]] [[ui:tools.underline]] o [[icon:Strikethrough]] [[ui:tools.strikeout]].
2. Arrastra sobre el texto que quieres marcar.

## Comentarios y texto

- [[icon:StickyNote]] [[ui:tools.note]]: haz clic en la página para añadir una nota adhesiva y escribe después su comentario.
- [[icon:Type]] [[ui:tools.freetext]]: haz clic en la página y escribe un texto que se muestra en la propia página.

> El texto en chino, japonés o coreano sin espacios se queda en una sola línea dentro de un cuadro de texto y se corta en el borde del cuadro, también en el archivo guardado y al imprimir: pulsa Intro donde deba empezar una línea nueva. El texto chino de los cuadros de texto y de los campos de formulario se guarda con la fuente Microsoft YaHei de Windows; donde Windows no la tiene (algunas ediciones), la fuente no se incluye en el archivo y otros programas solo muestran el texto si tienen una fuente china. El texto japonés y coreano de los cuadros de texto y de los campos de formulario se guarda sin su fuente: en un equipo o un teléfono sin una fuente adecuada, puede verse distinto o no aparecer.

## Dibujar

- [[icon:Pen]] [[ui:tools.pen]] dibuja a mano alzada; [[icon:Eraser]] [[ui:tools.eraser]] borra lo que dibujó el lápiz.
- [[icon:Square]] [[ui:tools.rect]], [[icon:Circle]] [[ui:tools.ellipse]], [[icon:Minus]] [[ui:tools.line]] y [[icon:MoveUpRight]] [[ui:tools.arrow]] dibujan formas. Mantén pulsada Mayús para que una forma sea cuadrada o redonda, o una línea avance en pasos de 45°.

## Cambiar una nota

Con [[icon:MousePointer2]] [[ui:tools.select]], haz clic en una nota para seleccionarla. Arrástrala para moverla; las teclas de flecha la mueven un poco. Una barra sobre ella cambia su color, [[icon:MessageSquare]] [[ui:annot.comment]] muestra su comentario y [[icon:Trash2]] [[ui:annot.delete]] ([[shortcut:deleteSelection]]) la elimina.

- [[icon:Undo2]] [[ui:tools.undo]] ([[shortcut:undo]]) y [[icon:Redo2]] [[ui:tools.redo]] ([[shortcut:redo]]) deshacen un cambio o lo rehacen.
- Guarda con [[shortcut:save]]. Las notas se guardan en el PDF como anotaciones estándar, de modo que otros programas PDF también las muestran.
- El nombre escrito en tus notas se define en [[settings:notes|la configuración de notas y firmas]].

# Firmar {#signature}

1. Abre [[icon:PenTool]] [[ui:toolbar.tools]] y elige [[icon:Signature]] [[ui:tools.signature]].
2. Elige una firma guardada o crea una nueva: [[ui:signature.draw]] con el ratón o con un lápiz, o [[ui:signature.fromImage]] (una foto o un escaneo; [[ui:signature.removeWhite]] conserva solo la tinta).
3. Elige [[ui:signature.saveAndUse]].
4. Haz clic en el lugar de la página donde va la firma. Arrástrala, o arrastra sus esquinas, para moverla o cambiar su tamaño.
5. Guarda el documento con [[shortcut:save]].

- [[icon:ImagePlus]] [[ui:tools.image]] coloca una imagen (PNG o JPEG) de la misma manera.
- Las firmas guardadas permanecen solo en este equipo. Elimínalas en el cuadro de diálogo de la firma o en [[settings:notes|la configuración de notas y firmas]].

> Esta firma es una imagen de tu firma manuscrita. No es una firma digital (con certificado).

# Rellenar formularios {#forms}

- Haz clic en un campo del formulario y escribe. Las casillas de verificación y los botones de opción se pulsan; las listas se abren con un clic.
- Tab va al campo siguiente, Mayús+Tab al anterior, también en las páginas siguientes.
- Guarda el formulario rellenado con [[shortcut:save]], o una copia con [[shortcut:saveAs]].
- Para imprimir solo lo que has rellenado, en un formulario impreso, elige [[ui:printing.partsOf.forms]] dentro de [[ui:printing.parts]] en el cuadro de diálogo de impresión.

> El programa no ejecuta scripts dentro de los archivos PDF, de modo que los campos que un formulario calcula por sí mismo conservan el valor que tiene el archivo. Véase [[page:faq|Preguntas y respuestas]].

# Marcadores e índice {#bookmarks}

## Tus marcadores

- Pulsa [[shortcut:addBookmark]] para poner un marcador en la página en la que estás.
- Tus marcadores aparecen en la barra lateral en [[ui:sidebar.bookmarks]]. Haz clic en uno para ir a su página.
- Haz doble clic en un marcador o pulsa F2 para cambiarle el nombre; [[icon:X]] lo elimina.

> Los marcadores los guarda el programa en este equipo, no en el archivo PDF.

## El índice del documento

Cuando el documento tiene una tabla de contenido, la barra lateral la muestra en [[ui:sidebar.outline]]. Haz clic en una entrada para ir a ella.

# Exportar las notas {#export-notes}

1. Abre [[icon:PenTool]] [[ui:toolbar.tools]].
2. Haz clic en [[icon:FileDown]] [[ui:tools.exportNotes]].
3. Elige [[ui:export.asText]] o [[ui:export.asPdf]] y después dónde guardar.

La lista contiene cada nota y comentario con su página, su tipo, su autor y su fecha.

# Organizar las páginas {#pages}

Abre la barra lateral ([[shortcut:toggleSidebar]]) y elige [[ui:sidebar.pages]]. Las miniaturas muestran cada página.

- Haz clic en una página para seleccionarla; Ctrl+clic y Mayús+clic seleccionan más. Arriba y Abajo recorren la lista.
- Arrastra las páginas seleccionadas para moverlas, o pulsa Ctrl+Arriba y Ctrl+Abajo.
- Los botones sobre las miniaturas actúan sobre las páginas seleccionadas: [[icon:RotateCcw]] [[ui:pages.rotateLeft]], [[icon:RotateCw]] [[ui:pages.rotateRight]], [[icon:Trash2]] [[ui:pages.delete]], [[icon:FilePlus]] [[ui:pages.insertBlank]], [[icon:FileInput]] [[ui:pages.insertFile]] y [[icon:FileOutput]] [[ui:pages.extract.label]].
- Haz clic con el botón derecho en una miniatura para ver los mismos comandos. Supr elimina las páginas seleccionadas; Ctrl+A selecciona todas las páginas.
- El panel de herramientas tiene las mismas herramientas de páginas en [[ui:pages.section]].

[[shortcut:undo]] deshace un cambio. Guarda con [[shortcut:save]] para conservar el nuevo orden.

> [[ui:pages.extract.label]] guarda las páginas elegidas como un archivo nuevo y deja el documento como está.

# Combinar y dividir {#merge-split}

## Combinar archivos

1. Abre [[icon:PenTool]] [[ui:toolbar.tools]] y haz clic en [[icon:Combine]] [[ui:pages.merge.label]].
2. [[ui:pages.merge.add]] añade archivos PDF a la lista; [[ui:pages.merge.up]], [[ui:pages.merge.down]] y [[ui:pages.merge.remove]] la ordenan.
3. Elige [[ui:pages.merge.run]] y dónde guardar el archivo nuevo.

Cuando no hay ningún documento abierto, [[icon:Combine]] [[ui:pages.merge.label]] también está en la pantalla de inicio. La lista empieza entonces vacía y, cuando el archivo nuevo se guarda, el mensaje ofrece abrirlo.

## Dividir un documento

1. Haz clic en [[icon:Split]] [[ui:pages.split.label]] en el panel de herramientas.
2. Elige [[ui:pages.split.byRanges]], [[ui:pages.split.every]] o [[ui:pages.split.chunks]].
3. Elige [[ui:pages.split.run]] y la carpeta para los archivos nuevos.

> Ambas crean archivos nuevos; el documento abierto no cambia.

# Comprimir, contraseña, marca de agua {#tools}

Están en el panel de herramientas ([[icon:PenTool]] [[ui:toolbar.tools]]), en [[ui:pages.section]].

## Comprimir

[[icon:Shrink]] [[ui:pages.compress.label]] guarda una copia más pequeña del documento. Elige un nivel: el bajo deja las imágenes como están, el alto produce el archivo más pequeño.

## Contraseña

[[icon:KeyRound]] [[ui:pages.protect.label]] guarda una copia con contraseña, o sin ella.

- [[ui:pages.protect.userPassword]] se pide antes de que el documento se abra.
- [[ui:pages.protect.ownerPassword]] protege lo que se permite en [[ui:pages.protect.allow]]: imprimir, copiar el texto, añadir notas, rellenar formularios y cambiar las páginas.

## Marca de agua, números de página, encabezado y pie de página

- [[icon:Droplet]] [[ui:pages.overlay.watermark]] escribe un texto a lo largo de las páginas.
- [[icon:Hash]] [[ui:pages.overlay.pageNumbers]] numera las páginas.
- [[icon:PanelTop]] [[ui:pages.overlay.headerFooter]] escribe un texto en la parte superior o inferior de las páginas.

Elige el texto, su tamaño y su posición, y qué páginas (vacío significa todas) y después [[ui:pages.overlay.apply]]. Estos cambios afectan al documento abierto: [[shortcut:undo]] los deshace, [[shortcut:save]] los conserva.

# Convertir {#convert}

En el panel de herramientas ([[icon:PenTool]] [[ui:toolbar.tools]]), en [[ui:convert.section]]:

- [[icon:FileImage]] [[ui:convert.image.label]]: páginas como imágenes PNG o JPG.
- [[icon:FileText]] [[ui:convert.text.label]]: el texto del documento como archivo de texto.
- [[icon:FileType]] [[ui:convert.word.label]]: un archivo de Word (.docx) para editar.
- [[icon:Images]] [[ui:convert.images.label]]: un PDF hecho de imágenes, una por página.
- [[icon:FileInput]] [[ui:convert.wordToPdf.label]]: un PDF a partir de un archivo de Word. Para ello hace falta Microsoft Word o LibreOffice en el equipo.

Las dos últimas también están en la pantalla de inicio, cuando no hay ningún documento abierto. Cada conversión guarda un archivo nuevo; el documento abierto no cambia.

# Imprimir {#print}

1. Pulsa [[shortcut:print]] o haz clic en [[icon:Printer]] [[ui:toolbar.print]]. En una ventana muy estrecha, [[ui:toolbar.print]] está en el menú [[icon:Ellipsis]] [[ui:toolbar.more]].
2. Elige [[ui:printing.printer]], [[ui:printing.copies]] y [[ui:printing.range]].
3. Comprueba la [[ui:printing.preview]] y elige después [[ui:printing.print]].

## Opciones

- [[ui:printing.parity]], [[ui:printing.paper]], [[ui:printing.orientation]].
- [[ui:printing.scale]]: [[ui:printing.scales.fit]], [[ui:printing.scales.actual]] o un porcentaje.
- [[ui:printing.layout]] y [[ui:printing.booklet]], para imprimir varias páginas en una hoja o plegar un folleto.
- [[ui:printing.duplex]] y [[ui:printing.color]], si la impresora puede.
- [[ui:printing.parts]]: el documento con sus notas, solo el documento o solo los campos del formulario.

[[ui:printing.systemDialog]] imprime en cambio con el cuadro de diálogo habitual de Windows; [[ui:printing.preferences]] abre los ajustes propios de la impresora. Los valores iniciales del cuadro de diálogo se definen en [[settings:print|la configuración de impresión]].

> Con [[ui:printing.systemDialog]] también puedes elegir una impresora que escribe un archivo, como Microsoft Print to PDF. Una impresora así pide ella misma el nombre del archivo: no elijas nunca el documento abierto, o se sustituirá por una imagen impresa de él, cuyo texto, notas y campos de formulario ya no se pueden seleccionar ni cambiar.

# Lectura en voz alta {#read-aloud}

El programa puede leer el documento en voz alta con las voces de Windows, sin internet.

1. Ve a la página desde la que empezar, o selecciona el texto que se va a leer.
2. Haz clic en [[icon:Volume2]] [[ui:speech.readAloud]] en la barra de herramientas, o pulsa [[shortcut:readAloud]].
3. La frase que se lee aparece resaltada, y la vista la sigue de página en página.

- La barra de abajo pausa y reanuda ([[shortcut:readAloudPause]]), detiene ([[shortcut:readAloudStop]]) y cambia la velocidad.
- La voz se elige según el idioma del documento. Para elegir otra, abre [[settings:view|la configuración de vista]].
- Si Windows no tiene ninguna voz, el programa lo indica, y su botón abre la página de Windows donde se añaden voces. Si ninguna voz habla el idioma del documento, lo lee otra voz; para añadir una, véase [[page:faq|Preguntas y respuestas]].

> Un documento cuyo propietario no permite ni copiar ni la accesibilidad no se puede leer en voz alta.

# Recuperar los cambios {#recovery}

Mientras trabajas, el programa guarda aparte tus cambios sin guardar. Si se cierra de forma inesperada, la próxima vez que se inicia muestra [[ui:recovery.title]]:

- [[ui:recovery.restore]] abre de nuevo el documento con tus cambios. Guárdalo para conservarlos.
- [[ui:recovery.discard]] descarta los cambios; [[ui:recovery.discardAll]] los descarta todos.
- [[ui:recovery.later]] vuelve a preguntar en el siguiente inicio.

Esto se define en [[settings:saving|la configuración de guardado]], en [[ui:settings.saving.autoRecovery]].

> Los cambios solo se pueden restaurar en el mismo archivo, sin modificar. Los documentos protegidos con contraseña nunca se registran, así que sus cambios no se pueden recuperar: guárdalos a menudo.

## Cuándo no se registra nada

En estos casos los cambios no se registran y no se pueden restaurar tras un cierre inesperado, así que guarda a menudo:

- mientras [[ui:settings.saving.autoRecovery]] está desactivado;
- en los documentos protegidos con contraseña;
- cuando otro programa cambió el archivo después de abrirlo aquí;
- cuando la recuperación se activó y el documento ya tenía cambios sin guardar: el registro empieza la próxima vez que se guarda;
- cuando el registro de un documento crece mucho (al insertar muchas páginas de archivos grandes, por ejemplo) o ya se guardan los cambios de 100 documentos: el registro se detiene hasta que se guarda el documento.

# Configuración {#settings}

Abre la configuración con [[icon:Settings]] [[ui:settings.title]] o con [[shortcut:settings]]. Un cambio se aplica al instante. Cada pestaña tiene su propio [[ui:settings.reset]].

- [[settings:general|General]]: el idioma, el tema, reabrir los últimos documentos y el programa PDF predeterminado.
- [[settings:view|Vista]]: el zoom y la disposición predeterminados, la barra lateral, el desplazamiento y el modo de lectura.
- [[settings:saving|Guardado]]: si [[shortcut:save]] sobrescribe el archivo o pregunta dónde guardar, y la recuperación de cambios.
- [[settings:notes|Notas y firmas]]: tu nombre de autor, los colores de las notas nuevas y las firmas guardadas.
- [[settings:print|Impresión]]: los valores con los que empieza el cuadro de diálogo de impresión.
- [[settings:shortcuts|Atajos de teclado]] y [[settings:about|Acerca de]]. Acerca de muestra la versión y las licencias, con un enlace al [[ui:about.sourceCode]] del programa, que se abre en tu navegador web.

# Preguntas y respuestas {#faq}

## ¿Se ven mis notas en Adobe Reader?

Sí. Las notas, marcas, dibujos y firmas se guardan en el PDF como anotaciones estándar, que Adobe Reader y otros programas PDF muestran. Guarda primero el documento con [[shortcut:save]].

## ¿Por qué el archivo de Word se ve un poco distinto?

Un PDF registra dónde está cada letra en la página; un archivo de Word registra párrafos que fluyen. La conversión reconstruye los párrafos, de modo que las páginas con varias columnas, las tablas o las imágenes flotantes pueden no conservarse exactamente.

## ¿Cómo hago que este sea el programa PDF predeterminado?

Abre [[settings:general|la configuración general]] y elige [[ui:settings.general.defaultAppButton]] en [[ui:settings.general.defaultApp]]. Windows abre entonces la página donde eliges qué programa abre los archivos PDF.

## ¿Cómo desinstalo el programa?

Abre [[settings:general|la configuración general]] y elige [[ui:uninstall.button]] al final. El programa pregunta por los cambios sin guardar y se cierra; después se abre el desinstalador, y no se quita nada hasta que lo confirmes allí. Si instalaste el programa desde Microsoft Store, el botón es [[ui:uninstall.openApps]]: se abre la lista de aplicaciones instaladas de Windows, donde buscas el programa y eliges Desinstalar.

Tus documentos no se eliminan nunca. El desinstalador solo elimina tus ajustes y tus firmas guardadas si lo pides. Con la versión de la Store, Windows los elimina junto con el programa.

## ¿Por qué mi formulario no calcula?

Algunos formularios suman campos con scripts dentro del PDF. Por seguridad, el programa no ejecuta scripts en los archivos PDF, de modo que esos campos conservan el valor que tiene el archivo. Rellénalos tú mismo, o usa un programa que ejecute los scripts de formulario.

## ¿Cómo añado una voz para otro idioma?

1. Abre Configuración de Windows, luego Hora e idioma y después Voz.
2. Bajo las voces, elige Agregar voces y después el idioma que quieras.
3. Cuando esté instalada, elígela en [[settings:view|la configuración de vista]]. Reinicia el programa si todavía no aparece en la lista.

## ¿Hace falta internet, se envían mis archivos a alguna parte?

No. El programa funciona sin internet y no envía nada: ni documentos ni datos de uso. Solo los enlaces en los que haces clic, como la página de descarga de LibreOffice, se abren en tu navegador web.

## ¿Cómo puedo valorar el programa?

Abre [[settings:about|Acerca de]] en la configuración y elige [[ui:about.rate]]. Microsoft Store se abre en la página del programa, donde puedes dar estrellas y escribir una reseña. El programa nunca te pide una valoración por sí mismo.

# Atajos de teclado {#shortcuts}

Cada comando que tiene una tecla, grupo por grupo. La misma lista está también en [[settings:shortcuts|la configuración de atajos de teclado]].
