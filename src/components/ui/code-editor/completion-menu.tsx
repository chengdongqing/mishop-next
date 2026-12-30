"use client";
import { Button } from "antd";
import { useLayoutEffect, useRef } from "react";
import type { codePalettes } from "./syntax";
type Props = {
  id: string;
  options: string[];
  index: number;
  position: { x: number; y: number; above: boolean };
  palette: (typeof codePalettes)["light" | "dark"];
  onChoose: (name: string) => void;
};
export default function CompletionMenu({ id, options, index, position, palette, onChoose }: Props) {
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = list.current,
      active = element?.children[index] as HTMLElement | undefined;
    if (!element || !active) return;
    if (active.offsetTop < element.scrollTop) element.scrollTop = active.offsetTop;
    else if (active.offsetTop + active.offsetHeight > element.scrollTop + element.clientHeight)
      element.scrollTop = active.offsetTop + active.offsetHeight - element.clientHeight;
  }, [index]);
  return (
    <div
      ref={list}
      id={id}
      role="listbox"
      data-dynamic-attribute-suggestions=""
      className="absolute z-20 min-w-44 max-h-40 overflow-auto rounded-md border p-1 shadow-sm"
      style={{
        left: position.x,
        top: position.y,
        transform: position.above ? "translateY(-100%)" : undefined,
        backgroundColor: palette.background,
        color: palette.text,
        borderColor: palette.comment,
      }}
    >
      {options.map((name, i) => (
        <Button
          key={name}
          id={id + "-" + i}
          role="option"
          aria-selected={i === index}
          type="text"
          htmlType="button"
          className="flex! w-full justify-start! px-2! text-left font-mono"
          style={{
            color: palette.text,
            backgroundColor: i === index ? palette.linkBackground : undefined,
          }}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onChoose(name)}
        >
          {name}
        </Button>
      ))}
    </div>
  );
}
