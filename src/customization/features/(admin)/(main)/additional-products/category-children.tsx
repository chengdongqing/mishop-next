import { normalizeCurrencyDisplaySymbol } from "@/i18n/currency";
import { useAdminT } from "@/i18n/admin/client";
import { LazyContainer, ResourceChildrenPanel } from "@pod/components";
import { ResourceType } from "@pod/enums/resource";
import { createResourceRelation, modifyRelationResource } from "@pod/services/common";
import { IResource } from "@pod/types/resource";
import { CloseOutlined, MoreOutlined, PlusOutlined } from "@ant-design/icons";
import { Button, Dropdown, Input, Popconfirm, Space } from "antd";
import clsx from "clsx";
import { FormEvent, startTransition, useState, useTransition } from "react";
import SkuModal from "./sku-modal";

const { OptionItem, useResourceOptions } = ResourceChildrenPanel;

export default function CategoryChildren({ categoryId }: { categoryId: number | null }) {
  const t = useAdminT();
  const { data, loading, refresh, mutate } = useResourceOptions(ResourceType.PRODUCT, categoryId);
  const options = data?.rows || [];

  function handleChange(index: number, newValues: IResource) {
    options[index] = newValues;
    mutate({
      rows: Array.from(options),
      total: data?.total || 0,
    });
  }

  const [currentItem, setCurrentItem] = useState<IResource | null>(null);

  if (!categoryId) {
    return null;
  }

  function handleModifyProduct(productId: number, skuId: number, image: string) {
    startTransition(async () => {
      await modifyRelationResource({
        ...currentItem,
        order: undefined,
        sku_id: skuId,
        product_id: productId,
        thumb_image: image,
        origin_image: image,
      });

      refresh();
    });
  }

  return (
    <>
      <ResourceChildrenPanel
        title={t("nativeLibrary.additionalProducts")}
        extra={<CreateForm categoryId={categoryId} onChange={refresh} />}
        options={options}
        loading={loading}

        renderItem={(item, index) => (
          <AdditionalProductItem
            key={item.id}
            option={item}
            onRemove={refresh}
            onChange={(newValues) => {
              handleChange(index, newValues);
            }}
            onSelect={() => {
              setCurrentItem(item);
            }}
          />
        )}
        onChange={(newOptions) => {
          mutate({
            rows: newOptions,
            total: data?.total || 0,
          });
        }}
      />

      <LazyContainer open={!!currentItem}>
        <SkuModal
          options={options}
          onSelect={({ productId, skuId, image }) => {
            setCurrentItem(null);

            handleModifyProduct(productId, skuId, image);
          }}
          onCancel={() => {
            setCurrentItem(null);
          }}
        />
      </LazyContainer>
    </>
  );
}

function CreateForm({ categoryId, onChange }: { categoryId: number; onChange: () => void }) {
  const t = useAdminT();
  const [name, setName] = useState("");
  const [isPending, startTransition] = useTransition();

  function handleCreate(e: FormEvent) {
    e.preventDefault();

    startTransition(async () => {
      try {
        await createResourceRelation({
          relation_id: categoryId!,
          type: ResourceType.PRODUCT,
          name,
        });
        onChange();
        setName("");
      } catch (e) {
        console.error(t("nativeLibrary.createFailed"), e);
      }
    });
  }

  return (
    <form className={"mb-4 flex flex-wrap items-center gap-2"} onSubmit={handleCreate}>
      <div className="min-w-0 flex-[1_1_130px]">
        <Input
          required
          value={name}
          size={"middle"}
          placeholder={t("nativeLibrary.enterName")}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <Button
        ghost
        size={"middle"}
        type={"primary"}
        htmlType="submit"
        icon={<PlusOutlined />}
        loading={isPending}
      >
        {t("nativeLibrary.add")}
      </Button>
    </form>
  );
}

function AdditionalProductItem({
  option,
  onRemove,
  onChange,
  onSelect,
}: {
  option: IResource;
  onRemove: () => void;
  onChange: (newValues: IResource) => void;
  onSelect: () => void;
}) {
  const t = useAdminT();
  return (
    <div>
      <OptionItem option={option} onRemove={onRemove}>
        <div className="flex w-full justify-between space-x-8 pr-10 pl-2">
          <Space orientation={"vertical"} className={"overflow-hidden"}>
            <OptionItem.Name option={option} onChange={onChange} />
            <OptionProduct option={option} onSelect={onSelect} onRemove={onRemove} />
          </Space>
          <OptionItem.ThumbnailImage
            key={option.thumb_image_url}
            alsoImageUrl
            option={option}
            onChange={onChange}
          />
        </div>
      </OptionItem>

      <Dropdown
        menu={{
          items: [
            {
              key: "1",
              label: t("nativeLibrary.previewImage"),
              disabled: !option.image_url,
              onClick() {
                window.open(option.image_url);
              },
            },
          ],
        }}
      >
        <button className="!absolute end-0 bottom-0 cursor-pointer p-2">
          <MoreOutlined />
        </button>
      </Dropdown>
    </div>
  );
}

function OptionProduct({
  option,
  onSelect,
  onRemove,
}: {
  option: IResource;
  onSelect: () => void;
  onRemove: () => void;
}) {
  const t = useAdminT();
  const [isPending, startTransition] = useTransition();
  const [isOpen, setIsOpen] = useState(false);

  function handleRemove() {
    startTransition(async () => {
      await modifyRelationResource({
        ...option,
        order: undefined,
        product_id: undefined,
        sku_id: undefined,
      });

      onRemove();
    });
  }

  if (!option.product_id || !option.sku_price) {
    return (
      <a
        className={"z-1"}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            e.stopPropagation();
            e.currentTarget.click();
          }
        }}
        onClick={onSelect}
      >
        {t("nativeLibrary.linkedProduct")}
      </a>
    );
  }

  return (
    <div className={"group z-1 flex items-center gap-6"}>
      <a
        target={"_blank"}
        rel={"noreferrer nofollow"}
        className={
          "flex-1 border-b-[1px] border-dashed border-transparent !text-gray-500 hover:border-gray-500"
        }
        href={`/adminx.php/catalog/product/edit/ids/${option.product_id}?id=${option.product_id}&type=edit&ref=addtabs`}
        title={t("nativeLibrary.goProduct")}
      >
        {option.product_sku || option.product_name + " " + option.product_sku_text}
      </a>
      <span className={"text-gray-400"}>
        {normalizeCurrencyDisplaySymbol(option.currency_symbol)}
        {option.sku_price}
      </span>
      <Popconfirm
        title={t("nativeLibrary.unlinkProduct")}
        onOpenChange={setIsOpen}
        onConfirm={handleRemove}
      >
        <Button
          size={"small"}
          type={"text"}
          loading={isPending}
          className={clsx(
            "group-hover:opacity-100",
            isPending || isOpen ? "opacity-100" : "opacity-0",
          )}
        >
          <CloseOutlined className={"size-4"} />
        </Button>
      </Popconfirm>
    </div>
  );
}
