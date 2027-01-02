import { AdminRowActions, AdminRowAction } from "@/components/admin/row-actions";
import AdminMoreActions from "@/components/admin/more-actions";
import { useAdminT } from "@/i18n/admin/client";
import { useLocale } from "next-intl";
import { ArtworkRequest, cloneArtwork, deleteArtwork, exportArtwork } from "@pod/services/artwork";
import { IBasicArtwork } from "@pod/types/artwork";
import { downloadBlobFile } from "@pod/utils/file";
import { RpcResponseError } from "@pod/utils/request";
import {
  DocumentDuplicateIcon,
  TrashIcon,
  PencilSquareIcon,
  ArrowDownTrayIcon,
  PhotoIcon,
  EyeIcon,
} from "@heroicons/react/24/outline";
import { App, Tag } from "antd";
import { useRef, useState, useTransition } from "react";
import { Link, useNavigate } from "@pod/routing/navigation";
import { useAdminSession } from "@pod/contexts/admin-session";
import styles from "./styles.module.css";

const artwork_thumbnailClass = "block size-full object-contain";
const thumbnail_placeholderClass = "grid justify-items-center gap-[8px] text-[12px] text-[#626262]";
const statusClass = "m-0!";

export type ArtworkViewMode = "grid" | "list";

interface ArtworkCardProps {
  artwork: IBasicArtwork;
  viewMode: ArtworkViewMode;
  onPreview: (artwork: IBasicArtwork) => void;
  onRefresh: (data?: Partial<ArtworkRequest>) => void;
}

export default function ArtworkCard(props: ArtworkCardProps) {
  const t = useAdminT();
  const { artwork, viewMode } = props;
  const readOnly = useAdminSession()?.readOnly === true;

  const thumbnail = artwork.thumb_image || artwork.preview_image;
  const [failedThumbnail, setFailedThumbnail] = useState<string | null>(null);

  return (
    <article
      data-admin-collection-card
      className={styles.artwork}
      aria-label={artwork.name}
      data-artwork-card-view={viewMode}
    >
      {readOnly ? (
        <button
          type="button"
          className={styles.thumbnail_link}
          data-artwork-thumbnail-surface=""
          aria-label={t("nativeLibrary.previewDesign", { name: artwork.name })}
          onClick={() => props.onPreview(artwork)}
        >
          {thumbnail && failedThumbnail !== thumbnail ? (
            <img
              alt=""
              src={thumbnail}
              loading="lazy"
              decoding="async"
              className={artwork_thumbnailClass}
              onError={() => setFailedThumbnail(thumbnail)}
            />
          ) : (
            <span className={thumbnail_placeholderClass}>
              <PhotoIcon className="size-6 shrink-0" aria-hidden="true" />
              {t("nativeLibrary.noPreview")}
            </span>
          )}
        </button>
      ) : (
        <Link
          to={`/artworks/${artwork.id}`}
          className={styles.thumbnail_link}
          data-artwork-thumbnail-surface=""
          aria-label={t("nativeLibrary.openDesign", { name: artwork.name })}
        >
          {thumbnail && failedThumbnail !== thumbnail ? (
            <img
              alt=""
              src={thumbnail}
              loading="lazy"
              decoding="async"
              className={artwork_thumbnailClass}
              onError={() => setFailedThumbnail(thumbnail)}
            />
          ) : (
            <span className={thumbnail_placeholderClass}>
              <PhotoIcon className="size-6 shrink-0" aria-hidden="true" />
              {t("nativeLibrary.noPreview")}
            </span>
          )}
        </Link>
      )}

      <div className={styles.card_body}>
        {readOnly ? (
          <span className={styles.name} title={artwork.name}>
            {artwork.name}
          </span>
        ) : (
          <Link to={`/artworks/${artwork.id}`} className={styles.name} title={artwork.name}>
            {artwork.name}
          </Link>
        )}

        <div className={styles.meta}>
          <span className="tabular-nums">
            {artwork.width} × {artwork.high}
          </span>
          {artwork.status === "to_be_updated" ? (
            <Tag color="warning" className={statusClass}>
              {t("nativeLibrary.pendingConfirm")}
            </Tag>
          ) : artwork.update ? (
            <Tag color={artwork.publish ? "warning" : undefined} className={statusClass}>
              {t("nativeLibrary.pendingUpdate")}
            </Tag>
          ) : (
            <Tag color={artwork.publish ? "success" : undefined} className={statusClass}>
              {artwork.publish ? t("nativeLibrary.published") : t("nativeLibrary.unpublished")}
            </Tag>
          )}
        </div>
        {viewMode === "list" && <ArtworkTimestamps artwork={artwork} />}
      </div>
      <ActionBar {...props} />
    </article>
  );
}

function ArtworkTimestamps({ artwork }: { artwork: IBasicArtwork }) {
  const t = useAdminT();
  const locale = useLocale();
  const dateFormatter = new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const rows = [
    { label: t("nativeLibrary.updatedAt"), value: artwork.updatetime },
    { label: t("nativeLibrary.createdAt"), value: artwork.createtime },
  ].flatMap(({ label, value }) => {
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return [];
    const date = new Date(value * 1000);
    if (!Number.isFinite(date.getTime())) return [];
    return [{ label, date }];
  });
  if (!rows.length) return null;
  return (
    <div className="mt-[8px] flex flex-wrap gap-x-[14px] gap-y-[4px] text-[12px] leading-[1.5] text-[var(--pod-admin-muted)] [&_time]:tabular-nums">
      {rows.map(({ label, date }) => (
        <span key={label}>
          {label} <time dateTime={date.toISOString()}>{dateFormatter.format(date)}</time>
        </span>
      ))}
    </div>
  );
}

function ActionBar(props: ArtworkCardProps) {
  const t = useAdminT();
  const { artwork } = props;
  const readOnly = useAdminSession()?.readOnly === true;
  const { modal, notification } = App.useApp();
  const [isCloning, startTransition] = useTransition();
  const [isExporting, setIsExporting] = useState(false);
  const exporting = useRef(false);
  const navigate = useNavigate();

  function handleClone() {
    startTransition(async () => {
      try {
        await cloneArtwork(artwork.id);
        props.onRefresh();
      } catch {}
    });
  }

  async function handleExport() {
    if (exporting.current) return;
    exporting.current = true;
    setIsExporting(true);
    try {
      const { name, blob } = await exportArtwork(artwork.id, artwork.name);
      downloadBlobFile(name, blob);
    } catch (error) {
      notification.error({
        title:
          error instanceof Error && error.message
            ? error.message
            : t("nativeLibrary.archiveFailed"),
      });
    } finally {
      exporting.current = false;
      setIsExporting(false);
    }
  }

  function handleDelete() {
    modal.confirm({
      title: t("nativeLibrary.deleteDesignAsk"),
      type: "warning",
      async onOk() {
        try {
          const res = await deleteArtwork(artwork.id);
          if (res.data) {
            props.onRefresh();
            notification.success({
              title: t("nativeLibrary.deletedSuccess"),
            });
          }
        } catch (e) {
          if (!(e instanceof RpcResponseError && e.code === "CONFLICT")) console.error(e);
        }
      },
    });
  }

  return (
    <>
      <div className={styles.action_bar}>
        <AdminRowActions>
          <AdminRowAction
            label={t("nativeLibrary.preview")}
            aria-label={t("nativeLibrary.previewName", { name: artwork.name })}
            icon={<EyeIcon className="size-[18px] shrink-0" aria-hidden="true" />}
            onClick={() => props.onPreview(artwork)}
          />
          {!readOnly && (
            <>
              <AdminRowAction
                label={t("common.edit")}
                aria-label={t("nativeLibrary.editName", { name: artwork.name })}
                icon={<PencilSquareIcon className="size-[18px] shrink-0" aria-hidden="true" />}
                onClick={() => navigate(`/artworks/${artwork.id}`)}
              />
              <AdminRowAction
                label={t("nativeLibrary.copy")}
                aria-label={t("nativeLibrary.copyName", { name: artwork.name })}
                icon={<DocumentDuplicateIcon className="size-[18px] shrink-0" aria-hidden="true" />}
                disabled={isCloning}
                loading={isCloning}
                onClick={handleClone}
              />
              <AdminMoreActions
                label={t("nativeLibrary.moreDesignActions")}
                disabled={isCloning || isExporting}
                loading={isExporting}
                items={[
                  {
                    key: "export",
                    label: t("nativeLibrary.exportDesign"),
                    icon: <ArrowDownTrayIcon className="size-4 shrink-0" aria-hidden="true" />,
                    onClick: handleExport,
                  },
                  {
                    key: "delete",
                    danger: true,
                    label: t("nativeLibrary.deleteDesign"),
                    icon: <TrashIcon className="size-4 shrink-0" aria-hidden="true" />,
                    onClick: handleDelete,
                  },
                ]}
              />
            </>
          )}
        </AdminRowActions>
      </div>
    </>
  );
}
