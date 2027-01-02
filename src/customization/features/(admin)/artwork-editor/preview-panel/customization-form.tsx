import { useEditorT } from "@/i18n/admin/editor-client";
import { useEditorActions } from "@pod/contexts/artwork/ArtworkEditorContext";
import { useFormContext } from "@pod/contexts/front/FormContext";
import { IFormGroup } from "@pod/types/preview";
import { usePreviewSnapshot } from "@pod/hooks/artwork/usePreviewSession";
import type { PreviewSession } from "@pod/stores/preview/preview-session";
import PreviewFormItem from "@pod/utils/artwork/PreviewFormItem";
import { CustomizationFee, TemplateFormItem } from "@pod/utils/artwork/renderFormItem";
import { PencilSquareIcon } from "@heroicons/react/24/outline";
import { editorChromeClasses as chrome } from "@pod/components/EditorWorkspace/editor-chrome-classes";
import { useMemoizedFn } from "ahooks";
import { App, ConfigProvider, Form, Row, Space, Tooltip } from "antd";
import { memo, useMemo } from "react";
import { useNavigate, useParams } from "@pod/routing/navigation";
import { editorSideClasses as styles } from "../right-side/editor-side-classes";
import overrides from "./preview-overrides.module.css";

import { personalizationControlTheme } from "@pod/styles/personalization-theme";

const CustomizationForm = memo(function CustomizationForm({
  templateId: currentTemplateId,
  session,
}: {
  templateId: number | null;
  session: PreviewSession;
}) {
  const { setTemplate } = useEditorActions();
  const { artwork, emitter } = useFormContext();
  const templates = artwork.templates;
  emitter.useSubscription(session.publish);

  const handleTemplateChange = useMemoizedFn((value) => {
    setTemplate(value);
  });

  return (
    <ConfigProvider theme={personalizationControlTheme}>
      <Form
        data-customization-form=""
        size={"large"}
        layout={"vertical"}
        className={`bg-[var(--editor-surface)] dark:bg-transparent rounded-[6px] mt-[12px] p-[16px] [--color-primary:var(--color-primary1)] ${overrides.form}`}
      >
        {templates.length > 1 && (
          <TemplateFormItem
            artwork={artwork}
            templates={templates}
            templateId={currentTemplateId}
            onChange={handleTemplateChange}
          />
        )}

        <PreviewFields session={session} />

        <PreviewFee templates={templates} templateId={currentTemplateId} session={session} />
      </Form>
    </ConfigProvider>
  );
});

const PreviewFields = memo(function PreviewFields({ session }: { session: PreviewSession }) {
  const editorT = useEditorT();

  const filteredFormItems = usePreviewSnapshot(session, session.getVisibleGroups);
  return filteredFormItems.length ? (
    filteredFormItems.map((formGroup) => (
      <FormGroup key={formGroup.key} formGroup={formGroup} session={session} />
    ))
  ) : (
    <div className={styles.remark} style={{ color: "var(--editor-muted)" }}>
      {editorT("暂无可预览的个性化选项。")}
    </div>
  );
});

const FormGroup = memo(function PreviewFormGroup({
  formGroup,
  session,
}: {
  formGroup: IFormGroup;
  session: PreviewSession;
}) {
  const view = usePreviewSnapshot(session, () => session.getFieldView(formGroup.key)) ?? formGroup;
  return (
    <Form.Item label={<FormItemLabel formGroup={view} />}>
      <Space orientation={"vertical"} style={{ width: "100%" }}>
        {view.children.map((formItem) => (
          <PreviewFormItem
            key={formItem.key}
            formItem={formItem}
            formGroup={formGroup}
            session={session}
            onChange={session.publish}
          />
        ))}
      </Space>
    </Form.Item>
  );
});

const PreviewFee = memo(function PreviewFee({
  templates,
  templateId,
  session,
}: {
  templates: import("@pod/types/artwork").IArtworkTemplate[];
  templateId: number | null;
  session: PreviewSession;
}) {
  const revision = usePreviewSnapshot(session, session.getFeeRevision);
  const groups = useMemo(() => [...session.getVisibleGroups()], [session, revision]);
  return <CustomizationFee templates={templates} templateId={templateId} filteredGroups={groups} />;
});

const FormItemLabel = (props: { formGroup: IFormGroup }) => {
  const editorT = useEditorT();

  const { formGroup } = props;
  const { layerId } = useParams();
  const navigate = useNavigate();
  const { notification } = App.useApp();

  function handleClick() {
    if (!formGroup.layer.selectable) {
      notification.warning({
        title: editorT("当前图层已锁定,请解锁后再编辑"),
      });
    } else {
      navigate(formGroup.layerId.toString(), {
        replace: !!layerId,
      });
    }
  }

  return (
    <Row align={"middle"} style={{ flex: 1 }}>
      <div className="flex-1">
        <span className="[word-break:break-word] whitespace-pre-wrap">{formGroup.label}</span>
        {!!formGroup.extra && <span>{formGroup.extra}</span>}
        <ParagraphLinesDisplay formGroup={formGroup} />
        {formGroup.required && <span className="text-[red] ms-[4px]">*</span>}
      </div>

      <Tooltip title={editorT("编辑")}>
        <button
          type="button"
          aria-label={editorT("编辑图层")}
          className={`${chrome.iconAction} ms-2`}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            handleClick();
          }}
        >
          <PencilSquareIcon className="size-4 shrink-0" aria-hidden="true" />
        </button>
      </Tooltip>
    </Row>
  );
};

export function ParagraphLinesDisplay({ formGroup }: { formGroup: IFormGroup }) {
  const formItem =
    formGroup.layer.type === "paragraph" && formGroup.children[0].type === "textarea"
      ? formGroup.children[0]
      : null;

  const lines = useMemo(() => {
    const value = formItem?.value as string;
    if (!value) {
      return 0;
    }
    return (value?.match(/\n/g)?.length ?? 0) + 1;
  }, [formItem?.value]);

  if (!formItem?.input?.lineLimit) {
    return null;
  }

  return (
    <span className={"ml-2 font-normal text-[#767676] italic"}>
      ({lines}|{formItem.input.lineLimit})
    </span>
  );
}

export default CustomizationForm;
