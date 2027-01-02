import { ListDetailFlow } from "return-kit";
import type { ReactNode } from "react";

export default function Layout({ children, detail }: { children: ReactNode; detail: ReactNode }) {
  return (
    <ListDetailFlow detail={detail} staticActions={["new", "import"]}>
      {children}
    </ListDetailFlow>
  );
}
