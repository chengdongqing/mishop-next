"use client";
import { useState, useTransition, type FormEvent } from "react";
import MediaUpload from "@/components/admin/media-upload";
import PresentationEditor from "./presentation-editor";
import ProductThumbnail from "../thumbnail";
import Link from "next/link";
import Button from "@/components/ui/button";
import type { getEditor } from "@/modules/admin/editor";
import { validateCatalog } from "@/modules/products/maintenance";
import { importCatalogDraft, updateCatalog } from "../../actions";
import PublicationButton from "../../publication-button";
import styles from "./editor.module.css";

type Existing = Awaited<ReturnType<typeof getEditor>>;
type Snapshot = Existing["snapshot"];
export type ImportModel = Pick<Existing, "categories" | "labels"> & {
  source: string;
  canEdit: true;
  canPublish: false;
  snapshot: Omit<Snapshot, "id" | "variants"> & {
    id?: never;
    variants: (Omit<Snapshot["variants"][number], "id"> & { id?: never })[];
  };
  onCreated: (id: number) => void;
};
type Model = Existing | ImportModel;
import VariantRow, { type Row } from "./variant-row";
import toast from "@/components/ui/toast";
function initialRows(model: Model): Row[] {
  return model.snapshot.variants.map((v, index) => ({
    key: v.id === undefined ? "import-" + index : String(v.id),
    pictureUrl: v.pictureUrl,
    gallery: v.gallery ?? [],
    id: v.id,
    name: v.name,
    values: v.attributes.map((a) => a.value),
    price: v.price,
    originalPrice: v.originalPrice ?? "",
    costPrice: v.costPrice ?? "",
    stocks: String(v.stocks),
    limits: v.limits?.toString() ?? "",
  }));
}
export default function Editor({ model }: { model: Model }) {
  const { snapshot: item, canEdit, canPublish, categories, labels } = model;
  const importing = "source" in model;
  const editable = canEdit && !item.enabled;
  const [pending, start] = useTransition();
  const [dirty, setDirty] = useState(importing);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [category, setCategory] = useState(item.categoryId);
  const [axes, setAxes] = useState(item.variants[0]?.attributes.map((a) => a.name) ?? [""]);
  const [photo, setPhoto] = useState(item.pictureUrl ?? "");
  const [presentation, setPresentation] = useState({
    mode: item.detailMode,
    template: item.detailTemplate ?? "",
    tabs: item.staticDetails ?? [],
  });
  const [rows, setRows] = useState(() => initialRows(model));
  const fixed = !importing && item.variants.length > 0;
  const options = labels.filter((label) => label.categoryId === category);
  function changed() {
    setDirty(true);
    setError("");
    setSaved(false);
  }
  function add() {
    changed();
    setRows([
      ...rows,
      {
        key: crypto.randomUUID(),
        pictureUrl: "",
        gallery: [],
        name: "",
        values: axes.map(() => ""),
        price: "",
        originalPrice: "",
        costPrice: "",
        stocks: importing ? "0" : "",
        limits: "",
      },
    ]);
  }
  function update(key: string, patch: Partial<Row>) {
    changed();
    setRows((old) => old.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (event.currentTarget.querySelector("[data-media-uploading=true]")) {
      setError("请等待媒体上传完成后再保存");
      return;
    }
    if (pending || !editable || !dirty) return;
    const form = new FormData(event.currentTarget);
    const input = {
      name: form.get("name"),
      description: form.get("description") || null,
      slug: form.get("slug") || null,
      pictureUrl: photo,
      detailMode: presentation.mode,
      detailTemplate: presentation.template || null,
      staticDetails: presentation.tabs.length ? presentation.tabs : null,
      categoryId: category,
      variants: rows.map((row) => ({
        id: row.id,
        pictureUrl: row.pictureUrl,
        gallery: row.gallery,
        name: row.name,
        price: row.price,
        originalPrice: row.originalPrice || null,
        costPrice: row.costPrice || null,
        stocks: row.stocks === "" ? null : Number(row.stocks),
        limits: row.limits ? Number(row.limits) : null,
        attributes: axes.map((name, i) => ({ name, value: row.values[i] })),
      })),
    };
    const parsed = validateCatalog(input);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    start(async () => {
      try {
        const labelIds = form.getAll("label").map(Number);
        if (importing) {
          const saved = await importCatalogDraft({
            ...parsed.data,
            source: model.source,
            labelIds,
          });
          if (!saved.ok) {
            setError(saved.error);
            return;
          }
          setDirty(false);
          model.onCreated(saved.data);
          return;
        }
        const result = await updateCatalog(model.snapshot.id, model.version, parsed.data, labelIds);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setDirty(false);
        toast.success("资料已保存，商品仍为下架状态");
        setSaved(true);
      } catch {
        setError("未能确认保存结果，请刷新核对后再操作");
      }
    });
  }
  return (
    <form className={styles.editor} onSubmit={submit} onChange={changed}>
      <div className="mb-7 flex items-center justify-between gap-6">
        <div>
          <h1 className="text-2xl font-semibold">商品资料与规格</h1>
          <p className="mt-2 text-neutral-600">
            {importing
              ? "正在审核导入资料 · 保存为下架草稿，库存为 0，成本留空"
              : item.enabled
                ? "已上架 · 下架后才能修改资料、价格与库存"
                : "已下架 · 保存不会自动上架"}
            {!canEdit && " · 资料只读"}
          </p>
        </div>
        <div className="flex items-center gap-5">
          {item.enabled && (
            <Link
              href={`/products/${item.id}/buy`}
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              查看商城页面
            </Link>
          )}
          {canPublish && !dirty && (
            <PublicationButton
              id={model.snapshot.id}
              name={item.name}
              enabled={item.enabled}
              version={model.version}
            />
          )}
        </div>
      </div>
      <fieldset disabled={!editable || pending}>
        <section className="flex items-start gap-8">
          <ProductThumbnail src={photo} />
          <div className="grid flex-1 grid-cols-2 gap-4">
            <label>
              商品名称
              <input name="name" required maxLength={100} defaultValue={item.name} />
            </label>
            <label>
              分类
              <select value={category} onChange={(e) => setCategory(Number(e.target.value))}>
                {!category && (
                  <option value={0} disabled>
                    请选择本地分类
                  </option>
                )}
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.parentId ? categories.find((p) => p.id === c.parentId)?.name + " / " : ""}
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <div>
              <label>
                商品主图地址
                <input
                  name="pictureUrl"
                  maxLength={200}
                  value={photo}
                  onChange={(e) => setPhoto(e.target.value)}
                  placeholder="站内路径或 HTTPS 图片链接"
                />
              </label>
              <MediaUpload
                scope="product"
                onUploaded={(url) => {
                  setPhoto(url);
                  changed();
                }}
              />
            </div>
            <label>
              访问标识（选填）
              <input
                name="slug"
                maxLength={100}
                defaultValue={item.slug ?? ""}
                placeholder="例如 mi-phone-x"
              />
            </label>
            <div className="col-span-2 flex flex-wrap items-center gap-4">
              标签
              {options.map((l) => (
                <label key={l.id} className="flex gap-2">
                  <input
                    type="checkbox"
                    name="label"
                    value={l.id}
                    defaultChecked={item.labelIds.includes(l.id)}
                  />
                  {l.name}
                </label>
              ))}
              {!options.length && <span className="text-neutral-500">该分类暂无标签</span>}
              {category !== item.categoryId && (
                <span className="text-amber-800">保存后将替换原分类标签，请重新选择。</span>
              )}
            </div>
            <label className="col-span-2">
              商品简介
              <textarea
                name="description"
                maxLength={4000}
                rows={2}
                defaultValue={item.description ?? ""}
              />
            </label>
          </div>
        </section>
        <PresentationEditor
          staticOnly={importing}
          {...presentation}
          onChange={(next) => {
            setPresentation(next);
            changed();
          }}
        />
        <section>
          <h2 className="text-lg font-semibold">销售规格 · {rows.length} 个组合</h2>
          <p className="my-3 text-neutral-600">
            {importing
              ? "请核对规格、价格和图片。保存后再维护库存与成本。"
              : "只录入真实组合。已有组合不能改换属性，停售规格请将可售库存调为 0。新增规格沿用商品主图。"}
          </p>
          {!fixed && editable && (
            <div className="mb-5 flex flex-wrap items-end gap-3">
              {axes.map((axis, i) => (
                <label key={i}>
                  属性 {i + 1}
                  <input
                    placeholder="例如颜色"
                    maxLength={32}
                    value={axis}
                    required={!!rows.length}
                    onChange={(e) => setAxes(axes.with(i, e.target.value))}
                  />
                </label>
              ))}
              {axes.length < 12 && (
                <button
                  type="button"
                  onClick={() => {
                    changed();
                    setAxes([...axes, ""]);
                    setRows(rows.map((r) => ({ ...r, values: [...r.values, ""] })));
                  }}
                >
                  ＋ 添加属性
                </button>
              )}
              {axes.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    changed();
                    setAxes(axes.slice(0, -1));
                    setRows(rows.map((r) => ({ ...r, values: r.values.slice(0, -1) })));
                  }}
                >
                  移除末项
                </button>
              )}
            </div>
          )}
          {rows.map((r, index) => (
            <VariantRow
              key={r.key}
              importing={importing}
              r={r}
              axes={axes}
              index={index}
              update={update}
              remove={() => {
                changed();
                setRows(rows.filter((row) => row.key !== r.key));
              }}
            />
          ))}
          {!rows.length && <p className="my-5 text-amber-800">尚未配置规格，无法购买。</p>}
          {editable && (
            <Button outlined type="button" onClick={add}>
              ＋ 添加规格组合
            </Button>
          )}
        </section>
      </fieldset>
      {editable && (
        <div className="sticky bottom-0 flex items-center justify-between gap-6 border-t border-neutral-200 bg-white py-4">
          {error ? (
            <p role="alert" className="text-red-800">
              {error}
            </p>
          ) : (
            <p role="status">
              {dirty
                ? "修改尚未保存 · 保存后请核对规格再上架"
                : saved
                  ? "已保存"
                  : "商城起价由最低规格售价生成，上架前须有可售库存。"}
            </p>
          )}
          <Button type="submit" disabled={!dirty} loading={pending}>
            {importing ? "确认保存草稿" : "保存商品资料"}
          </Button>
        </div>
      )}
    </form>
  );
}
