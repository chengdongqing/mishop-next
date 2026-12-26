"use no memo";
import { useAdminT } from "@/i18n/admin/client";
import { useMockupEditorContext } from "@pod/contexts/campaign/MockupEditorContext";
import { useMockupComputedContext } from "@pod/contexts/campaign/MockupComputedContext";
import { GatewayOutlined, GroupOutlined } from "@ant-design/icons";
import { Button, Row, Slider, Space, Switch } from "antd";
import { useEffect } from "react";
import { normalizeMask } from "@pod/components/Controls/MaskControl/mask-geometry";
import classNames from "classnames";
import { editorChromeClasses as chrome } from "@pod/components/EditorWorkspace/editor-chrome-classes";

export default function LayerOptionsPanel() {
  const t = useAdminT();
  const currentLayer = useMockupComputedContext().currentLayer!;

  return (
    <>
      <div
        className={classNames(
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
            {!currentLayer.perspective_editing && <MaskEditor />}
            {!currentLayer.mask_editing && <PerspectiveEditor />}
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

function MaskEditor() {
  const t = useAdminT();
  const { history } = useMockupEditorContext();
  const currentLayer = useMockupComputedContext().currentLayer!;

  function getInitialValues() {
    const { rect } = currentLayer;

    return {
      width: rect.width,
      height: rect.height,
      top: 0,
      left: 0,
    };
  }

  /**
   * 组件卸载时退出编辑模式
   */
  useEffect(() => {
    return () => {
      if (currentLayer.mask_editing) {
        currentLayer.mask_editing = false;
      }
    };
  }, [currentLayer]);

  return (
    <div className="mb-[16px]">
      {!currentLayer.mask_editing ? (
        <>
          <Space>
            <Switch
              aria-label={t("binding.enableMask")}
              checked={currentLayer.mask_enabled}
              onChange={(value) => {
                history.edit(() => {
                  currentLayer.mask_enabled = value;
                  if (value)
                    currentLayer.mask_position = normalizeMask(
                      currentLayer.mask_position,
                      currentLayer.rect,
                    );
                });
              }}
            />
            {t("binding.enableMask")}
          </Space>
          {currentLayer.mask_enabled && (
            <div className="mt-[10px] mb-[16px] p-[12px] border border-[var(--editor-border)] rounded-[6px] bg-[var(--editor-surface)]">
              <Space>
                <div className="text-[color:var(--editor-muted)] font-medium">
                  {t("binding.printMask")}:
                </div>
                <Button
                  icon={<GroupOutlined />}
                  type={"primary"}
                  onClick={() => {
                    history.edit(() => {
                      currentLayer.mask_position = normalizeMask(
                        currentLayer.mask_position,
                        currentLayer.rect,
                      );
                      currentLayer.mask_editing = true;
                    });
                  }}
                >
                  {t("binding.editMask")}
                </Button>
              </Space>
            </div>
          )}
        </>
      ) : (
        <div>
          <div className="text-[14px] font-semibold mb-[12px]">{t("binding.maskMode")}</div>
          <ul className="ps-[16px] mb-[16px] text-[13px] text-[color:var(--editor-muted)] leading-[1.65]">
            <li>{t("binding.maskModeBounds")}</li>
            <li>{t("binding.editModeInfo")}</li>
          </ul>
          <Row justify={"end"}>
            <Space>
              <Button
                type={"primary"}
                onClick={() => {
                  currentLayer.mask_editing = false;
                }}
              >
                {t("binding.finishEdit")}
              </Button>
              <Button
                danger
                onClick={() => {
                  history.edit(() => {
                    currentLayer.mask_position = getInitialValues();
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
              <div className="text-[color:var(--pod-admin-warning)] mb-[12px] text-[12px] leading-[1.5]">
                {t("binding.perspectiveScaleNote")}
              </div>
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
