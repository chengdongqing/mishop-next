import { CalendarHeartIcon } from "@/components/icons/customization/calendar-heart-icon";
import { useEditorT } from "@/i18n/admin/editor-client";
import { useLayerEdit } from "../use-layer-edit";
import { uploadFile } from "@pod/services/common";
import { IArtworkLayer } from "@pod/types/artwork";
import { AcceptedImageFormats, blobToFile } from "@pod/utils/file";
import { CloudUploadOutlined } from "@ant-design/icons";
import { App, Button, Card, ColorPicker, Input, Space, Tooltip, Typography, Upload } from "antd";
import { useState } from "react";

const { Text } = Typography;

export default function IconSelection({ layer }: { layer: IArtworkLayer }) {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const [uploading, setUploading] = useState(false);

  const calendar = layer.property.calendar!;
  const customImageUrl = calendar.customImageUrl;
  // 根据图标类型决定使用什么颜色
  const iconColor =
    calendar.highlightIcon === "heart"
      ? calendar.iconColor || "#ff0000" // 心形图标默认红色
      : calendar.iconColor; // 其他图标使用设置的颜色

  const { message } = App.useApp();

  function processSvgContent(svgContent: string, color?: string) {
    try {
      // 检查是否已经是有效的SVG
      if (!svgContent.trim().startsWith("<svg") && !svgContent.trim().startsWith("<?xml")) {
        console.error(editorT("无效的SVG内容"));
        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><text x="12" y="12" text-anchor="middle">!</text></svg>';
      }

      // 创建临时DOM解析SVG
      const parser = new DOMParser();
      const svgDoc = parser.parseFromString(svgContent, "image/svg+xml");

      // 检查解析错误
      const parserError = svgDoc.querySelector("parsererror");
      if (parserError) {
        console.error(editorT("SVG解析错误:"), parserError.textContent);
        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><text x="12" y="12" text-anchor="middle">!</text></svg>';
      }

      const svgElement = svgDoc.querySelector("svg");

      if (!svgElement) {
        console.error(editorT("无效的SVG内容"));
        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><text x="12" y="12" text-anchor="middle">!</text></svg>';
      }

      // 确保SVG有正确的命名空间
      if (!svgElement.hasAttribute("xmlns")) {
        svgElement.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      }

      // 确保SVG有viewBox属性，如果没有则从width/height创建
      if (!svgElement.hasAttribute("viewBox")) {
        const width = svgElement.getAttribute("width") || "100";
        const height = svgElement.getAttribute("height") || "100";
        svgElement.setAttribute("viewBox", `0 0 ${width} ${height}`);
      }

      // 移除固定宽高，使其可响应式缩放
      svgElement.removeAttribute("width");
      svgElement.removeAttribute("height");

      // 添加preserveAspectRatio确保SVG正确缩放
      svgElement.setAttribute("preserveAspectRatio", "xMidYMid meet");

      // 如果传入了颜色参数，则应用到SVG元素上
      if (color) {
        // 寻找所有可能包含颜色的元素
        const colorableElements = svgElement.querySelectorAll(
          "path, circle, rect, ellipse, polygon, polyline, line",
        );
        colorableElements.forEach((element) => {
          // 只有当元素没有明确定义fill="none"时才应用填充颜色
          if (element.getAttribute("fill") !== "none") {
            element.setAttribute("fill", color);
          }
          // 如果元素有stroke且不是none，也应用颜色
          if (element.getAttribute("stroke") && element.getAttribute("stroke") !== "none") {
            element.setAttribute("stroke", color);
          }
        });

        // 处理使用style属性设置颜色的元素
        const styledElements = svgElement.querySelectorAll("[style]");
        styledElements.forEach((element) => {
          const style = element.getAttribute("style") || "";
          if (style && !style.includes("fill:none") && !style.includes("fill: none")) {
            // 替换fill颜色
            const newStyle = style.replace(/fill\s*:\s*[^;]+/gi, `fill: ${color}`);
            if (newStyle === style) {
              // 如果没有找到fill属性，添加它
              element.setAttribute("style", `${style}; fill: ${color};`);
            } else {
              element.setAttribute("style", newStyle);
            }
          }
        });
      }

      // 调整SVG中所有元素的位置，确保居中显示
      // 为SVG元素添加额外样式，确保内容居中
      svgElement.setAttribute("style", "display: block; margin: 0 auto;");

      // 将修改后的SVG转回字符串
      const serializer = new XMLSerializer();
      return serializer.serializeToString(svgDoc);
    } catch (e) {
      console.error(editorT("处理SVG时出错:"), e);
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><text x="12" y="12" text-anchor="middle">!</text></svg>';
    }
  }

  async function handleUpload(file: File) {
    try {
      setUploading(true);
      // 上传时不设置颜色，保持SVG原有颜色
      let customSvgContent: string | undefined;

      if (file.type === "image/svg+xml") {
        const svgContent = await file.text();
        customSvgContent = svgContent;
        // 处理SVG但不应用颜色
        const processedSvgContent = processSvgContent(svgContent);
        const svgBlob = new Blob([processedSvgContent], {
          type: "image/svg+xml",
        });

        file = blobToFile(svgBlob, file.name);
      }

      const res = await uploadFile(file);
      if (res.data?.fullurl) {
        const url = res.data.fullurl;
        editLayerDraft((draft) => {
          const calendar = draft.property.calendar!;
          calendar.iconColor = undefined;
          calendar.customSvgContent = customSvgContent;
          calendar.highlightIcon = customSvgContent ? "custom" : "customImage";
          calendar.customImageUrl = url;
        });
      }
    } catch {
      message.error(editorT("上传图标失败"));
    } finally {
      setUploading(false);
    }

    return false;
  }

  async function handleColorChange(color: string) {
    editLayerDraft((draft) => {
      draft.property.calendar!.iconColor = color;
    });

    if (calendar.highlightIcon !== "custom") {
      return;
    }

    const processedSvgContent = processSvgContent(calendar.customSvgContent!, color);
    const svgBlob = new Blob([processedSvgContent], {
      type: "image/svg+xml",
    });
    const file = blobToFile(svgBlob, Date.now() + ".svg");

    const res = await uploadFile(file);
    if (res.data?.fullurl) {
      const url = res.data.fullurl;
      editLayerDraft((draft) => {
        const current = draft.property.calendar!;
        if (
          current.highlightIcon === "custom" &&
          current.iconColor === color &&
          current.customSvgContent === calendar.customSvgContent
        )
          current.customImageUrl = url;
      });
    }
  }

  // 添加处理URL输入变更的函数
  function handleUrlChange(url: string) {
    editLayerDraft((draft) => {
      const calendar = draft.property.calendar!;

      calendar.customImageUrl = url;

      if (url) {
        // 判断是否是SVG文件
        if (url.toLowerCase().endsWith(".svg")) {
          calendar.highlightIcon = "custom";
        } else {
          calendar.highlightIcon = "customImage";
        }
      } else {
        // URL为空时重置为心形图标
        calendar.highlightIcon = "heart";
        calendar.iconColor = "#ff0000";
      }
    });
  }

  return (
    <div className="icon-selection-container">
      <Card
        className="bg-[var(--editor-subtle)]! rounded-[4px]! mb-[16px]"
        size="small"
        variant="borderless"
        style={{ marginTop: 16 }}
      >
        <div className="mb-[12px]">
          <Text className="block mb-[8px] text-[color:var(--editor-text)] font-bold">
            {editorT("上传自定义图标")}:
          </Text>
          <div className="flex w-full mb-[8px]">
            <Space.Compact style={{ width: "100%" }}>
              <Input
                size="large"
                value={customImageUrl || ""}
                onChange={(e) => {
                  handleUrlChange(e.target.value);
                }}
                placeholder={editorT("在此处上传或粘贴图片地址")}
                className="flex-1 h-[40px]!"
                suffix={
                  customImageUrl ? (
                    <Button
                      type="text"
                      size="small"
                      icon={<span>×</span>}
                      onClick={() => {
                        editLayerDraft((draft) => {
                          const calendar = draft.property.calendar!;

                          calendar.customImageUrl = undefined;
                          calendar.highlightIcon = "heart";
                          // 重置为默认心形时，设置红色
                          calendar.iconColor = "#ff0000";
                        });
                      }}
                      style={{ border: "none" }}
                    />
                  ) : null
                }
              />
              <Upload
                accept={AcceptedImageFormats + ",image/svg+xml"}
                beforeUpload={handleUpload}
                showUploadList={false}
              >
                <Tooltip
                  title={editorT("(支持 PNG/JPG/WEBP/SVG)")}
                  trigger={["hover", "focus"]}
                  mouseEnterDelay={0.1}
                >
                  <Button
                    size="large"
                    loading={uploading}
                    aria-description={editorT("(支持 PNG/JPG/WEBP/SVG)")}
                  >
                    <CloudUploadOutlined />
                    {editorT("上传")}
                  </Button>
                </Tooltip>
              </Upload>
            </Space.Compact>
          </div>
        </div>

        {/* 预览区域 */}
        <div className="flex justify-center bg-white p-[20px] rounded-[4px] relative mt-[10px] w-full">
          <div className="w-[200px] h-[200px] flex items-center justify-center overflow-hidden bg-white relative border border-[#d9d9d9] rounded-[2px]">
            {customImageUrl ? (
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                }}
              >
                <img
                  src={customImageUrl}
                  alt={editorT("自定义图标")}
                  className="max-w-full max-h-full object-contain block"
                  onError={() => {
                    message.error(editorT("图片加载失败，请检查URL是否有效"));
                  }}
                />
              </div>
            ) : (
              <div className="relative w-full h-full flex items-center justify-center">
                <CalendarHeartIcon
                  fill={
                    calendar.highlightIcon === "heart"
                      ? calendar.iconColor || "#ff0000"
                      : calendar.iconColor
                  }
                />
              </div>
            )}
          </div>

          {!!customImageUrl && (
            <Button
              danger
              type="primary"
              size="small"
              icon={<span>×</span>}
              className="absolute! top-[5px] right-[5px] min-w-0! w-[24px]! h-[24px]! p-0! flex! items-center justify-center rounded-[2px]!"
              onClick={() => {
                editLayerDraft((draft) => {
                  const calendar = draft.property.calendar!;

                  calendar.customImageUrl = undefined;
                  calendar.highlightIcon = "heart";
                  calendar.iconColor = "#ff0000";
                });
              }}
            />
          )}
        </div>
      </Card>

      {/* 颜色选择器 (对所有图标类型都有效) */}
      {((calendar.highlightIcon === "custom" && !!calendar.customSvgContent) ||
        calendar.highlightIcon === "heart") && (
        <div className="mt-[12px]">
          <Text className="text-[color:var(--editor-text)]">
            {editorT("图标颜色:")}{" "}
            <Text type="secondary" className="text-[12px]" style={{ color: "var(--editor-text)" }}>
              {editorT("(选择图标的颜色)")}
            </Text>
          </Text>
          <div className="mt-[8px] relative flex items-center">
            <div className="relative inline-block">
              <ColorPicker
                value={iconColor}
                onChangeComplete={async (value) => {
                  await handleColorChange(value.toHexString());
                }}
              />
            </div>
            <div className="inline-block ms-[8px] align-middle h-[40px] leading-[40px]">
              <Text className="text-[color:var(--editor-text)]">{iconColor}</Text>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
