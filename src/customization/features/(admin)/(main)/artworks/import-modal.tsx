import { importArtworkZip } from "@pod/services/artwork";
import { useAdminT } from "@/i18n/admin/client";
import { useTeeinblueJobs } from "@pod/features/standalone/imports/teeinblue-jobs";
import type { TeeinblueJobInput } from "@pod/contracts/api/imports";
import { IArtworkCategory } from "@pod/types/artwork";
import { App, Form, Input, Modal, TreeSelect } from "antd";
import { useEffect, useRef, useState } from "react";

function categoryExists(tree: IArtworkCategory[], id?: number): boolean {
  return (
    !!id &&
    id > 0 &&
    tree.some((category) => category.id === id || categoryExists(category.children || [], id))
  );
}

export default function ImportModal(props: {
  categoryTree: IArtworkCategory[];
  categoryId: number | undefined;
  open?: boolean;
  onCancel(): void;
  onImported(): void;
}) {
  const t = useAdminT();
  const [form] = Form.useForm<Pick<TeeinblueJobInput, "sourceUrl">>();
  const [categoryId, setCategoryId] = useState<number | undefined>();
  const [categoryError, setCategoryError] = useState("");
  const [linkSubmitting, setLinkSubmitting] = useState(false);
  const [linkError, setLinkError] = useState("");
  const [zip, setZip] = useState<File>();
  const fileInput = useRef<HTMLInputElement>(null);
  const zipRequest = useRef(false);
  const enqueue = useTeeinblueJobs((state) => state.enqueue);
  const linkRequest = useRef<AbortController | null>(null);
  const { notification } = App.useApp();

  useEffect(() => {
    if (props.open) {
      setCategoryId((current) =>
        categoryExists(props.categoryTree, current)
          ? current
          : categoryExists(props.categoryTree, props.categoryId)
            ? props.categoryId
            : props.categoryTree[0]?.id,
      );
    } else {
      setCategoryId(undefined);
      setCategoryError("");
      setLinkError("");
      setZip(undefined);
      if (fileInput.current) fileInput.current.value = "";
      form.resetFields();
    }
  }, [props.open, props.categoryId, props.categoryTree, form]);
  useEffect(() => () => linkRequest.current?.abort(), []);

  function validCategory() {
    if (Number.isSafeInteger(categoryId) && categoryExists(props.categoryTree, categoryId))
      return true;
    setCategoryError(t("nativeLibrary.selectDesignCategory"));
    return false;
  }

  function submit() {
    if (!validCategory()) return;
    if (zip && categoryId !== undefined) void startZipImport(zip, categoryId);
    else form.submit();
  }

  async function startZipImport(file: File, target: number) {
    if (zipRequest.current || linkRequest.current) return;
    zipRequest.current = true;
    setLinkSubmitting(true);
    setLinkError("");
    try {
      const status = await importArtworkZip(file, target);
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
    if (zip || zipRequest.current || linkRequest.current || !validCategory()) return;
    setLinkError("");
    const controller = new AbortController();
    linkRequest.current = controller;
    setLinkSubmitting(true);
    try {
      const job = await enqueue(
        {
          sourceUrl: values.sourceUrl.trim(),
          categoryId: categoryId!,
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
        <Form.Item
          label={t("nativeLibrary.designCategory")}
          required
          validateStatus={categoryError ? "error" : undefined}
          help={categoryError || undefined}
        >
          <TreeSelect
            aria-label={t("nativeLibrary.designCategory")}
            value={categoryId}
            onChange={(value) => {
              setCategoryId(value);
              setCategoryError("");
            }}
            showSearch
            allowClear
            placeholder={t("nativeLibrary.choose")}
            treeData={props.categoryTree}
            fieldNames={{ label: "name", value: "id" }}
            treeNodeFilterProp="name"
            treeDefaultExpandAll
          />
        </Form.Item>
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
