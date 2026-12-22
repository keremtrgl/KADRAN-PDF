# Premiers pas {#start}

Ce programme ouvre, lit, annote, remplit, signe et imprime des fichiers PDF. Il fonctionne entièrement sur cet ordinateur : il n’a pas besoin de connexion à internet et n’envoie rien nulle part.

## La fenêtre

- La barre d’outils en haut contient les commandes les plus utilisées. Pointez un bouton pour voir son nom et son raccourci clavier.
- Chaque document ouvert a un onglet au-dessus de la barre d’outils. Cliquez sur un onglet pour amener son document au premier plan ; [[shortcut:nextTab]] et [[shortcut:prevTab]] passent d’un onglet à l’autre.
- [[icon:PanelLeft]] [[ui:toolbar.toggleSidebar]] ([[shortcut:toggleSidebar]]) affiche le panneau latéral avec les pages, le sommaire du document et vos signets.
- [[icon:PenTool]] [[ui:toolbar.tools]] ouvre à droite le panneau des outils : notes, dessin, signatures, outils de pages et conversions.
- [[icon:Settings]] [[ui:settings.title]] ([[shortcut:settings]]) modifie l’apparence et le fonctionnement du programme.
- [[icon:CircleHelp]] [[ui:help.title]] ouvre cette aide, [[ui:tour.show]] (la courte présentation du premier démarrage) et [[ui:report.menu]], qui prépare un rapport sur un problème, à copier ou à enregistrer ; le programme n’envoie rien.

## Les premiers pas

1. Ouvrez un PDF avec [[icon:FolderOpen]] [[ui:toolbar.open]] ou [[shortcut:open]]. Voir [[page:open|Ouvrir des documents]].
2. Parcourez les pages avec la molette de la souris, ou saisissez un numéro de page dans la zone de la barre d’outils ([[shortcut:goToPage]] vous y amène) ; dans l’affichage page par page, [[shortcut:nextPage]] et [[shortcut:prevPage]] tournent les pages.
3. Ajoutez des notes ou une signature depuis [[icon:PenTool]] [[ui:toolbar.tools]]. Voir [[page:notes|Notes et annotations]].
4. Enregistrez vos modifications avec [[icon:Save]] [[ui:settings.shortcuts.commands.save]] ou [[shortcut:save]]. Si vous avez ouvert le fichier depuis la liste des fichiers récents ou l’avez déposé sur la fenêtre, le programme demande où l’enregistrer la première fois.

> Appuyez sur [[shortcut:help]] à tout moment pour ouvrir cette aide. Sa zone de recherche trouve toutes les pages où figure un mot.

## Enregistrer

- [[icon:Save]] [[ui:settings.shortcuts.commands.save]] ([[shortcut:save]]) dans la barre d’outils enregistre le document. Le bouton est grisé tant qu’il n’y a rien à enregistrer.
- [[icon:SavePen]] [[ui:settings.shortcuts.commands.saveAs]] ([[shortcut:saveAs]]) enregistre le document sous un autre nom ou dans un autre dossier.
- Dans une fenêtre étroite, [[ui:settings.shortcuts.commands.saveAs]] se trouve dans le menu [[icon:Ellipsis]] [[ui:toolbar.more]] ; dans une fenêtre très étroite, [[ui:toolbar.print]] aussi.
- [[settings:saving|Les paramètres d’enregistrement]] décident si [[shortcut:save]] enregistre par-dessus le fichier ou demande chaque fois où enregistrer. S’il le demande chaque fois, [[ui:settings.shortcuts.commands.save]] n’est jamais grisé.

# Ouvrir des documents {#open}

## Ouvrir un fichier

- Cliquez sur [[icon:FolderOpen]] [[ui:toolbar.open]] dans la barre d’outils, ou appuyez sur [[shortcut:open]], et choisissez un ou plusieurs fichiers PDF.
- Ou faites glisser des fichiers PDF de l’Explorateur de fichiers vers la fenêtre.
- Quand aucun document n’est ouvert, l’écran d’accueil affiche [[ui:welcome.open]] et, sous [[ui:welcome.recent]], les fichiers ouverts récemment. Cliquez sur l’un d’eux pour le rouvrir ; [[icon:X]] [[ui:welcome.remove]] le retire de la liste.
- Pour ouvrir des fichiers PDF depuis l’Explorateur de fichiers par un double-clic, faites de ce programme le programme PDF par défaut : voir [[page:faq|Questions et réponses]].

## Onglets

Chaque document s’ouvre dans son propre onglet. Fermez un onglet avec son [[icon:X]] ou avec [[shortcut:closeTab]]. Si le document contient des modifications non enregistrées, le programme demande d’abord s’il faut les enregistrer.

Un clic droit sur un onglet, ou Maj+F10 sur l’onglet, offre deux commandes de plus : [[ui:convert.showInFolder]] montre son fichier dans l’Explorateur de fichiers, et [[ui:tabs.copyPath]] place le chemin complet du fichier dans le presse-papiers. Pour un fichier sur un partage réseau, seul [[ui:tabs.copyPath]] est proposé.

## Documents protégés par mot de passe

Un document qui exige un mot de passe pour s’ouvrir le demande avant de s’afficher. Saisissez-le et choisissez [[ui:password.ok]]. Le mot de passe n’est conservé que tant que l’onglet reste ouvert.

> Certains documents limitent ce que l’on peut en faire : imprimer, copier le texte, ajouter des notes, remplir des formulaires ou modifier les pages. Le programme respecte ces limites et l’indique quand quelque chose n’est pas autorisé.

## Fichiers endommagés

Si un fichier est endommagé, le programme essaie de le réparer pour l’ouvrir, et le signale. Enregistrez le document réparé sous un nouveau nom avec [[shortcut:saveAs]] pour le conserver.

# Afficher les pages {#view}

## Zoom

- [[icon:ZoomIn]] [[ui:toolbar.zoomIn]] ([[shortcut:zoomIn]]) et [[icon:ZoomOut]] [[ui:toolbar.zoomOut]] ([[shortcut:zoomOut]]) agrandissent ou réduisent les pages. Ctrl et la molette de la souris font aussi zoomer.
- Le menu de zoom situé entre les deux propose [[ui:toolbar.fitPage]] ([[shortcut:fitPage]]), [[ui:toolbar.fitWidth]] ([[shortcut:fitWidth]]) et des tailles de 50 % à 400 %. [[shortcut:zoomReset]] affiche les pages à leur taille réelle.

## Disposition des pages

Le menu [[ui:toolbar.viewMode]] choisit la façon de disposer les pages :

- [[icon:File]] [[ui:toolbar.viewSingle]] : une page à la fois ; [[shortcut:nextPage]] et [[shortcut:prevPage]] tournent les pages.
- [[icon:StretchVertical]] [[ui:toolbar.viewContinuous]] : les pages les unes sous les autres.
- [[icon:BookOpen]] [[ui:toolbar.viewTwoPage]] : deux pages côte à côte, comme dans un livre ouvert.

[[shortcut:firstPage]] et [[shortcut:lastPage]] vont à la première et à la dernière page. [[shortcut:goToPage]] place le curseur dans la zone du numéro de page de la barre d’outils : saisissez un numéro et appuyez sur Entrée.

## Faire pivoter l’affichage

[[icon:RotateCw]] [[ui:toolbar.rotate]] ([[shortcut:rotateView]]) fait pivoter les pages d’un quart de tour pour la lecture. Cela ne modifie pas le fichier ; pour faire pivoter des pages dans le fichier, voir [[page:pages|Organiser les pages]].

## Plein écran et présentation

- [[icon:Maximize]] [[ui:toolbar.fullscreen]] ([[shortcut:fullscreen]]) masque le cadre de la fenêtre. [[shortcut:exitFullscreen]] le quitte.
- [[shortcut:presentation]] lance une présentation : une page remplit l’écran, sans barres. Espace et [[shortcut:nextPage]] avancent, Retour arrière (Backspace) et [[shortcut:prevPage]] reculent, [[shortcut:exitFullscreen]] y met fin.

## Modes de lecture

Le menu [[ui:toolbar.viewMode]] modifie aussi les couleurs des pages, pour les lire plus facilement. Seules les pages affichées à l’écran changent : les surlignages de la recherche, les champs de formulaire, l’impression et les fichiers enregistrés restent tels quels.

- [[ui:toolbar.readingNormal]] : les pages telles quelles.
- [[ui:toolbar.readingNight]] : des pages sombres avec un texte clair, pour lire dans le noir.
- [[ui:toolbar.readingSepia]] : des couleurs chaudes, proches du papier.
- [[ui:toolbar.readingContrast]] : seulement deux couleurs vives. Choisissez-les dans [[settings:view|les paramètres d’affichage]], sous [[ui:settings.view.contrastColors]].

## Deux documents côte à côte

[[icon:Columns2]] [[ui:split.menu]] affiche un autre document ouvert à côté du document actif. Choisissez-le dans le menu, ou choisissez [[ui:split.openOther]] pour ouvrir un fichier à cet effet.

- Chaque côté défile et zoome indépendamment. Cliquez sur un côté pour faire de son document le document actif : la barre d’outils, le panneau latéral, la recherche et les outils agissent sur lui.
- [[ui:split.swap]] échange les deux côtés ; [[ui:split.close]] n’affiche de nouveau qu’un seul document.
- Dans une fenêtre étroite, ces commandes se trouvent dans le menu [[icon:Ellipsis]] [[ui:toolbar.more]].

# Rechercher {#search}

1. Appuyez sur [[shortcut:find]] ou cliquez sur [[icon:Search]] [[ui:toolbar.search]].
2. Saisissez ce que vous cherchez. La recherche commence pendant la saisie, et chaque occurrence est surlignée sur les pages.
3. Entrée ou [[icon:ChevronDown]] [[ui:search.next]] va à l’occurrence suivante, Maj+Entrée ou [[icon:ChevronUp]] [[ui:search.prev]] à la précédente. Le compteur indique à quelle occurrence vous êtes.

- [[ui:search.caseSensitive]] ne trouve que les occurrences ayant les mêmes majuscules et minuscules.
- [[shortcut:exitFullscreen]] ou [[icon:X]] [[ui:search.close]] ferme la recherche.

> Un document numérisé est fait d’images de pages : son texte ne peut être ni recherché ni copié.

# Sélectionner et copier du texte {#select-copy}

- Faites glisser la souris sur le texte pour le sélectionner, puis appuyez sur Ctrl+C pour le copier.
- [[shortcut:selectAll]] sélectionne tout le texte du document ; Ctrl+C copie alors le texte de chaque page, y compris des pages que vous n’avez pas encore regardées.
- Avant de faire glisser la souris sur du texte, choisissez [[icon:MousePointer2]] [[ui:tools.select]] dans le panneau des outils si un autre outil est actif.

> On ne peut rien copier d’un document dont le propriétaire n’autorise pas la copie ; le programme l’indique.

Pour enregistrer tout le texte dans un fichier, voir [[page:convert|Convertir]].

# Notes et annotations {#notes}

Cliquez sur [[icon:PenTool]] [[ui:toolbar.tools]] pour ouvrir le panneau des outils. Choisissez un outil ; [[icon:MousePointer2]] [[ui:tools.select]] revient à la sélection. Tant qu’un outil est choisi, une petite zone à côté du panneau propose sa couleur, son épaisseur ou sa taille de police.

## Marquer du texte

1. Choisissez [[icon:Highlighter]] [[ui:tools.highlight]], [[icon:Underline]] [[ui:tools.underline]] ou [[icon:Strikethrough]] [[ui:tools.strikeout]].
2. Faites glisser la souris sur le texte à marquer.

## Commentaires et texte

- [[icon:StickyNote]] [[ui:tools.note]] : cliquez sur la page pour ajouter une note adhésive, puis saisissez son commentaire.
- [[icon:Type]] [[ui:tools.freetext]] : cliquez sur la page et saisissez un texte qui s’affiche sur la page elle-même.

> Un texte chinois, japonais ou coréen sans espaces reste sur une seule ligne dans une zone de texte et est coupé au bord de la zone, aussi dans le fichier enregistré et à l’impression : appuyez sur Entrée là où une nouvelle ligne doit commencer. Le texte chinois des zones de texte et des champs de formulaire est enregistré avec la police Microsoft YaHei de Windows ; là où Windows ne l’a pas (certaines éditions), la police n’est pas incluse dans le fichier, et les autres programmes n’affichent le texte que s’ils disposent d’une police chinoise. Le texte japonais ou coréen des zones de texte et des champs de formulaire est enregistré sans sa police : sur un ordinateur ou un téléphone sans police adaptée, il peut s’afficher différemment ou ne pas apparaître.

## Dessiner

- [[icon:Pen]] [[ui:tools.pen]] dessine à main levée ; [[icon:Eraser]] [[ui:tools.eraser]] efface ce que le stylo a dessiné.
- [[icon:Square]] [[ui:tools.rect]], [[icon:Circle]] [[ui:tools.ellipse]], [[icon:Minus]] [[ui:tools.line]] et [[icon:MoveUpRight]] [[ui:tools.arrow]] dessinent des formes. Maintenez Maj enfoncée pour garder une forme carrée ou ronde, ou une ligne par pas de 45°.

## Modifier une note

Avec [[icon:MousePointer2]] [[ui:tools.select]], cliquez sur une note pour la sélectionner. Faites-la glisser pour la déplacer ; les touches fléchées la déplacent un peu. Une barre au-dessus d’elle change sa couleur, [[icon:MessageSquare]] [[ui:annot.comment]] affiche son commentaire et [[icon:Trash2]] [[ui:annot.delete]] ([[shortcut:deleteSelection]]) la supprime.

- [[icon:Undo2]] [[ui:tools.undo]] ([[shortcut:undo]]) et [[icon:Redo2]] [[ui:tools.redo]] ([[shortcut:redo]]) annulent une modification ou la rétablissent.
- Enregistrez avec [[shortcut:save]]. Les notes sont enregistrées dans le PDF comme des annotations standard, si bien que les autres programmes PDF les affichent aussi.
- Le nom inscrit dans vos notes se définit dans [[settings:notes|les paramètres des notes et signatures]].

# Signer {#signature}

1. Ouvrez [[icon:PenTool]] [[ui:toolbar.tools]] et choisissez [[icon:Signature]] [[ui:tools.signature]].
2. Choisissez une signature enregistrée, ou créez-en une nouvelle : [[ui:signature.draw]] à la souris ou au stylet, ou [[ui:signature.fromImage]] (une photo ou un scan ; [[ui:signature.removeWhite]] ne garde que l’encre).
3. Choisissez [[ui:signature.saveAndUse]].
4. Cliquez sur la page à l’endroit où la signature doit se trouver. Faites-la glisser, ou faites glisser ses coins, pour la déplacer ou changer sa taille.
5. Enregistrez le document avec [[shortcut:save]].

- [[icon:ImagePlus]] [[ui:tools.image]] place une image (PNG ou JPEG) de la même façon.
- Les signatures enregistrées restent uniquement sur cet ordinateur. Supprimez-les dans la fenêtre de signature ou dans [[settings:notes|les paramètres des notes et signatures]].

> Cette signature est une image de votre signature manuscrite. Ce n’est pas une signature numérique (avec certificat).

# Remplir des formulaires {#forms}

- Cliquez sur un champ du formulaire et saisissez. Les cases à cocher et les boutons d’option se cliquent ; les listes s’ouvrent d’un clic.
- Tab passe au champ suivant, Maj+Tab au champ précédent, y compris sur les pages suivantes.
- Enregistrez le formulaire rempli avec [[shortcut:save]], ou une copie avec [[shortcut:saveAs]].
- Pour n’imprimer que ce que vous avez rempli, sur un formulaire imprimé, choisissez [[ui:printing.partsOf.forms]] sous [[ui:printing.parts]] dans la fenêtre d’impression.

> Le programme n’exécute aucun script dans les fichiers PDF, si bien que les champs qu’un formulaire calcule lui-même gardent la valeur présente dans le fichier. Voir [[page:faq|Questions et réponses]].

# Signets et sommaire {#bookmarks}

## Vos signets

- Appuyez sur [[shortcut:addBookmark]] pour placer un signet sur la page où vous vous trouvez.
- Vos signets sont listés dans le panneau latéral sous [[ui:sidebar.bookmarks]]. Cliquez sur l’un d’eux pour aller à sa page.
- Double-cliquez sur un signet ou appuyez sur F2 pour le renommer ; [[icon:X]] le supprime.

> Les signets sont conservés par le programme sur cet ordinateur, et non dans le fichier PDF.

## Le sommaire du document

Quand le document possède une table des matières, le panneau latéral l’affiche sous [[ui:sidebar.outline]]. Cliquez sur une entrée pour y aller.

# Exporter les notes {#export-notes}

1. Ouvrez [[icon:PenTool]] [[ui:toolbar.tools]].
2. Cliquez sur [[icon:FileDown]] [[ui:tools.exportNotes]].
3. Choisissez [[ui:export.asText]] ou [[ui:export.asPdf]], puis l’emplacement d’enregistrement.

La liste contient chaque note et chaque commentaire avec sa page, son type, son auteur et sa date.

# Organiser les pages {#pages}

Ouvrez le panneau latéral ([[shortcut:toggleSidebar]]) et choisissez [[ui:sidebar.pages]]. Les miniatures montrent chaque page.

- Cliquez sur une page pour la sélectionner ; Ctrl+clic et Maj+clic en sélectionnent d’autres. Haut et Bas parcourent la liste.
- Faites glisser les pages sélectionnées pour les déplacer, ou appuyez sur Ctrl+Haut et Ctrl+Bas.
- Les boutons au-dessus des miniatures agissent sur les pages sélectionnées : [[icon:RotateCcw]] [[ui:pages.rotateLeft]], [[icon:RotateCw]] [[ui:pages.rotateRight]], [[icon:Trash2]] [[ui:pages.delete]], [[icon:FilePlus]] [[ui:pages.insertBlank]], [[icon:FileInput]] [[ui:pages.insertFile]] et [[icon:FileOutput]] [[ui:pages.extract.label]].
- Faites un clic droit sur une miniature pour les mêmes commandes. Suppr supprime les pages sélectionnées ; Ctrl+A sélectionne toutes les pages.
- Le panneau des outils offre les mêmes outils de pages sous [[ui:pages.section]].

[[shortcut:undo]] annule une modification. Enregistrez avec [[shortcut:save]] pour conserver le nouvel ordre.

> [[ui:pages.extract.label]] enregistre les pages choisies dans un nouveau fichier et laisse le document tel quel.

# Fusionner et diviser {#merge-split}

## Fusionner des fichiers

1. Ouvrez [[icon:PenTool]] [[ui:toolbar.tools]] et cliquez sur [[icon:Combine]] [[ui:pages.merge.label]].
2. [[ui:pages.merge.add]] ajoute des fichiers PDF à la liste ; [[ui:pages.merge.up]], [[ui:pages.merge.down]] et [[ui:pages.merge.remove]] la réorganisent.
3. Choisissez [[ui:pages.merge.run]] et l’emplacement du nouveau fichier.

Quand aucun document n’est ouvert, [[icon:Combine]] [[ui:pages.merge.label]] se trouve aussi sur l’écran d’accueil. La liste commence alors vide ; une fois le nouveau fichier enregistré, le message propose de l’ouvrir.

## Diviser un document

1. Cliquez sur [[icon:Split]] [[ui:pages.split.label]] dans le panneau des outils.
2. Choisissez [[ui:pages.split.byRanges]], [[ui:pages.split.every]] ou [[ui:pages.split.chunks]].
3. Choisissez [[ui:pages.split.run]] et le dossier des nouveaux fichiers.

> Les deux créent de nouveaux fichiers ; le document ouvert ne change pas.

# Compresser, mot de passe, filigrane {#tools}

Ces outils se trouvent dans le panneau des outils ([[icon:PenTool]] [[ui:toolbar.tools]]), sous [[ui:pages.section]].

## Compresser

[[icon:Shrink]] [[ui:pages.compress.label]] enregistre une copie plus petite du document. Choisissez un niveau : le niveau bas garde les images telles quelles, le niveau haut produit le plus petit fichier.

## Mot de passe

[[icon:KeyRound]] [[ui:pages.protect.label]] enregistre une copie avec un mot de passe, ou sans.

- [[ui:pages.protect.userPassword]] est demandé avant l’ouverture du document.
- [[ui:pages.protect.ownerPassword]] protège ce qui est autorisé sous [[ui:pages.protect.allow]] : imprimer, copier le texte, ajouter des notes, remplir des formulaires et modifier les pages.

## Filigrane, numéros de page, en-tête et pied de page

- [[icon:Droplet]] [[ui:pages.overlay.watermark]] écrit un texte en travers des pages.
- [[icon:Hash]] [[ui:pages.overlay.pageNumbers]] numérote les pages.
- [[icon:PanelTop]] [[ui:pages.overlay.headerFooter]] écrit un texte en haut ou en bas des pages.

Choisissez le texte, sa taille et son emplacement, ainsi que les pages concernées (vide signifie toutes), puis [[ui:pages.overlay.apply]]. Ces opérations modifient le document ouvert : [[shortcut:undo]] les annule, [[shortcut:save]] les conserve.

# Convertir {#convert}

Dans le panneau des outils ([[icon:PenTool]] [[ui:toolbar.tools]]), sous [[ui:convert.section]] :

- [[icon:FileImage]] [[ui:convert.image.label]] : les pages en images PNG ou JPG.
- [[icon:FileText]] [[ui:convert.text.label]] : le texte du document sous forme de fichier texte.
- [[icon:FileType]] [[ui:convert.word.label]] : un fichier Word (.docx) à modifier.
- [[icon:Images]] [[ui:convert.images.label]] : un PDF fait d’images, une par page.
- [[icon:FileInput]] [[ui:convert.wordToPdf.label]] : un PDF à partir d’un fichier Word. Cela demande Microsoft Word ou LibreOffice sur l’ordinateur.

Les deux dernières se trouvent aussi sur l’écran d’accueil, quand aucun document n’est ouvert. Chaque conversion enregistre un nouveau fichier ; le document ouvert ne change pas.

# Imprimer {#print}

1. Appuyez sur [[shortcut:print]] ou cliquez sur [[icon:Printer]] [[ui:toolbar.print]]. Dans une fenêtre très étroite, [[ui:toolbar.print]] se trouve dans le menu [[icon:Ellipsis]] [[ui:toolbar.more]].
2. Choisissez [[ui:printing.printer]], [[ui:printing.copies]] et [[ui:printing.range]].
3. Vérifiez l’[[ui:printing.preview]], puis choisissez [[ui:printing.print]].

## Options

- [[ui:printing.parity]], [[ui:printing.paper]], [[ui:printing.orientation]].
- [[ui:printing.scale]] : [[ui:printing.scales.fit]], [[ui:printing.scales.actual]] ou un pourcentage.
- [[ui:printing.layout]] et [[ui:printing.booklet]], pour imprimer plusieurs pages sur une feuille ou plier un livret.
- [[ui:printing.duplex]] et [[ui:printing.color]], si l’imprimante le permet.
- [[ui:printing.parts]] : le document avec ses notes, le document seul, ou les champs de formulaire seuls.

[[ui:printing.systemDialog]] imprime plutôt avec la fenêtre habituelle de Windows ; [[ui:printing.preferences]] ouvre les réglages propres à l’imprimante. Les valeurs de départ de la fenêtre se définissent dans [[settings:print|les paramètres d’impression]].

> Avec [[ui:printing.systemDialog]], vous pouvez aussi choisir une imprimante qui écrit un fichier, comme Microsoft Print to PDF. Une telle imprimante demande elle-même le nom du fichier : ne choisissez jamais le document ouvert, sinon il est remplacé par une image imprimée de lui-même, dont le texte, les notes et les champs de formulaire ne peuvent plus être sélectionnés ni modifiés.

# Lecture à voix haute {#read-aloud}

Le programme peut lire le document à voix haute avec les voix de Windows, sans internet.

1. Allez à la page de départ, ou sélectionnez le texte à lire.
2. Cliquez sur [[icon:Volume2]] [[ui:speech.readAloud]] dans la barre d’outils, ou appuyez sur [[shortcut:readAloud]].
3. La phrase lue est surlignée, et l’affichage la suit de page en page.

- La barre du bas met en pause et reprend ([[shortcut:readAloudPause]]), arrête ([[shortcut:readAloudStop]]) et change la vitesse.
- La voix est choisie d’après la langue du document. Pour en choisir une autre, ouvrez [[settings:view|les paramètres d’affichage]].
- Si Windows n’a aucune voix, le programme l’indique, et son bouton ouvre la page de Windows où l’on ajoute des voix. Si aucune voix ne parle la langue du document, une autre voix le lit ; pour en ajouter une, voir [[page:faq|Questions et réponses]].

> Un document dont le propriétaire n’autorise ni la copie ni l’accessibilité ne peut pas être lu à voix haute.

# Récupérer les modifications {#recovery}

Pendant que vous travaillez, le programme met vos modifications non enregistrées de côté. S’il se ferme de façon inattendue, il affiche au démarrage suivant [[ui:recovery.title]] :

- [[ui:recovery.restore]] rouvre le document avec vos modifications. Enregistrez-le pour les conserver.
- [[ui:recovery.discard]] supprime définitivement les modifications ; [[ui:recovery.discardAll]] les supprime toutes.
- [[ui:recovery.later]] redemande au prochain démarrage.

Cela se définit dans [[settings:saving|les paramètres d’enregistrement]], sous [[ui:settings.saving.autoRecovery]].

> Les modifications ne peuvent être restaurées que sur le même fichier, resté inchangé. Rien n’est conservé pour les documents protégés par un mot de passe, leurs modifications ne peuvent donc pas être récupérées : enregistrez-les souvent.

## Quand rien n’est conservé

Dans ces cas, les modifications ne sont pas conservées et ne peuvent pas être restaurées après un plantage ; enregistrez donc souvent :

- tant que [[ui:settings.saving.autoRecovery]] est désactivé ;
- pour les documents protégés par un mot de passe ;
- quand un autre programme a modifié le fichier après son ouverture ici ;
- quand la récupération a été activée alors que le document avait déjà des modifications non enregistrées : la conservation commence au prochain enregistrement ;
- quand ce qui est conservé pour un document devient très volumineux (après l’insertion de nombreuses pages de gros fichiers, par exemple) ou que les modifications de 100 documents sont déjà conservées : la conservation s’arrête jusqu’à l’enregistrement du document.

# Paramètres {#settings}

Ouvrez les paramètres avec [[icon:Settings]] [[ui:settings.title]] ou [[shortcut:settings]]. Une modification s’applique tout de suite. Chaque onglet a son propre [[ui:settings.reset]].

- [[settings:general|Général]] : la langue, le thème, la réouverture des derniers documents et le programme PDF par défaut.
- [[settings:view|Affichage]] : le zoom et la disposition par défaut, le panneau latéral, le défilement et le mode de lecture.
- [[settings:saving|Enregistrement]] : si [[shortcut:save]] écrase le fichier ou demande où enregistrer, et la récupération des modifications.
- [[settings:notes|Notes et signatures]] : votre nom d’auteur, les couleurs des nouvelles notes et les signatures enregistrées.
- [[settings:print|Impression]] : les choix avec lesquels la fenêtre d’impression démarre.
- [[settings:shortcuts|Raccourcis clavier]] et [[settings:about|À propos]]. À propos affiche la version et les licences, avec un lien vers le [[ui:about.sourceCode]] du programme, qui s’ouvre dans votre navigateur web.

# Questions et réponses {#faq}

## Mes notes s’affichent-elles dans Adobe Reader ?

Oui. Les notes, annotations, dessins et signatures sont enregistrés dans le PDF comme des annotations standard, qu’Adobe Reader et d’autres programmes PDF affichent. Enregistrez d’abord le document avec [[shortcut:save]].

## Pourquoi le fichier Word paraît-il un peu différent ?

Un PDF enregistre l’endroit où se trouve chaque lettre sur la page ; un fichier Word enregistre des paragraphes qui s’écoulent. La conversion reconstruit les paragraphes, si bien que les pages à plusieurs colonnes, les tableaux ou les images flottantes peuvent ne pas être conservés exactement.

## Comment faire de ce programme le programme PDF par défaut ?

Ouvrez [[settings:general|les paramètres généraux]] et choisissez [[ui:settings.general.defaultAppButton]] sous [[ui:settings.general.defaultApp]]. Windows ouvre alors la page où vous choisissez quel programme ouvre les fichiers PDF.

## Comment désinstaller le programme ?

Ouvrez [[settings:general|les paramètres généraux]] et choisissez [[ui:uninstall.button]] tout en bas. Le programme pose la question des modifications non enregistrées et se ferme, puis son programme de désinstallation s’ouvre ; rien n’est supprimé tant que vous n’avez pas confirmé dans celui-ci. Si vous avez installé le programme depuis le Microsoft Store, le bouton est [[ui:uninstall.openApps]] : la liste des applications installées de Windows s’ouvre, où vous recherchez le programme et choisissez Désinstaller.

Vos documents ne sont jamais supprimés. Le programme de désinstallation ne supprime vos paramètres et vos signatures enregistrées que si vous le demandez. Avec la version du Store, Windows les supprime en même temps que le programme.

## Pourquoi mon formulaire ne calcule-t-il pas ?

Certains formulaires additionnent des champs avec des scripts contenus dans le PDF. Par sécurité, le programme n’exécute aucun script dans les fichiers PDF, si bien que ces champs gardent la valeur présente dans le fichier. Remplissez-les vous-même, ou utilisez un programme qui exécute les scripts de formulaire.

## Comment ajouter une voix pour une autre langue ?

1. Ouvrez les Paramètres de Windows, puis Heure et langue, puis Voix.
2. Sous les voix, choisissez Ajouter des voix, puis la langue voulue.
3. Une fois la voix installée, choisissez-la dans [[settings:view|les paramètres d’affichage]]. Redémarrez le programme si elle ne figure pas encore dans la liste.

## Faut-il internet, mes fichiers sont-ils envoyés quelque part ?

Non. Le programme fonctionne sans internet et n’envoie rien : ni documents, ni données d’utilisation. Seuls les liens sur lesquels vous cliquez vous-même, comme la page de téléchargement de LibreOffice, s’ouvrent dans votre navigateur web.

## Comment évaluer le programme ?

Ouvrez [[settings:about|À propos]] dans les paramètres et choisissez [[ui:about.rate]]. Le Microsoft Store s’ouvre sur la page du programme, où vous pouvez donner des étoiles et écrire un avis. Le programme ne vous demande jamais de lui-même de l’évaluer.

# Raccourcis clavier {#shortcuts}

Chaque commande qui a une touche, groupe par groupe. La même liste figure aussi dans [[settings:shortcuts|les paramètres des raccourcis clavier]].
