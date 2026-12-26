import { PaintBrushIcon } from "@/components/icons/customization/common";
import { memo } from "react";
import styles from "./ColorButton.module.css";

interface ColorPickerProps {
  value: string;
  onChange: (color: string) => void;
}

export const ColorButton = memo(function ColorButton({ value, onChange }: ColorPickerProps) {
  return (
    <div className={styles.color_picker_button} style={{ backgroundColor: value }}>
      <PaintBrushIcon />
      <input
        type={"color"}
        className={styles.input_color}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
        }}
      />
    </div>
  );
});
