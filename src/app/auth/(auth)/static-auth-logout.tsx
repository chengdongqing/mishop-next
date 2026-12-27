"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { signOut } from "@/services/auth";
import { currentAuthHeaderState } from "./auth-page-state";
export default function StaticAuthLogout() {
  const [signedIn, setSignedIn] = useState(false);
  const t = useTranslations("LayoutHeader");
  useEffect(() => {
    let disposed = false,
      sequence = 0;
    const refresh = () => {
      const current = ++sequence;
      void currentAuthHeaderState()
        .then((value) => {
          if (!disposed && sequence === current) setSignedIn(value);
        })
        .catch(() => {
          if (!disposed && sequence === current) setSignedIn(false);
        });
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      disposed = true;
      window.removeEventListener("focus", refresh);
    };
  }, []);
  if (!signedIn) return null;
  return (
    <button
      className="text-primary ms-2.5 cursor-pointer font-extralight"
      onClick={() => void signOut(true)}
    >
      {t("logout")}
    </button>
  );
}
