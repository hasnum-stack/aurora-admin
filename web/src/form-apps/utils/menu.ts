import { maxMenuDepth } from '../constants/index.ts';
import type { MenuNode } from '../types/index.ts';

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
