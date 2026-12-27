import { useSize } from "ahooks";
import classNames from "classnames";
import { memo, useMemo, useRef } from "react";

export const CanvasGrid = memo(function CanvasGrid({ spacing = 25 }: { spacing?: number }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const size = useSize(containerRef);

  const gridCount = useMemo(() => {
    return {
      x: size?.width ? Math.ceil(size.width / spacing) : 0,
      y: size?.height ? Math.ceil(size.height / spacing) : 0,
    };
  }, [spacing, size]);

  function shouldHighlight(index: number) {
    return index % 4 === 0;
  }

  return (
    <div
      className="absolute! top-0 left-0 w-full h-full overflow-hidden pointer-events-none z-[998]"
      ref={containerRef}
    >
      {Array.from({ length: gridCount.x }).map((_, index) => (
        <div
          className={classNames(
            "absolute! h-full border-r border-[#aaa]",
            shouldHighlight(index) ? "opacity-70 border-solid" : "opacity-40 border-dotted",
          )}
          style={{ left: index * spacing }}
          key={index}
        />
      ))}
      {Array.from({ length: gridCount.y }).map((_, index) => (
        <div
          className={classNames(
            "absolute! w-full border-b border-[#aaa]",
            shouldHighlight(index) ? "opacity-70 border-solid" : "opacity-40 border-dotted",
          )}
          style={{ top: index * spacing }}
          key={index}
        />
      ))}
    </div>
  );
});
