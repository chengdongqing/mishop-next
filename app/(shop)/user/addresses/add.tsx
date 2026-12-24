"use client";

import { PlusCircleIcon } from "@heroicons/react/16/solid";
import openAddressFormPopup from "./form";

export default function AddBox() {
  return (
    <li>
      <button
        type="button"
        className="border-primary flex h-[178px] w-full cursor-pointer flex-col items-center justify-center border text-[var(--color-text-secondary)] duration-200 hover:border-[var(--control-border)] focus-visible:-outline-offset-4"
        onClick={() => openAddressFormPopup()}
      >
        <PlusCircleIcon
          aria-hidden="true"
          className="mb-2 w-[35px] text-[var(--color-text-muted)]"
        />
        添加新地址
      </button>
    </li>
  );
}
