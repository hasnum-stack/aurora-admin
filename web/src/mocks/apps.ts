import type {
  AppDraft,
  AppGrant,
  Catalog,
  Field,
  FormApp,
  FormRow,
  LayoutRoot,
  MenuNode,
  Values,
} from '@/form-apps/types';
import { createLayout, firstRows, normalizeFields } from '@/form-apps/utils/fields';
import { normalizeLayout } from '@/form-apps/utils/layoutTree';
import { flattenMenu } from '@/form-apps/utils/menu';
import type { User } from '@/store';

type MockApp = FormApp & {
  draft: Field[];
  draftLayout: LayoutRoot;
  grants: AppGrant[];
  rows: FormRow[];
};
type MockState = { apps: MockApp[]; menu: MenuNode[]; menuRevision: number };
const storageKey = 'aurora-demo-apps-v2';
const fail = (message: string, status: number) => Response.json({ message }, { status });
let current: MockState = { apps: [], menu: [], menuRevision: 1 };

function load() {
  try {
    const json = localStorage.getItem(storageKey);
    if (json) return JSON.parse(json) as MockState;
  } catch {
    // In-memory storage for browsers where persistent storage is unavailable.
  }
  return structuredClone(current);
}
function save(state: MockState) {
  current = state;
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    /* demo can continue in memory */
  }
}
function grant(app: MockApp, user: User) {
  return user.securityAdmin
    ? 'manage'
    : app.version
      ? app.grants.find(({ roleId }) => roleId === 2)?.access
      : undefined;
}
function visible(app: MockApp, user: User): FormApp {
  const { rows: _rows, draft, draftLayout, grants, ...entry } = app;
  const access = grant(app, user) ?? 'read';
  return user.securityAdmin
    ? { ...entry, access, draft, draftLayout, grants }
    : { ...entry, access };
}
function visibleMenu(menu: MenuNode[], apps: FormApp[], admin: boolean): MenuNode[] {
  return menu.flatMap((node) => {
    if (node.appId !== undefined) {
      const app = apps.find(({ id }) => id === node.appId);
      return app ? [{ ...node, name: app.name }] : [];
    }
    const children = visibleMenu(node.children ?? [], apps, admin);
    return admin || children.length ? [{ ...node, children }] : [];
  });
}
function catalog(state: MockState, user: User): Catalog {
  const apps = state.apps.filter((app) => grant(app, user)).map((app) => visible(app, user));
  return {
    apps,
    menu: visibleMenu(state.menu, apps, user.securityAdmin),
    menuRevision: state.menuRevision,
  };
}

export async function mockApps(
  req: Request,
  path: string,
  user: User,
): Promise<Response | undefined> {
  if (path !== 'app-menu' && path !== 'apps' && !path.startsWith('apps/')) return;
  const state = load();
  const method = req.method;
  const [, appId, resource, recordId] = path.split('/');
  const app = state.apps.find(({ id }) => String(id) === appId);
  const access = app && grant(app, user);
  const revisionFail = () => fail('当前数据已更新，请加载最新版本后重试', 409);

  if (path === 'apps' && method === 'GET') return Response.json(catalog(state, user));
  if (path === 'app-menu' && method === 'PUT') {
    if (!user.securityAdmin) return fail('没有菜单管理权限', 403);
    const { menu, menuRevision } = (await req.json()) as { menu: MenuNode[]; menuRevision: number };
    const nodes = flattenMenu(menu);
    if (state.menuRevision !== menuRevision) return revisionFail();
    if (
      nodes.length > 200 ||
      nodes.some(
        ({ node, depth }) =>
          depth > 3 ||
          !node.name.trim() ||
          (node.appId !== undefined &&
            (node.children?.length ||
              !state.apps.some(({ id, version }) => id === node.appId && version > 0))),
      )
    )
      return fail('菜单内容不符合约束', 400);
    const leaves = nodes.flatMap(({ node }) => (node.appId === undefined ? [] : [node.appId]));
    if (
      new Set(leaves).size !== leaves.length ||
      new Set(nodes.map(({ node }) => node.id)).size !== nodes.length
    )
      return fail('同一节点或应用不能重复挂载', 400);
    state.menu = menu;
    state.menuRevision += 1;
    save(state);
    return Response.json(catalog(state, user));
  }
  if ((path === 'apps' && method === 'POST') || (appId && !resource && method === 'PUT')) {
    if (!user.securityAdmin) return fail('没有应用管理权限', 403);
    const body = (await req.json()) as AppDraft & { revision?: number };
    if (method === 'PUT' && !app) return fail('未找到应用', 404);
    if (app && body.revision !== app.revision) return revisionFail();
    const name = body.name.trim();
    if (
      !name ||
      name.length > 60 ||
      state.apps.some(
        (entry) => entry.id !== app?.id && entry.name.toLowerCase() === name.toLowerCase(),
      )
    )
      return fail('应用名称为空或重复', 400);
    try {
      body.draft = normalizeFields(body.draft);
      body.draftLayout = normalizeLayout(
        body.draftLayout,
        body.draft.map(({ id }) => id),
      );
    } catch (error) {
      return fail((error as Error).message, 400);
    }
    const entry: MockApp = {
      id: app?.id ?? 1 + Math.max(0, ...state.apps.map(({ id }) => id)),
      name,
      icon: body.icon,
      description: body.description,
      revision: (app?.revision ?? 0) + 1,
      version: app?.version ?? 0,
      dirty:
        !app?.version ||
        JSON.stringify([app.fields, app.layout]) !== JSON.stringify([body.draft, body.draftLayout]),
      layout: app?.layout ?? createLayout([]),
      fields: app?.fields ?? [],
      draft: body.draft,
      draftLayout: body.draftLayout,
      access: 'manage',
      grants: app?.grants ?? [],
      rows: app?.rows ?? [],
      updatedAt: new Date().toISOString(),
    };
    state.apps = app
      ? state.apps.map((item) => (item.id === app.id ? entry : item))
      : [...state.apps, entry];
    save(state);
    return Response.json(visible(entry, user), { status: app ? 200 : 201 });
  }
  if (!app || !access) return fail('应用不存在或当前角色未获授权', 404);
  if (!resource && method === 'GET') return Response.json(visible(app, user));
  if (
    (resource === 'publish' && method === 'POST') ||
    (resource === 'grants' && method === 'PUT')
  ) {
    if (!user.securityAdmin) return fail('没有应用管理权限', 403);
    const body = (await req.json()) as { revision: number; grants?: AppGrant[] };
    if (body.revision !== app.revision) return revisionFail();
    if (resource === 'publish') {
      if (!app.draft.length) return fail('发布需要至少一个字段', 400);
      app.fields = app.draft;
      app.layout = app.draftLayout;
      app.version += 1;
      app.dirty = false;
    } else app.grants = body.grants ?? [];
    app.revision += 1;
    app.updatedAt = new Date().toISOString();
    save(state);
    return Response.json(visible(app, user));
  }
  if (resource === 'records' && app.version) {
    const row = app.rows.find(({ id }) => String(id) === recordId);
    if (recordId && !row) return fail('未找到记录', 404);
    if (method === 'GET') {
      if (row) return Response.json(row);
      const { searchParams } = new URL(req.url);
      const query = searchParams.get('q')?.trim().toLowerCase();
      const page = Math.max(1, Number(searchParams.get('page')) || 1);
      const size = Math.max(1, Math.min(100, Number(searchParams.get('pageSize')) || 20));
      const filtered = app.rows.filter(
        ({ values }) =>
          !query ||
          Object.values(values).some((value) => String(value).toLowerCase().includes(query)),
      );
      return Response.json({
        items: filtered.slice((page - 1) * size, page * size),
        total: filtered.length,
      });
    }
    if ((method === 'POST' && !recordId) || (method === 'PUT' && row)) {
      if (access === 'read') return fail('当前角色只能查看记录', 403);
      const { version, revision, values } = (await req.json()) as {
        version: number;
        revision?: number;
        values: Values;
      };
      if (version !== (row?.version ?? app.version) || (row && row.revision !== revision))
        return revisionFail();
      const fields = row?.fields ?? app.fields;
      const prepared = firstRows(values, fields);
      for (const field of fields) {
        const value = prepared[field.id];
        if (value === undefined && field.required) return fail(`请填写${field.label}`, 400);
        if (
          value !== undefined &&
          (field.type === 'number'
            ? typeof value !== 'number'
            : typeof value !== 'string' ||
              (field.type === 'select' && !field.options?.includes(value)) ||
              (field.type === 'date' && !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)))
        )
          return fail(`「${field.label}」的值不符合类型`, 400);
      }
      const now = new Date().toISOString();
      const next: FormRow = {
        id: row?.id ?? 1 + Math.max(0, ...app.rows.map(({ id }) => id)),
        version,
        revision: (row?.revision ?? 0) + 1,
        values: prepared,
        fields,
        layout: row?.layout ?? app.layout,
        creatorName: row?.creatorName ?? user.name,
        createdAt: row?.createdAt ?? now,
        updatedAt: now,
      };
      app.rows = [next, ...app.rows.filter(({ id }) => id !== next.id)];
      save(state);
      return Response.json(next, { status: row ? 200 : 201 });
    }
  }
  return fail('未匹配的应用接口', 404);
}
