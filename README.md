# Zyxd: drawing as text

`@zoeynyxx/zyxd` is the compiler for **Zyxd**, a small, readable language for drawings. It compiles to plain SVG, runs in Node and in browsers, and has no dependencies.

**Edit in a drawing editor or in the text, and your comments and formatting stay.** Every edit the package makes is a small change to the text, never a rewrite of the whole file. That makes Zyxd a good format for drawings that people and AI both work on: AI writes a drawing, a person adjusts it by hand, and AI reads the text again for the next change.

Zyxd started in [ZyxDraw](https://github.com/kapilsharma/ZyxDraw), a plugin for Obsidian that shows the text and the drawing side by side. This package is the same language, for any program.

> **Version 0.x.** The main entry is meant to stay. `/edit` is still changing and can change in any 0.x release.

## A drawing

```zyxd
canvas(width=420, height=140)

# Reusable look
card is style(fill=#eef4ff, stroke=#4a6fa5, stroke-width=2, radius=8)

web is rect(x=20, y=40, width=120, height=60, style=card)
api is rect(right-of=web 120, y=40, width=120, height=60, style=card)
web_label is text("Web app", x=80, y=75, align=middle)
api_label is text("API", x=320, y=75, align=middle)

line(from=web, to=api, arrow=end, label="HTTPS")
```

Two boxes joined by an arrow. `api` is placed relative to `web`, so moving `web` moves both, and the line follows its ends. Every `.zyxd` drawing exports to plain SVG that any browser or design tool can open.

## Try it online

**[zoeynyxx.github.io/zyxd](https://zoeynyxx.github.io/zyxd/)**: type on the left, or draw on the right: drag, resize, draw with every tool, right-click for more. Every change in the drawing is a small edit of the text, as in the Obsidian plugin. Pick an example, copy a share link that holds the whole drawing, or download it as SVG or PNG. To link to one example, add its name: [`#example=panda`](https://zoeynyxx.github.io/zyxd/#example=panda). No account, and nothing is sent anywhere: your drawing stays in your browser.

It has the Attributes under the drawing, and the Layers and Help on the right.

**Libraries** adds ready-made shapes from [Zyxd Library](https://github.com/ZoeyNyxx/zyxd-library#readme), or from a `.zyxdl` file on your computer. When a drawing imports a library the browser doesn't have, the page offers **Add** for it. Adding a library also adds the libraries it imports. Libraries are kept in the browser (IndexedDB) and work without the internet afterwards; nothing is downloaded until you click **Add**, and **Add** always takes the newest version. A library must compile without errors and be at most 200 kB. In a private window, libraries last until the window is closed.

## Install

```sh
npm install @zoeynyxx/zyxd
```

## Compile

```ts
import { compile } from "@zoeynyxx/zyxd";

const { svg, diagnostics } = compile(text);
```

`compile` never throws on a drawing. Problems come back in `diagnostics`, each with a stable code (like `ZYX201`), a message, a severity and a position in the text. Everything that can still be drawn is drawn.

A drawing can import shapes from a library file (`.zyxdl`). To load them, pass a function that reads a file:

```ts
import { compileWithImports } from "@zoeynyxx/zyxd";

const { svg } = await compileWithImports(text, (path) => readMyFile(path), { path: "drawings/system.zyxd" });
```

Other exports: `parse`, `resolve`, `layout` and `render` (the stages of `compile`), `toJsonCanvas` (export to JSON Canvas), and the lists of built-in shapes and their attributes.

## Edit: `@zoeynyxx/zyxd/edit`

The text edits behind a drawing editor: move, resize, delete, duplicate, group, reorder, change attributes, and move the points of lines and paths. Each one takes the text and returns a list of small text edits to apply:

```ts
import { compile } from "@zoeynyxx/zyxd";
import { moveShape, applyEdits } from "@zoeynyxx/zyxd/edit";

const { scene } = compile(text);
// Move the box `web` so its top-left corner is at (60, 40).
const { edits } = moveShape({ source: text, scene }, "web", 60, 40);
const newText = applyEdits(text, edits);
```

This entry point is unstable: names and arguments can change in any 0.x release.

## Editor: `@zoeynyxx/zyxd/editor`

The parts of a Zyxd editor for browsers, shared by the Obsidian plugin and the [online demo](https://zoeynyxx.github.io/zyxd/):

- `zyxLanguageSupport()`: syntax colors, suggestions and the `#` comment marker for a [CodeMirror 6](https://codemirror.net/) text editor. Tokens get classes like `zyxdraw-tok-keyword`; your CSS colors them.
- `mountSvg`, `renderDiagnostics`: show a drawing and its list of problems in an element. Give `renderDiagnostics` a `copy` option (`{ file, onCopy }`) to add a **Copy problems** button: `onCopy` gets the problems as text, the same as `zyxd check` prints them, for you to put on the clipboard.
- `formatProblems(file, problemsOf(source, diagnostics))`: that text without the button, for example for a command. Also in the main entry.
- `createCanvasMeasurer()`: measures text with the browser's fonts, for `compile`'s `measurer` option.
- `svgToPng`: a PNG of a drawing.
- `DrawingEditor`: the drawing area, with its toolbar and tools. Every change it makes is a text edit, passed to your `DrawingHost`. What looks different in each program (notices, right-click menus, icons) comes from an `EditorUi` you pass in. Its styles are in `@zoeynyxx/zyxd/editor/drawing.css`, written with Obsidian's CSS variable names (`--interactive-accent`, `--background-primary`, ...): outside Obsidian, define those with your colors. The demo's `site/style.css` shows how.

CodeMirror is a peer dependency: install `@codemirror/state`, `@codemirror/view` and `@codemirror/autocomplete` yourself, so the page has one copy. The rest of the package doesn't need them.

```ts
import { EditorView } from "@codemirror/view";
import { zyxLanguageSupport } from "@zoeynyxx/zyxd/editor";

new EditorView({ parent: document.body, doc: text, extensions: [zyxLanguageSupport()] });
```

Also here: `AttributesForm` (every attribute of the selected shape), `LayersView` (the shapes as a tree: select, hide, reorder, layers), `HelpView` (help for the tool in use) and `ShapesView` (the shapes to add, below), with their styles in `@zoeynyxx/zyxd/editor/panels.css`. Where they sit on the page is up to you. This entry point is unstable too.

### The Shapes list

`ShapesView` lists the shapes someone can add: the basic shapes first, then your libraries as closed folders that follow their names (`cloud.aws` is *cloud* > *aws*). An open library shows a small drawing of each exported shape: its first line in `preview()`, or its default values. Hovering shows the doc comment's `@name` and `@hint`, and `@section` groups the shapes. A library with errors gets a mark and still shows the shapes that work.

It never reads files or the network: you give it the libraries, already read, with `setLibraries([{ name, text }])`. Each library is compiled the first time it is opened, and again only after you give it a different text.

```ts
import { ShapesView } from "@zoeynyxx/zyxd/editor";

const shapes = new ShapesView(panel, {
  pick: (shape) => drawing.addShape(shapes.newShape(shape)), // { library: "shapes.speech", shape: "say" }; library null for rect, circle, ...
  openChanged: (open) => localStorage.setItem("open", JSON.stringify(open)),
}, ui, { open: JSON.parse(localStorage.getItem("open") ?? "null") ?? undefined, measurer });
shapes.setLibraries(libraries);
shapes.actions.append(refreshButton);                      // room at the top for your own buttons
shapes.setShown(true);
```

Clicking a shape calls `pick`. A shape can also be dragged onto the drawing: give your `DrawingHost` a `dropShape(shape, at)` and the drawing area calls it with the spot in drawing units.

To add it, call `drawing.addShape(shapes.newShape(shape), at)`; leave out `at` for the middle of what the drawing area shows. It is one text edit, so one undo step: the shape line, centered on the spot, at the end of the drawing or of the active layer, and an `import` line when the drawing doesn't import the shape yet (by name or with `import *`), after the last import. A name the drawing already uses for something else is imported with `as` (`import say as say_speech from shapes.speech`). Parameters without a default are filled from the shape's first `preview()` line, or else with their own name. The new shape is selected. Without the drawing area, `addShape(target, newShape, at, { layer, defaultUnit })` from `/edit` returns the same edit.

```ts
const drawing = new DrawingEditor(area, { ...host, dropShape: (shape, at) => drawing.addShape(shapes.newShape(shape), at) }, ui);
```

Other drop targets can read the drag data: type `SHAPE_DRAG_TYPE`, read with `readShapeDragData`. Without the DOM, `ShapeLibraries`, `listShapes` and `shapesTree` give the same list as data.

## The `zyxd` command

Check, render, inspect and preview drawings from a terminal, a script or an AI agent. Without installing anything:

```sh
npx @zoeynyxx/zyxd check drawing.zyxd
npx @zoeynyxx/zyxd render drawing.zyxd -o drawing.svg
npx @zoeynyxx/zyxd inspect drawing.zyxd
```

In a project that has the package installed, or after `npm install -g @zoeynyxx/zyxd`, the command is `zyxd`:

```sh
zyxd check drawing.zyxd
```

- `check` prints each problem as `file:line:column: severity code: message`. **Copy problems** in ZyxDraw and the online demo copies the same text.
- `render` writes the SVG and prints the problems.
- `preview` writes the drawing as a PNG (`-o drawing.png`, `--scale 2` by default, `--background` to change or `none` to drop the canvas color) and prints the problems, so an AI that can see images can check how it looks. It needs the image library [`@resvg/resvg-js`](https://www.npmjs.com/package/@resvg/resvg-js), an optional dependency of about 4 MB: run `npm install @resvg/resvg-js` once. Without it, `preview` says so and the other commands work as usual. Text uses the computer's own fonts.
- `inspect` prints the drawing's structure as JSON: every shape with its name, type, the line it is written on and its box in the drawing's own numbers (after anchors, groups and rotation), which group and layer it is in and whether it is hidden; the words of texts and labels; the text values given to custom shapes; connectors with what they join and their two ends; the frontmatter; and the problems. The parts of a custom shape are not listed, only its use. The JSON's shape is **unstable** while `format` is `zyxd-inspect/0`. In code: `inspect(source, compile(source))`.
- `--json` prints the result as JSON, for scripts and agents.
- A misspelled name gets a likely fix: `Unknown shape \`apii\`. Did you mean \`api\`?`. In JSON, the problem also has a `suggestion` with the name to write and where the misspelled one is.
- A problem can link to a page that explains the fix: "Library not found" links to how to get libraries. In JSON, it is the problem's `help` (`text` and `url`).
- Layout hints (`ZYX301`–`ZYX303`) point at likely mistakes that are not errors: a text spilling out of its box, a shape outside the canvas, a connector running through a shape. They are counted but never change the exit code.
- `--library <folder>` also looks for imported libraries there, after the drawing's own folder.
- The exit code is 0 when there are no errors (warnings are fine), 1 when the drawing has errors, and 2 when the command could not run.

**For AI agents:** write the drawing, run `zyxd check --json`, fix the problems it lists, and check again before you answer. After a person has changed the drawing, run `zyxd inspect` to see where everything is now before you change it. Read [the guide for AI assistants](docs/zyxd-for-ai.md) first: Zyxd is new, so don't guess its syntax from SVG or other diagram languages.

## Text size outside a browser

Without a browser, the package estimates how wide text is. Shapes that size themselves to their text can come out a little different from a browser, which measures text exactly. To match a browser, pass your own `measurer` in the options of `compile`.

## Docs

- [Guide for AI assistants](docs/zyxd-for-ai.md): the whole language on one page, with tested examples and common mistakes.
- [Tutorial](docs/tutorial.md): first drawings, step by step.
- [Language reference](docs/language.md)
- [Shapes](docs/shapes/README.md): one page per built-in shape.
- [Paths](docs/paths.md): drawing paths, what the letters of `d` mean, and paths written as steps.
- [Example drawings](examples/) and [ready-made libraries](https://github.com/ZoeyNyxx/zyxd-library#readme).

Every example in the shape docs and the AI guide runs as a test, so the docs show what the compiler really makes.

## The demo site

The online demo lives in [`site/`](site/). It is a static page, and it is not part of the npm package. `npm run site:serve` serves it at `http://localhost:8080/` and rebuilds it when its code changes. `npm run site:build` writes it to `site/dist`. Every push to `main` publishes it on GitHub Pages ([`.github/workflows/pages.yml`](.github/workflows/pages.yml)).

## License

[MIT](LICENSE)
