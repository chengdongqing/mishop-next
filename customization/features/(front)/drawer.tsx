import CampaignMockup from "@pod/components/CampaignMockup/CampaignMockup1";
import { useFrontContext } from "@pod/contexts/front/FrontContext";
import { useIsMobile } from "@pod/hooks/useMobile";
import { Size } from "@pod/types/common";
import { isDebugMode } from "@pod/utils/common";
import { loadImage } from "@pod/utils/file";
import { CloseCircleFilled } from "@ant-design/icons";
import { useMemoizedFn, useSize, useThrottleEffect, useThrottleFn, useToggle } from "ahooks";
import { Button, ConfigProvider, Drawer } from "antd";
import classNames from "classnames";
import { memo, useEffect, useRef, useState, useTransition } from "react";
import PodForm, { handleFormFailed } from "./pod-form";
import ThumbnailWindow from "./thumbnail-window";

export default function PodDrawer() {
  const { langData, restoreImageIfNeed } = useFrontContext();
  const [open, { toggle: toggleOpen }] = useToggle();

  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: window.phpData ? "#000" : "#0d268f",
        },
      }}
    >
      <Button
        size={"large"}
        type={"primary"}
        style={{
          height: "45px",
          fontWeight: "bold",
          textTransform: "uppercase",
          ...(isDebugMode
            ? { width: "300px", display: "block", marginInline: "auto" }
            : { width: "100%" }),
        }}
        onClick={() => {
          toggleOpen();
          restoreImageIfNeed();
        }}
      >
        {langData?.translate.start_customize ?? "Start Customize"}
      </Button>

      <FormDrawer open={open} onClose={toggleOpen} />
    </ConfigProvider>
  );
}

function FormDrawer({ open, onClose }: { open?: boolean; onClose: () => void }) {
  return (
    <Drawer
      open={open}
      classNames={{
        wrapper: open ? undefined : "ant-drawer-content-wrapper-hidden",
      }}
      forceRender
      width={"auto"}
      maskClosable={false}
      drawerRender={() => <DrawerContent onClose={onClose} />}
      onClose={onClose}
    />
  );
}

const DrawerContent = memo(({ onClose }: { onClose: () => void }) => {
  const isMobile = useIsMobile();

  return (
    <div className="pointer-events-auto flex h-full bg-white [--color-primary:#000]">
      {!isMobile && <PreviewPanel />}
      <CustomizationPanel onClose={onClose} />
    </div>
  );
});
DrawerContent.displayName = "DrawerContent";

function PreviewPanel() {
  const { langData } = useFrontContext();

  return (
    <div className="flex max-w-[508px] items-center px-[54px] [background:linear-gradient(180deg,#e7ebf1_0%,#fafbfc_50%,#e7ebf1_100%)]">
      <div>
        <PreviewBox />
        <div className="pb-3 text-center font-semibold text-[#6b7280]">
          {langData?.translate.preview ?? "Preview"}
        </div>
      </div>
    </div>
  );
}

function PreviewBox() {
  const { currentImage, artwork } = useFrontContext();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const containerSize = useSize(containerRef);

  const [size, setSize] = useState<Size | null>(null);
  useThrottleEffect(
    () => {
      if (!currentImage || !containerSize?.width) return;

      loadImage(currentImage.image_url).then((img) => {
        const scale =
          img.width > img.height
            ? containerSize.width / img.width
            : containerSize.height / img.height;

        setSize({
          width: img.width * scale,
          height: img.height * scale,
        });
      });
    },
    [currentImage, containerSize],
    { leading: true, wait: 200 },
  );

  if (!currentImage || !artwork) {
    return null;
  }

  return (
    <div
      className="flex aspect-square h-auto w-[400px] items-center justify-center overflow-hidden rounded-lg border border-[#e5e7eb] bg-white [@media(max-width:768px)]:w-full"
      ref={containerRef}
    >
      <div style={{ ...size }}>
        <img
          alt={""}
          draggable={false}
          className="size-full cursor-default"
          src={currentImage?.image_url}
          style={{ backgroundColor: currentImage.background_color }}
        />
        {containerSize && (
          <CampaignMockup
            image={currentImage}
            containerSize={containerSize}
            defaultArtworkId={artwork.id}
          />
        )}
      </div>
    </div>
  );
}

function CustomizationPanel({ onClose }: { onClose: () => void }) {
  const { containerRef, handleScroll, isAtTop, isAtBottom } = useIsScrollAtEnds();
  const [isPending, startTransition] = useTransition();
  const isMobile = useIsMobile();
  const {
    showPreviewWindow,
    currentImage,
    currentImageId,
    artworks,
    images,
    previewButtonRef,
    form,
    langData,
    unavailable,
  } = useFrontContext();

  const handleAddToCart = useMemoizedFn(async () => {
    try {
      await form.validateFields();

      startTransition(async () => {
        await new Promise<void>((resolve) => {
          if (!window.requestAddToCart) {
            resolve();
          } else {
            window.requestAddToCart?.({
              onSuccess() {
                onClose();
                resolve();
              },
              onFail: resolve,
            });
          }
        });
      });
    } catch (e) {
      handleFormFailed(e);
    }
  });

  useEffect(() => {
    window.drawerAddToCart = handleAddToCart;

    return () => {
      delete window.drawerAddToCart;
    };
  }, [handleAddToCart]);

  return (
    <div className="flex w-[552px] flex-col overflow-hidden">
      <header
        className={classNames(
          "flex h-[68px] items-center justify-center border-b [@media(max-width:768px)]:h-12",
          isAtTop ? "border-transparent" : "border-[#e5e7eb]",
        )}
      >
        <div className="invisible text-[16px] font-black [@media(max-width:768px)]:visible">
          {langData?.translate.customization ?? "Customization"}
        </div>
        <button
          disabled={isPending}
          className={classNames(
            "group absolute! top-0 right-0 flex h-full w-14 items-center justify-center bg-transparent",
            isPending ? "cursor-progress" : "cursor-pointer",
          )}
          onClick={onClose}
        >
          <CloseCircleFilled className="text-[19px] text-[#d1d5db] group-hover:text-[#9ca3af]" />
        </button>
      </header>

      <main
        ref={containerRef}
        className="flex-1 overflow-y-auto px-20 [@media(max-width:768px)]:px-6"
        onScroll={handleScroll}
      >
        <div className="pb-8 text-[32px] font-black [@media(max-width:768px)]:hidden">
          {langData?.translate.customization ?? "Customization"}
        </div>
        {isMobile && (
          <div className="pb-6">
            <div className="mb-2 text-[14px] font-medium">
              {langData?.translate.preview ?? "Preview"}
            </div>
            <PreviewBox />
          </div>
        )}
        {/*<SkuSelect />*/}
        <PodForm />
      </main>
      <footer
        className={classNames(
          "border-t px-20 py-6 [@media(max-width:768px)]:px-6 [@media(max-width:768px)]:py-4",
          isAtBottom ? "border-transparent" : "border-[#e5e7eb]",
        )}
      >
        <Button
          size={"large"}
          type={"primary"}
          loading={isPending}
          disabled={unavailable}
          className={classNames(
            "h-11! w-full! rounded-lg! font-bold! uppercase!",
            unavailable && "bg-[var(--color-primary)]! text-white! opacity-50!",
          )}
          onClick={handleAddToCart}
        >
          {unavailable
            ? (langData?.translate.unavailable ?? "Unavailable")
            : (langData?.translate.add_to_cart ?? "Add To Cart")}
        </Button>
      </footer>

      {/* 悬浮小窗 */}
      {showPreviewWindow && (
        <ThumbnailWindow
          currentImage={currentImage!}
          imageId={currentImageId!}
          artwork={artworks[0]}
          images={images}
          containerRef={containerRef}
          onClick={() => {
            previewButtonRef.current?.preview();
          }}
        />
      )}
    </div>
  );
}

export function useIsScrollAtEnds() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isAtBottom, setIsAtBottom] = useState(false);
  const [isAtTop, setIsAtTop] = useState(true);

  /**
   * 根据滚动位置处理头部和底部边框显示逻辑
   */
  const { run: handleScroll } = useThrottleFn(
    () => {
      const { scrollTop, scrollHeight, clientHeight } = containerRef.current!;

      // 判断是否滚动到底部
      if (scrollTop + clientHeight === scrollHeight) {
        setIsAtBottom(true);
      } else {
        setIsAtBottom(false);
      }

      // 判断是否滚动到顶部
      if (scrollTop === 0) {
        setIsAtTop(true);
      } else {
        setIsAtTop(false);
      }
    },
    { leading: true, wait: 200 },
  );
  const containerSize = useSize(containerRef);
  useEffect(handleScroll, [containerSize]);

  return {
    containerRef,
    handleScroll,
    isAtBottom,
    isAtTop,
  };
}
