import { ListDetailFlow } from "@/components/ui/list-detail-flow";
import type { ReactNode } from "react";

export default function Layout({ children, detail }: { children: ReactNode; detail: ReactNode }) {
  return (
    <ListDetailFlow detail={detail} staticActions={["new", "import"]}>
      {children}
    </ListDetailFlow>
  );
}
