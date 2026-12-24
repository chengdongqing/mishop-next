import { cartIssue } from "@/modules/cart/state";
import Checkbox from "@/components/ui/checkbox";
import CloseIcon from "@/components/ui/close-icon";
import NumberInput from "@/components/ui/number-input";
import popup from "@/components/ui/popup";
import { useCart } from "@/contexts/cart-context";
import { createProductUrl, formatAmount } from "@/lib/utils";
import { CartProduct } from "@/types/product";
import Decimal from "decimal.js";
import ProductImage from "@/components/ui/product-image";
import Link from "next/link";
import { startTransition, useTransition } from "react";

export default function ProductTable() {
  const { products } = useCart();

  return (
    <table className={"w-full bg-[var(--color-bg)]"}>
      <TableHeader />
      <tbody>
        {products.map((product, index) => (
          <ProductRow key={product.skuId} product={product} first={index === 0} />
        ))}
      </tbody>
    </table>
  );
}

function TableHeader() {
  const { products, selectedProducts, setAllChecked } = useCart();
  const allChecked = products.length > 0 && selectedProducts.length === products.length;
  const [isPending, startTransition] = useTransition();

  return (
    <thead>
      <tr className={"h-[70]"}>
        <th className={"w-[110] pl-6 font-normal text-[#424242]"}>
          <Checkbox
            checked={allChecked}
            disabled={isPending}
            indeterminate={!allChecked && selectedProducts.length > 0}
            onChange={(checked) => {
              startTransition(async () => {
                try {
                  await setAllChecked(checked);
                } catch (e) {
                  if (e instanceof Error) {
                    popup.alert(e.message);
                  }
                }
              });
            }}
          >
            全选
          </Checkbox>
        </th>
        <th className={"w-[120]"} aria-hidden={true} />
        <th className={"w-[380] text-left font-normal text-[#424242]"}>商品名称</th>
        <th className={"w-[140] font-normal text-[#424242]"}>单价</th>
        <th className={"w-[150] font-normal text-[#424242]"}>数量</th>
        <th className={"w-[120] font-normal text-[#424242]"}>小计</th>
        <th className={"w-[80] font-normal text-[#424242]"}>操作</th>
      </tr>
    </thead>
  );
}

function ProductRow({ product, first }: { product: CartProduct; first: boolean }) {
  const { removeFromCart } = useCart();

  const linkUrl = createProductUrl({
    id: product.productId,
    slug: product.productSlug,
  });
  const issue = cartIssue(product);
  const subtotal = new Decimal(product.price).mul(product.quantity).toString();

  return (
    <tr className={"border-primary h-[116] border-t-1"}>
      <td className={"w-[110] pl-6"}>
        <ProductCheckbox product={product} />
      </td>
      <td className={"w-[120]"}>
        <Link href={linkUrl}>
          <ProductImage
            src={product.pictureUrl}
            alt={product.fullName}
            loading={first ? "eager" : "lazy"}
            width={80}
            height={80}
          />
        </Link>
      </td>
      <td className={"w-[380] max-w-[380] text-lg text-ellipsis text-[#424242]"}>
        {product.enabled === false ? (
          product.fullName
        ) : (
          <Link href={linkUrl}>{product.fullName}</Link>
        )}
        {issue && <p className="mt-1 text-sm text-[var(--color-error)]">{issue}</p>}
      </td>
      <td className={"w-[140] text-center text-base text-[#424242]"}>
        {formatAmount(product.price)}元
      </td>
      <td className={"w-[150] text-center"}>
        {product.enabled === false || product.stocks === 0 ? (
          product.quantity
        ) : (
          <ProductQuantity product={product} />
        )}
      </td>
      <td className={"text-primary w-[120] text-center text-base"}>{formatAmount(subtotal)}元</td>
      <td className={"w-[80] text-center"}>
        <CloseIcon
          aria-label={`删除${product.fullName}`}
          size={24}
          onClick={() => remove(removeFromCart, product)}
        />
      </td>
    </tr>
  );
}

function ProductCheckbox({ product }: { product: CartProduct }) {
  const { setChecked } = useCart();

  return (
    <Checkbox
      checked={product.checked}
      aria-label={`选择${product.fullName}`}
      onChange={(checked) => {
        startTransition(async () => {
          try {
            await setChecked(product, checked);
          } catch (e) {
            if (e instanceof Error) {
              popup.alert(e.message);
            }
          }
        });
      }}
    />
  );
}

function ProductQuantity({ product }: { product: CartProduct }) {
  const { modifyCount, removeFromCart } = useCart();

  return (
    <NumberInput
      max={100}
      value={product.quantity}
      onChange={(quantity) => {
        startTransition(async () => {
          if (quantity) {
            try {
              await modifyCount(product, quantity);
            } catch (e) {
              if (e instanceof Error) {
                popup.alert(e.message);
              }
            }
          } else {
            remove(removeFromCart, product);
          }
        });
      }}
    />
  );
}

function remove(removeFromCart: (product: CartProduct) => Promise<void>, product: CartProduct) {
  popup.confirm("确定删除该商品吗？", {
    async onOk() {
      try {
        await removeFromCart(product);
      } catch (e) {
        if (e instanceof Error) {
          setTimeout(() => {
            popup.alert(e.message);
          }, 600);
        }
      }
    },
  });
}
