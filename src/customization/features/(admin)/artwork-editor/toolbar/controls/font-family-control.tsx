import { useEditorT } from "@/i18n/admin/editor-client";
import { useToolbarFields } from "./toolbar-fields";
import { useEditor } from "@pod/contexts/artwork/ArtworkEditorContext";
import { EditorButton, EditorPopover } from "@pod/components";
import { FontType } from "@pod/enums/layer";
import { recomputeTextLayout } from "@pod/hooks/useTextChange";
import { useLayerEdit } from "../../layers/use-layer-edit";
import {
  fetchAllCustomFonts,
  fetchGoogleFontFamilies,
  fetchGoogleFontVariants,
} from "@pod/services/font";
import { IArtworkLayerTools } from "@pod/types/artwork";
import { IFont } from "@pod/types/font";
import { loadFont } from "@pod/utils/text";
import { CaretDownOutlined } from "@ant-design/icons";
import { useDebounceFn, useMount, useReactive } from "ahooks";
import { App, Form, Radio, Select, Space, Spin, Typography } from "antd";
import { createContext, memo, RefObject, use, useEffect, useMemo, useRef, useState } from "react";
import { toolbarClasses as styles } from "../toolbar-classes";

const FontFamilyContext = createContext<{
  selectOpeningRef: RefObject<boolean>;
}>({
  selectOpeningRef: { current: false },
});

type FontFields = Pick<
  IArtworkLayerTools,
  | "fontFamily"
  | "fontType"
  | "fontUrl"
  | "googleFontFamily"
  | "googleFontVariant"
  | "fontFamilyDiyID"
>;
const FontFamilyControl = memo(function FontFamilyControl() {
  const editorT = useEditorT();

  const tools = useToolbarFields(
    "fontFamily",
    "fontType",
    "fontUrl",
    "googleFontFamily",
    "googleFontVariant",
    "fontFamilyDiyID",
  );
  const layerId = useEditor((state) => state.currentLayerId);

  /**
   * 保存的fontFamily一般为family_variant的形式，这里提取出来
   */
  const [fontFamily, fontVariant] = useMemo(() => {
    if (tools.fontFamily) {
      const lastUnderscoreIndex = tools.fontFamily.lastIndexOf("_");
      // 如果没有下划线直接返回
      if (lastUnderscoreIndex === -1) {
        return [tools.fontFamily, ""];
      }
      const firstPart = tools.fontFamily.substring(0, lastUnderscoreIndex);
      const secondPart = tools.fontFamily.substring(lastUnderscoreIndex + 1);
      return [firstPart, secondPart];
    }
    return [];
  }, [tools.fontFamily]);

  const fullFontName = [fontFamily, fontVariant && `(${fontVariant})`].filter(Boolean).join(" ");

  const [open, setOpen] = useState(false);
  const selectOpeningRef = useRef(false);
  const fontContext = useMemo(() => ({ selectOpeningRef }), []);

  return (
    <EditorPopover
      open={open}
      content={
        <FontFamilyContext value={fontContext}>
          <FontPanel tools={tools} layerId={layerId} />
        </FontFamilyContext>
      }
      destroyOnHidden
      placement={"bottomLeft"}
      onOpenChange={(open) => {
        if (open || !selectOpeningRef.current) {
          setOpen(open);
        }
      }}
    >
      <EditorButton
        title={fullFontName ? `字体(${fullFontName})` : editorT("字体")}
        aria-label={fullFontName ? `字体 ${fullFontName}` : editorT("字体")}
        style={{ fontWeight: "bold" }}
      >
        <span className={styles.fontFamilyLabel}>
          <span className={styles.fontFamilyName}>{fontFamily}</span>
          {fontVariant && <span className={styles.fontFamilyVariant}>({fontVariant})</span>}
          <CaretDownOutlined className={styles.fontFamilyCaret} />
        </span>
      </EditorButton>
    </EditorPopover>
  );
});

function FontPanel({ tools, layerId }: { tools: FontFields; layerId: number | null }) {
  const editorT = useEditorT();

  const [loading, setLoading] = useState(false);
  const [provider, setProvider] = useState(tools.fontType);
  const [googleFamily, setGoogleFamily] = useState(tools.googleFontFamily || "Roboto");
  const [googleVariant, setGoogleVariant] = useState(tools.googleFontVariant || "regular");
  const diyFonts = useDiyFonts();
  const [googleFont, googleFontActions] = useGoogleFont();
  const { notification } = App.useApp();
  const selection = useRef(0);
  const edit = useLayerEdit(layerId ?? undefined);
  const templateId = useEditor((state) => state.currentTemplateId);

  // Opening a saved font should not replace its cached file with a newer
  // Google version. The user explicitly chooses when to change it.
  useMount(() => {
    if (tools.fontType === FontType.GOOGLE_FONT) {
      void activateGoogle(!tools.fontUrl);
    }
  });
  useEffect(
    () => () => {
      selection.current++;
    },
    [layerId, templateId],
  );

  async function onFontChange(
    fontFamily: string,
    fontUrl: string,
    patch: Partial<IArtworkLayerTools>,
    requestId: number,
  ) {
    try {
      await loadFont(fontFamily, fontUrl, true);
      if (requestId !== selection.current) return;
      // Never store an unavailable font or an unverified upstream URL.
      edit((draft) => {
        Object.assign(draft.tools, patch, { fontFamily, fontUrl });
        recomputeTextLayout(draft);
      });
    } catch {
      if (requestId === selection.current)
        notification.warning({
          message: `字体【${fontFamily}】加载失败，已保留原字体`,
        });
    }
  }

  async function applyGoogle(family: string, variant: string, fileUrl: string, requestId: number) {
    if (requestId !== selection.current) return;
    if (!/^\/api\/google-font\/[a-f0-9]{64}$/.test(fileUrl)) {
      notification.warning({ message: editorT("Google 字体文件地址无效，已保留原字体") });
      return;
    }
    await onFontChange(
      [family, variant].join("_"),
      fileUrl,
      {
        fontType: FontType.GOOGLE_FONT,
        googleFontFamily: family,
        googleFontVariant: variant,
      },
      requestId,
    );
  }

  async function loadFamily(family: string, preferredVariant?: string, apply = true) {
    const requestId = ++selection.current;
    setGoogleFamily(family);
    setGoogleVariant(preferredVariant || "");
    setLoading(true);
    try {
      const result = await googleFontActions.loadVariants(family);
      if (!result || requestId !== selection.current) return;
      const variant =
        (preferredVariant && result.variants.includes(preferredVariant) && preferredVariant) ||
        (result.variants.includes("regular")
          ? "regular"
          : result.variants.includes("400")
            ? "400"
            : result.variants[0]);
      if (!variant || !result.files[variant]) return;
      setGoogleVariant(variant);
      if (apply) await applyGoogle(family, variant, result.files[variant], requestId);
    } finally {
      if (requestId === selection.current) setLoading(false);
    }
  }

  async function activateGoogle(apply: boolean) {
    const requestId = ++selection.current;
    setLoading(true);
    try {
      if (!(await googleFontActions.loadFamilies()) || requestId !== selection.current) return;
      await loadFamily(googleFamily, googleVariant, apply);
    } finally {
      if (requestId === selection.current) setLoading(false);
    }
  }

  function handleFontTypeChange(value: FontType) {
    ++selection.current;
    setLoading(false);
    setProvider(value);
    if (value === FontType.GOOGLE_FONT) {
      void activateGoogle(tools.fontType !== FontType.GOOGLE_FONT || !tools.fontUrl);
    } else if (value === FontType.CUSTOM_FONT && tools.fontFamilyDiyID) {
      void handleDiyFontFamilyChange(tools.fontFamilyDiyID);
    }
  }

  function handleGoogleFontFamilyChange(value: string) {
    setProvider(FontType.GOOGLE_FONT);
    void loadFamily(value);
  }

  async function handleGoogleFontVariantChange(value: string) {
    const fileUrl = googleFont.files[googleFamily]?.[value];
    if (!fileUrl) return;
    const requestId = ++selection.current;
    setProvider(FontType.GOOGLE_FONT);
    setGoogleVariant(value);
    setLoading(true);
    try {
      await applyGoogle(googleFamily, value, fileUrl, requestId);
    } finally {
      if (requestId === selection.current) setLoading(false);
    }
  }

  async function handleDiyFontFamilyChange(value: number) {
    const font = diyFonts.find((item) => item.id === value);
    if (!font) return;
    const requestId = ++selection.current;
    setLoading(true);
    try {
      await onFontChange(
        font.name,
        font.url_append,
        {
          fontType: FontType.CUSTOM_FONT,
          fontFamilyDiyID: value,
        },
        requestId,
      );
    } finally {
      if (requestId === selection.current) setLoading(false);
    }
  }

  return (
    <Spin spinning={loading}>
      <div style={{ width: "416px", padding: "0 12px" }}>
        <Form size={"large"} layout={"vertical"}>
          <Form.Item label={editorT("字体类型:")}>
            {/* 之前选择了系统字体的提示 */}
            {tools.fontType === FontType.SYSTEM_FONT && (
              <div style={{ color: "red", marginBottom: "10px" }}>
                {editorT(
                  '该组件历史选择"系统字体"，"系统字体"已下线，如果要切换其它字体，请在下方重新选择。',
                )}
              </div>
            )}

            <Radio.Group value={provider} onChange={(e) => handleFontTypeChange(e.target.value)}>
              <Space direction={"vertical"}>
                <Radio value={FontType.GOOGLE_FONT}>{editorT("谷歌字体")}</Radio>
                <Radio value={FontType.CUSTOM_FONT}>{editorT("自定义字体")}</Radio>
              </Space>
            </Radio.Group>
          </Form.Item>
        </Form>

        <Form size={"large"} labelCol={{ span: 6 }} labelAlign={"left"}>
          {provider === FontType.CUSTOM_FONT ? (
            <CustomFontForm
              tools={tools}
              diyFonts={diyFonts}
              handleFamilyChange={handleDiyFontFamilyChange}
            />
          ) : (
            <GoogleFontForm
              family={googleFamily}
              variant={googleVariant}
              googleFont={googleFont}
              googleFontActions={googleFontActions}
              handleFamilyChange={handleGoogleFontFamilyChange}
              handleVariantChange={handleGoogleFontVariantChange}
            />
          )}
        </Form>

        {/* 字体效果预览 */}
        <div
          style={{
            fontSize: "20px",
            fontFamily: `'${tools.fontFamily}'`,
            border: "1px solid #d6d6d6",
            borderRadius: 3,
            padding: "8px",
          }}
        >
          Grumpy wizards make toxic brew for the evil Queen and Jack.
        </div>
      </div>
    </Spin>
  );
}

interface GoogleFontFormProps {
  family: string;
  variant: string;
  googleFont: IGoogleFont;
  googleFontActions: {
    loadFamilies(keyword?: string): Promise<boolean>;
  };

  handleFamilyChange(value: string): void;
  handleVariantChange(value: string): void;
}

function GoogleFontForm({
  family,
  variant,
  googleFont,
  googleFontActions,
  handleFamilyChange,
  handleVariantChange,
}: GoogleFontFormProps) {
  const editorT = useEditorT();

  const { selectOpeningRef } = use(FontFamilyContext);
  const { run: search } = useDebounceFn(
    (keyword: string) => googleFontActions.loadFamilies(keyword),
    { wait: 200 },
  );

  return (
    <>
      {googleFont.error && (
        <Typography.Paragraph type="warning">{googleFont.error}</Typography.Paragraph>
      )}
      <Form.Item label={editorT("字体系列")}>
        <Select
          aria-label={editorT("字体系列")}
          value={family || undefined}
          placeholder={editorT("请选择")}
          options={googleFont.families.map((item) => ({
            label: item,
            value: item,
          }))}
          loading={googleFont.isFamilyLoading}
          showSearch
          filterOption={false}
          onSearch={search}
          onChange={handleFamilyChange}
          onOpenChange={(open) => {
            selectOpeningRef.current = open;
            if (open && !googleFont.families.length && !googleFont.isFamilyLoading)
              void googleFontActions.loadFamilies();
          }}
          notFoundContent={
            googleFont.isFamilyLoading ? (
              <Spin size="small" />
            ) : (
              googleFont.error || editorT("未找到字体")
            )
          }
        />
      </Form.Item>
      <Form.Item label={editorT("字体变体")}>
        <Select
          aria-label={editorT("字体变体")}
          value={variant || undefined}
          placeholder={editorT("请选择")}
          options={googleFont.variants[family]?.map((item) => ({
            label: item,
            value: item,
          }))}
          showSearch
          onChange={handleVariantChange}
          onOpenChange={(open) => {
            selectOpeningRef.current = open;
          }}
        />
      </Form.Item>
    </>
  );
}

function CustomFontForm({
  tools,
  diyFonts,
  handleFamilyChange,
}: {
  tools: FontFields;
  diyFonts: IFont[];
  handleFamilyChange(value: number): void;
}) {
  const editorT = useEditorT();

  const { selectOpeningRef } = use(FontFamilyContext);

  return (
    <>
      <Typography.Text type={"secondary"}>
        {editorT("在资源")} {">"} {editorT("上传字体中上传自定义字体")}
      </Typography.Text>
      <Form.Item label={editorT("字体系列")} style={{ marginTop: "12px" }}>
        <Select
          value={tools.fontFamilyDiyID}
          placeholder={editorT("请选择")}
          aria-label={editorT("自定义字体系列")}
          options={diyFonts}
          fieldNames={{ label: "name", value: "id" }}
          showSearch
          optionFilterProp={"name"}
          onChange={handleFamilyChange}
          onOpenChange={(open) => {
            selectOpeningRef.current = open;
          }}
        />
      </Form.Item>
    </>
  );
}

interface IGoogleFont {
  families: string[];
  variants: Record<string, string[]>;
  files: Record<string, Record<string, string>>;
  isFamilyLoading: boolean;
  error?: string;
}

function useGoogleFont() {
  const editorT = useEditorT();
  const state = useReactive<IGoogleFont>({
    families: [],
    variants: {},
    files: {},
    isFamilyLoading: false,
  });
  const searchRequest = useRef(0);
  useEffect(
    () => () => {
      searchRequest.current++;
    },
    [],
  );

  async function loadFamilies(keyword = "") {
    const id = ++searchRequest.current;
    state.isFamilyLoading = true;
    try {
      const res = await fetchGoogleFontFamilies(keyword);
      if (id === searchRequest.current) {
        state.families = res.data || [];
        state.error = undefined;
        return true;
      }
      return false;
    } catch (e) {
      if (id === searchRequest.current) {
        state.families = [];
        state.error = e instanceof Error ? e.message : editorT("无法加载 Google Fonts");
      }
      return false;
    } finally {
      if (id === searchRequest.current) state.isFamilyLoading = false;
    }
  }

  async function loadVariants(family: string) {
    if (state.variants[family]?.length && state.files[family]) {
      return { variants: state.variants[family], files: state.files[family] };
    }
    try {
      const res = await fetchGoogleFontVariants(family);
      if (!res.data?.variants?.length || !res.data.files) return;
      state.variants[family] = res.data.variants;
      state.files[family] = res.data.files;
      state.error = undefined;
      return { variants: res.data.variants, files: res.data.files };
    } catch (e) {
      state.error = e instanceof Error ? e.message : editorT("无法加载字体变体");
    }
  }

  return [state, { loadFamilies, loadVariants }] as const;
}

function useDiyFonts() {
  const [diyFonts, setDiyFonts] = useState<IFont[]>([]);
  useEffect(() => {
    let active = true;
    fetchAllCustomFonts()
      .then((res) => {
        if (active) setDiyFonts(res.data || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return diyFonts;
}

export default FontFamilyControl;
