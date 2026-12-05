/**
 * `@zoeynyxx/zyxd/editor`: the parts of a Zyxd editor shared by the Obsidian plugin and the online
 * demo (ZoeyNyxx/zyxd#6 step 2, kapilsharma/ZyxDraw#66). Browsers only.
 *
 * The text editor pieces are CodeMirror 6 extensions. CodeMirror is a peer dependency: the host
 * brings its own copy (Obsidian ships one), so there is only ever one in the page.
 *
 * The drawing area (`DrawingEditor`), the Attributes (`AttributesForm`), the Layers (`LayersView`)
 * and the Help (`HelpView`) each take an `EditorUi` for what looks different per host:
 * notices, right-click menus, icons. Its CSS classes start with `zyxdraw-`; the host styles them.
 *
 * Unstable: this entry changes in any 0.x release while the editor moves here.
 */
export { scanHighlights, zyxdCodeBlocks, zyxHighlighting, zyxCodeBlockHighlighting, type HighlightRange, type TokenClass } from "./highlight.js";
export { zyxLanguageSupport } from "./language.js";
export { createCanvasMeasurer, mountSvg, renderDiagnostics, svgToPng, uniqueIds } from "./dom.js";
export { formatProblems, problemsOf, type Problem } from "../inspect.js";
export { DrawingEditor, type DrawingHost } from "./drawing.js";
export { TOOLS, TOOL_HELP, DOCS_URL, PATHS_DOCS_URL, docsUrl, forPlatform, type Tool, type ToolHelp, type HelpStep } from "./tool-help.js";
export { colorToHex, hasSyntaxErrors } from "./colors.js";
export type { EditorUi, Guide, MenuEntry, MenuItem } from "./ui.js";
export { AttributesForm, type AttributesHost } from "./attributes.js";
export { LayersView, type LayersHost } from "./layer-panel.js";
export { HelpView } from "./help-panel.js";
export type { PanelView } from "./panels.js";
export { ShapesView, type ShapesHost, type ShapesViewOptions } from "./shapes-panel.js";
export {
  BASIC_SHAPES, SHAPE_DRAG_TYPE, ShapeLibraries, listShapes, readShapeDragData, shapeDragData, shapesTree,
  type LibraryShapes, type ListedShape, type ShapeRef, type ShapesFolder, type ShapesLibrary,
} from "./shapes.js";
export type { NewShape } from "../edit/add-shape.js";
