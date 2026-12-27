import { useEditorT } from "@/i18n/admin/editor-client";
const BottomSvg = "/pod-assets/toolbar/bottom.svg";
const CenterSvg = "/pod-assets/toolbar/center.svg";
const LeftSvg = "/pod-assets/toolbar/left.svg";
const MiddleSvg = "/pod-assets/toolbar/middle.svg";
const RightSvg = "/pod-assets/toolbar/right.svg";
const TopSvg = "/pod-assets/toolbar/top.svg";
import { EditorButton, EditorPopover } from "@pod/components";
import {
  selectArtworkSize,
  selectCurrentLayer,
  useEditorApi,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import { useLayerEdit } from "../../layers/use-layer-edit";
import { AlignTypes } from "@pod/enums/layer";
import { IArtworkLayer } from "@pod/types/artwork";
import { Size } from "@pod/types/common";
import { calculateCosSinValues } from "@pod/utils/geometry";
import { EventEmitter } from "ahooks/lib/useEventEmitter";
import { Button, Col, Row } from "antd";
import { memo, useMemo } from "react";
import { toolbarClasses as styles } from "../toolbar-classes";

interface AlignmentItem {
  label: string;
  icon: string;
  onClick: () => void;
}

const AlignControl = memo(function AlignControl() {
  const editorT = useEditorT();

  const alignment = useAlignment();

  const alignments: AlignmentItem[] = [
    {
      label: editorT("顶部对齐"),
      icon: TopSvg,
      onClick: () => alignment.alignTop(),
    },
    {
      label: editorT("水平居中"),
      icon: CenterSvg,
      onClick: () => alignment.alignHorizontalCenter(),
    },
    {
      label: editorT("底部对齐"),
      icon: BottomSvg,
      onClick: () => alignment.alignBottom(),
    },
    {
      label: editorT("左边对齐"),
      icon: LeftSvg,
      onClick: () => alignment.alignLeft(),
    },
    {
      label: editorT("垂直居中"),
      icon: MiddleSvg,
      onClick: () => alignment.alignVerticalCenter(),
    },
    {
      label: editorT("右边对齐"),
      icon: RightSvg,
      onClick: () => alignment.alignRight(),
    },
  ];

  return (
    <EditorPopover
      content={
        <Row style={{ width: "320px" }}>
          {alignments.map(({ icon, label, onClick }) => (
            <Col key={label} span={8} className={styles.alignOptionCell}>
              <Button type="text" className={styles.alignOption} title={label} onClick={onClick}>
                <span
                  aria-hidden="true"
                  className={styles.alignIcon}
                  style={{ maskImage: `url(${icon})`, WebkitMaskImage: `url(${icon})` }}
                />
                <span className={styles.alignOptionLabel}>{label}</span>
              </Button>
            </Col>
          ))}
        </Row>
      }
    >
      <EditorButton>{editorT("对齐")}</EditorButton>
    </EditorPopover>
  );
});

export default AlignControl;

interface Alignment {
  /**
   * 顶部对齐
   */
  alignTop: () => void;

  /**
   * 底部对齐
   */
  alignBottom: () => void;

  /**
   * 左对齐
   */
  alignLeft: () => void;

  /**
   * 右对齐
   */
  alignRight: () => void;

  /**
   * 垂直对齐
   */
  alignVerticalCenter: () => void;

  /**
   * 水平对齐
   */
  alignHorizontalCenter: () => void;
}

function useAlignment(): Alignment {
  const api = useEditorApi();
  const edit = useLayerEdit();
  return useMemo(() => {
    const command = (method: keyof Alignment) => () => {
      const state = api.getState();
      const artworkSize = selectArtworkSize(state);
      const layer = selectCurrentLayer(state) ?? undefined;
      const alignEvent$ = state.alignEvent$;
      if (!artworkSize) return;
      if (!layer || layer.type === "group") {
        new AlignmentImpl(layer, artworkSize, alignEvent$)[method]();
      } else {
        edit((draft) => new AlignmentImpl(draft, artworkSize, alignEvent$)[method]());
      }
    };
    return {
      alignTop: command("alignTop"),
      alignBottom: command("alignBottom"),
      alignLeft: command("alignLeft"),
      alignRight: command("alignRight"),
      alignHorizontalCenter: command("alignHorizontalCenter"),
      alignVerticalCenter: command("alignVerticalCenter"),
    };
  }, [api, edit]);
}

class AlignmentImpl implements Alignment {
  constructor(
    private layer: IArtworkLayer | undefined,
    private artworkSize: Size,
    private eventEmitter: EventEmitter<AlignTypes>,
  ) {}

  private get tools() {
    return this.layer!.tools;
  }

  /**
   * 如果当前图层为 group 类型，则直接触发对应的事件，并返回 true。
   * 在各对齐方法中可使用此方法进行早期返回，避免重复判断。
   */
  private isGroupLayer(alignType: AlignTypes) {
    if (!this.layer || this.layer.type === "group") {
      this.eventEmitter.emit(alignType);
      return true;
    }
    return false;
  }

  /**
   * 旋转点 (x, y) 并返回旋转后的坐标
   */
  private rotatePoint(x: number, y: number, cosTheta: number, sinTheta: number) {
    return {
      x: x * cosTheta - y * sinTheta,
      y: x * sinTheta + y * cosTheta,
    };
  }

  /**
   * 计算旋转后的矩形尺寸
   */
  private calculateRotatedBoundingRect(
    width: number = this.tools.width,
    height: number = this.tools.height,
    angle: number = this.tools.angle,
  ) {
    const { cosTheta, sinTheta } = calculateCosSinValues(angle);
    const rotatedWidth = Math.abs(width * cosTheta) + Math.abs(height * sinTheta);
    const rotatedHeight = Math.abs(width * sinTheta) + Math.abs(height * cosTheta);
    return { rotatedWidth, rotatedHeight };
  }

  alignTop() {
    if (this.isGroupLayer(AlignTypes.TOP)) return;

    const { tools } = this;
    const { rotatedHeight } = this.calculateRotatedBoundingRect();

    if (tools.originY === "center") {
      if (tools.textAlign === "left" || tools.textAlign === "right") {
        const { cosTheta, sinTheta } = calculateCosSinValues(tools.angle);
        // 计算局部坐标中顶部两个点的 y 坐标：
        // 对于左对齐/右对齐，顶部点分别为 (0, -height/2) 和 (xOffset, -height/2)
        const yTopLeft = (-tools.height / 2) * cosTheta;
        const xOffset = tools.textAlign === "left" ? tools.width : -tools.width;
        const yTopRight = xOffset * sinTheta + (-tools.height / 2) * cosTheta;
        const minY = Math.min(yTopLeft, yTopRight);
        tools.top = -minY;
      } else {
        tools.top = rotatedHeight / 2;
      }
    } else {
      tools.top = rotatedHeight / 2 - tools.height / 2;
    }
  }

  alignBottom() {
    if (this.isGroupLayer(AlignTypes.BOTTOM)) return;

    const {
      tools,
      artworkSize: { height },
    } = this;
    const { rotatedHeight } = this.calculateRotatedBoundingRect();

    if (tools.originY === "center") {
      if (tools.textAlign === "left" || tools.textAlign === "right") {
        const { cosTheta, sinTheta } = calculateCosSinValues(tools.angle);
        // 计算局部坐标中底部两个点的 y 坐标：
        // 对于左对齐/右对齐，底部点分别为 (0, height/2) 和 (xOffset, height/2)
        const yBottomLeft = (tools.height / 2) * cosTheta;
        const xOffset = tools.textAlign === "left" ? tools.width : -tools.width;
        const yBottomRight = xOffset * sinTheta + (tools.height / 2) * cosTheta;
        const maxY = Math.max(yBottomLeft, yBottomRight);
        tools.top = height - maxY;
      } else {
        tools.top = height - rotatedHeight / 2;
      }
    } else {
      tools.top = height - (rotatedHeight / 2 + tools.height / 2);
    }
  }

  alignLeft() {
    if (this.isGroupLayer(AlignTypes.LEFT)) return;

    const { tools } = this;
    const { rotatedWidth } = this.calculateRotatedBoundingRect();

    if (tools.originX === "center") {
      const { cosTheta, sinTheta } = calculateCosSinValues(tools.angle);
      let leftBoundary: number;
      if (tools.textAlign === "left") {
        // 锚点在左侧，局部坐标中左侧边界点为 (0, -height/2) 与 (0, height/2)
        const x1 = this.rotatePoint(0, -tools.height / 2, cosTheta, sinTheta).x;
        const x2 = this.rotatePoint(0, tools.height / 2, cosTheta, sinTheta).x;
        leftBoundary = Math.min(x1, x2);
        tools.left = -leftBoundary;
      } else if (tools.textAlign === "right") {
        // 锚点在右侧，局部坐标中左侧边界点为 (-width, -height/2) 与 (-width, height/2)
        const x1 = this.rotatePoint(-tools.width, -tools.height / 2, cosTheta, sinTheta).x;
        const x2 = this.rotatePoint(-tools.width, tools.height / 2, cosTheta, sinTheta).x;
        leftBoundary = Math.min(x1, x2);
        tools.left = -leftBoundary;
      } else {
        tools.left = rotatedWidth / 2;
      }
    } else {
      tools.left = rotatedWidth / 2 - tools.width / 2;
    }
  }

  alignRight() {
    if (this.isGroupLayer(AlignTypes.RIGHT)) return;

    const {
      tools,
      artworkSize: { width },
    } = this;
    const { rotatedWidth } = this.calculateRotatedBoundingRect();

    if (tools.originX === "center") {
      const { cosTheta, sinTheta } = calculateCosSinValues(tools.angle);
      let rightBoundary: number;
      if (tools.textAlign === "left") {
        // 锚点在左侧，局部坐标中右侧边界点为 (width, -height/2) 与 (width, height/2)
        const x1 = this.rotatePoint(tools.width, -tools.height / 2, cosTheta, sinTheta).x;
        const x2 = this.rotatePoint(tools.width, tools.height / 2, cosTheta, sinTheta).x;
        rightBoundary = Math.max(x1, x2);
        tools.left = width - rightBoundary;
      } else if (tools.textAlign === "right") {
        // 锚点在右侧，局部坐标中右侧边界点为 (0, -height/2) 与 (0, height/2)
        const x1 = this.rotatePoint(0, -tools.height / 2, cosTheta, sinTheta).x;
        const x2 = this.rotatePoint(0, tools.height / 2, cosTheta, sinTheta).x;
        rightBoundary = Math.max(x1, x2);
        tools.left = width - rightBoundary;
      } else {
        tools.left = width - rotatedWidth / 2;
      }
    } else {
      tools.left = width - (rotatedWidth / 2 + tools.width / 2);
    }
  }

  alignVerticalCenter() {
    if (this.isGroupLayer(AlignTypes.VERTICAL)) return;

    const {
      tools,
      artworkSize: { height },
    } = this;
    if (tools.originY === "center") {
      if (tools.textAlign !== "left" && tools.textAlign !== "right") {
        tools.top = height / 2;
      } else {
        const centerOffsetY = this.getRotatedCenterOffset("y");
        tools.top = height / 2 - centerOffsetY;
      }
    } else {
      tools.top = height / 2 - tools.height / 2;
    }
  }

  alignHorizontalCenter() {
    if (this.isGroupLayer(AlignTypes.HORIZONTAL)) return;

    const {
      tools,
      artworkSize: { width },
    } = this;
    if (tools.originX === "center") {
      if (tools.textAlign !== "left" && tools.textAlign !== "right") {
        tools.left = width / 2;
      } else {
        const centerOffsetX = this.getRotatedCenterOffset("x");
        tools.left = width / 2 - centerOffsetX;
      }
    } else {
      tools.left = width / 2 - tools.width / 2;
    }
  }

  /**
   * 根据指定轴（'x' 或 'y'），计算旋转后包围盒在该轴方向的中心偏移。
   * 计算方式为：取该轴上四个角（依据不同文本锚点）的最小值与最大值的平均值。
   */
  private getRotatedCenterOffset(axis: "x" | "y"): number {
    const { tools } = this;
    const { cosTheta, sinTheta } = calculateCosSinValues(tools.angle);
    let values: number[];

    // 根据不同的 textAlign，确定局部坐标系下四个角的坐标
    if (axis === "y") {
      if (tools.textAlign === "left") {
        // 左对齐：局部坐标点为 (0, -h/2), (0, h/2), (w, -h/2), (w, h/2)
        values = [
          this.rotatePoint(0, -tools.height / 2, cosTheta, sinTheta).y,
          this.rotatePoint(0, tools.height / 2, cosTheta, sinTheta).y,
          this.rotatePoint(tools.width, -tools.height / 2, cosTheta, sinTheta).y,
          this.rotatePoint(tools.width, tools.height / 2, cosTheta, sinTheta).y,
        ];
      } else if (tools.textAlign === "right") {
        // 右对齐：局部坐标点为 (0, -h/2), (0, h/2), (-w, -h/2), (-w, h/2)
        values = [
          this.rotatePoint(0, -tools.height / 2, cosTheta, sinTheta).y,
          this.rotatePoint(0, tools.height / 2, cosTheta, sinTheta).y,
          this.rotatePoint(-tools.width, -tools.height / 2, cosTheta, sinTheta).y,
          this.rotatePoint(-tools.width, tools.height / 2, cosTheta, sinTheta).y,
        ];
      } else {
        // 中心对齐：局部坐标点为 (-w/2, -h/2), (-w/2, h/2), (w/2, -h/2), (w/2, h/2)
        values = [
          this.rotatePoint(-tools.width / 2, -tools.height / 2, cosTheta, sinTheta).y,
          this.rotatePoint(-tools.width / 2, tools.height / 2, cosTheta, sinTheta).y,
          this.rotatePoint(tools.width / 2, -tools.height / 2, cosTheta, sinTheta).y,
          this.rotatePoint(tools.width / 2, tools.height / 2, cosTheta, sinTheta).y,
        ];
      }
    } else {
      // axis === 'x'
      if (tools.textAlign === "left") {
        values = [
          this.rotatePoint(0, -tools.height / 2, cosTheta, sinTheta).x,
          this.rotatePoint(0, tools.height / 2, cosTheta, sinTheta).x,
          this.rotatePoint(tools.width, -tools.height / 2, cosTheta, sinTheta).x,
          this.rotatePoint(tools.width, tools.height / 2, cosTheta, sinTheta).x,
        ];
      } else if (tools.textAlign === "right") {
        values = [
          this.rotatePoint(0, -tools.height / 2, cosTheta, sinTheta).x,
          this.rotatePoint(0, tools.height / 2, cosTheta, sinTheta).x,
          this.rotatePoint(-tools.width, -tools.height / 2, cosTheta, sinTheta).x,
          this.rotatePoint(-tools.width, tools.height / 2, cosTheta, sinTheta).x,
        ];
      } else {
        values = [
          this.rotatePoint(-tools.width / 2, -tools.height / 2, cosTheta, sinTheta).x,
          this.rotatePoint(-tools.width / 2, tools.height / 2, cosTheta, sinTheta).x,
          this.rotatePoint(tools.width / 2, -tools.height / 2, cosTheta, sinTheta).x,
          this.rotatePoint(tools.width / 2, tools.height / 2, cosTheta, sinTheta).x,
        ];
      }
    }
    return (Math.min(...values) + Math.max(...values)) / 2;
  }
}
