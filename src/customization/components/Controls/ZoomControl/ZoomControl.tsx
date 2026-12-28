import { EditorButton } from "@pod/components/EditorButton/EditorButton";
import { Size } from "@pod/types/common";
import { ACTION_KEY } from "@pod/utils/common";
import { ZoomInOutlined } from "@ant-design/icons";
import { useLatest } from "ahooks";
import { Dropdown } from "antd";
import { memo, useEffect, useMemo, useState } from "react";

interface ZoomControlProps {
  zoom: number;
  artworkSize?: Size | null;
  containerSize?: Size | null;

  onChange(zoom: number): void;
}

const maxZoom = 5;

export const ZoomControl = memo(function ZoomControl({
  zoom,
  artworkSize,
  containerSize,
  onChange,
}: ZoomControlProps) {
  const artworkSizeRef = useLatest(artworkSize);
  const containerSizeRef = useLatest(containerSize);
  const [open, setOpen] = useState(false);

  const options = useMemo(() => {
    return getZooms((value) => {
      if (artworkSizeRef.current && containerSizeRef.current) {
        const newZoom =
          value !== 0
            ? value / 100
            : Math.min(
                (containerSizeRef.current.width * 0.8) / artworkSizeRef.current.width,
                maxZoom,
              );
        onChange(newZoom);
      }
    });
  }, []);

  useKeyboardControl({
    zoom,
    options,
    artworkSize,
    containerSize,
    onChange,
  });

  return (
    <Dropdown
      menu={{
        items: options,
      }}
      trigger={["click"]}
      open={open}
      onOpenChange={setOpen}
      styles={{ root: { width: "max-content" } }}
    >
      <span style={{ display: "inline-flex" }}>
        <EditorButton
          title={`缩放 (${ACTION_KEY}+/-)`}
          aria-label={`当前缩放 ${Math.round(zoom * 100)}%`}
          aria-expanded={open}
          small
        >
          <ZoomInOutlined /> {Math.round(zoom * 100)}%
        </EditorButton>
      </span>
    </Dropdown>
  );
});

function getZooms(onClick: (zoom: number) => void) {
  return [0, 500, 250, 200, 150, 120, 100, 75, 50, 33, 25, 10, 5].map((item) => ({
    key: item,
    label: item !== 0 ? `${item}%` : `自适应(${ACTION_KEY}+0)`,
    onClick() {
      onClick(item);
    },
  }));
}

function useKeyboardControl({
  zoom,
  options,
  artworkSize,
  containerSize,
  onChange,
}: {
  zoom: number;
  options: { key: number }[];
  artworkSize?: Size | null;
  containerSize?: Size | null;
  onChange(zoom: number): void;
}) {
  const zoomRef = useLatest(zoom);
  const artworkSizeRef = useLatest(artworkSize);
  const containerSizeRef = useLatest(containerSize);

  /**
   * 缩小
   */
  function zoomIn() {
    const key = Array.from(options)
      .reverse()
      .find((item) => {
        return item.key && item.key > zoomRef.current * 100;
      })?.key;
    if (key) {
      onChange(key / 100);
    }
  }

  /**
   * 缩小
   */
  function zoomOut() {
    const key = options.find((item) => {
      return item.key && item.key < zoomRef.current * 100;
    })?.key;
    if (key) {
      onChange(key / 100);
    }
  }

  /**
   * 键盘+/-控制
   */
  function handleKeydown(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey) {
      if (e.key === "=" || e.key === "+") {
        e.preventDefault();
        zoomIn();
      } else if (e.key === "-") {
        e.preventDefault();
        zoomOut();
      } else if (e.key === "0") {
        e.preventDefault();

        // 自适应
        onChange(
          Math.min(
            (containerSizeRef.current!.width * 0.8) / artworkSizeRef.current!.width,
            maxZoom,
          ),
        );
      }
    }
  }

  /**
   * 鼠标滚轮控制
   */
  function handleMouseWheel(e: WheelEvent) {
    if (!e.metaKey && !e.ctrlKey) return;
    e.preventDefault();

    if (e.deltaY < 0) {
      zoomIn();
    } else {
      zoomOut();
    }
  }

  useEffect(() => {
    document.addEventListener("keydown", handleKeydown);
    document.addEventListener("wheel", handleMouseWheel, { passive: false });

    return () => {
      document.removeEventListener("keydown", handleKeydown);
      document.removeEventListener("wheel", handleMouseWheel);
    };
  }, []);
}
