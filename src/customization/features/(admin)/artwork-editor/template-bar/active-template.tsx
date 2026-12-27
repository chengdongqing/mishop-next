import { useEditorT } from "@/i18n/admin/editor-client";
import { LazyContainer } from "@pod/components";
import {
  selectCurrentTemplate,
  useEditor,
  useEditorActions,
  useEditorApi,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import { useTemplateSummaries } from "./use-template-summaries";
import { useShallow } from "zustand/react/shallow";
import { IArtworkTemplate } from "@pod/types/artwork";
import { generateId } from "@pod/utils/common";
import { TrashIcon, DocumentDuplicateIcon, PencilSquareIcon } from "@heroicons/react/24/outline";
import { useToggle } from "ahooks";
import { Row, Space, Tooltip } from "antd";
import { editorChromeClasses as chrome } from "@pod/components/EditorWorkspace/editor-chrome-classes";
import { cloneDeep } from "lodash";
import TemplateForm from "./template-form";

export default function ActiveTemplate() {
  const editorT = useEditorT();

  const api = useEditorApi();
  const { editDocument, setTemplate } = useEditorActions();
  const templates = useTemplateSummaries();
  const currentTemplateId = useEditor((state) => state.currentTemplateId);
  const currentTemplate = useEditor(
    useShallow((state) => {
      const template = selectCurrentTemplate(state);
      return (
        template && {
          id: template.id,
          name: template.name,
          custom_price: template.custom_price,
          thumb_image: template.thumb_image,
          thumb_image_url: template.thumb_image_url,
        }
      );
    }),
  );
  const allowDelete = templates.length > 1;
  const [modalOpen, { toggle: toggleModal }] = useToggle();

  function handleClone() {
    editDocument((draft) => {
      const source = draft.templates.find((item) => item.id === api.getState().currentTemplateId);
      if (!source) return;
      let id = generateId();
      while (draft.templates.some((item) => item.id === id)) id = generateId();
      const newTemplate: IArtworkTemplate = Object.assign(cloneDeep(source), {
        id,
        tid: id,
        name: source.name + " copy",
        sort: draft.templates.length + 1,
      });
      draft.templates.push(newTemplate);
    });
  }

  function handleRemove() {
    let nextId: number | undefined;
    editDocument((draft) => {
      if (draft.templates.length <= 1) return;
      const index = draft.templates.findIndex(
        (item) => item.id === api.getState().currentTemplateId,
      );
      if (index < 0) return;
      draft.templates.splice(index, 1);
      nextId = draft.templates[Math.min(index, draft.templates.length - 1)]?.id;
    });
    if (nextId !== undefined) setTemplate(nextId);
  }

  if (!currentTemplate) {
    return null;
  }

  return (
    <>
      <Row className={chrome.sectionBar} justify={"center"} align={"middle"}>
        <div className={"text-[13px] me-[18px] text-ellipsis"} style={{ maxWidth: "68%" }}>
          {currentTemplate.name}
        </div>
        <Space>
          <Tooltip title={editorT("编辑")}>
            <button
              type="button"
              className="inline-flex size-6 items-center justify-center rounded-full cursor-pointer text-[var(--editor-muted)] hover:text-[var(--editor-action)] hover:bg-[var(--editor-active)] transition-colors"
              onClick={toggleModal}
              aria-label={editorT("编辑模板")}
            >
              <PencilSquareIcon className="size-4 shrink-0" aria-hidden="true" />
            </button>
          </Tooltip>
          <Tooltip title={editorT("复制")}>
            <button
              type="button"
              className="inline-flex size-6 items-center justify-center rounded-full cursor-pointer text-[var(--editor-muted)] hover:text-[var(--editor-action)] hover:bg-[var(--editor-active)] transition-colors"
              onClick={handleClone}
              aria-label={editorT("复制模板")}
            >
              <DocumentDuplicateIcon className="size-4 shrink-0" aria-hidden="true" />
            </button>
          </Tooltip>
          {allowDelete && (
            <Tooltip title={editorT("删除")}>
              <button
                type="button"
                className="inline-flex size-6 items-center justify-center rounded-full cursor-pointer text-[var(--editor-muted)] hover:text-[var(--editor-action)] hover:bg-[var(--editor-active)] transition-colors"
                onClick={handleRemove}
                aria-label={editorT("删除模板")}
              >
                <TrashIcon className="size-4 shrink-0" aria-hidden="true" />
              </button>
            </Tooltip>
          )}
        </Space>
      </Row>

      <LazyContainer open={modalOpen}>
        <TemplateForm
          currentTemplateId={currentTemplateId}
          currentTemplate={currentTemplate}
          onCancel={toggleModal}
          onChange={toggleModal}
        />
      </LazyContainer>
    </>
  );
}
