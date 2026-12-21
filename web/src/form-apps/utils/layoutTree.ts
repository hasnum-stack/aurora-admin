import type {
  ContainerNode,
  FieldNode,
  LayoutKind,
  LayoutNode,
  LayoutRoot,
} from '../types/index.ts';

export const layoutLabels: Record<LayoutKind, string> = {
  row: '行布局',
  col: '列',
  tabs: '标签页布局',
  tab: '标签页',
  card: '卡片布局',
};

export const paletteLayouts = ['row', 'tabs', 'card'] as const;
export type PaletteLayout = (typeof paletteLayouts)[number];
export type LayoutParent = LayoutRoot | ContainerNode;
export type Slot = { parentId: string; index: number };

export const maxLayoutNodes = 100;
const maxDepth = 8;
const maxColumns = 4;
const maxTabs = 8;

export const newNodeId = () =>
  crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join('-');

export const fieldNode = (fieldId: string): FieldNode => ({
  id: `f-${fieldId}`,
  type: 'field',
  fieldId,
});

const titled = new Set<LayoutKind>(['card', 'tab']);
export const hasTitle = (node: LayoutNode): node is ContainerNode & { type: 'card' | 'tab' } =>
  node.type !== 'field' && titled.has(node.type);

export function newContainer(type: LayoutKind, order = 1): ContainerNode {
  return {
    id: newNodeId(),
    type,
    ...(type === 'card' ? { title: '卡片' } : type === 'tab' ? { title: `标签页 ${order}` } : {}),
    children:
      type === 'row'
        ? [newContainer('col'), newContainer('col')]
        : type === 'tabs'
          ? [newContainer('tab', 1), newContainer('tab', 2)]
          : [],
  };
}

export function branchSize(node: LayoutNode | LayoutRoot): number {
  return (
    1 +
    (node.type === 'field' ? 0 : node.children.reduce((sum, child) => sum + branchSize(child), 0))
  );
}

function branchDepth(node: LayoutNode): number {
  return 1 + (node.type === 'field' ? 0 : Math.max(0, ...node.children.map(branchDepth)));
}

export function fieldIds(node: LayoutNode | LayoutRoot): string[] {
  return node.type === 'field' ? [node.fieldId] : node.children.flatMap(fieldIds);
}

export function findLayout(
  root: LayoutNode | LayoutRoot,
  id: string,
  depth = 0,
): { node: LayoutNode | LayoutRoot; depth: number } | undefined {
  if (root.id === id) return { node: root, depth };
  if (root.type === 'field') return;
  for (const child of root.children) {
    const match = findLayout(child, id, depth + 1);
    if (match) return match;
  }
}

export function parentOf(root: LayoutParent, id: string): LayoutParent | undefined {
  for (const child of root.children) {
    if (child.id === id) return root;
    if (child.type !== 'field') {
      const parent = parentOf(child, id);
      if (parent) return parent;
    }
  }
}

function updateParent<P extends LayoutParent>(
  parent: P,
  id: string,
  update: (children: LayoutNode[]) => LayoutNode[],
): P {
  if (parent.id === id) return { ...parent, children: update(parent.children) };
  let changed = false;
  const children = parent.children.map((child) => {
    if (child.type === 'field') return child;
    const next = updateParent(child, id, update);
    changed ||= next !== child;
    return next;
  });
  return changed ? { ...parent, children } : parent;
}

function accepts(parent: LayoutParent, type: LayoutNode['type'], removingFromSame: boolean) {
  const count = parent.children.length - Number(removingFromSame);
  switch (parent.type) {
    case 'row':
      return type === 'col' && count < maxColumns;
    case 'tabs':
      return type === 'tab' && count < maxTabs;
    default:
      return type !== 'col' && type !== 'tab';
  }
}

function canRemove(parent: LayoutParent) {
  return (parent.type !== 'row' && parent.type !== 'tabs') || parent.children.length > 1;
}

export function canPlace(root: LayoutRoot, node: LayoutNode, slot: Slot, moving = false) {
  const target = findLayout(root, slot.parentId);
  if (!target || target.node.type === 'field') return false;
  const parent = target.node;
  const from = moving ? parentOf(root, node.id) : undefined;
  const same = from?.id === parent.id;
  if (
    !Number.isInteger(slot.index) ||
    slot.index < 0 ||
    slot.index > parent.children.length ||
    !accepts(parent, node.type, same) ||
    target.depth + branchDepth(node) > maxDepth
  )
    return false;
  if (!moving)
    return branchSize(root) - 1 + branchSize(node) <= maxLayoutNodes && !findLayout(root, node.id);
  if (!from || findLayout(node, parent.id) || (!same && !canRemove(from))) return false;
  const index = from.children.findIndex((child) => child.id === node.id);
  return !same || (slot.index !== index && slot.index !== index + 1);
}

function insertAt(root: LayoutRoot, node: LayoutNode, { parentId, index }: Slot) {
  return updateParent(root, parentId, (children) => [
    ...children.slice(0, index),
    node,
    ...children.slice(index),
  ]);
}

export function insertLayout(root: LayoutRoot, node: LayoutNode, slot: Slot) {
  return canPlace(root, node, slot) ? insertAt(root, node, slot) : root;
}

export function moveLayout(root: LayoutRoot, id: string, slot: Slot) {
  const entry = findLayout(root, id)?.node;
  const parent = parentOf(root, id);
  if (!entry || entry.type === 'root' || !parent || !canPlace(root, entry, slot, true)) return root;
  const oldIndex = parent.children.findIndex((child) => child.id === id);
  const next = updateParent(root, parent.id, (children) =>
    children.filter((child) => child.id !== id),
  );
  return insertAt(next, entry, {
    ...slot,
    index: slot.index - Number(parent.id === slot.parentId && oldIndex < slot.index),
  });
}

export function deleteLayout(root: LayoutRoot, id: string) {
  const entry = findLayout(root, id)?.node;
  const parent = parentOf(root, id);
  if (
    !parent ||
    !entry ||
    entry.type === 'root' ||
    !canRemove(parent) ||
    (entry.type !== 'field' && fieldIds(entry).length > 0)
  )
    return root;
  return updateParent(root, parent.id, (children) => children.filter((item) => item.id !== id));
}

export function renameLayout(root: LayoutRoot, id: string, title: string) {
  const entry = findLayout(root, id)?.node;
  const parent = parentOf(root, id);
  if (!entry || entry.type === 'root' || !parent || !hasTitle(entry) || entry.title === title)
    return root;
  return updateParent(root, parent.id, (children) =>
    children.map((child) => (child.id === id ? { ...entry, title } : child)),
  );
}

export function normalizeLayout(root: LayoutRoot, allowedFields: readonly string[]): LayoutRoot {
  if (root?.id !== 'root' || root.type !== 'root' || !Array.isArray(root.children))
    throw new Error('表单布局必须包含根节点');
  const seenNodes = new Set(['root', '__proto__', 'constructor', 'prototype']);
  const seenFields = new Set<string>();
  const fieldSet = new Set(allowedFields);
  let count = 0;
  function visit(node: LayoutNode, parent: LayoutParent, depth: number): LayoutNode {
    if (
      !node ||
      typeof node.id !== 'string' ||
      !/^[A-Za-z0-9_-]{1,66}$/.test(node.id) ||
      seenNodes.has(node.id) ||
      ++count > maxLayoutNodes ||
      depth > maxDepth
    ) {
      throw new Error('布局节点重复、无效、过多或嵌套过深');
    }
    seenNodes.add(node.id);
    // Limits here apply to the entire container; accepts() is also used before insertion.
    if (!accepts({ ...parent, children: [] }, node.type, false))
      throw new Error('列或标签页必须放入对应布局');
    if (node.type === 'field') {
      if (!fieldSet.has(node.fieldId) || seenFields.has(node.fieldId))
        throw new Error('布局节点或字段引用无效');
      seenFields.add(node.fieldId);
      return { id: node.id, type: 'field', fieldId: node.fieldId };
    }
    if (!Object.hasOwn(layoutLabels, node.type) || !Array.isArray(node.children))
      throw new Error('不支持此布局节点');
    if (node.type === 'row' && (node.children.length < 1 || node.children.length > maxColumns))
      throw new Error('每行需要 1 至 4 列');
    if (node.type === 'tabs' && (node.children.length < 1 || node.children.length > maxTabs))
      throw new Error('每组需要 1 至 8 个标签页');
    const title = node.title?.trim();
    if (hasTitle(node) && (!title || [...title].length > 40 || title.includes('\0')))
      throw new Error('卡片或标签页名称须为 1 至 40 字');
    return {
      id: node.id,
      type: node.type,
      ...(hasTitle(node) ? { title } : {}),
      children: node.children.map((child) => visit(child, node, depth + 1)),
    };
  }
  const result: LayoutRoot = {
    ...root,
    children: root.children.map((node) => visit(node, root, 1)),
  };
  if (fieldSet.size !== seenFields.size) throw new Error('每个字段必须在布局中恰好出现一次');
  return result;
}

export function tabPathForField(
  root: LayoutParent,
  fieldId: string,
): Record<string, string> | undefined {
  for (const node of root.children) {
    if (node.type === 'field') {
      if (node.fieldId === fieldId) return {};
    } else {
      const path = tabPathForField(node, fieldId);
      if (path)
        return root.type === 'tabs' && node.type === 'tab' ? { ...path, [root.id]: node.id } : path;
    }
  }
}
