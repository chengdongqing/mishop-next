import { useEditorT } from "@/i18n/admin/editor-client";
import { EditorPopover, LazyContainer } from "@pod/components";
import { useEditor, useEditorActions } from "@pod/contexts/artwork/ArtworkEditorContext";
import { IArtworkTemplate } from "@pod/types/artwork";
import { generateId } from "@pod/utils/common";
import { CaretDownOutlined, PlusOutlined, SettingOutlined } from "@ant-design/icons";
import { DragEndEvent } from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import { useToggle } from "ahooks";
import { Row, Tooltip } from "antd";
import ActiveTemplate from "./active-template";
import SettingsForm from "./settings-form";
import TemplateList from "./template-list";
import TemplateRow from "./template-row";

export default function TemplateBar() {
  const { editDocument } = useEditorActions();

  function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (over && active.id !== over?.id) {
      const fromId = active.id as number;
      const toId = over.id as number;

      editDocument((draft) => {
        const fromIndex = draft.templates.findIndex((item) => item.id === fromId);
        const toIndex = draft.templates.findIndex((item) => item.id === toId);
        if (fromIndex < 0 || toIndex < 0) return;
        draft.templates = arrayMove(draft.templates, fromIndex, toIndex).map((item, index) => ({
          ...item,
          sort: index,
        }));
      });
    }
  }

  return (
    <>
      <Row justify={"space-between"} wrap={false}>
        <TemplateRow onDragEnd={handleDragEnd} />
        <ActionGroup onDragEnd={handleDragEnd} />
      </Row>
      <ActiveTemplate />
    </>
  );
}

function ActionGroup(props: { onDragEnd: (e: DragEndEvent) => void }) {
  const editorT = useEditorT();

  const { editDocument } = useEditorActions();
  const planConfig = useEditor((state) => state.artwork?.plan_config);

  const [modalOpen, { toggle: toggleModal }] = useToggle();

  function handleAdd() {
    editDocument((draft) => {
      const templates = draft.templates;
      const index = templates.length + 1;
      let id = generateId();
      while (templates.some((item) => item.id === id)) id = generateId();
      const newTemplate: IArtworkTemplate = {
        id,
        tid: id,
        name: `Template ${index}`,
        layers: [],
        sort: index,
        custom_price: "0.00",
        currency_symbol: window.phpData?.currency_symbol || templates[0]?.currency_symbol,
        thumb_image: "",
        thumb_image_url: "",
      };
      templates.push(newTemplate);
    });
  }

  return (
    <>
      <div className="flex items-center min-w-[80px] shadow-[inset_1px_0_var(--editor-border)]">
        <EditorPopover
          content={<TemplateList onDragEnd={props.onDragEnd} />}
          styles={{
            container: {
              padding: "8px 0",
            },
          }}
        >
          <Tooltip title={editorT("模板列表")}>
            <button
              type="button"
              className="flex-1 h-full flex items-center justify-center text-[12px] cursor-pointer hover:opacity-80"
              aria-label={editorT("模板列表")}
            >
              <CaretDownOutlined aria-hidden="true" />
            </button>
          </Tooltip>
        </EditorPopover>
        <Tooltip title={editorT("模板设置")}>
          <button
            type="button"
            className="flex-1 h-full flex items-center justify-center text-[12px] cursor-pointer hover:opacity-80"
            onClick={toggleModal}
            aria-label={editorT("模板设置")}
          >
            <SettingOutlined aria-hidden="true" />
          </button>
        </Tooltip>
        <Tooltip title={editorT("添加模板")}>
          <button
            type="button"
            className="flex-1 h-full flex items-center justify-center text-[12px] cursor-pointer hover:opacity-80"
            onClick={handleAdd}
            aria-label={editorT("添加模板")}
          >
            <PlusOutlined aria-hidden="true" />
          </button>
        </Tooltip>
      </div>

      <LazyContainer open={modalOpen}>
        <SettingsForm planConfig={planConfig} onCancel={toggleModal} onChange={toggleModal} />
      </LazyContainer>
    </>
  );
}
