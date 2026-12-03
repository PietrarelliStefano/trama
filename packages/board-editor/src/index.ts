/** BoardMind editor: `<trama-board-editor>` Web Component and its DOM-free controller (§7). */
export { BoardEditorElement, defineBoardEditor } from "./element";
export type { BoardChangeDetail, EditorPhotos } from "./element";
export { EditorController } from "./controller";
export type { EditorControllerOptions, Modifiers, Selection } from "./controller";
export { TOOLS, toolById, toolByKey } from "./tools";
export type { ArrowStyle, Tool, ToolDef } from "./tools";
export { entitiesInBox, hitTest } from "./hit";
export type { Hit } from "./hit";
