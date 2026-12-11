# InputfieldCsvEditor changelog

## 119

- Added `csvToArray()` to `InputfieldCsvEditor.module`, for reading saved CSV text in
  templates or other PHP code.
  - By default the first non-blank row is used as headings and rows are returned as
    associative arrays.
  - `header => false` returns raw numeric rows including the heading row; `header => [...]`
    supplies custom keys.
  - Supports `separator`, `enclosure`, `escape`, `length`, `blanks`, `convert` and
    `uniqueHeaders` options.
  - Handles quoted commas/newlines, a UTF-8 BOM, blank lines, duplicate/empty headings and
    rows with extra columns.
- `renderTable()` now uses `csvToArray()` internally, so the two share the same CSV parser.
- README updated with usage examples and option notes.

## 118

- Added `renderTable()` for displaying saved CSV text as an escaped, read-only HTML table.

## 117

- Removed the per-field `libraryUrl` setting. The module now always loads the bundled
  patched `oi.csv.editor.js` and its paired stylesheet.
- This prevents accidentally loading an unpatched upstream build (which would reintroduce
  CSV-value XSS and remove the module's fixes/features), avoids JavaScript/CSS version
  mismatches, and removes an arbitrary-script URL from field settings. Any previously
  stored `libraryUrl` values are ignored.
- Updated the README with the rationale; custom library updates now mean updating the
  vendored files and re-applying the patches in `assets/README.md`.

## 116

- Added drag-and-drop row reordering. Drag a row by its **row-number cell** and a line
  shows whether it will be inserted above or below the hovered row. The new order is
  written back to the CSV immediately.
- Added a keyboard/accessibility equivalent: focus a row number and press
  **Alt+ArrowUp / Alt+ArrowDown**. Focus follows the moved row and the toolbar status
  reports its new position. Row-number cells expose `aria-keyshortcuts` and a tooltip.
- Row selection is cleared after a move (it is positional); column selection is preserved.
  Sorting after a manual reorder re-sorts the current CSV order — there is no separate
  manual order to keep in sync, so upstream's "possible thorny interaction with sort" does
  not apply to this implementation.
- Drag/drop is desktop/mouse-oriented (HTML5 DnD); the Alt+Arrow keyboard method is the
  fallback for touch-only use.

## 115

- Added **Add row** at the bottom of the table. The control is a button in a sticky
  `<tfoot>` row, so it stays visible at the bottom of the scrolling table area. Clicking
  it appends an empty row, focuses the first cell of the new row and shows a "Row added"
  status message. The row is written back to the CSV textarea (and therefore saved with
  the page) like any other table edit.
- Hardened the library's focus handling (`getRow()` / `updateByDom()`) so focus leaving
  the new footer button cannot throw when there is no table cell/row ancestor.

## 114

- Fixed switching back from the raw CSV to the table showing *Unable to load the CSV
  editor library.* ProcessWire puts the Inputfield class name (`InputfieldCsvEditor`) on
  the outer `<li>` as well as using it for the rendered inner wrapper, so the new
  up-front initialization was creating a second, bogus state for the `<li>` (with no
  library URL). Toggling the switch on ran that bogus state's error path and emptied the
  real editor's table. The inner wrapper now has its own `InputfieldCsvEditor__wrap`
  class, and only that is initialized/queried (CSS scoped to it too).

## 113

- The *Edit as table* / *View raw CSV* link button is now an accessible **toggle switch**:
  a native `<input type="checkbox" role="switch">` with a visible on/off track, inside a
  `<label>` so clicking the label toggles it. It is keyboard operable (Space natively,
  Enter handled explicitly), keeps a visible focus ring, and reflects the editor state via
  `checked` / `aria-checked`. `aria-controls` still points at the table container.
- The switch's `input` / `change` events are stopped from bubbling, so flipping views never
  triggers ProcessWire's "unsaved changes" tracking (the textarea is still the only thing
  that marks the page changed).
- The switch uses theme variables (`--pw-main-color`, `--pw-text-color`, `--pw-border-color`,
  `--pw-blocks-background`) and a fixed 34×19px track that looks the same in light and dark
  themes.
- `editLabel` is now the switch's visible label; `rawLabel` is included in the switch's
  tooltip, which names both views. The editor is initialized for every field up-front
  (not only when *open on load* is set), so the switch always works.

## 112

- Fixed menu items becoming huge (default SVG sizing, no flex layout) after the menu was
  moved to `<body>`: the item rules were still scoped under `.oi-viz-table-holder`, so
  they stopped matching. `.oi-menu-item` / `.oi-menu-item .button` styles are now scoped
  to the menu itself (position-independent), so icons stay 1rem and items keep their
  compact layout wherever the menu is.

## 111

- Fixed the column menu being covered by the admin save/publish bar: while open the menu
  is moved to `<body>` (out of the inputfield's stacking context) and, where supported,
  promoted to the top layer with the Popover API (`popover="manual"`). Its z-index was
  raised to 99999 for browsers without Popover support. It moves back into the inputfield
  when closed, so nothing is left in `<body>`.
- The menu now carries an `oi-menu` class (the theme stylesheet targets that rather than
  `ul[role=menu]` inside the table holder, since the open menu no longer lives there).

## 110

- Column-menu accessibility and dismissal:
  - opening the menu focuses its first item, so it can be used from the keyboard;
  - Tab / Shift+Tab move through the items; the menu closes when focus leaves it
    (Shift+Tab on the first item returns focus to the column's menu button);
  - Up/Down move between items, Home/End jump to the first/last item;
  - Escape closes the menu and returns focus to the menu button;
  - clicking anywhere outside the menu, or clicking the menu button again, dismisses it;
  - the menu button now exposes `aria-haspopup` / `aria-expanded`, the popup is
    `role="menu"` with `aria-orientation="vertical"`, items carry `role="menuitem"` on
    the focusable buttons and separators use `role="separator"` (the wrapper `<li>`
    elements are `role="none"`).

## 109

- Added **Add column** to the column menu: inserts an empty column (header “Column N”)
  after the clicked column, at the same place Duplicate column would insert.
- The column options menu is now `position: fixed` and positioned by JS next to the
  button, clamped to the viewport (it opens upwards when there isn't room below). It is
  therefore never clipped by the scrolling table holder and is always fully visible.
- Removed the table holder's minimum height (`--pw-csv-min-height`), which was only there
  to make room for the menu; the table area is compact again.

## 108

- Added **Copy column** to the column menu: copies that column's values to the clipboard
  one per line (header excluded), using the async Clipboard API with a
  textarea/`document.execCommand('copy')` fallback, and shows a short “Column copied”
  status in the toolbar.
  Upstream's *Select column* is purely visual (it only highlights the column and is not
  wired to any copy or delete action), so this provides the copy behaviour you'd expect
  from it.
- Fixed an upstream variable shadowing issue in `updateTable()` (the toolbar element
  `menubar` was only stored in a local variable), needed for the status message.

## 107

- Fixed column/row selection not being visible (and column selection appearing not to
  work) in Chromium-based browsers:
  - Selection is now applied as a class on the `<th>`/`<td>` cells (`selected-col`) in
    addition to the `<col>`/`<tr>` classes. `<col>` backgrounds are painted *behind*
    cell backgrounds, so the highlight was invisible as soon as cells had their own
    background colour. Cell backgrounds are set on a single layer so the tint isn't
    doubled.
  - The column-header click handler used `e.originalTarget`, which only exists in
    Firefox, so clicking a header cell to select its column never worked in
    Chrome/Edge/Safari. It now uses a portable `e.target` check (ignoring clicks on the
    editable heading, the menu button and menu items) and only binds to header cells
    that have a column.
  - The row hover highlight is re-applied to cells so it also stays visible on top of
    cell backgrounds.

## 106

- The column header row (and the row-number cells) are now distinct: header cells use a
  pale tint of the theme's main colour (`color-mix()` of `--pw-main-color` into
  `--pw-blocks-background`) with `--pw-text-color` for the text, so contrast stays
  accessible in light and dark mode. Column headings are semi-bold. The library
  stylesheet gained `--header-bg` / `--header-color` variables (the theme layer sets
  them) so you can override the header colours, e.g. with the admin theme's matched
  `--pw-button-muted-background` / `--pw-button-muted-color` pair.

## 105

- The CSV editor's default styles are no longer injected from JavaScript (upstream
  prepended a `<style>` element to `<head>`). They now live in
  `assets/oi.csv.editor.css`, which the module adds with `$config->styles->add()` in
  `renderReady()` — before the module's own stylesheet, so the admin-theme overrides in
  `InputfieldCsvEditor.css` still win.
- If you use the vendored library outside this module, include
  `assets/oi.csv.editor.css` yourself.

## 104

- UI: the editor toolbar buttons now use the UIkit small button style
  (`uk-button uk-button-default uk-button-small`), and the table, toolbar and column
  menus are coloured with the ProcessWire admin theme CSS variables (`--pw-*`) so they
  match the default admin theme (including dark mode). Empty/error messages use
  `uk-alert` classes.
- UI: added a minimum height (20em) to the table area so the column options dropdown has
  room to show its items even when the table only has a couple of rows. Adjust with the
  `--pw-csv-min-height` custom property on `.InputfieldCsvEditor`.
- UI: the toggle button now sits *below* the textarea/table in both states, and is styled
  as a small, low-prominence text button.

## 103

- Fixed: clicking the column options dropdown (or the library's toolbar buttons) reloaded
  the page. The library's `<button>` elements had no `type`, so inside the page edit form
  they were submit buttons. They are now `type="button"`, and the Inputfield's JS also
  prevents any button click inside the editor from submitting the form.
- Fixed: edits made in the table were not reported to ProcessWire, so the normal
  "unsaved changes" warning never appeared. The vendored library now dispatches a
  bubbling `change` event on the textarea whenever it updates it (the initial
  normalization on open is not reported, so merely opening the editor does not mark the
  page as changed).

## 102

- Fixed: the default/example CSV was not applied on a page created with *Add New*
  (that page already has an ID), leaving the textarea empty. The default is now used
  whenever the field has no value.
- Fixed: opening the editor on an empty CSV threw
  `RangeError: Invalid array length` from `CSVToArray()`. The vendored library now
  returns an empty data set for an empty string, and an empty field shows a hint
  ("There is no CSV data yet…") instead of an empty table. Empty fields are not
  auto-opened (the raw textarea is shown instead).
- Library URL now includes the module version for cache busting.

## 101

- The table editor is now the **default view**: `openOnLoad` defaults to on.
- New `defaultValue` setting (with a couple of example rows out of the box) pre-fills a
  new/blank instance of the field: new pages and forms where the field has no value.
  Existing pages with an empty value are left alone, and the default is not applied
  during POST requests.

## 100 (initial release)

- Inputfield that shows CSV data stored in a Textarea as an editable table using the
  Open Innovations CSV Editor (`oi.csv.js` 0.2.3, vendored).
- Toggle button to switch between the table editor and the raw CSV textarea.
- Settings: `openOnLoad`, `editLabel`, `rawLabel`, `libraryUrl` (plus inherited `rows`).
- Lazy-loads the editor library the first time an editor is opened.
- Re-syncs the table from the textarea when the raw CSV was edited in between.
- Vendored library patches: escape CSV values rendered into the table (XSS fix) and
  quote/escape CSV values containing quotes or line breaks on write-back.
