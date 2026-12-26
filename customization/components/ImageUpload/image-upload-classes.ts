import scoped from "./ImageUpload.module.css";

const imageBox =
  "relative mb-2.5 flex size-[150px] items-center justify-center rounded-[3px] text-[#d6d6d6] shadow-[0_0_3px_rgba(0,0,0,0.2)] [&_img]:size-full [&_img]:object-scale-down";

export const imageUploadStyles = {
  image_wrapper: imageBox + " bg-white p-[3px]",
  image_wrapper_upload: imageBox + " cursor-pointer border-2 border-dashed bg-[#edf4ff]",
  image_wrapper_upload_border: "border-transparent",
  image_wrapper_background: "relative flex size-[150px] justify-center p-[3px] text-[#d6d6d6]",
  upload_outlined:
    "absolute! end-[3px] bottom-[3px] cursor-pointer rounded-full p-[7px] text-[18px] text-white",
  upload_outlined_black: "bg-black",
  image_loading:
    scoped.image_loading +
    " absolute! top-0 mb-2.5 flex size-[150px] flex-col items-center justify-end rounded-[3px] bg-black/76 p-[3px] text-white [&_img]:mb-[15px] [&_img]:size-[60px]",
  upload_tip: "mt-5 mb-2.5 text-center text-[12px] leading-[15px]",
  photo_error: "mb-1 text-[12px] leading-[1.4] font-normal italic text-[#ea4335]",
  remark:
    "mt-2 whitespace-pre-line font-normal italic text-[var(--color-text-muted,#767676)] [word-break:break-word]",
  removeBtn:
    "absolute! z-1 -end-1.5 -top-1.5 size-5 cursor-pointer rounded-full bg-white text-[#6b7280] transition-all duration-200 hover:text-[#9ca3af]",
};
