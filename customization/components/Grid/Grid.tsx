import { HTMLAttributes } from "react";

interface GridProps extends HTMLAttributes<HTMLDivElement> {
  // 列数
  columns?: number;
  // 最小宽度
  minWidth?: string | number;
  // 间距
  gap?: string | number;
}

export function Grid({ columns, minWidth, gap, style, className, ...rest }: GridProps) {
  return (
    <div
      {...rest}
      style={{
        gap,
        display: "grid",
        gridTemplateColumns: columns
          ? `repeat(${columns}, 1fr)`
          : minWidth
            ? `repeat(auto-fill, minmax(${typeof minWidth === "number" ? `${minWidth}px` : minWidth}, 1fr))`
            : undefined,
        ...style,
      }}
      className={className}
    />
  );
}
