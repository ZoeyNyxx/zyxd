// @zoeynyxx/zyxd/edit: the text edits behind a drawing editor. Each one returns small text edits,
// so comments and formatting stay. Unstable: names and shapes here can change in any 0.x release.
// Pure TypeScript: no DOM, no file access.
import { compile, type CompileOptions } from "./compile.js";
import { Code } from "./diagnostics.js";

export * from "./edit/edit.js";
export * from "./edit/properties.js";
export * from "./edit/arrange.js";
export * from "./edit/visibility.js";
export { addShape, importFor, type AddShapeOptions, type NewShape } from "./edit/add-shape.js";
export {
  bendableSides,
  bendSide,
  bentPointsText,
  canAddPoints,
  continuePath,
  deletePoint,
  hasPoints,
  insertedPointsText,
  insertLine,
  insertPath,
  insertPoint,
  insertPolygon,
  localOrigin,
  movePoint,
  movedPointsText,
  openEnds,
  overlayTransforms,
  pointHandles,
  pointKind,
  pointSourceRange,
  previewGeometry,
  setPathNumber,
  setPointSmooth,
  sideHandles,
  stepsAt,
  stepsOf,
  type NumberFormat,
  type OpenEnd,
  type PointDragOptions,
  type PointHandle,
} from "./edit/points.js";
export { arcThrough, halfCircle, pathSteps, penArc, penPathData, smoothThrough, type PathStep, type PenNode, type Pt, type StepNumber } from "./edit/path-nodes.js";
export { canWriteAsD, canWriteAsSteps, stepsForD, writeAsD, writeAsSteps } from "./edit/path-steps-edit.js";

// Helpers an editor needs around the edits: transforms, grid, bounds, go to definition, galleries.
export { shapeTransform } from "./transform.js";
export { formatCoordinate, gridPath, gridSteps, snapDelta } from "./grid.js";
export { contentBounds, INFINITE_PADDING, type Bounds } from "./bounds.js";
export { definitionAt, nameDefinition, shapeDefinition, topLevel, type DefinitionLink, type DefinitionTarget } from "./navigate.js";
export { isPreviewBlock } from "./resolve/resolve.js";
export { GALLERY_GAP, GALLERY_WIDTH, galleryLayers } from "./gallery.js";

/**
 * References an edit would break: "unknown shape" problems that the text after the edit has and
 * the text before does not (moving a shape to another layer or group changes its path, and
 * deleting it removes it). Messages, one per broken reference. Names are found anywhere in the
 * file, whatever the order, so reordering alone never breaks a reference.
 */
export function brokenReferences(before: string, after: string, options: CompileOptions = {}): string[] {
  const unknown = (source: string) => compile(source, options).diagnostics.filter((d) => d.code === Code.UnknownShape);
  const old = unknown(before).map((d) => d.message);
  const out: string[] = [];
  for (const d of unknown(after)) {
    const i = old.indexOf(d.message);
    if (i !== -1) old.splice(i, 1);
    else out.push(`Line ${after.slice(0, d.range.start).split("\n").length}: ${d.message}`);
  }
  return out;
}
