import type { Row } from "./seed";
import dayjs from "dayjs";
import {
  evaluateConditions,
  positiveId,
  type ConditionNode,
} from "../utils/artwork/condition-engine.ts";

type Note = {
  layer_id: number;
  layer_type: string;
  write?: Record<string, unknown>;
};
function arr(value: unknown): Row[] {
  return Array.isArray(value) ? value : [];
}
function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Reconstruct condition-driving values from submitted answers and published
 * configuration. Never trust client-supplied parent category, dependency
 * visibility, price or raw resource IDs outside the published option list. */
export function orderConditionNodes(
  layers: Row[],
  notes: Note[],
  resources: Row[],
): ConditionNode[] {
  const byNote = new Map(notes.map((note) => [positiveId(note.layer_id), note]));
  const categories = new Map(resources.map((category) => [positiveId(category.id), category]));
  const eligibleIds = (categoryId: unknown) =>
    arr(categories.get(positiveId(categoryId))?.list)
      .map((option) => positiveId(option.id))
      .filter((id): id is number => id !== undefined);
  const findOption = (categoryId: unknown, id: unknown, name?: unknown) => {
    const category = categories.get(positiveId(categoryId));
    if (!category) return undefined;
    const options = arr(category.list);
    if (positiveId(id)) return options.find((option) => positiveId(option.id) === positiveId(id));
    // Older cart color records only carried a name. Accept unambiguous names.
    if (typeof name === "string") {
      const matches = options.filter((option) => option.name === name);
      return matches.length === 1 ? matches[0] : undefined;
    }
    return undefined;
  };
  return layers.map((layer) => {
    const id = positiveId(layer.layer_id) ?? positiveId(layer.id) ?? 0;
    const p = layer.property || {};
    const note = byNote.get(id),
      write = object(note?.write);
    let hasForm = false,
      switchConfigured = false,
      choice: number | undefined,
      text: string | undefined,
      sharedSource: number | undefined,
      fixedCanvasChoice: number | undefined,
      validChoices: number[] | undefined;
    switch (layer.type) {
      case "image": {
        const cfg = p.individuation_image || {};
        switchConfigured = !!cfg.layerToggle;
        hasForm = [1, 2, 3, 5, 6].includes(cfg.option);
        if (cfg.option === 4) sharedSource = positiveId(p.anotherLayer?.layer);
        if (cfg.option === 1) {
          const c = p.clipart?.category;
          validChoices = eligibleIds(c?.valueCategoryId);
          choice = positiveId(
            findOption(c?.valueCategoryId, note ? write.id : c?.valueDefault)?.id,
          );
        } else if (cfg.option === 2) {
          const c = p.clipartGroup?.group;
          const root = positiveId(c?.valueCategoryId);
          const children = root
            ? resources.filter((category) => positiveId(category.pid) === root)
            : [];
          validChoices = children
            .filter((category) => arr(category.list).length > 0)
            .map((category) => positiveId(category.id))
            .filter((id): id is number => id !== undefined);
          const desired = positiveId(note ? write.id : c?.valueDefault);
          if (desired) {
            const selected = children.find((category) =>
              arr(category.list).some((option) => positiveId(option.id) === desired),
            );
            if (selected) choice = positiveId(selected.id);
          }
        }
        break;
      }
      case "option": {
        const c = p.base_option?.category;
        hasForm = !!positiveId(c?.value);
        validChoices = eligibleIds(c?.value);
        choice = positiveId(findOption(c?.value, note ? write.id : c?.valueDefault)?.id);
        if (p.base_option?.conditionFixed === true && layer.visible === false) {
          hasForm = false;
          fixedCanvasChoice = positiveId(findOption(c?.value, c?.valueDefault)?.id);
          choice = undefined;
        }
        break;
      }
      case "product": {
        const c = p.base_product?.category;
        hasForm = !!positiveId(c?.value);
        validChoices = eligibleIds(c?.value);
        choice = positiveId(findOption(c?.value, note ? write.id : c?.valueDefault)?.id);
        break;
      }
      case "color": {
        const c = p.base_color;
        hasForm = c?.option === 1;
        switchConfigured = !!c?.layerToggleOn;
        if (c?.colorOption === 1) {
          validChoices = eligibleIds(c.colorSelectCategory?.value);
          choice = positiveId(
            findOption(
              c.colorSelectCategory?.value,
              note ? write.id : c.colorSelectCategory?.selectID,
              note ? write.name : undefined,
            )?.id,
          );
        }
        break;
      }
      case "text":
      case "paragraph": {
        const c = layer.type === "text" ? p.individuation_text : p.individuation_paragraph;
        hasForm =
          c?.option === 1 &&
          !arr(layer.multiple_control).some(
            (item) => item.type === "text" && item.visible === false,
          );
        switchConfigured = !!c?.layerToggleOn;
        if (layer.type === "text" && p.base_text?.option === 2)
          sharedSource = positiveId(p.anotherLayer?.layer);
        const fields = object(write.valueTextProperty);
        let value = fields.text ?? write.text;
        // A date input matches its raw ISO calendar date. Only accept a raw
        // submitted date when it agrees with the configured display format.
        if (
          c?.inputType === 3 &&
          typeof write.conditionValue === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test(write.conditionValue)
        ) {
          const date = dayjs(write.conditionValue);
          if (
            date.isValid() &&
            date.format("YYYY-MM-DD") === write.conditionValue &&
            date.format(c.textDataFormat || "YYYY-MM-DD") === String(value)
          )
            value = write.conditionValue;
        }
        if (typeof value === "string" || typeof value === "number") text = String(value);
        break;
      }
      case "calendar":
        hasForm = p.calendar?.personalization === 1;
        switchConfigured = !!p.calendar?.layerToggleOn;
        if (p.calendar?.option === 2) sharedSource = positiveId(p.anotherLayer?.layer);
        break;
      case "neon":
        hasForm = !!p.neon;
        break;
      case "music":
        hasForm = !!p.individuation_music;
        switchConfigured = !!p.individuation_music?.layerToggleOn;
        break;
    }
    return {
      id,
      type: layer.type,
      visible: layer.visible !== false,
      condition: p.condition,
      hasForm,
      switchOn: !switchConfigured || !!note,
      choice,
      fixedCanvasChoice,
      validChoices,
      text,
      sharedSource,
    };
  });
}

export function orderConditionResults(layers: Row[], notes: Note[], resources: Row[]) {
  return evaluateConditions(orderConditionNodes(layers, notes, resources));
}

export function hasConfiguredCondition(layer: Row) {
  const rule = layer.property?.condition;
  if (rule?.type === 2)
    return (
      Array.isArray(rule.layers?.options) &&
      rule.layers.options.some(
        (row: Row) =>
          positiveId(row?.watch_option) &&
          (Array.isArray(row.desired_value)
            ? row.desired_value.length > 0
            : typeof row.desired_value === "string" && row.desired_value.length > 0),
      )
    );
  return (
    !!positiveId(rule?.layer?.value) &&
    Array.isArray(rule?.layer?.valueTargetIds) &&
    rule.layer.valueTargetIds.length > 0
  );
}

/** Required conditional fields are validated only when that form is actually
 * active. A disabled optional layer and an initially canvas-only layer do
 * not require an answer. Do not change unrelated unconditional rules. */
export function missingRequiredConditionAnswer(
  layer: Row,
  node: ConditionNode | undefined,
  note: Note | undefined,
) {
  if (!node?.hasForm || !node.switchOn || node.sharedSource) return false;
  const p = layer.property || {},
    w = object(note?.write);
  const filled = (value: unknown) =>
    typeof value === "number"
      ? Number.isFinite(value)
      : typeof value === "string" && !!value.trim();
  switch (layer.type) {
    case "text":
      return (
        p.individuation_text?.option === 1 &&
        !!p.individuation_text?.requiredOn &&
        (!note || !filled(node.text))
      );
    case "paragraph":
      return !!p.individuation_paragraph?.requiredOn && (!note || !filled(node.text));
    case "option":
      return !!p.base_option?.requiredOn && (!note || node.choice === undefined);
    case "product":
      return !!p.base_product?.requiredOn && (!note || node.choice === undefined);
    case "color":
      return (
        !!p.base_color?.requiredOn &&
        (!note || (node.validChoices ? node.choice === undefined : !filled(w.color)))
      );
    case "neon":
      return !!p.neon?.requiredOn && (!note || !filled(w.text));
    case "calendar":
      return !!p.calendar?.requiredOn && !note;
    case "music":
      return !!p.individuation_music?.requiredOn && !note;
    case "image":
      switch (p.individuation_image?.option) {
        case 1:
          return !!p.clipart?.requiredOn && (!note || node.choice === undefined);
        case 2:
          return !!p.clipartGroup?.requiredOn && (!note || node.choice === undefined);
        case 3:
          return (
            !!p.imageUpload?.requiredOn &&
            (!note || (!filled(w.valueImageUrl) && !filled(w.uploadId)))
          );
        case 5:
          return (
            !!p.map?.required &&
            (!note ||
              (!filled(w.place) &&
                !filled(w.title) &&
                (!filled(w.longitude) || !filled(w.latitude))))
          );
        case 6:
          return !!p.imageText?.required && (!note || !filled(w.text));
      }
  }
  return false;
}
