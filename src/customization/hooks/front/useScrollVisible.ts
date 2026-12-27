import { NullableRef } from "@pod/types/common";
import { debounce } from "lodash";
import { startTransition, useEffect, useState } from "react";

export function useScrollVisible(containerRef?: NullableRef<HTMLElement>) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const container = containerRef?.current || window;

    const onScroll = debounce(() => {
      startTransition(() => {
        const scrollTop =
          container === window ? window.scrollY : (container as HTMLElement).scrollTop;
        setVisible(scrollTop > 500);
      });
    }, 10);

    onScroll();
    container.addEventListener("scroll", onScroll);

    return () => {
      container.removeEventListener("scroll", onScroll);
    };
  }, [containerRef]);

  return visible;
}
