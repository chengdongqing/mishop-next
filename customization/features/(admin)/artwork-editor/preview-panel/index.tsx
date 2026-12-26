import { useEditorT } from "@/i18n/admin/editor-client";
import { useAdminT } from "@/i18n/admin/client";
import { ArtworkMockup, LazyContainer } from "@pod/components";
import { useEditor, useEditorActions } from "@pod/contexts/artwork/ArtworkEditorContext";
import { FormContext, LayerEmitValues } from "@pod/contexts/front/FormContext";
import { useEditorPreviewSync } from "@pod/hooks/artwork/useEditorPreviewSync";
import { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import { IFormGroup } from "@pod/types/preview";
import {
  getArtworkRasterSize,
  getEffectPreviewRasterScale,
} from "@pod/utils/artwork/artworkRasterSize";
import createArtworkImage from "@pod/utils/artwork/createArtworkImage";
import { adjustImageSize } from "@pod/utils/document";
import { useEventEmitter, useMemoizedFn, useSize, useToggle } from "ahooks";
import { Alert, Button, Modal, Row, Skeleton, Space, Spin, Switch } from "antd";
import { memo, useEffect, useState } from "react";
import CustomizationForm from "./customization-form";
import { editorSideClasses as styles } from "../right-side/editor-side-classes";
import overrides from "./preview-overrides.module.css";

export default function PreviewPanel() {
  const editorT = useEditorT();

  const { updateSettings } = useEditorActions();
  const livePreview = useEditor((state) => state.settings.livePreview);
  const [previewModalOpen, { toggle: togglePreviewModal }] = useToggle();
  const emitter = useEventEmitter<LayerEmitValues>();
  const { snapshot, refreshing, refresh } = useEditorPreviewSync(emitter);
  const artwork = snapshot?.artwork;
  const templateId = snapshot?.templateId ?? null;
  const layers = snapshot?.layers ?? [];
  const formGroups = snapshot?.formGroups ?? [];
  const session = snapshot?.session;

  const handleLivePreviewChange = useMemoizedFn((checked) => {
    updateSettings({
      livePreview: checked,
    });
  });

  const handleRefresh = useMemoizedFn(() => {
    refresh();
  });

  return (
    <Spin spinning={refreshing} wrapperClassName={`overflow-hidden ${overrides.spin}`}>
      <div
        className={styles.panel}
        style={{
          overflowY: livePreview ? "auto" : "hidden",
        }}
      >
        <div className={styles.remark}>
          {editorT("*编辑器上显示的不是最终效果，预览实际效果可开启【实时预览】或点击【预览效果】")}
        </div>
        <ActionBar
          livePreview={livePreview}
          onLivePreviewChange={handleLivePreviewChange}
          onRefresh={handleRefresh}
          onPreview={togglePreviewModal}
        />

        {/* 实时预览 */}
        {artwork && session && livePreview && (
          <div className="sticky! top-0 z-[1060] mt-[10px] border border-[#ddd] shadow-[0_3px_10px_rgb(0_0_0/10%)] bg-[url('/pod-assets/transparent.png')] bg-repeat [background-position:0_0]">
            <ArtworkMockup
              idSuffix="_editor"
              {...{
                artwork,
                layers: layers,
                formGroups,
                session,
              }}
            />
          </div>
        )}

        {/* 实时表单 */}
        {artwork && session && (
          <FormContext
            adminArtworkPreview
            artwork={artwork}
            layers={layers}
            formGroups={formGroups}
            emitter={emitter}
          >
            <CustomizationForm
              templateId={templateId}
              session={session}
              livePreview={livePreview}
            />
          </FormContext>
        )}
      </div>

      {/* 预览弹窗 */}
      {artwork && (
        <LazyContainer open={previewModalOpen} destroyOnHidden>
          <ArtworkPreviewModal
            {...{
              artwork,
              layers: layers,
              formGroups,
            }}
            onCancel={togglePreviewModal}
          />
        </LazyContainer>
      )}
    </Spin>
  );
}

interface ActionGroupProps {
  livePreview: boolean;
  onLivePreviewChange: (checked: boolean) => void;
  onRefresh: () => void;
  onPreview: () => void;
}

const ActionBar = memo((props: ActionGroupProps) => {
  const editorT = useEditorT();

  return (
    <Row justify={"space-between"}>
      <Space>
        <Switch
          aria-label={editorT("实时预览")}
          checked={props.livePreview}
          onChange={props.onLivePreviewChange}
        />
        {editorT("实时预览")}
      </Space>
      <Space>
        <Button
          ghost
          size={"small"}
          type={"primary"}
          className="text-[12px] hover:opacity-80"
          onClick={props.onRefresh}
        >
          {editorT("刷新表单")}
        </Button>
        <Button
          size={"small"}
          type={"primary"}
          className="text-[12px] hover:opacity-80"
          onClick={props.onPreview}
        >
          {editorT("预览效果")}
        </Button>
      </Space>
    </Row>
  );
});
ActionBar.displayName = "ActionBar";

function ArtworkPreviewModal({
  open,
  onCancel,
  ...props
}: {
  open?: boolean;
  onCancel(): void;
  artwork: IArtwork;
  layers: IArtworkLayer[];
  formGroups: IFormGroup[];
}) {
  const editorT = useEditorT();
  const t = useAdminT();

  const { artwork } = props;
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [previewContainer, setPreviewContainer] = useState<HTMLDivElement | null>(null);
  const containerSize = useSize(previewContainer);
  const loading = !previewUrl && !previewFailed;
  const normalSize = getArtworkRasterSize(artwork.width, artwork.high);
  const rasterScale =
    containerSize &&
    getEffectPreviewRasterScale(
      artwork.width,
      artwork.high,
      containerSize.width,
      window.devicePixelRatio,
    );
  const generatePreview = useMemoizedFn((rasterScale: number) =>
    createArtworkImage({ ...props, rasterScale }),
  );

  useEffect(() => {
    setPreviewUrl(null);
    setPreviewFailed(false);
    if (!open || rasterScale === undefined) return;

    let cancelled = false;
    let url: string | undefined;
    const timer = setTimeout(async () => {
      try {
        const blob = await generatePreview(rasterScale);
        if (cancelled) return;
        url = URL.createObjectURL(blob.original);
        setPreviewUrl(url);
      } catch (error) {
        if (cancelled) return;
        console.error(editorT("生成预览失败"), error);
        setPreviewFailed(true);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [open, rasterScale, generatePreview]);

  const { width } = adjustImageSize(artwork.width, artwork.high);

  return (
    <Modal
      open={open}
      onCancel={onCancel}
      title={editorT("效果预览")}
      width={Math.min(artwork.width, width)}
      cancelText={editorT("关闭")}
      okText={editorT("查看大图")}
      footer={previewUrl ? undefined : null}
      onOk={() => {
        window.open(previewUrl!);
      }}
    >
      <Row
        ref={setPreviewContainer}
        align="middle"
        justify="center"
        className="mt-[20px] bg-[hsl(0_0%_90%)] shadow-[0_3px_10px_rgb(0_0_0/10%)] data-[loading=true]:bg-transparent data-[loading=true]:shadow-none"
        data-effect-preview-surface=""
        data-loading={loading || undefined}
        aria-busy={loading}
      >
        {loading && (
          <div
            className="max-w-full overflow-hidden"
            style={{
              width: Math.floor(normalSize.width),
              aspectRatio: `${normalSize.width} / ${normalSize.height}`,
            }}
            role="status"
            aria-label={t("common.loading")}
          >
            <div aria-hidden="true" className="flex w-full! h-full!">
              <Skeleton.Image active className={overrides.skeleton} />
            </div>
          </div>
        )}
        {previewFailed && <Alert type="error" message={editorT("生成预览失败，请关闭后重试")} />}
        {previewUrl && (
          <img
            alt=""
            src={previewUrl}
            className="block m-auto max-w-full object-scale-down"
            style={{ width: Math.floor(normalSize.width) }}
          />
        )}
      </Row>
    </Modal>
  );
}
