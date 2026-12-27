import { PaintBrushIcon } from "@/components/icons/customization/common";
import { memo } from "react";

interface ColorPickerProps {
  value: string;
  onChange: (color: string) => void;
}

export const ColorButton = memo(function ColorButton({ value, onChange }: ColorPickerProps) {
  return (
    <div
      className="relative w-[40px] h-[40px] rounded-[3px] shadow-[0_0_3px_#b7b7b7] flex items-center justify-center text-[18px] text-white cursor-pointer"
      data-native-color-control=""
      style={{ backgroundColor: value }}
    >
      <PaintBrushIcon />
      <input
        type={"color"}
        className="absolute! inset-0 w-full h-full opacity-0 cursor-pointer"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
        }}
      />
    </div>
  );
});
