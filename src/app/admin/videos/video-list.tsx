"use client";

import { useRef, useState } from "react";
import { PlayIcon } from "@heroicons/react/24/solid";
import VideoPlayer from "@/components/ui/video-player";
import PublicationSwitch from "@/components/admin/publication-switch";
import { TrashIcon } from "@heroicons/react/24/outline";
import { useAdminT } from "@/i18n/admin/client";
import AdminPageHeader from "@/components/admin/page-header";
import AdminCollectionView from "@/components/admin/collection-view";
import { CollectionSearch } from "@/components/admin/collection-search";
import { CollectionRows, CollectionCards } from "@/components/admin/collection-loading";
import {
  collectionListClasses,
  collectionViewClasses,
} from "@/components/admin/collection-view-styles";
import { RouteSegmentedControl } from "@/components/ui/segmented-control";
import { AdminRowActions } from "@/components/admin/row-actions";
import AdminMoreActions from "@/components/admin/more-actions";
import AdminModal from "@/components/admin/admin-modal";
import ProductThumbnail from "../products/thumbnail";
import ContentEdit, { type Field } from "../home/content-edit";
import { updateContent } from "../home/actions";
import { SortableVideos, useVideoHandle } from "./video-order";
import { videoError, videoFilters, videoListHref, type VideoView } from "./query";
import type { videos as videoTable } from "@/lib/schema";

type Video = Omit<typeof videoTable.$inferSelect, "createdAt" | "updatedAt" | "translations"> &
  Pick<Partial<typeof videoTable.$inferSelect>, "translations">;
type T = ReturnType<typeof useAdminT>;

function fields(t: T, video?: Video): Field[] {
  return [
    {
      name: "title",
      label: t("ops.video.title"),
      value: video?.title,
      translations: video?.translations,
      required: true,
    },
    {
      name: "coverUrl",
      media: "image",
      label: t("ops.video.cover"),
      value: video?.coverUrl,
      required: true,
    },
    {
      name: "videoUrl",
      media: "video",
      label: t("ops.video.url"),
      value: video?.videoUrl,
      required: true,
    },
    {
      name: "description",
      label: t("ops.video.description"),
      type: "textarea",
      value: video?.description ?? "",
      translations: video?.translations,
    },
    ...(video
      ? []
      : [{ name: "enabled", label: t("ops.video.publish"), type: "check" as const, value: true }]),
  ];
}

export function VideoStatus({ video }: { video: Video }) {
  const t = useAdminT();
  return (
    <PublicationSwitch
      name={video.title}
      enabled={video.enabled}
      action={t(video.enabled ? "ops.video.unpublish" : "ops.video.publish")}
      unconfirmed={t("ops.save.unconfirmed")}
      submit={async () => {
        const result = await updateContent({
          kind: "video",
          action: "toggle",
          id: video.id,
          expected: video,
        });
        return result.ok ? undefined : videoError(t, result.error);
      }}
    />
  );
}

function Actions({ video }: { video: Video }) {
  const t = useAdminT();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  return (
    <AdminRowActions>
      <ContentEdit kind="video" id={video.id} fields={fields(t, video)} />
      <AdminMoreActions
        items={[
          {
            key: "delete",
            danger: true,
            label: t("ops.video.delete"),
            icon: <TrashIcon className="size-4" aria-hidden />,
            onClick: () => {
              setError("");
              setOpen(true);
            },
          },
        ]}
      />
      {open && (
        <AdminModal
          open
          title={t("ops.video.delete")}
          width={420}
          okText={t("common.delete")}
          okButtonProps={{ danger: true }}
          maskClosable={false}
          onCancel={() => setOpen(false)}
          onOk={async () => {
            setError("");
            const result = await updateContent({
              kind: "video",
              action: "delete",
              id: video.id,
              expected: video,
            });
            if (!result.ok) {
              setError(videoError(t, result.error));
              return;
            }
            setOpen(false);
          }}
        >
          <p className="wrap-anywhere">{t("ops.video.confirmDelete", { name: video.title })}</p>
          {error && (
            <p role="alert" className="mt-2 text-red-600">
              {error}
            </p>
          )}
        </AdminModal>
      )}
    </AdminRowActions>
  );
}

/** Shared playback for table thumbnails and grid cards; editing remains separate. */
export function VideoPreview({ video, large = false }: { video: Video; large?: boolean }) {
  const t = useAdminT(),
    label = t("ops.video.play", { title: video.title });
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false),
    [mounted, setMounted] = useState(false);
  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        title={label}
        className={`group relative block shrink-0 cursor-pointer rounded-lg disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 ${large ? "w-full" : "size-14"}`}
        onClick={() => {
          setMounted(true);
          setOpen(true);
        }}
      >
        <ProductThumbnail src={video.coverUrl} large={large} />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 grid place-items-center rounded-lg bg-black/15"
        >
          <span
            className={`grid place-items-center rounded-full border border-white/70 bg-black/55 text-white shadow-sm transition-colors group-hover:bg-[var(--action-bg)] group-focus-visible:bg-[var(--action-bg)] motion-reduce:transition-none ${large ? "size-12" : "size-8"}`}
          >
            <PlayIcon
              className={`translate-x-[1px] rtl:-translate-x-[1px] ${large ? "size-6" : "size-4"}`}
            />
          </span>
        </span>
      </button>
      {mounted && (
        <AdminModal
          open={open}
          title={video.title}
          width={880}
          footer={null}
          onCancel={() => setOpen(false)}
          afterClose={() => {
            setMounted(false);
            trigger.current?.focus();
          }}
        >
          {open && (
            <VideoPlayer
              src={video.videoUrl}
              label={label}
              unavailable={t("ops.video.unavailable")}
              loading={t("common.loading")}
            />
          )}
        </AdminModal>
      )}
    </>
  );
}
function Details({ video, large = false }: { video: Video; large?: boolean }) {
  const t = useAdminT();
  return (
    <div className={large ? "space-y-3" : "flex items-center gap-3"}>
      <VideoPreview video={video} large={large} />
      <div className="min-w-0 wrap-anywhere text-start">
        <p className="text-sm font-semibold">{video.title}</p>
        <p className="mt-1 line-clamp-2 text-xs text-neutral-500">
          {video.description || t("ops.description.empty")}
        </p>
      </div>
    </div>
  );
}

export default function VideoList({ videos, view }: { videos: Video[]; view: VideoView }) {
  const t = useAdminT();
  const keyword = view.keyword.toLowerCase();
  const all = videos.filter(
    (v) =>
      !keyword ||
      v.title.toLowerCase().includes(keyword) ||
      v.description?.toLowerCase().includes(keyword),
  );
  const groups = {
    all,
    enabled: all.filter((v) => v.enabled),
    disabled: all.filter((v) => !v.enabled),
  };
  const labels = {
    all: t("common.all"),
    enabled: t("catalog.published"),
    disabled: t("ops.video.unpublished"),
  };
  const visible = groups[view.filter];
  const empty = (
    <p role="status" className="py-16 text-center text-sm text-neutral-500">
      {t("ops.video.empty")}
    </p>
  );
  return (
    <section className="min-w-0">
      <AdminPageHeader
        variant="workspace"
        title={t("nav.videos")}
        description={t("ops.video.rule")}
        actions={<ContentEdit label={t("ops.video.add")} kind="video" fields={fields(t)} />}
      />
      <section data-admin-collection-surface className="min-w-0">
        <AdminCollectionView
          collection="videos"
          refresh
          search={
            <CollectionSearch
              query={view.keyword}
              maxLength={100}
              placeholder={t("ops.video.search")}
              href={(keyword) => videoListHref({ ...view, keyword })}
            />
          }
          filters={
            <div className="mt-3 overflow-x-auto pb-1">
              <RouteSegmentedControl
                label={t("common.status")}
                className="max-w-none!"
                value={view.filter}
                options={videoFilters.map((filter) => ({
                  value: filter,
                  label: labels[filter] + " " + groups[filter].length,
                  href: videoListHref({ ...view, filter }),
                }))}
              />
            </div>
          }
          list={
            <SortableVideos videos={videos} visible={visible}>
              {(rows, disabled) => (
                <div className="overflow-x-auto">
                  <table className={collectionListClasses.table + " min-w-[600px]"}>
                    <caption className="sr-only">{t("ops.video.resources")}</caption>
                    <thead className={collectionListClasses.heading}>
                      <tr>
                        <th scope="col" className="p-4 text-start">
                          {t("ops.video.details")}
                        </th>
                        <th scope="col" className="w-32">
                          {t("common.status")}
                        </th>
                        <th scope="col" className="w-32">
                          {t("common.actions")}
                        </th>
                      </tr>
                    </thead>
                    <CollectionRows columns={3} count={rows.length}>
                      {rows.map((video) => (
                        <VideoItem key={video.id} video={video} disabled={disabled} />
                      ))}
                      {!rows.length && (
                        <tr>
                          <td colSpan={3}>{empty}</td>
                        </tr>
                      )}
                    </CollectionRows>
                  </table>
                </div>
              )}
            </SortableVideos>
          }
          grid={
            <SortableVideos videos={videos} visible={visible} grid>
              {(rows, disabled) => (
                <CollectionCards count={rows.length}>
                  {rows.length ? (
                    <div className={collectionViewClasses.grid}>
                      {rows.map((video) => (
                        <VideoItem grid key={video.id} video={video} disabled={disabled} />
                      ))}
                    </div>
                  ) : (
                    empty
                  )}
                </CollectionCards>
              )}
            </SortableVideos>
          }
        />
      </section>
    </section>
  );
}

function VideoItem({ video, disabled, grid }: { video: Video; disabled: boolean; grid?: boolean }) {
  const { ref, style, handle } = useVideoHandle(video, disabled);
  return grid ? (
    <article
      ref={ref}
      style={style}
      data-admin-collection-card
      className={collectionViewClasses.card}
    >
      <div className={collectionViewClasses.cardBody}>
        <div className="mb-3 flex items-center justify-between gap-2">
          {handle}
          <VideoStatus video={video} />
        </div>
        <Details video={video} large />
      </div>
      <div
        data-admin-collection-card-actions
        className={collectionViewClasses.cardActions + " flex items-center justify-end"}
      >
        <Actions video={video} />
      </div>
    </article>
  ) : (
    <tr ref={ref} style={style}>
      <th scope="row" className="p-4 font-normal">
        <div className="flex items-center gap-2">
          {handle}
          <Details video={video} />
        </div>
      </th>
      <td>
        <VideoStatus video={video} />
      </td>
      <td>
        <Actions video={video} />
      </td>
    </tr>
  );
}
