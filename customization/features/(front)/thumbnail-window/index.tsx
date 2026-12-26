import { CampaignMockup } from "@pod/components";
import { useScrollVisible, useTouchEvents, useWindowSize } from "@pod/hooks/front";
import { IArtwork } from "@pod/types/artwork";
import { ICampaignProductImage } from "@pod/types/campaign";
import { NullableRef } from "@pod/types/common";
import { LeftOutlined, RightOutlined } from "@ant-design/icons";
import classNames from "classnames";
import { useRef } from "react";
import styles from "./styles.module.css";

interface ThumbnailWindowProps {
  currentImage: ICampaignProductImage;
  imageId: number;
  artwork: IArtwork | null;
  images: ICampaignProductImage[];
  containerRef?: NullableRef<HTMLElement>;
  onClick: () => void;
}

export default function ThumbnailWindow(props: ThumbnailWindowProps) {
  const { currentImage } = props;
  const imageUrl = currentImage.image_url;
  const containerRef = useRef<HTMLDivElement | null>(null);

  const windowSize = useWindowSize(imageUrl);
  const { sticky, position, handleTouchStart, handleTouchMove, handleTouchEnd, handleExpand } =
    useTouchEvents(containerRef, windowSize);
  const visible = useScrollVisible(props.containerRef);

  return (
    <div
      hidden={!visible}
      ref={containerRef}
      className={classNames(
        styles.MockupThumbnail,
        "fixed! right-2.5 top-2.5 z-[200] overflow-hidden bg-white shadow-[0_3px_10px_rgba(0,0,0,0.2)] will-change-transform",
        sticky ? "rounded-[6px]" : "rounded-[3px]",
      )}
      style={{
        ...windowSize,
        touchAction: "none",
        transform: `translate(${position.x}px,${position.y}px)`,
      }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      role="group"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          e.stopPropagation();
          e.currentTarget.click();
        }
      }}
      onClick={(e) => {
        e.stopPropagation();
        props.onClick();
      }}
    >
      {/* 商品底图 */}
      <img
        src={imageUrl}
        alt={"mockup-thumbnail"}
        className="size-full object-scale-down"
        style={{
          backgroundColor: currentImage.background_color,
        }}
      />
      {/* 动态图层 */}
      <CampaignMockup {...props} containerSize={windowSize} />

      {/* 蒙层 */}
      {sticky && (
        <div
          className={classNames(
            "absolute! top-0 z-[100] flex h-full w-5 items-center justify-center bg-[#444] text-[14px] text-white",
            sticky === "left" ? "right-0" : "left-0",
          )}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault();
              e.stopPropagation();
              e.currentTarget.click();
            }
          }}
          onClick={handleExpand}
        >
          {sticky === "right" ? <LeftOutlined /> : <RightOutlined />}
        </div>
      )}
    </div>
  );
}
