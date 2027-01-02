"use client";

import { ArtworkReference } from "@pod/components/ArtworkCanvas/ArtworkReference";
import dynamic from "next/dynamic";
import type { RichNativeClientData } from "@/modules/customization/native-preview-rich";
import type { LiveGallerySlide } from "./product-gallery";

const NativeMockup = dynamic(() => import("@pod/features/native-product-preview/NativeMockup"), {
  ssr: false,
});

/** Every composition references the one canonical ArtworkMockup SVG created by
 * the right-hand form. Thumbnails never spin up another artwork form/session. */
export function nativeGallerySlides(data: RichNativeClientData, skuId: number): LiveGallerySlide[] {
  const mockups = (data.mockups ?? []).filter(
    (mockup) => !mockup.skuIds.length || mockup.skuIds.includes(skuId),
  );
  if (mockups.length)
    return mockups.map((mockup) => ({
      id: "mockup:" + mockup.id,
      sourceUrl: data.mockupCatalogSources?.[mockup.id],
      label: mockup.name,
      slide: (
        <div className="grid w-full place-items-center">
          <NativeMockup composition={mockup} skuId={skuId} showCaption={false} />
        </div>
      ),
      thumbnail: <NativeMockup composition={mockup} skuId={skuId} showCaption={false} thumbnail />,
      magnified: {
        width: mockup.width,
        height: mockup.height,
        content: <NativeMockup composition={mockup} skuId={skuId} showCaption={false} thumbnail />,
      },
    }));
  return (data.campaign.products[0]?.printAreas ?? []).flatMap((area) => {
    const artwork = area.artwork;
    if (!artwork || !artwork.width || !artwork.height) return [];
    const preview = (thumbnail = false) => (
      <ArtworkReference id={`artwork_${artwork.id}`} label={thumbnail ? undefined : artwork.name}>
        <svg
          aria-hidden={thumbnail || undefined}
          role={thumbnail ? undefined : "img"}
          aria-label={thumbnail ? undefined : artwork.name}
          viewBox={`0 0 ${artwork.width} ${artwork.height}`}
          className="size-full"
          preserveAspectRatio="xMidYMid meet"
        >
          <use href={`#artwork_${artwork.id}`} width={artwork.width} height={artwork.height} />
        </svg>
      </ArtworkReference>
    );
    return [
      {
        id: "artwork-" + artwork.id,
        label: artwork.name,
        slide: preview(),
        thumbnail: preview(true),
        magnified: { width: artwork.width, height: artwork.height, content: preview(true) },
      },
    ];
  });
}
