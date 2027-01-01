"use client";
import { useRenderer } from "@pod/rendering/engines";
import type { ArtworkReferenceProps } from "@pod/rendering/engine-contract";
export function ArtworkReference(props: ArtworkReferenceProps) {
  const { Reference } = useRenderer();
  return <Reference {...props} />;
}
