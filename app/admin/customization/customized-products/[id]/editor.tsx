"use client";
import PresentationEditor from "./presentation-editor";
import CompositionPreview from "./composition-preview";
import MockupEditor from "./mockup-editor";
import type { NativeMockupComposition } from "@/modules/customization/native-mockup";
import { useAdminT } from "@/i18n/admin/client";
import { Alert, Button, Card, Select, Space, Typography, Popconfirm, Tag, Modal } from "antd";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  findDesignOptions,
  saveProductCustomization,
  publishProductCustomization,
} from "../actions";
import {
  maxProductDesigns,
  type ProductCustomizationDraft,
  type DesignOption,
} from "@/modules/customization/product-binding-model";
export default function ProductBindingEditor({
  model,
  initialOptions,
}: {
  model: ProductCustomizationDraft;
  initialOptions: DesignOption[];
}) {
  const t = useAdminT();
  const [revision, setRevision] = useState(model.revision);
  const [previewState, setPreviewState] = useState(model.previewState);
  const [selected, setSelected] = useState(model.designs.map((d) => d.id));
  const [options, setOptions] = useState(() =>
    Array.from(new Map([...model.designs, ...initialOptions].map((d) => [d.id, d])).values()),
  );
  const [saved, setSaved] = useState(model.designs.map((d) => d.id));
  const [presentation, setPresentation] = useState(model.presentation);
  const [savedPresentation, setSavedPresentation] = useState(model.presentation);
  const [mockupDraft, setMockupDraft] = useState<NativeMockupComposition[] | null>(null);
  const [status, setStatus] = useState("");
  const [pending, start] = useTransition();
  const [searching, setSearching] = useState(false);
  const searchVersion = useRef(0);
  const selectedRef = useRef(model.designs.map((d) => d.id));
  useEffect(
    () => () => {
      searchVersion.current++;
    },
    [],
  );
  const artworkDirty = JSON.stringify(selected) !== JSON.stringify(saved);
  const dirty = artworkDirty || JSON.stringify(presentation) !== JSON.stringify(savedPresentation);
  function search(value: string) {
    const version = ++searchVersion.current;
    setSearching(true);
    void findDesignOptions(value)
      .then((result) => {
        if (searchVersion.current !== version) return;
        setOptions((prev) =>
          Array.from(
            new Map(
              [...prev.filter((d) => selectedRef.current.includes(d.id)), ...result].map((d) => [
                d.id,
                d,
              ]),
            ).values(),
          ),
        );
      })
      .catch(() => {
        if (searchVersion.current === version) setStatus("搜索设计失败，请重试");
      })
      .finally(() => {
        if (searchVersion.current === version) setSearching(false);
      });
  }
  function move(index: number, direction: number) {
    setSelected((previous) => {
      const result = [...previous];
      const target = index + direction;
      if (target < 0 || target >= result.length) return previous;
      [result[index], result[target]] = [result[target], result[index]];
      return result;
    });
  }
  function save() {
    setStatus("");
    start(async () => {
      const result = await saveProductCustomization({
        productId: model.product.id,
        revision,
        artworkIds: selected,
        ...(model.presentationAvailable ? { presentation } : {}),
      });
      if (result.ok) {
        setRevision(result.revision);
        setSaved(selected);
        setSavedPresentation(presentation);
        setStatus("草稿已保存");
        if (previewState === "published") setPreviewState("stale");
      } else setStatus(result.message);
    });
  }
  function publication(publish: boolean) {
    setStatus("");
    start(async () => {
      const result = await publishProductCustomization(model.product.id, revision, publish);
      if (result.ok) {
        setRevision(result.revision);
        setPreviewState(publish ? "published" : "draft");
        setStatus(publish ? "顾客定制预览已发布" : "顾客定制预览已撤下");
      } else setStatus(result.message);
    });
  }
  return (
    <section className="space-y-5">
      <Card>
        <Link href="/admin/customization/customized-products">{t("binding.back")}</Link>
        <Typography.Title level={3}>{model.product.name}</Typography.Title>
        <Typography.Paragraph type="secondary">
          {t("binding.product")} #{model.product.id} ·{" "}
          <Link href={"/admin/products/" + model.product.id}>{t("binding.skuLink")}</Link>
        </Typography.Paragraph>
      </Card>
      <Card title={t("binding.designs")}>
        <Space direction="vertical" size="middle" style={{ width: "100%" }}>
          <Alert
            type="info"
            showIcon
            message={
              previewState === "published"
                ? t("binding.published")
                : previewState === "stale"
                  ? t("binding.republish")
                  : t("binding.draft")
            }
            description={t("binding.publishInfo")}
          />
          <label htmlFor="customization-artworks">
            {t("binding.choose", { n: maxProductDesigns })}
          </label>
          <Select
            id="customization-artworks"
            mode="multiple"
            showSearch
            filterOption={false}
            onSearch={search}
            loading={searching}
            options={options.map((d) => ({ value: d.id, label: d.name + " #" + d.id }))}
            value={selected}
            onChange={(value) => {
              if (value.length <= maxProductDesigns) {
                selectedRef.current = value;
                setSelected(value);
                setPresentation((previous) => {
                  const mockups = previous.mockups
                    .map((c) => ({
                      ...c,
                      layers: c.layers.filter(
                        (l) => l.type === "image" || value.includes(l.artworkId),
                      ),
                    }))
                    .filter((c) => c.layers.some((l) => l.type !== "image"));
                  return {
                    ...previous,
                    mockups,
                    display: mockups.length
                      ? previous.display
                      : { ...previous.display, previewButton: false, mobilePreview: false },
                    regions: previous.regions.filter((r) => value.includes(r.artworkId)),
                    skuRules: previous.skuRules.flatMap((r) => {
                      const designs = r.designs.filter((d) => value.includes(d.artworkId));
                      return designs.length ? [{ ...r, designs }] : [];
                    }),
                  };
                });
              }
            }}
            disabled={!model.editable || pending}
            style={{ width: "100%" }}
            placeholder={t("binding.searchDesign")}
          />
          {selected.map((id, index) => (
            <Space key={id} wrap>
              <Typography.Text>
                {index + 1}.{" "}
                {options.find((d) => d.id === id)?.name ?? t("binding.designPrefix") + id}
              </Typography.Text>
              <Link href={"/admin/customization/artworks/" + id}>{t("binding.edit")}</Link>
              <Button
                size="small"
                disabled={!model.editable || pending || index === 0}
                onClick={() => move(index, -1)}
                aria-label={t("binding.moveUpLabel", { id })}
              >
                {t("binding.moveUp")}
              </Button>
              <Button
                size="small"
                disabled={!model.editable || pending || index === selected.length - 1}
                onClick={() => move(index, 1)}
                aria-label={t("binding.moveDownLabel", { id })}
              >
                {t("binding.moveDown")}
              </Button>
            </Space>
          ))}
        </Space>
      </Card>
      <CompositionPreview
        model={model}
        ids={selected}
        presentation={presentation}
        canEditMockup={
          model.editable &&
          model.presentationAvailable &&
          !pending &&
          !artworkDirty &&
          !!selected.length
        }
        onEditMockup={() => setMockupDraft(structuredClone(presentation.mockups))}
      />
      <Modal
        title={t("binding.mockupEditor")}
        open={mockupDraft !== null}
        width={1100}
        destroyOnHidden
        okText={t("binding.confirmMockup")}
        onCancel={() => setMockupDraft(null)}
        onOk={() => {
          if (!mockupDraft) return;
          setPresentation((previous) => ({
            ...previous,
            mockups: mockupDraft,
            display: mockupDraft.length
              ? previous.display
              : { ...previous.display, previewButton: false, mobilePreview: false },
          }));
          setMockupDraft(null);
        }}
      >
        <Alert type="info" message={t("binding.mockupDraft")} />
        {mockupDraft && (
          <MockupEditor
            value={mockupDraft}
            onChange={setMockupDraft}
            artworks={model.artworkDetails.filter((a) => selected.includes(a.id))}
            skus={model.skus}
            disabled={!model.editable || pending}
          />
        )}
      </Modal>
      {model.presentationAvailable ? (
        artworkDirty ? (
          <Alert type="info" message={t("binding.saveDesignFirst")} />
        ) : (
          <PresentationEditor
            value={presentation}
            onChange={setPresentation}
            artworks={model.artworkDetails.filter((a) => selected.includes(a.id))}
            skus={model.skus}
            disabled={!model.editable || pending}
          />
        )
      ) : (
        <Alert type="info" message={t("binding.presentationUnavailable")} />
      )}
      <Card>
        <Space direction="vertical" size="middle" style={{ width: "100%" }}>
          <Button
            type="primary"
            loading={pending}
            disabled={!model.editable || !dirty}
            onClick={save}
          >
            {t("binding.save")}
          </Button>
          <Space wrap>
            <Tag
              color={
                previewState === "published"
                  ? "success"
                  : previewState === "stale"
                    ? "warning"
                    : "default"
              }
            >
              {previewState === "published"
                ? t("binding.previewPublished")
                : previewState === "stale"
                  ? t("binding.stale")
                  : t("binding.draftShort")}
            </Tag>
            <Popconfirm
              title={t("binding.confirmPublish")}
              description={t("binding.confirmInfo")}
              onConfirm={() => publication(true)}
            >
              <Button
                disabled={
                  !model.publishable ||
                  dirty ||
                  !saved.length ||
                  revision === 0 ||
                  pending ||
                  !model.product.enabled
                }
              >
                {t("binding.publish")}
              </Button>
            </Popconfirm>
            {previewState !== "draft" && (
              <Popconfirm
                title={t("binding.confirmUnpublish")}
                description={t("binding.unpublishInfo")}
                onConfirm={() => publication(false)}
              >
                <Button danger disabled={!model.publishable || dirty || pending}>
                  {t("binding.unpublish")}
                </Button>
              </Popconfirm>
            )}
          </Space>
          {status && (
            <Alert
              type={
                ["草稿已保存", "顾客定制预览已发布", "顾客定制预览已撤下"].includes(status)
                  ? "success"
                  : "error"
              }
              message={
                status === "草稿已保存"
                  ? t("binding.saved")
                  : status === "顾客定制预览已发布"
                    ? t("binding.published")
                    : status === "顾客定制预览已撤下"
                      ? t("binding.unpublished")
                      : status === "搜索设计失败，请重试"
                        ? t("binding.searchError")
                        : status
              }
              showIcon
            />
          )}
          {!model.editable && (
            <Typography.Text type="secondary">{t("binding.readOnly")}</Typography.Text>
          )}
        </Space>
      </Card>
    </section>
  );
}
