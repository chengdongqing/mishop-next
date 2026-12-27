"use client";

import clsx from "clsx";
import React, {
  Children,
  CSSProperties,
  PropsWithChildren,
  RefObject,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import styles from "./styles.module.css";
import useUpdateEffect from "@/hooks/useUpdateEffect";
// 临时解决方案。基于turbopack启动并使用css modules时，且animation中定义的duration是css变量，会导致不能正确解析animation name
import "./keyframes.css";

export interface CarouselProps extends PropsWithChildren {
  ref?: RefObject<CarouselInstance | null>;
  style?: CSSProperties;
  className?: string;
  // 自动切换
  autoplay?: boolean;
  // 动画效果
  animation?: "scrollX" | "scrollY" | "fade";
  // 动画方向
  direction?: "forward" | "reverse";
  // 动画时长
  duration?: number;
  // 切换间隔
  interval?: number;
  // 衔接滑动
  circular?: boolean;
  // 切换后
  afterChange?: (current: number) => void;
  // 切换前
  beforeChange?: (current: number, next: number) => void;
}

export interface CarouselInstance {
  next: () => void;
  prev: () => void;
  to: (index: number) => void;
}

export default function Carousel({
  ref,
  children,
  autoplay = true,
  animation = "fade",
  direction: direction1 = "forward",
  duration = 800,
  interval = 3000,
  circular = true,
  style,
  className,
  afterChange,
  beforeChange,
}: CarouselProps) {
  const [focusWithin, setFocusWithin] = useState(false);
  const [{ activeIndex, prevIndex, nextIndex, direction, timer }, { switchIndex, startPlay }] =
    useCarousel({
      direction: direction1,
      children,
      autoplay: autoplay && !focusWithin,
      interval,
      circular,
      afterChange,
      beforeChange,
    });

  function toIndex(index: number) {
    startPlay();
    switchIndex(true, index);
  }

  useImperativeHandle(ref, () => ({
    next() {
      startPlay();
      switchIndex();
    },
    prev() {
      startPlay();
      switchIndex(false);
    },
    to: toIndex,
  }));

  return (
    <ul
      style={
        {
          ...style,
          "--duration": `${duration}ms`,
        } as CSSProperties
      }
      className={clsx("relative h-full w-full overflow-hidden", styles.carousel, className)}
      onMouseEnter={() => {
        clearInterval(timer.current);
      }}
      onMouseLeave={startPlay}
      onFocusCapture={() => {
        clearInterval(timer.current);
        setFocusWithin(true);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocusWithin(false);
      }}
    >
      {Children.map(children, (child, index) => (
        <li
          inert={index !== activeIndex}
          aria-hidden={index !== activeIndex}
          className={clsx(
            "absolute top-0 left-0 w-full",
            styles.carouselItem,
            styles[animation],
            styles[direction as string],
            index === activeIndex && styles.active,
            prevIndex === index && styles.prev,
            nextIndex === index && styles.next,
          )}
        >
          {child}
        </li>
      ))}
    </ul>
  );
}

function useCarousel({
  direction: direction1,
  children,
  autoplay,
  interval,
  circular,
  afterChange,
  beforeChange,
}: CarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [prevIndex, setPrevIndex] = useState(-1);
  const [nextIndex, setNextIndex] = useState(-1);
  const [direction, setDirection] = useState<typeof direction1>(direction1);

  const timer = useRef<NodeJS.Timeout>(undefined);
  const length = useMemo(() => Children.count(children), [children]);

  const switchIndex = useCallback(
    (next = true, index = -1) => {
      setActiveIndex((value) => {
        setPrevIndex(value);
        let newValue = index;
        if (index === -1) {
          if (next) {
            newValue = value < length - 1 ? value + 1 : 0;
            setDirection(newValue === 0 && !circular ? "reverse" : "forward");
          } else {
            setDirection("reverse");
            newValue = value > 0 ? value - 1 : length - 1;
          }
        } else {
          if (index > value) {
            setDirection("forward");
          } else {
            setDirection("reverse");
          }
        }
        setNextIndex(newValue);
        beforeChange?.(value, newValue);
        return newValue;
      });
    },
    [beforeChange, circular, length],
  );

  const startPlay = useCallback(() => {
    if (autoplay && length > 1 && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      clearInterval(timer.current);
      timer.current = setInterval(switchIndex, interval);
    }
  }, [autoplay, interval, switchIndex, length]);

  useEffect(() => {
    startPlay();
    return () => {
      clearInterval(timer.current);
    };
  }, [startPlay]);
  useUpdateEffect(() => {
    afterChange?.(activeIndex);
  }, [activeIndex, afterChange]);

  return [
    { activeIndex, prevIndex, nextIndex, direction, timer, length },
    { switchIndex, startPlay },
  ] as const;
}
