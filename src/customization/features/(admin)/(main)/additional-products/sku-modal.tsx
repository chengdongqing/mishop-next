import Pagination from "@/components/ui/pagination";
import { AdminSearchGlyph } from "@/components/admin/search-icon";
import { useAdminT } from "@/i18n/admin/client";
import { SearchIcon } from "@/components/icons/customization/common";
import { useTable } from "@pod/hooks/useTable";
import { fetchProducts, Product, SkuPrice } from "@pod/services/additionalProduct";
import { IResource } from "@pod/types/resource";
import { Button, Input, Modal, Table, TableColumnType, Tag } from "antd";
import { useMemo } from "react";

type SelectCallback = (values: { productId: number; skuId: number; image: string }) => void;

export default function SkuModal({
  open,
  options,
  onSelect,
  onCancel,
}: {
  open?: boolean;
  options?: IResource[];
  onSelect: SelectCallback;
  onCancel: () => void;
}) {
  const t = useAdminT();
  const { tableData, pagination, loading, setParams } = useTable(fetchProducts);

  const defaultExpandedRowKeys = useMemo(() => {
    return tableData?.rows.filter((p) => p.is_sku === 0).map((p) => p.id);
  }, [tableData?.rows]);

  return (
    <Modal
      open={open}
      title={t("nativeLibrary.chooseSku")}
      width={800}
      footer={false}
      styles={{
        body: {
          marginTop: 24,
        },
      }}
      maskClosable={false}
      onCancel={onCancel}
    >
      <Input
        size={"large"}
        placeholder={t("nativeLibrary.searchSku")}
        className={"admin-search-control !mb-5 !w-[300px]"}
        prefix={<AdminSearchGlyph classic={<SearchIcon className={"!text-gray-500"} />} />}
        onPressEnter={(e) => {
          const value = (e.target as HTMLInputElement).value;
          setParams({ name: value });
        }}
      />
      <div className={"max-h-[70vh] overflow-y-auto"}>
        <Table
          key={Date.now()}
          loading={loading}
          dataSource={tableData?.rows}
          pagination={false}
          rowKey={"id"}
          rowHoverable={false}
          bordered
          expandable={{
            expandedRowRender: (product) => expandedRowRender(product, options, onSelect, t),
            defaultExpandedRowKeys,
          }}
          columns={productColumns(t)}
        />
        <Pagination compact {...pagination} />
      </div>
    </Modal>
  );
}

const productColumns = (t: ReturnType<typeof useAdminT>): TableColumnType<Product>[] => [
  {
    key: "title",
    title: t("nativeLibrary.product"),
    align: "center",
    render: (product) => (
      <div className={"flex items-center gap-4"}>
        <img src={product.image} alt={t("nativeLibrary.productImage")} className={"size-[60px]"} />
        <span className={"text-gray-500"}>{product.title}</span>
      </div>
    ),
  },
  {
    key: "sku",
    title: t("nativeLibrary.variantType"),
    align: "center",
    width: 131,
    render: (product) =>
      product.is_sku === 0 ? (
        <Tag bordered={false}>{t("nativeLibrary.singleVariant")}</Tag>
      ) : (
        <Tag bordered={false} color={"green"}>
          {t("nativeLibrary.multipleVariants")}
        </Tag>
      ),
  },
];

function expandedRowRender(
  product: Product,
  options: IResource[] | undefined,
  onSelect: SelectCallback,
  t: ReturnType<typeof useAdminT>,
) {
  const dataSource: SkuPrice[] = [];

  if (product.is_sku === 0) {
    const sku = product.sku_price[0];
    dataSource.push({
      id: sku.id,
      product_sku_text: product.title,
      price: sku.price,
      image: product.image,
      sn: sku.sn,
    });
  } else {
    product.sku_price.forEach((sku) => {
      dataSource.push({
        id: sku.id,
        product_sku_text: sku.product_sku_text!,
        price: sku.price,
        image: sku.image || product.image,
        sn: sku.sn,
      });
    });
  }

  return (
    <Table
      rowKey={"id"}
      size={"small"}
      pagination={false}
      rowHoverable={false}
      bordered
      columns={skuColumns(
        product.id,
        options,
        (sku) => {
          onSelect({
            productId: product.id,
            skuId: sku.id,
            image: sku.image,
          });
        },
        t,
      )}
      dataSource={dataSource}
    />
  );
}

const skuColumns: (
  productId: number,
  options: IResource[] | undefined,
  onSelect: (sku: SkuPrice) => void,
  t: ReturnType<typeof useAdminT>,
) => TableColumnType<SkuPrice>[] = (productId, options, onSelect, t) => [
  {
    key: "title",
    title: t("nativeLibrary.variant"),
    render: (sku) => (
      <div className={"flex items-center gap-4"}>
        <img src={sku.image} alt={t("nativeLibrary.productImage")} className={"size-[60px]"} />
        <span className={"overflow-hidden text-gray-500"}>{sku.product_sku_text}</span>
      </div>
    ),
  },
  {
    key: "sku",
    title: "SKU",
    align: "center",
    width: 130,
    render: (sku) => <span>{sku.sn}</span>,
  },
  {
    key: "price",
    title: t("nativeLibrary.price"),
    align: "center",
    width: 130,
    render: (sku) => <span>{sku.price}</span>,
  },
  {
    key: "actions",
    title: t("common.actions"),
    align: "center",
    width: 130,
    render(sku) {
      const disabled = options?.some((p) => {
        return p.product_id == productId && p.sku_id == sku.id;
      });

      return (
        <Button type={"link"} size={"middle"} disabled={disabled} onClick={() => onSelect(sku)}>
          {!disabled ? t("nativeLibrary.chooseItem") : t("nativeLibrary.selected")}
        </Button>
      );
    },
  },
];
