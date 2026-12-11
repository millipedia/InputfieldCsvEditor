# Vendored library

`oi.csv.editor.js` is the "Open Innovations CSV Editor" library by Stuart Lowe /
Open Innovations: https://github.com/open-innovations/oi.csv.js

- Version: 0.2.3
- License: MIT (see `LICENSE.oi.csv.js.txt`)
- File source: https://raw.githubusercontent.com/open-innovations/oi.csv.js/main/dist/oi.csv.editor.js

The library's default styles have been extracted from the JavaScript into
`oi.csv.editor.css` (upstream injected a `<style>` element from JS). The module adds
that stylesheet with `$config->styles->add()` in `InputfieldCsvEditor::renderReady()`,
before the module's own `InputfieldCsvEditor.css` so the module styles can override it.

## Patches applied to the vendored copy

The upstream library inserts CSV values into the table markup without escaping, which
allows HTML/JavaScript in CSV data to be executed in the admin. The following minimal
changes were made to fix that (all tagged with `escapeHTML()` or `textContent`):

1. Added an `escapeHTML()` helper function (near `CSVToArray()`).
2. `processData()`: the raw CSV shown in `<pre>` is now escaped.
3. `updateTable()`: column headings and cell values are now escaped when building the
   table HTML.
4. `updateByDom()`: reads the edited value with `textContent` instead of `innerHTML`,
   so escaped markup is never written back into the stored CSV.
5. Added a `csvValue()` helper and used it in `buildCSV()`: values containing `"`, CR or
   LF are quoted and inner quotes are doubled, so quotes/line breaks survive a round trip
   through the editor (upstream only quoted values containing a comma).
6. `CSVToArray()`: returns an empty data set for an empty/blank string. Upstream's regex
   produced a zero-length match for `""`, looping forever and throwing
   `RangeError: Invalid array length`.
7. All `<button>` elements created by the library (column menu button, toolbar buttons,
   menu items) now have `type="button"`. Without a type they default to `type="submit"`,
   so inside the ProcessWire admin form clicking them submitted/reloaded the page.
8. `updateCSV()` dispatches a bubbling `change` event on the source textarea whenever it
   changes it, so the host app notices edits (ProcessWire marks the field as changed and
   shows its "unsaved changes" warning). A `_syncing` guard stops the library's own
   `change` listener from re-parsing its own update, and the initial normalization when
   the editor opens is not reported.
9. `addButton()` now gives the editor toolbar buttons the UIkit small button classes
   (`uk-button uk-button-default uk-button-small`) so they match a UIkit-based admin
   theme. Button sizing is fine-tuned in `InputfieldCsvEditor.css`.
10. Removed the JavaScript style injection (`document.head.prepend(<style>)`). The
    library's default styles now live in `oi.csv.editor.css` and are added by the
    module with `$config->styles->add()` (see above).
11. Header cells: the click handler used `e.originalTarget`, which only exists in
    Firefox, so selecting a column by clicking its header cell never worked in
    Chrome/Edge/Safari. It now checks `e.target` and ignores clicks on the editable
    heading, the menu button and menu items.
12. Column/row selection: in `updateSelection()` the selected columns are now also marked
    with a `selected-col` class on their `th`/`td` cells. `<col>` backgrounds are painted
    behind cell backgrounds, so the highlight disappeared as soon as cells had a
    background colour (as they do in this module). The stylesheet also keeps the row
    hover highlight visible on top of cell backgrounds.
13. Added copy functionality, because upstream's "Select column" is purely visual:
    - `copyColumn()` copies a column's values (one per line, header excluded) to the
      clipboard;
    - `copyText()` / `legacyCopy()` use the async Clipboard API with a fallback to a
      temporary textarea + `document.execCommand('copy')`;
    - a "Copy column" column-menu item calls it, and `notice()` shows a short status
      message in the toolbar ("Column copied"). The `menubar` variable in `updateTable()`
      is no longer shadowed by a local variable so the toolbar can be reached.
14. Added an **Add column** menu item and `addColumn()` method: inserts an empty column
    (header "Column N") after the clicked column, in the same place "Duplicate column"
    would insert a copy.
15. The column options menu is now `position: fixed` and positioned/clamped to the
    viewport by `Menu.setPosition()` (below the trigger button if there is room,
    otherwise above it), so it is no longer clipped by the scrolling
    `.oi-viz-table-holder`. It is re-positioned on scroll/resize, and `Menu.toggle()` no
    longer moves the menu inside the table header.
16. Keyboard and dismissal support for the menu (menu-button pattern):
    - focus moves to the first item when the menu opens (`focusItem()`);
    - Up/Down, Home/End move between items; Tab/Shift+Tab move through them and the
      menu closes when focus leaves it (Shift+Tab on the first item returns to the
      trigger);
    - Escape closes the menu and returns focus to the trigger;
    - clicking outside the menu, or clicking the trigger again, closes it;
    - `aria-haspopup`/`aria-expanded` on the trigger, `role="menu"` +
      `aria-orientation` on the popup, `role="menuitem"` on the item buttons,
      `role="separator"` on separators and `role="none"` on the wrapper `<li>`s (the
      stylesheet now targets `.oi-menu-item` instead of `li[role=menuitem]`).
17. While open, the menu is moved to `<body>` and promoted to the top layer with the
    Popover API (`popover="manual"`) where available, so admin elements with their own
    stacking contexts (e.g. the sticky save/publish bar) cannot paint over it. It moves
    back into the table holder when closed. The element carries an `oi-menu` class and
    the stylesheet targets `ul.oi-menu` / `.oi-menu-item` (no longer matched by its
    position in the table), with `z-index: 99999` as the fallback for browsers without
    Popover support.

18. Added an **Add row** control at the bottom of the table and an `addRow()` method:
    - appends an empty row (with values for the currently visible columns) to `data`,
      keeps `selected.row` aligned and re-renders the table/CSV;
    - focuses the first cell of the new row and scrolls it into view;
    - shows a "Row added" notice in the toolbar;
    - the control is a `type="button"` inside a sticky `<tfoot>`, so it sits at the bottom
      of the scrolling table area.
19. Hardened `getRow()` and `updateByDom()` for focus events that originate outside a
    table cell (the new footer button): `getRow()` returns `NaN` instead of throwing when
    there is no `[data-row]` ancestor, and `updateByDom()` returns early when the target
    has no `<th>` ancestor.
20. Added row reordering:
    - `moveRow(from,to)` moves a row in `data` (final 1-based position) and re-renders the
      table/CSV; row selection is cleared and column selection re-applied;
    - the row-number cell is `draggable`, with a tooltip and `aria-keyshortcuts`;
    - HTML5 dragstart/dragover/drop/dragend handlers show an insertion marker
      (`oi-drop-before` / `oi-drop-after`) and move the row on drop;
    - `Alt+ArrowUp` / `Alt+ArrowDown` on a focused row number moves it via the same method,
      with focus following the row and a status message;
    - this is deliberately independent of `sortBy()`: manual order is the CSV order, so a
      later sort simply re-sorts the current data.

Everything else is unchanged.

## Updating the library

The module always serves the files in this directory; there is no field-level library URL
override (it was removed because these files are a patched fork and the stylesheet is
paired with them). To update to a newer upstream version, replace the vendored files and
re-apply the patches below, then update `InputfieldCsvEditor::libraryVersion` and bump the
module version.

1. Replace `oi.csv.editor.js` with the new `dist/oi.csv.editor.js` from upstream.
2. Re-apply the patches above.
3. Copy the upstream `<style>` block into `oi.csv.editor.css` (converting the `${t}`,
   `${th}`, `${mb}` and `${mi}` JS variables into plain selectors) if it changed.
4. Update `InputfieldCsvEditor::libraryVersion` in the module (used for cache busting).
