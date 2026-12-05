/**
 * The Shapes list (ZoeyNyxx/zyxd#17), its parts that need no DOM: the folders made from library
 * names, and each library's exported shapes with a small drawing of each. The host gives the
 * libraries, already read; nothing here reads files or the network. A library is compiled when it
 * is first asked for, and kept until the host gives it a different text.
 */
import { compile, type CompileResult } from "../compile.js";
import type { NewShape } from "../edit/add-shape.js";
import type { Diagnostic } from "../diagnostics.js";
import type { TextMeasurer } from "../layout/layout.js";
import { render } from "../render/render.js";
import { libraryFile } from "../syntax/library-name.js";

/** A library the host has: its library name (`cloud.aws`) and its text. */
export interface ShapesLibrary {
  name: string;
  text: string;
}

/** A shape picked in the list: `library` is null for a basic shape. */
export interface ShapeRef {
  library: string | null;
  shape: string;
}

/** The drag type of a shape dragged from the list; its data is a `ShapeRef` as JSON. */
export const SHAPE_DRAG_TYPE = "application/x-zyxd-shape";

/** The basic shapes, always first in the list. */
export const BASIC_SHAPES: readonly { shape: string; title: string; icon: string }[] = [
  { shape: "rect", title: "Rectangle", icon: "square" },
  { shape: "circle", title: "Circle", icon: "circle" },
  { shape: "ellipse", title: "Ellipse", icon: "circle" },
  { shape: "line", title: "Line", icon: "minus" },
  { shape: "polyline", title: "Polyline", icon: "spline" },
  { shape: "polygon", title: "Polygon", icon: "pentagon" },
  { shape: "path", title: "Path", icon: "pen-tool" },
  { shape: "text", title: "Text", icon: "type" },
];

/** A folder of the list: a part of library names. It may be a library itself too (`shapes` and `shapes.speech`). */
export interface ShapesFolder {
  /** The part shown: `aws`. */
  label: string;
  /** The dotted name up to here: `cloud.aws`. Also the key for remembering it open. */
  key: string;
  /** Set when a library has exactly this name. */
  library: string | null;
  children: ShapesFolder[];
}

/** Library names as folders: `cloud.aws` is `cloud` > `aws`. Sorted by name, case ignored. */
export function shapesTree(names: Iterable<string>): ShapesFolder[] {
  const root: ShapesFolder = { label: "", key: "", library: null, children: [] };
  for (const name of new Set(names)) {
    let node = root;
    for (const part of name.split(".")) {
      const key = node.key ? `${node.key}.${part}` : part;
      let child = node.children.find((c) => c.key === key);
      if (!child) {
        child = { label: part, key, library: null, children: [] };
        node.children.push(child);
      }
      node = child;
    }
    node.library = name;
  }
  const sort = (list: ShapesFolder[]) => {
    list.sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: "base" }) || a.label.localeCompare(b.label));
    for (const c of list) sort(c.children);
  };
  sort(root.children);
  return root.children;
}

/** One exported shape of a library, ready to show. */
export interface ListedShape {
  /** The name to write in a drawing. */
  shape: string;
  /** For hover: `@name`, or else the shape's own name. */
  title: string;
  /** `@hint`, or the first line of the doc comment's description. */
  hint: string | null;
  /** `@section`, or null. */
  section: string | null;
  /** A small SVG of the shape: its first `preview()` line, or its default values. Null when it can't be drawn. */
  svg: string | null;
  /** True when drawn with default values (no line in `preview()`). */
  placeholder: boolean;
  /**
   * Its parameters without a default, as text to write when it is added (ZyxDraw #75): the value
   * from its first `preview()` line, or else the parameter's name in quotes.
   */
  params: { name: string; value: string }[];
  /** Its size as drawn in the list, in drawing units, to center it where it is added. Null when it can't be drawn. */
  size: { width: number; height: number } | null;
}

/** A library's shapes, in sections. */
export interface LibraryShapes {
  /** Shapes without `@section` first, then each section in the order it first appears. */
  sections: { section: string | null; shapes: ListedShape[] }[];
  /** The library's errors (warnings left out): the list shows a mark, and still draws what works. */
  problems: Diagnostic[];
}

/** Room around a shape's small drawing, in drawing units, so strokes aren't cut. */
const PAD = 4;
/** The folder the libraries are put in for compiling, so they import each other as in a host. */
const FOLDER = "library";

/**
 * The libraries, each compiled on first use. `set` gives new libraries: a library whose text is
 * unchanged keeps its shapes; the others are compiled again when next asked for.
 */
export class ShapeLibraries {
  private libraries = new Map<string, string>();
  private files = new Map<string, string>();
  private readonly cache = new Map<string, { text: string; shapes: LibraryShapes }>();
  /** How many times a library was compiled, for tests. */
  compiled = 0;

  constructor(private readonly measurer?: TextMeasurer) {}

  set(libraries: Iterable<ShapesLibrary>): void {
    this.libraries = new Map([...libraries].map((l) => [l.name, l.text]));
    this.files = new Map([...this.libraries].map(([name, text]) => [`${FOLDER}/${libraryFile(name)}`, text]));
    for (const [name, entry] of this.cache) if (this.libraries.get(name) !== entry.text) this.cache.delete(name);
  }

  names(): string[] {
    return [...this.libraries.keys()];
  }

  tree(): ShapesFolder[] {
    return shapesTree(this.libraries.keys());
  }

  /** True once `shapes(name)` has compiled this text. */
  isCompiled(name: string): boolean {
    return this.cache.has(name);
  }

  /** The library's shapes, compiling it the first time. Null for a library the host didn't give. */
  shapes(name: string): LibraryShapes | null {
    const text = this.libraries.get(name);
    if (text === undefined) return null;
    const cached = this.cache.get(name);
    if (cached) return cached.shapes;
    this.compiled++;
    const result = compile(text, { path: `${FOLDER}/${libraryFile(name)}`, libraryFolder: FOLDER, libraries: this.files, measurer: this.measurer });
    const shapes = listShapes(result, text);
    this.cache.set(name, { text, shapes });
    return shapes;
  }

  /** A listed shape, compiling its library if needed. Null when the library or shape isn't there. */
  find(ref: ShapeRef): ListedShape | null {
    if (ref.library === null) return null;
    for (const section of this.shapes(ref.library)?.sections ?? []) {
      const found = section.shapes.find((s) => s.shape === ref.shape);
      if (found) return found;
    }
    return null;
  }

  /** What `addShape` (`/edit`) needs to add a picked or dropped shape: its parameters and size. */
  newShape(ref: ShapeRef): NewShape {
    const listed = this.find(ref);
    return { shape: ref.shape, library: ref.library, params: listed?.params ?? [], size: listed?.size ?? null };
  }
}

/**
 * The exported shapes of a compiled library, each drawn on its own. `source` is the library's
 * text, for the parameter values of its `preview()` lines.
 */
export function listShapes(result: CompileResult, source = ""): LibraryShapes {
  const { scene } = result;
  const gallery = scene.gallery;
  const problems = result.diagnostics.filter((d) => d.severity === "error");
  const listed: ListedShape[] = [];
  for (const def of gallery?.defs ?? []) {
    if (!def.exported) continue;
    // Cells come in file order of the definitions: its first line of `preview()`, or its placeholder.
    const cell = gallery!.cells.find((c) => c.shape.preview?.def === def.name);
    const box = cell ? scene.placed.get(cell.shape.id)?.box : undefined;
    let svg: string | null = null;
    if (cell && box && box.w > 0 && box.h > 0) {
      svg = render({
        ...scene,
        roots: [cell.shape],
        frame: { x: box.x - PAD, y: box.y - PAD, width: box.w + 2 * PAD, height: box.h + 2 * PAD },
      });
    }
    const doc = def.doc;
    listed.push({
      params: requiredParams(result, def.name, source),
      size: box && box.w > 0 && box.h > 0 ? { width: box.w, height: box.h } : null,
      shape: def.name,
      title: doc?.name ?? def.name,
      hint: doc?.hint ?? (doc?.description ? doc.description.split("\n")[0] : null) ?? null,
      section: doc?.section ?? null,
      svg,
      placeholder: cell?.shape.preview?.placeholder ?? true,
    });
  }
  const order: (string | null)[] = [null];
  for (const s of listed) if (!order.includes(s.section)) order.push(s.section);
  const sections = order.map((section) => ({ section, shapes: listed.filter((s) => s.section === section) })).filter((s) => s.shapes.length > 0);
  return { sections, problems };
}

/**
 * A definition's parameters without a default (`label` in `say is shape(label, tip-x=40)`), each
 * with the value its first `preview()` line gives, or else its name in quotes.
 */
function requiredParams(result: CompileResult, name: string, source: string): { name: string; value: string }[] {
  const def = result.tree.statements.find((s) => s.kind === "shapeDef" && s.name === name && s.indent === 0);
  if (!def) return [];
  const line = result.scene.gallery?.block?.children.find((l) => l.keyword === name);
  const required: string[] = [];
  for (const a of def.args) if (a.length === 1 && a[0].kind === "ident") required.push(a[0].value);
  return required.map((p) => {
    const attr = line?.attrs.find((a) => a.name === p);
    const value = attr && source ? source.slice(attr.valueRange.start, attr.valueRange.end).trim() : "";
    return { name: p, value: value || JSON.stringify(p) };
  });
}

/** A shape as drag data. */
export function shapeDragData(ref: ShapeRef): string {
  return JSON.stringify(ref);
}

/** Reads drag data back; null when it isn't a shape from the list. */
export function readShapeDragData(data: string): ShapeRef | null {
  try {
    const v = JSON.parse(data) as Partial<ShapeRef>;
    if (typeof v.shape !== "string" || !(v.library === null || typeof v.library === "string")) return null;
    return { library: v.library, shape: v.shape };
  } catch {
    return null;
  }
}
