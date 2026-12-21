import { FolderOutlined } from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { AppIcon } from '@/form-apps/components/AppVisuals';
import type { FormApp, MenuNode } from '@/form-apps/types';
import { appPath } from '@/form-apps/utils/apps';
import type { Navigation } from '@/router/types';

export function menuItems(nodes: Navigation[], parent = ''): MenuProps['items'] {
  return nodes.map(({ path, label, icon, children }) => {
    const key = `${parent}/${path}`;
    return { key, label, icon, children: children ? menuItems(children, key) : undefined };
  });
}

export function dynamicMenuItems(
  menu: MenuNode[],
  apps: FormApp[],
): NonNullable<MenuProps['items']> {
  return menu.flatMap((node) => {
    if (node.appId === undefined)
      return [
        {
          key: `@app-group:${node.id}`,
          label: node.name,
          icon: <FolderOutlined />,
          children: dynamicMenuItems(node.children ?? [], apps),
        },
      ];
    const published = apps.find(({ id, version }) => node.appId === id && version > 0);
    return published
      ? [{ key: appPath(published.id), label: node.name, icon: <AppIcon icon={published.icon} /> }]
      : [];
  });
}
export function findGroups(menu: MenuNode[], id: number): string[] | undefined {
  for (const node of menu) {
    if (node.appId === id) return [];
    const nested = node.children && findGroups(node.children, id);
    if (nested) return [`@app-group:${node.id}`, ...nested];
  }
}
