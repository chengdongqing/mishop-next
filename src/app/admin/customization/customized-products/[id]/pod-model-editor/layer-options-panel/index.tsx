"use no memo";
import { useAdminT } from "@/i18n/admin/client";
import { useMockupEditorContext } from "@pod/contexts/campaign/MockupEditorContext";
import { useMockupComputedContext } from "@pod/contexts/campaign/MockupComputedContext";
import { GatewayOutlined } from "@ant-design/icons";
import { Button, Row, Slider, Space, Switch } from "antd";
import { useEffect } from "react";
import { useCampaignComputedContext } from "../campaign-source";
import {
  applyModelSampleRegion,
  beginModelSampleSelection,
  cancelModelSampleSelection,
  finishModelSampleSelection,
} from "../model-layer-presentation";
import { projectSurfaceLocal, mockupBoundary } from "render-lattice/core";
import clsx from "clsx";
import { editorChromeClasses as chrome } from "@pod/components/EditorWorkspace/editor-chrome-classes";

export default function LayerOptionsPanel() {
  const t = useAdminT();
  const currentLayer = useMockupComputedContext().currentLayer!;
  return (
    <>
      <div
        className={clsx(
          chrome.sectionBar,
          chrome.sectionHeading,
          "[border-block-start:1px_solid_var(--editor-border)]",
        )}
      >
        {t(currentLayer.type === "print" ? "binding.printOptions" : "binding.imageOptions")}
      </div>
      <div className="p-[16px] text-[color:var(--editor-text)]">
        {!(currentLayer.mask_editing || currentLayer.perspective_editing) && <OpacityEditor />}
        {currentLayer.type === "print" && (
          <>
            {!currentLayer.perspective_editing && <SampleRegionEditor />}
            {!currentLayer.sample_editing && <PerspectiveEditor />}
          </>
        )}
      </div>
    </>
  );
}

function OpacityEditor() {
  const t = useAdminT();
  const { history } = useMockupEditorContext();
  const currentLayer = useMockupComputedContext().currentLayer!;

  return (
    <div className="mb-[16px]">
      <div>{t("binding.opacity")}:</div>
      <Slider
        aria-label={t("binding.opacity")}
        max={1}
        min={0.01}
        step={0.01}
        keyboard={false}
        value={currentLayer.opacity ?? 1}
        onChange={(value) => {
          history.beginGesture();
          currentLayer.opacity = value;
        }}
        onChangeComplete={history.endGesture}
      />
    </div>
  );
}

function PerspectiveEditor() {
  const t = useAdminT();
  const { history } = useMockupEditorContext();
  const currentLayer = useMockupComputedContext().currentLayer!;

  function getInitialValues() {
    const { rect } = currentLayer;

    return {
      tr: {
        x: rect.width,
        y: 0,
      },
      br: {
        x: rect.width,
        y: rect.height,
      },
      bl: {
        x: 0,
        y: rect.height,
      },
      tl: {
        x: 0,
        y: 0,
      },
    };
  }

  /**
   * 组件卸载时退出编辑模式
   */
  useEffect(() => {
    return () => {
      if (currentLayer.perspective_editing) {
        currentLayer.perspective_editing = false;
      }
    };
  }, [currentLayer]);

  return (
    <div className="mb-[16px]">
      {!currentLayer.perspective_editing ? (
        <>
          <Space>
            <Switch
              aria-label={t("binding.perspective")}
              checked={currentLayer.perspective_enabled}
              onChange={(value) => {
                history.edit(() => {
                  currentLayer.perspective_enabled = value;
                  if (value && !currentLayer.perspective_transform)
                    currentLayer.perspective_transform = getInitialValues();
                });
              }}
            />
            {t("binding.enablePerspective")}
          </Space>
          {currentLayer.perspective_enabled && (
            <div className="mt-[10px] mb-[16px] p-[12px] border border-[var(--editor-border)] rounded-[6px] bg-[var(--editor-surface)]">
              <div className="text-[color:var(--editor-muted)] mb-[12px] text-[12px] leading-[1.5]">
                {t("binding.perspectiveScaleNote")}
              </div>
              <CurveControl />
              <Space>
                <div className="text-[color:var(--editor-muted)] font-medium">
                  {t("binding.printPerspective")}:
                </div>
                <Button
                  icon={<GatewayOutlined />}
                  type={"primary"}
                  onClick={() => {
                    currentLayer.perspective_editing = true;
                  }}
                >
                  {t("binding.editPerspective")}
                </Button>
              </Space>
            </div>
          )}
        </>
      ) : (
        <div>
          <div className="text-[14px] font-semibold mb-[12px]">{t("binding.perspectiveMode")}</div>
          <ul className="ps-[16px] mb-[16px] text-[13px] text-[color:var(--editor-muted)] leading-[1.65]">
            <li>当应用了透视后旋转将不起作用。</li>
            <li>{t("binding.perspectiveModeNote")}</li>
            {!!currentLayer.perspective_transform?.curvature && (
              <li>{t("binding.curveHandlesNote")}</li>
            )}
            <li>{t("binding.editModeInfo")}</li>
          </ul>
          <Row justify={"end"}>
            <Space>
              <Button
                type={"primary"}
                onClick={() => {
                  currentLayer.perspective_editing = false;
                }}
              >
                {t("binding.finishEdit")}
              </Button>
              <Button
                danger
                onClick={() => {
                  history.edit(() => {
                    currentLayer.perspective_transform = getInitialValues();
                  });
                }}
              >
                {t("binding.resetGeometry")}
              </Button>
            </Space>
          </Row>
        </div>
      )}
    </div>
  );
}

function CurveControl() {
  const t = useAdminT();
  const { history } = useMockupEditorContext();
  const currentLayer = useMockupComputedContext().currentLayer!;
  const transform = currentLayer.perspective_transform;
  if (!transform) return null;
  const value = transform.curvature ?? 0;
  return (
    <div className="mb-[12px]">
      <Space>
        <Switch
          aria-label={t("binding.curveWrap")}
          checked={value > 0}
          onChange={(enabled) =>
            history.edit(() => {
              currentLayer.perspective_transform = { ...transform, curvature: enabled ? 65 : 0 };
            })
          }
        />
        {t("binding.curveWrap")}
      </Space>
      {value > 0 && (
        <div className="mt-[8px]">
          <svg viewBox="0 0 160 86" className="w-full h-[66px]" aria-hidden="true">
            <polygon
              points={mockupBoundary(144, 44, 24)
                .map((p) => projectSurfaceLocal(p, 144, 44, transform))
                .map((p) => `${p.x + 8},${p.y + 21}`)
                .join(" ")}
              fill="none"
              stroke="currentColor"
              opacity=".5"
            />
            {Array.from({ length: 11 }, (_, i) => {
              const x = (144 * i) / 10;
              const a = projectSurfaceLocal({ x, y: 0 }, 144, 44, transform),
                b = projectSurfaceLocal({ x, y: 44 }, 144, 44, transform);
              return (
                <line
                  key={i}
                  x1={a.x + 8}
                  y1={a.y + 21}
                  x2={b.x + 8}
                  y2={b.y + 21}
                  stroke="currentColor"
                  opacity=".4"
                />
              );
            })}
            {[1 / 3, 2 / 3].map((y) => (
              <polyline
                key={y}
                points={Array.from({ length: 25 }, (_, i) =>
                  projectSurfaceLocal({ x: (144 * i) / 24, y: 44 * y }, 144, 44, transform),
                )
                  .map((p) => `${p.x + 8},${p.y + 21}`)
                  .join(" ")}
                fill="none"
                stroke="currentColor"
                opacity=".35"
              />
            ))}
          </svg>
          <div className="flex justify-between text-xs">
            <span>{t("binding.curvature")}</span>
            <span>{value}%</span>
          </div>
          <Slider
            aria-label={t("binding.curvature")}
            min={1}
            max={100}
            value={value}
            onChange={(curvature) => {
              history.beginGesture();
              currentLayer.perspective_transform = { ...transform, curvature };
            }}
            onChangeComplete={history.endGesture}
          />
        </div>
      )}
    </div>
  );
}

function SampleRegionEditor() {
  const t = useAdminT(),
    { history } = useMockupEditorContext(),
    layer = useMockupComputedContext().currentLayer!;
  const artwork = useCampaignComputedContext().artworks.find((a) => a.id === layer.artwork_id);
  const size = artwork ? { width: artwork.width, height: artwork.high } : undefined;
  const enabled = !!layer.sample_region || !!layer.mask_enabled;
  useEffect(
    () => () => {
      if (layer.sample_editing) cancelModelSampleSelection(layer);
    },
    [layer],
  );
  const draft = layer.sample_editing;
  if (draft)
    return (
      <div className="mb-[16px]">
        <div className="text-[14px] font-semibold mb-[12px]">{t("binding.editSample")}</div>
        <div className="text-xs text-[color:var(--editor-muted)] mb-3">
          {t("binding.sampleDragNote")}
        </div>
        <Row justify="end">
          <Space>
            <Button
              type="primary"
              onClick={() => history.edit(() => finishModelSampleSelection(layer))}
            >
              {t("binding.finishEdit")}
            </Button>
            <Button
              onClick={() => {
                draft.mask = {
                  left: 0,
                  top: 0,
                  width: draft.rect.width,
                  height: draft.rect.height,
                };
              }}
            >
              {t("binding.resetGeometry")}
            </Button>
            <Button onClick={() => cancelModelSampleSelection(layer)}>
              {t("binding.sampleCancel")}
            </Button>
          </Space>
        </Row>
      </div>
    );
  return (
    <div className="mb-[16px]">
      <Space>
        <Switch
          aria-label={t("binding.editSample")}
          checked={enabled}
          disabled={!size}
          onChange={(value) => {
            if (!size) return;
            history.edit(() => {
              if (value) {
                layer.sample_region = { left: 0, top: 0, width: 1, height: 1 };
              } else {
                layer.mask_enabled = false;
                layer.mask_position = undefined;
                cancelModelSampleSelection(layer);
                applyModelSampleRegion(layer, size, undefined);
                layer.sample_region = undefined;
              }
            });
          }}
        />
        {t("binding.editSample")}
      </Space>
      {enabled && size && (
        <div className="mt-[10px] mb-[16px] p-[12px] border border-[var(--editor-border)] rounded-[6px] bg-[var(--editor-surface)]">
          <Space>
            <span className="text-[color:var(--editor-muted)] font-medium">
              {t("binding.sampleRegion")}:
            </span>
            <Button
              type="primary"
              size="small"
              onClick={() => beginModelSampleSelection(layer, size)}
            >
              {t("binding.sampleEditRange")}
            </Button>
          </Space>
          <div className="mt-2 text-xs text-[color:var(--editor-muted)]">
            {t("binding.sampleNote")}
          </div>
        </div>
      )}
    </div>
  );
}
