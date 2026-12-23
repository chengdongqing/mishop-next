import { Children, Fragment, type HTMLAttributes, type ReactNode } from "react";
interface SpaceProps extends HTMLAttributes<HTMLDivElement> {
  // 排列方向
  direction?: "horizontal" | "vertical";
  // 对齐方式
  align?: "start" | "end" | "center";
  // 间距大小
  size?: string | number;
  // 分隔元素
  split?: ReactNode;
  // 自动换行
  wrap?: boolean;
}

const spaceAlign = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
};

export default function Space({
  direction = "horizontal",
  align = "center",
  size = 8,
  split,
  wrap,
  style,
  className,
  children,
  ...rest
}: SpaceProps) {
  const items = Children.toArray(children);
  return (
    <div
      {...rest}
      className={className}
      style={{
        ...style,
        display: "inline-flex",
        flexDirection: direction === "horizontal" ? "row" : "column",
        alignItems: spaceAlign[align],
        flexWrap: wrap ? "wrap" : "nowrap",
        gap: size,
      }}
    >
      {items.map((item, index) => (
        <Fragment key={index}>
          {index > 0 && split}
          <span style={{ display: "inline-flex" }}>{item}</span>
        </Fragment>
      ))}
    </div>
  );
}
