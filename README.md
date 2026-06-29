# Organization Visualizer

A small web app for sketching how a company is split into groups and how many people sit in
each part. You make groups, nest them, and drag them around. Each group holds its own
headcount, and every parent shows the running total of itself plus everything under it.

It's plain HTML, CSS, and JavaScript. No build step, no framework, no install. Open the file
and it works.

## Running it

Double-click `index.html`, or open it from your browser's File menu. That's the whole setup.

If your browser is fussy about opening files over `file://`, run the small bundled server
instead:

```
node serve.js
```

Then visit http://localhost:5577. The server only hands out the static files; it stores
nothing.

## What you can do

- Add groups and nest them as deep as you need.
- Give each group a headcount. A parent adds its own count to the totals of everything inside
  it, and the numbers update the moment you move a group.
- Drag a card onto another to move it. Drop it inside a group and its people fold into that
  group's total. Each card also has a "Move to" menu if you'd rather not drag.
- View the same data three ways: an org chart, an indented list, or a kanban board.
- Rename groups, color them, and collapse branches you're not looking at.
- Undo and redo with Ctrl+Z and Ctrl+Y.
- Open a second copy beside the first to try a reorg without touching the original, then keep
  it or discard it.
- Export a picture (PNG or PDF) or the raw data (JSON), and load a JSON file back in later.

## Where your data lives

Everything sits in your browser's localStorage, on your machine. Nothing leaves it. Export to
JSON when you want a backup or want to carry a chart to another computer.

## Project layout

```
index.html      markup and the script tags
styles.css      styling and light/dark theming
src/model.js    the data model: totals, moves, validation (no DOM, so it's simple to test)
src/app.js      state, saving, undo, rendering, and event handling
src/views/      the three layouts plus the shared card
src/export.js   JSON, PNG, and PDF export
src/icons.js    inline SVG icons
vendor/         html2canvas and jsPDF, kept local so export works offline
tests/          open model.test.html in a browser to run the checks
```

## Tests

Open `tests/model.test.html`. It runs the model through a list of assertions (the rollup math,
moving a group, the guard against dropping a group inside itself, import validation) and shows
the pass count in the page title.

## Browser support

Tested in current Chrome, Firefox, Edge, and Safari. No connection needed once the files are
on disk.
