import { useSize } from "ahooks";
import classNames from "classnames";
import { memo, useMemo, useRef } from "react";
import styles from "./CanvasGrid.module.css";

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
    <div className={styles.grid_container} ref={containerRef}>
      {Array.from({ length: gridCount.x }).map((_, index) => (
        <div
          className={classNames(styles.grid_x, shouldHighlight(index) && styles.bold)}
          style={{ left: index * spacing }}
          key={index}
        />
      ))}
      {Array.from({ length: gridCount.y }).map((_, index) => (
        <div
          className={classNames(styles.grid_y, shouldHighlight(index) && styles.bold)}
          style={{ top: index * spacing }}
          key={index}
        />
      ))}
    </div>
  );
});
