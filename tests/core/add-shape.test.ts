// Adding a shape from a Shapes list (ZoeyNyxx/zyxd#18, ZyxDraw #75): one text edit with its import line if needed.
import { describe, expect, it } from "vitest";
import { addShape, applyEdits, compile, importFor, type NewShape } from "../api.js";
import { ShapeLibraries } from "../../src/editor/shapes.js";

const CANVAS = "canvas(width=400, height=200)\n";
const SPEECH = `export say, note
say is shape(label, tip-x=40):
  b is rect(width=100, height=50)
  t is text(label, x=10, y=30)
note is shape(title, body, color=gold):
  b is rect(width=80, height=40, fill=color)
preview():
  say(label="Hello!", tip-x=10)
`;
const libraries = new Map([["library/shapes/speech.zyxdl", SPEECH]]);

/** Applies the add to `source`; returns the new text, what is selected, and its problems. */
function add(source: string, shape: NewShape, at = { x: 200, y: 100 }, layer: string | null = null, unit: "percent" | "pixel" = "pixel") {
  const target = { source, scene: compile(source, { libraries, libraryFolder: "library", path: "d.zyxd" }).scene };
  const edit = addShape(target, shape, at, { layer, defaultUnit: unit });
  const text = applyEdits(source, edit.edits);
  const errors = compile(text, { libraries, libraryFolder: "library", path: "d.zyxd" }).diagnostics.filter((d) => d.severity === "error");
  return { text, select: edit.select, errors, edits: edit.edits.length };
}

const say: NewShape = { shape: "say", library: "shapes.speech", params: [{ name: "label", value: '"Hello!"' }], size: { width: 100, height: 50 } };

describe("addShape: a library's shape", () => {
  it("adds the import and the shape line, centered on the spot, as one edit", () => {
    const r = add(CANVAS + "a is rect(x=10, y=10, width=20, height=20)\n", say);
    expect(r.text).toBe('import say from shapes.speech\ncanvas(width=400, height=200)\na is rect(x=10, y=10, width=20, height=20)\nsay1 is say(label="Hello!", x=150, y=75)\n');
    expect(r.select).toBe("say1");
    expect(r.errors).toEqual([]);
  });

  it("puts a new import after the last import line", () => {
    const src = "# Comic\nimport box from shapes.speech_old\n" + CANVAS;
    expect(importFor(src, "say", "shapes.speech").edit).toEqual({ from: src.indexOf("\ncanvas"), to: src.indexOf("\ncanvas"), insert: "\nimport say from shapes.speech" });
  });

  it("puts the first import before the first statement, after comments", () => {
    const r = add("# My drawing\n" + CANVAS, say);
    expect(r.text.startsWith("# My drawing\nimport say from shapes.speech\ncanvas(")).toBe(true);
  });

  it("works in an empty drawing", () => {
    expect(importFor("", "say", "shapes.speech").edit).toEqual({ from: 0, to: 0, insert: "import say from shapes.speech\n" });
  });

  it("uses an existing import: no new line, the name or its alias", () => {
    let r = add("import say from shapes.speech\n" + CANVAS, say);
    expect(r.text).toBe("import say from shapes.speech\n" + CANVAS + 'say1 is say(label="Hello!", x=150, y=75)\n');
    r = add("import say as bubble from shapes.speech\n" + CANVAS, say);
    expect(r.text).toContain('bubble1 is bubble(label="Hello!"');
    expect(r.text.match(/import/g)).toHaveLength(1);
    expect(r.errors).toEqual([]);
  });

  it("uses import *", () => {
    const r = add("import * from shapes.speech\n" + CANVAS, say);
    expect(r.text.match(/import/g)).toHaveLength(1);
    expect(r.text).toContain("say1 is say(");
    expect(r.errors).toEqual([]);
  });

  it("adds a second shape of the same library on its own import line", () => {
    const r = add("import say from shapes.speech\n" + CANVAS, { shape: "note", library: "shapes.speech", params: [{ name: "title", value: '"title"' }, { name: "body", value: '"body"' }] });
    expect(r.text).toContain("import say from shapes.speech\nimport note from shapes.speech\n");
    expect(r.errors).toEqual([]);
  });

  it("imports with `as` when the name already means something else", () => {
    const own = "say is shape():\n  r is rect(width=10, height=10)\n";
    let r = add(CANVAS + own, say);
    expect(r.text).toContain("import say as say_speech from shapes.speech\n");
    expect(r.text).toContain('say_speech1 is say_speech(label="Hello!"');
    expect(r.errors).toEqual([]);
    r = add("import say from other.bubbles\nimport x as say_speech from other.more\n" + CANVAS, say);
    expect(r.text).toContain("import say as say_speech2 from shapes.speech\n");
  });

  it("fills parameters without a default, from the list (preview line or the name)", () => {
    const r = add(CANVAS, { shape: "note", library: "shapes.speech", params: [{ name: "title", value: '"title"' }, { name: "body", value: '"body"' }], size: null });
    expect(r.text).toContain('note1 is note(title="title", body="body", x=200, y=100)');
    expect(r.errors).toEqual([]);
  });

  it("writes percent when that is the unit for new values", () => {
    const r = add(CANVAS, say, { x: 200, y: 100 }, null, "percent");
    expect(r.text).toContain('say1 is say(label="Hello!", x=37.5%, y=37.5%)');
  });

  it("goes into the active layer, with the import at the top", () => {
    const src = CANVAS + "back is layer():\n  a is rect(x=0, y=0, width=10, height=10)\nfront is layer()\n";
    const r = add(src, say, { x: 200, y: 100 }, "back");
    expect(r.text).toBe(
      "import say from shapes.speech\n" + CANVAS + 'back is layer():\n  a is rect(x=0, y=0, width=10, height=10)\n  say1 is say(label="Hello!", x=150, y=75)\nfront is layer()\n',
    );
    expect(r.select).toBe("back.say1");
    expect(r.edits).toBe(2);
    expect(r.errors).toEqual([]);
  });
});

describe("addShape: a basic shape", () => {
  it.each([
    ["rect", "rect1 is rect(x=160, y=80, width=80, height=40)"],
    ["circle", "circle1 is circle(x=160, y=60, r=40)"],
    ["ellipse", "ellipse1 is ellipse(x=160, y=80, rx=40, ry=20)"],
    ["text", 'text1 is text("Text", x=160, y=90, font-size=20)'],
    ["line", "line1 is line(x1=160, y1=100, x2=240, y2=100)"],
    ["polygon", 'polygon1 is polygon(points="200,80 240,120 160,120")'],
    ["polyline", 'polyline1 is polyline(points="160,120 187,80 213,120 240,80", fill=none, stroke=black)'],
    ["path", 'path1 is path(d="M 160 100 C 187 80 213 120 240 100", fill=none, stroke=black)'],
  ])("%s: only the shape line, centered", (shape, line) => {
    const r = add(CANVAS, { shape, library: null });
    expect(r.text).toBe(CANVAS + line + "\n");
    expect(r.select).toBe(`${shape}1`);
    expect(r.errors).toEqual([]);
  });

  it("goes into the active layer too", () => {
    const r = add(CANVAS + "back is layer()\n", { shape: "rect", library: null }, { x: 200, y: 100 }, "back");
    expect(r.text).toBe(CANVAS + "back is layer():\n  rect1 is rect(x=160, y=80, width=80, height=40)\n");
    expect(r.select).toBe("back.rect1");
  });

  it("refuses a name that isn't a basic shape", () => {
    const target = { source: CANVAS, scene: compile(CANVAS).scene };
    expect(addShape(target, { shape: "star", library: null }, { x: 0, y: 0 }).edits).toEqual([]);
  });
});

describe("ShapeLibraries.newShape", () => {
  const libs = new ShapeLibraries();
  libs.set([{ name: "shapes.speech", text: SPEECH }]);

  it("takes required parameters from the first preview() line, else their names, and the size", () => {
    expect(libs.newShape({ library: "shapes.speech", shape: "say" })).toEqual({ shape: "say", library: "shapes.speech", params: [{ name: "label", value: '"Hello!"' }], size: { width: 100, height: 50 } });
    const note = libs.newShape({ library: "shapes.speech", shape: "note" });
    expect(note.params).toEqual([{ name: "title", value: '"title"' }, { name: "body", value: '"body"' }]);
    expect(note.size).toEqual({ width: 80, height: 40 });
  });

  it("is empty for a basic shape or a missing one", () => {
    expect(libs.newShape({ library: null, shape: "rect" })).toEqual({ shape: "rect", library: null, params: [], size: null });
    expect(libs.newShape({ library: "gone", shape: "x" }).params).toEqual([]);
  });

  it("adds what the list shows, with no problems", () => {
    const r = add(CANVAS, libs.newShape({ library: "shapes.speech", shape: "note" }));
    expect(r.errors).toEqual([]);
  });
});
