import { importArtworkZip } from "@pod/services/artwork";
import { useAdminT } from "@/i18n/admin/client";
import { useEditorT } from "@/i18n/admin/editor-client";
import SegmentedControl from "@/components/ui/segmented-control";
import { maxDesignArchiveBytes, maxDesignArchiveMiB } from "@pod/contracts/api/design-archive";
import { ArrowUpTrayIcon } from "@heroicons/react/24/outline";
import styles from "./import-modal.module.css";
import { useTeeinblueJobs } from "@pod/features/standalone/imports/teeinblue-jobs";
import type { TeeinblueJobInput } from "@pod/contracts/api/imports";
import { App, Form, Input, Modal, Radio, Upload } from "antd";
import { useEffect, useRef, useState } from "react";

export default function ImportModal(props: {
  open?: boolean;
  onCancel(): void;
  onImported(): void;
}) {
  const t = useAdminT(),
    editorT = useEditorT();
  const [form] = Form.useForm<Pick<TeeinblueJobInput, "sourceUrl">>();
  const [linkSubmitting, setLinkSubmitting] = useState(false);
  const [linkError, setLinkError] = useState("");
  const [mode, setMode] = useState<"zip" | "link">("link");
  const [zip, setZip] = useState<File>();
  const sourceUrl = Form.useWatch("sourceUrl", form);
  const zipRequest = useRef(false);
  const enqueue = useTeeinblueJobs((state) => state.enqueue);
  const linkRequest = useRef<AbortController | null>(null);
  const { notification } = App.useApp();

  useEffect(() => () => linkRequest.current?.abort(), []);

  function submit() {
    if (linkSubmitting || zipRequest.current || linkRequest.current) return;
    if (mode === "zip") {
      if (zip) void startZipImport(zip);
    } else form.submit();
  }
  function chooseZip(file: File, count: number) {
    if (linkSubmitting) return Upload.LIST_IGNORE;
    setLinkError("");
    if (
      count !== 1 ||
      !/\.zip$/i.test(file.name) ||
      !file.size ||
      file.size > maxDesignArchiveBytes
    ) {
      setZip(undefined);
      setLinkError(t("nativeLibrary.invalidDesignZip", { n: maxDesignArchiveMiB }));
    } else setZip(file);
    return Upload.LIST_IGNORE;
  }

  async function startZipImport(file: File) {
    if (zipRequest.current || linkRequest.current) return;
    zipRequest.current = true;
    setLinkSubmitting(true);
    setLinkError("");
    try {
      const status = await importArtworkZip(file);
      notification.success({
        title: t(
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
    if (mode !== "link" || zipRequest.current || linkRequest.current) return;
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
        title:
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
      afterOpenChange={(open) => {
        if (open) return;
        setLinkError("");
        setZip(undefined);
        setMode("link");
        form.resetFields();
      }}
      onCancel={linkSubmitting ? undefined : props.onCancel}
      closable={!linkSubmitting}
      keyboard={!linkSubmitting}
      mask={{ closable: false }}
      title={t("nativeLibrary.importDesign")}
      width="480px"
      okText={editorT("确定")}
      okButtonProps={{
        "aria-label": editorT("确定"),
        loading: linkSubmitting,
        disabled: linkSubmitting || (mode === "zip" ? !zip : !sourceUrl?.trim()),
      }}
      cancelButtonProps={{ disabled: linkSubmitting }}
      onOk={submit}
    >
      <div className="mb-5 mt-3">
        <SegmentedControl
          as={Radio.Group}
          aria-label={t("nativeLibrary.importDesign")}
          optionType="button"
          buttonStyle="solid"
          value={mode}
          disabled={linkSubmitting}
          options={[
            { value: "link", label: t("nativeLibrary.productLink") },
            { value: "zip", label: t("nativeLibrary.designZip") },
          ]}
          onChange={(event) => {
            if (linkSubmitting) return;
            setMode(event.target.value);
            setLinkError("");
          }}
        />
      </div>
      <Form
        form={form}
        layout="vertical"
        size="large"
        autoComplete="off"
        disabled={linkSubmitting}
        onFinish={startLinkImport}
      >
        {mode === "zip" ? (
          <div>
            <Upload.Dragger
              aria-label={t("nativeLibrary.designZip")}
              className={styles.zipDrop}
              accept=".zip,application/zip"
              multiple={false}
              disabled={linkSubmitting}
              showUploadList={false}
              beforeUpload={(file, files) => chooseZip(file, files.length)}
            >
              <div className="flex min-h-32 flex-col items-center justify-center gap-2 px-4 py-5">
                <ArrowUpTrayIcon className="size-9 text-[var(--admin-muted)]" aria-hidden />
                <p className="m-0 max-w-full break-all text-sm font-medium">
                  {zip ? zip.name : t("nativeLibrary.dropDesignZip")}
                </p>
                <p className="m-0 text-xs text-[var(--admin-muted)]">
                  {zip
                    ? t("nativeLibrary.replaceDesignZip")
                    : t("nativeLibrary.designZipLimit", { n: maxDesignArchiveMiB })}
                </p>
              </div>
            </Upload.Dragger>
            {zip && (
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  disabled={linkSubmitting}
                  className="cursor-pointer rounded-full px-3 py-1 text-[var(--action-text)] disabled:cursor-not-allowed"
                  onClick={() => {
                    setZip(undefined);
                    setLinkError("");
                  }}
                >
                  {t("nativeLibrary.removeDesignZip")}
                </button>
              </div>
            )}
          </div>
        ) : (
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
