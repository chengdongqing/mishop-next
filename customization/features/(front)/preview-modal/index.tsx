import { useFormContext } from "@pod/contexts/front/FormContext";
import { useFrontContext } from "@pod/contexts/front/FrontContext";
import { useImageSize } from "@pod/hooks/useImageSize";
import { useIsMobile } from "@pod/hooks/useMobile";
import { adjustImageSize } from "@pod/utils/document";
import { Button, Modal, Spin } from "antd";
import classNames from "classnames";
import { useMemo } from "react";
import styles from "./styles.module.css";

interface PreviewModalProps {
  open?: boolean;
  previewUrl: string | null;
  unavailable: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export default function PreviewModal(props: PreviewModalProps) {
  const { open, previewUrl, unavailable, onCancel, onConfirm } = props;
  const { langData, direction } = useFormContext();
  const { openByDrawer, previewOnly } = useFrontContext();
  const isMobile = useIsMobile();

  const loading = !previewUrl;
  const size = useImageSize(previewUrl);

  const adjustedSize = useMemo(() => {
    return size ? adjustImageSize(size.width, size.height) : size;
  }, [size]);

  return (
    <Modal
      open={open}
      footer={null}
      maskClosable={false}
      width={
        size && adjustedSize ? Math.max(Math.min(size.width, adjustedSize.width), 400) : undefined
      }
      className={classNames(
        styles.PreviewModal,
        isMobile && styles.mobile,
        direction === "rtl" && styles.rtlPreviewModal,
      )}
      onCancel={onCancel}
    >
      <Spin spinning={loading}>
        <div
          style={{
            display: "block",
            minHeight: loading ? "30vh" : undefined,
          }}
        >
          {previewUrl && <img src={previewUrl} alt={""} className={styles.previewImage} />}
        </div>
      </Spin>
      {!loading && (
        <div className={styles.footer}>
          <Button className={classNames(styles.btn, styles.close)} onClick={onCancel}>
            {langData?.translate.close_preview ?? "Close Preview"}
          </Button>
          {!previewOnly && !unavailable && !openByDrawer && (
            <Button
              type={"primary"}
              disabled={window.imageUploading}
              className={classNames(styles.btn, styles.primary)}
              onClick={onConfirm}
            >
              {langData?.translate.add_to_cart ?? "Add to Cart"}
            </Button>
          )}
        </div>
      )}
    </Modal>
  );
}
