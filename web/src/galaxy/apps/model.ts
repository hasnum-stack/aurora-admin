import type {
  AppDraft,
  Field,
  FieldType,
  FormApp,
  LayoutNode,
  LayoutRoot,
  MenuNode,
  Values,
} from './types.ts';

export const maxMenuDepth = 3;
export const maxFields = 40;
export const fieldLabels: Record<FieldType, string> = {
  text: '单行文本',
  number: '数字',
  select: '下拉选择',
  date: '日期',
};
export const accessLabels = { read: '仅查看', write: '查看和填写', manage: '管理者' };
export const appIcons = [
  { value: 'form', label: '表单' },
  { value: 'calendar', label: '日程' },
  { value: 'clipboard', label: '档案' },
  { value: 'folder', label: '文件夹' },
];
export const newNodeId = () =>
  crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join('-');
export const fieldNode = (fieldId: string): LayoutNode => ({
  id: `f-${fieldId}`,
  type: 'field',
  fieldId,
});
export const createLayout = (fields: Field[]): LayoutRoot => ({
  id: 'root',
  type: 'root',
  children: fields.map(({ id }) => fieldNode(id)),
});
export function fieldsInLayout(fields: Field[], layout: LayoutRoot): Field[] {
  const byId = new Map(fields.map((field) => [field.id, field]));
  function visit(node: LayoutRoot | LayoutNode): Field[] {
    if (node.type === 'root') return node.children.flatMap(visit);
    const field = byId.get(node.fieldId);
    return field ? [field] : [];
  }
  return visit(layout);
}
export const newField = (type: FieldType, fields: Field[]): Field => ({
  id: newNodeId(),
  type,
  label: freshName(
    fieldLabels[type],
    fields.map((field) => field.label),
  ),
  required: false,
  ...(type === 'select' ? { options: ['选项 1', '选项 2'] } : {}),
});

/** Insert a new field definition, and place only its reference in the layout. */
export function addField(
  draft: Pick<AppDraft, 'draft' | 'draftLayout'>,
  type: FieldType,
  index = draft.draftLayout.children.length,
) {
  const { children } = draft.draftLayout;
  if (
    draft.draft.length >= maxFields ||
    !Number.isInteger(index) ||
    index < 0 ||
    index > children.length
  ) {
    return null;
  }
  const field = newField(type, draft.draft);
  return {
    field,
    patch: {
      draft: [...draft.draft, field],
      draftLayout: {
        ...draft.draftLayout,
        children: [...children.slice(0, index), fieldNode(field.id), ...children.slice(index)],
      },
    },
  };
}

export const leaveFields = (): Field[] => [
  { id: newNodeId(), type: 'text', label: '申请人', required: true, placeholder: '请输入姓名' },
  {
    id: newNodeId(),
    type: 'select',
    label: '请假类型',
    required: true,
    options: ['年假', '事假', '病假'],
  },
  { id: newNodeId(), type: 'date', label: '开始日期', required: true },
  { id: newNodeId(), type: 'date', label: '结束日期', required: true },
  { id: newNodeId(), type: 'number', label: '请假天数', required: true },
  { id: newNodeId(), type: 'text', label: '请假事由', required: false },
];

export const firstRows = (values: Values, fields: Field[]) =>
  Object.fromEntries(
    fields.flatMap<readonly [string, string | number]>(({ id, type }) => {
      const value = values[id];
      if (typeof value === 'number' && type === 'number') return [[id, value] as const];
      if (typeof value !== 'string' || value.trim() === '') return [];
      return [[id, value] as const];
    }),
  );

export function freshName(base: string, names: string[]): string {
  const taken = new Set(names.map((name) => name.trim().toLowerCase()));
  let i = 1;
  let suggested = base;
  while (taken.has(suggested.toLowerCase())) suggested = `${base} ${++i}`;
  return suggested;
}

export function normalizeFields(fields: Field[]): Field[] {
  const labels = new Set<string>();
  return fields.map((field) => {
    const label = field.label.trim();
    const normalizedLabel = label.toLowerCase();
    if (!label) throw new Error('请为每个字段填写名称');
    if (labels.has(normalizedLabel)) throw new Error(`字段名称重复：${label}`);
    labels.add(normalizedLabel);
    const options = field.options?.map((item) => item.trim()).filter(Boolean) ?? [];
    if (
      field.type === 'select' &&
      (!options.length ||
        options.length > 30 ||
        options.some((option) => [...option].length > 60) ||
        options.length !== new Set(options).size)
    )
      throw new Error(`「${label}」需要 1–30 个不同的非空选项，每项不超过 60 字`);
    return {
      id: field.id,
      type: field.type,
      label,
      required: field.required,
      ...(field.placeholder?.trim() ? { placeholder: field.placeholder.trim() } : {}),
      ...(field.type === 'select' ? { options } : {}),
    };
  });
}

export type FlatNode = { node: MenuNode; parent: string | null; depth: number; path: string[] };

export function flattenMenu(
  menu: MenuNode[],
  parent: string | null = null,
  path: string[] = [],
): FlatNode[] {
  return menu.flatMap((node) => {
    const nextPath = [...path, node.name];
    return [
      { node, parent, depth: nextPath.length, path: nextPath },
      ...flattenMenu(node.children ?? [], node.id, nextPath),
    ];
  });
}

export function menuPath(appId: number, menu: MenuNode[], appName?: string): string[] {
  const path = flattenMenu(menu).find(({ node }) => node.appId === appId)?.path ?? [];
  return appName ? [...path.slice(0, -1), appName] : path;
}

export function transformMenu(
  menu: MenuNode[],
  id: string,
  apply: (node: MenuNode) => MenuNode | null,
): MenuNode[] {
  return menu.flatMap((node) => {
    if (node.id === id) {
      const next = apply(node);
      return next ? [next] : [];
    }
    return [
      { ...node, ...(node.children ? { children: transformMenu(node.children, id, apply) } : {}) },
    ];
  });
}

export function insertMenu(menu: MenuNode[], parent: string | null, node: MenuNode): MenuNode[] {
  return parent === null
    ? [...menu, node]
    : transformMenu(menu, parent, (p) => ({ ...p, children: [...(p.children ?? []), node] }));
}

export function moveMenu(menu: MenuNode[], id: string, parent: string | null): MenuNode[] {
  const selected = flattenMenu(menu).find((entry) => entry.node.id === id);
  if (!selected || selected.parent === parent) return menu;
  const choices = possibleParents(menu, selected.node);
  if (!choices.some((choice) => choice?.node.id === parent || (!choice && parent === null)))
    return menu;
  return insertMenu(
    transformMenu(menu, id, () => null),
    parent,
    selected.node,
  );
}

export function branchHeight(node: MenuNode): number {
  return 1 + Math.max(0, ...(node.children ?? []).map(branchHeight));
}

export function possibleParents(menu: MenuNode[], node: MenuNode): (FlatNode | null)[] {
  const excluded = new Set(flattenMenu([node]).map((item) => item.node.id));
  return [
    null,
    ...flattenMenu(menu).filter(
      (item) =>
        item.node.appId === undefined &&
        !excluded.has(item.node.id) &&
        item.depth + branchHeight(node) <= maxMenuDepth,
    ),
  ];
}

export function moveItem<T>(items: T[], index: number, offset: number): T[] {
  if (index < 0 || index + offset < 0 || index + offset >= items.length) return items;
  const next = items.slice();
  const [item] = next.splice(index, 1);
  next.splice(index + offset, 0, item);
  return next;
}

export const appPath = (id: number) => `/apps/${id}`;
export const canWrite = (app: FormApp) => app.access !== 'read';
