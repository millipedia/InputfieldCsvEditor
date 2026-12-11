# CSV Editor Inputfield

An inputfield for ProcessWire that shows CSV data stored in a textarea as an editable
table, using a patched and updated version of the [Open Innovations CSV Editor](https://open-innovations.github.io/oi.csv.js/)
(`oi.csv.js`). A switch toggles between the table editor and the raw CSV in the textarea.

## What it does

- The value continues to live in a regular `<textarea>`, so saving, output formatting,
  required-value validation, text formatters and everything else behave exactly like
  a normal Textarea field.
- **The table editor is the default view.** On page load the CSV is shown as a table,
  with an accessible **on/off switch** (*Edit as table*) below it. Turn the switch off to
  view/edit the raw CSV and on to return to the table. While the editor is open the
  textarea is hidden. An empty field falls back to the raw textarea (so you can type CSV
  in) and shows a hint if you try to open the editor.
- **New/blank instances of the field are pre-filled with a couple of example rows** so a
  field with no value yet (including a page you just added) has something to edit
  immediately. The example data is configurable (or can be cleared) with the
  *Default / example CSV* setting.
- The CSV editor library is only loaded when a user opens an editor (lazy loading), so
  pages that never open the editor do not pay the cost.
- The table supports editing cells, sorting rows, deleting/duplicating/moving columns and
  removing rows — see the library's [demo](https://open-innovations.github.io/oi.csv.js/).
- Selecting a column (header cell or the column's *Select column* menu item) and selecting
  rows highlights them in all browsers (the upstream library's column highlight used
  `<col>` backgrounds and a Firefox-only `originalTarget`; both are patched here).
  Note that upstream *Select column* is purely visual — it does not copy anything or
  affect other actions.
- The column menu also has **Copy column**, which copies that column's values (one per
  line, header excluded) to the clipboard, with a “Column copied” status message in the
  toolbar. It uses the async Clipboard API where available and falls back to a temporary
  textarea + `document.execCommand('copy')`.
- **Add column** inserts an empty column after the current one (handy for extra notes or
  computed values); **Duplicate column** copies the current column.
- **Add row** is available at the bottom of the table: it appends a new empty row, focuses
  its first cell and stays visible at the bottom of the scrolling table area. Added rows
  are written back to the CSV textarea like any other edit, so they save with the page.
- **Reorder rows** by dragging a row's number cell; a line shows where it will be inserted.
  For keyboard/accessibility (and touch devices without HTML5 drag/drop), focus a row
  number and press **Alt+ArrowUp / Alt+ArrowDown**. Row order is written back to the CSV
  immediately. Sorting afterwards re-sorts the current order (it does not preserve a
  separate manual order).

## Requirements

- ProcessWire 3.0.0 or newer
- PHP 7.4 or newer
- A Textarea field (the Inputfield extends `InputfieldTextarea`)

## Installation

1. Copy the `InputfieldCsvEditor` directory into `site/modules/`.
2. In the admin go to **Modules → Refresh** and then install **CSV Editor**
   (class `InputfieldCsvEditor`).
3. The "Inputfield Type" dropdown of Textarea fields will now include **CsvEditor**.

## Usage with a Textarea field (page editor)

1. Create or edit a field of type **Textarea** (Setup → Fields).
2. On the **Input** tab set **Inputfield Type** to **CsvEditor**.
3. Configure the options below if needed, then save the field.
4. Edit any page using the field: the *Edit as table* switch is on by default — turn it
   off to view/edit the raw CSV text, and on again to return to the table.

The stored value is always the CSV text, for example:

```php
echo $page->csv_field; // raw CSV
```

### Displaying a table

Use the module's `renderTable()` method to output the saved CSV as a read-only HTML
table in a template:

```php
$csvEditor = $modules->get('InputfieldCsvEditor');
echo $csvEditor->renderTable($page->getUnformatted('csv_field'));
```

The first non-blank row supplies the column headings; subsequent non-blank rows supply
the table body. Cell text is HTML-escaped. An empty CSV returns an empty string. The
table has no built-in frontend styling. This does not change `render()`, which ProcessWire
uses to render the editable inputfield.

The CSV value is text rather than a file, so both `csvToArray()` and `renderTable()` parse
an in-memory stream with PHP's CSV reader. ProcessWire's CSV helpers require a filename.

### Reading the CSV as an array

Use `csvToArray()` to parse the saved CSV text into PHP arrays:

```php
$csvEditor = $modules->get('InputfieldCsvEditor');
$rows = $csvEditor->csvToArray($page->getUnformatted('csv_field'));

foreach($rows as $row) {
    echo $row['name']; // keyed by the first-row headings
}
```

By default the **first non-blank row is the header** and each data row is returned as an
associative array. Blank lines are skipped and a UTF-8 BOM is removed. Empty or duplicate
heading names are made unique (`column 3`, `name 2`, …) so no column is silently lost;
pass `'uniqueHeaders' => false` to keep the original names.

```php
// Raw numeric rows, including the heading row:
$rows = $csvEditor->csvToArray($csv, ['header' => false]);

// Supply your own keys (all parsed rows are data):
$rows = $csvEditor->csvToArray($csv, ['header' => ['name', 'quantity', 'colour']]);

// Other options:
$rows = $csvEditor->csvToArray($csv, [
    'separator' => "\t",   // delimiter (default ',')
    'enclosure' => '"',
    'escape' => '',        // '' disables PHP's proprietary escape handling
    'blanks' => false,     // keep blank lines?
    'convert' => true,     // digit-only values become integers (default false)
]);
```

Values are returned as strings (unless `convert` is enabled), so escape them for HTML
output as usual. Quoted commas, quotes and multi-line values are handled by PHP's CSV
reader on an in-memory stream. `renderTable()` uses the same parser internally.

## Usage in a custom form

```php
/** @var InputfieldCsvEditor $f */
$f = $modules->get('InputfieldCsvEditor');
$f->attr('name', 'csv_data');
$f->label = 'CSV data';
$f->attr('value', "name,qty\nApple,3\n");
$f->rows = 10;

// add to an InputfieldWrapper or InputfieldForm as usual
$form->add($f);
```

The Inputfield's CSS/JS assets are loaded automatically when the inputfield is rendered
within an `InputfieldWrapper`/`InputfieldForm` (i.e. `renderReady()` is called).

## Settings (Input tab)

| Setting              | Default          | Description                                                        |
|----------------------|------------------|--------------------------------------------------------------------|
| `rows`               | 5                | Rows for the raw CSV textarea (inherited from InputfieldTextarea)   |
| `openOnLoad`         | on               | Show the table editor when the page loads (the default view)         |
| `editLabel`          | "Edit as table"  | Visible label next to the switch                                   |
| `rawLabel`           | "View raw CSV"   | Included in the switch tooltip (which names both views)             |
| `defaultValue`       | example rows     | CSV used to pre-fill new pages / forms that have no value            |

All settings can also be set per field context (template context) via the field's
**Context** tab.


### The default / example CSV

A field that has no value yet (for example a page you just added via *Add New*) is
pre-filled with:

```csv
name,quantity,colour
Apple,3,red
Pear,7,green
```

Change this on the field's **Input** tab (*Default / example CSV*), or clear it to have
empty fields start empty. The default is only used when the field has no value at render
time and the request is not a POST (so a failed form validation never silently re-adds
the example rows). Saving a page while the example rows are shown stores them, so edit or
replace them before saving — or clear the setting to opt out.

If a field has no value and no default CSV, the editor shows a hint ("There is no CSV data
yet…") and the raw textarea is used to enter the data; the library is never asked to
parse an empty CSV.

## How it works

- `InputfieldCsvEditor.module` extends `InputfieldTextarea`, renders the textarea plus a
  toggle switch and a container for the table inside an `InputfieldCsvEditor__wrap`
  element, and adds the field settings. The separate wrapper class matters because
  ProcessWire also puts the Inputfield class name (`InputfieldCsvEditor`) on the outer
  `<li>`.
- `InputfieldCsvEditor.js` loads `assets/oi.csv.editor.js` on demand and creates an
  `OI.CSVEditor` instance with `src` pointing at the textarea and `target` pointing at
  the table container. The library reads the initial data from the textarea and writes
  every change back to it, so ProcessWire only ever sees the textarea value.
- When the library writes to the textarea it fires a `change` event, so ProcessWire's
  normal "unsaved changes" warning works while the table editor is in use (opening the
  editor alone does not mark the page as changed). The library's buttons are all
  `type="button"` so they never submit the admin form.
- Stylesheets are plain CSS files, not JavaScript-injected styles:
  - `assets/oi.csv.editor.css` (the library's styles) is added with
    `$config->styles->add()` in `renderReady()`;
  - `InputfieldCsvEditor.css` (the module's admin-theme overrides) is added after it by
    ProcessWire's module asset loader, so it wins where both apply.
- When the editor is re-opened after the raw CSV was edited, the textarea value is
  re-parsed so both views stay in sync.
- `assets/oi.csv.editor.js` is the MIT-licensed library (version 0.2.3), vendored so that
  the module works fully offline/self-hosted. It carries a few small patches for HTML
  escaping of CSV values and correct CSV quoting on write-back — see
  `assets/README.md` for the exact list.

If JavaScript is disabled or fails to load, the raw CSV textarea stays visible and
usable — the editor is only ever added on top of a normal textarea.

## Styling / admin theme

The field is designed to look at home in the default ProcessWire admin theme
(AdminThemeUikit):

- The editor toolbar (Save/Undo/Redo/Reset) uses **UIkit small buttons**
  (`uk-button uk-button-default uk-button-small`).
- The table, toolbar, column-options dropdown and selected rows are coloured through the
  admin theme CSS variables (`--pw-text-color`, `--pw-blocks-background`,
  `--pw-border-color`, `--pw-main-color`, …), so the editor follows the admin theme
  colours (including dark mode). Plain fallback colours are used outside the admin.
- The **toggle switch sits below** the textarea/table in both states. It is a native
  checkbox (`role="switch"`, visually hidden but focusable) inside a `<label>`, with the
  visible track and label drawn with CSS. Clicking the label or track toggles it; Space
  toggles it natively and Enter is handled explicitly for parity. Keyboard focus shows a
  2px focus ring in `--pw-main-color`.
- The column-options menu is positioned with `position: fixed` and clamped to the
  viewport (it flips upwards when there isn't room below), so it is always fully visible
  and never clipped by the scrolling table area. No extra minimum height is needed.
  While open it is moved out of the inputfield into `<body>` and promoted to the **top
  layer** via the Popover API where available, so the admin's sticky save/publish bars
  can never cover it (it returns to the inputfield when closed).
- The column menu includes **Add column** (inserts an empty column) and
  **Duplicate column**.
- The column header row (and row-number cells) use a **pale tint of the theme colour**
  for the background — `color-mix(in srgb, var(--pw-main-color) 16%, var(--pw-blocks-background))`
  — with `--pw-text-color` text, so contrast stays accessible in light and dark mode.
  Column headings are semi-bold. The colours are exposed as `--header-bg` and
  `--header-color` on the editor wrapper if you want to override them.

  A note on theme variables: `--pw-muted-color` is a *text* colour (semi-transparent
  black/white), not a background colour, which is why using it as a background leaves
  the text colour wrong. If you want a grey header instead of the pale tint, the admin
  theme's matched background/text pair is:

```css
.InputfieldCsvEditor__wrap .oi-viz-wrapper {
    --header-bg: var(--pw-button-muted-background);
    --header-color: var(--pw-button-muted-color);
}
```

- The empty-state and load-error messages use `uk-alert` classes.

## Keyboard & menu behaviour

The column-options menu is a **menu button** popup (not a `<dialog>`, which is for
modal/non-modal dialog boxes and would add focus trapping/backdrop semantics that don’t
belong on a dropdown):

- clicking the menu button opens it and moves focus to the first item;
- **Tab / Shift+Tab** move through the items; the menu closes when focus leaves it
  (Shift+Tab on the first item returns focus to the menu button);
- **Up/Down** move between items, **Home/End** jump to the first/last item;
- **Escape** closes the menu and returns focus to the menu button;
- clicking **outside** the menu (or clicking the menu button again) closes it;
- the trigger exposes `aria-haspopup` / `aria-expanded`, the popup is `role="menu"` with
  `aria-orientation="vertical"`, and the focusable buttons are `role="menuitem"`.

(If you want a native primitive, the Popover API — `popover` with light dismiss — is the
relevant one rather than `<dialog>`; the same behaviour is implemented here in JS for
broad browser support.)

## Limitations / notes

- The library is CSV-only with a comma delimiter (no delimiter option).
- Values containing commas, quotes or line breaks are quoted/escaped when the editor
  writes the CSV back (patched — see `assets/README.md`). Table cells are single-line
  though, so a cell that contains a line break is best edited in the raw CSV view.
- The library also has its own "Save" toolbar button, which downloads the CSV as a file.
  Saving a page in the admin still saves through ProcessWire normally (the button is
  just a convenience from the library and does not affect the stored page value).
- The editor's "Undo/Redo" only applies to the table, not to ProcessWire page saves.

## Credits / license

- CSV editor: [oi.csv.js](https://github.com/open-innovations/oi.csv.js) by Stuart Lowe,
  Open Innovations — MIT license (see `assets/LICENSE.oi.csv.js.txt`).
- Inputfield wrapper: MIT license, Stephen @ [millipedia.com](https://millipedia.com).

