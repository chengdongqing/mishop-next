import type { IArtworkLayer, ILayerConditionOption } from "../../types/artwork";
import type { IFormGroup, IFormItem } from "../../types/preview";

type LayerCondition = Partial<IArtworkLayer["property"]["condition"]>;
export interface ConditionNode {
  id: number;
  type: string;
  visible: boolean;
  condition?: LayerCondition;
  /** Main personalization group exists, regardless of current visibility. */
  hasForm: boolean;
  switchOn: boolean;
  /** A validated actual selection, not just the displayed parent category. */
  choice?: number;
  /** Explicit internal hidden default: usable for canvas branch only. */
  fixedCanvasChoice?: number;
  validChoices?: readonly number[];
  /** Raw value of the primary text input. */
  text?: string;
  sharedSource?: number;
}
export interface ConditionResult {
  /** Rule result for primary form (user can still operate its own switch). */
  form: boolean;
  /** Same rule result plus own/shared switch and initial-load canvas policy. */
  canvas: boolean;
  /** Source can actually participate in other layers' conditions. */
  available: boolean;
  cyclic: boolean;
}
const hidden: ConditionResult = {
  form: false,
  canvas: false,
  available: false,
  cyclic: false,
};

export function positiveId(value: unknown): number | undefined {
  if (typeof value !== "number" && (typeof value !== "string" || !/^\d+$/.test(value)))
    return undefined;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

function ids(values: unknown): number[] {
  return Array.isArray(values)
    ? Array.from(new Set(values.map(positiveId).filter((id): id is number => id !== undefined)))
    : [];
}
function completeOptions(condition?: LayerCondition): ILayerConditionOption[] {
  if (!Array.isArray(condition?.layers?.options)) return [];
  return condition.layers.options.filter((row) => {
    if (!row || !positiveId(row.watch_option)) return false;
    if (Array.isArray(row.desired_value)) return row.desired_value.length > 0;
    return typeof row.desired_value === "string" && row.desired_value.length > 0;
  });
}
function references(node: ConditionNode) {
  const result = new Set<number>();
  if (node.sharedSource) result.add(node.sharedSource);
  const rule = node.condition;
  if (rule?.type === 2) {
    if (rule.layers?.action === "show" || rule.layers?.action === "hide")
      for (const option of completeOptions(rule)) result.add(positiveId(option.watch_option)!);
  } else if (
    positiveId(rule?.layer?.value) &&
    Array.isArray(rule?.layer?.valueTargetIds) &&
    rule.layer.valueTargetIds.length
  ) {
    result.add(positiveId(rule.layer.value)!);
  }
  return [...result];
}

/** Iterative strongly connected components: no arbitrary depth limit or
 * traversal-order-dependent outcome. Every member of a cyclic rule is hidden. */
function cycleMembers(edges: Map<number, number[]>) {
  const visited = new Set<number>(),
    finish: number[] = [],
    reverse = new Map<number, number[]>();
  for (const id of edges.keys()) reverse.set(id, []);
  for (const [id, targets] of edges) for (const target of targets) reverse.get(target)!.push(id);
  for (const start of edges.keys()) {
    if (visited.has(start)) continue;
    visited.add(start);
    const stack: [number, number][] = [[start, 0]];
    while (stack.length) {
      const entry = stack[stack.length - 1],
        targets = edges.get(entry[0])!;
      if (entry[1] < targets.length) {
        const target = targets[entry[1]++];
        if (!visited.has(target)) {
          visited.add(target);
          stack.push([target, 0]);
        }
      } else {
        finish.push(entry[0]);
        stack.pop();
      }
    }
  }
  visited.clear();
  const cyclic = new Set<number>();
  for (let i = finish.length - 1; i >= 0; i--) {
    const start = finish[i];
    if (visited.has(start)) continue;
    const component: number[] = [],
      stack = [start];
    visited.add(start);
    while (stack.length) {
      const id = stack.pop()!;
      component.push(id);
      for (const target of reverse.get(id)!)
        if (!visited.has(target)) {
          visited.add(target);
          stack.push(target);
        }
    }
    if (component.length > 1 || edges.get(start)!.includes(start))
      for (const id of component) cyclic.add(id);
  }
  return cyclic;
}

/** Resolve one snapshot for both form/canvas. A missing/inactive source makes
 * only that predicate false; a disabled source never short-circuits an OR.
 * Basic "show on first load" applies only to canvas and only if active source
 * has no real selection. Flat advanced rows use left-to-right
 * ordering; first complete row ignores its connector. */
export function evaluateConditions(input: readonly ConditionNode[]): Map<number, ConditionResult> {
  const nodes = new Map<number, ConditionNode>(),
    duplicates = new Set<number>();
  for (const node of input) {
    if (!positiveId(node.id)) continue;
    if (nodes.has(node.id)) duplicates.add(node.id);
    else nodes.set(node.id, node);
  }
  const edges = new Map<number, number[]>();
  for (const [id, node] of nodes)
    edges.set(
      id,
      references(node).filter((target) => nodes.has(target)),
    );
  const cyclic = cycleMembers(edges);
  const result = new Map<number, ConditionResult>();
  for (const id of duplicates) result.set(id, hidden);
  for (const id of cyclic) result.set(id, { ...hidden, cyclic: true });
  const reverse = new Map<number, number[]>(),
    pending = new Map<number, number>(),
    queue: number[] = [];
  for (const id of nodes.keys()) reverse.set(id, []);
  for (const [id, targets] of edges) {
    if (result.has(id)) continue;
    const unresolved = targets.filter((target) => !result.has(target));
    pending.set(id, unresolved.length);
    if (!unresolved.length) queue.push(id);
    for (const target of unresolved) reverse.get(target)!.push(id);
  }
  function availableTarget(rawId: unknown) {
    const id = positiveId(rawId);
    return id && result.get(id)?.available ? nodes.get(id) : undefined;
  }
  for (let index = 0; index < queue.length; index++) {
    const id = queue[index],
      node = nodes.get(id)!;
    let form = node.visible,
      canvas = node.visible;
    if (node.sharedSource && !result.get(node.sharedSource)?.canvas) {
      form = false;
      canvas = false;
    }
    const condition = node.condition;
    if (form && condition?.type === 2) {
      const rows = completeOptions(condition);
      const action = condition.layers?.action;
      if (rows.length && (action === "show" || action === "hide")) {
        let matched = false;
        rows.forEach((row, i) => {
          const source = availableTarget(row.watch_option);
          const value = row.desired_value;
          let predicate = false;
          if (source && (!row.valueType || row.valueType === source.type)) {
            if (Array.isArray(value)) {
              const wanted = ids(value);
              predicate =
                source.choice !== undefined &&
                (value.some((v) => Number(v) === -1) || wanted.includes(source.choice));
            } else if (typeof value === "string") {
              predicate = source.text !== undefined && source.text === value;
            }
          }
          matched =
            i === 0
              ? predicate
              : row.combination_operator === "or"
                ? matched || predicate
                : matched && predicate;
        });
        form = canvas = action === "show" ? matched : !matched;
      }
    } else if (
      form &&
      positiveId(condition?.layer?.value) &&
      Array.isArray(condition?.layer?.valueTargetIds) &&
      condition.layer.valueTargetIds.length
    ) {
      const candidate = availableTarget(condition.layer.value);
      const source =
        candidate && (!condition.layer.valueType || condition.layer.valueType === candidate.type)
          ? candidate
          : undefined;
      const wanted = ids(condition.layer.valueTargetIds);
      form = !!source && source.choice !== undefined && wanted.includes(source.choice);
      const fixedCandidateId = positiveId(condition.layer.value);
      const fixedCandidate = fixedCandidateId ? nodes.get(fixedCandidateId) : undefined;
      const fixedChoice = fixedCandidate?.fixedCanvasChoice;
      const fixedCanvasMatch = !!(
        fixedCandidate &&
        fixedCandidate.visible === false &&
        !fixedCandidate.hasForm &&
        !fixedCandidate.condition &&
        !result.get(fixedCandidate.id)?.cyclic &&
        fixedChoice !== undefined &&
        (!condition.layer.valueType || condition.layer.valueType === fixedCandidate.type) &&
        wanted.includes(fixedChoice)
      );
      canvas =
        form ||
        fixedCanvasMatch ||
        !!(
          source &&
          source.choice === undefined &&
          wanted.some((id) => !source.validChoices || source.validChoices.includes(id)) &&
          condition.loadOn
        );
    }
    const enabled =
      node.switchOn && (!node.sharedSource || !!result.get(node.sharedSource)?.canvas);
    result.set(id, {
      form,
      canvas: canvas && enabled,
      available: form && enabled && node.hasForm && !node.sharedSource,
      cyclic: false,
    });
    for (const dependent of reverse.get(id)!) {
      const remaining = pending.get(dependent)! - 1;
      pending.set(dependent, remaining);
      if (!remaining) queue.push(dependent);
    }
  }
  return result;
}

function selectedId(item?: IFormItem): number | undefined {
  const id = positiveId(item?.value);
  if (!id) return undefined;
  const options = item?.select?.options;
  if (Array.isArray(options) && !options.some((option) => positiveId(option.id) === id))
    return undefined;
  return id;
}
function mainGroup(groups: IFormGroup[]) {
  return (
    groups.find(
      (group) => !group.depKey && group.children.some((item) => item.type !== "switch"),
    ) || groups.find((group) => !group.depKey)
  );
}
/** Real form data adapter. Shared/dependent secondary groups never override
 * the primary input/switch. A clipart group matches its applied category,
 * not a merely selected parent or a stale invalid child. */
export function conditionNodes(
  layers: readonly IArtworkLayer[],
  groups: readonly IFormGroup[],
): ConditionNode[] {
  const byLayer = new Map<number, IFormGroup[]>();
  for (const group of groups) {
    const id = positiveId(group.layer_id);
    if (!id) continue;
    const list = byLayer.get(id) || [];
    list.push(group);
    byLayer.set(id, list);
  }
  return layers.map((layer) => {
    const id = positiveId(layer.layer_id) ?? layer.id;
    const group = mainGroup(byLayer.get(id) || []);
    const switchItem = group?.children.find((item) => item.type === "switch");
    const item = group?.children.find((item) => item.type !== "switch");
    let choice: number | undefined, text: string | undefined, validChoices: number[] | undefined;
    if (item) {
      const parent = group!.children.find((item) => item.key.endsWith("_clipart_group"));
      if (parent) {
        if (Array.isArray(parent.select?.options))
          validChoices = parent.select.options
            .map((option) => positiveId(option.id))
            .filter((id): id is number => id !== undefined);
        const applied = positiveId(parent.appliedValue);
        const category = parent.select?.options.find((option) => positiveId(option.id) === applied);
        const child = group!.children.find((item) => item.key.endsWith("_clipart"));
        const childId = selectedId(child) || positiveId(parent.childrenValue);
        const options = category && "list" in category ? category.list : undefined;
        if (
          applied &&
          childId &&
          (!Array.isArray(parent.select?.options) || category) &&
          (!Array.isArray(options) || options.some((option) => positiveId(option.id) === childId))
        )
          choice = applied;
      } else if (layer.type === "text" || layer.type === "paragraph") {
        if (
          !item.key.endsWith("_material") &&
          (typeof item.value === "string" || typeof item.value === "number")
        )
          text = String(item.value);
      } else if (["image", "option", "product", "color"].includes(layer.type)) {
        choice = selectedId(item);
        if (Array.isArray(item.select?.options))
          validChoices = item.select.options
            .map((option) => positiveId(option.id))
            .filter((id): id is number => id !== undefined);
      }
    }
    return {
      id,
      type: layer.type,
      visible: layer.visible !== false,
      condition: layer.property?.condition,
      hasForm: !!group && !!item && !group.withSharedLayer,
      switchOn: switchItem?.value !== false,
      choice,
      ...(layer.type === "option" &&
      layer.visible === false &&
      layer.property.base_option?.conditionFixed === true
        ? {
            fixedCanvasChoice: positiveId(layer.property.base_option.category?.valueDefault),
          }
        : {}),
      validChoices,
      text,
      ...(group?.withSharedLayer
        ? { sharedSource: positiveId(layer.property?.anotherLayer?.layer) }
        : {}),
    };
  });
}
export function createConditionEvaluator(
  layers: readonly IArtworkLayer[],
  groups: readonly IFormGroup[],
) {
  const result = evaluateConditions(conditionNodes(layers, groups));
  const byKey = new Map(groups.map((group) => [group.key, group]));
  return {
    results: result,
    isLayerVisible(layer: IArtworkLayer) {
      return !!result.get(positiveId(layer.layer_id) ?? layer.id)?.canvas;
    },
    isFormVisible(group: IFormGroup) {
      if (group.withSharedLayer || !result.get(positiveId(group.layer_id) ?? group.layer.id)?.form)
        return false;
      if (group.depKey) {
        const parent = byKey.get(group.depKey);
        if (parent?.children.some((item) => item.type === "switch" && item.value === false))
          return false;
      }
      return true;
    },
  };
}

/** Target picking must not create a dependency path back to the edited layer.
 * Include draft/incomplete row targets: choosing values later must not turn a
 * seemingly safe option into a cycle. */
export function wouldCreateConditionCycle(
  layers: readonly IArtworkLayer[],
  editedId: number,
  targetId: number,
): boolean {
  if (editedId === targetId) return true;
  const byId = new Map(layers.map((layer) => [positiveId(layer.layer_id) ?? layer.id, layer]));
  const visited = new Set<number>(),
    stack = [targetId];
  while (stack.length) {
    const id = stack.pop()!;
    if (id === editedId) return true;
    if (visited.has(id)) continue;
    visited.add(id);
    const layer = byId.get(id);
    if (!layer) continue;
    const rule = layer.property?.condition;
    if (rule?.type === 2 && Array.isArray(rule.layers?.options)) {
      for (const row of rule.layers.options) {
        const target = positiveId(row?.watch_option);
        if (target) stack.push(target);
      }
    } else {
      const target = positiveId(rule?.layer?.value);
      if (target) stack.push(target);
    }
  }
  return false;
}
