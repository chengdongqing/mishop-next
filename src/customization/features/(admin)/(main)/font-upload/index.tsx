import AdminSkeleton from "@/components/admin/admin-skeleton";
import Pagination from "@/components/ui/pagination";
import { AdminSubmitSearch } from "@/components/admin/search-icon";
import { useLocale } from "next-intl";
import { useAdminT } from "@/i18n/admin/client";
import { Grid, Scaffold } from "@pod/components";
import { useTable } from "@pod/hooks/useTable";
import { uploadFile } from "@pod/services/common";
import {
  createCustomFont,
  deleteCustomFont,
  fetchCustomFontPageable,
  modifyCustomFont,
} from "@pod/services/font";
import { IFont } from "@pod/types/font";
import { downloadFontFile } from "./download-font";
import { loadFont } from "@pod/utils/text";
import {
  CheckOutlined,
  CloseOutlined,
  CloudDownloadOutlined,
  CloudUploadOutlined,
  DeleteOutlined,
} from "@ant-design/icons";
import { useMount } from "ahooks";
import {
  App,
  Button,
  ConfigProvider,
  Empty,
  Input,
  Popconfirm,
  Row,
  Space,
  Tooltip,
  Upload,
} from "antd";
import dayjs from "dayjs";
import { useEffect, useMemo, useRef, useState } from "react";
import { FontPreviewCard, FontPreviewSample } from "@pod/components/ResourceFontPreview";

const DefaultText =
  "Aa Bb Cc Dd Ee Ff Gg Hh Ii Jj Kk Ll Mm Nn Oo Pp Qq Rr Ss Tt Uu Vv Ww Xx Yy Zz 1234567890 `~!@#%^&*()-_=+{}[]|;:<>,.?/$€£";

export default function FontUploadPage() {
  const t = useAdminT();
  const { tableData, loading, refresh, setParams, pagination } = useTable(fetchCustomFontPageable, {
    pageSize: 10,
  });

  const { notification } = App.useApp();
  const [uploading, setUploading] = useState(false);
  const [content, setContent] = useState(DefaultText);

  function handleUpload(file: File) {
    setUploading(true);
    uploadFile(file, file.name, "font")
      .then(({ data }) => {
        if (data?.name) {
          return createCustomFont(data.name, data.url);
        }
      })
      .then(() => {
        notification.success({
          title: t("nativeLibrary.fontUploaded"),
        });
      })
      .then(refresh)
      .finally(() => {
        setUploading(false);
      });
    return false;
  }

  return (
    <Scaffold
      title={t("nativeLibrary.uploadFonts")}
      cardWrap={false}
      loading={loading}

      actions={
        <Space>
          <Upload
            multiple
            showUploadList={false}
            accept={[".otf", ".ttf"].join(",")}
            beforeUpload={handleUpload}
          >
            <Button type="primary" size="middle" loading={uploading}>
              <CloudUploadOutlined /> {t("nativeLibrary.uploadFonts")}
            </Button>
          </Upload>
        </Space>
      }
    >
      <div className="min-w-0 space-y-4">
        <div data-admin-collection-toolbar>
          <AdminSubmitSearch
            className="admin-search-control"
            allowClear
            size={"large"}
            placeholder={t("nativeLibrary.enter")}
            style={{ width: "min(250px,100%)" }}

            onSearch={(name) => setParams({ name })}
          />
        </div>
        {loading ? (
          <AdminSkeleton variant="fonts" contentOnly />
        ) : tableData?.rows.length ? (
          <>
            <Grid minWidth="min(100%,300px)" gap={"16px"}>
              {tableData?.rows.map((item) => (
                <CustomFont
                  key={item.id}
                  font={item}
                  content={content}
                  onInput={setContent}
                  onChange={refresh}
                />
              ))}
            </Grid>
            <Row justify={"end"}>
              <Pagination compact {...pagination} />
            </Row>
          </>
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ lineHeight: "200px" }} />
        )}
      </div>
    </Scaffold>
  );
}

function CustomFont({
  font,
  content,
  onInput,
  onChange,
}: {
  font: IFont;
  content: string;
  onInput(value: string): void;
  onChange(): void;
}) {
  useMount(() => {
    loadFont([font.name, font.id].join("_"), font.url_append);
  });

  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ref.current && content !== ref.current.innerText) {
      ref.current.innerText = content;
    }
  }, [content]);

  return (
    <FontPreviewCard variant="uploaded">
      <FontHeader font={font} />
      <div className="my-[24px] flex flex-1">
        {useMemo(() => {
          return (
            <FontPreviewSample
              variant="uploaded"
              ref={ref}
              contentEditable
              style={{
                fontFamily: `'${[font.name, font.id].join("_")}'`,
              }}
              onInput={(e) => {
                onInput(e.currentTarget.innerText || "");
              }}
            />
          );
        }, [])}
      </div>
      <FontFooter font={font} onChange={onChange} />
    </FontPreviewCard>
  );
}

function FontHeader({ font }: { font: IFont }) {
  const t = useAdminT();
  const { notification } = App.useApp();
  const [name, setName] = useState(font.name);
  const [editing, setEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const timer = useRef<NodeJS.Timeout | undefined>(undefined);

  /**
   * 处理修改名称
   */
  async function handleNameChange() {
    clearTimeout(timer.current);
    if (!name) {
      notification.warning({
        title: t("nativeLibrary.enterName"),
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await modifyCustomFont({
        id: font.id,
        name,
      });
      if (res.data) {
        font.name = name;
      }
    } finally {
      setSubmitting(false);
      setEditing(false);
    }
  }

  return (
    <div className="mb-[8px] flex">
      {!editing ? (
        <div
          className="min-h-[16px] min-w-[16px] cursor-pointer truncate border-b border-dashed border-[var(--pod-admin-action-text)] text-[16px] font-bold leading-[1.2] text-[var(--pod-admin-action-text)] transition-colors duration-200 hover:text-[var(--pod-admin-action-hover)]"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault();
              e.stopPropagation();
              e.currentTarget.click();
            }
          }}
          onClick={() => {
            setName(font.name);
            setEditing(true);
          }}
        >
          {font.name || "--"}
        </div>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Input
            size={"large"}
            className="min-w-0 flex-1"
            aria-label={t("common.name")}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
            }}
            onBlur={() => {
              timer.current = setTimeout(() => {
                setEditing(false);
              }, 200);
            }}
          />
          <Button
            type={"primary"}
            loading={submitting}
            icon={<CheckOutlined />}
            aria-label={t("common.save")}
            className="shrink-0"
            onClick={handleNameChange}
          />
          <Button
            icon={<CloseOutlined />}
            aria-label={t("common.cancel")}
            className="shrink-0"
            onClick={() => {
              setEditing(false);
            }}
          />
        </div>
      )}
    </div>
  );
}

function FontFooter({ font, onChange }: { font: IFont; onChange(): void }) {
  const t = useAdminT();
  const locale = useLocale();
  const dateLocale =
    locale === "zh-TW" ? "zh-tw" : locale === "ar" ? "ar" : locale === "en" ? "en" : "zh-cn";
  const { notification } = App.useApp();

  return (
    <div className="grid min-h-[32px] grid-cols-[minmax(0,1fr)_auto] items-center gap-[8px]">
      <div className="min-w-0 wrap-anywhere text-[10px]">
        {dayjs(font.create_time_text).locale(dateLocale).fromNow()}
      </div>
      <ConfigProvider
        getPopupContainer={() => document.body}
        theme={{
          components: {
            Button: {
              paddingContentHorizontal: 8,
            },
          },
        }}
      >
        <Space className="shrink-0">
          <Tooltip title={t("nativeLibrary.download")} trigger={["hover", "focus"]}>
            <Button
              type={"text"}
              className="size-[32px] p-0"
              aria-label={t("nativeLibrary.download")}
              icon={<CloudDownloadOutlined />}
              onClick={async () => {
                try {
                  await downloadFontFile(font.name, font.url_append);
                } catch {
                  notification.error({ title: t("nativeLibrary.fontDownloadFailed") });
                }
              }}
            />
          </Tooltip>
          <Tooltip title={t("common.delete")} trigger={["hover", "focus"]}>
            <Popconfirm
              title={t("nativeLibrary.deleteFontAsk")}
              onConfirm={async () => {
                await deleteCustomFont(font.id);
                onChange();
                notification.success({
                  title: t("nativeLibrary.success"),
                  description: t("nativeLibrary.fontDeleted"),
                });
              }}
            >
              <Button
                type={"text"}
                className="size-[32px] p-0"
                aria-label={t("common.delete")}
                icon={<DeleteOutlined />}
              />
            </Popconfirm>
          </Tooltip>
        </Space>
      </ConfigProvider>
    </div>
  );
}
