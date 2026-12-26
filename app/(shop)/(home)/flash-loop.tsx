"use client";

import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type Ref,
} from "react";
import { useReducedMotion } from "motion/react";

const visibleSlots = 4;
const durationMs = 500;
export type FlashLoopHandle = { next(): void; prev(): void };

export default function FlashLoop({
  cards,
  ref,
}: {
  cards: ReactNode[];
  ref?: Ref<FlashLoopHandle>;
}) {
  const looping = cards.length > visibleSlots;
  const prefix = looping ? visibleSlots : 0;
  const [position, setPosition] = useState(prefix);
  const [animated, setAnimated] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const reducedMotion = useReducedMotion();
  const positionRef = useRef(prefix);
  const locked = useRef(false);
  const fallback = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pointer = useRef<number | null>(null);
  const suppressClick = useRef(false);
  const track = useRef<HTMLDivElement>(null);
  const count = cards.length;
  const slides = looping
    ? [...cards.slice(-visibleSlots), ...cards, ...cards.slice(0, visibleSlots)]
    : cards;

  const settle = useCallback(() => {
    if (!locked.current) return;
    if (fallback.current !== undefined) clearTimeout(fallback.current);
    fallback.current = undefined;
    let next = positionRef.current;
    if (next >= prefix + count) next -= count;
    if (next < prefix) next += count;
    // Remove the transition before moving from the cloned edge to the original.
    // Both sets contain the same cards, so resetting the transform is invisible.
    if (track.current) {
      track.current.style.transition = "none";
      track.current.style.setProperty("--loop-offset", (next * 100) / visibleSlots + "%");
    }
    setAnimated(false);
    positionRef.current = next;
    setPosition(next);
    locked.current = false;
  }, [prefix, count]);

  const move = useCallback(
    (step: number) => {
      if (!looping || locked.current) return;
      locked.current = true;
      const next = positionRef.current + step;
      positionRef.current = next;
      if (reducedMotion) {
        settle();
        return;
      }
      // The previous reset must be committed without transition before enabling it.
      if (track.current) {
        track.current.style.transition = "none";
        track.current.getBoundingClientRect();
        track.current.style.transition = "";
      }
      setAnimated(true);
      setPosition(next);
      fallback.current = setTimeout(settle, durationMs + 100);
    },
    [looping, reducedMotion, settle],
  );

  useImperativeHandle(ref, () => ({ next: () => move(1), prev: () => move(-1) }), [move]);
  useEffect(() => {
    if (!looping || reducedMotion || hovered || focused) return;
    const timer = setInterval(() => {
      if (document.visibilityState !== "hidden") move(1);
    }, 5000);
    return () => clearInterval(timer);
  }, [looping, reducedMotion, hovered, focused, move]);
  useEffect(
    () => () => {
      if (fallback.current !== undefined) clearTimeout(fallback.current);
      locked.current = false;
    },
    [],
  );

  return (
    <div
      className="touch-pan-y overflow-hidden"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
      onPointerDown={(event) => {
        pointer.current = event.clientX;
        suppressClick.current = false;
      }}
      onPointerUp={(event) => {
        if (pointer.current === null) return;
        const distance = event.clientX - pointer.current;
        pointer.current = null;
        if (!looping || Math.abs(distance) < 35) return;
        suppressClick.current = true;
        const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
        move(distance < 0 !== rtl ? 1 : -1);
      }}
      onPointerCancel={() => {
        pointer.current = null;
      }}
      onClickCapture={(event) => {
        if (suppressClick.current) {
          event.preventDefault();
          event.stopPropagation();
          suppressClick.current = false;
        }
      }}
    >
      <div
        ref={track}
        data-flash-loop-position={position}
        className="flex w-full [transform:translate3d(calc(-1_*_var(--loop-offset)),0,0)] transition-transform duration-500 ease-[cubic-bezier(0.24,0.7,0.25,1)] rtl:[transform:translate3d(var(--loop-offset),0,0)]"
        style={
          {
            "--loop-offset": (position * 100) / visibleSlots + "%",
            transition: animated ? undefined : "none",
          } as CSSProperties
        }
        onTransitionEnd={(event) => {
          if (event.target === event.currentTarget && event.propertyName === "transform") settle();
        }}
      >
        {slides.map((card, index) => {
          const visible = index >= position && index < position + visibleSlots;
          return (
            <div
              key={index}
              className="min-w-0 flex-[0_0_25%]"
              inert={!visible}
              aria-hidden={!visible}
            >
              {card}
            </div>
          );
        })}
      </div>
    </div>
  );
}
