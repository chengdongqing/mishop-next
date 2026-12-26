/** Static toolbar control styling; mask URL and editor geometry stay inline. */
export const toolbarClasses = {
  input:
    "w-[75px]! bg-transparent! border-transparent! text-[color:var(--editor-text)]! hover:bg-[var(--editor-active)]! focus-within:bg-[var(--editor-active)]! [&_.ant-input-number-input]:text-[color:var(--editor-text)] [&_.ant-input-number-suffix]:pe-0",
  alignOptionCell: "p-[2px] min-w-0",
  alignOption: "w-full! min-w-0! px-[4px]! gap-[4px]! justify-start!",
  alignOptionLabel: "min-w-0 truncate",
  alignIcon:
    "inline-block flex-[0_0_24px] w-[24px] h-[24px] me-0 bg-current [mask-repeat:no-repeat] [mask-position:center] [mask-size:contain] [-webkit-mask-repeat:no-repeat] [-webkit-mask-position:center] [-webkit-mask-size:contain] [forced-color-adjust:none]",
  caretDownIcon: "text-[color:var(--editor-muted)] text-[12px]",
  fontFamilyLabel: "inline-flex items-center min-w-0 max-w-[18vw] whitespace-nowrap align-middle",
  fontFamilyName: "min-w-0 truncate max-w-[10vw]",
  fontFamilyVariant: "min-w-0 truncate ms-[4px] text-[12px] font-normal max-w-[6vw]",
  fontFamilyCaret: "flex-none text-[color:var(--editor-muted)] text-[12px]",
  textEnabledCaret:
    "absolute! w-[4px] h-[4px] top-0 right-0 bg-[var(--color-primary)] rounded-full",
} as const;
