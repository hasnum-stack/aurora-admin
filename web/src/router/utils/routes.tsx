import type { RouteObject } from 'react-router';
import { Landing, MenuAccess } from '../components/Access';
import type { Navigation } from '../types';

export function makeRoutes(items: Navigation[], parent = ''): RouteObject[] {
  return items.map(({ path, label, page, children, permission }) => {
    const current = `${parent}/${path}`;
    const route: RouteObject = { path, handle: label };
    if (children?.length) {
      route.children = [
        { index: true, element: <Landing items={children} parent={current} /> },
        ...makeRoutes(children, current),
      ];
      if (permission) route.element = <MenuAccess permission={permission} />;
    } else if (permission) {
      route.element = <MenuAccess permission={permission} />;
      route.children = [{ index: true, element: page }];
    } else route.element = page;
    return route;
  });
}
