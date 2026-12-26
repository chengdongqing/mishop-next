import { ArtworkMockup } from "@pod/components";
import { FormContext, LayerEmitValues } from "@pod/contexts/front/FormContext";
import { useFrontContext } from "@pod/contexts/front/FrontContext";
import useFormItems from "@pod/hooks/artwork/useFormItems";
import { cloneDeep } from "lodash";
import { useIsMobile } from "@pod/hooks/useMobile";
import { IArtwork, IArtworkTemplate } from "@pod/types/artwork";
import { ICampaign, ICampaignProductImage } from "@pod/types/campaign";

import { ILanguagePack } from "@pod/types/translate";
import { usePreviewSession, usePreviewSnapshot } from "@pod/hooks/artwork/usePreviewSession";
import type { PreviewSession } from "@pod/stores/preview/preview-session";
import {
  CustomizationFee1,
  TemplateFormItem,
  useArtworkAdditionalProductFees,
  useArtworkCustomizationFees,
} from "@pod/utils/artwork/renderFormItem";
import { isDebugMode } from "@pod/utils/common";
import { useEventEmitter, useMemoizedFn } from "ahooks";
import { EventEmitter } from "ahooks/lib/useEventEmitter";
import { Button, Empty, Form, FormInstance } from "antd";
import classNames from "classnames";
import { Property } from "csstype";
import { memo, useContext, useEffect, useMemo, useRef, useState } from "react";
import FormGroup from "./form-group";
import PreviewButton from "./preview-button";
import NativePersonalizationSkeleton from "@pod/features/native-product-preview/NativePersonalizationSkeleton";
import { AdminCampaignPreviewContext } from "@pod/features/native-product-preview/AdminCampaignPreviewContext";
import NativeArtworkRasterBridge from "@pod/features/native-product-preview/NativeArtworkRasterBridge";
import { restoreCompatiblePreviewFields } from "@pod/features/native-product-preview/restore-preview-fields";
import { InlineNativePurchaseContext } from "@pod/features/native-product-preview/InlineNativePurchaseContext";
import { RuntimeHandoffButton } from "@pod/features/portable-runtime/RuntimeHandoffButton";
import { focusFirstInvalidFormField } from "@pod/features/portable-runtime/focus-invalid-field";
import styles from "./styles.module.css";

export default function PodForm() {
  const {
    campaign,
    form,
    direction,
    images,
    currentImage,
    filteredArtworks,
    langData,
    hasSkuTemplateConnection,
    skuId,
    unavailable,
    showPreviewBtn,
    restoreImageIfNeed,
    previewButtonRef,
    createPreviewJson,
    previewOnly,
    openByDrawer,
    artwork,
  } = useFrontContext();
  const adminCampaign = useContext(AdminCampaignPreviewContext);
  const inlinePurchase = useContext(InlineNativePurchaseContext);
  const isMobile = useIsMobile();
  const emitter = useEventEmitter<LayerEmitValues>();

  return (
    <div
      className={classNames(styles.wrapper, adminCampaign && styles.adminCampaignWrapper)}
      style={{
        maxWidth:
          !inlinePurchase && !adminCampaign && !window.phpData && !isMobile ? "500px" : undefined,
      }}
    >
      <Form
        form={form}
        size={"large"}
        layout={"vertical"}
        style={{ direction }}
        initialValues={{}}
        className={classNames(styles.CustomizationForm, {
          [styles.without_drawer]: !openByDrawer && !inlinePurchase,
          [styles.inlinePurchaseForm]: !!inlinePurchase,
          [styles.adminCampaignForm]: adminCampaign,
        })}
        onFinishFailed={(errorInfo) => handleFormFailed(errorInfo, form)}
      >
        {filteredArtworks.map((artwork) => (
          <ArtworkFormItems
            key={artwork.id}
            campaign={campaign}
            artwork={artwork}
            form={form}
            images={images}
            langData={langData}
            direction={direction}
            hasSkuTemplateConnection={hasSkuTemplateConnection}
            productId={campaign?.products?.[0]?.product_id}
            onChange={restoreImageIfNeed}
            skuId={skuId}
            emitter={emitter}
          />
        ))}

        <CustomizationFee1 direction={direction} langData={langData} />

        {campaign && artwork && currentImage && (
          <FormContext
            artwork={artwork}
            layers={[]}
            formGroups={[]}
            direction={direction}
            langData={langData}
            emitter={emitter}
          >
            {/* 预览按钮 */}
            <PreviewButton
              ref={previewButtonRef}
              visible={showPreviewBtn && !openByDrawer}
              campaign={campaign}
              productImage={currentImage}
              images={images}
              unavailable={unavailable}
            />
          </FormContext>
        )}

        {previewOnly && (
          <>
            <NativeArtworkRasterBridge />
            <RuntimeHandoffButton />
          </>
        )}

        {/* 下单按钮（仅供测试） */}
        {!openByDrawer && !previewOnly && (
          <OrderButton
            form={form}
            handleFormFailed={(errorInfo) => handleFormFailed(errorInfo, form)}
            createPreviewJson={createPreviewJson}
          />
        )}
      </Form>
    </div>
  );
}

interface ArtworkFormItemsProps {
  campaign: ICampaign | null;
  artwork: IArtwork;
  direction?: Property.Direction;
  langData?: ILanguagePack;
  images?: ICampaignProductImage[];
  productId?: number | null;
  hasSkuTemplateConnection?: boolean;
  form: FormInstance;
  onChange: () => void;
  skuId: number | null;
  emitter: EventEmitter<LayerEmitValues>;
}

function ArtworkFormItems(props: ArtworkFormItemsProps) {
  const { artwork, direction, emitter, hasSkuTemplateConnection, onChange, skuId } = props;
  const {
    product,
    layersRef,
    templatesRef,
    formGroupsRef,
    filteredGroupsRef,
    previewOnly,
    openByDrawer,
  } = useFrontContext();

  const adminCampaign = useContext(AdminCampaignPreviewContext);
  const inlinePurchase = useContext(InlineNativePurchaseContext);
  const templates = useMemo(() => artwork?.templates || [], [artwork?.templates]);

  const [templateId, setTemplateId] = useState<number | null>(null);
  useEffect(() => {
    setTemplateId((current) =>
      templates.some((t) => t.id === current) ? current : (templates[0]?.id ?? null),
    );
  }, [templates]);

  const currentTemplate = useMemo(() => {
    if (!templateId) {
      return null;
    }

    return (
      cloneDeep(
        templates.find((item) => {
          return item.id === templateId;
        }),
      ) || null
    );
  }, [templates, templateId]);

  const layers = useMemo(() => {
    return currentTemplate?.layers || [];
  }, [currentTemplate]);

  const [{ formGroups, ready }] = useFormItems(artwork, layers, false, direction, emitter, true);
  const session = usePreviewSession(layers, formGroups);
  const previousPreview = useRef<
    { templateId: number | null; session: PreviewSession } | undefined
  >(undefined);
  useEffect(() => {
    if (!adminCampaign || !formGroups.length) return;
    const previous = previousPreview.current;
    previousPreview.current = { templateId, session };
    if (!previous || previous.templateId !== templateId || previous.session === session) return;
    let current = true;
    void restoreCompatiblePreviewFields(
      previous.session.groups,
      session.groups,
      () => current,
    ).then((changed) => {
      if (!current) return;
      session.publish();
      for (const group of session.groups) {
        if (!changed.has(group.key)) continue;
        const off = group.children.some((item) => item.type === "switch" && item.value === false);
        const value = group.children.find(
          (item) => !item.key.endsWith("switch") && !item.key.endsWith("group"),
        )?.value;
        props.form.setFieldValue(group.key, off ? false : value);
      }
    });
    return () => {
      current = false;
    };
  }, [adminCampaign, formGroups, session, templateId, props.form]);

  layersRef!.current[artwork.id] = layers;
  templatesRef!.current[artwork.id] = currentTemplate;
  formGroupsRef!.current[artwork.id] = formGroups;
  filteredGroupsRef!.current[artwork.id] = session.getVisibleGroups();
  useEffect(
    () =>
      session.subscribe(() => {
        filteredGroupsRef!.current[artwork.id] = session.getVisibleGroups();
      }),
    [session, filteredGroupsRef, artwork.id],
  );
  const restoreImage = useMemoizedFn(onChange);

  function handleTemplateChange(id: number) {
    setTemplateId(id);
    onChange();
  }

  useEffect(() => {
    if (!skuId || !hasSkuTemplateConnection) {
      return;
    }

    // 处理sku关联模板的情况
    const connections = Array.isArray(product?.template_sku_connection)
      ? product?.template_sku_connection.find((item) => {
          return item.skus.includes(skuId);
        })
      : undefined;
    if (connections) {
      const templateId = templates.find((item) => {
        return item.tid === connections.tid;
      })?.id;
      if (templateId) {
        setTemplateId(templateId);
      }
    }
  }, [skuId, hasSkuTemplateConnection, product?.template_sku_connection, templates]);

  return (
    <>
      <div
        aria-hidden={!!inlinePurchase || adminCampaign || undefined}
        className={
          !inlinePurchase && !adminCampaign && (isDebugMode || previewOnly) && !openByDrawer
            ? styles.artworkWrapper_visible
            : styles.artworkWrapper_hidden
        }
      >
        <ArtworkMockup {...{ artwork, layers, formGroups, session }} />
      </div>

      <FormContext
        artwork={artwork}
        templateId={currentTemplate?.tid}
        layers={layers}
        formGroups={formGroups}
        direction={direction}
        langData={props.langData}
        productImages={props.images}
        productId={props.productId}
        emitter={emitter}
      >
        {templates.length > 1 && !hasSkuTemplateConnection && (
          <TemplateFormItem
            artwork={artwork}
            templates={templates}
            templateId={templateId}
            onChange={handleTemplateChange}
          />
        )}
        {templates.length > 0 && (!currentTemplate || !ready) ? (
          <NativePersonalizationSkeleton label={props.langData?.translate.customization} />
        ) : (
          <BuyerFields
            session={session}
            form={props.form}
            emitter={emitter}
            onChange={restoreImage}
            openByDrawer={openByDrawer}
          />
        )}
        <BuyerFees session={session} artworkId={artwork.id} currentTemplate={currentTemplate} />
      </FormContext>
    </>
  );
}

const BuyerFields = memo(function BuyerFields({
  session,
  form,
  emitter,
  onChange,
  openByDrawer,
}: {
  session: PreviewSession;
  form: FormInstance;
  emitter: EventEmitter<LayerEmitValues>;
  onChange: () => void;
  openByDrawer: boolean;
}) {
  const filteredGroups = usePreviewSnapshot(session, session.getVisibleGroups);
  useEffect(() => {
    window.pod_formGroupLength = filteredGroups.length;
    window.onFormVisibleChange?.();
  }, [filteredGroups.length]);
  return filteredGroups.length ? (
    filteredGroups.map((formGroup) => (
      <FormGroup
        form={form}
        key={formGroup.key}
        formGroup={formGroup}
        emitter={emitter}
        onChange={onChange}
        session={session}
      />
    ))
  ) : openByDrawer ? (
    <div style={{ paddingBlock: 100 }}>
      <Empty
        description={null}
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        styles={{ image: { color: "transparent" } }}
      />
    </div>
  ) : null;
});

const BuyerFees = memo(function BuyerFees({
  session,
  artworkId,
  currentTemplate,
}: {
  session: PreviewSession;
  artworkId: number;
  currentTemplate: IArtworkTemplate | null;
}) {
  const revision = usePreviewSnapshot(session, session.getFeeRevision);
  const filteredGroups = useMemo(() => [...session.getVisibleGroups()], [session, revision]);
  useArtworkCustomizationFees({ artworkId, currentTemplate, filteredGroups });
  useArtworkAdditionalProductFees({
    artworkId,
    currentTemplate,
    filteredGroups,
  });
  return null;
});

function OrderButton({
  form,
  handleFormFailed,
  createPreviewJson,
}: {
  form: FormInstance;
  handleFormFailed: (e: unknown) => void;
  createPreviewJson: () => Promise<
    import("@pod/hooks/front/usePreviewJson").CustomizationInformation | null
  >;
}) {
  if (!isDebugMode) {
    return null;
  }

  async function handleClick() {
    try {
      await form.validateFields();
    } catch (e) {
      console.error(e);
      handleFormFailed(e);
      return;
    }
    try {
      const json = await createPreviewJson();
      console.log(json);
    } catch {
      console.error("创建定制信息失败");
    }
  }

  return (
    <Button type={"primary"} style={{ width: "100%", marginTop: "20px" }} onClick={handleClick}>
      立即下单
    </Button>
  );
}

export function handleFormFailed(errorInfo: unknown, form?: FormInstance) {
  focusFirstInvalidFormField(errorInfo, form);
}
