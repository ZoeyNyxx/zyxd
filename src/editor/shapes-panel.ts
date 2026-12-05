/**
 * The Shapes list (ZoeyNyxx/zyxd#17), for a host's **Shapes** tab: the basic shapes first, then the
 * host's libraries as closed folders that follow library names (`cloud.aws` is cloud > aws). An
 * open library shows small drawings of its exported shapes, grouped by `@section`. A shape can be
 * clicked or dragged: the view tells the host which one (`ShapeRef`), and the drawing area tells
 * the host where it was dropped (`DrawingHost.dropShape`). Writing the text is the host's job.
 * The view never reads files or the network: the host gives the libraries (`setLibraries`).
 */
import type { NewShape } from "../edit/add-shape.js";
import type { TextMeasurer } from "../layout/layout.js";
import { mountSvg } from "./dom.js";
import { el } from "./el.js";
import type { PanelView } from "./panels.js";
import {
  BASIC_SHAPES, SHAPE_DRAG_TYPE, ShapeLibraries, shapeDragData, type LibraryShapes, type ShapeRef, type ShapesFolder, type ShapesLibrary,
} from "./shapes.js";
import type { EditorUi } from "./ui.js";

export interface ShapesHost {
  /** A shape was clicked (or picked with the keyboard): add it to the drawing. */
  pick(shape: ShapeRef): void;
  /** The open folders and libraries changed (keys such as `cloud`, `cloud.aws`): remember them if you like. */
  openChanged?(open: string[]): void;
}

export interface ShapesViewOptions {
  /** Folders and libraries open at first, as reported by `openChanged` earlier. */
  open?: Iterable<string>;
  /** Text measurement for the small drawings (the drawing area's own, for the same sizes). */
  measurer?: TextMeasurer;
}

/** The key of the basic shapes' folder: open unless closed. */
const BASIC = "@basic";

export class ShapesView implements PanelView {
  readonly el: HTMLElement;
  /** Room at the top for the host's own buttons (the plugin puts **Refresh** and **Get libraries** there). */
  readonly actions: HTMLElement;
  private readonly list: HTMLElement;
  private readonly libraries: ShapeLibraries;
  private readonly open: Set<string>;
  private shown = false;
  /** The grid of each compiled library, kept while its shapes are the same. */
  private readonly grids = new WeakMap<LibraryShapes, HTMLElement>();

  constructor(
    parent: HTMLElement,
    private readonly host: ShapesHost,
    private readonly ui: EditorUi,
    options: ShapesViewOptions = {},
  ) {
    this.libraries = new ShapeLibraries(options.measurer);
    this.open = new Set(options.open ?? [BASIC]);
    this.el = el(parent, "div", { cls: "zyxdraw-shapes" });
    this.actions = el(this.el, "div", { cls: "zyxdraw-shapes-actions" });
    this.list = el(this.el, "div", { cls: "zyxdraw-shapes-list" });
  }

  /** The host's libraries, already read. A library whose text changed is compiled again when shown. */
  setLibraries(libraries: Iterable<ShapesLibrary>): void {
    this.libraries.set(libraries);
    this.refresh();
  }

  /** What `DrawingEditor.addShape` needs for a picked or dropped shape: its parameters and size. */
  newShape(ref: ShapeRef): NewShape {
    return this.libraries.newShape(ref);
  }

  setShown(shown: boolean): void {
    this.shown = shown;
    if (shown) this.refresh();
  }

  /** Builds the list again (only while shown). The drawing's text doesn't change it. */
  refresh(): void {
    if (!this.shown) return;
    const scroll = this.list.scrollTop;
    this.list.replaceChildren();
    this.basic();
    const tree = this.libraries.tree();
    if (tree.length === 0) el(this.list, "div", { cls: "zyxdraw-shapes-empty", text: "No libraries yet." });
    for (const node of tree) this.folder(node, 0);
    this.list.scrollTop = scroll;
  }

  // ---- building --------------------------------------------------------------------------

  private basic(): void {
    const isOpen = this.row(this.list, BASIC, "Basic", 0, true);
    if (!isOpen) return;
    const grid = el(this.list, "div", { cls: "zyxdraw-shapes-grid is-basic" });
    for (const b of BASIC_SHAPES) {
      const tile = this.tile(grid, { library: null, shape: b.shape }, b.title, null);
      const icon = el(tile, "span", { cls: "zyxdraw-shape-icon" });
      this.ui.icon(icon, b.icon);
      el(tile, "span", { cls: "zyxdraw-shape-name", text: b.shape });
    }
  }

  private folder(node: ShapesFolder, depth: number): void {
    // A library is compiled only once opened; after that its row keeps its problems mark.
    const compile = node.library !== null && (this.open.has(node.key) || this.libraries.isCompiled(node.library));
    const shapes = compile ? this.libraries.shapes(node.library!) : null;
    if (!this.row(this.list, node.key, node.label, depth, false, node.library, shapes)) return;
    if (node.library && shapes) this.list.append(this.grid(node.library, shapes, depth + 1));
    for (const child of node.children) this.folder(child, depth + 1);
  }

  /** A folder or library row; returns whether it is open. */
  private row(parent: HTMLElement, key: string, label: string, depth: number, basic: boolean, library: string | null = null, shapes: LibraryShapes | null = null): boolean {
    const isOpen = this.open.has(key);
    const r = el(parent, "button", {
      cls: `zyxdraw-shapes-row${basic ? " is-basic" : ""}${library ? " is-library" : ""}`,
      type: "button",
      attr: { "aria-expanded": String(isOpen), "data-key": key, title: library ?? label },
    });
    r.style.setProperty("--zyxdraw-shapes-depth", String(depth));
    const twisty = el(r, "span", { cls: "zyxdraw-shapes-twisty" });
    this.ui.icon(twisty, isOpen ? "chevron-down" : "chevron-right");
    el(r, "span", { cls: "zyxdraw-shapes-label", text: label });
    if (shapes) this.mark(r, shapes);
    r.addEventListener("click", () => {
      if (this.open.has(key)) this.open.delete(key);
      else this.open.add(key);
      this.host.openChanged?.([...this.open].sort());
      this.refresh();
    });
    return isOpen;
  }

  private mark(row: HTMLElement, shapes: LibraryShapes): void {
    const n = shapes.problems.length;
    if (n === 0) return;
    const first = shapes.problems[0].message;
    el(row, "span", {
      cls: "zyxdraw-shapes-problems",
      text: "!",
      attr: { title: `${n} ${n === 1 ? "problem" : "problems"}: ${first}. Open the library to see ${n === 1 ? "it" : "them"}.`, "aria-label": `${n} ${n === 1 ? "problem" : "problems"}` },
    });
  }

  private grid(library: string, shapes: LibraryShapes, depth: number): HTMLElement {
    const kept = this.grids.get(shapes);
    if (kept) return kept;
    const box = this.list.ownerDocument.createElement("div");
    box.className = "zyxdraw-shapes-library";
    box.style.setProperty("--zyxdraw-shapes-depth", String(depth));
    if (shapes.sections.length === 0) el(box, "div", { cls: "zyxdraw-shapes-empty", text: "No exported shapes." });
    for (const section of shapes.sections) {
      if (section.section) el(box, "div", { cls: "zyxdraw-shapes-section", text: section.section });
      const grid = el(box, "div", { cls: "zyxdraw-shapes-grid" });
      for (const s of section.shapes) {
        const tile = this.tile(grid, { library, shape: s.shape }, s.title, s.hint);
        const thumb = el(tile, "span", { cls: "zyxdraw-shape-thumb" });
        if (s.svg) mountSvg(thumb, s.svg);
        else thumb.classList.add("is-missing");
        el(tile, "span", { cls: "zyxdraw-shape-name", text: s.title });
      }
    }
    this.grids.set(shapes, box);
    return box;
  }

  private tile(parent: HTMLElement, ref: ShapeRef, title: string, hint: string | null): HTMLButtonElement {
    const where = ref.library ? ` (${ref.library})` : "";
    const tile = el(parent, "button", {
      cls: "zyxdraw-shape-tile",
      type: "button",
      attr: { draggable: "true", title: `${title}${where}${hint ? `\n${hint}` : ""}`, "aria-label": `${title}${where}` },
    });
    tile.addEventListener("click", () => this.host.pick(ref));
    tile.addEventListener("dragstart", (e) => {
      if (!e.dataTransfer) return;
      e.dataTransfer.setData(SHAPE_DRAG_TYPE, shapeDragData(ref));
      e.dataTransfer.effectAllowed = "copy";
    });
    return tile;
  }
}
