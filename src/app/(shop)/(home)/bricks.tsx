import { getLocale } from "next-intl/server";
import type { LayoutBrick } from "@/types/layout";
import { findBricks } from "@/modules/storefront/content";
import Brick from "./brick";

export default async function Bricks({ prepared }: { prepared?: LayoutBrick[] } = {}) {
  const bricks = prepared ?? (await findBricks(await getLocale()));

  return bricks.map((brick) => (
    <Brick key={brick.id} name={brick.name} promotions={brick.promotions} tabs={brick.children} />
  ));
}

export function BrickSkeleton() {
  return (
    <div className="w-primary grid h-[686px] grid-cols-5 gap-4">
      <div className="col-span-5 h-20 animate-pulse rounded bg-[var(--color-border)] motion-reduce:animate-none" />
      <div className="row-span-3 h-[576px] animate-pulse rounded bg-[var(--color-border)] motion-reduce:animate-none" />
      {[...Array(8)].map((_, index) => (
        <div
          key={index}
          className="h-[280px] animate-pulse rounded bg-[var(--color-border)] motion-reduce:animate-none"
        />
      ))}
    </div>
  );
}
