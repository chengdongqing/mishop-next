import overrides from "./layer-form-overrides.module.css";

/** Shared layer-form presentation; real control values and SVG geometry are separate. */
export const layerFormClasses = {
  editor: `h-[calc(100vh_-_45px)] overflow-y-auto bg-[var(--editor-subtle)] ${overrides.editor}`,
  header: `sticky! top-0 z-[10] h-[40px] leading-[40px] bg-[var(--editor-subtle)] shadow-[0_1px_0_var(--editor-border)] ${overrides.header}`,
  backButton: `w-[40px] h-[40px] cursor-pointer absolute! top-0 left-0 flex items-center justify-center ${overrides.backButton}`,
  headerTitle: "text-center font-bold max-w-[80%] mx-auto truncate",
  collapse: overrides.collapse,
  insetPanel: `text-[color:var(--editor-text)] p-[8px] rounded-[6px] bg-[var(--editor-subtle)] ${overrides.insetPanel}`,
  spacedPanel: "mt-[10px]",
  warningDescription: "text-[color:var(--pod-admin-warning)] py-[10px]",
  helpIcon: "opacity-60 cursor-pointer hover:opacity-80",
  advancedCondition:
    "w-full [&_.ant-space-item:last-child]:flex-1 [&_.ant-space-item:last-child]:flex [&_.ant-space-item:last-child]:overflow-hidden",
  clipartOptions: "mt-[12px] mb-[4px]",
  repositionPanel: "mt-[20px] mb-[10px]",
  defaultValueChecked: "mb-[8px]",
  clipartThumb: "w-[40px] h-[40px] [&_img]:w-full [&_img]:h-full [&_img]:object-scale-down",
  clipartColor: "w-full h-full",
  uploadTips: "text-[color:var(--pod-admin-warning)] text-[12px] italic my-[30px]",
  effectDelete:
    "w-[20px] h-[20px] flex items-center justify-center ms-[6px] text-white bg-[#6c757d] rounded-[2px] cursor-pointer z-[999]",
  effectTooltip:
    "h-[40px] items-center px-[10px] border border-dotted border-[var(--editor-border)] mb-[10px]",
  imageEffects: overrides.imageEffects,
  treeSelect: overrides.treeSelect,
} as const;

export const addOnChoiceClasses = {
  summary: "mt-[20px] p-[10px]",
  summaryTitle: "mb-[10px]",
  tag: "max-w-full mb-[6px] [overflow-wrap:break-word] whitespace-pre-wrap",
  defaults: "mt-[20px]",
  defaultTitle: "font-bold mb-[4px]",
  list: "flex flex-wrap mb-[14px]",
  item: "relative py-[6px] px-[12px] bg-[#6c757d] cursor-pointer me-[6px] mb-[6px] border border-solid rounded-[3px] overflow-hidden",
  marker:
    "absolute! top-0 left-0 w-[17px] h-[17px] bg-[var(--color-primary)] flex items-center justify-center",
  markerIcon: "text-white -ms-px -mt-px",
  action: "text-center",
} as const;
