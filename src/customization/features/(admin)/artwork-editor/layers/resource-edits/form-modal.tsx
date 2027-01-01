import { useEditorT } from "@/i18n/admin/editor-client";
import { ConfigProvider, Modal } from "antd";
import type { ReactNode } from "react";
import styles from "./form-modal.module.css";

/** Shared category editor: details and asset list have the same bounded,
 * responsive layout and semantic form theme across all resource types. */
export default function FormModal({
  open,
  id,
  label,
  onCancel,
  details,
  assets,
}: {
  open?: boolean;
  id: number | null;
  label: string;
  onCancel: () => void;
  details: ReactNode;
  assets?: ReactNode;
}) {
  const editorT = useEditorT();
  return (
    <ConfigProvider
      theme={{
        token: { colorPrimary: "#be4900" },
      }}
    >
      <Modal
        open={open}
        onCancel={onCancel}
        width={assets ? 980 : 560}
        style={{ top: 24, maxWidth: "calc(100vw - 32px)" }}
        classNames={{ body: styles.resourceBody }}
        title={`${id ? editorT("编辑") : editorT("新增")}${label}`}
        styles={{ body: { padding: 16 } }}
        mask={{ closable: false }}
        destroyOnHidden
        footer={null}
      >
        <div className={styles.resourceContent} data-resource-modal-content>
          <div className={styles.resourceGrid} data-resource-modal-layout>
            <div data-resource-modal-details>{details}</div>
            {assets && <div data-resource-modal-assets>{assets}</div>}
          </div>
        </div>
      </Modal>
    </ConfigProvider>
  );
}
