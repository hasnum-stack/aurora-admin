import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  BranchesOutlined,
  FolderAddOutlined,
  FolderOutlined,
  PlusOutlined,
  SaveOutlined,
} from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Card,
  Empty,
  Form,
  Input,
  Select,
  Space,
  Tree,
  Typography,
} from 'antd';
import { useState } from 'react';
import { maxMenuDepth } from '@/form-apps/constants';
import { appPath } from '@/form-apps/utils/apps';
import { freshName } from '@/form-apps/utils/fields';
import { newNodeId } from '@/form-apps/utils/layoutTree';
import {
  branchHeight,
  flattenMenu,
  insertMenu,
  moveItem,
  moveMenu,
  possibleParents,
  transformMenu,
} from '@/form-apps/utils/menu';
import { HttpError } from '@/utils/request';
import { AppIcon } from '../../../form-apps/components/AppVisuals';
import { updateMenu } from '../../../form-apps/services';
import type { Catalog, MenuNode } from '../../../form-apps/types';
import styles from '../app-center.module.css';

const rootParent = '';
const count = (menu: MenuNode[]) => flattenMenu(menu).length;
const toTreeData = (menu: MenuNode[], catalog: Catalog) =>
  menu.map(
    (
      node,
    ): {
      key: string;
      title: string;
      icon: React.ReactNode;
      children?: ReturnType<typeof toTreeData>;
    } => ({
      key: node.id,
      title: node.name,
      icon: node.appId ? (
        <AppIcon icon={catalog.apps.find((app) => app.id === node.appId)?.icon ?? 'form'} />
      ) : (
        <FolderOutlined />
      ),
      children: node.children ? toTreeData(node.children, catalog) : undefined,
    }),
  );

export function MenuEditor({
  catalog,
  initialAppId,
  refresh,
}: {
  catalog: Catalog;
  initialAppId?: number;
  refresh: () => void;
}) {
  const { message, modal } = App.useApp();
  const [draft, setDraft] = useState(catalog.menu);
  const [base, setBase] = useState(catalog.menuRevision);
  const [conflict, setConflict] = useState(false);
  const [selected, setSelected] = useState<string | null>(
    () =>
      flattenMenu(catalog.menu).find(
        ({ node }) => node.appId !== undefined && node.appId === initialAppId,
      )?.node.id ?? null,
  );
  const [chosenApp, setChosenApp] = useState(initialAppId);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const menu = dirty ? draft : catalog.menu;
  const flat = flattenMenu(menu);
  const active = flat.find(({ node }) => node.id === selected);
  const parent = flat.find(({ node }) => node.id === active?.parent);
  const siblings = parent?.node.children ?? menu;
  const index = siblings.findIndex((node) => node.id === selected);
  const mounted = new Set(
    flat.flatMap(({ node }) => (node.appId === undefined ? [] : [node.appId])),
  );
  const candidates = catalog.apps.filter((app) => !!app.version && !mounted.has(app.id));
  const prospectiveApp = candidates.find((app) => app.id === chosenApp);
  const group = active && active.node.appId === undefined ? active : undefined;
  const stale = dirty && (base !== catalog.menuRevision || conflict);
  const locked = saving || stale;
  const available = count(menu) < 200;

  function edit(next: MenuNode[]) {
    if (!dirty) setBase(catalog.menuRevision);
    setDraft(next);
    setDirty(true);
  }
  function reorder(offset: number) {
    const reordered = moveItem(siblings, index, offset);
    if (reordered === siblings) return;
    edit(
      parent
        ? transformMenu(menu, parent.node.id, (p) => ({ ...p, children: reordered }))
        : reordered,
    );
  }
  function createGroup(parentId: string | null) {
    const children =
      flat.find(({ node }) => node.id === parentId)?.node.children ?? (parentId ? [] : menu);
    const id = newNodeId();
    edit(
      insertMenu(menu, parentId, {
        id,
        name: freshName(
          '新分组',
          children.map(({ name }) => name),
        ),
        children: [],
      }),
    );
    setSelected(id);
  }
  function createParent() {
    if (!active || active.depth + branchHeight(active.node) > maxMenuDepth) return;
    const id = newNodeId();
    edit(
      transformMenu(menu, active.node.id, (node) => ({
        id,
        name: freshName(
          '新分组',
          siblings.map((item) => item.name),
        ),
        children: [node],
      })),
    );
    setSelected(id);
  }
  function addLeaf() {
    if (!prospectiveApp) return;
    const id = newNodeId();
    edit(
      insertMenu(menu, group?.node.id ?? null, {
        id,
        name: prospectiveApp.name,
        appId: prospectiveApp.id,
      }),
    );
    setSelected(id);
    setChosenApp(undefined);
  }
  function deleteNode() {
    if (!active || active.node.children?.length) return;
    const { node } = active;
    modal.confirm({
      title: node.appId ? `从菜单移除「${node.name}」？` : `删除分组「${node.name}」？`,
      content: '只调整菜单草稿，不删除应用、授权或表单记录。保存后才会生效。',
      okText: '移除',
      onOk: () => {
        edit(transformMenu(menu, node.id, () => null));
        setSelected(active.parent);
      },
    });
  }
  function discard() {
    modal.confirm({
      title: '放弃未保存的菜单修改？',
      onOk() {
        setDraft(catalog.menu);
        setBase(catalog.menuRevision);
        setDirty(false);
        setConflict(false);
      },
    });
  }
  async function save() {
    const blank = flat.some(({ node }) => node.appId === undefined && !node.name.trim());
    if (blank) {
      message.warning('请填写所有分组的名称');
      return;
    }
    setSaving(true);
    try {
      const next = await updateMenu(menu, base);
      setBase(next.menuRevision);
      setDraft(next.menu);
      setDirty(false);
      refresh();
      message.success('菜单已更新');
    } catch (error) {
      if (error instanceof HttpError && error.status === 409) {
        setConflict(true);
        refresh();
      }
      message.error((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Alert
        className={styles.notice}
        showIcon
        type={stale ? 'warning' : 'info'}
        title={
          stale
            ? '菜单已在别处更新。放弃当前草稿后可加载最新版本。'
            : '菜单是访问入口，应用和权限保持独立。'
        }
        description={
          stale
            ? undefined
            : '最多三级，只能在分组下新增子节点。应用是叶子，可放在任意一级；移动不影响链接、授权或已填写记录。'
        }
      />
      <div className={styles.menuGrid}>
        <Card
          title={
            <Space>
              <BranchesOutlined />
              侧栏菜单结构
            </Space>
          }
          extra={
            <Button
              icon={<FolderAddOutlined />}
              disabled={locked || !available}
              onClick={() => createGroup(null)}
            >
              新建一级分组
            </Button>
          }
        >
          {menu.length ? (
            <Tree
              key={flat.map(({ node }) => node.id).join(',')}
              blockNode
              defaultExpandAll
              showIcon
              aria-label="应用菜单树"
              selectedKeys={selected ? [selected] : []}
              onSelect={(keys) => setSelected(keys.length ? String(keys[0]) : null)}
              treeData={toTreeData(menu, catalog)}
            />
          ) : (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有菜单节点" />
          )}
          <div className={styles.addLeaf}>
            <Typography.Text strong>挂载已发布的应用</Typography.Text>
            <Typography.Text type="secondary">
              挂到：{group?.path.join(' / ') ?? '一级菜单'}
            </Typography.Text>
            <Space.Compact block>
              <Select
                aria-label="选择要挂载的应用"
                style={{ width: '100%' }}
                value={prospectiveApp?.id}
                onChange={setChosenApp}
                placeholder="选择未挂载的应用"
                options={candidates.map(({ id, name }) => ({ value: id, label: name }))}
                disabled={locked}
              />
              <Button
                icon={<PlusOutlined />}
                onClick={addLeaf}
                disabled={
                  locked || !prospectiveApp || !available || (group?.depth ?? 0) >= maxMenuDepth
                }
              >
                添加应用
              </Button>
            </Space.Compact>
          </div>
        </Card>
        <Card title="节点设置">
          {active ? (
            <Form layout="vertical">
              <Form.Item label="当前路径">
                <Typography.Text>{active.path.join(' / ')}</Typography.Text>
              </Form.Item>
              {active.node.appId === undefined ? (
                <Form.Item label="分组名称">
                  <Input
                    aria-label="分组名称"
                    value={active.node.name}
                    maxLength={60}
                    disabled={locked}
                    onChange={({ target }) =>
                      edit(
                        transformMenu(menu, active.node.id, (node) => ({
                          ...node,
                          name: target.value,
                        })),
                      )
                    }
                  />
                </Form.Item>
              ) : (
                <Form.Item label="应用入口">
                  <Typography.Text code>{appPath(active.node.appId)}</Typography.Text>
                </Form.Item>
              )}
              <Form.Item label="移动到">
                <Select
                  aria-label="移动到"
                  disabled={locked}
                  value={active.parent ?? rootParent}
                  options={possibleParents(menu, active.node).map((item) => ({
                    value: item?.node.id ?? rootParent,
                    label: item?.path.join(' / ') ?? '一级菜单',
                  }))}
                  onChange={(id) => edit(moveMenu(menu, active.node.id, id || null))}
                />
              </Form.Item>
              <Space wrap>
                <Button
                  size="small"
                  icon={<ArrowUpOutlined />}
                  disabled={locked || index <= 0}
                  onClick={() => reorder(-1)}
                >
                  上移
                </Button>
                <Button
                  size="small"
                  icon={<ArrowDownOutlined />}
                  disabled={locked || index < 0 || index >= siblings.length - 1}
                  onClick={() => reorder(1)}
                >
                  下移
                </Button>
                {!!group && (
                  <Button
                    size="small"
                    icon={<FolderAddOutlined />}
                    disabled={locked || !available || group.depth >= maxMenuDepth - 1}
                    onClick={() => createGroup(group.node.id)}
                  >
                    加子分组
                  </Button>
                )}
                <Button
                  size="small"
                  icon={<FolderAddOutlined />}
                  disabled={
                    locked || !available || active.depth + branchHeight(active.node) > maxMenuDepth
                  }
                  onClick={createParent}
                >
                  加父分组
                </Button>
                <Button
                  size="small"
                  danger
                  disabled={locked || !!active.node.children?.length}
                  onClick={deleteNode}
                >
                  {active.node.appId ? '移除入口' : '删除空分组'}
                </Button>
              </Space>
            </Form>
          ) : (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="选择左侧节点，设置位置或顺序。"
            />
          )}
        </Card>
      </div>
      <div className={styles.menuFooter}>
        <Typography.Text type="secondary">
          {dirty ? '有未保存的修改' : '没有待保存的修改'}
        </Typography.Text>
        <Space>
          {dirty && (
            <Button onClick={discard} disabled={saving}>
              放弃修改
            </Button>
          )}
          <Button
            icon={<SaveOutlined />}
            type="primary"
            disabled={!dirty || stale}
            loading={saving}
            onClick={save}
          >
            保存菜单
          </Button>
        </Space>
      </div>
    </>
  );
}
