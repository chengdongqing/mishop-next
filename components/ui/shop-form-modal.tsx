"use client";

import type { ReactNode } from "react";
import shopDialog from "./shop-dialog";

interface Options {
  title: string;
  closeLabel: string;
  content: (close: () => void, setBusy: (busy: boolean) => void) => ReactNode;
}

/** Complex independent forms use the same Ant Design modal as confirmations. */
export function openShopFormModal(options: Options) {
  return shopDialog.open({ ...options, footer: null, width: 680 });
}
