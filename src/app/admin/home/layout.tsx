import type { ReactNode } from "react";
import { HomeContentLanguageScope } from "./content-language";

export default function HomeLayout({ children }: { children: ReactNode }) {
  return <HomeContentLanguageScope>{children}</HomeContentLanguageScope>;
}
