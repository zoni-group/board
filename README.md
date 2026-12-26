# ZONI® Board

ZONI® Board is a full-screen local drawing board by [ZONI](https://zoni.edu), deployed at https://board.zoni.edu.
It is optimized for touch screens, with pen/eraser tools, editable rich text, pan and zoom, brush size control, color presets, local autosave, and PNG downloads.

- Production site: https://board.zoni.edu
- Repository: https://github.com/zoni-group/board
- Creator: Oscar Perez | ZONI

## App

`index.html` loads the board from [`src/board/board.ts`](src/board/board.ts).

What it does:

- full-screen drawing canvas with pen types (pen, see-through highlighter, fading laser pointer) and an eraser; with a stylus (Apple Pencil, Surface Pen, whiteboard pens) the pen follows pressure, thinner when light and thicker when firm
- brush size control (while the eraser is selected, the same slider sets the eraser's own, larger size), preset swatches, and an `iro` color picker
- editable, movable text blocks with selected-word formatting
- images, formatted tables, and video cards through the Text button's **Add object** picker
- undo, redo, clear, PNG download, and PDF import/export (one board page per PDF page)
- multiple named boards with local autosave in IndexedDB and portable `.zoniboard` backups
- AI lessons: a teacher's own chatbot writes a lesson from the instructions at `/ai`, and
  **Import lesson…** lays it out as a new board, at no AI cost to Zoni
- per-board paper (blank, grid, lined, dotted; paper colors), a Light/Dark/System theme choice, and
  storage details in **Settings**
- English/Spanish language toggle

## Stack

- Vite 7 single-page build
- Vanilla TypeScript ES modules with strict type checking
- LESS for styling
- `@jaames/iro` for the color picker
- Lazy-loaded `@notectl/core` for rich text editing
- Vitest + jsdom for unit and smoke tests; Playwright for Chromium/WebKit browser tests
- ESLint + Prettier for code quality

## Project Layout

```txt
.
├─ index.html
├─ build/          # offline service worker plugin, /ai page generator, lesson checker
├─ public/
│  ├─ ai/           # /ai: lesson instructions for chatbots (generated from llms.txt)
│  ├─ img/
│  ├─ lesson-format/ # JSON Schema of the lesson format
│  └─ llms.txt      # the same instructions as plain text
├─ samples/lessons/ # example lessons to import
├─ src/
│  ├─ board/
│  ├─ lesson/       # lesson format parser, layout and checker
│  ├─ shared/
│  ├─ styles/
│  ├─ i18n.ts
│  └─ icons.ts
├─ test/
│  ├─ helpers/
│  ├─ setup/
│  ├─ smoke/
│  └─ unit/
├─ tsconfig.json
├─ vite.config.js
└─ vitest.config.js
```

## Getting Started

### Requirements

- Node.js `>=24`
- npm

### Install

```bash
npm install
```

### Start The Dev Server

```bash
npm run dev
```

Local development runs at:

- `http://localhost:5174/`

## Scripts

- `npm run dev`: runs Vite locally
- `npm run typecheck`: checks all application TypeScript without emitting files
- `npm run docs:ai`: regenerates `public/ai/index.html` from `public/llms.txt`
- `npm run check:lesson -- lesson.json`: checks a lesson file like **Import lesson…** does
- `npm run build`: checks types, then creates a production build
- `npm run preview`: serves the built app locally
- `npm run lint`: runs ESLint
- `npm run lint:fix`: runs ESLint with autofix
- `npm run format`: formats the repo with Prettier
- `npm run format:check`: checks formatting without writing changes
- `npm test`: runs the full Vitest suite
- `npm run test:watch`: runs Vitest in watch mode
- `npm run test:unit`: runs unit tests under `test/unit`
- `npm run test:smoke`: runs smoke tests under `test/smoke`
- `npm run test:e2e`: runs desktop Chromium, desktop WebKit, and mobile WebKit tests
- `npm run test:e2e:offline`: builds, then checks offline loading and editing in Chromium

For browser tests, first run `npx playwright install --with-deps chromium webkit`.

## TypeScript Foundation

Application modules use strict TypeScript; tests and build configs remain JavaScript.
Vite bundles the application, while `npm run typecheck` checks types. Production builds,
including CI and deployment, run the type check before bundling.

`src/board/model.ts` defines the shared drawing commands, snapshots, validation, and cloning.
Storage reads are treated as unknown until validated against the single current format.
The initial library uses version 1; prototype storage is ignored. There are no legacy readers,
migrations, or saved-generation chains.
Each pen stroke receives a stable identity, including strokes in redo history. Small edit commands
record translation and style changes without duplicating or rewriting the original points.

New command types must be handled explicitly in cloning and rendering. Keep drawing points
in board coordinates (CSS pixels at 100% zoom): zoom transforms input and rendering rather
than rewrite saved points. TypeScript dependencies are development-only; drawing and storage
remain local to the browser.

## Pen Types

The Pen button doubles as the pen-type menu, so the toolbar keeps its size. The first tap selects
the pen with its last type. Tapping the active Pen again opens **Pen**, **Highlighter**, and
**Laser**. Escape or a tap outside closes the menu. The button shows the current type, and the
choice is remembered on this device.

- **Pen:** regular ink, unchanged.
- **Highlighter:** a see-through marker for text, images, tables, and worksheets. Like anything
  new, a highlight goes on top of the stack, and it stays see-through so marked content stays
  readable (see [Stacking order](#stacking-order)). Highlights keep their bright
  color instead of the pen's contrast adjustment. Pen and Highlighter each remember their own
  color and size (the highlighter starts amber at 18). Highlights select, move, restyle, erase,
  undo, autosave, and export like any other stroke. On a stroke, only `pen: "highlighter"` is
  stored. Strokes without it are regular ink, so existing boards and `.zoniboard` files need no
  migration.
- **Laser:** a glowing red trail for pointing during explanations. Its width is fixed on screen.
  The trail fades about one second after lifting, and older parts disappear while pointing. It
  is drawn on its own overlay and never creates a board command. Undo, autosave, and PNG export
  never see it. A second finger cancels it, like any unfinished stroke.

## Selecting and Editing Objects

Choose **Select** (the pointer beside Hand), or press **V** with the board focused. Click or tap
one pen stroke, text block, shape, image, table, or video card to select it. Drag the object to move it; clicking empty
space deselects. A tap picks the object that shows on top (see [Stacking order](#stacking-order)).
Each pen-down/up gesture is one object; freehand drawings with several
strokes are edited one stroke at a time.

Every selected object shows a **Move** grip in its action bar: pen strokes, shapes, text, images,
video cards and tables. Drag it to move the object; it helps with thin ink, lines and small shapes
that are hard to grab, and with text, tables and videos, where a tap or double-click edits.

Use **Delete** or Delete/Backspace to remove the selected object. **Done** or Escape deselects;
Escape during movement or resizing cancels that unfinished change. Arrow keys move by one board
unit; Shift moves by ten. Existing shape handles and Shift/Alt+arrow resizing work in Select too.
Selection itself and clicks without movement do not add undo entries. **Clear** still removes the
whole board, with undo available.

The existing color picker and width slider change a selected pen stroke or shape without leaving
Select. A continuous adjustment commits one undoable edit. For text, choose **Edit**, press Enter,
or double-click to use the existing rich-text editor. The brush controls are disabled for text in
Select; text formatting stays in its editor. Finishing or cancelling the editor returns to Select.
The editor opens in place: the text shows at its board position and size at any zoom, over the
paper and anything beneath it, inside a thin dashed outline, so what you type is what stays.

Partial erasing stays with each pen stroke when it moves. Erasing after movement also follows the
stroke on later moves; other strokes are not affected by that object's masks. Picking tests nearby
visible ink, so an erased gap does not select an invisible stroke. Fully erased ink can remain in
history until Clear; Fit bounds remain conservative, as with the existing pixel eraser.

Text's Move/Edit shortcuts and Shapes' drawing/editing interactions remain available through the
same selection controller. Two-finger navigation cancels unfinished object movement, including
movement begun with Text's Move handle. Stylus palm rejection, fixed-size controls, local saving,
undo/redo, Fit and whole-board PNG export apply to all object edits. Selection outlines and handles
are temporary and never saved or exported.

### Stacking order

Every object (pen strokes, highlights, shapes, text, images, tables and video cards) sits in one
shared stack, and anything new goes on top. To change it, select an object or a group and choose
**Order** in the selection bar:

- **Bring to front** / **Send to back** put the selection above or below everything else.
- **Bring forward** / **Send backward** move it past the next object it overlaps, so each step
  shows. Items that would change nothing are disabled.
- Shortcuts: Ctrl/⌘+] and Ctrl/⌘+[ step forward and backward; add Shift for front and back. They
  go by key position, so they also work on keyboards where the brackets need another key.
- A group keeps its own order inside. Each change is one undo step and keeps the selection.

Taps, Box and Lasso, the screen, PNG and PDF exports all follow the same stack. Each object
stores its place in an optional `z` number (on pen strokes, shapes, text and content; a reorder
of a stroke is a `stroke-edit` with `z`). Objects saved before stacking have no `z` and keep the
old fixed layers, from the bottom up: images, tables and videos, highlights, ink, shapes, text,
all below newer objects, so existing boards look the same. The first reorder on such a page
numbers all its objects once, in the same undo step. Older app versions ignore `z` and show the
old layers.

### Duplicate, copy and paste

**Duplicate** in the selection bar (or Ctrl/⌘+D) places a copy of the selected object or group
24 board units below and to the right, and selects it, so it can be dragged straight away; repeat
to cascade more copies. There are no other new buttons. With the keyboard:

- **Ctrl/⌘+C** copies the selection and **Ctrl/⌘+X** cuts it (the delete is one undoable step).
- **Ctrl/⌘+V** pastes and selects the copies. On the page it came from, while that spot is in
  view, each paste lands one step further along (the first paste after a cut lands in place).
  On another page or board, the copies are centred in the view.
- Each duplicate, cut or paste is one undo step. The shortcuts do nothing while a text editor or
  other field has focus (it keeps its own copy and paste), or while the board is locked.

Copies keep everything: fill, pen pressure, rich text, table cells and partly erased ink (the
copied stroke carries its erased parts in an optional `erasures` field, which older app versions
ignore and draw the whole stroke). Number lines and axes on grid paper copy in whole grid steps,
so they stay on the grid.

Copied objects stay in this browser tab, so they paste on any page or board but not into another
tab or app. Images and device videos are stored per board, so pasting one into another board
first stores its own copy of the media there. Copying on the board replaces what the system
clipboard held, so an image copied in another app afterwards pastes as an image, as before.

### Select modes: Select one, Box, Lasso

Tapping the active **Select** button opens its modes, the same way the Pen button opens pen types.
The menu opens above the navigation strip, the button shows the current mode, and the choice is
remembered on this device.

- **Select one** (default) is the behavior described above. Dragging on empty space only
  clears the selection.
- **Box** drags a dashed rectangle on empty space, and **Lasso** draws a freeform loop. A stroke
  is caught when at least 75% of its points are inside, so a loose loop still catches a whole
  handwritten word. Shapes, text, and media are caught when their center and at least three
  corners are inside.
- Catching one object makes a normal single selection with its handles and actions. Catching
  two or more makes a **group** with one outline and **Duplicate**/**Delete**/**Done** actions. An empty or
  tiny region clears the selection. Tapping an object still selects only that object in every
  mode.
- Drag inside a group's outline, or use the arrow keys (Shift: ten units), to move every member.
  Delete/Backspace removes them, and Escape clears the selection or cancels an unfinished move or
  region. The color and size controls restyle every stroke and shape in the group. They stay
  disabled when the group holds only text and media.
- Each group move, delete, or restyle is a single `batch` command, so one Undo reverts it.
  Batches contain ordinary object commands, are never nested, and never contain Clear.
  `expandCommands` in `model.ts` is the only reader that needs to know about them. Same-kind
  deletes are stored as one plain delete command.
- A second finger, pan, or zoom cancels an unfinished region or group move. Switching tools
  clears the group.

Resizing or rotating a group, Shift-tap to add objects, pen/text geometry
resizing, rotation, and new fill/opacity attributes are outside this version's scope. No remote
storage is added.

## Images, Tables, and Videos

The former Text button is now **Add object**, with four choices: **Text**, **Image**, **Table**,
and **Video**. Shapes retain their separate button. The object button displays the last choice;
opening it always shows all four options.

- **Image:** choose PNG, JPEG, or WebP (up to 10 MiB), drop one file onto the board, or paste an
  image while the board has focus. Images larger than 4096 pixels on their longest side are
  reduced before saving. Images preserve their proportions when resized with selection handles.
- **Table:** choose an initial row/column count (3 × 3 by default). The lazy-loaded notectl editor
  supports bold/italic text, sizes, colors, highlights, alignment, row/column insertion and deletion,
  border colors, column widths, and minimum row heights. Text wraps and rows grow to fit. Use
  **Done** or Ctrl/⌘+Enter to save one board operation, or **Cancel**/Escape to discard the session.
  Edit a selected table with **Edit**, Enter, or double-click. Tables support up to 50 rows and
  20 columns; merged/nested cells, formulas, and media inside cells are outside this version.
- **Video:** import MP4/WebM (up to 100 MiB, depending on browser codec support), or enter an HTTPS
  YouTube/Vimeo video URL. Select the card and choose **Play video**, press Enter, or double-click
  to open a focused player. Playback uses native controls or the provider's player. Closing the
  player stops playback. Hosted videos require a connection; provider requests start only when
  the player is opened. No remote thumbnails or metadata are fetched during insertion.

Images and videos live in the library's IndexedDB asset store and belong to their board. Binary
media never enters command history or `localStorage`; commands contain asset IDs and metadata.
Asset saving must complete before insertion. Imports report unavailable/full storage without
adding broken objects. Clear retains media for Undo/Redo; deleting a board removes its owned
media. Clearing browser site data removes the entire locally saved library.

Select moves and deletes all three object types. Images/video cards have corner resize handles;
table dimensions are adjusted in its editor. Erasing annotations preserves underlying media and
tables. Fit and PNG export include every object, including those beyond the current view. PNGs
contain image pixels, formatted tables, and video poster/title cards. Missing assets remain as
identifiable placeholders. Dialogs scroll internally and keep the navigation strip visible.

## Text Tool

Open **Add object** (the former Text button), choose **Text**, then click or tap the board to type. The editor supports selected-word bold,
italic, text color, highlighting, and font size, with alignment per paragraph. Highlight offers
yellow, green, blue, pink, and orange backgrounds; choose **None** to remove it. Select words
to highlight them, or choose a color at the caret to highlight text as you type. Highlighting
preserves other formatting and stays with the text when saved, recovered, or exported to PNG.
Enter adds a line; text auto-sizes
without wrapping. Pasted content is plain text. A system font keeps text independent of web fonts.

Use **Done**, Ctrl/Cmd+Enter, or click outside to finish. Escape cancels the edit (or closes an
open formatting popup first). While editing, undo/redo operates inside the editor. Finishing an
edit creates one board history entry. Unfinished drafts autosave locally and reopen after reload.

Click a block to select it, use **Edit** or double-click to re-edit, and drag **Move** to reposition.
Arrow keys move selected text by one pixel; Shift moves by ten. Delete removes the selected block.
The eraser removes whole text blocks; each gesture can be undone in one step. Text stays above
freehand drawing and is included in PNG exports; controls and selection outlines are excluded.

Only one editor is mounted at a time. The editor runtime loads when Text is first selected;
committed text uses a separate transparent canvas and a board-owned JSON format. No server,
external fonts, or collaboration service is required.

## Shapes Tool

Select **Shapes**, then choose **Rectangle**, **Ellipse**, **Line**, **Arrow**, **Triangle**,
**Speech bubble**, **Number line**, or **Axes**. Drag to draw with a live preview. Hold Shift for
equal sides (square, circle, even triangle or axes) or line angles in 45-degree increments. The
current color and width controls apply to new shapes. The speech bubble's tail points to the
bottom-left; number lines have arrowheads at both ends and even ticks; axes cross at the box's
center. Ticks carry no numbers, so teachers write their own.

On grid or dot paper (Settings → Paper), number lines and axes snap to the paper: their ends and
origin sit on grid points and every tick falls on a grid line or dot. A nearly level or upright
number line is drawn exactly level or upright. Moving or resizing them, by drag or arrow keys,
goes in whole grid steps, so they stay aligned. Each one keeps the spacing it was drawn with if
the paper changes later; redraw it to match a new spacing. On blank or lined paper they draw
freely with evenly spaced ticks.

### Fill

Closed shapes (rectangle, ellipse, triangle, speech bubble) can be filled. The **Fill** row at
the bottom of the Shapes picker sets the fill for the next shapes (remembered on this device;
**None** by default). A selected closed shape shows a **Fill** chip next to **Delete** to change
just that shape; each change is one undoable step. The chip opens a small palette:

- **None** removes the fill; **Outline** uses the outline color and follows it when it changes.
- The six preset colors, or **Custom…** for the device's own color picker.
- **Light** (see-through, so outlines and writing on top stay readable) or **Solid**.

Line, arrow, number line, and axes have no fill. Older app versions show fills as outlines and
skip the four newer shape kinds until they update.

### Turning shapes and right-angled triangles

A selected closed shape shows a filled round handle outside its top edge (its bottom edge when
there is no room above). Drag it to turn the shape around its centre; it sticks every 15 degrees, and
Shift allows only those stops. With the board focused, `[` and `]` turn by 15 degrees. A triangle
also has a round handle on its top point: slide it left or right, where it sticks at both ends for
a right angle and in the middle for two equal sides. Resizing a turned shape follows its own sides and
keeps the opposite corner still. Lines, arrows and number lines turn by dragging an end; axes stay
upright. Shapes store these as optional `rotation` (degrees) and `apex` (0 to 1) fields; older app
versions show such shapes upright with a centred point.

While Shapes is active, tap a shape to select it, drag its body to move it, and drag a corner
handle to resize a box shape (rectangle, ellipse, triangle, speech bubble, axes). Lines, arrows, and number lines have two endpoint handles; their direction
is preserved. Hold Shift while resizing for the same constraints. Change color or width to restyle
the selection. **Delete** removes it; **Done**, Escape, or changing tools dismisses the selection.
Choosing a shape kind also dismisses selection, so the next drag can draw inside or across
existing shapes. A tap selects an existing shape; a drag moves it once it is selected.
On the focused board, arrow keys move the selection by one board unit (Shift: ten);
Alt+arrows resize by moving its end corner/endpoint. Delete/Backspace removes it.

Each drawing, move, resize, or style gesture is one undoable edit. Clicks without a drag do not
create tiny shapes. Escape, pointer cancellation, capture loss, or a second touch cancels an
unfinished shape or transform. Two-finger pan/zoom and stylus palm rejection use the same routing
as freehand drawing. Handles and controls keep their screen size while shapes zoom with the board.

The eraser removes a whole shape when it touches the outline; crossing an empty interior alone
does not remove it, but touching a filled interior does. A single eraser gesture can remove several shapes and text blocks along with
ink, and undo restores them together. Shapes remain editable after local autosave and reload.
They render above freehand ink and below text, in shape creation order; editing retains that order.
Fit and whole-board PNG export include shapes and arrowheads, including offscreen content.
Selection outlines, handles, and previews are excluded from exports.

Shapes use the existing Canvas renderer and strict TypeScript command model, with no new runtime
dependencies. Their viewport-sized transparent layer avoids allocating a canvas as large as the
workspace. Grouping, rotation, fills, and connected diagram editing are outside this tool's scope.

## Offline Use

After one online visit, the board opens and every tool works without a connection. This
includes the lazily loaded text, table and board-file editors. A build step
(`build/offline-plugin.js`) emits `/sw.js` from `src/offline/service-worker.js` and precaches
every built file plus the app icons. Boards and media were already stored locally. The pages
written for chatbots (`/ai/`, `/lesson-format/`) are not precached; `/llms.txt` is, so **Import
lesson…** can copy it offline.

- Updates are silent: a new deploy installs in the background and is used on the next launch
  or reload. The page is never reloaded mid-lesson. The previous version's cache is kept, so an
  older open page can still load its own chunks.
- Hosted YouTube/Vimeo videos still need a connection; local video files work offline.
- The service worker is only registered in production builds, never in `npm run dev`.
- Test locally with `npm run build && npm run preview`, or run `npm run test:e2e:offline`.
- To remove it from production, deploy a `sw.js` that calls `self.registration.unregister()`.

## Moving and Zooming

The workspace has no visible edges. Pan to reveal more space; drawing content moves and scales
while the tools stay at their normal screen size. The navigation strip stays in the lower-right corner:

- **Hand**: drag with a mouse or one finger to move the view. Choose a drawing tool to resume drawing.
- **− / +**: zoom out or in around the center. Zoom ranges from 50% to 400%, keeping the smallest brush at least one screen pixel wide.
- **Percentage**: reset to 100% while keeping the current center.
- **Fit drawing**: center the drawing with padding, between 50% and 100% zoom. If the entire drawing cannot fit at 50%, pan to see the rest. On an empty board it restores the initial view.

With a drawing tool selected, one finger draws or taps to place text. Two fingers move the view
and pinch to zoom. Adding a second finger cancels the unfinished touch stroke or eraser gesture;
the remaining finger cannot accidentally draw until all fingers lift. Touches are ignored while
a stylus is drawing.

On desktop, Space+drag or middle-button drag temporarily pans without changing tools. Wheel or
trackpad scrolling pans; Ctrl/Cmd+wheel or trackpad pinch zooms around the pointer. With the board
focused, use **+**, **−**, **0**, or **F** for zoom in, zoom out, 100%, or Fit. Arrow keys pan with
Hand selected (Shift moves farther). These shortcuts do not interrupt typing.

The last position and zoom save locally, separately from drawing history. Navigation does not
change undo/redo. Resizing preserves the view center; Clear preserves the current view.
Older saved views below 50% reopen at 50% while keeping their center.
The app fits the visible screen without page scrolling, including short landscape views and
the space remaining above a mobile keyboard. Navigation stays visible at its normal size;
long text and color/formatting popovers can scroll internally, with their actions kept reachable.
Text blocks move freely beyond the screen edges. Their editor stays at a readable screen size;
finishing an edit places the text back at the board's zoom level. Starting navigation finishes an
active text edit, except while composing text with an input method.

**Save PNG** includes the whole drawing, including offscreen content, with a 32-unit margin,
independently of the current zoom. It renders at one pixel per board unit and reduces resolution
uniformly above 4096 pixels per side or 8 megapixels; the status message reports this reduction.
The image keeps the board background, erasing, shapes, text, and highlighting. Conservative stroke bounds
can leave whitespace after pixel erasing. An empty drawing exports a viewport-sized blank image.

## Boards and Portable Backups

**Boards** replaces the separate Clear and Save PNG toolbar buttons. The primary toolbar has
seven buttons; navigation remains separate and visible.

- **New board** opens an automatically named blank board. **Open boards…** lists saved boards,
  most recently updated first. Open a board by name, rename it inline, or delete it after confirming
  its name. Deleting the last board creates a fresh blank one.
- The last active board reopens on startup. Each board keeps its own history, viewport, and text
  draft. Switching finishes text/table edits, cancels unfinished gestures/imports, and saves before
  replacing the open board. If saving fails, switching stops and the current work remains available.
- **Templates** keep a lesson clean for every class group. **Use as template** marks the open board
  as a master, shown by a **Template** badge next to its name in the menu, the status line, and
  **Open boards…**. Opening a template from the list, or choosing **Start a copy**, opens a new
  board named after it with today's date (for example "Fractions · 3 Dec"). The copy has the same
  pages, paper and media, without redo history, and the master stays unchanged. **Edit template**
  in the list opens the master itself; **Stop using as template** turns it back into an ordinary
  board. Exported templates stay templates when imported.
- **Clear drawing** is undoable. **Delete board** removes its history and media permanently after
  confirmation. These are separate operations.
- **Export board** downloads an editable `.zoniboard` file. **Export all boards** downloads a single
  library backup. Both include full Undo/Redo history, media referenced by earlier edits, and camera
  positions. Hosted videos remain provider links; no remote media is downloaded.
- **Import boards…** adds independent copies with new IDs, retaining the originals. Duplicate names
  receive numbered suffixes. After importing, the exported active board opens.
- **Import lesson…** turns a lesson written by a chatbot into a new board. See
  [AI Lessons](#ai-lessons).
- **Save PNG** exports the current board as an image named after the board. Editable exports keep
  objects and history; PNGs are flattened images.
- **Save PDF** exports every page of the board, in order, as one PDF named after the board. Each PDF
  page is the page's whole drawing, like Save PNG, at twice the resolution for print, and prints
  at the size it is drawn (96 board units per inch).

## AI Lessons

Teachers can prepare a lesson with the chatbot they already use (ChatGPT, Claude, Gemini,
Copilot…) and import it. The chatbot runs on the teacher's own account, so Zoni pays nothing
for AI, and the app sends nothing anywhere: it only reads the text the teacher pastes.

1. The teacher asks their chatbot: *"Read https://board.zoni.edu/ai and create a lesson about
   fractions for 4th grade."* (For a chatbot that cannot open links, **Copy instructions** in
   the import panel copies the full instructions to paste instead.)
2. The chatbot replies with the lesson in the `zoni-lesson` JSON format.
3. **Boards → Import lesson…**: paste the answer (or **Choose file…**) and **Import**. A new
   board opens, one board page per lesson page, saved as a template unless **Save as
   template** is cleared, so each class gets a fresh copy.

- **Format:** content only (pages of text, lists, tables, shapes, number lines, axes,
  writing spaces, dialogues, matching and ordering exercises, and fraction bars or arrays);
  the app decides every position and size, wrapping text to a 960-unit column
  in the board's fonts and preset colors (the variants for the theme it is imported in).
  Parsing (`src/lesson/lesson-format.ts`) tolerates code fences and text around the JSON,
  ignores unknown fields and skips unknown blocks; layout is in `src/lesson/lesson-layout.ts`.
  Every object then passes the same checks as any stored board.
- **Emphasis:** `**bold**`, `*italic*` and `==highlight==` inside text, list items, table cells
  and labels become formatted text the teacher can still edit (highlights use the editor's
  yellow, with dark ink in either theme).
- **Answer keys by the app:** practice is written as gaps (`She {{goes}} to school.`).
  Students see a blank line; the app writes the key (and the keys of matching and order
  exercises, which it shuffles the same way every time) on a last page titled
  `answersTitle` (default "Answers"), or on top of the lesson's own page with that title.
- **Language and maths:** a `dialogue` alternates speech bubbles left and right, one colour
  per speaker. Number lines take marked `points` and `jumps` (arcs drawn as pen strokes, so
  they are timelines too). Axes with `x`/`y` ranges are numbered, one grid cell per unit, with
  labelled `points` and `segments`. `parts` draws fraction bars at one shared width (a
  fraction wall) or arrays of grid cells. `"paper": "grid"` (or lined, dotted) sets the board's
  background, and numbered axes sit on its grid. All of it is ordinary board objects.
- **Fitted pages:** each page opens zoomed to fit the screen (100% at most, 50% at least),
  its top below the toolbar. Box shapes grow to hold their labels; tables have at most 12
  columns.
- **Problems** are listed in the panel with the JSON path of each field, and **Copy problems**
  copies them in English, ready to paste back to the chatbot. Lessons that would import with
  skipped parts or very long pages first list them, with **Import anyway**.
- **Lesson quality:** `llms.txt` asks chatbots for a goals page, a warm-up → present →
  practise → check path, short text, one idea per page, emoji as small pictures and gaps
  for practice, with tips for language (dialogues, matching, stress, IPA) and maths (grid
  paper, worked examples, Unicode symbols), and to state assumed age and level.
- **Checker for coding agents:** `npm run check:lesson -- lesson.json` (or `-` for standard
  input) runs the app's own parser and layout through Vite and prints the problems, notes
  and estimated page heights. Exit code 0: ready; 1: refused; 2: imports with notes.
- **Published instructions:** `public/llms.txt` is the single source. `public/ai/index.html`
  is generated from it (`npm run docs:ai`), and `public/lesson-format/v1.json` is the JSON
  Schema. Unit tests fail if the page, the schema's limits or the examples drift from what
  the parser accepts.
- Lessons written by AI can contain mistakes: teachers should review them before class.
- **Sample lessons** in `samples/lessons/` (ESL A1/A2/B1, maths, science, and one in
  Spanish) can be imported with **Choose file…** to try the feature. They follow the
  guidance in `llms.txt` (goals first, emphasis, emoji, gaps with a generated answer key)
  and use the new blocks, and a unit test keeps them valid. They are not published with the app.

## Pages

A board can hold a lesson as a series of pages. **Boards → Add page** adds a blank page after the
current one. Once a board has two or more pages, a small **‹ 2 / 5 ›** control appears at the
bottom left (one row above the zoom bar on phones); **PageUp**/**PageDown** also change pages, so
presenter clickers work. Tap the page number for the **Page menu**:

- **Add page** and **Duplicate page** insert after the current page and open it. A duplicate copies
  the drawing, its Undo history and the view.
- **Move earlier** / **Move later** swap the page with its neighbor.
- **Delete page** removes the page at once when it is empty and asks first when it has drawing or
  history. With one page left, the control hides again.

Each page has its own drawing, Undo history and view; the board name and paper are shared. Page
actions are not Undo steps. **Save PNG** exports the current page; **Save PDF** and board exports
include every page.

### PDF worksheets

**Boards → Insert PDF…**, or dropping a PDF on the board, turns each PDF page into a new board page
after the current one, with the PDF page as an image to write on. The progress panel shows the page
being read and can be cancelled; nothing is added until every page is ready. PDFs up to 50 MB are
accepted. When the board has room for fewer pages than the PDF has (a board holds up to 200), the
first pages that fit are inserted and the status line says so. Pages arrive as images, so their text
can't be selected or edited. Password-protected PDFs aren't supported. The PDF reader
([pdf.js](https://mozilla.github.io/pdf.js/)) loads only when first used and is cached for offline
use.

## Presenting

- **Full screen**: the last button in the zoom bar hides the browser bars on a projector or
  interactive whiteboard; press it again or Esc to leave. It is hidden where the browser can't go
  full screen, such as Safari on iPhone (adding the board to the Home Screen fills the screen
  instead).
- **Boards → Lock board** protects the board on a shared screen. The editing toolbar, the Board menu
  and the Page menu are replaced by a **Locked** pill. Moving, zooming, Fit, the page arrows,
  PageUp/PageDown and Full screen keep working; drawing, objects, Undo/Redo, Clear, paste and drop
  don't. **Press and hold Locked for a second** to unlock; a tap only shows a hint. The lock is
  kept on this device, so reloading the page doesn't unlock it.

## Settings

**Boards → Settings…** opens one panel; it adds no toolbar buttons. Every change applies at once.

- **Board:** rename the open board (Enter, leaving the field, or Done saves it).
- **Paper:** pattern (**Blank**, **Grid**, **Lined**, **Dotted**), spacing (**Small**, **Medium**,
  **Large**: 16, 32, 64 board units) and paper color (**Auto** follows the theme; **White**,
  **Cream**, **Green chalkboard**, **Blackboard**). The paper is saved per board, travels in
  `.zoniboard` exports, pans and zooms with the drawing, and is included in **Save PNG**. It is a
  board setting, not an Undo step. When zoomed out, lines thin out so they stay at least 8 px apart.
  On dark paper the ink presets switch to their light variants; ink contrast adapts as before.
- **Appearance:** **System**, **Light** or **Dark** for the whole app, remembered on this device.
- **Storage:** how much browser storage the app uses (`navigator.storage.estimate()`), the number
  of boards, and **Keep boards on this device**, which asks the browser not to clear the boards when
  space runs low (`navigator.storage.persist()`). Browsers decide whether to grant it; exporting
  remains the reliable backup. **Free up space** asks first, then removes the Undo history from
  before each page's last Clear and the Redo stacks on every board, deletes the images and videos
  nothing uses anymore, and reports how much space was freed. The drawings stay as they are.

Transfer a `.zoniboard` file to another computer/browser and choose Import boards there. Exports
are snapshots: later edits continue saving in the browser, so export again to update the file.
Import/export shows progress and can be cancelled. Invalid files, missing media, unsupported
versions, and storage failures leave existing boards intact. Unsaved in-memory work can still
be exported when local saving fails. Concurrent edits to the same board in another tab are
rejected; export unsaved work before reloading that tab.

The only new runtime package is lazy-loaded `fflate` for ZIP import/export. Version 1 archives use
uncompressed entries, binary assets, and SHA-256 payload checksums. They accept only the current
ZONI Board format, with a 32 MiB manifest limit and the classic ZIP size limit (under 4 GiB).
Large libraries can be exported one board at a time.

## Persistence Model

- One database, `zoni-board-library` version 1, has `boards`, `assets`, and `meta` stores.
- Each board document stores its metadata, drawing/redo commands, viewport, recoverable text
  draft, and paper background. The open page uses the flat drawing fields; boards with several
  pages also store the others in `pages` with `pageIndex` and are written as document version 2,
  while one-page boards keep the version 1 layout.
- Images and videos are separate `assets` records tagged with their board. A record stays while any
  page's Undo or Redo history refers to it, so Clear and Undo can always bring it back. A moment
  after a page is deleted, after new drawing replaces a Redo stack that held media, and when a
  board opens, the app deletes that board's media that no history refers to anymore. It decides
  from the saved board and never during a media insert. **Settings → Storage → Free up space**
  also frees media kept only by history from before a Clear. A missing or invalid background loads as blank paper with Auto color. The catalog lists board summaries without loading complete drawings.
- Atomic transactions update board documents and catalog entries together; a failed transaction
  preserves the last successful save. Imports publish boards and assets in one transaction.
- Each board has its own save queue and revision; stale or deleted-board writes are rejected.
- Media ownership makes deleting a board independent of other boards. Imported copies get their
  own media identities. Unreferenced media retained by an editing session is removed with its board.
- IndexedDB is required for durable board storage. `localStorage` holds only shared UI preferences
  such as language, theme, and ink color; there is no drawing fallback or compatibility layer.
- Prototype single-board databases and keys are ignored. Only the current library/archive format
  is supported; older or newer format versions are not converted.

## Automation

- [`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs `npm ci`, `npm run lint`, `npm test`, `npm run build`, and Playwright browser tests on pull requests and on pushes to branches other than `main`
- [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) runs on pushes to `main` or manual dispatch: it runs the same CI checks first and, only if they pass, builds `dist/` and deploys GitHub Pages
- both workflows use the Node version in [`.nvmrc`](.nvmrc)
- custom-domain deploys still require the repository's GitHub Pages custom domain setting and a DNS `CNAME` for `board.zoni.edu`
