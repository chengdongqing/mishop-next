import { createProductUrl, formatAmount } from "@/lib/utils";
import { SearchProduct } from "@/types/product";
import clsx from "clsx";
import Image from "next/image";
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
        <Image
          src={product.pictureUrls[currentImage]}
          alt={product.name}
          width={200}
          height={200}
          unoptimized
          className={"mx-auto mb-4 aspect-square w-full max-w-[200px] object-contain"}
        />
        <div className={"line-clamp-2 min-h-10 text-sm text-[var(--color-text-primary)]"}>
          {product.name}
        </div>
        <div>
          <span className={"text-primary"}>{formatAmount(product.price)}元</span>
          {product.originalPrice && product.originalPrice > product.price && (
            <span className={"ml-1 text-[rgb(176,176,176)] line-through"}>
              {formatAmount(product.originalPrice)}元
            </span>
          )}
        </div>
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
  if (urls.length < 2) return null;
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
            <Image
              src={pictureUrl}
              unoptimized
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
