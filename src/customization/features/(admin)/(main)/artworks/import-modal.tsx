import { importArtworkZip } from "@pod/services/artwork";
import { useAdminT } from "@/i18n/admin/client";
import { useTeeinblueJobs } from "@pod/features/standalone/imports/teeinblue-jobs";
import type { TeeinblueJobInput } from "@pod/contracts/api/imports";
import { App, Form, Input, Modal } from "antd";
import { useEffect, useRef, useState } from "react";

export default function ImportModal(props: {
  open?: boolean;
  onCancel(): void;
  onImported(): void;
}) {
  const t = useAdminT();
  const [form] = Form.useForm<Pick<TeeinblueJobInput, "sourceUrl">>();
  const [linkSubmitting, setLinkSubmitting] = useState(false);
  const [linkError, setLinkError] = useState("");
  const [zip, setZip] = useState<File>();
  const fileInput = useRef<HTMLInputElement>(null);
  const zipRequest = useRef(false);
  const enqueue = useTeeinblueJobs((state) => state.enqueue);
  const linkRequest = useRef<AbortController | null>(null);
  const { notification } = App.useApp();

  useEffect(() => {
    if (!props.open) {
      setLinkError("");
      setZip(undefined);
      if (fileInput.current) fileInput.current.value = "";
      form.resetFields();
    }
  }, [props.open, form]);
  useEffect(() => () => linkRequest.current?.abort(), []);

  function submit() {
    if (zip) void startZipImport(zip);
    else form.submit();
  }

  async function startZipImport(file: File) {
    if (zipRequest.current || linkRequest.current) return;
    zipRequest.current = true;
    setLinkSubmitting(true);
    setLinkError("");
    try {
      const status = await importArtworkZip(file);
      notification.success({
        message: t(
          status === "skipped" ? "nativeLibrary.importExists" : "nativeLibrary.archiveImported",
        ),
      });
      props.onImported();
      props.onCancel();
    } catch (error) {
      setLinkError(
        error instanceof Error && error.message ? error.message : t("nativeLibrary.archiveFailed"),
      );
    } finally {
      zipRequest.current = false;
      setLinkSubmitting(false);
    }
  }

  async function startLinkImport(values: Pick<TeeinblueJobInput, "sourceUrl">) {
    if (zip || zipRequest.current || linkRequest.current) return;
    setLinkError("");
    const controller = new AbortController();
    linkRequest.current = controller;
    setLinkSubmitting(true);
    try {
      const job = await enqueue(
        {
          sourceUrl: values.sourceUrl.trim(),
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      notification.success({
        message:
          job.status === "completed"
            ? t("nativeLibrary.importExists")
            : t("nativeLibrary.importStarted"),
        description: t("nativeLibrary.checkImport"),
      });
      props.onCancel();
    } catch (error) {
      if (!controller.signal.aborted)
        setLinkError(
          error instanceof Error
            ? error.message.slice(0, 500)
            : t("nativeLibrary.importCreateFail"),
        );
    } finally {
      if (linkRequest.current === controller) {
        linkRequest.current = null;
        setLinkSubmitting(false);
      }
    }
  }

  return (
    <Modal
      open={props.open}
      onCancel={linkSubmitting ? undefined : props.onCancel}
      closable={!linkSubmitting}
      keyboard={!linkSubmitting}
      maskClosable={false}
      title={t("nativeLibrary.importDesign")}
      width="480px"
      okText={t("nativeLibrary.startImport")}
      okButtonProps={{ loading: linkSubmitting }}
      cancelButtonProps={{ disabled: linkSubmitting }}
      onOk={submit}
    >
      <Form
        form={form}
        layout="vertical"
        size="large"
        autoComplete="off"
        disabled={linkSubmitting}
        onFinish={startLinkImport}
        style={{ marginTop: "10px" }}
      >
        <Form.Item label={t("nativeLibrary.designZip")}>
          <input
            ref={fileInput}
            type="file"
            accept=".zip,application/zip"
            aria-label={t("nativeLibrary.designZip")}
            disabled={linkSubmitting}
            onChange={(event) => setZip(event.target.files?.[0])}
          />
        </Form.Item>
        {!zip && (
          <Form.Item
            label={t("nativeLibrary.productLink")}
            name="sourceUrl"
            rules={[
              { required: true, message: t("nativeLibrary.enterProductLink") },
              {
                validator: (_, value) => {
                  if (!value) return Promise.resolve();
                  try {
                    const url = new URL(value.trim());
                    if (url.protocol === "https:" && !url.username && !url.password)
                      return Promise.resolve();
                  } catch {}
                  return Promise.reject(new Error(t("nativeLibrary.validHttps")));
                },
              },
            ]}
          >
            <Input
              aria-label={t("nativeLibrary.productLink")}
              type="url"
              autoComplete="off"
              spellCheck={false}
              placeholder={t("nativeLibrary.httpsProductLink")}
              maxLength={2048}
              onChange={() => setLinkError("")}
            />
          </Form.Item>
        )}
        {linkError && (
          <div role="alert" style={{ color: "#b42318" }}>
            {linkError}
          </div>
        )}
      </Form>
    </Modal>
  );
}
