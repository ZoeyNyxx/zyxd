/**
 * Adding a shape from a Shapes list (ZoeyNyxx/zyxd#18, for ZyxDraw #75): a basic shape, or a library's shape with its
 * `import` line when the drawing doesn't import it yet. One small text edit (one undo step): the
 * shape line at the end of the drawing, or of the active layer, and the import after the last
 * import line, or before the first statement.
 */
import { Diagnostics } from "../diagnostics.js";
import { parse } from "../syntax/parser.js";
import type { Statement } from "../syntax/ast.js";
import { intoLayer } from "./arrange.js";
import { appendLine, blank, insertShape, lineStart, newShapeName, normalizeEdits, type EditOptions, type EditResult, type EditTarget, type TextEdit } from "./edit.js";
import { insertLine, insertPolygon } from "./points.js";

/** A shape to add: a basic shape (`library` null) or a library's exported shape. */
export interface NewShape {
  /** The shape's name: `rect`, or `say` in its library. */
  shape: string;
  /** The library name (`shapes.speech`), or null for a basic shape. */
  library: string | null;
  /** Its parameters without a default, as text to write: `[{ name: "label", value: '"Hello!"' }]`. */
  params?: readonly { name: string; value: string }[];
  /** Its size in drawing units, so it is centered on the spot. */
  size?: { width: number; height: number } | null;
}

export interface AddShapeOptions extends EditOptions {
  /** The active layer: the shape goes at the end of it. */
  layer?: string | null;
}

/** Basic shapes the Shapes list offers. */
const BASIC = new Set(["rect", "circle", "ellipse", "line", "polyline", "polygon", "path", "text"]);

/** Adds `shape` centered on `at` (drawing units), with its import if needed. */
export function addShape(target: EditTarget, shape: NewShape, at: { x: number; y: number }, options: AddShapeOptions = {}): EditResult {
  let result: EditResult;
  let imported: TextEdit | null = null;
  if (shape.library === null) {
    if (!BASIC.has(shape.shape)) {
      const r = blank();
      r.notices.push(`\`${shape.shape}\` is not a basic shape`);
      return r;
    }
    result = basicShape(target, shape.shape, at, options);
  } else {
    const use = importFor(target.source, shape.shape, shape.library);
    imported = use.edit;
    result = libraryShape(target, use.local, shape, at, options);
  }
  if (options.layer) result = intoLayer(target, result, options.layer);
  if (imported && result.edits.length > 0) result = { ...result, edits: normalizeEdits(target.source, [imported, ...result.edits]) };
  return result;
}

// ---- basic shapes ---------------------------------------------------------------------------

function basicShape(target: EditTarget, type: string, at: { x: number; y: number }, options: EditOptions): EditResult {
  const { frame } = target.scene;
  // A fifth of the canvas, as the toolbar's buttons do; a fixed size on an infinite canvas.
  const w = (frame.infinite ? 600 : frame.width) * 0.2;
  const h = (frame.infinite ? 400 : frame.height) * 0.2;
  const fmt = (n: number) => String(Math.round(n));
  const box = (bw: number, bh: number) => ({ x: Math.round(at.x - bw / 2), y: Math.round(at.y - bh / 2), w: Math.round(bw), h: Math.round(bh) });
  switch (type) {
    case "rect":
    case "ellipse":
      return insertShape(target, type, box(w, h), options);
    case "circle":
      return insertShape(target, "circle", box(w, w), options);
    case "text":
      return insertShape(target, "text", box(w, h / 2), options);
    case "line":
      return insertLine(target, { x: at.x - w / 2, y: at.y }, { x: at.x + w / 2, y: at.y }, fmt);
    case "polygon":
      return insertPolygon(target, [{ x: at.x, y: at.y - h / 2 }, { x: at.x + w / 2, y: at.y + h / 2 }, { x: at.x - w / 2, y: at.y + h / 2 }], fmt);
    case "polyline": {
      const pts = [[-w / 2, h / 2], [-w / 6, -h / 2], [w / 6, h / 2], [w / 2, -h / 2]].map(([dx, dy]) => `${fmt(at.x + dx)},${fmt(at.y + dy)}`).join(" ");
      return added(target, "polyline", (name) => `${name} is polyline(points="${pts}", fill=none, stroke=black)`);
    }
    default: {
      // path: a gentle S curve, open, so it shows as a line.
      const [x0, x1, y0, y1] = [at.x - w / 2, at.x + w / 2, at.y - h / 2, at.y + h / 2];
      const d = `M ${fmt(x0)} ${fmt(at.y)} C ${fmt(x0 + w / 3)} ${fmt(y0)} ${fmt(x1 - w / 3)} ${fmt(y1)} ${fmt(x1)} ${fmt(at.y)}`;
      return added(target, "path", (name) => `${name} is path(d="${d}", fill=none, stroke=black)`);
    }
  }
}

/** A new top-level shape line at the end of the file, selected. */
function added(target: EditTarget, type: string, line: (name: string) => string): EditResult {
  const name = newShapeName(target, type);
  return { edits: [appendLine(target.source, line(name))], notices: [], select: name };
}

// ---- library shapes -------------------------------------------------------------------------

function libraryShape(target: EditTarget, local: string, shape: NewShape, at: { x: number; y: number }, options: EditOptions): EditResult {
  const { frame } = target.scene;
  const pct = options.defaultUnit !== "pixel" && !frame.infinite;
  const length = (px: number, base: number) => (pct && base ? `${Math.round((px / base) * 1000) / 10}%` : String(Math.round(px)));
  const w = shape.size?.width ?? 0;
  const h = shape.size?.height ?? 0;
  const params = (shape.params ?? []).map((p) => `${p.name}=${p.value}`);
  const where = [`x=${length(at.x - w / 2, frame.width)}`, `y=${length(at.y - h / 2, frame.height)}`];
  return added(target, local, (name) => `${name} is ${local}(${[...params, ...where].join(", ")})`);
}

/**
 * How the drawing reaches `shape` of `library`: the name to write, and the import to add (null
 * when an `import` already brings it in, by name or with `*`). A name already used by something
 * else (an own definition, another import) gets an alias: `import say as say_speech from ...`.
 */
export function importFor(source: string, shape: string, library: string): { local: string; edit: TextEdit | null } {
  const statements = parse(source, new Diagnostics()).statements.filter((s) => s.indent === 0);
  const imports = statements.filter((s) => s.kind === "import");
  for (const s of imports) {
    if (s.importPath !== library) continue;
    if (s.importAll) return { local: shape, edit: null };
    const found = s.importNames?.find((n) => n.name === shape);
    if (found) return { local: found.alias ?? found.name, edit: null };
  }
  const taken = namesInScope(statements);
  let local = shape;
  if (taken.has(local)) {
    const base = `${shape}_${library.split(".").pop()!}`;
    local = base;
    for (let n = 2; taken.has(local); n++) local = `${base}${n}`;
  }
  const line = local === shape ? `import ${shape} from ${library}` : `import ${shape} as ${local} from ${library}`;
  const last = imports.at(-1);
  if (last) {
    const at = lineEnd(source, last.range.end);
    return { local, edit: { from: at, to: at, insert: `\n${line}` } };
  }
  const first = statements[0];
  if (first) {
    const at = lineStart(source, first.range.start);
    return { local, edit: { from: at, to: at, insert: `${line}\n` } };
  }
  return { local, edit: appendLine(source, line) };
}

/** Names the drawing's own top-level definitions and imports use. */
function namesInScope(statements: Statement[]): Set<string> {
  const names = new Set<string>();
  for (const s of statements) {
    if (s.kind === "import") for (const n of s.importNames ?? []) names.add(n.alias ?? n.name);
    else if (s.kind !== "shape" && s.kind !== "canvas" && s.kind !== "export" && s.name) names.add(s.name);
  }
  return names;
}

function lineEnd(src: string, pos: number): number {
  const nl = src.indexOf("\n", pos);
  return nl === -1 ? src.length : nl;
}
