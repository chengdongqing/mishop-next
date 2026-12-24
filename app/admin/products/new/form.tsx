"use client";
import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Button, { ButtonLink } from "@/components/ui/button";
import { createCatalogDraft } from "../../actions";
import ProductThumbnail from "../thumbnail";
import MediaUpload from "@/components/admin/media-upload";

export default function NewProductForm({
  categories,
}: {
  categories: { id: number; name: string; parentId: number }[];
}) {
  const router = useRouter();
  const [photo, setPhoto] = useState(""),
    [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const control =
    "mt-1 block w-full rounded-lg border border-neutral-300 p-3 text-sm outline-none focus:border-[#ff6700]";
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    setError("");
    startTransition(async () => {
      try {
        const result = await createCatalogDraft({
          name: data.get("name"),
          categoryId: Number(data.get("category")),
          slug: data.get("slug") || null,
          pictureUrl: data.get("pictureUrl"),
          description: data.get("description") || null,
        });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        router.push("/admin/products/" + result.data);
      } catch {
        setError("未能确认创建结果，请返回列表核对");
      }
    });
  }
  return (
    <form onSubmit={submit} className="rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
      <fieldset disabled={pending} className="grid grid-cols-2 gap-5 text-sm">
        <label>
          商品名称
          <input
            name="name"
            className={control}
            maxLength={100}
            required
            placeholder="输入商品名称"
          />
        </label>
        <label>
          所属分类
          <select className={control} name="category" required defaultValue="">
            <option value="" disabled>
              选择分类
            </option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.parentId ? categories.find((p) => p.id === c.parentId)?.name + " / " : ""}
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          访问标识（选填）
          <input
            name="slug"
            maxLength={100}
            className={control}
            placeholder="例如 mi-new-product"
          />
        </label>
        <div>
          <label>
            商品主图（选填）
            <span className="mt-1 flex items-center gap-3">
              <ProductThumbnail key={photo} src={photo} />
              <input
                name="pictureUrl"
                className={control + " mt-0"}
                value={photo}
                onChange={(e) => setPhoto(e.target.value)}
                maxLength={200}
                placeholder="站内路径 / HTTPS 图片地址"
              />
            </span>
          </label>
          <div className="mt-2">
            <MediaUpload scope="product" onUploaded={setPhoto} disabled={pending} />
          </div>
        </div>
        <label className="col-span-2">
          商品简介（选填）
          <textarea
            name="description"
            rows={4}
            maxLength={4000}
            className={control}
            placeholder="填写核心卖点"
          />
        </label>
      </fieldset>
      {error && (
        <p role="alert" className="mt-4 text-sm text-red-600">
          {error}
        </p>
      )}
      <div className="mt-6 flex justify-end gap-3">
        <ButtonLink href="/admin/products" gray outlined className="w-auto rounded-lg px-4">
          取消
        </ButtonLink>
        <Button
          type="submit"
          loading={pending}
          disabled={!categories.length}
          className="w-auto rounded-lg px-5"
        >
          创建草稿并维护规格
        </Button>
      </div>
    </form>
  );
}
