import { HTMLProps } from "react";

export default function MiniButton(props: HTMLProps<HTMLDivElement>) {
  return (
    <div
      className="inline-block text-white text-[12px] bg-[#6c757d] shadow-[0_2px_5px_rgb(0_0_0/10%)] py-[1.6px] px-[6px] rounded-[3.2px] leading-[1.6] select-none cursor-pointer transition-all duration-[150ms] ease-in-out hover:bg-[#5a6268]"
      {...props}
    />
  );
}
