import type { ReactNode } from "react";
import { ListDetailFlow } from "return-kit";
import { ArtworkListRetention } from "@pod/routing/artwork-list-retention";

export default function Layout({ children, detail }: { children: ReactNode; detail: ReactNode }) {
  return (
    <ArtworkListRetention>
      <ListDetailFlow detail={detail} staticActions={["create"]}>
        {children}
      </ListDetailFlow>
    </ArtworkListRetention>
  );
}
