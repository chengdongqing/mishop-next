import { useEditorT } from "@/i18n/admin/editor-client";
import { useLayerEdit } from "../use-layer-edit";
import { uploadFile } from "@pod/services/common";
import { IArtworkLayer } from "@pod/types/artwork";
import { AcceptedImageFormats, blobToFile } from "@pod/utils/file";
import { CloudUploadOutlined } from "@ant-design/icons";
import { App, Button, Card, ColorPicker, Input, Space, Typography, Upload } from "antd";
import { useState } from "react";
import styles from "./icon-selection.module.css";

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
      <Card className={styles.card} size="small" variant="borderless" style={{ marginTop: 16 }}>
        <div className={styles.markerSection}>
          <Text className={styles.titleText}>
            {editorT("上传自定义图标")}{" "}
            <Text
              type="secondary"
              className={styles.markerSubtitle}
              style={{ color: "var(--editor-text)" }}
            >
              {editorT("(支持 PNG/JPG/WEBP/SVG)")}
            </Text>
            :
          </Text>
          <div className={styles.uploadWrapper}>
            <Space.Compact style={{ width: "100%" }}>
              <Input
                size="large"
                value={customImageUrl || ""}
                onChange={(e) => {
                  handleUrlChange(e.target.value);
                }}
                placeholder={editorT("在此处上传或粘贴图片地址")}
                className={styles.urlInput}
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
                <Button size="large" loading={uploading}>
                  <CloudUploadOutlined />
                  {editorT("上传")}
                </Button>
              </Upload>
            </Space.Compact>
          </div>
        </div>

        {/* 预览区域 */}
        <div className={styles.previewArea}>
          <div className={styles.previewContainer}>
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
                  className={styles.customImage}
                  onError={() => {
                    message.error(editorT("图片加载失败，请检查URL是否有效"));
                  }}
                />
              </div>
            ) : (
              <div className={styles.iconWrapper}>
                <svg
                  viewBox="0 0 1024 1024"
                  width="48"
                  height="48"
                  style={{ display: "block", margin: "0 auto" }}
                >
                  <path
                    d="M529.769412 956.837647c-6.023529 0-11.806118-2.409412-16.022588-6.625882l-136.252236-136.553412c-1.807059-1.807059-177.091765-176.911059-202.270117-201.908706C101.074824 538.021647 57.524706 455.258353 49.272471 372.434824c-8.192-82.401882 20.48-160.828235 80.715294-220.762353 59.151059-58.729412 131.192471-83.365647 208.293647-71.198118 64.030118 10.059294 129.867294 45.176471 191.488 101.978353 61.620706-56.801882 127.457882-91.919059 191.427764-101.978353 77.161412-12.167529 149.202824 12.468706 208.293648 71.198118 60.295529 59.934118 88.967529 138.360471 80.775529 220.762353-8.252235 82.823529-51.802353 165.586824-126.012235 239.314823-54.814118 54.512941-335.631059 335.631059-338.522353 338.522353a22.588235 22.588235 0 0 1-15.962353 6.625882zM301.537882 127.819294c-50.416941 0-96.376471 20.239059-136.975058 60.355765-50.959059 50.296471-74.209882 113.242353-67.282824 182.151529 7.107765 71.378824 45.959529 143.721412 112.158118 209.136941 24.997647 24.696471 199.137882 197.571765 200.884706 199.318589l119.446588 118.90447c60.235294-59.934118 273.347765-271.841882 320.331294-318.223059 66.258824-65.415529 104.990118-137.758118 112.158118-209.136941 6.927059-68.909176-16.384-131.915294-67.282824-182.151529-48.790588-48.188235-105.411765-67.704471-168.056471-57.825883-59.693176 9.336471-122.398118 44.995765-181.308235 103.243295a22.528 22.528 0 0 1-31.683765 0c-58.910118-58.247529-121.615059-93.967059-181.308235-103.30353a200.824471 200.824471 0 0 0-31.081412-2.409412z"
                    fill={
                      calendar.highlightIcon === "heart"
                        ? calendar.iconColor || "#ff0000"
                        : calendar.iconColor
                    }
                  />
                </svg>
              </div>
            )}
          </div>

          {!!customImageUrl && (
            <Button
              danger
              type="primary"
              size="small"
              icon={<span>×</span>}
              className={styles.deleteButton}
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
        <div className={styles.colorSection}>
          <Text className={styles.colorText}>
            {editorT("图标颜色:")}{" "}
            <Text
              type="secondary"
              className={styles.colorHelper}
              style={{ color: "var(--editor-text)" }}
            >
              {editorT("(选择图标的颜色)")}
            </Text>
          </Text>
          <div className={styles.colorPickerWrapper}>
            <div className={styles.colorPickerContainer}>
              <ColorPicker
                value={iconColor}
                onChangeComplete={async (value) => {
                  await handleColorChange(value.toHexString());
                }}
              />
            </div>
            <div className={styles.colorDisplay}>
              <Text className={styles.colorText}>{iconColor}</Text>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
