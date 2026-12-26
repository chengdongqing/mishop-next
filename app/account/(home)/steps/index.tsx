import clsx from "clsx";

interface StepsProps {
  value: number;
  options: string[];
}

export default function Steps({ value, options }: StepsProps) {
  return (
    <div className="flex justify-center py-10">
      {options.map((item, index) => (
        <div key={item} className="me-4 flex flex-1 items-center last:me-0 last:flex-[unset]">
          <div
            className={clsx(
              "m-[3px] flex size-6 items-center justify-center rounded-full text-[17px]",
              index + 1 <= value
                ? "bg-[var(--color-primary)] text-white shadow-[0_0_0_3px_rgba(255,92,0,0.25)]"
                : "border border-[#aaa] text-[#aaa] dark:border-[var(--color-text-muted)] dark:text-[var(--color-text-muted)]",
            )}
          >
            {index + 1}
          </div>
          <div
            className={clsx(
              "ms-[5px] pe-4 text-[16px]",
              index + 1 <= value
                ? "text-[var(--color-text-primary)]"
                : "text-[#aaa] dark:text-[var(--color-text-muted)]",
            )}
          >
            {item}
          </div>
          <div
            className={clsx(
              "h-px flex-1 bg-[#f0f0f0] dark:bg-[var(--color-border)]",
              index === options.length - 1 && "hidden",
            )}
          />
        </div>
      ))}
    </div>
  );
}
