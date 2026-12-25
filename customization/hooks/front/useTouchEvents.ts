import { useFrontContext } from "@pod/contexts/front/FrontContext";
import styles from "@pod/features/(front)/thumbnail-window/styles.module.css";
import { NullableRef, Point, Size } from "@pod/types/common";
import { MouseEvent, TouchEvent, useEffect, useRef, useState } from "react";

const screenWidth = window.innerWidth;
const screenHeight = window.innerHeight;

export const useTouchEvents = (containerRef: NullableRef<HTMLDivElement>, windowSize: Size) => {
  const { width, height } = windowSize;
  const { direction } = useFrontContext();

  const startPosition = useRef<Point>({
    x: 0,
    y: 0,
  });
  const [position, setPosition] = useState({ x: 0, y: screenHeight * 0.1 });
  const [sticky, setSticky] = useState<"left" | "right" | null>(null);

  useEffect(() => {
    if (direction !== "rtl") return;

    setPosition((prev) => ({
      ...prev,
      x: -screenWidth + width + 20,
    }));
  }, [direction]);

  const handleTouchStart = (e: TouchEvent) => {
    const touch = e.touches[0];
    startPosition.current = {
      x: touch.clientX,
      y: touch.clientY,
    };
  };

  const handleTouchMove = (e: TouchEvent) => {
    const touch = e.touches[0];
    const dx = touch.clientX - startPosition.current.x;
    const dy = touch.clientY - startPosition.current.y;

    setPosition((prev) => ({
      x: sticky ? prev.x : prev.x + dx, // 收起后仅允许上下拖动
      y: prev.y + dy,
    }));

    startPosition.current = {
      x: touch.clientX,
      y: touch.clientY,
    };
  };

  function handleTouchEnd() {
    addTransitionClass();

    // 拖动到右边，且超出自身宽度的1/3，靠右侧收起
    if (position.x > width / 3) {
      setPosition((prev) => ({
        ...prev,
        x: width - 10,
      }));
      setSticky("right");
    }
    // 拖动到左边，且超出自身宽度的1/3，靠左侧收起
    else if (screenWidth - (Math.abs(position.x) + width) < -width / 3) {
      setPosition((prev) => ({
        ...prev,
        x: -screenWidth + 30,
      }));
      setSticky("left");
    }
    // 拖动的位置在屏幕的左边，靠左侧贴边
    else if (position.x < -(screenWidth / 2 - width / 2)) {
      setPosition((prev) => ({
        ...prev,
        x: -screenWidth + width + 20,
      }));
    }
    // 其他情况，靠右侧贴边
    else {
      setPosition((prev) => ({
        ...prev,
        x: 0,
      }));
    }

    // 若往上拖动，超出屏幕范围，则回到最顶部
    if (position.y < 0) {
      setPosition((prev) => ({
        ...prev,
        y: 0,
      }));
    }
    // 若往下拖动，超出屏幕范围，则回到最底部
    else if (position.y > screenHeight - height - 20) {
      setPosition((prev) => ({
        ...prev,
        y: screenHeight - height - 20,
      }));
    }
  }

  function addTransitionClass() {
    containerRef.current?.classList.add(styles.autoMove);

    setTimeout(() => {
      containerRef.current?.classList.remove(styles.autoMove);
    }, 300);
  }

  function handleExpand(e: MouseEvent) {
    e.stopPropagation();

    setPosition((prev) => ({
      ...prev,
      x: sticky === "right" ? 0 : -screenWidth + width + 20,
    }));
    setSticky(null);
  }

  return {
    sticky,
    position,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    handleExpand,
  };
};
