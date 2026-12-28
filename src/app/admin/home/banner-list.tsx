"use client";
import { useMemo, useState } from "react";
import Image from "next/image";
import { PlusIcon } from "@heroicons/react/24/outline";
import type { DraftAd } from "@/modules/admin/floor-draft";
import { Result } from "@/lib/result";
import { useAdminT } from "@/i18n/admin/client";
import { SortableVideos, useVideoHandle } from "../videos/video-order";
import { updateContent } from "./actions";
import ContentEdit, { type Field } from "./content-edit";
import ProductThumbnail from "../products/thumbnail";
import PublicationSwitch from "@/components/admin/publication-switch";
import { AdminRowActions } from "@/components/admin/row-actions";
import { CollectionCards, CollectionRows } from "@/components/admin/collection-loading";
import {
  collectionViewClasses,
  collectionListClasses,
} from "@/components/admin/collection-view-styles";
import type { banners } from "@/lib/schema";
import { BannerType, TargetType } from "@/enums/banner";
import AdminCollectionView from "@/components/admin/collection-view";
import { AdminSubmitSearch } from "@/components/admin/search-icon";
import { Button, Radio, Switch } from "antd";
import SegmentedControl from "@/components/ui/segmented-control";
import AdminMoreActions from "@/components/admin/more-actions";
import AdminModal from "@/components/admin/admin-modal";
import AdminImagePreview from "@/components/admin/admin-image-preview";
import { TrashIcon } from "@heroicons/react/24/outline";

/** Keep the actual image preview separate from drag handles and draft edits. */
export function BannerPreview({
  src,
  large = false,
  tall = false,
}: {
  src: string;
  large?: boolean;
  tall?: boolean;
}) {
  const t = useAdminT();
  const [preview, setPreview] = useState<string | null>(null);
  if (!/^(https?:\/\/|\/[^/])/.test(src))
    return <ProductThumbnail src={src} large={large || tall} />;
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={t("ops.image.preview", { label: t("home.imageUrl"), n: 1, total: 1 })}
        className={
          (large || tall ? "block w-full" : "shrink-0") +
          " cursor-pointer rounded-lg hover:ring-1 hover:ring-primary focus-visible:outline-2 focus-visible:outline-primary"
        }
        onClick={() => setPreview(src)}
      >
        {tall ? (
          <Image
            src={src}
            alt=""
            width={234}
            height={614}
            className="block h-auto w-full"
            unoptimized
          />
        ) : (
          <ProductThumbnail src={src} large={large} />
        )}
      </button>
      {preview && <AdminImagePreview urls={[preview]} index={0} onClose={() => setPreview(null)} />}
    </>
  );
}

type Banner = typeof banners.$inferSelect;
type Floors = { value: string; label: string; parentId?: number }[];
function useBannerFields(destinations: Floors, floorId?: number) {
  const t = useAdminT();
  const labels = {
    home_top: t("home.topBanner"),
    home_hero: t("home.hero"),
    home_hero_sub: t("home.promo"),
    home_banner: t("home.banner"),
  };
  return (
    ad?: Pick<Banner, "type" | "src" | "href" | "target" | "associatedId" | "enabled">,
  ): Field[] => [
    {
      name: "type",
      label: t("home.position"),
      type: "select",
      value: floorId ? BannerType.HOME_BRICK : (ad?.type ?? BannerType.HOME_HERO),
      hidden: Boolean(ad || floorId),
      options: Object.entries(labels).map(([value, label]) => ({ value, label })),
    },
    { name: "src", media: "image", label: t("home.imageUrl"), value: ad?.src, required: true },
    {
      name: "href",
      label: t("home.linkUrl"),
      type: "destination",
      value: ad?.href,
      required: true,
      options: destinations,
    },
    {
      name: "target",
      label: t("home.target"),
      type: "radio",
      value: ad?.target ?? TargetType.BLANK,
      options: [
        { value: TargetType.BLANK, label: t("home.newTab") },
        { value: TargetType.SELF, label: t("home.sameTab") },
      ],
    },
    {
      name: "associatedId",
      label: t("home.linkedFloor"),
      type: "select",
      value: String(floorId ?? ad?.associatedId ?? ""),
      hidden: true,
    },
    ...(ad
      ? []
      : [{ name: "enabled", label: t("ops.visible.store"), type: "check" as const, value: true }]),
  ];
}
export function BannerCreate({
  destinations,
  floorId,
}: {
  destinations: Floors;
  floorId?: number;
}) {
  const t = useAdminT();
  const fields = useBannerFields(destinations, floorId);
  return <ContentEdit label={t("home.addAd")} kind="banner" fields={fields()} />;
}
export default function BannerList({ ads, destinations }: { ads: Banner[]; destinations: Floors }) {
  const t = useAdminT();
  const fields = useBannerFields(destinations);
  const [filter, setFilter] = useState("all");
  const [position, setPosition] = useState<BannerType>(BannerType.HOME_HERO);
  const [query, setQuery] = useState("");
  const matching = useMemo(
    () =>
      ads.filter(
        (ad) =>
          ad.type !== BannerType.HOME_BRICK && ad.href.toLowerCase().includes(query.toLowerCase()),
      ),
    [ads, query],
  );
  const byPosition = matching.filter((ad) => ad.type === position);
  const visible = byPosition.filter(
    (ad) => filter === "all" || ad.enabled === (filter === "enabled"),
  );
  const empty = (
    <p role="status" className="py-16 text-center text-sm text-neutral-500">
      {t("home.noAds")}
    </p>
  );
  return (
    <section data-admin-collection-surface className="min-w-0">
      <AdminCollectionView
        collection="banners"
        refresh
        search={
          <AdminSubmitSearch
            key={query}
            className="w-full min-w-0 max-w-[300px]"
            allowClear
            defaultValue={query}
            placeholder={t("home.linkUrl")}
            maxLength={100}
            onSearch={(q) => {
              setQuery(q);
            }}
          />
        }
        filters={
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 pb-1">
            <div className="max-w-full overflow-x-auto">
              <SegmentedControl
                as={Radio.Group}
                optionType="button"
                buttonStyle="solid"
                className="max-w-none!"
                aria-label={t("home.position")}
                value={position}
                options={[
                  [BannerType.HOME_TOP, t("home.topBanner")],
                  [BannerType.HOME_HERO, t("home.hero")],
                  [BannerType.HOME_HERO_SUB, t("home.promo")],
                  [BannerType.HOME_BANNER, t("home.banner")],
                ].map(([value, label]) => ({
                  value,
                  label: label + " " + matching.filter((ad) => ad.type === value).length,
                }))}
                onChange={(event) => {
                  setPosition(event.target.value);
                }}
              />
            </div>
            <div className="max-w-full overflow-x-auto">
              <SegmentedControl
                as={Radio.Group}
                optionType="button"
                buttonStyle="solid"
                className="max-w-none!"
                aria-label={t("common.status")}
                value={filter}
                options={[
                  { value: "all", label: t("common.all") + " " + byPosition.length },
                  {
                    value: "enabled",
                    label:
                      t("catalog.published") + " " + byPosition.filter((ad) => ad.enabled).length,
                  },
                  {
                    value: "disabled",
                    label:
                      t("ops.video.unpublished") +
                      " " +
                      byPosition.filter((ad) => !ad.enabled).length,
                  },
                ]}
                onChange={(event) => {
                  setFilter(event.target.value);
                }}
              />
            </div>
          </div>
        }
        list={
          <SortableVideos videos={ads} visible={visible} resource="banner">
            {(rows, disabled) => (
              <div className="overflow-x-auto">
                <table className={collectionListClasses.table + " min-w-[600px]"}>
                  <thead className={collectionListClasses.heading}>
                    <tr>
                      <th className="p-4 text-start">{t("home.assetLink")}</th>
                      <th>{t("home.position")}</th>
                      <th scope="col" className="w-32">
                        {t("common.status")}
                      </th>
                      <th scope="col" className="w-32">
                        {t("common.actions")}
                      </th>
                    </tr>
                  </thead>
                  <CollectionRows columns={4} count={rows.length}>
                    {rows.map((ad) => (
                      <BannerRow key={ad.id} ad={ad} disabled={disabled} fields={fields} />
                    ))}
                    {!rows.length && (
                      <tr>
                        <td colSpan={4}>{empty}</td>
                      </tr>
                    )}
                  </CollectionRows>
                </table>
              </div>
            )}
          </SortableVideos>
        }
        grid={
          <SortableVideos videos={ads} visible={visible} resource="banner" grid>
            {(rows, disabled) => (
              <CollectionCards count={rows.length}>
                {rows.length ? (
                  <div className={collectionViewClasses.grid}>
                    {rows.map((ad) => (
                      <BannerCard key={ad.id} ad={ad} disabled={disabled} fields={fields} />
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
  );
}
export function FloorAds({
  ads,
  floorId,
  destinations,
  disabled,
  createId,
  onChange,
}: {
  ads: DraftAd[];
  floorId: number;
  destinations: Floors;
  disabled: boolean;
  createId: () => number;
  onChange: (ads: DraftAd[]) => void;
}) {
  const t = useAdminT();
  const fields = useBannerFields(destinations, floorId);
  const fromInput = (input: unknown) => {
    const row = input as Pick<DraftAd, "src" | "href" | "target"> & { enabled?: boolean };
    return {
      src: row.src.trim(),
      href: row.href.trim(),
      target: row.target,
      enabled: row.enabled ?? true,
    };
  };
  return (
    <section className="min-w-0 space-y-3">
      <div className="flex min-h-10 items-center justify-between gap-1">
        <h3 className="min-w-0 whitespace-nowrap text-sm font-semibold">
          {t("home.floorAd")}{" "}
          <span className="text-xs font-normal text-neutral-500">{ads.length}/2</span>
        </h3>
        {ads.length < 2 && (
          <ContentEdit
            kind="banner"
            confirmText={t("common.confirm")}
            fields={fields()}
            label={t("home.addAd")}
            trigger={(open) => (
              <Button
                size="small"
                aria-label={t("home.addAd")}
                title={t("home.addAd")}
                disabled={disabled}
                icon={<PlusIcon className="size-4" />}
                onClick={open}
              />
            )}
            save={async (input) => {
              if (ads.length >= 2) return Result.fail(t("home.floorAdLimit"));
              onChange([...ads, { id: createId(), ...fromInput(input) }]);
              return Result.ok<void>();
            }}
          />
        )}
      </div>
      <SortableVideos
        videos={ads}
        visible={ads}
        resource="banner"
        onSave={async (_, ids) => {
          onChange(ids.map((id) => ads.find((ad) => ad.id === id)!));
          return { ok: true };
        }}
      >
        {(rows, sortDisabled) =>
          rows.length ? (
            <div className="flex flex-col gap-3">
              {rows.map((ad) => (
                <DraftBannerCard
                  key={ad.id}
                  ad={ad}
                  disabled={disabled}
                  sortDisabled={sortDisabled || disabled}
                  fields={fields({ ...ad, type: BannerType.HOME_BRICK, associatedId: floorId })}
                  onChange={(value) =>
                    onChange(ads.map((old) => (old.id === ad.id ? { ...old, ...value } : old)))
                  }
                  onRemove={() => onChange(ads.filter((old) => old.id !== ad.id))}
                />
              ))}
            </div>
          ) : (
            <p
              role="status"
              className="rounded-xl border border-dashed border-neutral-500/20 py-10 text-center text-sm text-neutral-500"
            >
              {t("home.noAds")}
            </p>
          )
        }
      </SortableVideos>
    </section>
  );
}
function DraftBannerCard({
  ad,
  disabled,
  sortDisabled,
  fields,
  onChange,
  onRemove,
}: {
  ad: DraftAd;
  disabled: boolean;
  sortDisabled: boolean;
  fields: Field[];
  onChange: (value: Partial<DraftAd>) => void;
  onRemove: () => void;
}) {
  const t = useAdminT();
  const h = useVideoHandle({ id: ad.id }, sortDisabled, t("home.adDrag"));
  const [remove, setRemove] = useState(false);
  return (
    <article
      ref={h.ref}
      style={h.style}
      data-admin-collection-card
      className={collectionViewClasses.card + " group relative overflow-hidden"}
    >
      <div className="relative min-w-0 overflow-hidden rounded-t-xl">
        <div className="absolute inset-x-1 top-1 z-10 flex items-center justify-between rounded-lg bg-[var(--admin-surface,#fff)] p-1 shadow-sm [&>button:first-child]:size-6! [@media(hover:hover)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
          {h.handle}
          <Switch
            checked={ad.enabled}
            disabled={disabled}
            aria-label={t(ad.enabled ? "home.unpublishAd" : "home.publishAd")}
            onChange={(enabled) => onChange({ enabled })}
          />
        </div>
        <BannerPreview src={ad.src} tall />
      </div>
      <div className="absolute inset-x-1 bottom-1 z-10 flex items-center justify-end rounded-lg bg-[var(--admin-surface,#fff)] p-1 shadow-sm [&_.admin-row-action]:size-7! [@media(hover:hover)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
        <AdminRowActions>
          <ContentEdit
            kind="banner"
            confirmText={t("common.confirm")}
            id={ad.id}
            fields={fields}
            save={async (input) => {
              const value = input as Pick<DraftAd, "src" | "href" | "target">;
              onChange({ src: value.src.trim(), href: value.href.trim(), target: value.target });
              return Result.ok<void>();
            }}
          />
          <AdminMoreActions
            disabled={disabled}
            items={[
              {
                key: "delete",
                label: t("common.delete"),
                danger: true,
                icon: <TrashIcon className="size-4" />,
                onClick: () => setRemove(true),
              },
            ]}
          />
        </AdminRowActions>
      </div>
      {remove && (
        <AdminModal
          open
          title={t("common.delete")}
          okText={t("common.delete")}
          okButtonProps={{ danger: true }}
          onCancel={() => setRemove(false)}
          onOk={() => {
            onRemove();
            setRemove(false);
          }}
        >
          <p>{ad.href}</p>
        </AdminModal>
      )}
    </article>
  );
}
function BannerCard({
  ad,
  disabled,
  fields,
  floorName,
}: {
  ad: Banner;
  disabled: boolean;
  fields: (a?: Banner) => Field[];
  floorName?: string;
}) {
  const t = useAdminT();
  const h = useVideoHandle({ id: ad.id }, disabled, t("home.adDrag"));
  return (
    <article
      ref={h.ref}
      style={h.style}
      data-admin-collection-card
      className={collectionViewClasses.card}
    >
      <div className={collectionViewClasses.cardBody}>
        <div className="mb-3 flex items-center justify-between">
          {h.handle}
          <PublicationSwitch
            name={t("home.ads") + " #" + ad.id}
            enabled={ad.enabled}
            action={t(ad.enabled ? "home.unpublishAd" : "home.publishAd")}
            unconfirmed={t("ops.save.unconfirmed")}
            submit={async () => {
              const r = await updateContent({
                kind: "banner",
                action: "toggle",
                id: ad.id,
                expected: ad,
              });
              return r.ok ? undefined : t("ops.save.unconfirmed");
            }}
          />
        </div>
        <BannerPreview src={ad.src} large />
        <p className="mt-2 truncate text-xs text-neutral-500">{ad.href}</p>
        {floorName && <p className="mt-1 text-xs font-medium">{floorName}</p>}
      </div>
      <div className={collectionViewClasses.cardActions + " flex items-center justify-end"}>
        <AdminRowActions>
          <BannerActions ad={ad} fields={fields(ad)} />
        </AdminRowActions>
      </div>
    </article>
  );
}
function BannerRow({
  ad,
  disabled,
  fields,
  floorName,
}: {
  ad: Banner;
  disabled: boolean;
  fields: (a?: Banner) => Field[];
  floorName?: string;
}) {
  const t = useAdminT();
  const h = useVideoHandle({ id: ad.id }, disabled, t("home.adDrag"));
  return (
    <tr ref={h.ref} style={h.style}>
      <th className="p-4 text-start font-normal">
        <div className="flex items-center gap-2">
          {h.handle}
          <BannerPreview src={ad.src} />
          <span className="truncate">{ad.href}</span>
        </div>
      </th>
      <td>
        {floorName ??
          {
            home_top: t("home.topBanner"),
            home_hero: t("home.hero"),
            home_hero_sub: t("home.promo"),
            home_banner: t("home.banner"),
            home_brick: t("home.floorAd"),
          }[ad.type]}
      </td>
      <td>
        <PublicationSwitch
          name={t("home.ads") + " #" + ad.id}
          enabled={ad.enabled}
          action={t(ad.enabled ? "home.unpublishAd" : "home.publishAd")}
          unconfirmed={t("ops.save.unconfirmed")}
          submit={async () => {
            const r = await updateContent({
              kind: "banner",
              action: "toggle",
              id: ad.id,
              expected: ad,
            });
            return r.ok ? undefined : t("ops.save.unconfirmed");
          }}
        />
      </td>
      <td>
        <AdminRowActions>
          <BannerActions ad={ad} fields={fields(ad)} />
        </AdminRowActions>
      </td>
    </tr>
  );
}
function BannerActions({ ad, fields }: { ad: Banner; fields: Field[] }) {
  const t = useAdminT();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  return (
    <>
      <ContentEdit kind="banner" id={ad.id} fields={fields} />
      <AdminMoreActions
        items={[
          {
            key: "delete",
            label: t("common.delete"),
            danger: true,
            icon: <TrashIcon className="size-4" />,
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
          title={t("common.delete")}
          width={420}
          okText={t("common.delete")}
          okButtonProps={{ danger: true }}
          maskClosable={false}
          onCancel={() => setOpen(false)}
          onOk={async () => {
            try {
              const r = await updateContent({
                kind: "banner",
                action: "delete",
                id: ad.id,
                expected: ad,
              });
              if (r.ok) setOpen(false);
              else setError(t("ops.save.unconfirmed"));
            } catch {
              setError(t("ops.save.unconfirmed"));
            }
          }}
        >
          <p>
            {t("home.ads")} #{ad.id} · {ad.href}
          </p>
          {error && <p role="alert">{error}</p>}
        </AdminModal>
      )}
    </>
  );
}
