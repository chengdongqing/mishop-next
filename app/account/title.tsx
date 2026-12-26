import clsx from "clsx";
import { PropsWithChildren } from "react";

export default function Title({ children }: PropsWithChildren) {
  return (
    <h4 className={"p-5"}>
      <span
        className={clsx(
          "relative text-lg before:absolute before:top-0.5 before:bottom-0.5 before:-start-2.5",
          "before:border-s-4 before:border-[var(--color-text-primary)]",
        )}
      >
        {children}
      </span>
    </h4>
  );
}
