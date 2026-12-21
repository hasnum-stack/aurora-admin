import { can, type User } from '@/store';
import type { Navigation } from '../types';

export function visibleNavigation(nodes: Navigation[], user: User | null): Navigation[] {
  return nodes.flatMap((node) => {
    if (node.permission && !can(user, node.permission)) return [];
    if (!node.children) return [node];
    const children = visibleNavigation(node.children, user);
    return children.length ? [{ ...node, children }] : [];
  });
}

export function firstPage(nodes: Navigation[], parent = ''): string | undefined {
  for (const node of nodes) {
    const path = `${parent}/${node.path}`;
    const page = node.children ? firstPage(node.children, path) : path;
    if (page) return page;
  }
}

// Returning after login is useful only if this account can actually open that page.
export function isVisiblePage(nodes: Navigation[], path: string, parent = ''): boolean {
  return nodes.some((node) => {
    const current = `${parent}/${node.path}`;
    return node.children ? isVisiblePage(node.children, path, current) : current === path;
  });
}
