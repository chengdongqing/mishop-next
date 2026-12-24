import Decimal from "decimal.js";
import { availabilityLabel } from "@/modules/products/discovery";
import { createProductUrl, formatAmount } from "@/lib/utils";
import { SearchProduct } from "@/types/product";
import clsx from "clsx";
import ProductImage from "@/components/ui/product-image";
import Link from "next/link";
import { useState } from "react";

export default function ProductList({ products }: { products: SearchProduct[] }) {
  return (
    <ul className={"grid grid-cols-4 gap-[var(--grid-gap)]"}>
      {products.map((product) => (
        <ProductItem key={product.id} product={product} />
      ))}
    </ul>
  );
}

function ProductItem({ product }: { product: SearchProduct }) {
  const [currentImage, setCurrentImage] = useState(0);

  return (
    <li className="min-w-0 bg-[var(--color-bg)] p-3 text-center transition-shadow hover:shadow-[var(--shadow-card)] py-9">
      <Link className="block" href={createProductUrl(product)}>
        <ProductImage
          src={product.pictureUrls[currentImage] ?? product.pictureUrl}
          alt={product.name}
          width={200}
          height={200}
          className={"mx-auto mb-4 aspect-square w-full max-w-[200px] object-contain"}
        />
        <div className={"line-clamp-2 min-h-10 text-sm text-[var(--color-text-primary)]"}>
          {product.name}
        </div>
        <div>
          <span className={"text-primary"}>
            {formatAmount(product.price)}元{product.hasMultipleSkus && "起"}
          </span>
          {product.originalPrice && new Decimal(product.originalPrice).gt(product.price) && (
            <span className={"ml-1 text-[var(--color-text-secondary)] line-through"}>
              {formatAmount(product.originalPrice)}元
            </span>
          )}
        </div>
        {product.availability === "sold-out" && (
          <span className="text-sm text-[var(--color-text-secondary)]">
            {availabilityLabel(product.availability)}
          </span>
        )}
      </Link>
      <ProductPictures
        urls={product.pictureUrls}
        current={currentImage}
        onChange={setCurrentImage}
      />
    </li>
  );
}

function ProductPictures({
  urls,
  current,
  onChange,
}: {
  urls: string[];
  current: number;
  onChange: (index: number) => void;
}) {
  if (!urls.length) return null;
  return (
    <ul className={"mt-4 flex flex-wrap justify-center gap-1.5"}>
      {urls.map((pictureUrl, index) => (
        <li key={index}>
          <button
            type="button"
            aria-pressed={index === current}
            aria-label={`查看图片 ${index + 1}`}
            onClick={() => onChange(index)}
            className={clsx(
              "cursor-pointer border-1 duration-200",
              index === current ? "border-[var(--color-primary)]" : "border-primary",
            )}
            onMouseEnter={() => onChange(index)}
          >
            <ProductImage
              src={pictureUrl}
              alt=""
              width={36}
              height={36}
              className={"size-9 object-scale-down"}
            />
          </button>
        </li>
      ))}
    </ul>
  );
}
