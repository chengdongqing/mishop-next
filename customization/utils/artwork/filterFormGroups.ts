import type { IFormGroup } from "@pod/types/preview";
import { createConditionEvaluator, positiveId } from "./condition-engine";

export default function filterFormGroups(formGroups: IFormGroup[]) {
  const layers = Array.from(
    new Map(formGroups.map((group) => [positiveId(group.layer_id), group.layer])).values(),
  );
  const evaluator = createConditionEvaluator(layers, formGroups);
  return formGroups.filter((group) => evaluator.isFormVisible(group));
}
