import { BoundingRect } from "@pod/types/common";
import { Row, Space } from "antd";
import toolbarSvgIcons from "@/components/icons/customization/reposition-toolbar";

export default function Toolbar({
  rect,
  step = 3,
  scaleFactor = 1.1,
  onChange,
}: {
  rect: BoundingRect;
  step?: number;
  scaleFactor?: number;
  onChange: (rect: BoundingRect) => void;
}) {
  const handleAction = (action: () => BoundingRect) => onChange(action());

  const actions = [
    {
      icon: toolbarSvgIcons.zoomOut,
      action: () => scaleRect(rect, 1 / scaleFactor),
    },
    {
      icon: toolbarSvgIcons.zoomIn,
      action: () => scaleRect(rect, scaleFactor),
    },
    { icon: toolbarSvgIcons.rotateLeft, action: () => rotateRect(rect, -step) },
    { icon: toolbarSvgIcons.rotateRight, action: () => rotateRect(rect, step) },
    { icon: toolbarSvgIcons.moveLeft, action: () => moveRect(rect, -step, 0) },
    { icon: toolbarSvgIcons.moveRight, action: () => moveRect(rect, step, 0) },
    { icon: toolbarSvgIcons.moveUp, action: () => moveRect(rect, 0, -step) },
    { icon: toolbarSvgIcons.moveDown, action: () => moveRect(rect, 0, step) },
  ];

  return (
    <Row justify={"center"} className="mt-2.5 mb-5">
      <Space size={5}>
        {actions.map(({ icon, action }, index) => (
          <button
            className="flex size-9 cursor-pointer items-center justify-center rounded-full bg-[#444] text-[#ddd] shadow-[0_-1px_3px_0_rgba(0,0,0,0.15)] transition-all duration-200 hover:bg-[#222] hover:text-white [&_svg]:size-[18px] [&_svg]:fill-current"
            onClick={() => {
              handleAction(action);
            }}
            onTouchEnd={(e) => {
              e.preventDefault();
              handleAction(action);
            }}
            key={index}
          >
            {icon}
          </button>
        ))}
      </Space>
    </Row>
  );
}

function scaleRect(rect: BoundingRect, factor: number) {
  const newWidth = rect.width * factor;
  const newHeight = rect.height * factor;
  const deltaX = (rect.width - newWidth) / 2;
  const deltaY = (rect.height - newHeight) / 2;
  return {
    ...rect,
    width: newWidth,
    height: newHeight,
    left: rect.left + deltaX,
    top: rect.top + deltaY,
  };
}

function rotateRect(rect: BoundingRect, angleChange: number) {
  let newAngle = rect.angle + angleChange;
  if (newAngle > 180) newAngle = -180 - (180 - newAngle);
  if (newAngle < -180) newAngle = 180 - (-180 - newAngle);
  return { ...rect, angle: newAngle };
}

function moveRect(rect: BoundingRect, deltaX: number, deltaY: number) {
  return { ...rect, left: rect.left + deltaX, top: rect.top + deltaY };
}
