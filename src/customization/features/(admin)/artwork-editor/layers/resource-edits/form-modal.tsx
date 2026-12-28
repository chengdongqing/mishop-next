import { useEditorT } from "@/i18n/admin/editor-client";
import { ConfigProvider, Modal } from "antd";
import { PropsWithChildren } from "react";

export default function FormModal({
  open,
  id,
  label,
  onCancel,
  children,
}: PropsWithChildren<{
  open?: boolean;
  id: number | null;
  label: string;
  onCancel: () => void;
}>) {
  const editorT = useEditorT();

  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: "#be4900",
        },
        components: {
          Form: {
            labelColor: "rgba(0,0,0,0.88)",
          },
          Radio: {
            colorText: "rgba(0,0,0,0.88)",
          },
        },
      }}
    >
      <Modal
        open={open}
        onCancel={onCancel}
        width={id ? 840 : 560}
        title={`${id ? editorT("编辑") : editorT("新增")}${label}`}
        styles={{ body: { padding: 16 } }}
        mask={{ closable: false }}
        destroyOnHidden
        footer={null}
      >
        <div className={"flex gap-x-[30px]"}>{children}</div>
      </Modal>
    </ConfigProvider>
  );
}
