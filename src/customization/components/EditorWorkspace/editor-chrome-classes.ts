/** One shared static chrome for the design and mockup editors. Runtime canvas
 * geometry, drag transformations and SVG rendering are intentionally separate.
 * Theme colors continue to use the existing semantic editor variables. */
export const editorChromeClasses = {
  header:
    "h-[45px] px-[16px] py-0 bg-[var(--editor-surface)] shadow-[0_1px_0_var(--editor-border)] z-[902]",
  heading: "text-[color:var(--editor-text)] text-[17px] font-semibold max-w-[40vw]",
  toolbar:
    "w-full max-w-full min-w-0 h-[40px] flex-[0_0_40px] overflow-x-auto overflow-y-hidden [scrollbar-width:thin] whitespace-nowrap px-[8px] py-0 bg-[var(--editor-subtle)] text-[color:var(--editor-text)] shadow-[0_1px_0_var(--editor-border)] z-[2]",
  canvas: "flex-1 relative p-[50px] bg-[var(--editor-workspace)] overflow-auto",
  canvasSurface:
    "z-[1] overflow-hidden shadow-[0_6px_24px_rgb(0_0_0/12%)] bg-white bg-[url('/pod-assets/transparent.png')] bg-repeat [background-position:0_0]",
  sidebar:
    "bg-[var(--editor-subtle)] text-[color:var(--editor-text)] border-e border-[var(--editor-border)]",
  sectionBar: "h-[37px] bg-[var(--editor-subtle)] text-[color:var(--editor-text)]",
  layerRow: "text-[color:var(--editor-text)] bg-[var(--editor-surface)]",
  layerBody: "flex-1 min-w-0 p-[13px] text-[12px] overflow-hidden cursor-pointer",
  layerBodySelected: "bg-[var(--editor-active)] text-[color:var(--editor-action)]",
  sectionHeading:
    "sticky! top-0 z-[1] flex items-center px-[16px] [border-block-end:1px_solid_var(--editor-border)] text-[13px] font-semibold",
  iconAction:
    "size-6 shrink-0 flex items-center justify-center rounded-full cursor-pointer text-[var(--editor-muted)] hover:text-[var(--editor-action)] hover:bg-[var(--editor-active)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)] transition-colors duration-150",
  positionPanel: "w-[180px] pt-[20px]",
} as const;

/** Ant Design owns the text button / tooltip trigger. Only static editor
 * styling is customized; geometry, focus and AntD tooltip lifecycle stay intact. */
export const editorButtonClasses = {
  base: "text-[color:var(--editor-text,#fff)]! px-[2px]! py-0! transition-none! flex! items-center justify-center hover:text-[color:var(--editor-action,#fff)]! hover:bg-[var(--editor-active,transparent)]! [&.ant-btn-text:disabled]:text-[color:var(--editor-text,#fff)]! [&.ant-btn-text:disabled]:opacity-50",
  small: "[transform:scale(0.8)]",
} as const;
