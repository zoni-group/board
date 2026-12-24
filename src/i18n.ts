import { loadText, saveText } from './shared/storage.ts';

/**
 * VatioBoard i18n - Minimal internationalization
 * Supports: English (en), Spanish (es)
 */

export type Language = 'en' | 'es';

const english = {
  boards: 'Boards',
  boardDefaultName: 'Board',
  boardName: 'Board name',
  currentBoard: 'Current board',
  newBoard: 'New board',
  openBoards: 'Open boards…',
  renameBoard: 'Rename',
  deleteBoard: 'Delete board',
  clearDrawing: 'Clear drawing',
  exportBoard: 'Export board',
  exportAllBoards: 'Export all boards',
  importBoards: 'Import boards…',
  deleteBoardQuestion: 'Delete “{name}” and its history? This cannot be undone.',
  boardDeletedStatus: 'Board deleted',
  boardsExported: 'Editable boards exported with history and media',
  boardsImported: 'Boards imported as new copies',
  boardConflict:
    'This board changed in another tab. Export this board to keep your unsaved edits, then reload the page.',
  boardDeleted: 'This board was deleted in another tab. Export to keep your unsaved edits.',
  invalidBoardName: 'Enter a board name between 1 and 100 characters.',
  invalidArchive: 'This board file is incomplete or damaged. No boards were imported.',
  unsupportedArchive: 'This is not a supported ZONI Board file.',
  archiveMissingMedia: 'Some media is missing from this board. Could not create a complete export.',
  archiveTooLarge: 'This backup is too large. Export boards individually.',
  storageUnavailable:
    'Local board storage is unavailable. You can draw and export this board; saved boards could not be opened.',
  invalidLibrary: 'Could not read the saved board library. Your saved data has not been replaced.',
  invalidBoard: 'Could not read this board. Your saved data has not been replaced.',
  boardSaveFailed: 'Could not save this board. Keep it open or export it to preserve your changes.',
  boardOperationFailed:
    'Could not complete this board operation. Your existing boards have not been replaced.',
  addObject: 'Add object',
  image: 'Image',
  table: 'Table',
  video: 'Video',
  tableRows: 'Rows',
  tableColumns: 'Columns',
  insertObject: 'Insert',
  playVideo: 'Play video',
  chooseVideoFile: 'Choose video file',
  videoUrl: 'YouTube or Vimeo URL',
  videoHint: 'MP4 or WebM up to 100 MiB, or a YouTube/Vimeo link.',
  onlineVideoHint: 'An internet connection is needed to play this video.',
  invalidVideoUrl: 'Enter a valid HTTPS YouTube or Vimeo video URL.',
  importingMedia: 'Saving media on this device…',
  oneFileAtATime: 'Drop one image or video at a time.',
  unsupportedMedia:
    'This file could not be opened. Choose PNG, JPEG, WebP, or a video this browser can play (MP4/WebM).',
  imageTooLarge: 'Choose an image smaller than 10 MiB.',
  videoTooLarge: 'Choose a video smaller than 100 MiB.',
  assetStorageFailed:
    'Could not save this file. Local media needs available browser storage on this device.',
  missingImage: 'Image unavailable',
  missingMedia: 'This media file is unavailable on this device.',
  tableLoadFailed: 'Could not open the table editor. Please try again.',
  invalidTable: 'Could not save the table. Use a rectangular table with text cells.',
  tableLimits: 'Edit inside this table. Up to 50 rows and 20 columns are supported.',
  select: 'Select',
  selectHint: 'Tap to select · Drag to move · Delete to remove',
  selectModes: 'Select modes',
  selectOne: 'Select one',
  boxSelect: 'Box',
  lassoSelect: 'Lasso',
  boxSelectHint: 'Drag a box around objects · Drag the selection to move it',
  lassoSelectHint: 'Draw a loop around objects · Drag the selection to move it',
  objectsSelected: '{count} objects selected · Drag to move · Delete removes them',
  settings: 'Settings',
  settingsMenu: 'Settings…',
  boardLabel: 'Board',
  currentBadge: 'Current',
  importLesson: 'Import lesson…',
  importLessonTitle: 'Import a lesson',
  importLessonHelp:
    'Ask your chatbot (ChatGPT, Claude, Gemini…) to read board.zoni.edu/ai and create a lesson, then paste its answer here.',
  copyPrompt: 'Copy prompt',
  copyInstructions: 'Copy instructions',
  copied: 'Copied',
  lessonPrompt: 'Read https://board.zoni.edu/ai and create a lesson about: ',
  pasteLessonHere: 'Paste the chatbot’s answer here',
  lessonText: 'Lesson from your chatbot',
  chooseFile: 'Choose file…',
  saveAsTemplate: 'Save as template',
  importText: 'Import',
  copyProblems: 'Copy problems',
  lessonProblems: 'The lesson has problems. Copy them and paste them back to your chatbot:',
  lessonFixRequest: 'Please fix these problems in the lesson and send the whole lesson again:',
  lessonImported: 'Lesson imported: {name}',
  lessonNotices: 'Some parts need attention. Import anyway, or ask your chatbot to fix them:',
  importAnyway: 'Import anyway',
  lessonLongPage: '{path}: long page, consider splitting it',
  invalidLesson: 'This lesson could not be imported',
  lessonTooLarge: 'The text is too long (max {max} KB)',
  lessonNotJson: 'This is not a lesson: no valid JSON found ({detail})',
  lessonWrongFormat: '{path}: must be "{format}"',
  lessonNewerVersion: 'This lesson was made for a newer version of Zoni Board',
  lessonMissing: '{path}: missing',
  lessonEmpty: '{path}: empty',
  lessonNotObject: '{path}: must be an object',
  lessonNotText: '{path}: must be text',
  lessonNotNumber: '{path}: must be a number',
  lessonNotList: '{path}: must be a list',
  lessonTooLong: '{path}: too long (max {max} characters)',
  lessonTooMany: '{path}: too many (max {max})',
  lessonBadChoice: '{path}: must be one of {choices}',
  lessonBadRange: '{path}: must be a whole number from {min} to {max}',
  lessonBadOrder: '{path}: must be greater than "from"',
  lessonStepFit: '{path}: "to" minus "from" must be a whole number of steps',
  lessonLabelCount: '{path}: needs one label per tick ({count})',
  lessonOutside: '{path}: must be from {min} to {max}',
  lessonTooFew: '{path}: needs at least {min}',
  lessonPair: '{path}: needs two items',
  lessonAxisRange: '{path}: must be two whole numbers, from -{max} to {max}, with 0 between them',
  lessonUnknownPoint: '{path}: must name two points by their labels',
  lessonUnsupportedBlock: '{path}: "{type}" is not supported, skipped',
  templateBadge: 'Template',
  useAsTemplate: 'Use as template',
  stopTemplate: 'Stop using as template',
  startCopy: 'Start a copy',
  editTemplate: 'Edit template',
  copyStarted: 'Copy of {name} started',
  templateOn: 'This board is now a template',
  templateOff: 'This board is no longer a template',
  pageSection: 'Paper',
  addPage: 'Add page',
  pages: 'Pages',
  previousPage: 'Previous page',
  nextPage: 'Next page',
  pageOf: 'Page {page} of {count}',
  pageFile: 'page {page}',
  pageActions: 'Page actions',
  duplicatePage: 'Duplicate page',
  movePageEarlier: 'Move earlier',
  movePageLater: 'Move later',
  deletePage: 'Delete page',
  deletePageQuestion: 'Delete page {page}? Its drawing will be lost.',
  pageDuplicated: 'Page {page} of {count} · duplicated',
  pageMoved: 'Moved to page {page}',
  pageDeleted: 'Page deleted',
  freeUpSpace: 'Free up space',
  freeUpSpaceHint: 'Removes Undo history from before each Clear, and images nothing uses anymore.',
  freeUpSpaceQuestion:
    "Remove Undo history from before each Clear, on all boards? This can't be undone.",
  spaceFreed: 'Freed {size}',
  spaceFreedNone: 'Nothing to free up',
  spaceFreeFailed: "Couldn't free up space",
  appearanceSection: 'Appearance',
  storageSection: 'Storage',
  pattern: 'Pattern',
  patternBlank: 'Blank',
  patternGrid: 'Grid',
  patternLined: 'Lined',
  patternDotted: 'Dotted',
  spacing: 'Spacing',
  spacingSmall: 'Small',
  spacingMedium: 'Medium',
  spacingLarge: 'Large',
  paperColor: 'Color',
  colorAuto: 'Auto (theme)',
  colorWhite: 'White',
  colorCream: 'Cream',
  colorGreen: 'Green chalkboard',
  colorBlack: 'Blackboard',
  theme: 'Theme',
  themeSystem: 'System',
  themeLight: 'Light',
  themeDark: 'Dark',
  storageUsage: 'Using {used} of {quota} on this device',
  storageBoards: '{count} boards',
  storageBoardsOne: '1 board',
  storagePersisted: 'Protected from automatic cleanup',
  storagePersist: 'Keep boards on this device',
  storagePersistHint: 'The browser may clear stored boards when space runs low.',
  storagePersistDenied: 'The browser did not allow it. Export boards to keep a copy.',
  storageDetailsUnavailable: 'Storage details are not available in this browser.',
  selectedObject: 'Selected object. Drag to move or use arrow keys; Delete removes.',
  objectSaveFailed: 'Could not save the change on this device. Keep this page open to retry.',
  shapes: 'Shapes',
  rectangle: 'Rectangle',
  ellipse: 'Ellipse',
  line: 'Line',
  arrow: 'Arrow',
  triangle: 'Triangle',
  speechBubble: 'Speech bubble',
  numberLine: 'Number line',
  axes: 'Axes',
  fill: 'Fill',
  fillWith: 'Fill: {color}',
  noFill: 'None',
  fillOutline: 'Outline',
  customColor: 'Custom…',
  fillStrength: 'Fill strength',
  fillLight: 'Light',
  fillSolid: 'Solid',
  shapeHint: 'Drag to draw · Shift for equal sides or 45° · Tap a shape to select',
  selectedShape: 'Selected shape · Drag to move · Handles resize · Round handles turn or reshape',
  rotateHint: 'Turn the shape · Sticks every 15° · Keys [ and ]',
  apexHint: 'Slide the top point · Left or right makes a right angle',
  shapeSaveFailed: 'Could not save shapes on this device. Keep this page open to retry.',
  text: 'Text',
  moveText: 'Move',
  editText: 'Edit',
  deleteText: 'Delete',
  duplicate: 'Duplicate',
  order: 'Order',
  bringToFront: 'Bring to front',
  bringForward: 'Bring forward',
  sendBackward: 'Send backward',
  sendToBack: 'Send to back',
  broughtToFront: 'Brought to front',
  broughtForward: 'Brought forward',
  sentBackward: 'Sent backward',
  sentToBack: 'Sent to back',
  alreadyInFront: 'Already in front',
  alreadyAtBack: 'Already at the back',
  objectDuplicated: 'Duplicated',
  objectsDuplicated: '{count} objects duplicated',
  objectCopied: 'Copied · Ctrl/⌘+V to paste',
  objectsCopied: '{count} objects copied · Ctrl/⌘+V to paste',
  objectCut: 'Cut · Ctrl/⌘+V to paste',
  objectsCut: '{count} objects cut · Ctrl/⌘+V to paste',
  objectPasted: 'Pasted',
  objectsPasted: '{count} objects pasted',
  pasteFailed: 'Could not paste the copied media. It may have been deleted.',
  doneText: 'Done',
  cancelText: 'Cancel',
  selectedText: 'Selected text. Use arrow keys to move; Enter to edit.',
  loadingText: 'Loading text editor…',
  editingText: 'Editing text · Ctrl/⌘+Enter to finish',
  textSaveFailed: 'Could not save text on this device. Keep this page open to retry.',
  textLoadFailed: 'Could not open the text editor. Select Text to retry.',

  // UI Controls
  pen: 'Pen',
  penTypes: 'Pen types',
  highlighter: 'Highlighter',
  laser: 'Laser',
  laserHint: 'Laser · The trail fades and nothing is saved',
  eraser: 'Eraser',
  undo: 'Undo',
  redo: 'Redo',
  size: 'Size',
  color: 'Color',
  hex: 'Hex',
  close: 'Close',
  clear: 'Clear',
  savePng: 'Save PNG',
  hand: 'Hand',
  navigation: 'Board navigation',
  navigationHint: 'Drag with Hand to move. Use two fingers to move or zoom.',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  resetZoom: 'Reset zoom to 100%',
  fitDrawing: 'Fit drawing',
  downloadedPngReduced: 'Downloaded PNG · resolution reduced to fit the whole drawing',

  // Aria labels
  presetColors: 'Preset colors',
  moreColors: 'More colors',
  changeLanguage: 'Change language',

  // Color names
  graphite: 'Graphite',
  slate: 'Slate',
  blue: 'Blue',
  green: 'Green',
  amber: 'Amber',
  rose: 'Rose',

  // Status messages
  ready: 'Ready',
  draftUpdated: 'Draft updated',
  cleared: 'Cleared',
  colorUpdated: 'Color updated',
  themeUpdated: 'Theme updated',
  preparingPng: 'Preparing PNG...',
  savePngFailed: 'Could not prepare the PNG',
  downloadedPng: 'Downloaded PNG',
  insertPdf: 'Insert PDF…',
  importingPdfPage: 'Importing PDF · page {page} of {count}',
  pdfInserted: 'Inserted {count} pages from the PDF',
  pdfInsertedOne: 'Inserted 1 page from the PDF',
  pdfInsertedPartly: 'Inserted {count} of {total} PDF pages · a board holds up to {max} pages',
  pdfUnreadable: 'Could not read this PDF',
  pdfLocked: 'This PDF is password-protected',
  pdfTooLarge: 'PDF is too large (max 50 MB)',
  boardFull: 'A board holds up to {max} pages',
  savePdf: 'Save PDF',
  preparingPdf: 'Preparing PDF · page {page} of {count}',
  downloadedPdf: 'Downloaded PDF',
  downloadedPdfReduced: 'Downloaded PDF · resolution reduced on large pages',
  savePdfFailed: 'Could not prepare the PDF',
  fullScreen: 'Full screen',
  exitFullScreen: 'Exit full screen',
  backToFullScreen: 'Back to full screen',
  homeScreenTip: 'Tip: for full screen without accidental exits, tap Share → Add to Home Screen',
  lockBoard: 'Lock board',
  boardLocked: 'Board locked · press and hold Locked to unlock',
  lockedPill: 'Locked',
  holdToUnlock: 'Press and hold to unlock',
  boardUnlocked: 'Board unlocked',
  minimumZoomReached: 'Minimum zoom reached. Pan to see the rest of the drawing.',

  // File

  // Header/Brand
  brand: 'ZONI® Board',
  tagline: 'Simple local drawing board by ZONI',
  localOnly: 'Saved on this device only',
};

export type TranslationKey = keyof typeof english;
type TranslationDictionary = Record<TranslationKey, string>;

function isTranslationKey(key: string): key is TranslationKey {
  return Object.prototype.hasOwnProperty.call(english, key);
}

const translations = {
  en: english,
  es: {
    boards: 'Pizarras',
    boardDefaultName: 'Pizarra',
    boardName: 'Nombre de la pizarra',
    currentBoard: 'Pizarra actual',
    newBoard: 'Nueva pizarra',
    openBoards: 'Abrir pizarras…',
    renameBoard: 'Renombrar',
    deleteBoard: 'Eliminar pizarra',
    clearDrawing: 'Limpiar dibujo',
    exportBoard: 'Exportar pizarra',
    exportAllBoards: 'Exportar todas las pizarras',
    importBoards: 'Importar pizarras…',
    deleteBoardQuestion: '¿Eliminar «{name}» y su historial? Esta acción no se puede deshacer.',
    boardDeletedStatus: 'Pizarra eliminada',
    boardsExported: 'Pizarras editables exportadas con historial y archivos',
    boardsImported: 'Pizarras importadas como copias nuevas',
    boardConflict:
      'Esta pizarra cambió en otra pestaña. Expórtala para conservar los cambios sin guardar y recarga la página.',
    boardDeleted: 'Esta pizarra se eliminó en otra pestaña. Expórtala para conservar tus cambios.',
    invalidBoardName: 'Introduce un nombre de entre 1 y 100 caracteres.',
    invalidArchive: 'El archivo está incompleto o dañado. No se importó ninguna pizarra.',
    unsupportedArchive: 'Este archivo no es una pizarra ZONI compatible.',
    archiveMissingMedia:
      'Faltan archivos de esta pizarra. No se pudo crear una exportación completa.',
    archiveTooLarge: 'La copia es demasiado grande. Exporta las pizarras por separado.',
    storageUnavailable:
      'El almacenamiento local no está disponible. Puedes dibujar y exportar esta pizarra; no se pudieron abrir las guardadas.',
    invalidLibrary: 'No se pudo leer la biblioteca. Los datos guardados no se han reemplazado.',
    invalidBoard: 'No se pudo leer la pizarra. Los datos guardados no se han reemplazado.',
    boardSaveFailed:
      'No se pudo guardar la pizarra. Mantenla abierta o expórtala para conservar los cambios.',
    boardOperationFailed:
      'No se pudo completar la operación. Las pizarras existentes no se han reemplazado.',
    addObject: 'Añadir objeto',
    image: 'Imagen',
    table: 'Tabla',
    video: 'Vídeo',
    tableRows: 'Filas',
    tableColumns: 'Columnas',
    insertObject: 'Insertar',
    playVideo: 'Reproducir vídeo',
    chooseVideoFile: 'Elegir archivo de vídeo',
    videoUrl: 'URL de YouTube o Vimeo',
    videoHint: 'MP4 o WebM de hasta 100 MiB, o un enlace de YouTube/Vimeo.',
    onlineVideoHint: 'Se necesita conexión a internet para reproducir este vídeo.',
    invalidVideoUrl: 'Introduce una URL HTTPS válida de un vídeo de YouTube o Vimeo.',
    importingMedia: 'Guardando el archivo en este dispositivo…',
    oneFileAtATime: 'Arrastra una imagen o un vídeo a la vez.',
    unsupportedMedia:
      'No se pudo abrir el archivo. Elige PNG, JPEG, WebP o un vídeo compatible con este navegador (MP4/WebM).',
    imageTooLarge: 'Elige una imagen de menos de 10 MiB.',
    videoTooLarge: 'Elige un vídeo de menos de 100 MiB.',
    assetStorageFailed:
      'No se pudo guardar el archivo. Se necesita espacio disponible en el almacenamiento local del navegador.',
    missingImage: 'Imagen no disponible',
    missingMedia: 'Este archivo no está disponible en el dispositivo.',
    tableLoadFailed: 'No se pudo abrir el editor de tablas. Inténtalo de nuevo.',
    invalidTable: 'No se pudo guardar la tabla. Usa una tabla rectangular con celdas de texto.',
    tableLimits: 'Edita dentro de esta tabla. Se admiten hasta 50 filas y 20 columnas.',
    select: 'Seleccionar',
    selectHint: 'Toca para seleccionar · Arrastra para mover · Supr para eliminar',
    selectModes: 'Modos de selección',
    selectOne: 'Seleccionar uno',
    boxSelect: 'Rectángulo',
    lassoSelect: 'Lazo',
    boxSelectHint: 'Arrastra un rectángulo alrededor · Arrastra la selección para moverla',
    lassoSelectHint: 'Dibuja un lazo alrededor · Arrastra la selección para moverla',
    objectsSelected: '{count} objetos seleccionados · Arrastra para mover · Supr los elimina',
    settings: 'Ajustes',
    settingsMenu: 'Ajustes…',
    boardLabel: 'Pizarra',
    currentBadge: 'Actual',
    importLesson: 'Importar lección…',
    importLessonTitle: 'Importar una lección',
    importLessonHelp:
      'Pide a tu chatbot (ChatGPT, Claude, Gemini…) que lea board.zoni.edu/ai y cree una lección; luego pega aquí su respuesta.',
    copyPrompt: 'Copiar indicación',
    copyInstructions: 'Copiar instrucciones',
    copied: 'Copiado',
    lessonPrompt: 'Lee https://board.zoni.edu/ai y crea una lección sobre: ',
    pasteLessonHere: 'Pega aquí la respuesta del chatbot',
    lessonText: 'Lección de tu chatbot',
    chooseFile: 'Elegir archivo…',
    saveAsTemplate: 'Guardar como plantilla',
    importText: 'Importar',
    copyProblems: 'Copiar problemas',
    lessonProblems: 'La lección tiene problemas. Cópialos y pégalos en tu chatbot:',
    lessonFixRequest: 'Corrige estos problemas de la lección y envía la lección completa otra vez:',
    lessonImported: 'Lección importada: {name}',
    lessonNotices:
      'Algunas partes necesitan atención. Importa de todos modos, o pide a tu chatbot que las corrija:',
    importAnyway: 'Importar de todos modos',
    lessonLongPage: '{path}: página larga, conviene dividirla',
    invalidLesson: 'No se pudo importar esta lección',
    lessonTooLarge: 'El texto es demasiado largo (máx. {max} KB)',
    lessonNotJson: 'Esto no es una lección: no hay JSON válido ({detail})',
    lessonWrongFormat: '{path}: debe ser "{format}"',
    lessonNewerVersion: 'Esta lección se hizo para una versión más nueva de Zoni Board',
    lessonMissing: '{path}: falta',
    lessonEmpty: '{path}: vacío',
    lessonNotObject: '{path}: debe ser un objeto',
    lessonNotText: '{path}: debe ser texto',
    lessonNotNumber: '{path}: debe ser un número',
    lessonNotList: '{path}: debe ser una lista',
    lessonTooLong: '{path}: demasiado largo (máx. {max} caracteres)',
    lessonTooMany: '{path}: demasiados (máx. {max})',
    lessonBadChoice: '{path}: debe ser uno de {choices}',
    lessonBadRange: '{path}: debe ser un número entero de {min} a {max}',
    lessonBadOrder: '{path}: debe ser mayor que "from"',
    lessonStepFit: '{path}: "to" menos "from" debe ser un número entero de pasos',
    lessonLabelCount: '{path}: necesita una etiqueta por marca ({count})',
    lessonOutside: '{path}: debe estar entre {min} y {max}',
    lessonTooFew: '{path}: necesita al menos {min}',
    lessonPair: '{path}: necesita dos elementos',
    lessonAxisRange:
      '{path}: deben ser dos números enteros, de -{max} a {max}, con el 0 entre ellos',
    lessonUnknownPoint: '{path}: debe nombrar dos puntos por sus etiquetas',
    lessonUnsupportedBlock: '{path}: "{type}" no es compatible, se omitió',
    templateBadge: 'Plantilla',
    useAsTemplate: 'Usar como plantilla',
    stopTemplate: 'Dejar de usar como plantilla',
    startCopy: 'Empezar una copia',
    editTemplate: 'Editar plantilla',
    copyStarted: 'Copia de {name} iniciada',
    templateOn: 'Esta pizarra ahora es una plantilla',
    templateOff: 'Esta pizarra ya no es una plantilla',
    pageSection: 'Papel',
    addPage: 'Añadir página',
    pages: 'Páginas',
    previousPage: 'Página anterior',
    nextPage: 'Página siguiente',
    pageOf: 'Página {page} de {count}',
    pageFile: 'página {page}',
    pageActions: 'Acciones de página',
    duplicatePage: 'Duplicar página',
    movePageEarlier: 'Mover antes',
    movePageLater: 'Mover después',
    deletePage: 'Eliminar página',
    deletePageQuestion: '¿Eliminar la página {page}? Se perderá su dibujo.',
    pageDuplicated: 'Página {page} de {count} · duplicada',
    pageMoved: 'Movida a la página {page}',
    pageDeleted: 'Página eliminada',
    freeUpSpace: 'Liberar espacio',
    freeUpSpaceHint:
      'Elimina el historial de Deshacer anterior a cada Borrado y las imágenes que ya no se usan.',
    freeUpSpaceQuestion:
      '¿Eliminar el historial de Deshacer anterior a cada Borrado en todas las pizarras? No se puede deshacer.',
    spaceFreed: 'Se liberaron {size}',
    spaceFreedNone: 'No hay nada que liberar',
    spaceFreeFailed: 'No se pudo liberar espacio',
    appearanceSection: 'Apariencia',
    storageSection: 'Almacenamiento',
    pattern: 'Fondo',
    patternBlank: 'Liso',
    patternGrid: 'Cuadrícula',
    patternLined: 'Rayado',
    patternDotted: 'Puntos',
    spacing: 'Espaciado',
    spacingSmall: 'Pequeño',
    spacingMedium: 'Mediano',
    spacingLarge: 'Grande',
    paperColor: 'Color',
    colorAuto: 'Automático (tema)',
    colorWhite: 'Blanco',
    colorCream: 'Crema',
    colorGreen: 'Pizarra verde',
    colorBlack: 'Pizarra negra',
    theme: 'Tema',
    themeSystem: 'Sistema',
    themeLight: 'Claro',
    themeDark: 'Oscuro',
    storageUsage: 'Usando {used} de {quota} en este dispositivo',
    storageBoards: '{count} pizarras',
    storageBoardsOne: '1 pizarra',
    storagePersisted: 'Protegido contra la limpieza automática',
    storagePersist: 'Conservar las pizarras en este dispositivo',
    storagePersistHint: 'El navegador puede borrar las pizarras guardadas si falta espacio.',
    storagePersistDenied:
      'El navegador no lo permitió. Exporta las pizarras para guardar una copia.',
    storageDetailsUnavailable:
      'Los detalles de almacenamiento no están disponibles en este navegador.',
    selectedObject:
      'Objeto seleccionado. Arrastra o usa las flechas para mover; Supr para eliminar.',
    objectSaveFailed: 'No se pudo guardar el cambio. Mantén esta página abierta para reintentar.',
    shapes: 'Formas',
    rectangle: 'Rectángulo',
    ellipse: 'Elipse',
    line: 'Línea',
    arrow: 'Flecha',
    triangle: 'Triángulo',
    speechBubble: 'Bocadillo',
    numberLine: 'Recta numérica',
    axes: 'Ejes',
    fill: 'Relleno',
    fillWith: 'Relleno: {color}',
    noFill: 'Sin relleno',
    fillOutline: 'Contorno',
    customColor: 'Personalizado…',
    fillStrength: 'Intensidad del relleno',
    fillLight: 'Claro',
    fillSolid: 'Sólido',
    shapeHint: 'Arrastra para dibujar · Mayús para lados iguales o 45° · Toca para seleccionar',
    selectedShape:
      'Forma seleccionada · Arrastra para mover · Controles para redimensionar; los redondos giran o cambian la forma',
    rotateHint: 'Gira la forma · Se ajusta cada 15° · Teclas [ y ]',
    apexHint: 'Desliza la punta · A la izquierda o derecha forma un ángulo recto',
    shapeSaveFailed:
      'No se pudieron guardar las formas. Mantén esta página abierta para reintentar.',
    text: 'Texto',
    moveText: 'Mover',
    editText: 'Editar',
    deleteText: 'Eliminar',
    duplicate: 'Duplicar',
    order: 'Orden',
    bringToFront: 'Traer al frente',
    bringForward: 'Traer adelante',
    sendBackward: 'Enviar atrás',
    sendToBack: 'Enviar al fondo',
    broughtToFront: 'Traído al frente',
    broughtForward: 'Traído adelante',
    sentBackward: 'Enviado atrás',
    sentToBack: 'Enviado al fondo',
    alreadyInFront: 'Ya está al frente',
    alreadyAtBack: 'Ya está al fondo',
    objectDuplicated: 'Duplicado',
    objectsDuplicated: '{count} objetos duplicados',
    objectCopied: 'Copiado · Ctrl/⌘+V para pegar',
    objectsCopied: '{count} objetos copiados · Ctrl/⌘+V para pegar',
    objectCut: 'Cortado · Ctrl/⌘+V para pegar',
    objectsCut: '{count} objetos cortados · Ctrl/⌘+V para pegar',
    objectPasted: 'Pegado',
    objectsPasted: '{count} objetos pegados',
    pasteFailed: 'No se pudo pegar el contenido copiado. Puede que se haya eliminado.',
    doneText: 'Listo',
    cancelText: 'Cancelar',
    selectedText: 'Texto seleccionado. Usa las flechas para mover; Intro para editar.',
    loadingText: 'Cargando editor de texto…',
    editingText: 'Editando texto · Ctrl/⌘+Intro para terminar',
    textSaveFailed: 'No se pudo guardar el texto. Mantén esta página abierta para reintentar.',
    textLoadFailed: 'No se pudo abrir el editor. Selecciona Texto para reintentar.',

    // UI Controls
    pen: 'Lápiz',
    penTypes: 'Tipos de lápiz',
    highlighter: 'Resaltador',
    laser: 'Láser',
    laserHint: 'Láser · El trazo se desvanece y no se guarda',
    eraser: 'Borrador',
    undo: 'Deshacer',
    redo: 'Rehacer',
    size: 'Tamaño',
    color: 'Color',
    hex: 'Hex',
    close: 'Cerrar',
    clear: 'Limpiar',
    savePng: 'Guardar PNG',
    hand: 'Mano',
    navigation: 'Navegación de la pizarra',
    navigationHint: 'Arrastra con Mano para mover. Usa dos dedos para mover o ampliar.',
    zoomIn: 'Acercar',
    zoomOut: 'Alejar',
    resetZoom: 'Restablecer zoom al 100%',
    fitDrawing: 'Ver todo el dibujo',
    downloadedPngReduced: 'PNG descargado · resolución reducida para incluir todo el dibujo',

    // Aria labels
    presetColors: 'Colores predefinidos',
    moreColors: 'Más colores',
    changeLanguage: 'Cambiar idioma',

    // Color names
    graphite: 'Grafito',
    slate: 'Pizarra',
    blue: 'Azul',
    green: 'Verde',
    amber: 'Ámbar',
    rose: 'Rosa',

    // Status messages
    ready: 'Listo',
    draftUpdated: 'Borrador actualizado',
    cleared: 'Limpiado',
    colorUpdated: 'Color actualizado',
    themeUpdated: 'Tema actualizado',
    preparingPng: 'Preparando PNG...',
    savePngFailed: 'No se pudo preparar el PNG',
    downloadedPng: 'PNG descargado',
    insertPdf: 'Insertar PDF…',
    importingPdfPage: 'Importando PDF · página {page} de {count}',
    pdfInserted: 'Se insertaron {count} páginas del PDF',
    pdfInsertedOne: 'Se insertó 1 página del PDF',
    pdfInsertedPartly:
      'Se insertaron {count} de {total} páginas del PDF · una pizarra admite hasta {max} páginas',
    pdfUnreadable: 'No se pudo leer este PDF',
    pdfLocked: 'Este PDF está protegido con contraseña',
    pdfTooLarge: 'El PDF es demasiado grande (máx. 50 MB)',
    boardFull: 'Una pizarra admite hasta {max} páginas',
    savePdf: 'Guardar PDF',
    preparingPdf: 'Preparando PDF · página {page} de {count}',
    downloadedPdf: 'PDF descargado',
    downloadedPdfReduced: 'PDF descargado · resolución reducida en las páginas grandes',
    savePdfFailed: 'No se pudo preparar el PDF',
    fullScreen: 'Pantalla completa',
    exitFullScreen: 'Salir de pantalla completa',
    backToFullScreen: 'Volver a pantalla completa',
    homeScreenTip:
      'Consejo: para pantalla completa sin salidas accidentales, toca Compartir → Añadir a pantalla de inicio',
    lockBoard: 'Bloquear pizarra',
    boardLocked: 'Pizarra bloqueada · mantén pulsado Bloqueada para desbloquear',
    lockedPill: 'Bloqueada',
    holdToUnlock: 'Mantén pulsado para desbloquear',
    boardUnlocked: 'Pizarra desbloqueada',
    minimumZoomReached: 'Zoom mínimo alcanzado. Desplázate para ver el resto del dibujo.',

    // File

    // Header/Brand
    brand: 'ZONI® Board',
    tagline: 'Pizarra local simple de ZONI',
    localOnly: 'Guardado solo en este dispositivo',
  },
} satisfies Record<Language, TranslationDictionary>;

const LANG_KEY = 'vatio_board_lang';

const storedLang = loadText(LANG_KEY, null);
function isLanguage(value: unknown): value is Language {
  return value === 'en' || value === 'es';
}

const detectedLang: Language = isLanguage(storedLang)
  ? storedLang
  : isLanguage(window.__lang)
    ? window.__lang
    : navigator.language?.startsWith('es')
      ? 'es'
      : 'en';

// Current language (can be changed later for manual switching)
let currentLang: Language = detectedLang;

/**
 * Get translation by key
 * @param {string} key - Translation key
 * @returns {string} - Translated string or key if not found
 */
export function t(key: string, params?: Record<string, string | number>): string {
  return translate(currentLang, key, params);
}
/** Like `t`, in a given language: e.g. English text meant for a chatbot. */
export function translate(
  lang: Language,
  key: string,
  params?: Record<string, string | number>
): string {
  const text = isTranslationKey(key) ? (translations[lang][key] ?? english[key]) : key;
  if (!params) return text;

  return text.replace(/\{(\w+)\}/g, (match, token) => {
    if (Object.prototype.hasOwnProperty.call(params, token)) {
      return String(params[token]);
    }
    return match;
  });
}

/**
 * Get current language
 * @returns {string} - Current language code ('en' or 'es')
 */
export function getLang(): Language {
  return currentLang;
}

/**
 * Set language manually and persist to localStorage
 * @param {string} lang - Language code ('en' or 'es')
 */
export function setLang(lang: string): void {
  if (isLanguage(lang)) {
    currentLang = lang;
    saveText(LANG_KEY, lang);
    document.documentElement.lang = lang;
  }
}

/**
 * Toggle between 'en' and 'es', persist, and re-apply translations
 * @returns {string} - New language code
 */
export function toggleLang(): Language {
  const newLang = currentLang === 'en' ? 'es' : 'en';
  setLang(newLang);
  applyTranslations();
  document.dispatchEvent(new CustomEvent('i18n:change', { detail: { lang: newLang } }));
  return newLang;
}

/**
 * Apply translations to DOM elements with data-i18n attribute
 */
export function applyTranslations(): void {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key !== null) el.textContent = t(key);
  });

  document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    const key = el.getAttribute('data-i18n-aria');
    if (key !== null) el.setAttribute('aria-label', t(key));
  });

  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.getAttribute('data-i18n-title');
    if (key !== null) el.setAttribute('title', t(key));
  });

  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key !== null) el.setAttribute('placeholder', t(key));
  });
}

export { translations, detectedLang };
