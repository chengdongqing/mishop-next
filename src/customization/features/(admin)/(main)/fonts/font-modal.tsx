import Pagination from "@/components/ui/pagination";
import { AdminSearchGlyph } from "@/components/admin/search-icon";
import { useLocale } from "next-intl";
import { useAdminT } from "@/i18n/admin/client";
import { Grid } from "@pod/components";
import { ResourceType } from "@pod/enums/resource";
import { useTable } from "@pod/hooks/useTable";
import { createResourceRelation } from "@pod/services/common";
import { fetchCustomFontPageable } from "@pod/services/font";
import { IFont } from "@pod/types/font";
import { IResource } from "@pod/types/resource";
import { loadFont } from "@pod/utils/text";
import { SearchOutlined } from "@ant-design/icons";
import { useMount } from "ahooks";
import { Button, Empty, Input, Modal, Row, Spin } from "antd";
import dayjs from "dayjs";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { FontPreviewCard, FontPreviewSample } from "@pod/components/ResourceFontPreview";

export default function FontModal({
  open,
  categoryId,
  options,
  onClose,
}: {
  open?: boolean;
  categoryId: number;
  options: IResource[];
  onClose(): void;
}) {
  const t = useAdminT();
  const { tableData, loading, params, setParams, pagination } = useTable(fetchCustomFontPageable, {
    pageSize: 6,
  });
  const [content, setContent] = useState(
    "Aa Bb Cc Dd Ee Ff Gg Hh Ii Jj Kk Ll Mm Nn Oo Pp Qq Rr Ss Tt Uu Vv Ww Xx Yy Zz 1234567890",
  );

  return (
    <Modal
      title={t("nativeLibrary.chooseFont")}
      width={"80vw"}
      open={open}
      onCancel={onClose}
      destroyOnHidden
      footer={null}
    >
      <Spin spinning={loading}>
        <Input
          className="admin-search-control"
          size={"large"}
          placeholder={t("nativeLibrary.enter")}
          suffix={<AdminSearchGlyph classic={<SearchOutlined />} />}
          defaultValue={params.name as string}
          style={{ width: "250px", margin: "20px 0" }}
          onChange={(e) => {
            setParams({
              name: e.target.value,
            });
          }}
        />
        {tableData?.rows.length ? (
          <>
            <Grid columns={3} gap={"16px"}>
              {tableData?.rows.map((font) => {
                const isSelected = options.some((item) => {
                  return item.image_url === font.url_append;
                });

                return (
                  <FontItem
                    key={font.id}
                    font={font}
                    isSelected={isSelected}
                    content={content}
                    categoryId={categoryId}
                    onInput={setContent}
                  />
                );
              })}
            </Grid>
            <Row justify={"end"} style={{ marginTop: "20px" }}>
              <Pagination compact {...pagination} pageSizeOptions={[6, 12, 18, 24]} />
            </Row>
          </>
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ lineHeight: "200px" }} />
        )}
      </Spin>
    </Modal>
  );
}

function FontItem({
  font,
  content,
  isSelected,
  categoryId,
  onInput,
}: {
  font: IFont;
  content: string;
  isSelected: boolean;
  categoryId: number;
  onInput(value: string): void;
}) {
  const t = useAdminT();
  const locale = useLocale();
  const dateLocale =
    locale === "zh-TW" ? "zh-tw" : locale === "ar" ? "ar" : locale === "en" ? "en" : "zh-cn";
  /**
   * 加载字体文件
   */
  useMount(() => {
    loadFont([font.name, font.id].join("_"), font.url_append);
  });

  /**
   * 控制文本容器的内容
   */
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current && content !== ref.current.innerText) {
      ref.current.innerText = content;
    }
  }, [content]);

  // 内部选中的状态
  const [innerSelected, setInnerSelected] = useState(isSelected);

  // 是否处理中
  const [isPending, startTransition] = useTransition();

  /**
   * 处理添加
   */
  function handleAdd() {
    startTransition(async () => {
      try {
        await createResourceRelation({
          relation_id: categoryId,
          type: ResourceType.FONT,
          name: font.name,
          origin_image: font.url,
        });
        setInnerSelected(true);
      } catch (e) {
        console.error(t("nativeLibrary.addFailed"), e);
      }
    });
  }

  return (
    <FontPreviewCard variant="library">
      <div className="truncate font-bold">{font.name}</div>
      {useMemo(() => {
        return (
          <FontPreviewSample
            variant="library"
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
      <Row justify={"space-between"}>
        <div>{dayjs(font.create_time_text).locale(dateLocale).fromNow()}</div>
        <Button
          ghost
          type={"primary"}
          loading={isPending}
          disabled={innerSelected}
          className="h-[28px] px-[12px]"
          onClick={handleAdd}
        >
          {innerSelected ? t("nativeLibrary.added") : t("nativeLibrary.add")}
        </Button>
      </Row>
    </FontPreviewCard>
  );
}
